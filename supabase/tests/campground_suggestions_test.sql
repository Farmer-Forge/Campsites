-- Tests for 20261226231100_campground_suggestions.sql (MDC design Part C).
-- They use their own square "state" (MN) and made-up names ("zq"), never the real boundaries, so they
-- don't depend on the dev seed. Run on ralph from the repo root: supabase test db. Rolled back at the end.
begin;
select no_plan();

-- a, b: users; m: moderator; d: admin; s: suspended user; t: suspended moderator.
insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data)
select '00000000-0000-0000-0000-000000000000', ('00000000-0000-0000-0000-0000000000' || n)::uuid,
       'authenticated', 'authenticated', 'cs-' || who || '@test.local', json_build_object('display_name', 'Zq ' || who)::jsonb
from (values ('a1', 'a'), ('b1', 'b'), ('c1', 'm'), ('d1', 'd'), ('e1', 's'), ('f1', 't')) v(n, who);
update public.users set role = 'moderator' where display_name in ('Zq m', 'Zq t');
update public.users set role = 'admin' where display_name = 'Zq d';
update public.users set suspended = true where display_name in ('Zq s', 'Zq t');

create function pg_temp.act_as(who text) returns void language sql as $$
  select set_config('role', 'postgres', true);
  select set_config('request.jwt.claims',
    json_build_object('sub', '00000000-0000-0000-0000-0000000000' || who, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.be_postgres() returns void language sql as $$
  select set_config('role', 'postgres', true);
  select set_config('request.jwt.claims', '', true);
$$;

delete from geo.us_states;
insert into geo.us_states (code, name, fips, boundary) values
  ('MN', 'Minnesota', '27', st_multi(st_makeenvelope(-97, 43, -92, 49, 4326)));

-- Who can call and read what -----------------------------------------------------------
select ok(not has_function_privilege('anon', f, 'execute'), 'G1: anon cannot call ' || f)
from unnest(array['public.is_moderator()', 'public.my_campground_suggestions()', 'public.moderation_queue(text)',
  'public.suggest_campground(text,float8,float8,text,text)', 'public.reject_campground_suggestion(uuid,text)',
  'public.approve_campground_suggestion(uuid,text,float8,float8,text,text,text)']) f;
select ok(not has_function_privilege('authenticated', 'public.clean_campground_suggestion(text,float8,float8,text)', 'execute'),
  'G2: the shared check cannot be called directly');
select ok(not has_table_privilege('anon', 'public.campground_suggestions', 'select'), 'G3: anon cannot read suggestions');
select ok(not has_table_privilege('authenticated', 'public.campground_suggestions', p), 'G4: no direct ' || p)
from unnest(array['insert', 'update', 'delete', 'truncate']) p;

select pg_temp.act_as('a1'); select is(public.is_moderator(), false, 'G5: a user is not a moderator');
select pg_temp.act_as('c1'); select is(public.is_moderator(), true, 'G6: a moderator is');
select pg_temp.act_as('d1'); select is(public.is_moderator(), true, 'G7: an admin is');
select pg_temp.act_as('f1'); select is(public.is_moderator(), false, 'G8: a suspended moderator is not');

-- Suggesting: inputs ------------------------------------------------------------------
select pg_temp.act_as('a1');
select throws_ok($$ select public.suggest_campground(' zq ', 45, -94) $$, '22023', 'The name must be 3 to 120 characters.', 'I1: name too short after trimming');
select throws_ok($$ select public.suggest_campground(repeat('z', 121), 45, -94) $$, '22023', 'The name must be 3 to 120 characters.', 'I2: name too long');
select throws_ok($$ select public.suggest_campground(null, 45, -94) $$, '22023', 'The name must be 3 to 120 characters.', 'I3: no name');
select throws_ok(format('select public.suggest_campground(%L, %s, %s)', 'Zq Place', la, ln), '22023',
  'Set the location: a latitude from -90 to 90 and a longitude from -180 to 180.', 'I4: bad point ' || la || ' ' || ln)
from (values ('null', '-94'), ('45', 'null'), ('91', '-94'), ('45', '-181'), ($$'NaN'$$, '-94'), ('45', $$'-Infinity'$$)) v(la, ln);
select throws_ok($$ select public.suggest_campground('Zq Place', 10, -150) $$, '22023', 'That location isn''t in a US state or territory. Check the pin.', 'I5: outside every state');
select throws_ok(format('select public.suggest_campground(%L, 45, -94, %L)', 'Zq Place', w), '22023',
  'The website must start with http:// or https://, have no spaces, and be 500 characters or less.', 'I6: bad website ' || left(w, 30))
from unnest(array['javascript:alert(1)', 'zq.example.com', 'https://', 'https://a b.com', E'https://a.com\njavascript:x', 'https://' || repeat('a', 493)]) w;
select throws_ok($$ select public.suggest_campground('Zq Place', 45, -94, null, repeat('n', 1001)) $$, '22023', 'The notes must be 1,000 characters or less.', 'I7: notes too long');
select is((select count(*)::int from public.my_campground_suggestions()), 0, 'I8: nothing was saved by any of those');

select lives_ok($$ select public.suggest_campground(E'  Zqhilltop \n County  Park ', 45, -94, ' https://zq.example.com/x ', E'\n Primitive. ') $$, 'I9: a good one is accepted');
select is((select row(name, lat, lng, website, notes, status)::text from public.my_campground_suggestions()),
  '("Zqhilltop County Park",45,-94,https://zq.example.com/x,Primitive.,pending)', 'I10: stored tidied, and pending');
select lives_ok($$ select public.suggest_campground('Zqbare Place', 45.5, -94.5, '  ', '') $$, 'I11: website and notes are optional');
select is((select row(website is null, notes is null)::text from public.my_campground_suggestions() where name = 'Zqbare Place'), '(t,t)', 'I12: blanks are stored as null');
select is((select count(*)::int from public.campgrounds where name like 'Zq%'), 0, 'I13: nothing reaches campgrounds before approval');

select pg_temp.act_as('e1');
select throws_ok($$ select public.suggest_campground('Zq Place', 45, -94) $$, '42501', 'Your account can''t send suggestions.', 'I14: a suspended user cannot suggest');

-- Limits ------------------------------------------------------------------------------
select pg_temp.act_as('a1');
select public.suggest_campground('Zqmore ' || n, 45, -94) from generate_series(1, 3) n;
select throws_ok($$ select public.suggest_campground('Zq Sixth', 45, -94) $$, 'P0001',
  'You have 5 suggestions waiting for review. You can send another once one is reviewed.', 'L1: a sixth pending one is refused');
select pg_temp.be_postgres();
insert into public.campground_suggestions (user_id, name, location, status, review_note, reviewed_at, created_at)
select '00000000-0000-0000-0000-0000000000b1', 'Zqold ' || n, 'SRID=4326;POINT(-94 45)', 'rejected', 'no', now(), now() - interval '23 hours'
from generate_series(1, 20) n;
select pg_temp.act_as('b1');
select throws_ok($$ select public.suggest_campground('Zq Place', 45, -94) $$, 'P0001',
  'You''ve sent 20 suggestions in the last 24 hours. Try again tomorrow.', 'L2: a 21st in 24 hours is refused, reviewed ones included');
select pg_temp.be_postgres();
update public.campground_suggestions set created_at = now() - interval '25 hours' where name = 'Zqold 1';
select pg_temp.act_as('b1');
select lives_ok($$ select public.suggest_campground('Zqbee Place', 46, -95, null, 'From B') $$, 'L3: allowed again once one is over 24 hours old');

-- Reading -----------------------------------------------------------------------------
select is((select count(*)::int from public.campground_suggestions where name like 'Zq%'), 21, 'R1: a user reads only their own rows');
select is((select count(*)::int from public.my_campground_suggestions()), 21, 'R2: and the function returns the same');
select pg_temp.act_as('c1');
select is((select count(*)::int from public.campground_suggestions where name like 'Zq%'), 26, 'R3: a moderator reads all of them');
select is((select count(*)::int from public.my_campground_suggestions()), 0, 'R4: but "my" suggestions are still only their own');
select pg_temp.act_as('f1');
select is((select count(*)::int from public.campground_suggestions), 0, 'R5: a suspended moderator reads none');
select pg_temp.be_postgres();
update public.users set suspended = true where display_name = 'Zq b';
select pg_temp.act_as('b1');
select is((select count(*)::int from public.campground_suggestions) + (select count(*)::int from public.my_campground_suggestions()), 0,
  'R6: a suspended user reads none, either way');
select pg_temp.be_postgres();
update public.users set suspended = false where display_name = 'Zq b';

-- Moderators only ---------------------------------------------------------------------
create table pg_temp.ids as select name, id from public.campground_suggestions where name like 'Zq%';
grant select on pg_temp.ids to authenticated;
select pg_temp.act_as(who) from (values ('a1')) v(who);
select throws_ok($$ select * from public.moderation_queue() $$, '42501', 'Only moderators can do that.', 'M1: a user cannot read the queue');
select throws_ok($$ select public.approve_campground_suggestion((select id from ids where name = 'Zqbare Place'), 'Zq', 45, -94, 'STATE') $$, '42501', 'Only moderators can do that.', 'M2: or approve');
select throws_ok($$ select public.reject_campground_suggestion((select id from ids where name = 'Zqbare Place'), 'x') $$, '42501', 'Only moderators can do that.', 'M3: or reject');
select pg_temp.act_as('f1');
select throws_ok($$ select * from public.moderation_queue() $$, '42501', 'Only moderators can do that.', 'M4: nor can a suspended moderator');

-- The queue ---------------------------------------------------------------------------
select pg_temp.be_postgres();
update public.campground_suggestions set created_at = now() - interval '2 days' where name = 'Zqbee Place';
insert into public.campgrounds (id, name, location, agency, source, state, retired_at, retired_reason) values
  ('cs:near',    'Totally Different',            'SRID=4326;POINT(-95 46.01)',  'USFS',  'ridb', 'MN', null, null),
  ('cs:nearer',  'Another Thing',                'SRID=4326;POINT(-95 46.005)', 'USFS',  'ridb', 'MN', null, null),
  ('cs:outside', 'Not Alike At All',             'SRID=4326;POINT(-95 46.03)',  'USFS',  'ridb', 'MN', null, null),
  ('cs:alike',   'Zqbee Place Campground',       'SRID=4326;POINT(-150 10)',    'STATE', 'osm',  null, null, null),
  ('cs:retired', 'Zqbee Place',                  'SRID=4326;POINT(-95 46)',     'STATE', 'osm',  'MN', now(), 'duplicate'),
  ('cs:zero',    'Zqbee Place',                  'SRID=4326;POINT(0 0)',        'USFS',  'ridb', null, null, null);
select pg_temp.act_as('c1');
select is((select string_agg(name, ',' order by n) from (select name, row_number() over () n from public.moderation_queue() where name like 'Zq%') q where n = 1),
  'Zqbee Place', 'Q1: pending by default, oldest first');
select is((select count(*)::int from public.moderation_queue() where name like 'Zq%'), 6, 'Q2: only pending ones');
select is((select row(sender_name, notes, lat, lng)::text from public.moderation_queue() where name = 'Zqbee Place'),
  '("Zq b","From B",46,-95)', 'Q3: with the sender''s display name');
select ok((select to_jsonb(q)::text not like '%test.local%' from public.moderation_queue() q where name = 'Zqbee Place'), 'Q4: and no email anywhere');
select is((select string_agg(h->>'id', ',' order by n) from public.moderation_queue() q, jsonb_array_elements(q.duplicate_hints) with ordinality e(h, n) where q.name = 'Zqbee Place'),
  'cs:nearer,cs:near,cs:alike', 'Q5: hints: within 2 km nearest first, then alike by name anywhere; not retired, at 0,0, or neither near nor alike');
select ok((select (h->>'distance_m')::numeric between 550 and 560 and (h->>'similarity')::numeric < 0.5
  from public.moderation_queue() q, jsonb_array_elements(q.duplicate_hints) h where q.name = 'Zqbee Place' and h->>'id' = 'cs:nearer'), 'Q6: each hint has its distance and similarity');
select is((select count(*)::int from public.moderation_queue('rejected') where name like 'Zq%'), 20, 'Q7: the status filter works');
select is((select count(*)::int from public.moderation_queue(null) where name like 'Zq%'), 26, 'Q8: null means every status');
select throws_ok($$ select * from public.moderation_queue('zq') $$, '22023', 'Unknown status: zq', 'Q9: an unknown status is refused');

-- Approving ---------------------------------------------------------------------------
select throws_ok(format($$ select public.approve_campground_suggestion((select id from ids where name = 'Zqbee Place'), 'Zqbee', 46, -95, %L) $$, a), '22023',
  'Pick the agency: NPS, USFS, USACE, BLM, FWS or STATE.', 'A1: agency is required and from the list: ' || coalesce(a, 'null'))
from unnest(array[null, '', 'COUNTY', 'state']) a;
select throws_ok($$ select public.approve_campground_suggestion((select id from ids where name = 'Zqbee Place'), 'Zqbee', 10, -150, 'STATE') $$, '22023',
  'That location isn''t in a US state or territory. Check the pin.', 'A2: the moderator''s values are checked too');
select throws_ok($$ select public.approve_campground_suggestion(gen_random_uuid(), 'Zqbee', 46, -95, 'STATE') $$, 'P0002', 'That suggestion doesn''t exist.', 'A3: unknown suggestion');
select is((select public.approve_campground_suggestion(id, ' Zqbee Edited ', 46.1, -95.1, 'USACE', 'https://zq.example.com') from ids where name = 'Zqbee Place'),
  (select 'user:' || id from ids where name = 'Zqbee Place'), 'A4: returns the new campground''s id');
select is((select row(name, description, agency, source, state, state_reason, source_state, reservation_url, amenities, fees, images, park_code, retired_at,
    round(st_y(location::geometry)::numeric, 1), round(st_x(location::geometry)::numeric, 1))::text
  from public.campgrounds where name = 'Zqbee Edited'),
  '("Zqbee Edited","From B",USACE,user,MN,location_filled,,https://zq.example.com,{},[],[],,,46.1,-95.1)',
  'A5: the moderator''s values, the notes as description, and the State set from the location');
select is((select row(name, status, campground_id = 'user:' || id, reviewed_by, reviewed_at is not null)::text from public.campground_suggestions where name = 'Zqbee Place'),
  '("Zqbee Place",approved,t,00000000-0000-0000-0000-0000000000c1,t)', 'A6: the suggestion is approved, linked, and keeps what was sent');
select throws_ok($$ select public.approve_campground_suggestion((select id from ids where name = 'Zqbee Place'), 'Zqbee', 46, -95, 'STATE') $$, 'P0001', 'That suggestion was already reviewed.', 'A7: only once');
select throws_ok($$ select public.reject_campground_suggestion((select id from ids where name = 'Zqbee Place'), 'no') $$, 'P0001', 'That suggestion was already reviewed.', 'A8: and it cannot then be rejected');
select is((select count(*)::int from public.search_campgrounds_by_name('zqbee edited') where name = 'Zqbee Edited'), 1, 'A9: name search finds it');
select pg_temp.act_as('d1');
select public.approve_campground_suggestion(id, name, 45, -94, 'STATE', null, '') from ids where name = 'Zqhilltop County Park';
select is((select row(description is null, reservation_url is null)::text from public.campgrounds where name = 'Zqhilltop County Park'), '(t,t)',
  'A10: an admin can approve; an empty description means none, not the notes');
select is((select count(*)::int from public.moderation_queue('approved') q, jsonb_array_elements(q.duplicate_hints) h
  where q.name = 'Zqhilltop County Park' and h->>'id' = q.campground_id), 0, 'A11: its own campground, same name and place, is not listed as its duplicate');

-- Rejecting ---------------------------------------------------------------------------
select throws_ok($$ select public.reject_campground_suggestion((select id from ids where name = 'Zqbare Place'), E' \n ') $$, '22023',
  'Write a note saying why. The person who sent it will see it.', 'J1: the note is required');
select throws_ok($$ select public.reject_campground_suggestion(gen_random_uuid(), 'no') $$, 'P0002', 'That suggestion doesn''t exist.', 'J2: unknown suggestion');
select lives_ok($$ select public.reject_campground_suggestion((select id from ids where name = 'Zqbare Place'), ' It''s a county park. ') $$, 'J3: rejected with a note');
select throws_ok($$ select public.approve_campground_suggestion((select id from ids where name = 'Zqbare Place'), 'Zqbare', 45, -94, 'STATE') $$, 'P0001', 'That suggestion was already reviewed.', 'J4: it cannot then be approved');
select pg_temp.act_as('a1');
select is((select row(status, review_note, campground_id is null)::text from public.my_campground_suggestions() where name = 'Zqbare Place'),
  '(rejected,"It''s a county park.",t)', 'J5: the sender sees the outcome and the note');
select is((select campground_id from public.my_campground_suggestions() where name = 'Zqhilltop County Park'),
  (select 'user:' || id from ids where name = 'Zqhilltop County Park'), 'J6: and the campground an approved one became');
select lives_ok($$ select public.suggest_campground('Zqafter Review', 45, -94) $$, 'J7: reviewed ones free up the pending limit');

-- Deleting accounts and campgrounds ---------------------------------------------------
select pg_temp.be_postgres();
delete from auth.users where email in ('cs-b@test.local', 'cs-m@test.local');
select is((select row(status, user_id, reviewed_by, campground_id is not null)::text from public.campground_suggestions where name = 'Zqbee Place'),
  '(approved,,,t)', 'D1: deleting the sender and the reviewer keeps the suggestion and its campground');
delete from public.campgrounds where name = 'Zqbee Edited';
select is((select row(status, campground_id)::text from public.campground_suggestions where name = 'Zqbee Place'), '(approved,)', 'D2: a campground removed by hand does not block or delete it');
select pg_temp.act_as('d1');
select is((select sender_name from public.moderation_queue('approved') where name = 'Zqbee Place'), null, 'D3: a deleted sender has no name in the queue');

select * from finish();
rollback;
