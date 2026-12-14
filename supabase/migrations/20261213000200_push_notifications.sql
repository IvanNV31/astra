-- AST-058: Web Push for episodes, premieres and list invitations.
-- A browser endpoint belongs to one account at a time: subscribing from another account
-- on the same device moves it, so the previous account stops receiving pushes there.
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and char_length(endpoint) <= 2048),
  p256dh text not null check (char_length(p256dh) between 16 and 256),
  auth text not null check (char_length(auth) between 8 and 64),
  language text not null default 'es' check (language in ('es', 'en')),
  time_zone text not null default 'UTC' check (char_length(time_zone) between 1 and 64),
  premieres boolean not null default true,
  episodes boolean not null default true,
  lists boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id);
create trigger push_subscriptions_updated before update on public.push_subscriptions
for each row execute function private.touch_updated_at();
alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select (id, endpoint, language, time_zone, premieres, episodes, lists, created_at, updated_at), delete
  on public.push_subscriptions to authenticated;
grant all on public.push_subscriptions to service_role;
create policy push_subscriptions_own on public.push_subscriptions for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Sent notifications, so a scheduled run never repeats one. Server-only.
create table public.push_deliveries (
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null check (char_length(event_key) between 1 and 200),
  sent_at timestamptz not null default now(),
  primary key (user_id, event_key)
);
alter table public.push_deliveries enable row level security;
revoke all on public.push_deliveries from public, anon, authenticated;
grant all on public.push_deliveries to service_role;

create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_language text,
  p_time_zone text, p_premieres boolean, p_episodes boolean, p_lists boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)(:443)?/[^[:space:]#]+$' then
    raise exception 'Unsupported push endpoint' using errcode = '23514';
  end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, language, time_zone, premieres, episodes, lists)
    values(actor, p_endpoint, p_p256dh, p_auth, p_language, p_time_zone, p_premieres, p_episodes, p_lists)
    on conflict(endpoint) do update set user_id = actor, p256dh = excluded.p256dh, auth = excluded.auth,
      language = excluded.language, time_zone = excluded.time_zone, premieres = excluded.premieres,
      episodes = excluded.episodes, lists = excluded.lists;
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text, text, boolean, boolean, boolean) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text, boolean, boolean, boolean) to authenticated;

-- Everything a scheduled run needs: each subscription with the followed titles' cached
-- schedules and recent invitations. Schedules come from the catalog cache the app fills.
create function public.push_candidates() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'subscription', jsonb_build_object('id', s.id, 'userId', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'language', s.language, 'timeZone', s.time_zone, 'premieres', s.premieres, 'episodes', s.episodes, 'lists', s.lists),
    'titles', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'mediaType', t.media_type, 'events', c.payload->'events'))
      from public.collection_states cs
      join public.titles t on t.id = cs.title_id
      cross join lateral (select cc.payload from public.catalog_cache cc
        where cc.provider = t.provider and cc.cache_key = 'v1:schedule:' || t.media_type || ':' || t.external_id
        order by (cc.language = case when s.language = 'en' then 'en-US' else 'es-ES' end) desc, cc.created_at desc limit 1) c
      where cs.user_id = s.user_id and cs.is_following), '[]'::jsonb),
    'invitations', case when s.lists then coalesce((select jsonb_agg(jsonb_build_object('listId', m.list_id, 'name', l.name))
      from public.list_members m join public.lists l on l.id = m.list_id
      where m.user_id = s.user_id and m.status = 'invited' and m.created_at > now() - interval '3 days'), '[]'::jsonb) else '[]'::jsonb end
  )), '[]'::jsonb)
  from public.push_subscriptions s;
$$;
revoke all on function public.push_candidates() from public, anon, authenticated;
grant execute on function public.push_candidates() to service_role;
