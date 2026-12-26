# Campsites: MDC conservation areas, search by name, and suggest a missing campground

> A copy of `~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md` on Lisa (approved by the Codex gate, round 2, 2026-12-14). The copy on Lisa is the one that changes; this one is refreshed with each part's PR.

**Date:** 2026-12-13 · **Repo:** `Farmer-Forge/Campsites` (`~/projects/Campsites`) · **Owner of the work:** Campsite loop · **Status:** approved by the Codex gate, round 2 (2026-12-14); round 2's one Low (RLS on `mdc_campgrounds`) fixed after it. **Amended 2026-12-20** (migration names and the 250-mile Finder, below; Codex gate on the amendment)

## Why

Shawn went looking for **Amidon Memorial Conservation Area** (Missouri Department of Conservation, MDC) and it isn't in Campsites. It isn't a one-off. Of 9,528 campgrounds, only 3 are Missouri conservation areas, and all 3 came from OpenStreetMap because someone happened to map them. None of our Sources covers state conservation areas.

Three things are missing, and this spec covers all three in one loop build (Shawn, 2026-12-13: "the bulk import from MDC ASAP… in this loop build"):

- **A. MDC's camping areas.** MDC publishes every camping area on its land as open GIS data: 619 camping points on **234 conservation areas**, Amidon included. We should carry all of them.
- **B. Nobody can look a campground up by name.** The Finder searches only by location. The one name search is on `/admin`, for admins only.
- **C. When a place is still missing, there's nothing to do about it.** Signed-in users should be able to send a request that a moderator approves or rejects.

**Success:**
- About 234 Missouri conservation areas appear in the Finder, under the STATE agency chip and on the Missouri state page.
- A visitor types "amidon" and finds it.
- For a place that's still missing, a signed-in visitor suggests it in under a minute. A moderator approves it from a queue, and it appears like any other campground.

**Build order:** A, then B, then C. Each part has its own migration and task, so A can go to production as soon as it's merged, without waiting for B and C.

## Goals

- **G1. MDC conservation areas** come in as one Campground per area, from a new `mdc-sync` that runs monthly and retires areas that close.
- **G2. Name search in the Finder,** for everyone, signed in or not. It tolerates typos and returns Searchable campgrounds that aren't retired.
- **G3. Suggest a campground,** for signed-in, not-suspended users, from the name search's "no match" state and from the map's right-click menu.
- **G4. A moderation queue** where Moderators approve (optionally editing it first) or reject each Suggestion, with duplicate hints.
- **G5. Users see their own Suggestions** and what happened to each one.

## Non-goals (this spec)

- **Other states' agency lists.** MDC only. Other states are a later spec each, once we see how MDC goes.
- **One Campground per camping point.** Shawn chose one per conservation area (2026-12-13).
- **Editing or reporting an existing campground** ("closed", "wrong pin"). Only additions are covered.
- **Email or push notifications** about a Suggestion's outcome.
- **New agencies.** MDC areas and User-added campgrounds use the existing values (`NPS`, `USFS`, `USACE`, `BLM`, `FWS`, `STATE`). County, city and private campgrounds are rejected for now, with a note saying so.
- **Photos, amenities or fees** on a Suggestion or an MDC row.
- **Anonymous Suggestions.** Sign-in required (Shawn, 2026-12-13).
- **Contributing upstream to OpenStreetMap.**

## Anti-goals (would make it a failure even if it works)

- **Junk on the public map.** Nothing a user types reaches `campgrounds` until a Moderator approves it.
- **Duplicates on the map.** An MDC area mustn't show up twice because OSM also has it. A User-added campground mustn't be duplicated by a later sync.
- **A sync wiping out data it doesn't own.** `mdc-sync` touches only `mdc` rows, apart from the OSM-duplicate rule below. No sync touches `user` rows.
- **One bad fetch emptying Missouri.** An empty or partial MDC response must retire nothing.
- **A user seeing someone else's Suggestion,** or a sender's email being shown to anyone.
- **Changing existing behavior:** the Finder's location search, filters, saved filters, state pages, `nps-sync`, `ridb-sync`, and `osm-sync` (except for the one MDC duplicate rule below) behave exactly as today.

