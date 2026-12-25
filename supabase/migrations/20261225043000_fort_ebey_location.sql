-- Fort Ebey State Park (Washington) gets its real location (Shawn, 2026-12-24).
-- Hand-written and applied by hand (CLAUDE.md hard rule 3). Data only: one row.
--
-- NPS sends a point in the Texas panhandle, so 0024's trigger set the state to TX
-- (location_overrode) although NPS's address says WA. The new point is the campground's
-- in OpenStreetMap (way 1410393601). The trigger then sets the state back to WA and logs
-- it, and the next osm-sync of WA retires its own copy as a duplicate (within 300 m,
-- same name). nps-sync/transform.ts makes the same correction, so a later sync keeps it.
-- Does nothing on an empty database, or if the point is already west of -110.
update public.campgrounds
set location = st_setsrid(st_point(-122.7596487, 48.2169165), 4326)::geography
where id = '2E0F6571-F19E-4AE9-98AC-6AC486B48B7C' and st_x(location::geometry) > -110;
