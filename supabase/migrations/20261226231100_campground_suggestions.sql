-- Suggest a missing campground (MDC design Part C, ~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md
-- on Lisa; Shawn, 2026-12-13; spec 1, Fixes #16). Hand-written and applied by hand (CLAUDE.md hard rule 3), additive only.
--
-- 1. campground_suggestions: a signed-in user's request to add a Campground. Users read their own rows,
--    Moderators read all; nobody writes directly. Every write goes through the functions below.
-- 2. is_moderator(): is the caller a moderator or admin who isn't suspended? No argument, so nobody can
--    ask about someone else.
-- 3. suggest_campground / my_campground_suggestions: for signed-in, active users.
-- 4. moderation_queue / approve_campground_suggestion / reject_campground_suggestion: Moderators only.
--    Approving adds a Campground with Source 'user'; 0024's triggers set its State. The syncs already
--    treat a live 'user' row as the one to keep (0025, 0029), and it can't be retired (0029's check).
--
-- Errors are plain language, because the app shows them as they are.
-- Tested by supabase/tests/campground_suggestions_test.sql.

-- 1. The table ----------------------------------------------------------------------

create table public.campground_suggestions (
  id uuid primary key default gen_random_uuid(),
  -- set null: the request (and the campground it became) outlives the account that sent it.
  user_id uuid references public.users (id) on delete set null,
  name text not null check (name = btrim(name) and char_length(name) between 3 and 120),
  location geography(Point, 4326) not null,
  website text check (website ~* '^https?://\S+$' and char_length(website) <= 500),
  notes text check (char_length(notes) between 1 and 1000),
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  review_note text,
  reviewed_by uuid references public.users (id) on delete set null,
  reviewed_at timestamptz,
  -- set null: a wrong 'user' campground is removed by hand for now, and that mustn't be blocked here.
  campground_id text references public.campgrounds (id) on delete set null,
  created_at timestamptz not null default now(),
  check ((status = 'pending') = (reviewed_at is null)),
  check (status <> 'rejected' or coalesce(btrim(review_note), '') <> '')
);
create index campground_suggestions_user_id_created_at_idx on public.campground_suggestions (user_id, created_at desc);
create index campground_suggestions_status_created_at_idx on public.campground_suggestions (status, created_at);

alter table public.campground_suggestions enable row level security;
revoke all on public.campground_suggestions from anon, authenticated;
grant select on public.campground_suggestions to authenticated;

-- 2. Who is a Moderator --------------------------------------------------------------

create function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1 from public.users
    where id = auth.uid() and role in ('moderator', 'admin') and not suspended
  );
$$;
revoke all on function public.is_moderator() from public, anon, authenticated;
grant execute on function public.is_moderator() to authenticated;

create policy "users read own campground_suggestions" on public.campground_suggestions
  for select to authenticated
  using (auth.uid() = user_id and public.is_active_user(auth.uid()));
create policy "moderators read campground_suggestions" on public.campground_suggestions
  for select to authenticated
  using (public.is_moderator());

-- 3. Suggesting ----------------------------------------------------------------------

-- The checks a Suggestion and its approval share. Returns the tidied values or raises. Not callable
-- by the app: only the security definer functions below use it.
create function public.clean_campground_suggestion(p_name text, p_lat double precision, p_lng double precision, p_website text)
returns table (name text, location geography, website text)
language plpgsql
stable
set search_path = public, extensions, pg_temp
as $$
declare
  v_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  v_website text := nullif(regexp_replace(coalesce(p_website, ''), '^\s+|\s+$', '', 'g'), '');
  v_location geography;
begin
  if char_length(v_name) not between 3 and 120 then
    raise exception 'The name must be 3 to 120 characters.' using errcode = '22023';
  end if;
  -- Also refuses NaN and infinity: neither is between two numbers.
  if p_lat is null or p_lng is null or not (p_lat between -90 and 90) or not (p_lng between -180 and 180) then
    raise exception 'Set the location: a latitude from -90 to 90 and a longitude from -180 to 180.' using errcode = '22023';
  end if;
  v_location := st_setsrid(st_point(p_lng, p_lat), 4326)::geography;
  if geo.state_at(v_location) is null then
    raise exception 'That location isn''t in a US state or territory. Check the pin.' using errcode = '22023';
  end if;
  if v_website is not null and (v_website !~* '^https?://\S+$' or char_length(v_website) > 500) then
    raise exception 'The website must start with http:// or https://, have no spaces, and be 500 characters or less.' using errcode = '22023';
  end if;
  return query select v_name, v_location, v_website;
end;
$$;
revoke all on function public.clean_campground_suggestion(text, double precision, double precision, text) from public, anon, authenticated;

