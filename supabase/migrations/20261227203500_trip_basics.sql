-- Trip basics (trip routes design, Part A; Shawn, 2026-12-26): an optional start point and start
-- date on a trip, and the nights at each stop. Additive: the app that is live today names its
-- columns, so it keeps working unchanged. The row policies from 0020 (own rows, active accounts)
-- and the table grants cover new columns; supabase/tests/trip_basics_test.sql proves it.
--
-- A start point is often someone's home. Never log it, and never return it from a function that
-- answers for anyone but the trip's owner.

alter table public.trips
  add column starts_on date,
  add column start_label text,
  add column start_lat double precision,
  add column start_lng double precision,
  -- Leaves out 'infinity', which a date column otherwise accepts.
  add constraint trips_starts_on_range check (starts_on between date '2000-01-01' and date '2100-12-31'),
  add constraint trips_start_both_or_neither check ((start_lat is null) = (start_lng is null)),
  add constraint trips_start_range check (start_lat between -90 and 90 and start_lng between -180 and 180),
  -- 0,0 means "no location" everywhere else in this database.
  add constraint trips_start_not_zero check (not (start_lat = 0 and start_lng = 0)),
  add constraint trips_start_label_text check (char_length(start_label) between 1 and 80 and start_label !~ '^\s|\s$'),
  -- Clearing the point clears its name too, so "Grandma's house" can't stay behind.
  add constraint trips_start_label_needs_point check (start_label is null or start_lat is not null);

alter table public.trip_stops
  add column nights smallint not null default 1,
  add constraint trip_stops_nights_range check (nights between 0 and 60);

comment on column public.trips.start_lat is 'Optional start point, often a home address: owner only, never logged.';
comment on column public.trips.start_lng is 'Optional start point, often a home address: owner only, never logged.';
