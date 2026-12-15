-- Missouri Department of Conservation camping areas (Shawn, 2026-12-13; spec 1, Fixes #14;
-- design ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md on Lisa, Part A).
-- Hand-written and applied by hand (CLAUDE.md hard rule 3), additive only.
--
-- What this adds:
--   * Source 'mdc': one Campground per Conservation area with camping (agency 'STATE'),
--     pinned at its representative Camping point. Retired, never deleted (ADR 0003, now
--     for 'osm' and 'mdc'): the retire check and the retired_reason list are re-created
--     with 'mdc' and 'gone_from_mdc'.
--   * mdc_campgrounds: the MDC-only facts for each mdc row. mdc_sync_runs: one row per run.
--     Both admin-read only, like osm_campgrounds and osm_sync_runs.
--   * start_mdc_sync_run / apply_mdc_sync / fail_mdc_sync_run: the database half of the
--     mdc-sync edge function, callable only with the service role.
--   * apply_osm_sync_state: one more duplicate rule. An OSM row is a duplicate of a live
--     mdc campground within 10 km whose normalized name appears, as whole words, inside the
--     OSM row's normalized name (an OSM pin can sit kilometres from our pin inside a large area).
--     Everything else in it is 0025's body unchanged.
--   * call_mdc_sync() and a daily pg_cron job. It does nothing until the Vault secrets
--     'mdc_sync_url' and 'mdc_sync_key' exist; creating them turns the sync on.
-- NPS, RIDB and user rows are never changed by anything here.
-- Tested by supabase/tests/mdc_conservation_areas_test.sql.

-- 1. Retiring extends to mdc -------------------------------------------------------

alter table public.campgrounds drop constraint campgrounds_retired_reason_check;
alter table public.campgrounds add constraint campgrounds_retired_reason_check
  check (retired_reason in ('gone_from_osm', 'not_state_run', 'duplicate', 'gone_from_mdc'));

-- Both set or both null, and only an osm or mdc row may be retired.
alter table public.campgrounds drop constraint campgrounds_check;
alter table public.campgrounds add constraint campgrounds_check
  check (
    (retired_at is null and retired_reason is null)
    or (retired_at is not null and retired_reason is not null and source in ('osm', 'mdc'))
  );

-- 2. MDC-only facts and the run log --------------------------------------------------

create table public.mdc_campgrounds (
  -- cascade: these facts mean nothing without their campground (and campgrounds are
  -- never deleted by the sync, only retired).
  campground_id text primary key references public.campgrounds (id) on delete cascade,
  area_id int not null unique check (area_id > 0),
  camping_points int not null check (camping_points > 0),
  designated_points int not null check (designated_points >= 0 and designated_points <= camping_points),
  county text not null default '',
  map_link text not null default '',
  reg_link text not null default '',
  last_seen_at timestamptz not null default now()
);

alter table public.mdc_campgrounds enable row level security;
revoke all on public.mdc_campgrounds from anon, authenticated;
grant select on public.mdc_campgrounds to authenticated;
create policy "admins read mdc_campgrounds" on public.mdc_campgrounds
  for select to authenticated using (public.is_admin(auth.uid()));

create table public.mdc_sync_runs (
  id int generated always as identity primary key,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running', 'ok', 'failed', 'guarded')),
  forced boolean not null default false,
  accepted boolean not null default false,
  fetched_points int,
  unplaced_points int,
  areas int,
  kept_new int,
  kept_updated int,
  unretired int,
  retired int,
  skipped_user int,
  osm_duplicates_retired int,
  error text
);

alter table public.mdc_sync_runs enable row level security;
revoke all on public.mdc_sync_runs from anon, authenticated;
revoke all on sequence public.mdc_sync_runs_id_seq from anon, authenticated;
grant select on public.mdc_sync_runs to authenticated;
create policy "admins read mdc_sync_runs" on public.mdc_sync_runs
  for select to authenticated using (public.is_admin(auth.uid()));

-- 3. The sync's database half --------------------------------------------------------

