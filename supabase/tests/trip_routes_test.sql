-- Tests for the trip_routes migration (trip routes design, Part B). Run on ralph from the repo
-- root: supabase test db. Everything happens in one transaction that is rolled back.
begin;
select plan(112);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'owner@test.local', '{"display_name":"Owner"}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'other@test.local', '{"display_name":"Other"}');
insert into public.campgrounds (id, name, location) values
  ('test:1', 'Test One', 'SRID=4326;POINT(-90 38)'),
  ('test:2', 'Test Two', 'SRID=4326;POINT(-91 38)'),
  ('test:3', 'Test Three', 'SRID=4326;POINT(-91 39)'),
  ('test:4', 'Test Four', 'SRID=4326;POINT(-92 39)');
-- Trip a has a start point; trip b begins at its first stop. Both have stops 1, 2, 3.
insert into public.trips (id, user_id, name, start_label, start_lat, start_lng) values
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', '11111111-1111-1111-1111-111111111111', 'A', 'Home', 37, -90),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', '11111111-1111-1111-1111-111111111111', 'B', null, null, null);
insert into public.trip_stops (id, trip_id, campground_id, position) values
  ('a1111111-1111-1111-1111-111111111111', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'test:1', 0),
  ('a2222222-2222-2222-2222-222222222222', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'test:2', 1),
  ('a3333333-3333-3333-3333-333333333333', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'test:3', 2),
  ('b1111111-1111-1111-1111-111111111111', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'test:1', 0),
  ('b2222222-2222-2222-2222-222222222222', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'test:2', 1),
  ('b3333333-3333-3333-3333-333333333333', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'test:3', 2);

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
create function pg_temp.a() returns uuid language sql immutable as $$ select 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'::uuid $$;
create function pg_temp.b() returns uuid language sql immutable as $$ select 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid $$;
create function pg_temp.rev(t uuid) returns int language sql as $$ select route_rev from public.trips where id = t $$;
create function pg_temp.used() returns int language sql as $$ select coalesce(sum(count), 0)::int from public.trip_route_usage $$;
create function pg_temp.has_route(t uuid) returns boolean language sql as $$ select exists (select 1 from public.trip_routes where trip_id = t) $$;
-- The legs trip-route would send: a's three (from the start), b's two (from its first stop).
create function pg_temp.legs(t uuid) returns jsonb language sql as $$
  select case when t = pg_temp.a() then '[
    {"from_stop_id": null, "to_stop_id": "a1111111-1111-1111-1111-111111111111", "metres": 900000, "seconds": 3600, "line": [[-90,37],[-90,37.5],[-90,38]]},
    {"from_stop_id": "a1111111-1111-1111-1111-111111111111", "to_stop_id": "a2222222-2222-2222-2222-222222222222", "metres": 100, "seconds": 60, "line": [[-90,38],[-91,38]]},
    {"from_stop_id": "a2222222-2222-2222-2222-222222222222", "to_stop_id": "a3333333-3333-3333-3333-333333333333", "metres": 200, "seconds": 120, "line": [[-91,38],[-93,38]]}]'::jsonb
  else '[
    {"from_stop_id": "b1111111-1111-1111-1111-111111111111", "to_stop_id": "b2222222-2222-2222-2222-222222222222", "metres": 100, "seconds": 60, "line": [[-90,38],[-91,38]]},
    {"from_stop_id": "b2222222-2222-2222-2222-222222222222", "to_stop_id": "b3333333-3333-3333-3333-333333333333", "metres": 200, "seconds": 120, "line": [[-91,38],[-91,39]]}]'::jsonb end
$$;
-- Claim and save, as trip-route does.
create function pg_temp.route_for(t uuid) returns text language plpgsql as $$
declare c record;
begin
  delete from public.trip_route_usage;
  select * into c from public.claim_trip_route(t, pg_temp.rev(t), 'h-' || pg_temp.rev(t));
  return public.save_trip_route(t, pg_temp.rev(t), c.claim_id, 'h-' || pg_temp.rev(t), 'test', pg_temp.legs(t));
end;
$$;

