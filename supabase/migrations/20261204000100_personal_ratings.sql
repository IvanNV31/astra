-- AST-016/017: only the authenticated catalog backend registers provider metadata.
create function public.register_catalog_title(p_item jsonb) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  target public.titles;
  unit jsonb;
  mode text := case when p_item->>'mediaType' = 'movie' or
    (p_item->>'provider' = 'anilist' and p_item->>'format' = 'MOVIE') then 'title' else 'season' end;
begin
  if jsonb_typeof(p_item) <> 'object' or jsonb_array_length(p_item->'seasons') > 1000 then
    raise exception 'Invalid catalog metadata' using errcode = '23514';
  end if;
  insert into public.titles(provider, external_id, media_type, rating_mode, name, metadata)
    values(p_item->>'provider', p_item->>'externalId', p_item->>'mediaType', mode, p_item->>'name', p_item)
    on conflict(provider, media_type, external_id) do update set name = excluded.name, metadata = excluded.metadata
    returning * into target;
  if target.rating_mode = 'season' then
    if target.provider = 'anilist' then
      -- AniList Media is an actual release, not a numbered TV season. Never use seasonYear as a number.
      insert into public.title_seasons(title_id, provider, external_id, season_number, name, metadata)
        values(target.id, 'anilist', target.external_id, null, target.name,
          jsonb_build_object('episodeCount', p_item->'episodeCount', 'format', p_item->'format'))
        on conflict(title_id, provider, external_id) do update set name = excluded.name, metadata = excluded.metadata;
    else
      for unit in select value from jsonb_array_elements(p_item->'seasons') loop
        insert into public.title_seasons(title_id, provider, external_id, season_number, name, metadata)
          values(target.id, target.provider, unit->>'externalId', (unit->>'number')::integer, unit->>'name', unit)
          on conflict(title_id, provider, external_id) do update set name = excluded.name, metadata = excluded.metadata;
      end loop;
    end if;
  end if;
  return jsonb_build_object('id', target.id, 'ratingMode', target.rating_mode, 'seasons', coalesce(
    (select jsonb_agg(jsonb_build_object('id', s.id, 'externalId', s.external_id, 'number', s.season_number,
      'name', s.name, 'episodeCount', s.metadata->'episodeCount') order by s.season_number nulls last, s.external_id)
      from public.title_seasons s where s.title_id = target.id), '[]'::jsonb));
end;
$$;
revoke all on function public.register_catalog_title(jsonb) from public, anon, authenticated;
grant execute on function public.register_catalog_title(jsonb) to service_role;

-- AST-018/019: invoker preserves RLS, half-star constraints, title/season FK and unique identity.
-- The caller cannot supply a user ID. An explicit SET only updates the permitted score column.
create function public.set_personal_rating(p_title uuid, p_season uuid default null, p_score numeric default null) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if (select auth.uid()) is null then raise exception 'Authentication required' using errcode = '42501'; end if;
  if p_score is null then
    delete from public.ratings where user_id = (select auth.uid()) and title_id = p_title
      and season_id is not distinct from p_season;
  else
    insert into public.ratings(user_id, title_id, season_id, score)
      values((select auth.uid()), p_title, p_season, p_score)
      on conflict(user_id, title_id, season_id) do update set score = excluded.score;
  end if;
end;
$$;
revoke all on function public.set_personal_rating(uuid, uuid, numeric) from public, anon;
grant execute on function public.set_personal_rating(uuid, uuid, numeric) to authenticated;

create function private.rated_leaves_watchlist() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.collection_states set in_watchlist = false where user_id = new.user_id and title_id = new.title_id and in_watchlist;
  return new;
end;
$$;
revoke all on function private.rated_leaves_watchlist() from public, anon, authenticated;
create trigger rating_leaves_watchlist after insert or update on public.ratings
  for each row execute function private.rated_leaves_watchlist();