-- Send a Suggestion. At most 5 pending and 20 in any 24 hours per user; the advisory lock makes two
-- sends at once count each other (as saved_filters_enforce_limit, 0028).
create function public.suggest_campground(
  name text,
  lat double precision,
  lng double precision,
  website text default null,
  notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_user uuid := auth.uid();
  v_notes text := nullif(regexp_replace(coalesce(suggest_campground.notes, ''), '^\s+|\s+$', '', 'g'), '');
  v_clean record;
  v_id uuid;
begin
  if v_user is null or not public.is_active_user(v_user) then
    raise exception 'Your account can''t send suggestions.' using errcode = '42501';
  end if;
  select * into v_clean from public.clean_campground_suggestion(
    suggest_campground.name, suggest_campground.lat, suggest_campground.lng, suggest_campground.website);
  if char_length(v_notes) > 1000 then
    raise exception 'The notes must be 1,000 characters or less.' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('campground_suggestions:' || v_user::text));
  if (select count(*) from public.campground_suggestions s where s.user_id = v_user and s.status = 'pending') >= 5 then
    raise exception 'You have 5 suggestions waiting for review. You can send another once one is reviewed.' using errcode = 'P0001';
  end if;
  if (select count(*) from public.campground_suggestions s
       where s.user_id = v_user and s.created_at > now() - interval '24 hours') >= 20 then
    raise exception 'You''ve sent 20 suggestions in the last 24 hours. Try again tomorrow.' using errcode = 'P0001';
  end if;

  insert into public.campground_suggestions as s (user_id, name, location, website, notes)
  values (v_user, v_clean.name, v_clean.location, v_clean.website, v_notes)
  returning s.id into v_id;
  return v_id;
end;
$$;

-- The caller's own Suggestions, newest first. It leaves out who reviewed them.
create function public.my_campground_suggestions()
returns table (
  id uuid, name text, lat double precision, lng double precision, website text, notes text,
  status text, review_note text, reviewed_at timestamptz, campground_id text, created_at timestamptz
)
language sql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
  select s.id, s.name, st_y(s.location::geometry), st_x(s.location::geometry), s.website, s.notes,
         s.status, s.review_note, s.reviewed_at, s.campground_id, s.created_at
    from public.campground_suggestions s
   where s.user_id = auth.uid() and public.is_active_user(auth.uid())
   order by s.created_at desc, s.id;
$$;

-- 4. Moderating ----------------------------------------------------------------------

-- Up to 100 Suggestions with one status (null means every status): pending ones first, oldest first,
-- then reviewed ones, latest first. sender_name is null when the account is gone; the email is never
-- returned.
-- duplicate_hints is a JSON array of up to 5 Searchable, non-retired campgrounds that are within 2 km
-- (nearest first) or, anywhere, more than 0.5 alike by name (most alike first). An approved
-- Suggestion's own campground isn't its duplicate. The two halves are separate so that each uses its
-- index: campgrounds_location_idx, and campgrounds_name_trgm_idx through % (threshold 0.3).
create function public.moderation_queue(status_filter text default 'pending')
returns table (
  id uuid, status text, name text, lat double precision, lng double precision, website text, notes text,
  created_at timestamptz, sender_name text, review_note text, reviewed_at timestamptz, campground_id text,
  duplicate_hints jsonb
)
language plpgsql
stable
security definer
set search_path = public, extensions, pg_temp
as $$
#variable_conflict use_column
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do that.' using errcode = '42501';
  end if;
  if status_filter not in ('pending', 'approved', 'rejected') then
    raise exception 'Unknown status: %', status_filter using errcode = '22023';
  end if;

  return query
  with q as materialized (
    select s.*, u.display_name, public.normalize_campground_name(s.name) as nn
      from public.campground_suggestions s
      left join public.users u on u.id = s.user_id
     where status_filter is null or s.status = status_filter
     order by s.reviewed_at desc nulls first, s.created_at, s.id
     limit 100
  )
  select q.id, q.status, q.name, st_y(q.location::geometry), st_x(q.location::geometry), q.website, q.notes,
         q.created_at, q.display_name, q.review_note, q.reviewed_at, q.campground_id,
         coalesce(h.hints, '[]'::jsonb)
    from q
    left join lateral (
      select jsonb_agg(jsonb_build_object(
               'id', t.id, 'name', t.name, 'agency', t.agency, 'state', t.state, 'lat', t.lat, 'lng', t.lng,
               'distance_m', round(t.distance_m::numeric), 'similarity', round(t.sim::numeric, 2)) order by t.n) as hints
        from (
          select c.id, c.name, c.agency, c.state,
                 st_y(c.location::geometry) as lat, st_x(c.location::geometry) as lng, d.distance_m, d.sim,
                 row_number() over (order by d.distance_m <= 2000 desc,
                   case when d.distance_m <= 2000 then d.distance_m end, d.sim desc, d.distance_m, c.id) as n
            from (
              select c1.id from public.campgrounds c1 where st_dwithin(c1.location, q.location, 2000)
              union
              select c2.id from public.campgrounds c2
               where public.normalize_campground_name(c2.name) % q.nn
                 and similarity(public.normalize_campground_name(c2.name), q.nn) > 0.5
            ) hit
            join public.campgrounds c on c.id = hit.id
            cross join lateral (
              select st_distance(c.location, q.location) as distance_m,
                     similarity(public.normalize_campground_name(c.name), q.nn) as sim
            ) d
           where c.retired_at is null
             and not (st_x(c.location::geometry) = 0 and st_y(c.location::geometry) = 0)
             and c.id is distinct from q.campground_id
           order by n
           limit 5
        ) t
    ) h on true
   order by q.reviewed_at desc nulls first, q.created_at, q.id;