-- Start a run. Returns null when another run is in progress or nothing is due. A run
-- still 'running' after 10 minutes is marked failed ("timed out"). p_force runs now.
-- Otherwise a run is due when there's no ok or guarded run in 27 days and no attempt
-- of any kind in 20 hours: a failed run is retried the next day, and an ok or guarded
-- one waits about a month (so the guard's "4th run" is about 3 months out).
create function public.start_mdc_sync_run(p_force boolean default false)
returns int
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_run int;
begin
  perform pg_advisory_xact_lock(hashtext('mdc-sync'));

  update public.mdc_sync_runs r
     set status = 'failed', finished_at = now(), error = 'timed out'
   where r.status = 'running' and r.started_at < now() - interval '10 minutes';

  if exists (select 1 from public.mdc_sync_runs r where r.status = 'running') then
    return null;
  end if;

  if not coalesce(p_force, false) and (
       exists (select 1 from public.mdc_sync_runs r
                where r.status in ('ok', 'guarded') and r.started_at > now() - interval '27 days')
    or exists (select 1 from public.mdc_sync_runs r
                where r.started_at > now() - interval '20 hours')) then
    return null;
  end if;

  insert into public.mdc_sync_runs (forced) values (coalesce(p_force, false)) returning id into v_run;
  return v_run;
end;
$$;

create function public.fail_mdc_sync_run(p_run_id int, p_error text)
returns void
language sql
set search_path = public, pg_temp
as $$
  update public.mdc_sync_runs
     set status = 'failed', finished_at = now(), error = left(p_error, 2000)
   where id = p_run_id and status = 'running';
$$;

-- Apply one fetch of MDC's camping layer in one transaction.
--   p_rows: one element per Conservation area, {id, area_id, name, description, lng, lat,
--           reservation_url, directions_url, camping_points, designated_points, county,
--           map_link, reg_link} (built by mdc-sync).
--           has_facts is false when MDC's area-facts layer had no row for the area: the
--           stored name, links and county are kept, never blanked.
--   p_fetched_points: how many camping features MDC returned; p_unplaced_points: how
--           many of them had no area or no usable point.
--   p_nameless_ids: areas with camping points but no name anywhere: left exactly as they
--           are (neither upserted nor retired), like osm-sync's unplaced ids.
--   p_accept: accept a drop the guard is holding (a forced run after a hand check).
-- An area matching a live User-added campground (within 2 km, name similarity > 0.5)
-- isn't inserted, and an existing mdc row for it is retired as 'duplicate'.
-- The guard: when MDC returned no camping points, or the areas kept (User-added matches
-- left out) are under half of the last ok run's, nothing is retired as gone and the run
-- is 'guarded'. A drop is accepted on the 4th run in a row that would be guarded for it
-- (3 guarded runs with data before it), or with p_accept. An empty fetch is always
-- guarded, whatever p_accept says.
create function public.apply_mdc_sync(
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
  update public.campgrounds o
     set retired_at = now(), retired_reason = 'duplicate', updated_at = now()
   where o.source = 'osm' and o.retired_at is null
     and exists (
       select 1 from public.campgrounds m
       where m.source = 'mdc' and m.retired_at is null
         and st_dwithin(m.location, o.location, 10000)
         and length(public.normalize_campground_name(m.name)) >= 5
         and position(' ' || public.normalize_campground_name(m.name) || ' ' in ' ' || public.normalize_campground_name(o.name) || ' ') > 0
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

revoke all on function public.start_mdc_sync_run(boolean) from public, anon, authenticated;
revoke all on function public.fail_mdc_sync_run(int, text) from public, anon, authenticated;
revoke all on function public.apply_mdc_sync(int, jsonb, int, int, text[], boolean) from public, anon, authenticated;
grant execute on function public.start_mdc_sync_run(boolean) to service_role;
grant execute on function public.fail_mdc_sync_run(int, text) to service_role;
grant execute on function public.apply_mdc_sync(int, jsonb, int, int, text[], boolean) to service_role;

-- 4. osm-sync: OSM copies of an MDC area are duplicates ------------------------------
-- 0025's body, with the mdc rule added to the duplicate check (marked below). Same
-- signature and settings; create or replace keeps its grant (service_role only).
create or replace function public.apply_osm_sync_state(
  p_run_id int,
  p_rows jsonb,
  p_dropped_ids text[],
  p_unplaced_ids text[],
  p_fetched int,
  p_dropped_no_name int,
  p_operators jsonb
)
returns jsonb
language plpgsql
set search_path = public, extensions, pg_temp
as $$
declare
  v_state text;
  v_prev int;
  v_kept int := coalesce(jsonb_array_length(p_rows), 0);
  v_guarded boolean;
  v_new int := 0;
  v_updated int := 0;
  v_dup int := 0;
  v_retired int := 0;
  v_unretired int := 0;
  v_n int;
  v_near jsonb;
  v_last_ok_id int;
  v_guarded_since int;
begin
  select r.state into v_state from public.osm_sync_runs r
   where r.id = p_run_id and r.status = 'running'
   for update;
  if v_state is null then
    raise exception 'run % is not running', p_run_id using errcode = '22023';
  end if;

  select r.kept_classified, r.id into v_prev, v_last_ok_id from public.osm_sync_runs r
   where r.state = v_state and r.status = 'ok' and r.id <> p_run_id
   order by r.started_at desc, r.id desc limit 1;
  select count(*) into v_guarded_since from public.osm_sync_runs r
   where r.state = v_state and r.status = 'guarded' and coalesce(r.fetched, 0) > 0
     and r.id > coalesce(v_last_ok_id, 0) and r.id <> p_run_id;
  v_guarded := coalesce(p_fetched, 0) = 0
    or (v_prev is not null and v_kept < 0.5 * v_prev and v_guarded_since < 3);

  if to_regclass('pg_temp.osm_in') is not null then
    drop table pg_temp.osm_in;
  end if;
  create temporary table osm_in on commit drop as
  select x.id, x.name, x.description,
         st_setsrid(st_point(x.lng, x.lat), 4326)::geography as location,
         x.reservation_url, coalesce(x.contact, '{}'::jsonb) as contact,
         coalesce(x.amenities, '{}'::jsonb) as amenities, x.state,
         x.operator, x.operator_wikidata,
         false as is_duplicate
  from jsonb_to_recordset(coalesce(p_rows, '[]'::jsonb)) as x(
    id text, name text, description text, lng float8, lat float8, reservation_url text,
    contact jsonb, amenities jsonb, state text, operator text, operator_wikidata text)
  where x.id like 'osm:%' and x.name is not null and x.lng is not null and x.lat is not null;

  -- Duplicates: a live NPS/RIDB campground within 300 m with a similar name.
  update osm_in i set is_duplicate = true
  where exists (
    select 1 from public.campgrounds c
    where c.source <> 'osm' and c.retired_at is null
      and st_dwithin(c.location, i.location, 300)
      and similarity(public.normalize_campground_name(c.name), public.normalize_campground_name(i.name)) > 0.5
  );
  -- 0029: or a live MDC area within 10 km whose name is inside this one's, as whole words.
  update osm_in i set is_duplicate = true
  where not i.is_duplicate and exists (
    select 1 from public.campgrounds m
    where m.source = 'mdc' and m.retired_at is null
      and st_dwithin(m.location, i.location, 10000)
      and length(public.normalize_campground_name(m.name)) >= 5
      and position(' ' || public.normalize_campground_name(m.name) || ' ' in ' ' || public.normalize_campground_name(i.name) || ' ') > 0
  );
  select count(*) into v_dup from osm_in where is_duplicate;

  -- Near misses (for review): within 300 m of a live NPS/RIDB campground, names not similar.
  select coalesce(jsonb_agg(m order by m->>'osm_id'), '[]'::jsonb) into v_near from (
    select jsonb_build_object(
      'osm_id', i.id, 'osm_name', i.name, 'other_id', c.id, 'other_name', c.name,
      'distance_m', round(st_distance(c.location, i.location)::numeric),
      'similarity', round(similarity(public.normalize_campground_name(c.name),
                                     public.normalize_campground_name(i.name))::numeric, 2)) as m
    from osm_in i
    join public.campgrounds c on c.source <> 'osm' and c.retired_at is null
      and st_dwithin(c.location, i.location, 300)
    where not i.is_duplicate
    limit 200
  ) near;

  -- Already-present osm rows that are now duplicates: retired as duplicate.
  update public.campgrounds c
     set retired_at = now(), retired_reason = 'duplicate', updated_at = now()
    from osm_in i
   where c.id = i.id and i.is_duplicate and c.retired_at is null;
  get diagnostics v_n = row_count;
  v_retired := v_retired + v_n;

  select count(*) into v_unretired
    from public.campgrounds c join osm_in i on i.id = c.id
   where not i.is_duplicate and c.retired_at is not null;

  with up as (
    insert into public.campgrounds as c (
      id, park_code, name, description, location, amenities, fees, reservation_url,
      directions_url, images, contact, updated_at, agency, source, state,
      retired_at, retired_reason)
    select i.id, null, i.name, coalesce(i.description, ''), i.location, i.amenities, '[]'::jsonb,
           coalesce(i.reservation_url, ''), '', '[]'::jsonb, i.contact, now(), 'STATE', 'osm',
           i.state, null, null
    from osm_in i where not i.is_duplicate
    on conflict (id) do update set
      name = excluded.name, description = excluded.description, location = excluded.location,
      amenities = excluded.amenities, reservation_url = excluded.reservation_url,
      contact = excluded.contact, updated_at = now(), state = excluded.state,
      retired_at = null, retired_reason = null
    where c.source = 'osm'
    returning (xmax = 0) as inserted
  )
  select count(*) filter (where inserted), count(*) filter (where not inserted)
    into v_new, v_updated from up;

  insert into public.osm_campgrounds as o (campground_id, overpass_state, operator, operator_wikidata, last_seen_at)
  select i.id, v_state, i.operator, i.operator_wikidata, now()
  from osm_in i join public.campgrounds c on c.id = i.id and c.source = 'osm'
  on conflict (campground_id) do update set
    overpass_state = excluded.overpass_state, operator = excluded.operator,
    operator_wikidata = excluded.operator_wikidata, last_seen_at = now();

  if not v_guarded then
    update public.campgrounds c
       set retired_at = now(), retired_reason = 'not_state_run', updated_at = now()
      from public.osm_campgrounds o
     where o.campground_id = c.id and o.overpass_state = v_state
       and c.source = 'osm' and c.retired_at is null
       and c.id = any(coalesce(p_dropped_ids, '{}'::text[]));
    get diagnostics v_n = row_count;
    v_retired := v_retired + v_n;

    update public.campgrounds c
       set retired_at = now(), retired_reason = 'gone_from_osm', updated_at = now()
      from public.osm_campgrounds o
     where o.campground_id = c.id and o.overpass_state = v_state
       and c.source = 'osm' and c.retired_at is null
       and not exists (select 1 from osm_in i where i.id = c.id)
       and not (c.id = any(coalesce(p_dropped_ids, '{}'::text[])))
       and not (c.id = any(coalesce(p_unplaced_ids, '{}'::text[])));
    get diagnostics v_n = row_count;
    v_retired := v_retired + v_n;
  end if;

  update public.osm_sync_runs set
    status = case when v_guarded then 'guarded' else 'ok' end,
    finished_at = now(),
    fetched = p_fetched,
    kept_classified = v_kept,
    kept_new = v_new,
    kept_updated = v_updated,
    dropped_not_state_run = coalesce(array_length(p_dropped_ids, 1), 0),
    dropped_no_name = p_dropped_no_name,
    dropped_duplicate = v_dup,
    dropped_no_point = coalesce(array_length(p_unplaced_ids, 1), 0),
    retired = v_retired,
    unretired = v_unretired,
    operators = p_operators,
    near_misses = v_near
  where id = p_run_id;

  return jsonb_build_object(
    'state', v_state, 'status', case when v_guarded then 'guarded' else 'ok' end,
    'fetched', p_fetched, 'kept_classified', v_kept, 'kept_new', v_new,
    'kept_updated', v_updated, 'dropped_duplicate', v_dup, 'retired', v_retired,
    'unretired', v_unretired, 'near_misses', jsonb_array_length(v_near));
end;
$$;

-- 5. The schedule ----------------------------------------------------------------------
-- Daily at 09:00 UTC pg_cron calls call_mdc_sync(), which posts to the mdc-sync edge
-- function through pg_net. The function asks start_mdc_sync_run() whether a run is due
-- (about monthly; a failure is retried the next day). The URL and key come from Vault,
-- never from this file: create 'mdc_sync_url' and 'mdc_sync_key' by hand, at the
-- rollout's last step, after the forced run is checked. Until both exist this does nothing.

create function public.call_mdc_sync()
returns bigint
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_url text;
  v_key text;
begin
  select s.decrypted_secret into v_url from vault.decrypted_secrets s where s.name = 'mdc_sync_url';
  select s.decrypted_secret into v_key from vault.decrypted_secrets s where s.name = 'mdc_sync_key';
  if v_url is null or v_url = '' or v_key is null or v_key = '' then
    return null;
  end if;
  return net.http_post(
    url := v_url,
    headers := jsonb_build_object('apikey', v_key, 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 120000
  );
end;
$$;

revoke all on function public.call_mdc_sync() from public, anon, authenticated, service_role;

select cron.schedule('mdc-sync', '0 9 * * *', 'select public.call_mdc_sync()');
