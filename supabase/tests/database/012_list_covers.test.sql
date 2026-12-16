begin;
set local search_path=public,extensions;
select no_plan();
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000121','{"username":"cover_owner"}'),
 ('00000000-0000-0000-0000-000000000122','{"username":"cover_editor"}'),
 ('00000000-0000-0000-0000-000000000123','{"username":"cover_pending"}'),
 ('00000000-0000-0000-0000-000000000124','{"username":"cover_outsider"}');
insert into lists(id,owner_id,name) values
 ('30000000-0000-0000-0000-000000000121','00000000-0000-0000-0000-000000000121','Con portada'),
 ('30000000-0000-0000-0000-000000000122','00000000-0000-0000-0000-000000000124','Ajena');
insert into list_members(list_id,user_id,role,status) values
 ('30000000-0000-0000-0000-000000000121','00000000-0000-0000-0000-000000000122','editor','active'),
 ('30000000-0000-0000-0000-000000000121','00000000-0000-0000-0000-000000000123','viewer','invited');
insert into storage.objects(bucket_id,name) values
 ('list-covers','30000000-0000-0000-0000-000000000121/cover.png'),
 ('list-covers','30000000-0000-0000-0000-000000000122/other.png');
select is((select public from storage.buckets where id='list-covers'),false,'Cover bucket is private');
select is((select file_size_limit from storage.buckets where id='list-covers'),2097152::bigint,'Server size limit is 2 MiB');

set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000121',true);
select throws_ok($$update lists set cover_path='30000000-0000-0000-0000-000000000122/other.png' where id='30000000-0000-0000-0000-000000000121'$$,
  '22023',null,'A list cannot point at another list cover');
select throws_ok($$update lists set cover_path='30000000-0000-0000-0000-000000000121/missing.png' where id='30000000-0000-0000-0000-000000000121'$$,
  '22023',null,'A list cannot point at a missing upload');
select lives_ok($$update lists set cover_path='30000000-0000-0000-0000-000000000121/cover.png' where id='30000000-0000-0000-0000-000000000121'$$,
  'Owner attaches own list cover');
select is((select count(*) from storage.objects where bucket_id='list-covers'),1::bigint,'Owner reads only covers of lists they access');
select lives_ok($$insert into storage.objects(bucket_id,name) values('list-covers','30000000-0000-0000-0000-000000000121/new.webp')$$,'Owner uploads to own list folder');
select throws_ok($$insert into storage.objects(bucket_id,name) values('list-covers','30000000-0000-0000-0000-000000000122/new.webp')$$,
  '42501',null,'Owner cannot upload into another list folder');
select throws_ok($$insert into storage.objects(bucket_id,name) values('list-covers','not-a-list/new.webp')$$,
  '42501',null,'Folders that are not list ids are rejected');

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000122',true);
select is((select cover_path from lists where id='30000000-0000-0000-0000-000000000121'),'30000000-0000-0000-0000-000000000121/cover.png','Active participant sees the cover path');
select is((select count(*) from storage.objects where bucket_id='list-covers' and name='30000000-0000-0000-0000-000000000121/cover.png'),1::bigint,'Active participant reads the cover');
select throws_ok($$insert into storage.objects(bucket_id,name) values('list-covers','30000000-0000-0000-0000-000000000121/editor.png')$$,
  '42501',null,'Editors cannot change the cover');
select is_empty($$update lists set cover_path=null where id='30000000-0000-0000-0000-000000000121' returning id$$,'Editors cannot clear the cover');

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000123',true);
select is((select count(*) from storage.objects where bucket_id='list-covers'),0::bigint,'Pending invitees cannot read covers yet');

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000124',true);
select is((select count(*) from storage.objects where bucket_id='list-covers' and name like '30000000-0000-0000-0000-000000000121/%'),0::bigint,'Outsiders cannot read the cover');

select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000121',true);
select lives_ok($$update lists set cover_path=null where id='30000000-0000-0000-0000-000000000121'$$,'Owner removes the cover');
select is((select cover_path from lists where id='30000000-0000-0000-0000-000000000121'),null,'Removal persisted as null');
reset role;

-- La comparación usa la media exacta de episodios, como la colección personal.
insert into titles(id,provider,external_id,media_type,rating_mode,name) values
 ('10000000-0000-0000-0000-000000000121','tmdb','120001','series','season','Episodes');
insert into title_seasons(id,title_id,provider,external_id,season_number,name) values
 ('20000000-0000-0000-0000-000000000121','10000000-0000-0000-0000-000000000121','tmdb','121001',1,'One');
insert into list_items(list_id,title_id) values('30000000-0000-0000-0000-000000000121','10000000-0000-0000-0000-000000000121');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000122',true);
select set_episode_rating('10000000-0000-0000-0000-000000000121','20000000-0000-0000-0000-000000000121',1,4);
select set_episode_rating('10000000-0000-0000-0000-000000000121','20000000-0000-0000-0000-000000000121',2,4);
select set_episode_rating('10000000-0000-0000-0000-000000000121','20000000-0000-0000-0000-000000000121',3,3);
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000121',true);
select is((select (o->>'score')::numeric(4,3) from jsonb_array_elements(get_list_detail('30000000-0000-0000-0000-000000000121')->'titles'->0->'opinions') o
  where o->>'user_id'='00000000-0000-0000-0000-000000000122'),3.667::numeric(4,3),'Participant score keeps episode precision');
select * from finish();
rollback;