end;
$$;

-- Approve: add the Campground (Source 'user') and return its id. The Moderator's values are used, not
-- the sender's; the Suggestion keeps what was sent. A null description means "use the sender's notes";
-- an empty one means none. The row lock makes a second Moderator's decision wait and then be refused.
create function public.approve_campground_suggestion(
  suggestion_id uuid,
  name text,
  lat double precision,
  lng double precision,
  agency text,
  website text default null,
  description text default null
)
returns text
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_suggestion public.campground_suggestions;
  v_clean record;
  v_id text := 'user:' || suggestion_id;
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do that.' using errcode = '42501';
  end if;
  select * into v_suggestion from public.campground_suggestions s where s.id = suggestion_id for update;
  if not found then
    raise exception 'That suggestion doesn''t exist.' using errcode = 'P0002';
  end if;
  if v_suggestion.status <> 'pending' then
    raise exception 'That suggestion was already reviewed.' using errcode = 'P0001';
  end if;
  -- campgrounds.agency has no check of its own (0009), so the list is here.
  if approve_campground_suggestion.agency is null
     or approve_campground_suggestion.agency not in ('NPS', 'USFS', 'USACE', 'BLM', 'FWS', 'STATE') then
    raise exception 'Pick the agency: NPS, USFS, USACE, BLM, FWS or STATE.' using errcode = '22023';
  end if;
  select * into v_clean from public.clean_campground_suggestion(
    approve_campground_suggestion.name, approve_campground_suggestion.lat,
    approve_campground_suggestion.lng, approve_campground_suggestion.website);

  insert into public.campgrounds
    (id, park_code, name, description, location, amenities, fees, reservation_url, images, contact, agency, source)
  values
    (v_id, null, v_clean.name,
     nullif(btrim(coalesce(approve_campground_suggestion.description, v_suggestion.notes)), ''),
     v_clean.location, '{}'::jsonb, '[]'::jsonb, v_clean.website, '[]'::jsonb,
     jsonb_build_object('phone', '', 'email', ''), approve_campground_suggestion.agency, 'user');

  update public.campground_suggestions s
     set status = 'approved', reviewed_by = auth.uid(), reviewed_at = now(), campground_id = v_id
   where s.id = suggestion_id;
  return v_id;
end;
$$;

-- Reject, with a note the sender sees.
create function public.reject_campground_suggestion(suggestion_id uuid, review_note text)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_note text := nullif(regexp_replace(coalesce(reject_campground_suggestion.review_note, ''), '^\s+|\s+$', '', 'g'), '');
  v_status text;
begin
  if not public.is_moderator() then
    raise exception 'Only moderators can do that.' using errcode = '42501';
  end if;
  if v_note is null then
    raise exception 'Write a note saying why. The person who sent it will see it.' using errcode = '22023';
  end if;
  select s.status into v_status from public.campground_suggestions s where s.id = suggestion_id for update;
  if not found then
    raise exception 'That suggestion doesn''t exist.' using errcode = 'P0002';
  end if;
  if v_status <> 'pending' then
    raise exception 'That suggestion was already reviewed.' using errcode = 'P0001';
  end if;
  update public.campground_suggestions s
     set status = 'rejected', review_note = v_note, reviewed_by = auth.uid(), reviewed_at = now()
   where s.id = suggestion_id;
end;
$$;

revoke all on function public.suggest_campground(text, double precision, double precision, text, text) from public, anon, authenticated;
revoke all on function public.my_campground_suggestions() from public, anon, authenticated;
revoke all on function public.moderation_queue(text) from public, anon, authenticated;
revoke all on function public.approve_campground_suggestion(uuid, text, double precision, double precision, text, text, text) from public, anon, authenticated;
revoke all on function public.reject_campground_suggestion(uuid, text) from public, anon, authenticated;
grant execute on function public.suggest_campground(text, double precision, double precision, text, text) to authenticated;
grant execute on function public.my_campground_suggestions() to authenticated;
grant execute on function public.moderation_queue(text) to authenticated;
grant execute on function public.approve_campground_suggestion(uuid, text, double precision, double precision, text, text, text) to authenticated;
grant execute on function public.reject_campground_suggestion(uuid, text) to authenticated;
