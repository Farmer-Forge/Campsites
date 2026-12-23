-- Search by name (MDC design Part B, ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md
-- on Lisa; Shawn, 2026-12-13). Hand-written and applied by hand (CLAUDE.md hard rule 3), additive only.
--
-- 1. A trigram index on the normalized name, so a name search doesn't scan every row.
-- 2. normalize_campground_name becomes callable by the app (it was service_role only). It is a
--    pure function of its argument: no table access, no side effects.
-- 3. search_campgrounds_by_name(q, max_results): the Finder's "Find a campground by name".
--
-- Tested by supabase/tests/campground_name_search_test.sql.

create index campgrounds_name_trgm_idx
  on public.campgrounds
  using gin (public.normalize_campground_name(name) extensions.gin_trgm_ops);

grant execute on function public.normalize_campground_name(text) to anon, authenticated;

-- A row matches when its normalized name contains the normalized query, or the two are more than
-- 0.3 alike (trigram similarity), so a typo ("amidon memorail") still finds it. Only Searchable,
-- non-retired campgrounds (the same two conditions as nearest_campgrounds, 0025).
-- Order: names that start with the query first, then the closest, then the name.
-- Returns nothing for a query under 3 characters after trimming, and for one that is nothing but
-- generic words ("campground", "state park"), which normalize to an empty string and would
-- otherwise match every row. max_results is capped at 25 (and floored at 1; null means 10).
create function public.search_campgrounds_by_name(q text, max_results int default 10)
returns table (
  id text,
  name text,
  agency text,
  state text,
  lat double precision,
  lng double precision
)
language sql
stable
security invoker
set search_path = public, extensions, pg_temp
as $$
  with query as (
    select public.normalize_campground_name(q) as n
     where length(btrim(coalesce(q, ''))) >= 3
  ),
  hits as (
    select c.id, c.name, c.agency, c.state,
           st_y(c.location::geometry) as lat,
           st_x(c.location::geometry) as lng,
           public.normalize_campground_name(c.name) as nn,
           query.n
      from public.campgrounds c, query
     where query.n <> ''
       and not (st_x(c.location::geometry) = 0 and st_y(c.location::geometry) = 0)
       and c.retired_at is null
       and (
         public.normalize_campground_name(c.name) like '%' || query.n || '%'
         or similarity(public.normalize_campground_name(c.name), query.n) > 0.3
       )
  )
  select h.id, h.name, h.agency, h.state, h.lat, h.lng
    from hits h
   order by (h.nn like h.n || '%') desc,
            similarity(h.nn, h.n) desc,
            h.name collate "C",
            h.id collate "C"
   limit least(greatest(coalesce(max_results, 10), 1), 25);
$$;

revoke all on function public.search_campgrounds_by_name(text, int) from public, anon, authenticated;
grant execute on function public.search_campgrounds_by_name(text, int) to anon, authenticated;
