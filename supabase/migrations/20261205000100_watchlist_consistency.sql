-- AST-018/019: a stale client must not put a rated title back in Por ver.
-- Serialize before tuple locks: row-level locks taken in opposite table order
-- (ratings → collection_states versus collection_states → ratings) can deadlock.
create table private.personal_collection_locks (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  version bigint not null default 0
);
alter table private.personal_collection_locks enable row level security;
revoke all on private.personal_collection_locks from public, anon, authenticated;
grant all on private.personal_collection_locks to service_role;

create function private.serialize_personal_collection() returns trigger
language plpgsql security definer set search_path = '' as $$
declare actor uuid := (select auth.uid());
begin
  if actor is not null then
    -- A write, rather than just an advisory lock, also detects an outdated
    -- REPEATABLE READ snapshot. Such a transaction must retry, never commit stale data.
    insert into private.personal_collection_locks(user_id) values(actor)
      on conflict(user_id) do update set version = private.personal_collection_locks.version + 1;
  end if;
  return null;
end;
$$;
revoke all on function private.serialize_personal_collection() from public, anon, authenticated;
create trigger ratings_serialize_personal before insert or update or delete on public.ratings
  for each statement execute function private.serialize_personal_collection();
create trigger collection_serialize_personal before insert or update or delete on public.collection_states
  for each statement execute function private.serialize_personal_collection();

create function private.guard_rated_watchlist() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  -- Reject forged ownership before inspecting another account's ratings.
  if (select auth.uid()) is not null and new.user_id <> (select auth.uid()) then
    raise exception 'Only the owner can change the collection' using errcode = '42501';
  end if;
  if new.in_watchlist and exists(select 1 from public.ratings r
      where r.user_id = new.user_id and r.title_id = new.title_id) then
    new.in_watchlist := false;
  end if;
  return new;
end;
$$;
revoke all on function private.guard_rated_watchlist() from public, anon, authenticated;
create trigger collection_watchlist_valid before insert or update on public.collection_states
  for each row execute function private.guard_rated_watchlist();

-- Repair inconsistent rows left by older clients; preserve following and all notes.
update public.collection_states c set in_watchlist = false
  where c.in_watchlist and exists(select 1 from public.ratings r
    where r.user_id = c.user_id and r.title_id = c.title_id);
