-- AST-007: shared budgets and provider backoff. No client permissions or exposed private schema.
create table private.catalog_limits (
  bucket text primary key,
  window_start timestamptz not null,
  hits integer not null check (hits >= 0),
  blocked_until timestamptz not null default '-infinity'
);
alter table private.catalog_limits enable row level security;
revoke all on private.catalog_limits from public, anon, authenticated, service_role;
grant usage on schema private to service_role;

create function private.catalog_take_budget(p_bucket text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_window timestamptz;
  v_duration interval := interval '1 minute';
  v_limit integer;
  v_row private.catalog_limits;
begin
  if p_bucket = 'provider:tmdb' then
    v_limit := 30;
    v_duration := interval '1 second';
    v_window := date_trunc('second', v_now);
  elsif p_bucket = 'provider:anilist' then
    v_limit := 25;
    v_window := date_trunc('minute', v_now);
  elsif p_bucket ~ '^user:[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    v_limit := 60;
    v_window := date_trunc('minute', v_now);
  else
    raise exception 'Invalid catalog budget bucket' using errcode = '22023';
  end if;
  insert into private.catalog_limits as limits (bucket, window_start, hits)
    values (p_bucket, v_window, 1)
    on conflict (bucket) do update set
      window_start = case when limits.window_start < v_window then v_window else limits.window_start end,
      hits = case when limits.window_start < v_window then 1 else least(limits.hits + 1, v_limit + 1) end
    returning * into v_row;
  if v_row.blocked_until > v_now then
    return least(3600, greatest(1, ceil(extract(epoch from v_row.blocked_until - v_now))::integer));
  end if;
  if v_row.hits > v_limit then
    return greatest(1, ceil(extract(epoch from v_window + v_duration - v_now))::integer);
  end if;
  return 0;
end;
$$;
create function public.catalog_take_budget(p_bucket text)
returns integer language sql security invoker set search_path = '' as $$
  select private.catalog_take_budget(p_bucket);
$$;

create function private.catalog_provider_backoff(p_provider text, p_seconds integer)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_provider not in ('tmdb', 'anilist') or p_provider is null or p_seconds is null or p_seconds not between 1 and 3600 then
    raise exception 'Invalid catalog provider backoff' using errcode = '22023';
  end if;
  insert into private.catalog_limits as limits (bucket, window_start, hits, blocked_until)
    values ('provider:' || p_provider, date_trunc('minute', clock_timestamp()), 0,
      clock_timestamp() + make_interval(secs => p_seconds))
    on conflict (bucket) do update set blocked_until = greatest(limits.blocked_until, excluded.blocked_until);
end;
$$;
create function public.catalog_provider_backoff(p_provider text, p_seconds integer)
returns void language sql security invoker set search_path = '' as $$
  select private.catalog_provider_backoff(p_provider, p_seconds);
$$;

revoke all on function private.catalog_take_budget(text), public.catalog_take_budget(text),
  private.catalog_provider_backoff(text, integer), public.catalog_provider_backoff(text, integer)
  from public, anon, authenticated;
grant execute on function private.catalog_take_budget(text), public.catalog_take_budget(text),
  private.catalog_provider_backoff(text, integer), public.catalog_provider_backoff(text, integer)
  to service_role;