## Approaches considered

**Part A, MDC data:**

| | Approach | Trade-off |
|---|---|---|
| **A1 (picked)** | **`mdc-sync` edge function, run monthly by pg_cron,** built the same way as `osm-sync`, with Source `mdc` and retire-never-delete | More to build than a one-off load, but no hand-written data in production (hard rule 1), and closures are picked up on their own. It reuses a pattern we already run and test. |
| A2 | A one-time load script run from Lisa | Faster to write, but it writes production data by hand, which the hard rules avoid, and it goes stale. |
| A3 | Wait for OSM mappers | That's what we have today: 3 areas out of 234. |

**Granularity:** one Campground per conservation area (Shawn, 2026-12-13), not one per camping point. It matches how a state park is one Campground, and it keeps the list from filling up with 16 identical "Sugar Creek CA" cards.

**Parts B and C, Suggestions:**

| | Approach | Trade-off |
|---|---|---|
| **C1 (picked)** | **Moderated Suggestions:** approval creates a Campground with Source `user` | A few clicks per place for a Moderator; data stays trustworthy. |
| C2 | Direct add (wiki-style) | A bad pin or spam goes straight onto a public, Google-indexed map. Rejected. |
| C3 | Point users at OpenStreetMap | `osm-sync`'s allowlist wouldn't take most of these places, and it takes days. Rejected. |

## Design

### Language (added to `CONTEXT.md` in the plan PR)

- **Conservation area:** a tract of land MDC owns and manages for the public. In Campsites, one Conservation area with camping is one Campground. _Avoid:_ CA (in prose), MDC area, wildlife area.
- **Camping point:** one place MDC marks for camping inside a Conservation area. A Conservation area has one or more of them, and they're not Campgrounds. _Avoid:_ campsite, camping site, spot.
- **Suggestion:** a signed-in user's request to add a Campground Campsites doesn't have. It's pending until a Moderator approves or rejects it. _Avoid:_ add request, submission, ticket, report.
- **Moderator:** a user whose role is `moderator` or `admin` and who isn't suspended. _Avoid:_ reviewer, approver.
- **User-added campground:** a Campground created by approving a Suggestion (Source `user`). _Avoid:_ community, custom or manual campground.
- **Source** (changed): the public feed a Campground comes from (NPS, RIDB, OSM or **MDC**), **or `user`** for a User-added campground.
- **Retired campground** (changed): "Only OSM campgrounds are retired" becomes "**Only OSM and MDC campgrounds are retired**".

---

### Part A: MDC conservation areas

**What MDC publishes.** Both layers below are public ArcGIS REST, need no key, and were checked 2026-12-13.

- **Camping points:** `https://gisblue.mdc.mo.gov/arcgis/rest/services/Infrastructure/Camping/MapServer/0`.
  - Fields: `OBJECTID`, `Type` (`Primitive Camping Area` ×583, `Designated Camping Area` ×36), `Area_ID` and `Area_Name`, with point geometry.
  - 619 rows in 234 `Area_ID`s; `maxRecordCount` is 1000.
  - Query with `where=1=1&outFields=*&outSR=4326&f=json` and page with `resultOffset`, so the sync keeps working past 1,000 rows.
