-- AST-006: identity, constraints and indexes. No demo data or credentials.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  avatar_path text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.titles (
  id uuid primary key default gen_random_uuid(),
  provider text not null check (provider in ('tmdb', 'anilist')),
  external_id text not null check (external_id ~ '^[1-9][0-9]*$'),
  media_type text not null check (media_type in ('movie', 'series', 'anime')),
  rating_mode text not null check (rating_mode in ('title', 'season')),
  name text not null check (char_length(btrim(name)) > 0),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  -- TMDB /movie/123 and /tv/123 are different titles.
  unique (provider, media_type, external_id),
  check ((provider = 'anilist' and media_type = 'anime') or
         (provider = 'tmdb' and media_type in ('movie', 'series'))),
  check ((media_type = 'movie' and rating_mode = 'title') or
         (media_type = 'series' and rating_mode = 'season') or media_type = 'anime')
);

create table public.title_seasons (
  id uuid primary key default gen_random_uuid(),
  title_id uuid not null references public.titles(id) on delete cascade,
  provider text not null check (provider in ('tmdb', 'anilist')),
  external_id text not null check (external_id ~ '^[1-9][0-9]*$'),
  season_number integer check (season_number >= 0),
  name text not null check (char_length(btrim(name)) > 0),
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  unique (title_id, provider, external_id),
  unique (title_id, season_number),
  unique (title_id, id)
);

create table public.catalog_cache (
  provider text not null check (provider in ('tmdb', 'anilist')),
  cache_key text not null check (char_length(btrim(cache_key)) > 0),
  language text not null default 'es' check (char_length(language) between 2 and 12),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null check (expires_at > created_at),
  primary key (provider, cache_key, language)
);
create index catalog_cache_expiry_idx on public.catalog_cache (expires_at);

create table public.ratings (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  season_id uuid,
  -- Unconstrained numeric avoids rounding an invalid value into a valid half star.
  score numeric not null check (score between 1 and 5 and mod(score * 2, 1) = 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (title_id, season_id) references public.title_seasons(title_id, id) on delete cascade,
  unique nulls not distinct (user_id, title_id, season_id)
);
create index ratings_title_season_idx on public.ratings (title_id, season_id);

create table public.collection_states (
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  in_watchlist boolean not null default false,
  is_following boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, title_id)
);
create index collection_states_title_idx on public.collection_states (title_id);

create table public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, title_id)
);
create index favorites_title_idx on public.favorites (title_id);

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 50),
  description text not null default '' check (char_length(description) <= 160),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index lists_owner_idx on public.lists (owner_id);

-- The owner is represented by lists.owner_id, never duplicated in list_members.
create table public.list_members (
  list_id uuid not null references public.lists(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  role text not null default 'viewer' check (role in ('viewer', 'editor')),
  status text not null default 'invited' check (status in ('invited', 'active')),
  created_at timestamptz not null default now(),
  primary key (list_id, user_id)
);
create index list_members_user_idx on public.list_members (user_id, status, list_id);

create table public.list_items (
  list_id uuid not null references public.lists(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  position integer not null default 0 check (position >= 0),
  created_at timestamptz not null default now(),
  primary key (list_id, title_id)
);
create index list_items_title_idx on public.list_items (title_id);

create table public.recommendation_cache (
  user_id uuid not null references public.profiles(id) on delete cascade,
  history_hash text not null check (history_hash ~ '^[a-f0-9]{64}$'),
  payload jsonb not null check (jsonb_typeof(payload) = 'object'),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null check (expires_at > created_at),
  primary key (user_id, history_hash)
);
create index recommendation_cache_expiry_idx on public.recommendation_cache (expires_at);

create function private.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_updated before update on public.profiles
for each row execute function private.touch_updated_at();
create trigger titles_updated before update on public.titles
for each row execute function private.touch_updated_at();
create trigger ratings_updated before update on public.ratings
for each row execute function private.touch_updated_at();
create trigger collection_states_updated before update on public.collection_states
for each row execute function private.touch_updated_at();
create trigger lists_updated before update on public.lists
for each row execute function private.touch_updated_at();

-- Auth + profile creation share one transaction; invalid/duplicate usernames abort signup.
create function private.create_profile() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  handle text := lower(btrim(new.raw_user_meta_data ->> 'username'));
begin
  if handle is null or handle = '' then
    handle := 'u_' || substr(replace(new.id::text, '-', ''), 1, 18);
  end if;
  insert into public.profiles (id, username, display_name)
  values (new.id, handle, coalesce(nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''), handle));
  return new;
end;
$$;
create trigger auth_user_profile after insert on auth.users
for each row execute function private.create_profile();

-- Check both the title's rating unit and the provenance of a season.
create function private.validate_season() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if not exists (select 1 from public.titles t
    where t.id = new.title_id and t.provider = new.provider and t.rating_mode = 'season') then
    raise exception 'Season requires a series title from the same provider' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger title_season_valid before insert or update on public.title_seasons
for each row execute function private.validate_season();

create function private.validate_rating() returns trigger
language plpgsql security definer set search_path = '' as $$
declare mode text;
begin
  select rating_mode into mode from public.titles where id = new.title_id;
  if (mode = 'title' and new.season_id is not null) or
     (mode = 'season' and new.season_id is null) then
    raise exception 'Rating must match title or season mode' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger rating_unit_valid before insert or update on public.ratings
for each row execute function private.validate_rating();

-- Catalog identity/rating unit must stay stable once users can reference it.
create function private.protect_title_identity() returns trigger
language plpgsql set search_path = '' as $$
begin
  if (new.provider, new.external_id, new.media_type, new.rating_mode) is distinct from
     (old.provider, old.external_id, old.media_type, old.rating_mode) then
    raise exception 'Catalog identity and rating mode are immutable' using errcode = '23514';
  end if;
  return new;
end;
$$;
create trigger title_identity_immutable before update on public.titles
for each row execute function private.protect_title_identity();

revoke all on all functions in schema private from public, anon, authenticated;
