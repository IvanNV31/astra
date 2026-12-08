begin;
set local search_path=public,extensions;
select no_plan();
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000081','{"username":"compare_owner"}'),
 ('00000000-0000-0000-0000-000000000082','{"username":"compare_editor"}'),
 ('00000000-0000-0000-0000-000000000083','{"username":"compare_reader"}'),
 ('00000000-0000-0000-0000-000000000084','{"username":"compare_outsider"}'),
 ('00000000-0000-0000-0000-000000000085','{"username":"compare_pending"}');
insert into titles(id,provider,external_id,media_type,rating_mode,name) values
 ('10000000-0000-0000-0000-000000000081','tmdb','80001','movie','title','Movie'),
 ('10000000-0000-0000-0000-000000000082','tmdb','80002','series','season','Series'),
 ('10000000-0000-0000-0000-000000000083','anilist','80003','anime','season','Empty anime'),
 ('10000000-0000-0000-0000-000000000084','tmdb','80004','movie','title','Other movie');
insert into title_seasons(id,title_id,provider,external_id,season_number,name) values
 ('20000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000082','tmdb','81001',1,'One'),
 ('20000000-0000-0000-0000-000000000082','10000000-0000-0000-0000-000000000082','tmdb','81002',2,'Two');
insert into lists(id,owner_id,name) values('30000000-0000-0000-0000-000000000081','00000000-0000-0000-0000-000000000081','Comparison');
insert into list_items(list_id,title_id) values
 ('30000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000081'),
 ('30000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000082'),
 ('30000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000083');
insert into list_members(list_id,user_id,role,status) values
 ('30000000-0000-0000-0000-000000000081','00000000-0000-0000-0000-000000000082','editor','active'),
 ('30000000-0000-0000-0000-000000000081','00000000-0000-0000-0000-000000000083','viewer','active'),
 ('30000000-0000-0000-0000-000000000081','00000000-0000-0000-0000-000000000085','viewer','invited');
insert into ratings(user_id,title_id,season_id,score) values
 ('00000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000081',null,4),
 ('00000000-0000-0000-0000-000000000082','10000000-0000-0000-0000-000000000081',null,2),
 ('00000000-0000-0000-0000-000000000084','10000000-0000-0000-0000-000000000081',null,1),
 ('00000000-0000-0000-0000-000000000085','10000000-0000-0000-0000-000000000081',null,5),
 ('00000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000082','20000000-0000-0000-0000-000000000081',1),
 ('00000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000082','20000000-0000-0000-0000-000000000082',5),
 ('00000000-0000-0000-0000-000000000082','10000000-0000-0000-0000-000000000082','20000000-0000-0000-0000-000000000081',5),
 ('00000000-0000-0000-0000-000000000081','10000000-0000-0000-0000-000000000084',null,5);
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000083',true);
create temporary table response as select get_list_detail('30000000-0000-0000-0000-000000000081') data;
select is((select data->>'role' from response),'viewer','Reader role comes from server');
select is((select jsonb_array_length(data->'participants') from response),3,'Only owner and active participants');
select is((select jsonb_array_length(data->'titles') from response),3,'Only current list titles');
select is((select (t->>'average')::numeric from response,jsonb_array_elements(data->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000081'),3::numeric,'Average excludes outsiders and pending invitees');
select is((select (t->>'difference')::numeric from response,jsonb_array_elements(data->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000081'),2::numeric,'Divergence is max minus min');
select is((select (t->>'average')::numeric from response,jsonb_array_elements(data->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000082'),4::numeric,'One contribution per person after season averages');
select is((select t->>'average' from response,jsonb_array_elements(data->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000083'),null,'No notes means null average');
select is((select (t->>'rated_count')::integer from response,jsonb_array_elements(data->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000083'),0,'Missing opinions are not zero ratings');
select is((select count(*) from ratings),0::bigint,'Comparison does not open raw ratings');
select is((select count(*) from profiles),1::bigint,'Comparison does not open raw profiles');
select is((select count(*) from list_updates),1::bigint,'Active participant can read invalidation counter');
select throws_ok($$update list_updates set version=999$$,'42501',null,'Clients cannot forge invalidations');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000082',true);
select lives_ok($$select set_personal_rating('10000000-0000-0000-0000-000000000081',null,4)$$,'Participant can change own score');
select is((select (t->>'difference')::numeric from jsonb_array_elements(get_list_detail('30000000-0000-0000-0000-000000000081')->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000081'),0::numeric,'Unanimity is zero divergence');
select lives_ok($$select set_personal_rating('10000000-0000-0000-0000-000000000081')$$,'Participant removes own note');
select is((select (t->>'rated_count')::integer from jsonb_array_elements(get_list_detail('30000000-0000-0000-0000-000000000081')->'titles') t where t->>'id'='10000000-0000-0000-0000-000000000081'),1,'One opinion is distinguished');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000085',true);
select throws_ok($$select get_list_detail('30000000-0000-0000-0000-000000000081')$$,'42501',null,'Pending invitation cannot compare');
select is((select count(*) from list_updates),0::bigint,'Pending invitation cannot read live counters');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000084',true);
select throws_ok($$select get_list_detail('30000000-0000-0000-0000-000000000081')$$,'42501',null,'Outsider cannot compare');
select is((select count(*) from list_updates),0::bigint,'Outsider cannot read live counters');
reset role;
select ok(exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='list_updates'),'Invalidation counters published');
select ok(not exists(select 1 from pg_publication_tables where pubname='supabase_realtime' and tablename='ratings'),'Raw ratings are not published');
set local role anon;
select throws_ok($$select get_list_detail('30000000-0000-0000-0000-000000000081')$$,'42501',null,'Anonymous comparison denied');
select * from finish();
rollback;
