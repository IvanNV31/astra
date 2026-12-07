-- AST-023/024/028: scoped invitations and explicit, idempotent list selection.
create function public.invite_to_list(p_list uuid, p_username text, p_role text default 'viewer')
returns void language plpgsql security definer set search_path = '' as $$
declare target uuid;
begin
  -- Serialize invitations/acceptances on the same parent used by membership_guard.
  perform 1 from public.lists where id = p_list and owner_id = (select auth.uid()) for update;
  if not found then raise exception 'list_forbidden' using errcode = '42501'; end if;
  if p_role is null or p_role not in ('viewer','editor') then
    raise exception 'invalid_role' using errcode = '22023';
  end if;
  select id into target from public.profiles
    where username = lower(trim(leading '@' from btrim(p_username)));
  if target is null or target = (select auth.uid()) then
    raise exception 'recipient_unavailable' using errcode = '22023';
  end if;
  insert into public.list_members(list_id,user_id,role) values(p_list,target,p_role)
    on conflict (list_id,user_id) do nothing;
end;
$$;

create function public.get_list_access() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'invitations', coalesce((select jsonb_agg(jsonb_build_object(
      'list_id',l.id,'name',l.name,'owner_username',p.username,'role',m.role) order by l.id)
      from public.list_members m join public.lists l on l.id=m.list_id
      join public.profiles p on p.id=l.owner_id
      where m.user_id=(select auth.uid()) and m.status='invited'), '[]'::jsonb),
    'members', coalesce((select jsonb_agg(jsonb_build_object(
      'list_id',m.list_id,'user_id',m.user_id,'username',p.username,'role',m.role,'status',m.status) order by m.list_id,m.user_id)
      from public.list_members m join public.lists l on l.id=m.list_id
      join public.profiles p on p.id=m.user_id
      where l.owner_id=(select auth.uid())), '[]'::jsonb));
$$;

create function public.set_list_item(p_list uuid, p_title uuid, p_selected boolean)
returns void language plpgsql security definer set search_path = '' as $$
begin
  perform 1 from public.lists where id=p_list for update;
  if not found or coalesce(private.list_role(p_list),'') not in ('owner','editor') then
    raise exception 'list_forbidden' using errcode = '42501';
  end if;
  if p_selected is null then raise exception 'invalid_selection' using errcode = '22023'; end if;
  if p_selected then
    insert into public.list_items(list_id,title_id) values(p_list,p_title)
      on conflict (list_id,title_id) do nothing;
  else
    delete from public.list_items where list_id=p_list and title_id=p_title;
  end if;
end;
$$;

-- Save a new list and its draft selection together, so failures leave no partial list.
create function public.create_personal_list(p_id uuid, p_name text, p_description text, p_titles uuid[] default '{}')
returns void language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.lists(id,owner_id,name,description)
    values(p_id,(select auth.uid()),p_name,p_description);
  insert into public.list_items(list_id,title_id)
    select p_id,id from unnest(p_titles) id on conflict (list_id,title_id) do nothing;
end;
$$;
revoke all on function public.invite_to_list(uuid,text,text), public.get_list_access(),
  public.set_list_item(uuid,uuid,boolean),public.create_personal_list(uuid,text,text,uuid[]) from public,anon,authenticated;
grant execute on function public.invite_to_list(uuid,text,text), public.get_list_access(),
  public.set_list_item(uuid,uuid,boolean),public.create_personal_list(uuid,text,text,uuid[]) to authenticated;
