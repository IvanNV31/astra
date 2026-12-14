-- AST-058: per-episode ratings. The season rating becomes the rounded mean of its
-- rated episodes so lists, comparison and recommendations keep reading `ratings`.
create table public.episode_ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  title_id uuid not null references public.titles(id) on delete cascade,
  season_id uuid not null,
  episode_number integer not null check (episode_number between 1 and 10000),
  score numeric not null check (score between 1 and 5 and mod(score * 2, 1) = 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (title_id, season_id) references public.title_seasons(title_id, id) on delete cascade,
  primary key (user_id, title_id, season_id, episode_number)
);
create index episode_ratings_season_idx on public.episode_ratings (title_id, season_id);
create trigger episode_ratings_updated before update on public.episode_ratings
for each row execute function private.touch_updated_at();

alter table public.episode_ratings enable row level security;
revoke all on public.episode_ratings from public, anon;
grant select, delete on public.episode_ratings to authenticated;
grant insert (user_id, title_id, season_id, episode_number, score), update (score)
  on public.episode_ratings to authenticated;
grant all on public.episode_ratings to service_role;
create policy episode_ratings_own on public.episode_ratings for all to authenticated
using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create function public.set_episode_rating(p_title uuid, p_season uuid, p_episode integer, p_score numeric default null)
returns void
language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := (select auth.uid());
  mean numeric;
begin
  if actor is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  -- Serialize concurrent episode changes before deriving this account's season mean.
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(actor::text || ':' || p_title::text || ':' || p_season::text, 0));
  if p_score is null then
    delete from public.episode_ratings where user_id = actor and title_id = p_title
      and season_id = p_season and episode_number = p_episode;
  else
    insert into public.episode_ratings(user_id, title_id, season_id, episode_number, score)
      values(actor, p_title, p_season, p_episode, p_score)
      on conflict(user_id, title_id, season_id, episode_number) do update set score = excluded.score;
  end if;
  select avg(score) into mean from public.episode_ratings
    where user_id = actor and title_id = p_title and season_id = p_season;
  if mean is null then
    delete from public.ratings where user_id = actor and title_id = p_title and season_id = p_season;
  else
    insert into public.ratings(user_id, title_id, season_id, score)
      values(actor, p_title, p_season, least(5, greatest(1, round(mean * 2) / 2)))
      on conflict(user_id, title_id, season_id) do update set score = excluded.score;
  end if;
end;
$$;
revoke all on function public.set_episode_rating(uuid, uuid, integer, numeric) from public, anon;
grant execute on function public.set_episode_rating(uuid, uuid, integer, numeric) to authenticated;
