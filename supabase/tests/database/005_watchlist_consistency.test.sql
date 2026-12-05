begin;
set local search_path = public, extensions;
select no_plan();
insert into auth.users(id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000051', '{"username":"watchlist_a"}'),
 ('00000000-0000-0000-0000-000000000052', '{"username":"watchlist_b"}');
insert into titles(id,provider,external_id,media_type,rating_mode,name) values
 ('10000000-0000-0000-0000-000000000051','tmdb','50001','movie','title','Watchlist movie'),
 ('10000000-0000-0000-0000-000000000052','tmdb','50002','series','season','Watchlist series');
insert into title_seasons(id,title_id,provider,external_id,season_number,name) values
 ('20000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000052','tmdb','50003',1,'Season');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000051',true);
select throws_ok('select * from private.personal_collection_locks','42501',null,'Clients cannot read serialization state');
select ok(not has_function_privilege('authenticated','private.serialize_personal_collection()','execute'),'Clients cannot invoke coordination helper');
select set_personal_rating('10000000-0000-0000-0000-000000000051',null,4.5);
select lives_ok($$insert into collection_states(user_id,title_id,in_watchlist,is_following) values
 ('00000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000051',true,true)$$,'Stale insert is accepted with canonical state');
select is((select in_watchlist from collection_states),false,'Already-rated movie cannot enter Por ver through insert');
select is((select is_following from collection_states),true,'Normalization preserves following');
select lives_ok($$update collection_states set in_watchlist=true$$,'Stale update is normalized');
select is((select in_watchlist from collection_states),false,'Already-rated movie cannot enter Por ver through update');
select is((select score from ratings),4.5::numeric,'Watchlist normalization preserves the rating');
select throws_ok($$insert into collection_states(user_id,title_id,in_watchlist) values
 ('00000000-0000-0000-0000-000000000052','10000000-0000-0000-0000-000000000052',true)$$,'42501',null,'Forged owner is rejected before inspecting private ratings');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000052',true);
select lives_ok($$insert into collection_states(user_id,title_id,in_watchlist) values
 ('00000000-0000-0000-0000-000000000052','10000000-0000-0000-0000-000000000051',true)$$,'Another account may save the same unrated movie');
select is((select in_watchlist from collection_states),true,'Another account rating does not affect own watchlist');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000051',true);
select set_personal_rating('10000000-0000-0000-0000-000000000051');
select lives_ok('update collection_states set in_watchlist=true','Watchlist is available after the last rating is removed');
select is((select in_watchlist from collection_states),true,'Unrated title can return to Por ver');
select set_personal_rating('10000000-0000-0000-0000-000000000052','20000000-0000-0000-0000-000000000051',3.5);
select lives_ok($$insert into collection_states(user_id,title_id,in_watchlist) values
 ('00000000-0000-0000-0000-000000000051','10000000-0000-0000-0000-000000000052',true)$$,'Season-rated series uses the same invariant');
select is((select in_watchlist from collection_states where title_id='10000000-0000-0000-0000-000000000052'),false,'Any rated season excludes the series from Por ver');
select * from finish();
rollback;
