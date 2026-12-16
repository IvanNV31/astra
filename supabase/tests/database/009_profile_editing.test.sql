begin;
set local search_path=public,extensions;
select no_plan();
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000091','{"username":"edit_owner"}'),
 ('00000000-0000-0000-0000-000000000092','{"username":"edit_other"}');
insert into storage.objects(bucket_id,name) values
 ('avatars','00000000-0000-0000-0000-000000000091/own.png'),
 ('avatars','00000000-0000-0000-0000-000000000092/other.png');
select is((select public from storage.buckets where id='avatars'),false,'Avatar bucket is private');
select is((select file_size_limit from storage.buckets where id='avatars'),5242880::bigint,'Server size limit is 5 MiB (GIF animados)');
select ok((select 'image/gif'=any(allowed_mime_types) from storage.buckets where id='avatars'),'GIF allowed for avatar and banner');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000091',true);
select lives_ok($$select update_own_profile('  Ana Nueva  ','EDIT_NEW')$$,'Owner edits and normalizes identity');
select is((select display_name from profiles),'Ana Nueva','Name persisted trimmed');
select is((select username from profiles),'edit_new','Handle persisted lower case');
select throws_ok($$select update_own_profile('Ana','edit_other')$$,'23505',null,'Occupied handle rejected atomically');
select is((select username from profiles),'edit_new','Rejected update preserves identity');
select throws_ok($$select update_own_profile(' ','valid_name')$$,'22023',null,'Empty name rejected');
select throws_ok($$select update_own_profile('Ana','bad-name')$$,'22023',null,'Invalid handle rejected');
select throws_ok($$select update_own_profile('Ana','edit_new','00000000-0000-0000-0000-000000000092/other.png',true)$$,'22023',null,'Cannot attach another account avatar');
select throws_ok($$update profiles set avatar_path='00000000-0000-0000-0000-000000000092/other.png'$$,'22023',null,'Direct update cannot bypass avatar ownership');
select lives_ok($$select update_own_profile('Ana','edit_new','00000000-0000-0000-0000-000000000091/own.png',true)$$,'Own avatar attaches');
select is((select avatar_path from profiles),'00000000-0000-0000-0000-000000000091/own.png','Avatar path persisted');
select is((select count(*) from storage.objects where bucket_id='avatars'),1::bigint,'Storage reads restricted to own folder');
select lives_ok($$select update_own_profile('Ana','edit_new',null,true)$$,'Owner can remove avatar');
select is((select avatar_path from profiles),null,'Removal persisted as null');
reset role;
set local role anon;
select throws_ok($$select update_own_profile('Bad','bad_edit')$$,'42501',null,'Anonymous edits rejected');
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000091',true);
select throws_ok($$update profiles set banner_path='x/y.png'$$,'42501',null,'Banner column is not directly writable');
select lives_ok($$select update_own_banner('00000000-0000-0000-0000-000000000091/own.png')$$,'Owner sets own banner');
select is((select banner_path from profiles where id='00000000-0000-0000-0000-000000000091'),'00000000-0000-0000-0000-000000000091/own.png','Banner persisted');
select throws_ok($$select update_own_banner('00000000-0000-0000-0000-000000000092/other.png')$$,'22023',null,'Foreign banner rejected');
select is(update_own_banner(null),'00000000-0000-0000-0000-000000000091/own.png','Removing banner returns previous path');
select * from finish();
rollback;
