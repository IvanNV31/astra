-- AST-058: subscriptions stay private and only trusted push services can be saved.
begin;
set local search_path = public, extensions;
select no_plan();
insert into auth.users(id,raw_user_meta_data) values
 ('00000000-0000-0000-0000-000000000583','{"username":"push_a"}'),
 ('00000000-0000-0000-0000-000000000584','{"username":"push_b"}');
select ok(not has_function_privilege('anon','public.save_push_subscription(text,text,text,text,text,boolean,boolean,boolean,boolean,jsonb,jsonb)','execute'),'Anonymous subscription is forbidden');
select ok(not has_function_privilege('authenticated','public.push_candidates()','execute'),'Only backend can obtain delivery candidates');
select ok(not has_table_privilege('authenticated','public.push_deliveries','select'),'Delivery bookkeeping is backend-only');
select ok(not has_column_privilege('authenticated','public.push_subscriptions','auth','select'),'Push authentication material is not exposed');
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000583',true);
select lives_ok($$select save_push_subscription('https://fcm.googleapis.com/fcm/send/fixture','abcdefghijklmnop','abcdefgh','es','America/Panama',true,true,true)$$,'Own browser can subscribe');
select is((select count(*) from push_subscriptions),1::bigint,'Owner can see own subscription metadata');
select is((select timing from push_subscriptions),'{"premieres":[-60],"episodes":[-60]}'::jsonb,'Older clients get the default reminder');
select lives_ok($$select save_push_subscription('https://fcm.googleapis.com/fcm/send/fixture','abcdefghijklmnop','abcdefgh','es','America/Panama',true,true,true,false,'{"premieres":[0,-1440],"episodes":[]}','{"00000000-0000-0000-0000-0000000005a1":[-30]}')$$,'Reminders can be programmed');
select is((select timing->'premieres' from push_subscriptions),'[0,-1440]'::jsonb,'Programmed reminders are stored');
select lives_ok($$select save_push_subscription('https://fcm.googleapis.com/fcm/send/fixture','abcdefghijklmnop','abcdefgh','es','America/Panama',true,true,true)$$,'An older client can still resubscribe');
select is((select title_timing from push_subscriptions),'{"00000000-0000-0000-0000-0000000005a1":[-30]}'::jsonb,'An older client keeps programmed reminders');
select throws_ok($$select save_push_subscription('https://fcm.googleapis.com/fcm/send/fixture','abcdefghijklmnop','abcdefgh','es','UTC',true,true,true,true,'{"episodes":[-7]}',null)$$,'23514',null,'Unknown reminder offsets are rejected');
select throws_ok($$select save_push_subscription('https://fcm.googleapis.com/fcm/send/fixture','abcdefghijklmnop','abcdefgh','es','UTC',true,true,true,true,null,'{"not-a-title":[0]}')$$,'23514',null,'Title reminders need a title id');
select throws_ok($$select save_push_subscription('https://127.0.0.1/private','abcdefghijklmnop','abcdefgh','es','UTC',true,true,true)$$,'23514',null,'Internal endpoints are rejected');
select throws_ok($$select save_push_subscription('https://fcm.googleapis.com.attacker.test/private','abcdefghijklmnop','abcdefgh','es','UTC',true,true,true)$$,'23514',null,'Lookalike push services are rejected');
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000584',true);
select is((select count(*) from push_subscriptions),0::bigint,'Other users cannot see the subscription');
delete from push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/fixture';
select set_config('request.jwt.claim.sub','00000000-0000-0000-0000-000000000583',true);
select is((select count(*) from push_subscriptions),1::bigint,'Other users cannot delete the subscription');
delete from push_subscriptions where endpoint='https://fcm.googleapis.com/fcm/send/fixture';
select is((select count(*) from push_subscriptions),0::bigint,'Owner can disable the subscription');
reset role;
insert into push_subscriptions(user_id,endpoint,p256dh,auth) values ('00000000-0000-0000-0000-000000000584','https://fcm.googleapis.com/fcm/send/b','abcdefghijklmnop','abcdefgh');
insert into friendships(requester_id,addressee_id) values ('00000000-0000-0000-0000-000000000583','00000000-0000-0000-0000-000000000584');
select is((select c->'friendRequests'->0->>'username' from jsonb_array_elements(push_candidates()) c where c->'subscription'->>'userId'='00000000-0000-0000-0000-000000000584'),'push_a','Pending friend requests reach the scheduler');
select * from finish();
rollback;