-- 1. Who can do what.
select ok(relrowsecurity, relname || ' has row security') from pg_class
  where oid in ('public.trip_routes'::regclass, 'public.trip_route_claims'::regclass, 'public.trip_route_usage'::regclass);
select ok(not has_table_privilege(r, 'public.' || t, p), r || ' cannot ' || p || ' ' || t)
  from unnest(array['anon', 'authenticated']) r, unnest(array['trip_routes', 'trip_route_claims', 'trip_route_usage']) t,
       unnest(array['select', 'insert', 'update', 'delete', 'truncate']) p
  where not (r = 'authenticated' and t = 'trip_routes' and p = 'select');
select ok(has_table_privilege('authenticated', 'public.trip_routes', 'select'), 'a signed-in user can ask for routes');
select ok(not has_function_privilege(r, f, 'execute'), r || ' cannot call ' || f)
  from unnest(array['anon', 'authenticated']) r, unnest(array[
    'public.claim_trip_route(uuid, int, text)', 'public.save_trip_route(uuid, int, uuid, text, text, jsonb)',
    'public.release_trip_route_claim(uuid, uuid)', 'public.clear_trip_route(uuid, int)',
    'public.trips_route_points_changed()', 'public.trip_stops_route_points_changed()']) f;
select ok(has_function_privilege('service_role', f, 'execute'), 'service_role can call ' || f)
  from unnest(array[
    'public.claim_trip_route(uuid, int, text)', 'public.save_trip_route(uuid, int, uuid, text, text, jsonb)',
    'public.release_trip_route_claim(uuid, uuid)', 'public.clear_trip_route(uuid, int)']) f;

-- 2. Claims.
create temp table claims (n int, outcome text, claim_id uuid);
grant all on claims to service_role;
set local role service_role;
insert into claims select 1, * from public.claim_trip_route('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', (select route_rev from public.trips where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa'), 'h1');
reset role;
select ok(outcome = 'go' and claim_id is not null, 'the first claim is told to go (as service_role)') from claims where n = 1;
insert into claims select 2, * from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'h1');
select ok(outcome = 'in_progress' and claim_id is null, 'a second for the same points waits') from claims where n = 2;
select is(pg_temp.used(), 1, '... and the day''s count went up once');
select is((select user_id from public.trip_route_usage), '11111111-1111-1111-1111-111111111111'::uuid, '... for the trip''s owner');
select ok((select expires_at - now() between interval '20 seconds' and interval '40 seconds' from public.trip_route_claims), 'a claim outlives the 15 s provider timeout, and not by much');
select is((select outcome from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()) - 1, 'h1')), 'out_of_date', 'an old revision is out of date');
select is((select outcome from public.claim_trip_route('cccccccc-cccc-cccc-cccc-cccccccccccc', 0, 'h1')), 'not_found', 'a missing trip is not found');
select is(pg_temp.used(), 1, 'neither costs anything');

update public.trip_route_claims set expires_at = now() - interval '1 second';
insert into claims select 3, * from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'h1');
select is((select outcome from claims where n = 3), 'go', 'an expired claim is taken over');
select is(public.save_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), (select claim_id from claims where n = 1), 'h1', 'test', pg_temp.legs(pg_temp.a())), 'out_of_date', 'the one that lost it cannot save');
select ok(not pg_temp.has_route(pg_temp.a()), '... nothing was written');
select public.release_trip_route_claim(pg_temp.a(), (select claim_id from claims where n = 1));
select is((select claim_id from public.trip_route_claims), (select claim_id from claims where n = 3), '... nor release the new one');
insert into claims select 4, * from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'h2');
select is((select outcome from claims where n = 4), 'go', 'other points replace a live claim');
select public.release_trip_route_claim(pg_temp.a(), (select claim_id from claims where n = 4));
select is_empty($$ select 1 from public.trip_route_claims $$, 'its owner can release it');

-- 3. The day's 50.
delete from public.trip_route_usage;
insert into public.trip_route_usage (user_id, day, count) values
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'utc')::date, 49),
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'utc')::date - 1, 50),
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'utc')::date - 7, 5),
  ('11111111-1111-1111-1111-111111111111', (now() at time zone 'utc')::date - 8, 5),
  ('22222222-2222-2222-2222-222222222222', (now() at time zone 'utc')::date - 8, 5);
