begin;
set local search_path=public,extensions;
select plan(7);

-- Las identidades nuevas no colisionan con fixtures existentes; toda la prueba se revierte.
set local role service_role;
select lives_ok($$select public.register_catalog_title('{"provider":"tmdb","externalId":"990013001","mediaType":"anime","name":"Anime con temporadas QA","seasons":[{"externalId":"990013011","number":1,"name":"Temporada 1","episodeCount":12},{"externalId":"990013012","number":2,"name":"Temporada 2","episodeCount":24}]}'::jsonb)$$,
 'TMDB anime registers through the real catalog RPC');
select is((select rating_mode from titles where provider='tmdb' and media_type='anime' and external_id='990013001'),'season','TMDB anime uses season ratings');
select is((select count(*) from title_seasons s join titles t on t.id=s.title_id where t.provider='tmdb' and t.media_type='anime' and t.external_id='990013001'),2::bigint,'Both real seasons are registered');
select lives_ok($$select public.register_catalog_title('{"provider":"tmdb","externalId":"990013001","mediaType":"anime","name":"Anime con temporadas QA","seasons":[{"externalId":"990013011","number":1,"name":"Temporada 1","episodeCount":12},{"externalId":"990013012","number":2,"name":"Temporada 2","episodeCount":24}]}'::jsonb)$$,
 'Registering the same anime again is idempotent');
select is((select count(*) from titles where provider='tmdb' and media_type='anime' and external_id='990013001'),1::bigint,'The anime title is not duplicated');
select lives_ok($$select public.register_catalog_title('{"provider":"anilist","externalId":"990013002","mediaType":"anime","name":"Anime AniList QA","seasons":[]}'::jsonb)$$,
 'AniList anime remains supported');
select throws_ok($$insert into titles(provider,external_id,media_type,rating_mode,name) values('anilist','990013003','series','season','Invalid provider pairing')$$,
 '23514',null,'AniList cannot register non-anime series');
reset role;
select * from finish();
rollback;
