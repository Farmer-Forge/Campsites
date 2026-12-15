-- Tests for 0030_mdc_dup_check_spatial_first.sql: both syncs' MDC duplicate checks stay fast
-- with production-sized data (0029's first production run timed out on PostgREST's 8 s
-- statement_timeout: about 2,100 live OSM rows x 234 MDC areas, a million name normalizations).
-- Here: 3,000 OSM and 5,000 RIDB rows across the US, 250 MDC areas in Missouri, one copy of
-- each kind. On ralph, P4 took 7.9 s with 0029's apply_mdc_sync and 31 ms with 0030's; P5
-- (osm-sync's copy of the rule, unchanged since 0029) takes about 0.1 s. The limit is 2 s.
-- The rule's results are covered in mdc_conservation_areas_test.sql. Run on ralph:
-- supabase test db. Rolled back.
begin;
select plan(6);

-- finishes(sql): true when the statement completes inside the statement_timeout set for the
-- call. (pgTAP's lives_ok can't report a timeout: query_canceled isn't caught by OTHERS.)
create function pg_temp.finishes(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return true;
exception when query_canceled then
  return false;
end;
$$;

delete from public.campgrounds where source = 'mdc';
delete from public.mdc_sync_runs;

-- 3,000 live OSM rows on a grid over the lower 48, none named like an MDC area.
insert into public.campgrounds (id, name, location, agency, source, state)
select 'osm:node/' || (8000000 + i), 'Grid Lake Campground ' || i,
       st_setsrid(st_point(-124 + (i % 100) * 0.57, 25 + (i / 100) * 0.8), 4326)::geography,
       'STATE', 'osm', null
from generate_series(1, 3000) i;
-- One OSM copy of MDC area 7 (1 km from its pin).
insert into public.campgrounds (id, name, location, agency, source, state) values
  ('osm:node/8999999', 'Speed Test Area 7 Conservation Area Campground',
   st_setsrid(st_point(-93.25 + 0.0, 36.5 + 0.009), 4326)::geography, 'STATE', 'osm', 'MO');
-- And 5,000 RIDB rows on an offset grid, as production has about 4,900 NPS and RIDB rows.
insert into public.campgrounds (id, name, location, agency, source, state)
select 'ridb:speed' || i, 'Grid Forest Campground ' || i,
       st_setsrid(st_point(-123.8 + (i % 100) * 0.57, 25.3 + (i / 100) * 0.48), 4326)::geography,
       'USFS', 'ridb', null
from generate_series(1, 5000) i;
-- Statistics as production had them: many OSM, NPS and RIDB rows, no MDC rows yet. (0029's
-- sweep then plans the MDC side as one row and tests every OSM x MDC pair by name.)
analyze public.campgrounds;

-- 250 MDC areas on a grid inside Missouri; area 7 is at (-93.25, 36.5).
create function pg_temp.areas() returns jsonb language sql as $$
  select jsonb_agg(jsonb_build_object('id', 'mdc:' || (95000 + i), 'area_id', 95000 + i,
    'name', 'Speed Test Area ' || i || ' Conservation Area', 'description', 'Primitive camping.',
    'lng', -95 + (i % 25) * 0.25, 'lat', 36.5 + (i / 25) * 0.3,
    'reservation_url', '', 'directions_url', '', 'camping_points', 1, 'designated_points', 0,
    'county', 'Test', 'map_link', '', 'reg_link', '') order by i)
  from generate_series(0, 249) i;
$$;

set local statement_timeout = '2s';
select ok(pg_temp.finishes($$select public.apply_mdc_sync(public.start_mdc_sync_run(true), pg_temp.areas(), 250, 0, '{}', false)$$),
  'P4: mdc-sync applies 250 areas against 3,000 OSM rows within 2 s');
reset statement_timeout;
select is((select status from public.mdc_sync_runs order by id desc limit 1), 'ok', 'P4b: the run is ok');
select is((select coalesce(retired_reason, 'live') from public.campgrounds where id = 'osm:node/8999999'), 'duplicate',
  'P4c: the OSM copy of area 7 is still retired as a duplicate');
select is((select count(*)::int from public.campgrounds where id like 'osm:node/80%' and retired_at is not null), 0,
  'P4d: no other OSM row is retired');

-- osm-sync: one Missouri batch of 1,500 rows (production's largest state batch is about 200),
-- one of them a copy of area 7, against the 250 live MDC areas.
set local statement_timeout = '2s';
select ok(pg_temp.finishes($$select public.apply_osm_sync_state(r.run_id,
    (select jsonb_agg(jsonb_build_object('id', 'osm:node/' || (8500000 + i),
       'name', case when i = 0 then 'Speed Test Area 7 Conservation Area Camping' else 'Grid Pond Campground ' || i end,
       'description', '', 'lng', case when i = 0 then -93.26 else -95.5 + (i % 50) * 0.08 end,
       'lat', case when i = 0 then 36.5 else 36.6 + (i / 50) * 0.08 end, 'reservation_url', '',
       'contact', '{"phone":"","email":""}'::jsonb, 'amenities', '{}'::jsonb, 'state', 'MO',
       'operator', null, 'operator_wikidata', null))
     from generate_series(0, 1499) i),
    '{}', '{}', 1500, 0, '{}'::jsonb)
  from public.start_osm_sync_run('MO') r$$),
  'P5: osm-sync applies 1,500 Missouri rows against 250 MDC areas within 2 s');
reset statement_timeout;
select is((select count(*)::int from public.campgrounds where id = 'osm:node/8500000'), 0,
  'P5b: and still drops the copy of area 7 as a duplicate');

select * from finish();
rollback;
-- ANALYZE's row estimates (pg_class.reltuples) aren't undone by the rollback: refresh them
-- so later test files are planned on the real table.
analyze public.campgrounds;
