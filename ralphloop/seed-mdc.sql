-- MDC SAMPLE SEED: one real Missouri Department of Conservation area as mdc-sync would
-- write it (design ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md on
-- Lisa, Part A; needs 0029). Taken from supabase/functions/mdc-sync/fixtures (MDC's public
-- data, 2026-12-13), so name search and the Finder have a real conservation area to show
-- without the loop ever calling MDC. Safe to run any time; skipped on a stack without 0029.
--   mdc:8426  Amidon Memorial Conservation Area  1 primitive spot
-- Only one, and inside the Ozarks: saved-check.mjs's "NSR + MO state parks" filter shows every
-- Missouri State campground outside a national park and expects the map to stay over the Ozarks.
do $$
begin
  if to_regclass('public.mdc_campgrounds') is null then
    raise notice 'seed-mdc: 0029 not applied, skipped';
    return;
  end if;

  insert into public.campgrounds (id, park_code, name, description, location, amenities, fees,
    reservation_url, directions_url, images, contact, updated_at, agency, source, state)
  values
    ('mdc:8426', null, 'Amidon Memorial Conservation Area',
     'Primitive camping at 1 marked spot on this Missouri Department of Conservation area, with no hookups and few amenities. Check the area&#39;s regulations before you go.',
     st_setsrid(st_point(-90.15162795170464, 37.544850323068644), 4326)::geography, '{}', '[]',
     'https://mdc.mo.gov/conservation-area/a8426', 'https://mdc.mo.gov/media/area/map/8426', '[]',
     '{"phone":"","email":""}', now(), 'STATE', 'mdc', 'MO')
  on conflict (id) do update set
    name = excluded.name, description = excluded.description, location = excluded.location,
    reservation_url = excluded.reservation_url, directions_url = excluded.directions_url,
    retired_at = null, retired_reason = null;

  insert into public.mdc_campgrounds (campground_id, area_id, camping_points, designated_points, county, map_link, reg_link)
  values
    ('mdc:8426', 8426, 1, 0, 'Bollinger, Madison', 'https://mdc.mo.gov/media/area/map/8426', 'https://mdc.mo.gov/discover-nature/places/area-regs/8426')
  on conflict (campground_id) do nothing;
end
$$;
