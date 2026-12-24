-- Tests for 20261223031558_campground_name_search.sql (MDC design Part B).
-- Test campgrounds sit in the open Pacific and carry a made-up word ("zq") so no dev-seed row
-- matches. Run on ralph from the repo root: supabase test db. Rolled back at the end.
begin;
select plan(22);

insert into public.campgrounds (id, name, location, agency, source, state, retired_at, retired_reason) values
  ('ns:amidon',  'Zqamidon Memorial', 'SRID=4326;POINT(-150 10)', 'STATE', 'mdc', 'MO', null, null),
  ('ns:prefix',  'Zqamidon Lake Campground',            'SRID=4326;POINT(-150 11)', 'USFS',  'ridb', 'MO', null, null),
  ('ns:inside',  'Big Zqamidon Flats',                  'SRID=4326;POINT(-150 12)', 'NPS',   'nps',  'CA', null, null),
  ('ns:retired', 'Zqamidon Retired Campground',         'SRID=4326;POINT(-150 13)', 'STATE', 'osm',  'MO', now(), 'duplicate'),
  ('ns:zero',    'Zqamidon Nowhere',                    'SRID=4326;POINT(0 0)',     'USFS',  'ridb', null, null, null),
  ('ns:suffix',  'Zqrobbers Cave - Zqrobbers State Park','SRID=4326;POINT(-150 14)','STATE', 'osm',  'TX', null, null);

create function pg_temp.names(p_q text, p_max int default 10) returns text language sql as $$
  select coalesce(string_agg(id, ',' order by ord), '-')
  from (select id, row_number() over () as ord
          from public.search_campgrounds_by_name(p_q, p_max)) s
  where id like 'ns:%';
$$;

-- Matching --------------------------------------------------------------------------------
select is(pg_temp.names('zqamidon'), 'ns:prefix,ns:amidon,ns:inside',
  'N1: names starting with the query come first (closest first), then names containing it; retired and 0,0 rows are left out');
select is(pg_temp.names('ZQAMIDON'), 'ns:prefix,ns:amidon,ns:inside', 'N2: case is ignored');
select is(pg_temp.names('  zqamidon  '), 'ns:prefix,ns:amidon,ns:inside', 'N3: surrounding spaces are ignored');
select ok(pg_temp.names('zqamidon memorail') like 'ns:amidon,%', 'N4: a typo still finds the right place first (similarity)');
select ok(pg_temp.names('zqamidon lake') like 'ns:prefix%', 'N5: a longer query ranks the closer name first');
select is(pg_temp.names('zqrobbers cave'), 'ns:suffix', 'N6: the " - park" suffix is ignored, as in the duplicate check');
select is(pg_temp.names('zzzzqqqq nothing like it'), '-', 'N7: no match returns no rows');

-- Limits ----------------------------------------------------------------------------------
select is(pg_temp.names('zq'), '-', 'N8: under 3 characters returns nothing');
select is(pg_temp.names('  zq  '), '-', 'N9: under 3 characters after trimming returns nothing');
select is(pg_temp.names(null), '-', 'N10: a null query returns nothing');
select is((select count(*)::int from public.search_campgrounds_by_name('campground')), 0,
  'N11: a query of only generic words normalizes to nothing and returns nothing (not every row)');
select is((select count(*)::int from public.search_campgrounds_by_name('state park')), 0, 'N12: the same for "state park"');
select is((select count(*)::int from public.search_campgrounds_by_name('zqamidon', 1)), 1, 'N13: max_results limits the rows');
select is((select count(*)::int from public.search_campgrounds_by_name('zqamidon', 0)), 1, 'N14: max_results below 1 still returns one');
select cmp_ok((select count(*)::int from public.search_campgrounds_by_name('a camp', 1000)), '<=', 25, 'N15: max_results is capped at 25');

-- Result shape ----------------------------------------------------------------------------
select is((select row(name, agency, state, round(lat::numeric, 1), round(lng::numeric, 1))::text
             from public.search_campgrounds_by_name('zqamidon memorial') where id = 'ns:amidon'),
  '("Zqamidon Memorial",STATE,MO,10.0,-150.0)', 'N16: returns name, agency, state, lat and lng');

-- Who may call it, and how --------------------------------------------------------------------
create function pg_temp.as_role(r text) returns void language sql as $$
  select set_config('request.jwt.claims', '', true);
  select set_config('role', r, true);
$$;
select pg_temp.as_role('anon');
select is((select count(*)::int from public.search_campgrounds_by_name('zqamidon memorial') where id = 'ns:amidon'), 1, 'N17: anon can search');
select is(public.normalize_campground_name('Zqamidon State Park'), 'zqamidon', 'N18: anon can call normalize_campground_name');
select pg_temp.as_role('authenticated');
select is((select count(*)::int from public.search_campgrounds_by_name('zqamidon memorial') where id = 'ns:amidon'), 1, 'N19: a signed-in user can search');
select pg_temp.as_role('postgres');

select is((select prosecdef from pg_proc where oid = 'public.search_campgrounds_by_name(text,int)'::regprocedure), false,
  'N20: the function is security invoker');
select is((select provolatile::text from pg_proc where oid = 'public.search_campgrounds_by_name(text,int)'::regprocedure), 's',
  'N21: the function is stable');
select ok(exists (select 1 from pg_indexes where schemaname = 'public' and tablename = 'campgrounds' and indexname = 'campgrounds_name_trgm_idx'),
  'N22: the trigram index exists');

select * from finish();
rollback;