select is((select outcome from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'h3')), 'go', 'the 50th of the day is fine, whatever yesterday held');
select is((select outcome from public.claim_trip_route(pg_temp.b(), pg_temp.rev(pg_temp.b()), 'h3')), 'limit_reached', 'the 51st is refused, on another trip too');
select is((select count from public.trip_route_usage where day = (now() at time zone 'utc')::date), 50, '... and the count stays at 50');
select is_empty($$ select 1 from public.trip_route_claims where trip_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' $$, '... with no claim recorded');
select results_eq($$ select user_id::text, (now() at time zone 'utc')::date - day from public.trip_route_usage where day < (now() at time zone 'utc')::date order by 1, 2 $$,
  $$ values ('11111111-1111-1111-1111-111111111111', 1), ('11111111-1111-1111-1111-111111111111', 7), ('22222222-2222-2222-2222-222222222222', 8) $$,
  'this person''s counts over 7 days old are gone, and only theirs');

-- 4. Saving. Trip a's line is 1, 1 and 2 degrees long: its road miles say otherwise, on purpose.
select is(pg_temp.route_for(pg_temp.a()), 'saved', 'a route is saved');
select is_empty($$ select 1 from public.trip_route_claims where trip_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$, '... and its claim released');
select results_eq($$ select metres, seconds, provider, st_astext(route) from public.trip_routes $$,
  $$ values (900300::float8, 3780::float8, 'test', 'LINESTRING(-90 37,-90 38,-91 38,-93 38)') $$, 'totals add up, and the line is joined and simplified');
select results_eq($$ select l ->> 'from_stop_id', l ->> 'to_stop_id', (l ->> 'metres')::float8, (l ->> 'start_fraction')::float8, (l ->> 'end_fraction')::float8
    from public.trip_routes, jsonb_array_elements(legs) with ordinality x(l, n) order by n $$,
  $$ values (null, 'a1111111-1111-1111-1111-111111111111', 900000::float8, 0::float8, 0.25::float8),
            ('a1111111-1111-1111-1111-111111111111', 'a2222222-2222-2222-2222-222222222222', 100::float8, 0.25::float8, 0.5::float8),
            ('a2222222-2222-2222-2222-222222222222', 'a3333333-3333-3333-3333-333333333333', 200::float8, 0.5::float8, 1::float8) $$,
  'legs keep their stops and miles, with fractions of the saved line');
select ok((select not (legs -> 0 ? 'line') from public.trip_routes), 'a leg does not carry its own copy of the line');
select is((select outcome from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'h-' || pg_temp.rev(pg_temp.a()))), 'saved', 'the same points again: already saved');
select is(pg_temp.used(), 1, '... at no cost');
select is((select outcome from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'moved')), 'go', 'a campground a sync has moved: new points at the same revision');
select ok(not pg_temp.has_route(pg_temp.a()), '... and the old route is gone');

create function pg_temp.try_save(p_legs jsonb) returns text language plpgsql as $$
declare c record;
begin
  delete from public.trip_route_claims;
  select * into c from public.claim_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), 'try' || random());
  return public.save_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()), c.claim_id, 'try', 'test', p_legs);
