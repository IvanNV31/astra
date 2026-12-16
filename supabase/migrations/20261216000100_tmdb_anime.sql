-- AST-058: el anime nuevo llega de TMDB como serie (temporadas y episodios en una sola
-- ficha, como Astra original). Las fichas AniList ya registradas se conservan.
do $$
declare
  rule text;
begin
  select conname into rule from pg_catalog.pg_constraint
    where conrelid = 'public.titles'::regclass and contype = 'c'
      and pg_catalog.pg_get_constraintdef(oid) like '%anilist%' and pg_catalog.pg_get_constraintdef(oid) like '%media_type%';
  if rule is null then raise exception 'titles provider/media_type check not found'; end if;
  execute format('alter table public.titles drop constraint %I', rule);
end;
$$;
alter table public.titles add constraint titles_provider_media_type_check check (
  (provider = 'anilist' and media_type = 'anime') or
  (provider = 'tmdb' and media_type in ('movie', 'series', 'anime')));
