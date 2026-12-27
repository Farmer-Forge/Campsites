-- ==============================================================================
-- SUGGESTIONS SEED: a dev moderator and two sample Suggestions. Safe to run any time.
-- ==============================================================================
-- For the Suggestions pages (MDC design, Part C; needs 20261226231100). Runs after
-- seed-sample.sql (Pat) and seed-mdc.sql (Amidon). Dev-only and fake:
--   moderator@campsites.test / campsites-moderator   a moderator who isn't an admin
--   from Pat, pending:   "Amidon Conservation Area", 1 km from the real one, so it has a duplicate hint
--   from Pat, not added: "Elm Street City Park", with the moderator's note
-- An account or a Suggestion that already exists is left as it is, except that the
-- moderator is always a moderator and never suspended.
-- ==============================================================================
do $$
declare
  v_email constant text := 'moderator@campsites.test';
  v_id uuid;
  v_pat uuid;
begin
  if to_regclass('public.campground_suggestions') is null then
    raise notice 'seed-suggestions: 20261226231100 not applied, skipped';
    return;
  end if;

  select id into v_id from auth.users where email = v_email;
  if v_id is null then
    v_id := gen_random_uuid();
    -- Same shape as seed-dev.sql: GoTrue reads these token columns as strings.
    insert into auth.users (
      instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
      confirmation_token, recovery_token, email_change_token_new, email_change,
      raw_app_meta_data, raw_user_meta_data, created_at, updated_at
    ) values (
      '00000000-0000-0000-0000-000000000000', v_id, 'authenticated', 'authenticated', v_email,
      extensions.crypt('campsites-moderator', extensions.gen_salt('bf')), now(),
      '', '', '', '',
      '{"provider":"email","providers":["email"]}',
      '{"display_name":"Morgan Moderator"}',
      now(), now()
    );
    insert into auth.identities (provider_id, user_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
    values (
      v_id::text, v_id,
      jsonb_build_object('sub', v_id::text, 'email', v_email, 'email_verified', true),
      'email', now(), now(), now()
    );
  end if;
  insert into public.users (id, display_name, role, suspended)
  values (v_id, 'Morgan Moderator', 'moderator', false)
  on conflict (id) do update set role = 'moderator', suspended = false;

  select id into v_pat from auth.users where email = 'pat@campsites.test';
  insert into public.campground_suggestions
    (id, user_id, name, location, website, notes, status, review_note, reviewed_by, reviewed_at, created_at)
  values
    ('5a3b1e00-0000-4000-8000-000000000001', v_pat, 'Amidon Conservation Area',
     st_setsrid(st_point(-90.1516, 37.5538), 4326)::geography,
     null, 'Primitive camping by the shut-ins. No fee.', 'pending', null, null, null, now() - interval '2 days'),
    ('5a3b1e00-0000-4000-8000-000000000002', v_pat, 'Elm Street City Park',
     st_setsrid(st_point(-92.3341, 38.9517), 4326)::geography,
     null, null, 'rejected', 'City parks aren''t on Campsites yet, only federal and state campgrounds.',
     v_id, now() - interval '4 days', now() - interval '5 days')
  on conflict (id) do nothing;
end;
$$;
