-- AST-059: amigos, comentarios por título y nota general de Astra.
-- Feed y publicaciones siguen fuera de la entrega. Los datos de otra cuenta solo se leen
-- mediante funciones security definer que comprueban la amistad aceptada; las tablas
-- solo exponen las filas propias.

create table public.friendships (
  requester_id uuid not null references public.profiles(id) on delete cascade,
  addressee_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (requester_id, addressee_id),
  check (requester_id <> addressee_id)
);
-- Una sola relación por pareja, la pida quien la pida.
create unique index friendships_pair_idx on public.friendships (least(requester_id, addressee_id), greatest(requester_id, addressee_id));
create index friendships_addressee_idx on public.friendships (addressee_id, status);

create table public.reviews (
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 1000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);
create index reviews_title_idx on public.reviews (title_id);

alter table public.friendships enable row level security;
alter table public.reviews enable row level security;
revoke all on public.friendships, public.reviews from public, anon, authenticated;
grant all on public.friendships, public.reviews to service_role;
grant select on public.friendships, public.reviews to authenticated;
create policy friendships_own on public.friendships for select to authenticated
  using ((select auth.uid()) in (requester_id, addressee_id));
create policy reviews_own on public.reviews for select to authenticated
  using (user_id = (select auth.uid()));

create function private.are_friends(a uuid, b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.friendships f where f.status = 'accepted'
    and least(f.requester_id, f.addressee_id) = least(a, b) and greatest(f.requester_id, f.addressee_id) = greatest(a, b));
$$;
revoke all on function private.are_friends(uuid, uuid) from public, anon, authenticated;

-- Enviar solicitud por @usuario. Si la otra persona ya te la había enviado, queda aceptada.
create function public.request_friend(p_username text) returns text
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); target uuid; existing public.friendships;
begin
  if actor is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  select id into target from public.profiles where username = lower(btrim(ltrim(p_username, '@')));
  if target is null then raise exception 'friend_not_found' using errcode = 'P0002'; end if;
  if target = actor then raise exception 'friend_self' using errcode = '22023'; end if;
  select * into existing from public.friendships f
    where least(f.requester_id, f.addressee_id) = least(actor, target) and greatest(f.requester_id, f.addressee_id) = greatest(actor, target);
  if existing.requester_id is null then
    insert into public.friendships (requester_id, addressee_id) values (actor, target);
    return 'pending';
  end if;
  if existing.status = 'pending' and existing.addressee_id = actor then
    update public.friendships set status = 'accepted', responded_at = now()
      where requester_id = existing.requester_id and addressee_id = existing.addressee_id;
    return 'accepted';
  end if;
  return existing.status;
end;
$$;

create function public.respond_friend(p_user uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if p_accept then
    update public.friendships set status = 'accepted', responded_at = now()
      where requester_id = p_user and addressee_id = actor and status = 'pending';
  else
    delete from public.friendships where requester_id = p_user and addressee_id = actor and status = 'pending';
  end if;
end;
$$;

-- Quitar amistad o cancelar una solicitud propia.
create function public.remove_friend(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  delete from public.friendships
    where (requester_id = actor and addressee_id = p_user) or (requester_id = p_user and addressee_id = actor);
end;
$$;

create function public.get_friends() returns jsonb
language sql stable security definer set search_path = '' as $$
  with mine as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as other,
      f.status, f.requester_id = auth.uid() as outgoing, coalesce(f.responded_at, f.created_at) as since
    from public.friendships f where auth.uid() in (f.requester_id, f.addressee_id)
  )
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', p.id, 'username', p.username, 'display_name', p.display_name,
    'status', case when m.status = 'accepted' then 'accepted' when m.outgoing then 'outgoing' else 'incoming' end,
    'rated', case when m.status = 'accepted' then (select count(distinct r.title_id) from public.ratings r where r.user_id = p.id) else null end,
    'since', m.since) order by m.status, p.display_name), '[]'::jsonb)
  from mine m join public.profiles p on p.id = m.other;
$$;

-- Lo que calificó y comentó una amistad aceptada.
create function public.get_friend_ratings(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if auth.uid() is null or not private.are_friends(auth.uid(), p_user) then
    raise exception 'friend_forbidden' using errcode = '42501';
  end if;
  with opinions as (
    select r.title_id, avg(r.score) as score, max(r.updated_at) as updated_at from public.ratings r where r.user_id = p_user group by r.title_id
  ), entries as (
    select coalesce(o.title_id, v.title_id) as title_id, o.score, v.body, greatest(o.updated_at, v.updated_at) as updated_at
    from opinions o full join (select * from public.reviews where user_id = p_user) v on v.title_id = o.title_id
  )
  select jsonb_build_object(
    'profile', (select jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name) from public.profiles p where p.id = p_user),
    'titles', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'item', t.metadata, 'score', e.score, 'review', e.body, 'updated_at', e.updated_at)
      order by e.updated_at desc nulls last) from entries e join public.titles t on t.id = e.title_id), '[]'::jsonb)
  ) into result;
  return result;
end;
$$;

-- Ficha: nota general de Astra (todas las cuentas, un voto por persona), notas y
-- comentarios de amistades y el comentario propio.
create function public.get_title_social(p_title uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  with votes as (
    select r.user_id, avg(r.score) as score from public.ratings r where r.title_id = p_title group by r.user_id
  ), friends as (
    select case when f.requester_id = auth.uid() then f.addressee_id else f.requester_id end as id
    from public.friendships f where f.status = 'accepted' and auth.uid() in (f.requester_id, f.addressee_id)
  )
  select jsonb_build_object(
    'average', (select avg(score) from votes),
    'count', (select count(*) from votes),
    'mine', (select body from public.reviews where user_id = auth.uid() and title_id = p_title),
    'friends', coalesce((select jsonb_agg(jsonb_build_object('id', p.id, 'username', p.username, 'display_name', p.display_name,
        'score', v.score, 'review', rv.body, 'updated_at', rv.updated_at) order by rv.updated_at desc nulls last, p.display_name)
      from friends fr join public.profiles p on p.id = fr.id
      left join votes v on v.user_id = fr.id
      left join public.reviews rv on rv.user_id = fr.id and rv.title_id = p_title
      where v.score is not null or rv.body is not null), '[]'::jsonb)
  ) where auth.uid() is not null;
$$;

-- Guardar o borrar (texto vacío) el comentario propio de un título.
create function public.save_review(p_title uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); clean text := btrim(coalesce(p_body, ''));
begin
  if actor is null then raise exception 'not_authenticated' using errcode = '42501'; end if;
  if char_length(clean) > 1000 then raise exception 'review_too_long' using errcode = '22001'; end if;
  if clean = '' then
    delete from public.reviews where user_id = actor and title_id = p_title;
  else
    insert into public.reviews (user_id, title_id, body) values (actor, p_title, clean)
      on conflict (user_id, title_id) do update set body = excluded.body, updated_at = now();
  end if;
end;
$$;

revoke all on function public.request_friend(text), public.respond_friend(uuid, boolean), public.remove_friend(uuid),
  public.get_friends(), public.get_friend_ratings(uuid), public.get_title_social(uuid), public.save_review(uuid, text)
  from public, anon, authenticated;
grant execute on function public.request_friend(text), public.respond_friend(uuid, boolean), public.remove_friend(uuid),
  public.get_friends(), public.get_friend_ratings(uuid), public.get_title_social(uuid), public.save_review(uuid, text)
  to authenticated;
