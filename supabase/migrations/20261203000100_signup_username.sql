-- AST-005: disclose only handle availability, never another profile or email.
create function private.username_available(candidate text) returns boolean
language sql stable security definer set search_path = '' as $$
  select candidate ~ '^[a-z0-9_]{3,20}$'
    and not exists (select 1 from public.profiles where username = candidate);
$$;
revoke all on function private.username_available(text) from public;
grant usage on schema private to anon;
grant execute on function private.username_available(text) to anon, authenticated;

create function public.username_available(candidate text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(private.username_available(candidate), false);
$$;
revoke all on function public.username_available(text) from public;
grant execute on function public.username_available(text) to anon, authenticated;
comment on function public.username_available(text) is
  'Public registration availability check; uniqueness remains enforced transactionally by profiles.';
