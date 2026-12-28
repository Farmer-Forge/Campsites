-- The driving route of a trip (trip routes design, Part B; Shawn, 2026-12-26 and 2026-12-27).
-- The edge function trip-route asks openrouteservice for a route once, and saves it here.
-- Additive: the app that is live today names its columns, so it keeps working unchanged.
-- Tested by supabase/tests/trip_routes_test.sql.
--
-- A route can begin near someone's home. So it is deleted in the same transaction as any change
-- to the points it was made from, and an answer that arrives late can't bring it back:
-- trips.route_rev goes up with each such change, and a save must name the current one.

alter table public.trips add column route_rev int not null default 0;
comment on column public.trips.route_rev is 'Goes up each time the points of the trip''s route change. Kept by a trigger; nobody can set it.';

create table public.trip_routes (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  input_hash text not null,
  route geography(LineString, 4326) not null,
  -- In order: from_stop_id (null: leaves the start point, first leg only), to_stop_id, metres,
  -- seconds, start_fraction, end_fraction. The fractions are places on route, as st_linelocatepoint
  -- measures them, not shares of the road miles.
  legs jsonb not null,
  metres double precision not null,
  seconds double precision not null,
  provider text not null,
  computed_at timestamptz not null default now()
);
comment on table public.trip_routes is 'Saved driving routes, one per trip. Can begin near a home: owner only, never logged. CC-BY-SA 4.0, openrouteservice by HeiGIT, data from OpenStreetMap.';

-- Who is asking the provider for a trip's route at the moment, so that only one request does.
create table public.trip_route_claims (
  trip_id uuid primary key references public.trips (id) on delete cascade,
  claim_id uuid not null,
  input_hash text not null,
  expires_at timestamptz not null
);

-- New routes per person per UTC day.
create table public.trip_route_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count int not null,
  primary key (user_id, day)
);

alter table public.trip_routes enable row level security;
alter table public.trip_route_claims enable row level security;
alter table public.trip_route_usage enable row level security;
revoke all on public.trip_routes, public.trip_route_claims, public.trip_route_usage from public, anon, authenticated;
grant select on public.trip_routes to authenticated;
grant all on public.trip_routes, public.trip_route_claims, public.trip_route_usage to service_role;

create policy "users read own trip routes" on public.trip_routes
  for select to authenticated using (
    public.is_active_user(auth.uid())
    and exists (select 1 from public.trips where trips.id = trip_routes.trip_id and trips.user_id = auth.uid())
  );

-- Security definer: owners can't write trip_routes themselves.
create function public.trips_route_points_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  if tg_op = 'INSERT' then
    new.route_rev := 0;
  elsif new.route_rev is distinct from old.route_rev
     or new.start_lat is distinct from old.start_lat
     or new.start_lng is distinct from old.start_lng then
    -- Whatever was asked for, it only ever goes up: an old number would let a late save in.
    new.route_rev := old.route_rev + 1;
    delete from public.trip_routes where trip_id = new.id;
  end if;
  return new;
end;
$$;
revoke all on function public.trips_route_points_changed() from public, anon, authenticated;

create trigger trips_route_points_changed
  before insert or update on public.trips
  for each row execute function public.trips_route_points_changed();

-- A change to the stops raises the trip's route_rev, and the trigger above does the rest.
create function public.trip_stops_route_points_changed()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.trips set route_rev = route_rev + 1
  where id in (case when tg_op <> 'INSERT' then old.trip_id end, case when tg_op <> 'DELETE' then new.trip_id end);
  return null;
end;
$$;
revoke all on function public.trip_stops_route_points_changed() from public, anon, authenticated;

create trigger trip_stops_route_points_added_or_removed
  after insert or delete on public.trip_stops
  for each row execute function public.trip_stops_route_points_changed();
create trigger trip_stops_route_points_changed
  after update on public.trip_stops
  for each row
  when ((old.trip_id, old.campground_id, old.position) is distinct from (new.trip_id, new.campground_id, new.position))
  execute function public.trip_stops_route_points_changed();

-- The four functions below are trip-route's, called as service_role. Each locks the trip first,
-- so they and the triggers take turns.

-- May this request ask the provider? 'go' comes with a claim_id; every other answer costs nothing.
create function public.claim_trip_route(p_trip_id uuid, p_route_rev int, p_input_hash text, out outcome text, out claim_id uuid)
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_user uuid;
  v_rev int;
  v_today date := (now() at time zone 'utc')::date;
begin
  select t.user_id, t.route_rev into v_user, v_rev from public.trips t where t.id = p_trip_id for update;
  if not found then
    outcome := 'not_found';
    return;
  end if;
  if v_rev is distinct from p_route_rev then
    outcome := 'out_of_date';
    return;
  end if;
  if exists (select 1 from public.trip_routes r where r.trip_id = p_trip_id and r.input_hash = p_input_hash) then
    outcome := 'saved';
    return;
  end if;
  -- clock_timestamp(): this may have waited for the lock, and now() is when it began.
  if exists (select 1 from public.trip_route_claims c
             where c.trip_id = p_trip_id and c.input_hash = p_input_hash and c.expires_at > clock_timestamp()) then
    outcome := 'in_progress';
    return;
  end if;
  -- A saved route for other points at this revision: a sync has moved a campground.
  delete from public.trip_routes r where r.trip_id = p_trip_id;

  -- One statement, because the trip's lock doesn't cover the same person's other trips.
  insert into public.trip_route_usage as u (user_id, day, count) values (v_user, v_today, 1)
  on conflict (user_id, day) do update set count = u.count + 1 where u.count < 50;
  if not found then
    outcome := 'limit_reached';
    return;
  end if;
  delete from public.trip_route_usage u where u.user_id = v_user and u.day < v_today - 7;

  outcome := 'go';
  claim_id := gen_random_uuid();
  -- A little longer than trip-route's 15 s provider timeout.
  insert into public.trip_route_claims as c (trip_id, claim_id, input_hash, expires_at)
  values (p_trip_id, claim_trip_route.claim_id, p_input_hash, clock_timestamp() + interval '30 seconds')
  on conflict (trip_id) do update
    set claim_id = excluded.claim_id, input_hash = excluded.input_hash, expires_at = excluded.expires_at;
