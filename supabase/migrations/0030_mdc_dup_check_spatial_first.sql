-- mdc-sync's OSM-copy sweep: nearby pairs first (2026-12-14; spec 1, Fixes #14).
-- Hand-written and applied by hand (CLAUDE.md hard rule 3), additive only.
--
-- 0029's first production run timed out (PostgREST's 8 s statement_timeout). Its OSM-copy
-- sweep in apply_mdc_sync ran as a nested loop over every live OSM row x every live MDC
-- row, normalizing both names per pair before the distance test: about 2,100 x 234 pairs
-- and a million normalize_campground_name calls. The planner's statistics don't count the
-- MDC rows the same transaction just wrote, so it planned that side as one row and never
-- used the location index.
--
-- apply_mdc_sync below is 0029's body unchanged except for that one marked statement: a
-- materialized CTE finds the pairs within 10 km first, each MDC name is normalized up front
-- (not once per pair), and only those pairs get the whole-word name test. The rule itself (live MDC area within
-- 10 km, normalized name >= 5 characters, whole words) is unchanged. create or replace
-- keeps the function's owner and grants. apply_osm_sync_state's copy of the rule is left
-- as 0029 wrote it: it runs per OSM row against the location index and stays fast.
-- Tested by supabase/tests/mdc_dup_check_speed_test.sql (and the rule's results by
-- mdc_conservation_areas_test.sql).

create or replace function public.apply_mdc_sync(
  p_run_id int,
  p_rows jsonb,
  p_fetched_points int,
  p_unplaced_points int default 0,
  p_nameless_ids text[] default '{}',
  p_accept boolean default false
)
returns jsonb
language plpgsql
set search_path = public, extensions, pg_temp
as $$
declare
  v_prev int;
  v_last_ok_id int;
  v_guarded_since int;
  v_areas int;
  v_guarded boolean;
  v_new int := 0;
  v_updated int := 0;
  v_unretired int := 0;
  v_retired int := 0;
  v_skipped int := 0;
  v_osm int := 0;
  v_n int;
