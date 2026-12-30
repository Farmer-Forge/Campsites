-- Tests for 20261230000300_record_campsites_use.sql. Run on ralph from the repo root: supabase test db.
-- Everything happens in one transaction that is rolled back.
-- The same file runs in two places. On Campsites' own stack there is no public.profile_app, and the
-- function must do nothing; with both apps' migrations (the outdoor-db repo) it must write one row.
begin;
select plan(11);

insert into auth.users (instance_id, id, aud, role, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-000000000000', '11111111-1111-1111-1111-111111111111', 'authenticated', 'authenticated', 'owner@test.local', '{"display_name":"Owner"}'),
  ('00000000-0000-0000-0000-000000000000', '22222222-2222-2222-2222-222222222222', 'authenticated', 'authenticated', 'other@test.local', '{"display_name":"Other"}');

create function pg_temp.act_as(uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', uid, 'role', 'authenticated')::text, true);
  select set_config('role', 'authenticated', true);
$$;
-- What is recorded for the two people here, or 'no table' on Campsites' own stack.
create function pg_temp.recorded() returns text language plpgsql as $$
declare r text;
begin
  if to_regclass('public.profile_app') is null then return 'no table'; end if;
  execute $q$ select coalesce(string_agg(u.email || ' ' || a.app || ' ' || (a.first_used_at = now()), ', ' order by u.email, a.app), 'nothing')
              from public.profile_app a join auth.users u on u.id = a.profile_id where u.email like '%@test.local' $q$ into r;
  return r;
end;
$$;
create function pg_temp.expected(shared text) returns text language sql as $$
  select case when to_regclass('public.profile_app') is null then 'no table' else shared end;
$$;

select ok((select p.prosecdef and p.proconfig = array['search_path=""'] from pg_proc p where p.oid = 'public.record_campsites_use()'::regprocedure), 'it runs as its owner, with an empty search path');
select ok(has_function_privilege('authenticated', 'public.record_campsites_use()', 'execute'), 'a signed-in person may call it');
select ok(not has_function_privilege('anon', 'public.record_campsites_use()', 'execute'), 'a visitor may not');
select is((select count(*)::int from pg_proc p, aclexplode(p.proacl) a where p.oid = 'public.record_campsites_use()'::regprocedure and a.grantee = 0), 0, 'nor may PUBLIC');

set local role anon;
select throws_ok($$ select public.record_campsites_use() $$, '42501', null, 'a visitor is refused');
reset role;
select set_config('request.jwt.claims', '{"role":"authenticated"}', true);
set local role authenticated;
select throws_ok($$ select public.record_campsites_use() $$, '42501', 'You need to be signed in.', 'so is a caller with no user id');
reset role;
select is(pg_temp.recorded(), pg_temp.expected('nothing'), 'signing up and being refused record nothing');

select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.record_campsites_use() $$, 'someone signed in calls it');
reset role;
select is(pg_temp.recorded(), pg_temp.expected('owner@test.local campsites true'), 'it records them, in Campsites, now, and nobody else');
select pg_temp.act_as('11111111-1111-1111-1111-111111111111');
select lives_ok($$ select public.record_campsites_use() $$, 'a second call is fine');
reset role;
select is(pg_temp.recorded(), pg_temp.expected('owner@test.local campsites true'), 'and adds nothing');

select * from finish();
rollback;
