-- AST-006. Real PostgreSQL roles/RLS; fixtures and assertions roll back together.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select no_plan();

insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000001', '{"username":"alice","display_name":"Alice"}'),
 ('00000000-0000-0000-0000-000000000002', '{"username":"bob","display_name":"Bob"}'),
 ('00000000-0000-0000-0000-000000000003', '{"username":"carol"}'),
 ('00000000-0000-0000-0000-000000000004', '{"username":"outsider"}'),
 ('00000000-0000-0000-0000-000000000005', '{"username":"invitee"}'),
 ('00000000-0000-0000-0000-000000000006', '{"username":"six"}'),
 ('00000000-0000-0000-0000-000000000007', '{"username":"seven"}'),
 ('00000000-0000-0000-0000-000000000008', '{}');

select is((select count(*) from profiles), 8::bigint, 'Auth creates profiles atomically');
select matches((select username from profiles where id = '00000000-0000-0000-0000-000000000008'),
 '^u_', 'Missing metadata gets a valid deterministic handle');
select throws_ok($$insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000009', '{"username":"ALICE"}')$$,
 '23505', null, 'Username uniqueness includes normalized Auth metadata');
select is((select count(*) from auth.users where id = '00000000-0000-0000-0000-000000000009'),
 0::bigint, 'Failed profile creation leaves no Auth orphan');
select throws_ok($$insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000009', '{"username":"bad!"}')$$,
 '23514', null, 'Invalid handles cannot create an account');

insert into titles (id, provider, external_id, media_type, rating_mode, name) values
 ('10000000-0000-0000-0000-000000000001', 'tmdb', '42', 'movie', 'title', 'Movie fixture'),
 ('10000000-0000-0000-0000-000000000002', 'tmdb', '42', 'series', 'season', 'Series fixture'),
 ('10000000-0000-0000-0000-000000000003', 'anilist', '42', 'anime', 'season', 'Anime fixture'),
 ('10000000-0000-0000-0000-000000000004', 'tmdb', '99', 'movie', 'title', 'Private rating fixture'),
 ('10000000-0000-0000-0000-000000000005', 'tmdb', '99', 'series', 'season', 'Other series'),
 ('10000000-0000-0000-0000-000000000006', 'anilist', '99', 'anime', 'title', 'Anime movie fixture');
select is((select count(*) from titles where external_id = '42'), 3::bigint,
 'Provider and TMDB movie/TV namespaces do not collide');
select throws_ok($$insert into titles (provider, external_id, media_type, rating_mode, name)
 values ('tmdb', '42', 'movie', 'title', 'Duplicate')$$, '23505', null, 'Duplicate catalog identity rejected');
select throws_ok($$update titles set rating_mode = 'title' where id =
 '10000000-0000-0000-0000-000000000002'$$, '23514', null, 'Rating unit cannot silently change');
insert into title_seasons (id, title_id, provider, external_id, season_number, name) values
 ('20000000-0000-0000-0000-000000000001', '10000000-0000-0000-0000-000000000002', 'tmdb', '8001', 1, 'Season one'),
 ('20000000-0000-0000-0000-000000000002', '10000000-0000-0000-0000-000000000005', 'tmdb', '8002', 1, 'Other season'),
 ('20000000-0000-0000-0000-000000000003', '10000000-0000-0000-0000-000000000003', 'anilist', '42', null, 'Verified anime entry');
select throws_ok($$insert into title_seasons (title_id, provider, external_id, name) values
 ('10000000-0000-0000-0000-000000000001', 'tmdb', '8003', 'Invalid')$$,
 '23514', null, 'Movies cannot acquire invented seasons');
select throws_ok($$insert into title_seasons (title_id, provider, external_id, name) values
 ('10000000-0000-0000-0000-000000000002', 'anilist', '8003', 'Invalid')$$,
 '23514', null, 'Season provider must match its title');

insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',4.5),
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000001',3),
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004',2);
select throws_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001',5)$$,
 '23505', null, 'NULL season cannot duplicate a movie rating');
select throws_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004',0)$$,
 '23514', null, 'Zero is not an unscored rating');
select throws_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004',5.5)$$,
 '23514', null, 'Scores above five rejected');
