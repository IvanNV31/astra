-- AST-025/029: comparison scoped to active participants and current list titles.
create function public.get_list_detail(p_list uuid) returns jsonb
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
    select r.title_id,r.user_id,avg(r.score) as score from public.ratings r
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
revoke all on function public.get_list_detail(uuid) from public,anon,authenticated;
grant execute on function public.get_list_detail(uuid) to authenticated;

-- Realtime carries only invalidation counters, never another account's ratings.
create table public.list_updates (
  list_id uuid primary key references public.lists(id) on delete cascade,
  version bigint not null default 1
);
alter table public.list_updates enable row level security;
revoke all on public.list_updates from public,anon,authenticated;
grant select on public.list_updates to authenticated;
grant all on public.list_updates to service_role;
create policy list_updates_read on public.list_updates for select to authenticated
  using(private.list_role(list_id) is not null);
insert into public.list_updates(list_id) select id from public.lists;

create function private.notify_list_update() returns trigger
language plpgsql security definer set search_path='' as $$
declare target uuid; author uuid; title uuid;
begin
  if tg_table_name='ratings' then
    author:=coalesce(new.user_id,old.user_id); title:=coalesce(new.title_id,old.title_id);
    insert into public.list_updates(list_id)
      select i.list_id from public.list_items i join public.lists l on l.id=i.list_id
      where i.title_id=title and (l.owner_id=author or exists(select 1 from public.list_members m
        where m.list_id=i.list_id and m.user_id=author and m.status='active'))
      order by i.list_id
      on conflict(list_id) do update set version=public.list_updates.version+1;
  else
    if tg_table_name='lists' then target:=coalesce(new.id,old.id);
    else target:=coalesce(new.list_id,old.list_id); end if;
    insert into public.list_updates(list_id) select id from public.lists where id=target
      on conflict(list_id) do update set version=public.list_updates.version+1;
  end if;
  return null;
end;
$$;
revoke all on function private.notify_list_update() from public,anon,authenticated;
create trigger list_ratings_update after insert or update or delete on public.ratings for each row execute function private.notify_list_update();
create trigger list_items_update after insert or update or delete on public.list_items for each row execute function private.notify_list_update();
create trigger list_members_update after insert or update or delete on public.list_members for each row execute function private.notify_list_update();
create trigger lists_update after insert or update on public.lists for each row execute function private.notify_list_update();
alter publication supabase_realtime add table public.list_updates;
