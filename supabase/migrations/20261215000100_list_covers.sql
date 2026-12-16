-- AST-058: portada de lista como en Astra original. La foto vive en un bucket privado
-- por lista (`{list_id}/{uuid}.ext`): solo el propietario la sube o borra y cualquier
-- participante activo la lee. Rutas inmutables y aleatorias, como el avatar.
alter table public.lists add column cover_path text
  check (cover_path is null or char_length(cover_path) <= 200);
grant update (cover_path) on public.lists to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('list-covers','list-covers',false,2097152,array['image/png','image/jpeg','image/webp']);

-- Carpeta de un objeto como id de lista, sin fallar con nombres que no son uuid.
create function private.cover_list(object_name text) returns uuid
language sql immutable set search_path = '' as $$
  select case when (storage.foldername(object_name))[1] ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then (storage.foldername(object_name))[1]::uuid end;
$$;
revoke all on function private.cover_list(text) from public, anon, authenticated;
grant execute on function private.cover_list(text) to authenticated;

create policy list_covers_read on storage.objects for select to authenticated using
  (bucket_id='list-covers' and private.list_role(private.cover_list(name)) is not null);
create policy list_covers_insert on storage.objects for insert to authenticated with check
  (bucket_id='list-covers' and private.list_role(private.cover_list(name)) = 'owner');
create policy list_covers_delete on storage.objects for delete to authenticated using
  (bucket_id='list-covers' and private.list_role(private.cover_list(name)) = 'owner');

-- Una lista solo puede usar una foto subida a su propia carpeta.
create function private.guard_list_cover() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.cover_path is not null and not exists(select 1 from storage.objects where
    bucket_id='list-covers' and name=new.cover_path and (storage.foldername(name))[1]=new.id::text) then
    raise exception 'invalid_cover' using errcode='22023';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_list_cover() from public,anon,authenticated;
create trigger list_cover_guard before insert or update of cover_path on public.lists
  for each row execute function private.guard_list_cover();

-- La comparación usa la misma nota que la colección personal: una temporada con
-- episodios puntuados vale la media exacta de sus episodios, no la fila redondeada.
create or replace function public.get_list_detail(p_list uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare result jsonb;
begin
  if private.list_role(p_list) is null then
    raise exception 'list_forbidden' using errcode='42501';
  end if;
  with participants as (
    select l.owner_id as user_id,'owner'::text as role from public.lists l where l.id=p_list
    union all select m.user_id,m.role from public.list_members m where m.list_id=p_list and m.status='active'
  ), opinions as (
    -- One vote per person, even when that person rated several seasons.
    select r.title_id,r.user_id,avg(coalesce((select avg(e.score) from public.episode_ratings e
      where e.user_id=r.user_id and e.title_id=r.title_id and e.season_id=r.season_id),r.score)) as score
    from public.ratings r
    join participants p using(user_id) join public.list_items i on i.title_id=r.title_id and i.list_id=p_list
    group by r.title_id,r.user_id
  )
  select jsonb_build_object(
    'list', (select to_jsonb(l) from public.lists l where l.id=p_list),
    'role',private.list_role(p_list),
    'participants',coalesce((select jsonb_agg(jsonb_build_object('id',p.user_id,'role',p.role,
      'name',f.display_name,'username',f.username) order by (p.role='owner') desc,p.user_id)
      from participants p join public.profiles f on f.id=p.user_id),'[]'::jsonb),
    'titles',coalesce((select jsonb_agg(jsonb_build_object('id',t.id,'item',t.metadata,
      'opinions',coalesce((select jsonb_agg(jsonb_build_object('user_id',p.user_id,'score',o.score) order by p.user_id)
        from participants p left join opinions o on o.user_id=p.user_id and o.title_id=t.id),'[]'::jsonb),
      'average',(select avg(o.score) from opinions o where o.title_id=t.id),
      'difference',(select max(o.score)-min(o.score) from opinions o where o.title_id=t.id),
      'rated_count',(select count(*) from opinions o where o.title_id=t.id)) order by i.position,i.created_at,t.id)
      from public.list_items i join public.titles t on t.id=i.title_id where i.list_id=p_list),'[]'::jsonb)
  ) into result;
  return result;
end;
$$;
