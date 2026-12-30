-- Campsites records who uses it, in the record the apps on this project share
-- (GearForge docs/superpowers/specs, 2026-12-28; the table is ForgeDB v0.3.0's).
-- Campsites' own local stack has no ForgeDB, so there both parts do nothing.
-- Tested by supabase/tests/record_campsites_use_test.sql.

-- 1. The app calls this once a signed-in person's profile has loaded. It takes no
-- arguments: a caller can record only themselves, and only this app. The writer is
-- called with dynamic SQL, because it doesn't exist on a stack without ForgeDB.
create function public.record_campsites_use()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'You need to be signed in.' using errcode = '42501';
  end if;
  if to_regclass('public.profile_app') is null then
    return;
  end if;
  execute 'select forge_private.record_app_use($1, $2)' using auth.uid(), 'campsites';
end;
$$;
revoke execute on function public.record_campsites_use() from public, anon;
grant execute on function public.record_campsites_use() to authenticated;

-- 2. Everyone who used Campsites before today. Every sign-up on the project makes a
-- public.users row, so that row proves nothing. Someone counts if they have signed in
-- and one of these is true: Campsites' own form made the account (it always sends
-- display_name; Gear's never does), Campsites invited them (only its admin page sends the
-- login's own invites; Gear's are its own list of emails), or they own something here.
-- The date is when the account was made: a close estimate, the best there is.
-- Safe to run again.
-- begin backfill
do $$
begin
  if to_regclass('public.profile_app') is null then
    return;
  end if;
  insert into public.profile_app (profile_id, app, first_used_at)
  select p.id, 'campsites', u.created_at
  from auth.users u
  join public.profile p on p.id = u.id
  where u.last_sign_in_at is not null
    and (u.raw_user_meta_data ? 'display_name'
      or u.invited_at is not null
      or exists (select 1 from public.favorites x where x.user_id = u.id)
      or exists (select 1 from public.trips x where x.user_id = u.id)
      or exists (select 1 from public.saved_filters x where x.user_id = u.id)
      or exists (select 1 from public.campground_suggestions x where x.user_id = u.id))
  on conflict (profile_id, app) do nothing;
end;
$$;
-- end backfill
