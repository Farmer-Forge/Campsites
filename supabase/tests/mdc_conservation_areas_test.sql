-- Tests for 0029_mdc_conservation_areas.sql (MDC camping areas; Shawn, 2026-12-13; design
-- ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md on Lisa, Part A).
-- One Campground per Conservation area; mdc rows are retired, never deleted; a bad fetch
-- retires nothing (the guard; an empty fetch always); User-added campgrounds win; OSM
-- copies of an MDC area are retired by both syncs. NPS, RIDB and user rows never change.
-- The tests use their own campgrounds (any seeded mdc rows are removed first, inside the
-- test's transaction) and no geo boundaries. Run on ralph: supabase test db. Rolled back.
begin;
select plan(70);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'mdc-user-a@test.local', '{"display_name":"A"}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'mdc-admin-b@test.local', '{"display_name":"B"}');
update public.users set role = 'admin' where id = '22222222-2222-2222-2222-222222222222';

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;

-- area(id, name, lng, lat[, points]): one area, the shape mdc-sync sends.
create function pg_temp.area(p_id int, p_name text, p_lng float8, p_lat float8, p_points int default 1) returns jsonb language sql as $$
  select jsonb_build_object('id', 'mdc:' || p_id, 'area_id', p_id, 'name', p_name,
    'description', 'Primitive camping at ' || p_points || ' marked spots.', 'lng', p_lng, 'lat', p_lat,
    'reservation_url', 'https://mdc.mo.gov/conservation-area/a' || p_id,
    'directions_url', 'https://mdc.mo.gov/media/area/map/' || p_id,
    'camping_points', p_points, 'designated_points', 0, 'county', 'Test',
    'map_link', 'https://mdc.mo.gov/media/area/map/' || p_id,
    'reg_link', 'https://mdc.mo.gov/discover-nature/places/area-regs/' || p_id);
$$;

-- run(rows, fetched[, accept[, nameless ids]]): a forced run, applied.
create function pg_temp.run(p_rows jsonb, p_fetched int, p_accept boolean default false, p_nameless text[] default '{}') returns jsonb language sql as $$
  select public.apply_mdc_sync(public.start_mdc_sync_run(true), p_rows, p_fetched, 0, p_nameless, p_accept);
$$;

create function pg_temp.reason(p_id text) returns text language sql as $$
  select coalesce(retired_reason, 'live') from public.campgrounds where id = p_id;
$$;

-- Five test areas (Nodaway and Shawnee at MDC's real representative points).
create function pg_temp.five() returns jsonb language sql as $$
  select jsonb_build_array(
    pg_temp.area(8426, 'Amidon Memorial Conservation Area', -90.15162795170464, 37.544850323068644),
    pg_temp.area(7307, 'Sugar Creek Conservation Area', -92.63620376561047, 40.11109788071317, 16),
    pg_temp.area(9134, 'Nodaway Valley Conservation Area', -95.02352469470867, 40.10065970810838, 4),
    pg_temp.area(9016, 'Shawnee Trail Conservation Area', -94.5662174748359, 37.43487830815054, 2),
    pg_temp.area(9900, 'Test Ridge Conservation Area', -92.0, 38.0));
$$;

delete from public.campgrounds where source = 'mdc';
delete from public.mdc_sync_runs;

insert into public.campgrounds (id, name, location, agency, source, state) values
  ('ridb:m1', 'Birch Lake Campground', st_setsrid(st_point(-94.5, 46.0), 4326)::geography, 'USFS', 'ridb', 'MN'),
  ('nps:m2', 'Far Away Campground', st_setsrid(st_point(-100.0, 40.0), 4326)::geography, 'NPS', 'nps', 'NE'),
  ('user:m3', 'Hilltop County Park', st_setsrid(st_point(-91.0, 38.2), 4326)::geography, 'STATE', 'user', 'MO'),
  -- OSM copies: the real Nodaway (5.13 km from MDC's pin) and Shawnee rows, one far
  -- namesake, and one unrelated OSM campground near Amidon.
  ('osm:way/1498937462', 'Nodaway Valley Conservation Area Campground', st_setsrid(st_point(-95.0758, 40.0777), 4326)::geography, 'STATE', 'osm', 'MO'),
  ('osm:node/13888665099', 'Shawnee Trail Conservation Area-County Road Camping', st_setsrid(st_point(-94.5662, 37.4349), 4326)::geography, 'STATE', 'osm', 'MO'),
  ('osm:node/7000001', 'Sugar Creek Conservation Area Camp', st_setsrid(st_point(-92.55, 40.11), 4326)::geography, 'STATE', 'osm', 'MO'),
  ('osm:node/7000004', 'Amidon Memorial Conservation Area Camp', st_setsrid(st_point(-90.30, 37.55), 4326)::geography, 'STATE', 'osm', 'MO'),
  ('osm:node/7000002', 'Castor River State Forest Camp', st_setsrid(st_point(-90.16, 37.55), 4326)::geography, 'STATE', 'osm', 'MO');
create temporary table before_hash as
  select id, md5(row(c.*)::text) as h from public.campgrounds c where source in ('ridb', 'nps', 'user');

-- Schema and grants -------------------------------------------------------------------
select has_table('public', 'mdc_campgrounds', 'S1: mdc_campgrounds exists');
select has_table('public', 'mdc_sync_runs', 'S2: mdc_sync_runs exists');
select throws_ok($$ update public.campgrounds set retired_at = now(), retired_reason = 'duplicate' where id = 'ridb:m1' $$,
  '23514', null, 'S3: a RIDB campground can never be retired');
select throws_ok($$ update public.campgrounds set retired_at = now(), retired_reason = 'duplicate' where id = 'user:m3' $$,
  '23514', null, 'S4: a User-added campground can never be retired');
select throws_ok($$ update public.campgrounds set retired_at = now(), retired_reason = 'closed' where id = 'osm:node/7000002' $$,
  '23514', null, 'S5: an unknown retired_reason is refused');
select ok(not has_function_privilege('anon', 'public.start_mdc_sync_run(boolean)', 'execute'), 'S6: anon cannot start a run');
select ok(not has_function_privilege('authenticated', 'public.start_mdc_sync_run(boolean)', 'execute'), 'S7: a signed-in user cannot start a run');
select ok(has_function_privilege('service_role', 'public.start_mdc_sync_run(boolean)', 'execute'), 'S8: the service role can start a run');
select ok(not has_function_privilege('anon', 'public.apply_mdc_sync(int, jsonb, int, int, text[], boolean)', 'execute'), 'S9: anon cannot apply');
select ok(not has_function_privilege('authenticated', 'public.apply_mdc_sync(int, jsonb, int, int, text[], boolean)', 'execute'), 'S10: a signed-in user cannot apply');
select ok(has_function_privilege('service_role', 'public.apply_mdc_sync(int, jsonb, int, int, text[], boolean)', 'execute'), 'S11: the service role can apply');
select ok(not has_function_privilege('authenticated', 'public.fail_mdc_sync_run(int, text)', 'execute'), 'S12: a signed-in user cannot fail a run');
select ok(not has_function_privilege('authenticated', 'public.call_mdc_sync()', 'execute')
      and not has_function_privilege('service_role', 'public.call_mdc_sync()', 'execute'), 'S13: nobody but the owner calls call_mdc_sync');
select ok(not has_table_privilege('authenticated', 'public.mdc_sync_runs', 'truncate')
      and not has_table_privilege('anon', 'public.mdc_sync_runs', 'truncate')
      and not has_table_privilege('authenticated', 'public.mdc_campgrounds', 'insert, update, delete, truncate'),
  'S16: signed-in users and anon can only read (no writes, no truncate) on the MDC tables');
select ok(not has_sequence_privilege('authenticated', 'public.mdc_sync_runs_id_seq', 'usage')
      and not has_sequence_privilege('anon', 'public.mdc_sync_runs_id_seq', 'usage'), 'S17: nor use the run log''s sequence');
select is((select count(*)::int from cron.job where jobname = 'mdc-sync' and schedule = '0 9 * * *'), 1, 'S14: the daily cron job exists');
select ok(public.call_mdc_sync() is null, 'S15: with no Vault secrets the caller does nothing');

-- An empty fetch before any ok run: only the empty-fetch rule can guard it ------------
select is((pg_temp.run('[]'::jsonb, 0))->>'status', 'guarded', 'D0: with no ok run yet, an empty fetch is still guarded');
select is((pg_temp.run('[]'::jsonb, 0, true))->>'status', 'guarded', 'D0b: even with accept');

-- First run -------------------------------------------------------------------------
select is((pg_temp.run(pg_temp.five(), 24))->>'status', 'ok', 'A1: the first run is ok');
select is((select count(*)::int from public.campgrounds where source = 'mdc' and retired_at is null), 5, 'A2: five live mdc campgrounds');
select is((select agency || '/' || state from public.campgrounds where id = 'mdc:8426'), 'STATE/MO', 'A3: agency STATE, state MO');
select is((select name from public.campgrounds where id = 'mdc:8426'), 'Amidon Memorial Conservation Area', 'A4: the official name');
select is((select reservation_url from public.campgrounds where id = 'mdc:8426'), 'https://mdc.mo.gov/conservation-area/a8426', 'A5: the area page is the website');
select is((select camping_points from public.mdc_campgrounds where campground_id = 'mdc:7307'), 16, 'A6: the facts row holds the point count');
select is((select contact from public.campgrounds where id = 'mdc:8426'), '{"phone":"","email":""}'::jsonb, 'A7: empty contact, same shape as OSM');
select is((select areas from public.mdc_sync_runs order by id desc limit 1), 5, 'A8: the run log counts five areas');

-- The OSM sweep at the end of the run -------------------------------------------------
select is(pg_temp.reason('osm:way/1498937462'), 'duplicate', 'O1: the OSM Nodaway row (5.13 km away) is retired as a duplicate');
select is(pg_temp.reason('osm:node/13888665099'), 'duplicate', 'O2: the OSM Shawnee row is retired as a duplicate');
select is(pg_temp.reason('osm:node/7000001'), 'duplicate', 'O3: an OSM row 10 km or less away with the MDC name inside is a duplicate');
select is(pg_temp.reason('osm:node/7000002'), 'live', 'O4: an unrelated OSM campground nearby stays live');
select is(pg_temp.reason('osm:node/7000004'), 'live', 'O4b: an OSM namesake more than 10 km away stays live');
select is((select osm_duplicates_retired from public.mdc_sync_runs order by id desc limit 1), 3, 'O5: the run log counts three OSM copies');

-- Repeat and unchanged -----------------------------------------------------------------
select is((pg_temp.run(pg_temp.five(), 24))->>'kept_updated', '5', 'R1: a second run updates the five');
select is((select count(*)::int from public.campgrounds where source = 'mdc'), 5, 'R2: still five rows, no copies');

-- Gone, and back ------------------------------------------------------------------------
select is((pg_temp.run(pg_temp.five() - 4, 23))->>'status', 'ok', 'G1: one area fewer is ok (not under half)');
select is(pg_temp.reason('mdc:9900'), 'gone_from_mdc', 'G2: the missing area is retired as gone_from_mdc');
select is((select count(*)::int from public.campgrounds where id = 'mdc:9900'), 1, 'G3: and never deleted');
select is((pg_temp.run(pg_temp.five(), 24))->>'unretired', '1', 'G4: when it comes back it is unretired');
select is(pg_temp.reason('mdc:9900'), 'live', 'G5: live again');

-- The guard ---------------------------------------------------------------------------
select is((pg_temp.run('[]'::jsonb, 0))->>'status', 'guarded', 'D1: an empty fetch is guarded');
select is((select count(*)::int from public.campgrounds where source = 'mdc' and retired_at is null), 5, 'D2: and retires nothing');
select is((pg_temp.run('[]'::jsonb, 0, true))->>'status', 'guarded', 'D3: an empty fetch stays guarded even with accept');
select is((pg_temp.run(jsonb_build_array(pg_temp.five()->0, pg_temp.five()->1), 3))->>'status', 'guarded', 'D4: a drop to under half is guarded');
select is((select count(*)::int from public.campgrounds where source = 'mdc' and retired_at is null), 5, 'D5: and retires nothing');
select is((pg_temp.run(jsonb_build_array(pg_temp.five()->0, pg_temp.five()->1), 3))->>'status', 'guarded', 'D6: the 2nd such run is guarded');
select is((pg_temp.run(jsonb_build_array(pg_temp.five()->0, pg_temp.five()->1), 3))->>'status', 'guarded', 'D7: the 3rd such run is guarded');
select is((pg_temp.run(jsonb_build_array(pg_temp.five()->0, pg_temp.five()->1), 3))->>'status', 'ok', 'D8: the 4th such run is accepted');
select is((select count(*)::int from public.campgrounds where source = 'mdc' and retired_at is null), 2, 'D9: and retires the three that are gone');
select is((pg_temp.run(pg_temp.five(), 24))->>'unretired', '3', 'D10: they come back when MDC lists them again');
select is((pg_temp.run(jsonb_build_array(pg_temp.five()->0), 1, true))->>'status', 'ok', 'D11: accept takes a drop at once');
select is((select accepted from public.mdc_sync_runs order by id desc limit 1), true, 'D12: and the run log says so');
select pg_temp.run(pg_temp.five(), 24);

-- User-added campgrounds win -----------------------------------------------------------
select is((pg_temp.run(pg_temp.five() || jsonb_build_array(pg_temp.area(9901, 'Hilltop County Park', -91.005, 38.2)), 25))->>'skipped_user', '1',
  'U1: an area matching a User-added campground is skipped');
select is((select count(*)::int from public.campgrounds where id = 'mdc:9901'), 0, 'U2: and not inserted');
insert into public.campgrounds (id, name, location, agency, source, state) values
  ('user:m4', 'Test Ridge Conservation Area', st_setsrid(st_point(-92.004, 38.0), 4326)::geography, 'STATE', 'user', 'MO');
select is((pg_temp.run(pg_temp.five(), 24))->>'status', 'ok', 'U3: a run where an existing area now matches a User-added campground');
select is(pg_temp.reason('mdc:9900'), 'duplicate', 'U4: that mdc row is retired as duplicate');
select is((select areas from public.mdc_sync_runs order by id desc limit 1), 4, 'U5: and not counted toward the guard');

-- Bad rows ------------------------------------------------------------------------------
select pg_temp.run(pg_temp.five() || jsonb_build_array(
  jsonb_set(pg_temp.area(9902, 'Wrong Id Conservation Area', -92.0, 38.1), '{id}', '"ridb:m1"'),
  pg_temp.area(9903, '  ', -92.0, 38.1),
  jsonb_set(pg_temp.area(9904, 'No Points Conservation Area', -92.0, 38.1), '{camping_points}', '0')), 27);
select is((select count(*)::int from public.campgrounds where id in ('mdc:9902', 'mdc:9903', 'mdc:9904')), 0, 'B1: rows with a wrong id, no name or no points are ignored');
select is((select name from public.campgrounds where id = 'ridb:m1'), 'Birch Lake Campground', 'B2: a row can never write over another source''s id');

-- Whole words, missing facts, nameless areas ----------------------------------------------
insert into public.campgrounds (id, name, location, agency, source, state) values
  ('osm:node/7000005', 'Campbell Conservation Area Camp', st_setsrid(st_point(-91.47, 38.6), 4326)::geography, 'STATE', 'osm', 'MO');
select pg_temp.run(pg_temp.five() || jsonb_build_array(pg_temp.area(9905, 'Bell Conservation Area', -91.5, 38.6)), 25);
select is(pg_temp.reason('osm:node/7000005'), 'live', 'W1: "Bell" never matches inside "Campbell": names match on whole words');
select pg_temp.run(jsonb_set(jsonb_set(jsonb_set(pg_temp.five(), '{0,has_facts}', 'false'), '{0,reservation_url}', '""'), '{0,name}', '"Amidon Mem CA"'), 24);
select is((select name from public.campgrounds where id = 'mdc:8426'), 'Amidon Memorial Conservation Area', 'F1: with no facts row the stored name is kept');
select is((select reservation_url from public.campgrounds where id = 'mdc:8426'), 'https://mdc.mo.gov/conservation-area/a8426', 'F2: and its website is kept, not blanked');
select pg_temp.run(pg_temp.five() - 0, 23, false, array['mdc:8426']);
select is(pg_temp.reason('mdc:8426'), 'live', 'F3: a nameless area (still listed by MDC) is never retired as gone');

-- osm-sync's new rule ----------------------------------------------------------------------
select is((public.apply_osm_sync_state(r.run_id,
  jsonb_build_array(jsonb_build_object('id', 'osm:node/7000003', 'name', 'Amidon Memorial Conservation Area Camping',
    'description', '', 'lng', -90.10, 'lat', 37.56, 'reservation_url', '', 'contact', '{"phone":"","email":""}'::jsonb,
    'amenities', '{}'::jsonb, 'state', 'MO', 'operator', 'MDC', 'operator_wikidata', null)),
  '{}', '{}', 1, 0, '{}'::jsonb))->>'dropped_duplicate', '1', 'O6a: osm-sync counts a new OSM copy of an MDC area as a duplicate')
  from public.start_osm_sync_run('MO') r;
select is((select count(*)::int from public.campgrounds where id = 'osm:node/7000003'), 0, 'O6b: and never inserts it');

-- Other sources untouched; reading the facts -------------------------------------------------
select is((select count(*)::int from public.campgrounds c join before_hash b using (id) where md5(row(c.*)::text) <> b.h), 0,
  'N1: NPS, RIDB and user rows never changed');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select is((select count(*)::int from public.mdc_campgrounds), 0, 'P1: a signed-in user reads no MDC facts');
select is((select count(*)::int from public.mdc_sync_runs), 0, 'P2: nor the run log');
select pg_temp.act_as('22222222-2222-2222-2222-222222222222');
select ok((select count(*)::int from public.mdc_campgrounds) >= 5, 'P3: an admin reads the MDC facts');
reset role;

-- Due logic -------------------------------------------------------------------------------
select ok(public.start_mdc_sync_run(false) is null, 'T1: an unforced start right after an ok run is not due');

select * from finish();
rollback;