select throws_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004',4.49)$$,
 '23514', null, 'Invalid precision is rejected instead of rounding to 4.5');
select throws_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000004','NaN')$$,
 '23514', null, 'Non-finite score rejected');
select throws_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002',4)$$,
 '23514', null, 'Series require a season');
select throws_ok($$insert into ratings (user_id, title_id, season_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001','20000000-0000-0000-0000-000000000001',4)$$,
 '23514', null, 'Movie scores cannot reference seasons');
select throws_ok($$insert into ratings (user_id, title_id, season_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000002',4)$$,
 '23503', null, 'Composite foreign key rejects a season from another series');
select lives_ok($$insert into ratings (user_id, title_id, season_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002','20000000-0000-0000-0000-000000000001',3.5)$$,
 'Verified season accepts half stars');
select lives_ok($$insert into ratings (user_id, title_id, score) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000006',4)$$,
 'Anime movies use title-level ratings');

insert into favorites (user_id, title_id) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004');
insert into collection_states (user_id, title_id, in_watchlist, is_following) values
 ('00000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002',false,true),
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004',true,false);
insert into lists (id, owner_id, name) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001','Shared fixture'),
 ('30000000-0000-0000-0000-000000000002','00000000-0000-0000-0000-000000000002','Bob private fixture');
insert into list_members (list_id, user_id, role, status) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000002','editor','active'),
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000003','viewer','active');
insert into list_items (list_id, title_id) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000001'),
 ('30000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000004');
insert into catalog_cache (provider, cache_key, payload, expires_at)
 values ('tmdb','movie/42','{}',now() + interval '1 hour');
insert into recommendation_cache (user_id, history_hash, payload, expires_at) values
 ('00000000-0000-0000-0000-000000000001', repeat('a',64),'{}',now()+interval '1 hour'),
 ('00000000-0000-0000-0000-000000000002', repeat('b',64),'{}',now()+interval '1 hour');
insert into recommendation_cache (user_id, history_hash, payload, created_at, expires_at) values
 ('00000000-0000-0000-0000-000000000001', repeat('c',64),'{}',now()-interval '2 hours',now()-interval '1 hour');

select is((select count(*) from pg_class c join pg_namespace n on n.oid=c.relnamespace
 where n.nspname='public' and c.relname in ('profiles','titles','title_seasons','catalog_cache',
 'ratings','collection_states','favorites','lists','list_members','list_items','recommendation_cache')
 and c.relrowsecurity), 11::bigint, 'All eleven app tables enable RLS');
select ok(not has_function_privilege('anon','private.list_role(uuid)','execute'), 'Anon cannot invoke membership helper');
select ok(not has_function_privilege('authenticated','private.create_profile()','execute'), 'Auth trigger is not directly executable');
select ok(not has_schema_privilege('authenticated','public','create'), 'Clients cannot create API objects');

set local role anon;
select is((select count(*) from titles), 6::bigint, 'Anon can read public title metadata');
select throws_ok('select * from profiles','42501',null,'Anon cannot read profiles');
select throws_ok('select * from ratings','42501',null,'Anon cannot read ratings');
select throws_ok('select * from lists','42501',null,'Anon cannot read lists');
select throws_ok('select * from catalog_cache','42501',null,'Anon cannot read backend cache');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
set local role authenticated;
select is((select count(*) from profiles),1::bigint,'Alice only reads her profile');
select is((select count(*) from ratings),3::bigint,'Alice only reads her ratings');
select is((select count(*) from favorites),1::bigint,'Alice only reads her favorites');
select is((select count(*) from collection_states),1::bigint,'Alice only reads her collection');
select is((select count(*) from lists),1::bigint,'Alice cannot read Bob private list');
select is((select count(*) from list_items),1::bigint,'Alice cannot read Bob private list contents');
select is((select count(*) from recommendation_cache),1::bigint,'Only own unexpired recommendations visible');
select throws_ok($$insert into ratings (user_id,title_id,score) values
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000006',5)$$,
 '42501',null,'Cannot insert another user rating');
select throws_ok($$insert into favorites (user_id,title_id) values
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000006')$$,
 '42501',null,'Cannot insert another user favorite');
select throws_ok($$insert into collection_states (user_id,title_id) values
 ('00000000-0000-0000-0000-000000000002','10000000-0000-0000-0000-000000000006')$$,
 '42501',null,'Cannot write another user collection');
select throws_ok($$insert into lists (owner_id,name) values
 ('00000000-0000-0000-0000-000000000002','Impersonated')$$,'42501',null,'Cannot create a list for another owner');
select results_eq($$update ratings set score=5 where user_id='00000000-0000-0000-0000-000000000002' returning score$$,
 'select null::numeric where false','Foreign rating update affects no rows');
select results_eq($$delete from favorites where user_id='00000000-0000-0000-0000-000000000002' returning title_id$$,
 'select null::uuid where false','Foreign favorite deletion affects no rows');
select results_eq($$update collection_states set is_following=true where user_id='00000000-0000-0000-0000-000000000002' returning title_id$$,
 'select null::uuid where false','Foreign collection update affects no rows');
select results_eq($$update profiles set display_name='Hacked' where id='00000000-0000-0000-0000-000000000002' returning id$$,
 'select null::uuid where false','Foreign profile update affects no rows');
select throws_ok($$update lists set owner_id='00000000-0000-0000-0000-000000000002'
 where id='30000000-0000-0000-0000-000000000001'$$,'42501',null,'Owner cannot transfer ownership through a column update');
select throws_ok($$update ratings set user_id='00000000-0000-0000-0000-000000000002'$$,
 '42501',null,'Rating ownership is immutable for clients');
select throws_ok($$insert into titles (provider,external_id,media_type,rating_mode,name)
 values ('tmdb','888','movie','title','Poisoned')$$,'42501',null,'Client cannot poison catalog');
select throws_ok('select * from catalog_cache','42501',null,'Authenticated client cannot read backend cache');
select throws_ok($$insert into recommendation_cache (user_id,history_hash,payload,expires_at) values
 ('00000000-0000-0000-0000-000000000001',repeat('d',64),'{}',now()+interval '1 hour')$$,
 '42501',null,'Client cannot fabricate recommendation cache');
select lives_ok($$update profiles set display_name='Alice Updated' where id='00000000-0000-0000-0000-000000000001'$$,
 'Owner can update own profile');
select lives_ok($$update ratings set score=5 where title_id='10000000-0000-0000-0000-000000000001'$$,
 'Owner can update own score');
select lives_ok($$update lists set name='Renamed' where id='30000000-0000-0000-0000-000000000001'$$,
 'Owner can rename list');
select lives_ok($$insert into list_members (list_id,user_id,role) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000005','viewer')$$,
 'Owner can invite a viewer');
select throws_ok($$insert into list_members (list_id,user_id) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000001')$$,
 '23514',null,'Owner cannot be counted twice');
select throws_ok($$update list_members set status='active' where user_id='00000000-0000-0000-0000-000000000005'$$,
 '42501',null,'Owner cannot accept an invitation for its recipient');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000002';
set local role authenticated;
select is((select count(*) from lists),2::bigint,'Editor sees shared list and own private list without policy recursion');
select is((select count(*) from ratings),2::bigint,'Shared list does not expose Alice raw ratings');
select is((select score from ratings where title_id='10000000-0000-0000-0000-000000000001'),3::numeric,
 'Foreign update did not change Bob rating');
select is((select display_name from profiles),'Bob','Foreign update did not change Bob profile');
select lives_ok($$insert into list_items (list_id,title_id) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002')$$,'Editor can add content');
select lives_ok($$update list_items set position=1 where list_id='30000000-0000-0000-0000-000000000001'$$,
 'Editor can order content');
select results_eq($$update lists set name='Editor takeover' where id='30000000-0000-0000-0000-000000000001' returning id$$,
 'select null::uuid where false','Editor cannot edit list metadata');
select results_eq($$delete from lists where id='30000000-0000-0000-0000-000000000001' returning id$$,
 'select null::uuid where false','Editor cannot delete shared list');
select throws_ok($$insert into list_members (list_id,user_id) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006')$$,
 '42501',null,'Editor cannot invite members');
select results_eq($$update list_members set role='editor' where user_id='00000000-0000-0000-0000-000000000003' returning user_id$$,
 'select null::uuid where false','Editor cannot promote viewer');
select lives_ok($$delete from list_items where list_id='30000000-0000-0000-0000-000000000001'
 and title_id='10000000-0000-0000-0000-000000000002'$$,'Editor can remove content');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000003';
set local role authenticated;
select is((select count(*) from list_items),1::bigint,'Viewer can read shared content');
select throws_ok($$insert into list_items (list_id,title_id) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002')$$,
 '42501',null,'Viewer cannot add content');
select results_eq($$delete from list_items returning title_id$$,'select null::uuid where false','Viewer cannot delete content');
select results_eq($$update list_members set role='editor' where user_id='00000000-0000-0000-0000-000000000003' returning user_id$$,
 'select null::uuid where false','Active viewer cannot escalate own role');
select lives_ok($$insert into ratings (user_id,title_id,score) values
 ('00000000-0000-0000-0000-000000000003','10000000-0000-0000-0000-000000000001',2.5)$$,
 'Viewer can maintain own personal ratings');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000004';
set local role authenticated;
select is((select count(*) from lists),0::bigint,'Outsider sees no lists');
select is((select count(*) from list_members),0::bigint,'Outsider sees no membership');
select is((select count(*) from list_items),0::bigint,'Outsider sees no list content');
select is((select count(*) from ratings),0::bigint,'Outsider sees no other ratings');
select is((select count(*) from recommendation_cache),0::bigint,'Outsider sees no recommendations');
select throws_ok($$insert into list_members (list_id,user_id) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000004')$$,
 '42501',null,'Outsider cannot self-invite');
select throws_ok($$insert into list_items (list_id,title_id) values
 ('30000000-0000-0000-0000-000000000001','10000000-0000-0000-0000-000000000002')$$,
 '42501',null,'Outsider cannot add content');
select results_eq($$delete from lists returning id$$,'select null::uuid where false','Outsider cannot delete lists');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
set local role authenticated;
select is((select count(*) from list_members),1::bigint,'Invitee only sees own pending invitation');
select is((select count(*) from lists),0::bigint,'Pending invitation grants no list access');
select is((select count(*) from list_items),0::bigint,'Pending invitation grants no content access');
select throws_ok($$update list_members set status='active', role='editor' where user_id='00000000-0000-0000-0000-000000000005'$$,
 '42501',null,'Invitee cannot escalate role while accepting');
select lives_ok($$update list_members set status='active' where user_id='00000000-0000-0000-0000-000000000005'$$,
 'Invitee can accept own invitation');
select is((select count(*) from lists),1::bigint,'Accepted viewer now reads the list');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
set local role authenticated;
insert into list_members (list_id,user_id) values
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000006'),
 ('30000000-0000-0000-0000-000000000001','00000000-0000-0000-0000-000000000007');
reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000006';
set local role authenticated;
select lives_ok($$update list_members set status='active' where user_id='00000000-0000-0000-0000-000000000006'$$,
 'Fifth participant including owner can join');
reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000007';
set local role authenticated;
select throws_ok($$update list_members set status='active' where user_id='00000000-0000-0000-0000-000000000007'$$,
 '23514',null,'Sixth participant is rejected');
select is((select status from list_members where user_id='00000000-0000-0000-0000-000000000007'),
 'invited','Failed acceptance preserves invitation');
reset role;

set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000001';
set local role authenticated;
delete from list_members where user_id='00000000-0000-0000-0000-000000000005';
reset role;
set local request.jwt.claim.sub = '00000000-0000-0000-0000-000000000005';
set local role authenticated;
select is((select count(*) from lists),0::bigint,'Removing membership revokes list access immediately');
select is((select count(*) from list_items),0::bigint,'Removing membership revokes content access immediately');
reset role;

set local request.jwt.claim.sub = '';
set local role authenticated;
select is((select count(*) from profiles),0::bigint,'Authenticated role without uid has no profile access');
select is((select count(*) from lists),0::bigint,'Authenticated role without uid has no list access');
select is((select count(*) from ratings),0::bigint,'Authenticated role without uid has no rating access');
reset role;
set local role service_role;
select is((select count(*) from catalog_cache),1::bigint,'Backend role can read catalog cache');
reset role;

select * from finish();
rollback;