begin
  perform 1 from public.mdc_sync_runs r where r.id = p_run_id and r.status = 'running' for update;
  if not found then
    raise exception 'run % is not running', p_run_id using errcode = '22023';
  end if;

  if to_regclass('pg_temp.mdc_in') is not null then
    drop table pg_temp.mdc_in;
  end if;
  create temporary table mdc_in on commit drop as
  select x.id, x.area_id, btrim(x.name) as name, coalesce(x.description, '') as description,
         st_setsrid(st_point(x.lng, x.lat), 4326)::geography as location,
         coalesce(x.reservation_url, '') as reservation_url,
         coalesce(x.directions_url, '') as directions_url,
         x.camping_points, coalesce(x.designated_points, 0) as designated_points,
         coalesce(x.county, '') as county, coalesce(x.map_link, '') as map_link,
         coalesce(x.reg_link, '') as reg_link,
         coalesce(x.has_facts, true) as has_facts,
         false as user_dup
  from jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as x(
    id text, area_id int, name text, description text, lng float8, lat float8,
    reservation_url text, directions_url text, camping_points int, designated_points int,
    county text, map_link text, reg_link text, has_facts boolean)
  where x.id = 'mdc:' || x.area_id and x.area_id > 0
    and nullif(btrim(x.name), '') is not null
    and x.lng between -180 and 180 and x.lat between -90 and 90
    and coalesce(x.camping_points, 0) > 0;

  -- No facts row this time: keep what's stored (name, links, county), never blank it.
  update mdc_in i set
    name = c.name, reservation_url = c.reservation_url, directions_url = c.directions_url,
    county = coalesce(m.county, i.county), map_link = coalesce(m.map_link, i.map_link),
    reg_link = coalesce(m.reg_link, i.reg_link)
  from public.campgrounds c left join public.mdc_campgrounds m on m.campground_id = c.id
  where not i.has_facts and c.id = i.id and c.source = 'mdc';

  -- User-added campgrounds win (spec Part A, Duplicates).
  update mdc_in i set user_dup = true
  where exists (
    select 1 from public.campgrounds c
    where c.source = 'user' and c.retired_at is null
      and st_dwithin(c.location, i.location, 2000)
      and similarity(public.normalize_campground_name(c.name), public.normalize_campground_name(i.name)) > 0.5
  );
  select count(*) filter (where user_dup), count(*) filter (where not user_dup)
    into v_skipped, v_areas from mdc_in;

  select r.areas, r.id into v_prev, v_last_ok_id from public.mdc_sync_runs r
   where r.status = 'ok' and r.id <> p_run_id
   order by r.started_at desc, r.id desc limit 1;
  select count(*) into v_guarded_since from public.mdc_sync_runs r
   where r.status = 'guarded' and coalesce(r.fetched_points, 0) > 0
     and r.id > coalesce(v_last_ok_id, 0) and r.id <> p_run_id;
  v_guarded := coalesce(p_fetched_points, 0) = 0 or v_areas = 0
    or (v_prev is not null and v_areas < 0.5 * v_prev
        and v_guarded_since < 3 and not coalesce(p_accept, false));

  -- Existing mdc rows for a User-added match: retired as duplicate.
  update public.campgrounds c
     set retired_at = now(), retired_reason = 'duplicate', updated_at = now()
    from mdc_in i
   where c.id = i.id and i.user_dup and c.source = 'mdc' and c.retired_at is null;
  get diagnostics v_n = row_count;
  v_retired := v_retired + v_n;

  select count(*) into v_unretired
    from public.campgrounds c join mdc_in i on i.id = c.id
   where not i.user_dup and c.source = 'mdc' and c.retired_at is not null;

  with up as (
    insert into public.campgrounds as c (
      id, park_code, name, description, location, amenities, fees, reservation_url,
      directions_url, images, contact, updated_at, agency, source, state,
      retired_at, retired_reason)
    select i.id, null, i.name, i.description, i.location, '{}'::jsonb, '[]'::jsonb,
           i.reservation_url, i.directions_url, '[]'::jsonb,
           jsonb_build_object('phone', '', 'email', ''), now(), 'STATE', 'mdc', 'MO', null, null
    from mdc_in i where not i.user_dup
    on conflict (id) do update set
      name = excluded.name, description = excluded.description, location = excluded.location,
      reservation_url = excluded.reservation_url, directions_url = excluded.directions_url,
      updated_at = now(), state = excluded.state,
      retired_at = null, retired_reason = null
    where c.source = 'mdc'
    returning (xmax = 0) as inserted
  )
  select count(*) filter (where inserted), count(*) filter (where not inserted)
    into v_new, v_updated from up;

  insert into public.mdc_campgrounds as m (
    campground_id, area_id, camping_points, designated_points, county, map_link, reg_link, last_seen_at)
  select i.id, i.area_id, i.camping_points, i.designated_points, i.county, i.map_link, i.reg_link, now()
  from mdc_in i join public.campgrounds c on c.id = i.id and c.source = 'mdc'
  on conflict (campground_id) do update set
    camping_points = excluded.camping_points, designated_points = excluded.designated_points,
    county = excluded.county, map_link = excluded.map_link, reg_link = excluded.reg_link,
    last_seen_at = now();

  if not v_guarded then
    update public.campgrounds c
       set retired_at = now(), retired_reason = 'gone_from_mdc', updated_at = now()
     where c.source = 'mdc' and c.retired_at is null
       and not exists (select 1 from mdc_in i where i.id = c.id)
       and not (c.id = any(coalesce(p_nameless_ids, '{}'::text[])));
    get diagnostics v_n = row_count;
    v_retired := v_retired + v_n;
  end if;

  -- OSM copies of a live MDC area (the same rule apply_osm_sync_state now uses).
  -- 0030: nearby pairs first (the location index), names second; MDC names normalized up front.
  with m as materialized (
    select c.location, ' ' || public.normalize_campground_name(c.name) || ' ' as norm
    from public.campgrounds c
    where c.source = 'mdc' and c.retired_at is null
      and length(public.normalize_campground_name(c.name)) >= 5
  ), near as materialized (
    select o.id, o.name, m.norm
    from m join public.campgrounds o
      on o.source = 'osm' and o.retired_at is null
     and st_dwithin(m.location, o.location, 10000)
  )
  update public.campgrounds o
     set retired_at = now(), retired_reason = 'duplicate', updated_at = now()
   where o.id in (
     select n.id from near n
     where position(n.norm in ' ' || public.normalize_campground_name(n.name) || ' ') > 0
   );
  get diagnostics v_osm = row_count;

  update public.mdc_sync_runs set
    status = case when v_guarded then 'guarded' else 'ok' end,
    finished_at = now(),
    accepted = coalesce(p_accept, false),
    fetched_points = p_fetched_points,
    unplaced_points = coalesce(p_unplaced_points, 0),
    areas = v_areas,
    kept_new = v_new,
    kept_updated = v_updated,
    unretired = v_unretired,
    retired = v_retired,
    skipped_user = v_skipped,
    osm_duplicates_retired = v_osm
  where id = p_run_id;

  return jsonb_build_object(
    'status', case when v_guarded then 'guarded' else 'ok' end,
    'fetched_points', p_fetched_points, 'areas', v_areas, 'kept_new', v_new,
    'kept_updated', v_updated, 'unretired', v_unretired, 'retired', v_retired,
    'skipped_user', v_skipped, 'osm_duplicates_retired', v_osm);
end;
$$;
