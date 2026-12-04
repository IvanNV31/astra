-- AST-006: explicit grants plus RLS. private is not exposed by PostgREST.
revoke create on schema public from public, anon, authenticated;
create function private.list_role(target_list uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case when l.owner_id = (select auth.uid()) then 'owner' else
    (select m.role from public.list_members m where m.list_id = l.id
      and m.user_id = (select auth.uid()) and m.status = 'active') end
  from public.lists l where l.id = target_list;
$$;
revoke all on function private.list_role(uuid) from public, anon, authenticated;
grant execute on function private.list_role(uuid) to authenticated;

-- Update/lock the parent so concurrent REPEATABLE READ transactions also conflict.
create function private.guard_membership() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  list_owner uuid;
  actor uuid := (select auth.uid());
begin
  -- BEFORE triggers run before the RLS WITH CHECK: authorize before inspecting capacity.
  if actor is not null then
    if (tg_op = 'INSERT' or actor <> new.user_id) and
       private.list_role(new.list_id) is distinct from 'owner' then
      raise exception 'Only the owner can manage invitations' using errcode = '42501';
    end if;
  end if;
  update public.lists set updated_at = now() where id = new.list_id
    returning owner_id into list_owner;
  if new.user_id = list_owner then
    raise exception 'Owner is already a participant' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' and actor is not null then
    if new.status is distinct from old.status and actor <> new.user_id then
      raise exception 'Only the invited user can accept' using errcode = '42501';
    end if;
    if actor = new.user_id and (new.role is distinct from old.role or
        old.status <> 'invited' or new.status <> 'active') then
      raise exception 'Invitation only permits acceptance without changing role' using errcode = '42501';
    end if;
  end if;
  if new.status = 'active' and (select count(*) from public.list_members
      where list_id = new.list_id and status = 'active' and user_id <> new.user_id) >= 4 then
    raise exception 'List allows at most five active participants including owner' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function private.guard_membership() from public, anon, authenticated;
create trigger membership_guard before insert or update on public.list_members
for each row execute function private.guard_membership();

alter table public.profiles enable row level security;
alter table public.titles enable row level security;
alter table public.title_seasons enable row level security;
alter table public.catalog_cache enable row level security;
alter table public.ratings enable row level security;
alter table public.collection_states enable row level security;
alter table public.favorites enable row level security;
alter table public.lists enable row level security;
alter table public.list_members enable row level security;
alter table public.list_items enable row level security;
alter table public.recommendation_cache enable row level security;

revoke all on public.profiles, public.titles, public.title_seasons, public.catalog_cache,
  public.ratings, public.collection_states, public.favorites, public.lists,
  public.list_members, public.list_items, public.recommendation_cache from public, anon, authenticated;
grant all on public.profiles, public.titles, public.title_seasons, public.catalog_cache,
  public.ratings, public.collection_states, public.favorites, public.lists,
  public.list_members, public.list_items, public.recommendation_cache to service_role;

grant select on public.titles, public.title_seasons to anon, authenticated;
create policy titles_read on public.titles for select to anon, authenticated using (true);
create policy seasons_read on public.title_seasons for select to anon, authenticated using (true);
-- catalog_cache has no client grants or policies; backend only.

grant select on public.profiles to authenticated;
grant update (username, display_name, avatar_path) on public.profiles to authenticated;
create policy profiles_read on public.profiles for select to authenticated using (id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select, delete on public.ratings to authenticated;
grant insert (id, user_id, title_id, season_id, score), update (score) on public.ratings to authenticated;
create policy ratings_own on public.ratings for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, delete on public.collection_states to authenticated;
grant insert (user_id, title_id, in_watchlist, is_following), update (in_watchlist, is_following)
on public.collection_states to authenticated;
create policy collection_own on public.collection_states for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, delete on public.favorites to authenticated;
grant insert (user_id, title_id) on public.favorites to authenticated;
create policy favorites_own on public.favorites for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

grant select, delete on public.lists to authenticated;
grant insert (id, owner_id, name, description), update (name, description) on public.lists to authenticated;
create policy lists_read on public.lists for select to authenticated
using (private.list_role(id) is not null);
create policy lists_insert on public.lists for insert to authenticated
with check (owner_id = (select auth.uid()));
create policy lists_update on public.lists for update to authenticated
using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy lists_delete on public.lists for delete to authenticated
using (owner_id = (select auth.uid()));

grant select, delete on public.list_members to authenticated;
grant insert (list_id, user_id, role), update (role, status) on public.list_members to authenticated;
create policy members_read on public.list_members for select to authenticated
using (user_id = (select auth.uid()) or private.list_role(list_id) is not null);
create policy members_invite on public.list_members for insert to authenticated
with check (private.list_role(list_id) = 'owner' and status = 'invited');
create policy members_update on public.list_members for update to authenticated
using (private.list_role(list_id) = 'owner' or (user_id = (select auth.uid()) and status = 'invited'))
with check (private.list_role(list_id) = 'owner' or (user_id = (select auth.uid()) and status = 'active'));
create policy members_delete on public.list_members for delete to authenticated
using (private.list_role(list_id) = 'owner' or user_id = (select auth.uid()));

grant select, delete on public.list_items to authenticated;
grant insert (list_id, title_id, position), update (position) on public.list_items to authenticated;
create policy items_read on public.list_items for select to authenticated
using (private.list_role(list_id) is not null);
create policy items_insert on public.list_items for insert to authenticated
with check (private.list_role(list_id) in ('owner', 'editor'));
create policy items_update on public.list_items for update to authenticated
using (private.list_role(list_id) in ('owner', 'editor'))
with check (private.list_role(list_id) in ('owner', 'editor'));
create policy items_delete on public.list_items for delete to authenticated
using (private.list_role(list_id) in ('owner', 'editor'));

grant select on public.recommendation_cache to authenticated;
create policy recommendations_read on public.recommendation_cache for select to authenticated
using (user_id = (select auth.uid()) and expires_at > now());

-- No policy exposes another user's raw ratings, even to shared-list members.
-- Scoped comparisons and username invitations will be implemented in AST-029/028.
