-- Tests for 20261227203500_trip_basics.sql. Run on ralph from the repo root: supabase test db.
-- Everything happens in one transaction that is rolled back.
begin;
select plan(36);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'owner@test.local', '{"display_name":"Owner"}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'other@test.local', '{"display_name":"Other"}');
insert into public.campgrounds (id, name, location) values
  ('test:1', 'Test One', 'SRID=4326;POINT(-90 38)'),
  ('test:2', 'Test Two', 'SRID=4326;POINT(-91 39)');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
-- How many rows a write touched: row security hides rows, it doesn't raise.
create function pg_temp.touched(q text) returns int language plpgsql as $$
declare n int; begin execute q; get diagnostics n = row_count; return n; end;
$$;

-- 1. What today's live app writes still works, and gets the defaults.
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ insert into public.trips (id, user_id, name) values ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'Trip') $$, 'a trip can be made without the new columns');
select lives_ok($$ insert into public.trip_stops (id, trip_id, campground_id, position) values
  ('b1111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'test:1', 0),
  ('b2222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'test:2', 1) $$, 'so can its stops');
select results_eq($$ select starts_on is null and start_label is null and start_lat is null and start_lng is null from public.trips $$, array[true], 'a trip starts with no date and no start point');
select results_eq($$ select nights::int from public.trip_stops order by position $$, array[1, 1], 'a stop starts at 1 night');

-- 2. The owner sets, changes and clears them.
select lives_ok($$ update public.trips set starts_on = '2027-06-04', start_label = 'Home', start_lat = 38.62703, start_lng = -90.19940 $$, 'the owner sets a date and a start point');
select results_eq($$ select starts_on::text, start_label, start_lat, start_lng from public.trips $$, $$ values ('2027-06-04', 'Home', 38.62703::float8, -90.19940::float8) $$, '... and reads them back exactly');
select lives_ok($$ update public.trips set start_label = null $$, 'a start point needs no name');
select lives_ok($$ update public.trip_stops set nights = 0 where id = 'b1111111-1111-1111-1111-111111111111' $$, '0 nights is allowed');
select lives_ok($$ update public.trip_stops set nights = 60 where id = 'b2222222-2222-2222-2222-222222222222' $$, '60 nights is allowed');
select lives_ok($$ select public.reorder_trip_stops('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['b2222222-2222-2222-2222-222222222222', 'b1111111-1111-1111-1111-111111111111']::uuid[]) $$, 'reordering still works');
select results_eq($$ select campground_id, nights::int from public.trip_stops order by position $$, $$ values ('test:2', 60), ('test:1', 0) $$, '... and nights move with their stop');

-- 3. Values that make no sense are refused (23514: a check constraint).
select throws_ok($$ update public.trips set start_lat = null $$, '23514', null, 'latitude cannot be cleared alone');
select throws_ok($$ update public.trips set start_lng = null $$, '23514', null, 'nor longitude');
select throws_ok($$ update public.trips set start_lat = 90.1 $$, '23514', null, 'latitude stops at 90');
select throws_ok($$ update public.trips set start_lng = -180.1 $$, '23514', null, 'longitude stops at -180');
select throws_ok($$ update public.trips set start_lat = 'NaN' $$, '23514', null, 'NaN is not a latitude');
select throws_ok($$ update public.trips set start_lat = 0, start_lng = 0 $$, '23514', null, '0,0 is not a start point');
select throws_ok($$ update public.trips set start_label = '' $$, '23514', null, 'a name cannot be empty');
select throws_ok($$ update public.trips set start_label = ' Home' $$, '23514', null, 'a name is trimmed at the front');
select throws_ok($$ update public.trips set start_label = E'Home\n' $$, '23514', null, '... and at the end');
select throws_ok($$ update public.trips set start_label = repeat('x', 81) $$, '23514', null, 'a name stops at 80 characters');
select lives_ok($$ update public.trips set start_label = repeat('é', 80) $$, '... and 80 is allowed');
select throws_ok($$ update public.trips set start_lat = null, start_lng = null $$, '23514', null, 'clearing the point must clear its name');
select throws_ok($$ update public.trips set starts_on = 'infinity' $$, '23514', null, 'a start date is a real date');
select throws_ok($$ update public.trip_stops set nights = -1 $$, '23514', null, 'nights cannot be negative');
select throws_ok($$ update public.trip_stops set nights = 61 $$, '23514', null, 'nights stop at 60');
select throws_ok($$ update public.trip_stops set nights = null $$, '23502', null, 'nights are never empty');
reset role;

-- 4. Another user, signed in or not, can't read or change them.
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is((select count(*)::int from public.trips where start_lat is not null), 0, 'another user cannot read a start point');
select is((select count(*)::int from public.trip_stops where nights is not null), 0, '... or nights');
select is(pg_temp.touched($$ update public.trips set start_lat = 1, start_lng = 1 $$), 0, '... or move the start point');
select is(pg_temp.touched($$ update public.trip_stops set nights = 5 $$), 0, '... or change nights');
reset role;
set local role anon;
select is((select count(*)::int from public.trips), 0, 'signed out sees no trips');
reset role;
select results_eq($$ select start_lat, start_lng from public.trips $$, $$ values (38.62703::float8, -90.19940::float8) $$, 'the start point is untouched');

-- 5. A suspended owner is locked out of the new columns too.
update public.users set suspended = true where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is(pg_temp.touched($$ update public.trips set starts_on = '2027-07-01' $$), 0, 'a suspended owner changes nothing');
reset role;

-- 6. The owner clears the point, and deleting the account takes the trip with it.
update public.users set suspended = false where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ update public.trips set start_lat = null, start_lng = null, start_label = null $$, 'the owner clears the start point and its name together');
reset role;
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
select is((select count(*)::int from public.trips where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 0, 'deleting the account deletes the trip');

select * from finish();
rollback;
