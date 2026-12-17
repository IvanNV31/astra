-- AST-060: programar avisos como en Astra original. Cada dispositivo elige cuándo avisar
-- (al estrenarse, minutos, horas o días antes) por tipo de evento y, opcionalmente, por título.
-- También avisa de solicitudes de amistad. El envío pasa a ser cada 5 minutos.

-- Minutos respecto a la emisión (negativos = antes). Solo los valores que ofrece la interfaz.
create function private.valid_push_offsets(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(value) = 'array' and jsonb_array_length(value) <= 10
    and not exists (select 1 from jsonb_array_elements(value) e
      where jsonb_typeof(e) <> 'number' or e::text not in ('0','-5','-10','-15','-30','-60','-120','-1440','-2880','-10080'));
$$;

create function private.valid_push_timing(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(value) = 'object'
    and (select coalesce(bool_and(k in ('premieres', 'episodes')), true) from jsonb_object_keys(value) k)
    and private.valid_push_offsets(coalesce(value->'premieres', '[]'))
    and private.valid_push_offsets(coalesce(value->'episodes', '[]'));
$$;

-- Excepciones por título: { "<uuid del título>": [offsets] }. Una lista vacía apaga el aviso.
create function private.valid_push_title_timing(value jsonb) returns boolean
language sql immutable set search_path = '' as $$
  select jsonb_typeof(value) = 'object'
    and (select count(*) from jsonb_object_keys(value)) <= 300
    and not exists (select 1 from jsonb_each(value) e
      where e.key !~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' or not private.valid_push_offsets(e.value));
$$;

alter table public.push_subscriptions
  add column timing jsonb not null default '{"premieres":[-60],"episodes":[-60]}'::jsonb
    check (private.valid_push_timing(timing)),
  add column title_timing jsonb not null default '{}'::jsonb
    check (private.valid_push_title_timing(title_timing)),
  add column friends boolean not null default true;

grant select (timing, title_timing, friends) on public.push_subscriptions to authenticated;

drop function public.save_push_subscription(text, text, text, text, text, boolean, boolean, boolean);
create function public.save_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_language text,
  p_time_zone text, p_premieres boolean, p_episodes boolean, p_lists boolean,
  p_friends boolean default true, p_timing jsonb default null, p_title_timing jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_endpoint !~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([a-z0-9-]+\.)+push\.apple\.com|([a-z0-9-]+\.)+notify\.windows\.com)(:443)?/[^[:space:]#]+$' then
    raise exception 'Unsupported push endpoint' using errcode = '23514';
  end if;
  insert into public.push_subscriptions(user_id, endpoint, p256dh, auth, language, time_zone, premieres, episodes, lists, friends, timing, title_timing)
    values(actor, p_endpoint, p_p256dh, p_auth, p_language, p_time_zone, p_premieres, p_episodes, p_lists, coalesce(p_friends, true),
      coalesce(p_timing, '{"premieres":[-60],"episodes":[-60]}'::jsonb), coalesce(p_title_timing, '{}'::jsonb))
    on conflict(endpoint) do update set user_id = actor, p256dh = excluded.p256dh, auth = excluded.auth,
      language = excluded.language, time_zone = excluded.time_zone, premieres = excluded.premieres,
      episodes = excluded.episodes, lists = excluded.lists, friends = excluded.friends,
      -- Un cliente antiguo (sin horarios) no borra los que ya guardó otro más nuevo.
      timing = coalesce(p_timing, public.push_subscriptions.timing),
      title_timing = coalesce(p_title_timing, public.push_subscriptions.title_timing);
end;
$$;
revoke all on function public.save_push_subscription(text, text, text, text, text, boolean, boolean, boolean, boolean, jsonb, jsonb) from public, anon;
grant execute on function public.save_push_subscription(text, text, text, text, text, boolean, boolean, boolean, boolean, jsonb, jsonb) to authenticated;

-- Igual que antes, más los horarios del dispositivo y las solicitudes de amistad recientes.
create or replace function public.push_candidates() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'subscription', jsonb_build_object('id', s.id, 'userId', s.user_id, 'endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth,
      'language', s.language, 'timeZone', s.time_zone, 'premieres', s.premieres, 'episodes', s.episodes, 'lists', s.lists,
      'friends', s.friends, 'timing', s.timing, 'titleTiming', s.title_timing),
    'titles', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'name', t.name, 'mediaType', t.media_type, 'events', c.payload->'events'))
      from public.collection_states cs
      join public.titles t on t.id = cs.title_id
      cross join lateral (select cc.payload from public.catalog_cache cc
        where cc.provider = t.provider and cc.cache_key = 'v1:schedule:' || t.media_type || ':' || t.external_id
        order by (cc.language = case when s.language = 'en' then 'en-US' else 'es-ES' end) desc, cc.created_at desc limit 1) c
      where cs.user_id = s.user_id and cs.is_following), '[]'::jsonb),
    'invitations', case when s.lists then coalesce((select jsonb_agg(jsonb_build_object('listId', m.list_id, 'name', l.name))
      from public.list_members m join public.lists l on l.id = m.list_id
      where m.user_id = s.user_id and m.status = 'invited' and m.created_at > now() - interval '3 days'), '[]'::jsonb) else '[]'::jsonb end,
    'friendRequests', case when s.friends then coalesce((select jsonb_agg(jsonb_build_object('userId', p.id, 'username', p.username))
      from public.friendships f join public.profiles p on p.id = f.requester_id
      where f.addressee_id = s.user_id and f.status = 'pending' and f.created_at > now() - interval '3 days'), '[]'::jsonb) else '[]'::jsonb end
  )), '[]'::jsonb)
  from public.push_subscriptions s;
$$;
revoke all on function public.push_candidates() from public, anon, authenticated;
grant execute on function public.push_candidates() to service_role;

-- Los avisos «5 minutos antes» necesitan un programador frecuente. Si el proyecto ya tiene el
-- trabajo horario, solo se cambia su frecuencia (el destino y el secreto no se tocan).
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'cron') then
    perform cron.alter_job(job_id := j.jobid, schedule := '*/5 * * * *')
      from cron.job j where j.jobname = 'astra-notifications-hourly';
  end if;
end $$;