end;
$$;

-- p_legs: [{from_stop_id, to_stop_id, metres, seconds, line: [[lng, lat], …]}], in travel order.
-- Answers 'saved', 'out_of_date', or 'no_route' for a line with no length.
create function public.save_trip_route(p_trip_id uuid, p_route_rev int, p_claim_id uuid, p_input_hash text, p_provider text, p_legs jsonb)
returns text
language plpgsql
set search_path = public, pg_temp
as $$
declare
  v_rev int;
  v_leg jsonb;
  v_n bigint;
  v_line geometry;
  v_lines geometry[] := '{}';
  v_ends double precision[] := '{}';
  v_total double precision := 0;
  v_previous geometry;
begin
  select t.route_rev into v_rev from public.trips t where t.id = p_trip_id for update;
  if not found or v_rev is distinct from p_route_rev
     or not exists (select 1 from public.trip_route_claims c where c.trip_id = p_trip_id and c.claim_id = p_claim_id) then
    return 'out_of_date';
  end if;

  if jsonb_array_length(p_legs) = 0 then
    raise exception 'a route has at least one leg' using errcode = '22023';
  end if;
  for v_leg, v_n in select * from jsonb_array_elements(p_legs) with ordinality loop
    if v_leg ->> 'to_stop_id' is null or (v_n > 1 and v_leg ->> 'from_stop_id' is null) then
      raise exception 'leg % does not say which stops it joins', v_n using errcode = '22023';
    end if;
    v_line := st_force2d(st_setsrid(st_geomfromgeojson(jsonb_build_object('type', 'LineString', 'coordinates', v_leg -> 'line')), 4326));
    if v_n > 1 and not st_equals(st_startpoint(v_line), v_previous) then
      raise exception 'leg % does not begin where the one before it ends', v_n using errcode = '22023';
    end if;
    v_previous := st_endpoint(v_line);
    -- About 100 m, leg by leg, so each stop stays on the line.
    if st_length(v_line) > 0 then
      v_line := st_simplify(v_line, 0.0009, true);
    end if;
    -- Measured in degrees on purpose: st_linelocatepoint does the same.
    v_total := v_total + st_length(v_line);
    v_lines := v_lines || v_line;
    v_ends := v_ends || v_total;
  end loop;

  delete from public.trip_route_claims c where c.trip_id = p_trip_id;
  delete from public.trip_routes r where r.trip_id = p_trip_id;
  if v_total = 0 then
    return 'no_route';
  end if;

  insert into public.trip_routes (trip_id, input_hash, route, legs, metres, seconds, provider)
  select p_trip_id, p_input_hash,
    st_removerepeatedpoints(st_makeline(v_lines))::geography,
    jsonb_agg(jsonb_build_object(
      'from_stop_id', l ->> 'from_stop_id', 'to_stop_id', l ->> 'to_stop_id',
      'metres', (l ->> 'metres')::double precision, 'seconds', (l ->> 'seconds')::double precision,
      'start_fraction', case when n = 1 then 0 else v_ends[n - 1] / v_total end,
      'end_fraction', v_ends[n] / v_total) order by n),
    sum((l ->> 'metres')::double precision), sum((l ->> 'seconds')::double precision), p_provider
  from jsonb_array_elements(p_legs) with ordinality x(l, n);
  return 'saved';
end;
$$;

-- After a failure. Only the request that holds the claim can release it.
create function public.release_trip_route_claim(p_trip_id uuid, p_claim_id uuid)
returns void
language sql
set search_path = public, pg_temp
as $$
  delete from public.trip_route_claims where trip_id = p_trip_id and claim_id = p_claim_id;
$$;

-- For a trip whose points no longer make a route (under 2, or over 50).
create function public.clear_trip_route(p_trip_id uuid, p_route_rev int)
returns void
language plpgsql
set search_path = public, pg_temp
as $$
begin
  perform 1 from public.trips where id = p_trip_id and route_rev = p_route_rev for update;
  if found then
    delete from public.trip_routes where trip_id = p_trip_id;
  end if;
end;
$$;

revoke all on function
  public.claim_trip_route(uuid, int, text),
  public.save_trip_route(uuid, int, uuid, text, text, jsonb),
  public.release_trip_route_claim(uuid, uuid),
  public.clear_trip_route(uuid, int)
from public, anon, authenticated;
grant execute on function
  public.claim_trip_route(uuid, int, text),
  public.save_trip_route(uuid, int, uuid, text, text, jsonb),
  public.release_trip_route_claim(uuid, uuid),
  public.clear_trip_route(uuid, int)
to service_role;
