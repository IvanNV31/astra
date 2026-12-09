-- AST-031/035: private avatar storage and atomic validated profile edits.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
  values('avatars','avatars',false,2097152,array['image/png','image/jpeg','image/webp']);
create policy avatars_read on storage.objects for select to authenticated using
  (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy avatars_insert on storage.objects for insert to authenticated with check
  (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy avatars_delete on storage.objects for delete to authenticated using
  (bucket_id='avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
-- Immutable random paths: no overwrite permission is needed.
create function public.update_own_profile(p_name text,p_username text,p_avatar text default null,p_change_avatar boolean default false)
returns public.profiles language plpgsql security definer set search_path='' as $$
declare profile public.profiles;
begin
  if (select auth.uid()) is null then raise exception 'profile_forbidden' using errcode='42501'; end if;
  if char_length(btrim(p_name)) not between 1 and 40 or p_name is null
    or lower(btrim(p_username)) !~ '^[a-z0-9_]{3,20}$' or p_username is null then
    raise exception 'invalid_profile' using errcode='22023';
  end if;
  if p_change_avatar and p_avatar is not null and not exists (
    select 1 from storage.objects where bucket_id='avatars' and name=p_avatar
      and (storage.foldername(name))[1]=(select auth.uid())::text) then
    raise exception 'invalid_avatar' using errcode='22023';
  end if;
  update public.profiles set display_name=btrim(p_name), username=lower(btrim(p_username)),
    avatar_path=case when p_change_avatar then p_avatar else avatar_path end
    where id=(select auth.uid()) returning * into profile;
  if not found then raise exception 'profile_missing' using errcode='42501'; end if;
  return profile;
end;
$$;
revoke all on function public.update_own_profile(text,text,text,boolean) from public,anon,authenticated;
grant execute on function public.update_own_profile(text,text,text,boolean) to authenticated;
-- Preserve existing owner-only metadata updates, with the same avatar ownership guard.
create function private.guard_profile_avatar() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.avatar_path is not null and not exists(select 1 from storage.objects where
    bucket_id='avatars' and name=new.avatar_path and (storage.foldername(name))[1]=new.id::text) then
    raise exception 'invalid_avatar' using errcode='22023';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_profile_avatar() from public,anon,authenticated;
create trigger profile_avatar_guard before update of avatar_path on public.profiles
  for each row execute function private.guard_profile_avatar();
