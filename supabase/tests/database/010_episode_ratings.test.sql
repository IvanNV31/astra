-- AST-058: per-episode ratings derive the season rating.
begin;
set local search_path = public, extensions;
select no_plan();
insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000581', '{"username":"episode_a"}'),
 ('00000000-0000-0000-0000-000000000582', '{"username":"episode_b"}');
select lives_ok($$select register_catalog_title('{"provider":"tmdb","externalId":"58001","mediaType":"series","name":"Series","genres":[],"seasons":[{"externalId":"58101","number":1,"name":"Season 1","episodeCount":3}]}'::jsonb)$$, 'Series registered');
select ok(not has_function_privilege('anon','public.set_episode_rating(uuid,uuid,integer,numeric)','execute'),'Anonymous episode RPC is forbidden');
select ok(has_table_privilege('service_role','public.episode_ratings','select,insert,update,delete'),'Backend can administer episode ratings');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000581',true);
select lives_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),1,4)$$,'Episode can be rated');
select lives_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),2,2.5)$$,'Second episode can be rated');
select is((select score from ratings),3.5::numeric,'Season score is the rounded episode mean');
select lives_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),2,5)$$,'Episode rating can be edited');
select is((select count(*) from episode_ratings),2::bigint,'Edit never duplicates an episode');
select is((select score from ratings),4.5::numeric,'Season follows the edited mean');
select throws_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),3,2.25)$$,'23514',null,'Quarter star is invalid');
select throws_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),0,3)$$,'23514',null,'Episode zero is invalid');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000582',true);
select is((select count(*) from episode_ratings),0::bigint,'Other users cannot read episode ratings');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000581',true);
select lives_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),1)$$,'Omitted score deletes an episode');
select lives_ok($$select set_episode_rating((select id from titles where external_id='58001'),(select id from title_seasons where external_id='58101'),2)$$,'Last episode can be removed');
select is((select count(*) from ratings),0::bigint,'Season rating disappears without episodes');
select * from finish();
rollback;
