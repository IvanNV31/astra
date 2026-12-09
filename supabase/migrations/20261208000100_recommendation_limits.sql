-- AST-026: shared, atomic quotas across Edge Function isolates. Server-only RPC.
create function private.recommendations_take_budget(p_user uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_bucket text;
  v_window timestamptz;
  v_limit integer;
  v_duration interval;
  v_row private.catalog_limits;
  v_retry integer := 0;
begin
  if p_user is null then raise exception 'User required' using errcode = '22023'; end if;
  -- Lock order is identical for all requests. A rejected request does not consume later buckets.
  for v_bucket, v_window, v_limit, v_duration in
    select 'recommendations:user:minute:' || p_user, date_trunc('minute', v_now), 3, interval '1 minute'
    union all select 'recommendations:user:day:' || p_user, date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC', 20, interval '1 day'
    union all select 'recommendations:global:day', date_trunc('day', v_now at time zone 'UTC') at time zone 'UTC', 200, interval '1 day'
  loop
    insert into private.catalog_limits as limits (bucket, window_start, hits)
      values (v_bucket, v_window, 1)
      on conflict (bucket) do update set
        window_start = case when limits.window_start < v_window then v_window else limits.window_start end,
        hits = case when limits.window_start < v_window then 1 else least(limits.hits + 1, v_limit + 1) end
      returning * into v_row;
    if v_row.hits > v_limit then
      v_retry := greatest(1, ceil(extract(epoch from v_window + v_duration - v_now))::integer);
      return v_retry;
    end if;
  end loop;
  return 0;
end;
$$;
create function public.recommendations_take_budget(p_user uuid)
returns integer language sql security invoker set search_path = '' as $$
  select private.recommendations_take_budget(p_user);
$$;
revoke all on function private.recommendations_take_budget(uuid), public.recommendations_take_budget(uuid) from public, anon, authenticated;
grant execute on function private.recommendations_take_budget(uuid), public.recommendations_take_budget(uuid) to service_role;