end;
$$;
delete from public.trip_route_usage;
select is(pg_temp.try_save(jsonb_set(pg_temp.legs(pg_temp.a()), '{1,line}', '[[-90,38],[-90,38]]') #- '{2}'), 'saved', 'a leg with no length is kept');
select results_eq($$ select (legs -> 1 ->> 'start_fraction')::float8, (legs -> 1 ->> 'end_fraction')::float8 from public.trip_routes $$, $$ values (1::float8, 1::float8) $$, '... with equal fractions');
select is(pg_temp.try_save('[{"from_stop_id": null, "to_stop_id": "a1111111-1111-1111-1111-111111111111", "metres": 0, "seconds": 0, "line": [[-90,38],[-90,38]]}]'), 'no_route', 'a line with no length is no route');
select ok(not pg_temp.has_route(pg_temp.a()), '... nothing is saved');
select is_empty($$ select 1 from public.trip_route_claims $$, '... and the claim is released');
select throws_ok($$ select pg_temp.try_save(jsonb_set(pg_temp.legs(pg_temp.a()), '{1,from_stop_id}', 'null')) $$, '22023', null, 'only the first leg can leave a start point');
select throws_ok($$ select pg_temp.try_save(jsonb_set(pg_temp.legs(pg_temp.a()), '{0,to_stop_id}', 'null')) $$, '22023', null, 'every leg goes to a stop');
select throws_ok($$ select pg_temp.try_save(jsonb_set(pg_temp.legs(pg_temp.a()), '{1,line}', '[[-80,38],[-91,38]]')) $$, '22023', null, 'legs have to join up');
select throws_ok($$ select pg_temp.try_save('[]') $$, '22023', null, 'a route has legs');

-- 5. What deletes a route, and what doesn't. Each case starts with a saved route and an open claim.
create function pg_temp.after_change(q text) returns text language plpgsql as $$
declare r int; c uuid; saved text;
begin
  delete from public.trip_routes; delete from public.trip_route_claims;
  perform pg_temp.route_for(pg_temp.a());
  if not pg_temp.has_route(pg_temp.a()) then return 'no route to start with'; end if;
  r := pg_temp.rev(pg_temp.a());
  -- A request that is still waiting for the provider when the change happens.
  c := gen_random_uuid();
  insert into public.trip_route_claims (trip_id, claim_id, input_hash, expires_at) values (pg_temp.a(), c, 'late', now() + interval '30 seconds');
  perform pg_temp.act_as('11111111-1111-1111-1111-111111111111');
  execute q;
  perform set_config('role', 'postgres', true);
  if pg_temp.has_route(pg_temp.a()) then
    return case when pg_temp.rev(pg_temp.a()) = r then 'kept' else 'kept, but the revision moved' end;
  end if;
  if pg_temp.rev(pg_temp.a()) <= r then return 'deleted, but the revision did not rise'; end if;
  saved := public.save_trip_route(pg_temp.a(), r, c, 'late', 'test', pg_temp.legs(pg_temp.a()));
  return case when saved = 'out_of_date' and not pg_temp.has_route(pg_temp.a()) then 'deleted' else 'a late save brought it back' end;
end;
$$;
select is(pg_temp.after_change($$ update public.trips set name = 'New', starts_on = '2027-06-04', start_label = 'Mum' where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$), 'kept', 'a new name, date and start name keep the route');
select is(pg_temp.after_change($$ update public.trips set start_lat = start_lat where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$), 'kept', 'saving the same start keeps it');
select is(pg_temp.after_change($$ update public.trip_stops set nights = 3 where trip_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$), 'kept', 'so do nights');
select is(pg_temp.after_change($$ update public.trips set start_lat = 37.00001 where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$), 'deleted', 'moving the start north, however little, deletes it');
select is(pg_temp.after_change($$ update public.trips set start_lng = -90.5 where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$), 'deleted', '... and west');
select is(pg_temp.after_change($$ select public.reorder_trip_stops('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', array['a2222222-2222-2222-2222-222222222222', 'a1111111-1111-1111-1111-111111111111', 'a3333333-3333-3333-3333-333333333333']::uuid[]) $$), 'deleted', 'so does a new order');
select is(pg_temp.after_change($$ insert into public.trip_stops (id, trip_id, campground_id, position) values ('a4444444-4444-4444-4444-444444444444', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'test:4', 9) $$), 'deleted', 'another stop');
select is(pg_temp.after_change($$ update public.trip_stops set campground_id = 'test:3' where id = 'a4444444-4444-4444-4444-444444444444' $$), 'deleted', 'a stop at another campground');
select is(pg_temp.after_change($$ update public.trip_stops set trip_id = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb' where id = 'a4444444-4444-4444-4444-444444444444' $$), 'deleted', 'a stop moved to another trip');
select is(pg_temp.after_change($$ update public.trip_stops set trip_id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' where id = 'a4444444-4444-4444-4444-444444444444' $$), 'deleted', '... and moved in from one');
select is(pg_temp.after_change($$ delete from public.trip_stops where id = 'a4444444-4444-4444-4444-444444444444' $$), 'deleted', 'and a stop taken out');
select is(pg_temp.after_change($$ update public.trips set route_rev = 0 where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$), 'deleted', 'an owner setting the revision back only raises it');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
insert into public.trips (id, user_id, name, route_rev) values ('dddddddd-dddd-dddd-dddd-dddddddddddd', '11111111-1111-1111-1111-111111111111', 'D', 2147483647);
reset role;
select is(pg_temp.rev('dddddddd-dddd-dddd-dddd-dddddddddddd'), 0, 'a new trip starts at 0, whatever it asks for');

-- Clearing the start with 3, 2 and 1 stops: none of them needs trip-route to be called.
create temp table start_cases (stops int, result text);
do $$
declare result text;
begin
  for n in reverse 3..1 loop
    delete from public.trip_stops where trip_id = pg_temp.a() and position >= n;
    update public.trips set start_lat = 37, start_lng = -90, start_label = 'Home' where id = pg_temp.a();
    result := pg_temp.after_change($q$ update public.trips set start_lat = null, start_lng = null, start_label = null where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $q$);
    insert into start_cases values (n, result);
  end loop;
end;
$$;
select results_eq($$ select stops, result from start_cases order by stops $$, $$ values (1, 'deleted'), (2, 'deleted'), (3, 'deleted') $$, 'clearing the start deletes the route, however many stops are left');

-- 6. clear_trip_route, for too few or too many points.
select pg_temp.route_for(pg_temp.a());
select public.clear_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()) - 1);
select ok(pg_temp.has_route(pg_temp.a()), 'clearing at an old revision does nothing');
select public.clear_trip_route(pg_temp.a(), pg_temp.rev(pg_temp.a()));
select ok(not pg_temp.has_route(pg_temp.a()), 'clearing at the current one does');

-- 7. Only the owner sees a route, and only while active.
select pg_temp.route_for(pg_temp.a());
select pg_temp.route_for(pg_temp.b());
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.trip_routes), 2, 'the owner sees both');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select is_empty($$ select 1 from public.trip_routes $$, 'another user sees none');
reset role;
update public.users set suspended = true where id = '11111111-1111-1111-1111-111111111111';
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is_empty($$ select 1 from public.trip_routes $$, 'a suspended owner sees none');
reset role;
update public.users set suspended = false where id = '11111111-1111-1111-1111-111111111111';

-- 8. The clean-up kept ready in case HeiGIT objects to start points (Part B plan, "Undo").
delete from public.trip_routes where legs -> 0 ->> 'from_stop_id' is null;
select results_eq($$ select trip_id from public.trip_routes $$, $$ values ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb'::uuid) $$, 'it deletes the route from a start point and keeps the one from a first stop');

-- 9. Deleting a campground, a trip and an account still works and leaves nothing behind.
select lives_ok($$ delete from public.campgrounds where id = 'test:2' $$, 'a campground in a routed trip can be deleted');
select ok(not pg_temp.has_route(pg_temp.b()), '... and the route goes with its stop');
select pg_temp.route_for(pg_temp.a());
insert into public.trip_route_claims (trip_id, claim_id, input_hash, expires_at) values (pg_temp.a(), gen_random_uuid(), 'x', now());
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ delete from public.trips where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa' $$, 'the owner deletes a trip with a route');
reset role;
select is_empty($$ select 1 from public.trip_routes union all select 1 from public.trip_route_claims $$, '... route and claim go too');
select pg_temp.route_for(pg_temp.b());
select lives_ok($$ delete from auth.users where id = '11111111-1111-1111-1111-111111111111' $$, 'an account with routes can be deleted');
select is_empty($$ select 1 from public.trip_routes union all select 1 from public.trip_route_claims union all select 1 from public.trip_route_usage where user_id = '11111111-1111-1111-1111-111111111111' $$, '... with everything of theirs');

select * from finish();
rollback;
