-- AST-010/011/021/022: authenticated collections and list metadata permissions.
begin;
set local search_path = public, extensions;
select no_plan();
insert into auth.users (id, raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000061','{"username":"collection_qa_a"}'),
 ('00000000-0000-0000-0000-000000000062','{"username":"collection_qa_b"}'),
 ('00000000-0000-0000-0000-000000000063','{"username":"collection_qa_c"}');
insert into titles (id,provider,external_id,media_type,rating_mode,name)
 values ('10000000-0000-0000-0000-000000000061','tmdb','60001','movie','title','Collection fixture');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000061',true);
select lives_ok($$insert into favorites (user_id,title_id) values
 (auth.uid(),'10000000-0000-0000-0000-000000000061') on conflict (user_id,title_id) do nothing$$, 'Owner can save a favorite');
select lives_ok($$insert into favorites (user_id,title_id) values
 (auth.uid(),'10000000-0000-0000-0000-000000000061') on conflict (user_id,title_id) do nothing$$, 'Repeated save is idempotent');
select is((select count(*) from favorites),1::bigint,'One favorite per user and title');
select lives_ok($$insert into collection_states (user_id,title_id,in_watchlist) values
 (auth.uid(),'10000000-0000-0000-0000-000000000061',true) on conflict (user_id,title_id) do nothing$$,'Owner can save Por ver');
select lives_ok($$insert into collection_states (user_id,title_id,in_watchlist) values
 (auth.uid(),'10000000-0000-0000-0000-000000000061',true) on conflict (user_id,title_id) do nothing$$,'Repeating Por ver does not duplicate the title');
select is((select count(*) from collection_states),1::bigint,'One state per user and title');
select lives_ok($$insert into lists (id,owner_id,name) values
 ('30000000-0000-0000-0000-000000000061',auth.uid(),'Private list')$$,'Owner can create list');
select lives_ok($$update lists set name='Updated list', description='From the owner'$$,'Owner can edit name and description');
select throws_ok($$update lists set name='   '$$,'23514',null,'Whitespace alone is not a list name');
select throws_ok($$update lists set description=repeat('a',161)$$,'23514',null,'Overlong description rejected');
select lives_ok($$insert into list_members (list_id,user_id,role) values
 ('30000000-0000-0000-0000-000000000061','00000000-0000-0000-0000-000000000062','editor')$$,'Owner invites an editor');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000062',true);
select is((select count(*) from lists),0::bigint,'Invitation alone does not expose the list');
select is((select count(*) from favorites),0::bigint,'Another user cannot see favorites');
select is((select count(*) from collection_states),0::bigint,'Another user cannot see Por ver');
select lives_ok($$update list_members set status='active' where user_id=auth.uid()$$,'Invitee can accept');
select is((select name from lists),'Updated list','Active editor reads the saved list');
select results_eq($$update lists set name='Not the owner' returning name$$,array[]::text[],'Editor cannot edit list metadata');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000063',true);
select is((select count(*) from lists),0::bigint,'Outsider cannot read the active shared list');
reset role;
set local role anon;
select throws_ok('select * from favorites','42501',null,'Anonymous access to favorites denied');
select throws_ok('select * from collection_states','42501',null,'Anonymous access to Por ver denied');
select * from finish();
rollback;
