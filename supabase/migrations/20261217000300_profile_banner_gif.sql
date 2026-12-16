-- AST-059: portada del perfil editable como el avatar, y GIF animados para ambos.
-- Mismo bucket privado `avatars` (carpeta del dueño); los GIF no se recodifican, así que el
-- límite sube a 5 MiB.
update storage.buckets set file_size_limit = 5242880,
  allowed_mime_types = array['image/png','image/jpeg','image/webp','image/gif']
  where id = 'avatars';

alter table public.profiles add column banner_path text;

create function private.guard_profile_banner() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.banner_path is not null and not exists(select 1 from storage.objects where
    bucket_id = 'avatars' and name = new.banner_path and (storage.foldername(name))[1] = new.id::text) then
    raise exception 'invalid_banner' using errcode = '22023';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_profile_banner() from public, anon, authenticated;
create trigger profile_banner_guard before update of banner_path on public.profiles
  for each row execute function private.guard_profile_banner();

-- Cambia o quita (null) la portada propia; devuelve la ruta anterior para borrarla.
create function public.update_own_banner(p_banner text default null) returns text
language plpgsql security definer set search_path = '' as $$
declare actor uuid := auth.uid(); previous text;
begin
  if actor is null then raise exception 'profile_forbidden' using errcode = '42501'; end if;
  select banner_path into previous from public.profiles where id = actor for update;
  if not found then raise exception 'profile_missing' using errcode = '42501'; end if;
  update public.profiles set banner_path = p_banner where id = actor;
  return previous;
end;
$$;
revoke all on function public.update_own_banner(text) from public, anon, authenticated;
grant execute on function public.update_own_banner(text) to authenticated;
