-- MDC SAMPLE SEED: three real Missouri Department of Conservation areas as mdc-sync would
-- write them (design ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md on
-- Lisa, Part A; needs 0029). Taken from supabase/functions/mdc-sync/fixtures (MDC's public
-- data, 2026-12-13), so name search and the Finder have real conservation areas to show
-- without the loop ever calling MDC. Safe to run any time; skipped on a stack without 0029.
--   mdc:8426  Amidon Memorial Conservation Area  1 primitive spot
--   mdc:7307  Sugar Creek Conservation Area      16 primitive spots
--   mdc:9134  Nodaway Valley Conservation Area   4 primitive spots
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
     '{"phone":"","email":""}', now(), 'STATE', 'mdc', 'MO'),
    ('mdc:7307', null, 'Sugar Creek Conservation Area',
     'Primitive camping at 16 marked spots across this Missouri Department of Conservation area, with no hookups and few amenities. Check the area&#39;s regulations before you go.',
     st_setsrid(st_point(-92.63620376561047, 40.11109788071317), 4326)::geography, '{}', '[]',
     'https://mdc.mo.gov/conservation-area/a7307', 'https://mdc.mo.gov/media/area/map/7307', '[]',
     '{"phone":"","email":""}', now(), 'STATE', 'mdc', 'MO'),
    ('mdc:9134', null, 'Nodaway Valley Conservation Area',
     'Primitive camping at 4 marked spots across this Missouri Department of Conservation area, with no hookups and few amenities. Check the area&#39;s regulations before you go.',
     st_setsrid(st_point(-95.02352469470867, 40.10065970810838), 4326)::geography, '{}', '[]',
     'https://mdc.mo.gov/conservation-area/a9134', 'https://mdc.mo.gov/media/area/map/9134', '[]',
     '{"phone":"","email":""}', now(), 'STATE', 'mdc', 'MO')
  on conflict (id) do update set
    name = excluded.name, description = excluded.description, location = excluded.location,
    reservation_url = excluded.reservation_url, directions_url = excluded.directions_url,
    retired_at = null, retired_reason = null;

  insert into public.mdc_campgrounds (campground_id, area_id, camping_points, designated_points, county, map_link, reg_link)
  values
    ('mdc:8426', 8426, 1, 0, 'Bollinger, Madison', 'https://mdc.mo.gov/media/area/map/8426', 'https://mdc.mo.gov/discover-nature/places/area-regs/8426'),
    ('mdc:7307', 7307, 16, 0, 'Adair', 'https://mdc.mo.gov/media/area/map/7307', 'https://mdc.mo.gov/discover-nature/places/area-regs/7307'),
    ('mdc:9134', 9134, 4, 0, 'Andrew, Holt', 'https://mdc.mo.gov/media/area/map/9134', 'https://mdc.mo.gov/discover-nature/places/area-regs/9134')
  on conflict (campground_id) do nothing;
end
$$;