- **Area facts:** `https://gisblue.mdc.mo.gov/arcgis/rest/services/Discover_Nature/MDC_Administrative_Areas/FeatureServer/4` (Conservation Area Centroids).
  - Fields used: `Area_ID`, `OFF_Name` (official name, e.g. "Amidon Memorial Conservation Area"), `County`, `Sum_Link` (the area's MDC page, e.g. `https://mdc.mo.gov/conservation-area/a8426`), `Map_Link` and `Reg_Link`.
  - A `where=1=1` query on this layer returned HTTP 400 on 2026-12-13. Query by `Area_ID IN (…)` in batches of 100 instead. The plan's first step confirms this against the live service.
- **Data use:** public data with a "no warranty" notice. The About page credits MDC alongside the other Sources.

**The Campground made for each Conservation area.** One per `Area_ID` with at least one Camping point:

| Column | Value |
|---|---|
| `id` | `mdc:<Area_ID>` (e.g. `mdc:8426`) |
| `source` / `agency` | `mdc` / `STATE` |
| `name` | `OFF_Name`; if there's no area-facts row, the camping layer's `Area_Name` |
| `location` | the area's **representative Camping point**: the one nearest the average of the area's Camping points. It's always a real place to camp, never the middle of a lake. |
| `description` | plain text, e.g. "Primitive camping at 16 marked spots across this Missouri Department of Conservation area, with no hookups and few amenities. Check the area's regulations before you go." It says "designated camping" when any point is `Designated`, and reads naturally for 1 spot. |
| `reservation_url` | `Sum_Link` (where `osm-sync` puts a website today) |
| `directions_url` | `Map_Link` (MDC's area map), or empty, as RIDB and OSM rows leave it. **The app doesn't use it for `mdc` rows** (Task 20, 2026-12-15): the link opens a page with a PDF map, not directions, so Directions opens Google Maps at the campground's point |
| `source_state` | `MO`. The State triggers decide `state` from the location as usual. |
| `amenities`, `fees`, `images` | empty, the same shape as OSM rows |
| `contact` | `{"phone":"","email":""}` |

**Tables** (migration `0029_mdc_conservation_areas.sql`):

- **`mdc_campgrounds`:** MDC-only facts.
  - Columns: `campground_id` (pk, references `campgrounds`, `on delete cascade`), `area_id int unique`, `camping_points int`, `designated_points int`, `county`, `map_link`, `reg_link` and `last_seen_at`.
  - RLS on, with `select` granted to `authenticated` and one policy, "admins read mdc_campgrounds" (`is_admin(auth.uid())`), exactly as `osm_campgrounds` has (`0025:52-53`). `mdc_sync_runs` gets the same (`0025:82-83`).
- **`mdc_sync_runs`:** one row per run.
  - Columns: `status` (`running`/`ok`/`failed`/`guarded`), the counts (fetched points, areas, inserted, updated, unretired, retired, OSM duplicates retired, skipped for a User-added match), an `error` and timestamps.
  - Shaped like `osm_sync_runs`, without the per-state part, since MDC is one state.

**Retiring.** ADR 0003's rule (retire, never delete) is extended to `mdc`:
- **Two constraints are dropped and re-created in `0029`, both by their generated names:**
  - the `retired_reason` value check (`0025:26`), with `gone_from_mdc` added;
  - the unnamed table check (`0025:30-33`), with `source = 'osm'` changed to `source in ('osm','mdc')`.
  - The plan looks the names up on the local stack and writes them out literally.
- `gone_from_mdc` covers an area that drops out of the camping layer or loses all its Camping points. An `mdc` row retired for matching a User-added campground uses the existing `duplicate`.
- **Guard:** a run that fetched zero Camping points, or kept fewer than half the areas of the last `ok` run, retires nothing and is logged `guarded`.
  - It copies the OSM way out (`0025:312`) for a **drop**: the 4th guarded run in a row is accepted.
  - The cadence is monthly, so a forced run (`mdc-sync?accept=1`, with the secret key) accepts a drop sooner once Lisa has checked MDC's data by hand.
  - **An empty fetch is never accepted.** A run that fetched zero Camping points is always `guarded`. Neither the 4th-run rule nor `accept=1` applies to it, and it retires nothing. Retiring every MDC row would take a hand change, not a sync.
  - Areas skipped or retired as duplicates of `user` rows don't count toward the guard.
- **All or nothing:** if any page of either layer fails, or the camping layer's count (`returnCountOnly`) doesn't match the rows fetched, the edge function fails the run and sends nothing, so a partial fetch can't retire anything.
- An area that comes back is unretired.

**Duplicates:**
- **OSM copies of an MDC area are retired by `osm-sync`.** Its existing rule (a live non-OSM campground within 300 m with a similar name) misses most of them, because an OSM pin can be kilometers from our representative point inside a large area. The 3 we have today are Nodaway Valley and two Shawnee Trail rows.
  - So `apply_osm_sync_state` gets one more rule, through `create or replace` in `0029` with its grants kept: an OSM row is a duplicate if a live `mdc` campground is **within 10 km** and the MDC name, normalized, appears inside the OSM name, normalized.
  - **Checked 2026-12-13** against the real rows: the OSM names are "Nodaway Valley Conservation Area Campground", "Shawnee Trail Conservation Area-County Road Camping" and "…-Pin Oak Lake Camping", and each contains its MDC name once normalized. Their distances from our representative points are 5.13 km, 0.36 km and 0.03 km. That's why the radius is 10 km: the full-name match keeps it strict.
  - `normalize_campground_name` is **not** changed (it would change `osm-sync`'s existing check and Part B's index).
  - `mdc-sync` also applies the same rule at the end of each run to OSM rows that already exist, so the 3 are retired without waiting for OSM's weekly cycle.
  - The duplicate check's other behavior stays as it is.
- **User-added campgrounds win.** If a live `user` campground is within 2 km with name similarity above 0.5, `mdc-sync` doesn't insert that area, and retires an existing `mdc` row for it as `duplicate`. Either way it's counted as skipped. A Moderator approved that place on purpose.

**Database half of the sync:**
- **The functions:** `start_mdc_sync_run()`, `apply_mdc_sync(run_id, areas jsonb)` and `fail_mdc_sync_run(run_id, error)`.
  - They match the OSM ones (`0025:198`, `:246`, `:270`): invoker rights (the service role bypasses RLS), `search_path` pinned, `revoke` from `public`, and `execute` granted to `service_role` only. Only `call_mdc_sync()` is `security definer`, as `call_osm_sync()` is.
  - `apply_mdc_sync` upserts, applies the guard, retires, unretires and applies the OSM duplicate rule in one transaction.
- **The edge function:** `supabase/functions/mdc-sync/`.
  - It fetches both layers, groups the Camping points by area, picks the representative point, builds the rows and calls the RPCs.
  - It checks the caller with the same secret-key check as the others (`_shared/service-role.ts`), and `config.toml` sets `verify_jwt = false` for it, as for the other syncs.
  - The fetch and transform live in their own files with Deno tests, using saved fixtures of the two layers. Fixtures include Amidon, Sugar Creek (16 points) and an area with no facts row.
- **The schedule (changed while building, 2026-12-14):** pg_cron calls `call_mdc_sync()` **daily at 09:00 UTC**, and `start_mdc_sync_run()` decides whether a run is due: no `ok` or `guarded` run in 27 days, and no attempt of any kind in 20 hours.
  - That makes the sync about monthly, as before. But a failed run (MDC down for a day) is retried the next day instead of waiting a month.
  - A guarded drop still waits about a month per retry, so the 4th-run rule takes about 3 months.
  - It reads `mdc_sync_url` and `mdc_sync_key` from Vault and does nothing until both exist, the same on/off switch `0026` uses.
  - `?force=1` runs now. `?accept=1` runs now and accepts a guarded drop. A forced call that finds a run in progress gets HTTP 409, never a silent "idle".

**Rollout:** see *Order of merges and pushes* under Constraints. Part A's hand steps after the database PR is merged, with Shawn's go:
1. A fresh backup and restore check.
2. `db push` of `0029`.
3. Deploy `mdc-sync`.
4. A forced run.
5. Check the run's counts. Spot-check Amidon, Sugar Creek, and Nodaway Valley (its OSM copy retired) in the Finder.
6. Create the two Vault secrets.

**The Missouri state page** is prerendered at build time (`app.routes.server.ts`, `state-pages.service.ts`), so it shows the MDC rows only after the next Vercel build. Part A's frontend PR (below) is that build, so it merges after the forced run.

**State page wording** (`state-pages.service.ts:18`, `:25`, `:33`): every `STATE` row is called a "state park" today, which would make Missouri say "234 state parks". The STATE wording changes for every state:
- the label becomes "State parks, forests & conservation areas";
- the phrase becomes "`n` on state lands";
- the place becomes "state lands".
This is Lisa's call. It's the only copy change on the 50 other state pages, and the plan's state check is updated to match.

**Added with Task 20's plan (2026-12-15; `docs/superpowers/reviews/2026-12-15-architect-decisions.md`):**
- A state page credits the sources it lists: OpenStreetMap when it lists an `osm:` row, MDC when it lists an `mdc:` row.
- About's story adds "and Missouri's conservation areas".
- Help's STATE button reads "(state parks, state forests and conservation areas)".

If Supabase's runtime can't reach `gisblue.mdc.mo.gov` (`osm-sync` hit a User-Agent block with Overpass), the forced run shows it. The fallback is a decision for Shawn, not something the build works around.

---

### Part B: Name search (migration `<UTC timestamp>_campground_name_search.sql`)

> **Amended 2026-12-20.** The migration was `0031_…`. Campsites now names new migrations `YYYYMMDDHHMMSS_name.sql` (UTC; Campsites `CLAUDE.md` hard rule 3, from the shared-database Stage A spec D2), so the plan picks the timestamp when it writes the migration. Since Task 22 (live 2026-12-19) the Finder starts at 250 miles. That doesn't change Part B: `search_campgrounds_by_name` searches every distance, and picking a result searches from that campground's own location. **Picking a result leaves MILES FROM ME as it is**: today's "Search from here" (`finder.component.ts`, `pickLocation`) runs `loadNearest` from the new point and doesn't touch `nearMeEnabled` or `radiusMiles`. The picked campground is 0 miles from that point, so it's inside any distance, and the rest of the list is what's within the current Miles of it. The plan's check asserts both: Miles unchanged after a pick, and the picked campground first in the list. Miles can't hide the result, so the "would the filters hide it" message covers the three filters that can: the agency chips, Where (its state), and Park.

- **Index:** a GIN trigram index on `normalize_campground_name(name)`. The function is `immutable`, and `pg_trgm` is already in `extensions`.
- **Grant:** `execute` on `normalize_campground_name` to `anon, authenticated` (today it's `service_role` only). It's a pure function.
- **`search_campgrounds_by_name(q text, max_results int default 10)`**, granted to `anon, authenticated`. It returns `id, name, agency, state, lat, lng`.
  - Only Searchable campgrounds that aren't retired, the same filter `nearest_campgrounds` uses.
  - A row matches when its normalized name contains the normalized query, or when their trigram similarity is above 0.3.
  - Ordered by: prefix match first, then similarity descending, then name.
  - A query under 3 characters after trimming returns nothing. `max_results` is capped at 25.
  - `stable`, `security invoker`, `search_path` pinned.
- The admin page's `searchByName` is unchanged (it searches every row, retired included, on purpose).

**Finder: search by name.** A box at the top of the filter bar, "Find a campground by name". Results appear as you type (3+ characters, 250 ms debounce) in a dropdown: name, then agency · state.

```
 [ Find a campground by name…  amidon               ]
 ┌───────────────────────────────────────────────────┐
 │ Amidon Memorial Conservation Area   STATE · MO    │
 └───────────────────────────────────────────────────┘

 [ Find a campground by name…  zzzz                 ]
 ┌───────────────────────────────────────────────────┐
 │ No campgrounds match "zzzz".                      │
 │ Know a place we're missing?  Suggest it →         │
 └───────────────────────────────────────────────────┘
```

- **Picking a result** runs today's "Search from here" at that campground's location. That logic lives only in the map's right-click popup today (`campground-map.component.ts:111`, `:322`), so the plan extracts it into a Finder method that both the popup and the dropdown call. The popup's behavior is unchanged. Picking a result so the map centers there and it comes first in the list. The filters stay. If the active filters would hide the campground (its agency is off, the Where filter leaves out its state, or the Park filter leaves it out), the app says so and offers "Clear filters", rather than silently leaving it out. (Park added 2026-12-20; see the note above.) No new campground page.
- **No match** shows "Suggest it". When signed out, that goes to `/login` and comes back afterwards.

---

### Part C: Suggestions (migration `<UTC timestamp>_campground_suggestions.sql`; was `0032_…`, see Part B's note)

**The table `campground_suggestions`:**

| Column | Notes |
|---|---|
| `id uuid` pk | `gen_random_uuid()` |
| `user_id uuid` | references `users(id)` `on delete set null` |
| `name text` | trimmed, 3–120 characters |
| `location geography(Point,4326)` | required; must fall inside one of the 56 `geo.us_states` areas |
| `website text` | optional; `http(s)://` only, up to 500 characters |
| `notes text` | optional, up to 1,000 characters |
| `status text` | `pending` / `approved` / `rejected`, default `pending` |
| `review_note text` | shown to the user; required when rejected |
| `reviewed_by uuid`, `reviewed_at` | set on approve or reject; `reviewed_by` uses `on delete set null` |
| `campground_id text` | references `campgrounds(id)`; set on approval |
| `created_at` | `now()` |

- **RLS:** users read only their own rows, and Moderators read all of them. **No direct writes for anyone:** every write goes through the RPCs.
- **Limits:** at most **5 pending** per user, and **20 per rolling 24 hours**.

**RPCs** (`security definer`, `search_path` pinned, revoked from `public, anon`, granted to `authenticated`):

- `is_moderator()`, **with no argument:** true when the caller (`auth.uid()`) has role `moderator` or `admin` and isn't suspended. It takes no user id, so a signed-in user can't ask about anyone else's role. The RLS policy and the moderation RPCs use it, and the `/moderation` route guard calls it for the current user.
- `suggest_campground(name, lat, lng, website, notes) returns uuid`: active users only (`is_active_user`). It checks the limits and inputs, and raises plain-language errors the UI shows as they are.
- `my_campground_suggestions()`: the caller's own Suggestions, newest first.
- `moderation_queue(status_filter default 'pending')`: Moderators only.
  - Each row comes with the sender's display name (never their email).
  - **Duplicate hints:** up to 5 live campgrounds within 2 km, or anywhere with name similarity above 0.5, with their distance and similarity.
- `approve_campground_suggestion(suggestion_id, name, lat, lng, agency, website, description) returns text`: Moderators only, pending only.
  - `agency` is required and must be one of `NPS`, `USFS`, `USACE`, `BLM`, `FWS`, `STATE`. `campgrounds.agency` has no check constraint (`0009:2`), so the RPC holds the list itself.
  - It inserts `campgrounds` with `id = 'user:' || suggestion_id`, `source = 'user'`, `source_state = null`, `reservation_url = website`, the description (defaulting to the notes), and empty `amenities`/`fees`/`images`.
  - The **existing State triggers set the State** and log it.
  - It marks the Suggestion approved.
- `reject_campground_suggestion(suggestion_id, review_note)`: Moderators only, pending only, and the note is required.

**Syncs and `user` rows:**
- `nps-sync` and `ridb-sync` upsert only their own ids.
- `osm-sync`'s existing duplicate rule already treats a live `user` row as authoritative, so a later OSM copy of a place we added is retired as a duplicate.
- `mdc-sync` skips an area that matches a `user` row (Part A).
- `user` rows can't be retired (the constraint allows only `osm` and `mdc`). Fixing a wrong one is done by hand for now.

**Suggest a campground** (a dialog in the Finder):

```
 Suggest a campground
  Name*      [ Hilltop County Park                 ]
  Location*  [ 38.1234 ] [ -91.5678 ]   (click the map to move the pin)
             ┌──────── small map, one pin ────────┐
  Website    [ https://…                           ]
  Notes      [ Primitive camping, no fee…          ]
  A moderator reviews every suggestion before it appears.
                                  [ Cancel ] [ Send ]
```

- **It opens from:** "Suggest it" (the name pre-filled from the search) and a new map right-click item, "Suggest a campground here" (the pin pre-filled).
- **On success:** "Thanks: we'll review it. You can follow it on your account page." RPC errors appear inline.

**Account page: My suggestions.** A list with name, date and status:
- **Pending.**
- **Added:** links to the Finder at that campground.
- **Not added:** shows the moderator's note.

**Moderation: `/moderation`**, guarded by `is_moderator()` and linked in the header's account menu for Moderators only. It's separate from `/admin`, which stays admins-only.
- **The list:** pending Suggestions, oldest first, with a status filter.
- **The review panel:**
  - a map with the pin and the duplicate hints;
  - editable name, pin, website and description;
  - a required **Agency** picker;
  - **Approve** and **Reject** (with a note).

**Help page:** one new how-to, "Can't find a campground?".

**Who can do what:**

| | Signed out | User | Moderator | Admin |
|---|---|---|---|---|
| Name search | ✓ | ✓ | ✓ | ✓ |
| Suggest | → sign in | ✓ (limits) | ✓ | ✓ |
| See own Suggestions | | ✓ | ✓ | ✓ |
| Moderation queue | | | ✓ | ✓ |
| `/admin` | | | | ✓ |

A suspended account can't suggest or moderate.

---

## Constraints

- **Campsites' hard rules apply.**
  - Lisa writes the three migrations in the plan, and they're tested on a throwaway stack on Ralph.
  - Each is pushed to production by hand, only after its task is merged and Shawn gives his go.
  - The loop never writes or applies migrations.
  - Merging to `main` deploys, so each merge needs Shawn's go after he reviews the preview.
- **Built with `doloop.sh` on the upgraded Ralph loop matrix.** Shawn confirmed on 2026-12-13 that the upgrade is done (it's running on GearForge), which lifts CLAUDE.md's 2026-12-12 hold on Campsites. The plan PR updates CLAUDE.md's "Order" line to say so.
- **Order of merges and pushes** (the saved-filters precedent: database PR #61, `db push` of `0028`, then the frontend PR #62). Each part is **two PRs**:
  1. **A database PR:** the migration, pgTAP tests, and for A the edge function and its Deno tests. A merge to `main` changes nothing users can see, because nothing in the app calls the new objects yet. Lisa merges it after its Codex gate.
  2. **The hand steps,** with Shawn's go: backup and restore check, then `db push` (for A, also the function deploy, a forced run and the Vault secrets).
  3. **The frontend PR,** merged only after step 2, on Shawn's go after he reviews the preview. That way production never calls an RPC that doesn't exist yet.
  - For A, the frontend PR is small: the About credit and the STATE wording. It's also the build that refreshes the state pages.
  - Order: A-db, A hand steps, A-ui; then B-db, B push, B-ui; then C-db, C push, C-ui.
- **Scope:** CLAUDE.md holds new features for V1.2. Shawn approved these on 2026-12-13, so the plan records them as spec 1 **Fixes** #14–#16 (database and syncs) and spec 2 changes (frontend), the way saved filters were recorded.
- **Look:** the existing '50s road-trip style (`docs/superpowers/Design.md`, `style-task.md`) and the PrimeNG components already in use.
- **Checks:**
  - **pgTAP** (Part A): upsert, guard, retire and unretire, the OSM duplicate rule with Nodaway- and Shawnee-shaped fixtures, the `user` skip, and NPS, RIDB and `user` rows left untouched.
  - **pgTAP** (Part B): search filters and ordering.
  - **pgTAP** (Part C): every RPC's guard, the limits, RLS, suspended users, and the State set by the trigger.
  - **Deno tests** for `mdc-sync`'s fetch, grouping and representative point.
  - **A browser check** (`ralphloop/suggest-check.mjs`): search "amidon" on the seeded MDC data, search a missing name, suggest it, approve it as the dev admin, then find it.
  - The existing console, map, saved-filter and state checks stay green.
- **Dev seed:**
  - MDC rows from a saved fixture, never from the live service in the loop;
  - a dev moderator, `moderator@campsites.test`;
  - two sample Suggestions.

## ADRs (written in the plan PR)

- `docs/adr/0004-mdc-conservation-areas-one-campground-per-area.md`: one Campground per Conservation area, pinned at a representative Camping point; an OSM row is a duplicate of a live MDC campground within 10 km whose normalized name appears inside the OSM row's normalized name (the rule in Part A, *Duplicates*).
- `docs/adr/0005-suggestions-become-their-own-source.md`: approved Suggestions become Campgrounds with Source `user`, not OSM edits, and they outrank later OSM and MDC copies.

## Left to the builder

- Component structure, file names, the debounce and dropdown implementation, and the wording of messages. Errors must be plain language and say what to fix.
- The phone layout of the review panel (it must work on a phone).
- The exact description wording for MDC rows, within the facts above.
- Extra indexes, if the plan's `EXPLAIN` shows a need.

## Out of scope, named for later

- Other states' conservation and wildlife agencies, one spec each.
- A `LOCAL` agency for county and city campgrounds.
- Reporting problems with an existing campground.
- Email when a Suggestion is decided.
- Retiring or deleting a User-added campground from the UI.
