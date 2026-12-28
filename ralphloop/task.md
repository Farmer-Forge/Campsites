# Campsites Trip Basics Implementation Plan (Task 25)
Tier: M — new UI on one signed-in page, over columns that are already live (`20261227203500`, PR #92, hosted 2026-12-27); no step touches SQL, RLS, grants, edge functions, loop scripts or `vercel.json`.
> **For the loop:** `ralphloop/doloop.sh` (never `chain.sh`: merging to `main` deploys to production) works through this file one worker call per unchecked `- [ ]` step, one PR per task. Task 25 is the only task. Earlier tasks are in `ralphloop/archive/` (1–22: `task-v1.1.md`; 23: `task-2026-12-25.md`; 24: `task-2026-12-27.md`), with their logs beside them. Task numbers continue from there.
>
> **Spec (binding, approved by the Codex gate, 2026-12-26):** `docs/superpowers/specs/2026-12-26-trip-routes-design.md`, "Part A" (its UI, Google link rules and Done when) and "Applies to every part". Terms: `CONTEXT.md` (Trip, Stop, Start point, Nights). The older specs listed in `ralphloop/archive/task-v1.1.md` still bind; each spec's "Changes from V1" section wins over its V1 description. Every UI step follows `docs/superpowers/style-task.md` (worker prompt rule 8).

**Goal:** On a trip's page, a camper sets a start point, a start date and the nights at each stop, and sees the day they arrive at each one. **Open in Google Maps** gives driving directions to the whole trip, in order.

**Architecture:** An Angular 22 standalone SPA talking directly to Supabase (Postgres + Auth + RLS, plus edge functions) through `@supabase/supabase-js`, with no app server. The public pages are prerendered; every other page is client-only. This plan never writes SQL migrations.

**Tech Stack:** Angular 22.x (standalone, signals, `@if`/`@for`), PrimeNG 22 (Aura), Leaflet 1.9 + `@bluehalo/ngx-leaflet` 22 + markercluster, `@supabase/supabase-js` ^2.112.3, TypeScript ~6.0, `angular-eslint`, Prettier.

## Global Constraints

Every task's requirements implicitly include this section.

**Never**
- **Never edit `supabase/migrations/`, `supabase/functions/`, `supabase/tests/` or `deno.lock`,** and never run DDL against the database (worker prompt rule 4). If a step seems to need a schema or edge-function change, write a `BLOCKED:` line (rule 6).
- **Never commit `src/environments/environment.local.ts`.** Never put a URL or key in `src/environments/environment.ts`.
- **No `*.spec.ts` files, no test runner, no `ng test`.** Unit tests are dropped (Shawn, 2026-10-19).
- **Never serve the app on port 4200**; the review app owns it. Use `--port 4201`.

**Every step's checks** (run them before ticking the box, worker prompt rule 7):
- `npx ng lint`: no errors (from Task 2, Step 3 onward);
- `npx ng build --configuration production,local`: succeeds, with no budget errors (from Task 2, Step 2 onward). Since Task 16 a plain `npx ng build` fails ("supabaseUrl is required": prerendering makes a Supabase client, and the committed `environment.ts` is empty), so always pass the configuration.
- Steps that change UI also run `style-task.md`'s self-check.

**Local settings.** Before running `ng serve`, write the gitignored local environment from the worker's own variables:
```bash
mkdir -p src/environments && printf "export const environment = {\n  production: false,\n  supabaseUrl: '%s',\n  supabaseAnonKey: '%s',\n};\n" "$SUPABASE_URL" "$SUPABASE_ANON_KEY" > src/environments/environment.local.ts
```

**Data**
- Use only the tables, RPCs and edge functions in spec 1, with exactly those names.
- Local data comes from the seed. The dev logins:

  | Account | Password | Who |
  |---|---|---|
  | `admin@campsites.test` | `campsites-admin` | admin |
  | `pat@campsites.test` | `campsites-pat` | camper with favorites and a trip |
  | `sam@campsites.test` | `campsites-sam` | suspended |
  | `moderator@campsites.test` | `campsites-moderator` | a moderator who isn't an admin (Task 24) |
- Reach the database only with `psql "$DATABASE_URL"`, for reads. Two exceptions. `ralphloop/suggest-check.mjs` (Task 24) writes to the local database by itself: rows named "Zzcheck…", which it removes, and the dev moderator's suspended flag, which it puts back. So does `ralphloop/trip-check.mjs` (Task 25): trips of Pat's named "Zzcheck trip …", which it removes. Run them as given; never write rows yourself.

**Styles**
- **Copy each "verbatim" style block exactly as given.** That's how V1.1 matches V1's look.
- **New elements the specs add use existing `rt-*` classes.** If one truly needs a new class, add it to `src/styles.scss` and `docs/superpowers/Design.md` in the same step.

**Code shape**
- Standalone components with `inject()`, signals for state, and the new control flow.
- One root-provided service per concern.
- Component prefix `app`; files are `name.component.ts` / `.html`, with styles as each step says.

**Commits:** each task's last step is "Commit". The loop has already checkpointed the step commits, so follow worker prompt rule 11.

**QC lists:** each task ends with a **"QC (for Shawn, in the browser)"** list of plain bullets. `chain.sh` collects them into the end-of-run checklist.

## Review Focus

1. **A page that breaks in Node or draws twice in the browser** (Task 16). Prerendering runs every public page's code with no `window`; the Supabase client, the Finder's start and the map are guarded. `seo-check` case 2 requires the prerendered pages, and case 3 one header and one h1 after the browser takes over.
2. **Deep links that break on Vercel** (Task 16). `vercel.json` now serves files first, the client-only pages from `index.csr.html` with a 200, and anything else with a 404. `serve-spa.mjs` reads the same routes, so case 2 judges what Vercel will do; the Vercel preview is still checked by hand before the merge (QC).
3. **Search tags that linger or go missing** (Task 16). Leaving a public page must drop its description, canonical and share tags and add `noindex`. Case 1 reads the raw tags; case 3 moves between pages in the browser.
4. **A calm prompt that hides a real error** (Task 17). Only a denied location (`LocationDeniedError`, code 1) is drawn calmly; a timeout or an unavailable position stays an error, and so does a search that fails after a denial (`locationDenied` is cleared when each search starts). Case 5.
5. **State counts that don't match the Finder** (Task 18). Case 11 takes each state's rows from `nearest_campgrounds` itself, so 0,0 and retired rows match the app.
6. **A state page that ships empty** (Task 18). A prerender that can't load a state's rows throws, which fails the build; the browser shows a message instead. Case 10 requires all 51 pages.
7. **Breaking Tasks 10–15, or other pages** (Tasks 16–18 and Tasks 20–25). Each Verify step reruns `header-check.mjs`, `help-check.mjs`, `saved-check.mjs`, `state-check.mjs`, `map-check.mjs` and `scroll-check.mjs`, plus `app-check.sh`.
8. **A header that says "Campsites" twice, or "Finder"** (Task 19). `seo-check` case 21 reads the header's visible words at four widths, signed out and in; `help-check` case 4 keeps Help's bold names real labels.
9. **Touching more than the task's files** (Tasks 16–25), `vercel.json` beyond Task 16's exact content, or `package.json` by hand. Each Verify step's whole-tree `git diff` must list exactly the task's files.
10. **A campground credited to the wrong source, or directions that don't direct** (Task 20). `STATE` rows come from OpenStreetMap and MDC; the credits go by row id, and an MDC row's map link must never reach a Directions button. `seo-check` case 14 requires the OpenStreetMap credit exactly where an `osm:` row is listed, case 23 the same for MDC (the seed has a User-added `STATE` row in Rhode Island that must get neither; it can't tell a hard-coded Missouri from the row rule, because MDC's data is all in Missouri), and case 24 compares every row's Directions link on all 51 state pages, plus Amidon's card in the Finder.
11. **A link nobody can find, or one that crowds the Finder** (Task 21). `seo-check` case 26 requires exactly one visible link at every second width from 320 to 1920px, on the first screen (beside "Change location" above 900px; on its own line above the map at 900px and below), with the filter bar no taller and the map at most 20px lower; case 25 requires `/campgrounds` to hold the home page's 51 links; case 27 walks to a state and back, and requires a page opened from the bottom of the last one to open at its top (`app.ts`; not for an address with a `#section`). With the map maximized above 900px the link is hidden with the rest of the results side, by design. `/campgrounds` is both a page and a folder of pages: only the Vercel preview proves how Vercel serves it (QC, by Lisa).
12. **Copy that promises the wrong thing, or a check that deletes an account** (Task 22). `seo-check` case 29 reads the confirmation's visible text exactly, and fails if anything calls `delete-account` (it presses **Cancel**); case 30 reads Help's sentence in the raw page; case 28 requires the space after both labels on all 51 state pages, raw and on screen. **And a Miles default that cuts off results it promised:** case 31 checks 250 on a first visit and after **Reset filters**, **All** after choosing it, after a reload and after a WHERE or PARK pick, and a distance kept when WHERE widens again; case 17 keeps "Open <state> in the finder" at no limit.

Task 15's review focus (Help) is in this file's history (PR #63). Task 14's review focus (saved filters) is in this file's history (PR #62). Task 11's review focus (the header) is in this file's history (PR #50).
13. **A search that fires too early, too often, or lists what it shouldn't** (Task 23). `name-search-check` case 1 requires nothing sent under 3 characters and exactly one search for "amidon" typed quickly (the 250 ms debounce); case 2 a typo still lists the place; case 3 the "no match" text, the "Suggest it →" link (to `/login` when signed out) and that a query of only generic words ("campground") lists nothing; cases 3b and 3c that the signed-out link comes back to the Finder after sign-in and the signed-in button opens the Suggest a campground dialog (Task 24); case 4 that a retired campground is never listed; case 10 that typing another character hides the old rows at once, so none can be picked before the new text's answer arrives. The database function already filters retired and 0,0 rows (`20261223031558`, live); the check proves the app doesn't route around it.
14. **A pick that silently loses the campground, or moves Miles** (Task 23). Picking a result searches from the campground's own location and leaves MILES FROM ME and every filter alone. If the filters leave it out of the list (its agency chip is off, WHERE leaves out its state, or PARK leaves out its park), the Finder says so and offers **Clear filters**. The test is whether the campground is in the results, not a guess from the three filters, so a campground with no state or park is covered too. `name-search-check` cases 5 to 7b: Miles unchanged, the first card, the map centred, and the message, with the list free of the campground, for an agency chip, WHERE and PARK; **Clear filters** brings it back as the first card.
15. **A dropdown that breaks the page** (Task 23). It closes on pick, Escape and blur, never stays over the list, and at 390px stays inside the screen with no sideways scroll (case 9); the rest of the Finder's checks (`seo-check` case 26 among them) keep passing with the new box in the filter bar.
16. **Someone who isn't a Moderator in the queue** (Task 24). `/moderation` opens only when `is_moderator()` says yes, so a suspended moderator is turned away even though their profile still says "moderator". The functions refuse them anyway. `suggest-check` case 4: signed out, a camper, a suspended moderator, the moderator, the admin. Case 5: no email anywhere in the queue's page.
17. **Text a stranger typed, drawn as HTML** (Task 24). Feed descriptions are HTML; a User-added campground's is what a person typed. `suggest-check` case 10 sends notes with a tag in them and requires the card to show the tag as text. The pin map's tooltips take an element with `textContent`, never a string.
18. **A place nobody can suggest** (Task 24). The name search forgives typos, so 10 of 10 ordinary missing names tried still listed something similar. "Suggest it" is therefore offered under the results too, and must be on the screen without scrolling, as must the dialog's Send button on a 620px-tall screen (case 1).
19. **A refusal that loses what was typed, or isn't in words** (Task 24). The database's own sentences are shown as they are; a refusal keeps the dialog or the panel open with its text (cases 1, 6 and 7). Anything not written for people ("permission denied for function …", a network failure) becomes the fallback sentence.
20. **Two Moderators on one Suggestion** (Task 24). The second one is told it was already reviewed and the queue loads again (case 8).
21. **An existing page that changes** (Task 24). The header stays one row for the admin at 1100px (`header-check` case 7: its Moderation pill hides between 640px and 1210px, and the Admin page has the link); the Finder's first search, `?state` and saved tab still work (`seo-check`, `saved-check`, `state-check`).
22. **A start point that gets out, or stays behind** (Task 25). It's often someone's home. Only Google's link and the open panel hold its coordinates; nothing logs it. **Clear start point** removes the point and its name together, at once (`trip-check` case 2). That no other user can read it is the database's job (`supabase/tests/trip_basics_test.sql`).
23. **Bad input that quietly erases what was saved** (Task 25). Browsers report a half-typed date, and letters in a number box, as blank, and blank means "none". Case 4 types each one over a saved start point and date, and requires a refusal in words, the typed text kept and the row unchanged.
24. **Dates that slip a day** (Task 25). Arrival dates are calendar days, not moments. Case 5 checks the same trip in Los Angeles and Kiritimati, across the end of February, after a reorder and after changing nights.
25. **Google links that drop or repeat a stop** (Task 25). At most 4 stops each; a later link starts where the last one ended; a stop at 0,0 is in none and is named. Cases 7 and 8 work out the expected addresses separately from the app's own function; `trip-links-check` tests the function itself.
26. **Nights that end on the wrong number** (Task 25). The box's arrows send a change per press. Case 6 holds the first answer back and requires the last number to be the one saved; case 9 requires a failed save to put the old number back.

---

## Task 25: Trip basics: start point, dates, nights, and Open in Google Maps (trip routes design, Part A)

> Added 2026-12-27 (Shawn: "start the Task 25 loop plan"; spec Part A, read it first). The database half is live: PR #92 (`4860125`), pushed to the hosted project 2026-12-27. Frontend only. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production, and the merge needs Shawn's review of the preview and his go.

**Files:** Create: `src/app/core/util/trip-links.ts`, `src/app/features/trips/trip-start.component.ts`, `src/app/features/trips/trip-start.component.html`. Modify: `src/app/core/models/trip.model.ts`, `src/app/core/services/trips.service.ts`, `src/app/features/trips/trip-detail.component.ts`, `src/app/features/trips/trip-detail.component.html`, `src/app/features/help/help.component.html`. No other file. (This plan's PR already added what the loop may not write: `ralphloop/trip-check.mjs` and `ralphloop/trip-links-check.mjs`. Never edit them.)

**Interfaces:** Consumes: `GeolocationService.getCurrentPosition() → Promise<Coordinates>`; `TripsService.getTrip`, `getTripStops`, `reorderStops`; the columns `trips.starts_on`, `start_label`, `start_lat`, `start_lng` and `trip_stops.nights`. Produces: `TripStart`, `TripStartChange`, `Trip.startsOn: string | null`, `Trip.start: TripStart | null`, `TripStop.nights: number`; `TripsService.setStart(tripId, change: TripStartChange)` and `setNights(tripId, stopId, nights)`, each `Promise<void>`; `tripLinks(start, stops) → { links, leftOut }` and `arrivalDates(startsOn, nights)`; `TripStartComponent` (`app-trip-start`, input `trip`, output `changed`).

**Why each piece:**
- **The links and dates are pure functions** (`core/util/trip-links.ts`), so `trip-links-check` tests them without a browser.
- **The start and date panel is its own component.** It owns what's being typed; the page only hears what was saved (`changed`), so a failed save can't change the page.
- **One Save is one update,** so a failure can't keep the point and lose the date.
- **The coordinates are text boxes,** checked by the page: a number box reports "38.1N" as blank, and a blank point means "no start point".
- **A save that changes no row is an error.** The row policies turn another user's (or a suspended user's) update into zero rows, not a failure, so each method selects the id back and throws on none, as `renameTrip` does.
- **`savedNights`** holds what the database has while a stop's nights are being saved. A change made meanwhile is sent afterwards, and a failure goes back to that number.

- [x] **Step 1: Precondition: the stack has the trip basics columns, and campgrounds with no location.**
  ```bash
  psql "$DATABASE_URL" -Atc "select count(*) from information_schema.columns where table_schema = 'public' and (table_name, column_name) in (('trips','starts_on'), ('trips','start_label'), ('trips','start_lat'), ('trips','start_lng'), ('trip_stops','nights'))"
  # expect: 5
  psql "$DATABASE_URL" -Atc "select count(*) >= 3 from public.campgrounds where retired_at is null and st_x(location::geometry) = 0 and st_y(location::geometry) = 0"
  # expect: t
  ls ralphloop/trip-check.mjs ralphloop/trip-links-check.mjs
  # expect: both names, no error
  ```
  If any of them prints something else, the stack predates `20261227203500` or the seed: write a `BLOCKED:` line (rule 6). The gate resets and reseeds; never write SQL.

- [x] **Step 2: The data: the trip's new fields, how they're saved, and the Google link function.**

  Create `src/app/core/util/trip-links.ts` with exactly this content:

  ```ts
  /** A place on a trip as the Google link needs it. `number` is the stop's number on the page (1 is the first). */
  export interface RoutePoint {
    number: number;
    name: string;
    lat: number;
    lng: number;
  }

  export interface TripLink {
    /** The numbers of the first and last stop this link goes to. */
    from: number;
    to: number;
    url: string;
  }

  /** Google takes 3 waypoints in a phone's browser (9 elsewhere), so 3 + the destination on every device. */
  const STOPS_PER_LINK = 4;

  const at = (p: { lat: number; lng: number }): string => `${p.lat},${p.lng}`;

  /**
   * Google Maps driving links for a trip, in order, at most 4 stops each. A later link starts at the
   * previous link's last stop. With no start point the first link names no origin, and Google uses the
   * device's location. Stops at 0,0 have no location: they're in no link and come back in `leftOut`.
   */
  export function tripLinks(
    start: { lat: number; lng: number } | null,
    stops: RoutePoint[],
  ): { links: TripLink[]; leftOut: RoutePoint[] } {
    const isPlaced = (s: RoutePoint): boolean => !(s.lat === 0 && s.lng === 0);
    const placed = stops.filter(isPlaced);
    const links: TripLink[] = [];
    let origin = start;
    for (let i = 0; i < placed.length; i += STOPS_PER_LINK) {
      const group = placed.slice(i, i + STOPS_PER_LINK);
      const last = group[group.length - 1];
      const params = new URLSearchParams({ api: '1', travelmode: 'driving' });
      if (origin) params.set('origin', at(origin));
      params.set('destination', at(last));
      if (group.length > 1) params.set('waypoints', group.slice(0, -1).map(at).join('|'));
      links.push({ from: group[0].number, to: last.number, url: `https://www.google.com/maps/dir/?${params}` });
      origin = last;
    }
    return { links, leftOut: stops.filter((s) => !isPlaced(s)) };
  }

  /** The arrival date at each stop, as YYYY-MM-DD: the start date plus the nights at earlier stops. Plain calendar days, no time zone. */
  export function arrivalDates(startsOn: string | null, nights: number[]): (string | null)[] {
    if (!startsOn) return nights.map(() => null);
    const day = new Date(`${startsOn}T00:00:00Z`);
    return nights.map((n) => {
      const arrive = day.toISOString().slice(0, 10);
      day.setUTCDate(day.getUTCDate() + n);
      return arrive;
    });
  }
  ```

  In `src/app/core/models/trip.model.ts`:

  1. Replace:

     ```ts
     import { Campground } from './campground.model';
     ```

     with:

     ```ts
     import { Campground } from './campground.model';

     /** Where a trip begins: often someone's home, so only its owner sees it. */
     export interface TripStart {
       label: string | null;
       lat: number;
       lng: number;
     }
     ```

  2. Replace:

     ```ts
     export interface Trip {
       id: string;
       name: string;
       createdAt: string;
     }
     ```

     with:

     ```ts
     export interface Trip {
       id: string;
       name: string;
       createdAt: string;
       /** The first day, YYYY-MM-DD. */
       startsOn: string | null;
       start: TripStart | null;
     }

     /** What a save changes: a part left out stays as it is, and null clears it. */
     export type TripStartChange = Partial<Pick<Trip, 'start' | 'startsOn'>>;
     ```

  3. Replace:

     ```ts
       campground: Campground;
     ```

     with:

     ```ts
       campground: Campground;
       /** Nights spent here, 0 to 60; 0 is passing through. */
       nights: number;
     ```

  In `src/app/core/services/trips.service.ts`:

  1. Replace:

     ```ts
     import { Trip, TripStop } from '../models/trip.model';
     import { CampgroundsService } from './campgrounds.service';
     import { SupabaseService } from './supabase.service';

     /* eslint-disable @typescript-eslint/no-explicit-any */
     function toTrip(row: any): Trip {
       return { id: row.id, name: row.name, createdAt: row.created_at };
     }
     ```

     with:

     ```ts
     import { Trip, TripStartChange, TripStop } from '../models/trip.model';
     import { CampgroundsService } from './campgrounds.service';
     import { SupabaseService } from './supabase.service';

     const TRIP_COLUMNS = 'id, name, created_at, starts_on, start_label, start_lat, start_lng';

     /* eslint-disable @typescript-eslint/no-explicit-any */
     function toTrip(row: any): Trip {
       return {
         id: row.id,
         name: row.name,
         createdAt: row.created_at,
         startsOn: row.starts_on,
         start: row.start_lat === null ? null : { label: row.start_label, lat: row.start_lat, lng: row.start_lng },
       };
     }
     ```

  2. Replace:

     ```ts
           .select('id, name, created_at')
           .eq('user_id', userId)
     ```

     with:

     ```ts
           .select(TRIP_COLUMNS)
           .eq('user_id', userId)
     ```

  3. Replace:

     ```ts
           .select('id, name, created_at')
           .eq('id', id)
     ```

     with:

     ```ts
           .select(TRIP_COLUMNS)
           .eq('id', id)
     ```

  4. Replace:

     ```ts
           .select('id, campground_id, position')
     ```

     with:

     ```ts
           .select('id, campground_id, position, nights')
     ```

  5. Replace:

     ```ts
           return campground ? [{ stopId: s.id, campground }] : [];
     ```

     with:

     ```ts
           return campground ? [{ stopId: s.id, campground, nights: s.nights }] : [];
     ```

  6. Replace:

     ```ts
           .select('id, trip_id, campground_id, position')
     ```

     with:

     ```ts
           .select('id, trip_id, campground_id, position, nights')
     ```

  7. Replace:

     ```ts
             result.get(row.trip_id)?.push({ stopId: row.id, campground });
     ```

     with:

     ```ts
             result.get(row.trip_id)?.push({ stopId: row.id, campground, nights: row.nights });
     ```

  8. Replace:

     ```ts
       async renameTrip(id: string, name: string): Promise<void> {
         const { data, error } = await this.supabase.client.from('trips').update({ name }).eq('id', id).select();
         if (error) {
           throw error;
         }
         if (!data || data.length === 0) {
           throw new Error('No matching trip to rename');
         }
         this.trips.update((trips) => trips.map((t) => (t.id === id ? { ...t, name } : t)));
       }
     ```

     with:

     ```ts
       async renameTrip(id: string, name: string): Promise<void> {
         const { data, error } = await this.supabase.client.from('trips').update({ name }).eq('id', id).select();
         if (error) {
           throw error;
         }
         if (!data || data.length === 0) {
           throw new Error('No matching trip to rename');
         }
         this.trips.update((trips) => trips.map((t) => (t.id === id ? { ...t, name } : t)));
       }

       /** Saves the parts given, in one update. A null start clears the point, name included. */
       async setStart(tripId: string, change: TripStartChange): Promise<void> {
         const { start, startsOn } = change;
         const { data, error } = await this.supabase.client
           .from('trips')
           .update({
             ...(start !== undefined && {
               start_label: start?.label ?? null,
               start_lat: start?.lat ?? null,
               start_lng: start?.lng ?? null,
             }),
             ...(startsOn !== undefined && { starts_on: startsOn }),
           })
           .eq('id', tripId)
           .select('id');
         if (error) {
           throw error;
         }
         if (!data || data.length === 0) {
           throw new Error('No matching trip to change');
         }
         this.trips.update((trips) => trips.map((t) => (t.id === tripId ? { ...t, ...change } : t)));
       }

       async setNights(tripId: string, stopId: string, nights: number): Promise<void> {
         const { data, error } = await this.supabase.client
           .from('trip_stops')
           .update({ nights })
           .eq('id', stopId)
           .eq('trip_id', tripId)
           .select('id');
         if (error) {
           throw error;
         }
         if (!data || data.length === 0) {
           throw new Error('No matching stop to change');
         }
       }
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 3: The trip page: the start and date panel, nights, arrival dates and the Google links.**

  Create `src/app/features/trips/trip-start.component.ts` with exactly this content:

  ```ts
  import { DatePipe } from '@angular/common';
  import { Component, ElementRef, inject, input, output, signal, viewChild } from '@angular/core';
  import { FormsModule } from '@angular/forms';
  import { Trip, TripStart, TripStartChange } from '../../core/models/trip.model';
  import { GeolocationService } from '../../core/services/geolocation.service';
  import { TripsService } from '../../core/services/trips.service';

  /** Plain decimal degrees; anything else (a blank, "38.1N") is null. */
  function degrees(text: string): number | null {
    return /^[+-]?(\d+\.?\d*|\.\d+)$/.test(text.trim()) ? Number(text) : null;
  }

  /** A trip's start point and start date: one line that says what's set, and the panel that changes it. */
  @Component({
    selector: 'app-trip-start',
    imports: [DatePipe, FormsModule],
    templateUrl: './trip-start.component.html',
    styles: `
      :host {
        flex: none;
        display: flex;
        flex-direction: column;
        gap: 10px;
      }
      .summary,
      .actions {
        display: flex;
        flex-wrap: wrap;
        gap: 8px;
        align-items: center;
      }
      .summary-text {
        min-width: 0;
        font-size: 14px;
        font-weight: 600;
        overflow-wrap: anywhere;
      }
      .use-location {
        align-self: flex-start;
      }
    `,
  })
  export class TripStartComponent {
    private readonly geolocation = inject(GeolocationService);
    private readonly tripsService = inject(TripsService);
    private readonly toggle = viewChild.required<ElementRef<HTMLButtonElement>>('toggle');

    readonly trip = input.required<Trip>();
    /** What was saved, once it is. */
    readonly changed = output<TripStartChange>();

    protected readonly open = signal(false);
    protected readonly lat = signal('');
    protected readonly lng = signal('');
    protected readonly label = signal('');
    protected readonly date = signal('');
    protected readonly locating = signal(false);
    protected readonly saving = signal(false);
    protected readonly error = signal('');

    protected openPanel(): void {
      const { start, startsOn } = this.trip();
      this.showStart(start);
      this.date.set(startsOn ?? '');
      this.error.set('');
      this.open.set(true);
    }

    protected closePanel(): void {
      this.open.set(false);
      this.toggle().nativeElement.focus();
    }

    private showStart(start: TripStart | null): void {
      this.lat.set(start ? String(start.lat) : '');
      this.lng.set(start ? String(start.lng) : '');
      this.label.set(start?.label ?? '');
    }

    protected async useMyLocation(): Promise<void> {
      this.error.set('');
      this.locating.set(true);
      try {
        const { lat, lng } = await this.geolocation.getCurrentPosition();
        // 5 decimals is about a metre.
        this.lat.set(String(Number(lat.toFixed(5))));
        this.lng.set(String(Number(lng.toFixed(5))));
      } catch {
        this.error.set("Your browser didn't share your location. Type the coordinates instead.");
      } finally {
        this.locating.set(false);
      }
    }

    /** The start point as typed (null when it's all blank), or what's wrong with it. */
    private typedStart(): TripStart | null | string {
      const label = this.label().trim() || null;
      if (!this.lat().trim() && !this.lng().trim()) {
        return label ? 'Add the latitude and longitude, or take out the name.' : null;
      }
      const lat = degrees(this.lat());
      const lng = degrees(this.lng());
      if (lat === null || lng === null) {
        return 'Type both the latitude and the longitude as numbers, like 38.1234 and -91.5678.';
      }
      if (Math.abs(lat) > 90 || Math.abs(lng) > 180) {
        return 'Latitude goes from -90 to 90, and longitude from -180 to 180.';
      }
      if (lat === 0 && lng === 0) {
        return "0, 0 is in the ocean. Type your start point's coordinates.";
      }
      return { label, lat, lng };
    }

    protected async save(dateBox: HTMLInputElement): Promise<void> {
      const start = this.typedStart();
      if (typeof start === 'string') {
        this.error.set(start);
        return;
      }
      const startsOn = this.date() || null;
      // A half-typed date reads as blank, so the box itself has to say it's unfinished.
      if (dateBox.validity.badInput || (startsOn && (startsOn < '2000-01-01' || startsOn > '2100-12-31'))) {
        this.error.set('Pick a start date from 2000 to 2100, or leave it blank.');
        return;
      }
      if (await this.store({ start, startsOn })) {
        this.closePanel();
      }
    }

    protected async clearStart(): Promise<void> {
      if (await this.store({ start: null })) {
        this.showStart(null);
      }
    }

    private async store(change: TripStartChange): Promise<boolean> {
      this.error.set('');
      this.saving.set(true);
      try {
        await this.tripsService.setStart(this.trip().id, change);
        this.changed.emit(change);
        return true;
      } catch {
        this.error.set("Couldn't save — try again.");
        return false;
      } finally {
        this.saving.set(false);
      }
    }
  }
  ```

  Create `src/app/features/trips/trip-start.component.html` with exactly this content:

  ```html
  @let t = trip();
  <div class="summary">
    @if (t.start || t.startsOn) {
      <span class="summary-text">
        @if (t.start) {
          From {{ t.start.label ?? 'your start point' }}
        }
        @if (t.start && t.startsOn) {
          ·
        }
        @if (t.startsOn) {
          {{ t.start ? 'starts' : 'Starts' }} {{ t.startsOn | date: 'EEE, MMM d, y' }}
        }
      </span>
    }
    <button
      #toggle
      type="button"
      class="rt-btn rt-btn--sm"
      [attr.aria-expanded]="open()"
      (click)="open() ? closePanel() : openPanel()"
    >
      {{ t.start || t.startsOn ? 'Edit' : 'Add start and date' }}
    </button>
  </div>
  @if (open()) {
    <form class="rt-dashed-panel" aria-label="Start and date" (ngSubmit)="save(dateBox)">
      <button
        type="button"
        class="rt-btn rt-btn--sm rt-btn--mustard use-location"
        [disabled]="locating() || saving()"
        (click)="useMyLocation()"
      >
        Use my location
      </button>
      <div class="rt-field-row">
        <label class="rt-field">
          <span class="rt-label">Latitude</span>
          <input
            class="rt-input rt-input--sm"
            name="startLat"
            autocomplete="off"
            placeholder="38.1234"
            [ngModel]="lat()"
            (ngModelChange)="lat.set($event)"
          />
        </label>
        <label class="rt-field">
          <span class="rt-label">Longitude</span>
          <input
            class="rt-input rt-input--sm"
            name="startLng"
            autocomplete="off"
            placeholder="-91.5678"
            [ngModel]="lng()"
            (ngModelChange)="lng.set($event)"
          />
        </label>
      </div>
      <p class="rt-help">Only you can see this. It goes to Google when you open the trip in Google Maps.</p>
      <div class="rt-field-row">
        <label class="rt-field">
          <span class="rt-label">Name (optional)</span>
          <input
            class="rt-input rt-input--sm"
            name="startLabel"
            autocomplete="off"
            maxlength="80"
            placeholder="Home"
            [ngModel]="label()"
            (ngModelChange)="label.set($event)"
          />
        </label>
        <label class="rt-field">
          <span class="rt-label">Start date</span>
          <input
            #dateBox
            class="rt-input rt-input--sm"
            type="date"
            name="startsOn"
            min="2000-01-01"
            max="2100-12-31"
            [ngModel]="date()"
            (ngModelChange)="date.set($event)"
          />
        </label>
      </div>
      @if (error(); as message) {
        <p class="rt-error" role="alert">{{ message }}</p>
      }
      <div class="actions">
        @if (t.start) {
          <button
            type="button"
            class="rt-btn rt-btn--sm rt-btn--danger-outline"
            [disabled]="saving()"
            (click)="clearStart()"
          >
            Clear start point
          </button>
        }
        <button type="button" class="rt-btn rt-btn--sm" [disabled]="saving()" (click)="closePanel()">Cancel</button>
        <button type="submit" class="rt-btn rt-btn--sm rt-btn--cherry" [disabled]="locating() || saving()">Save</button>
      </div>
    </form>
  }
  ```

  In `src/app/features/trips/trip-detail.component.ts`:

  1. Replace:

     ```ts
     import { Trip, TripStop } from '../../core/models/trip.model';
     ```

     with:

     ```ts
     import { Trip, TripStartChange, TripStop } from '../../core/models/trip.model';
     ```

  2. Replace:

     ```ts
     import { MapSizeService } from '../../core/services/map-size.service';

     @Component({
       selector: 'app-trip-detail',
       imports: [DatePipe, FormsModule, RouterLink, CampgroundMapComponent, CampgroundDetailPanelComponent],
     ```

     with:

     ```ts
     import { MapSizeService } from '../../core/services/map-size.service';
     import { arrivalDates, TripLink, tripLinks } from '../../core/util/trip-links';
     import { TripStartComponent } from './trip-start.component';

     @Component({
       selector: 'app-trip-detail',
       imports: [
         DatePipe,
         FormsModule,
         RouterLink,
         CampgroundMapComponent,
         CampgroundDetailPanelComponent,
         TripStartComponent,
       ],
     ```

  3. Replace:

     ```ts
         .tags {
           display: flex;
           gap: 6px;
         }
     ```

     with:

     ```ts
         .tags {
           display: flex;
           gap: 6px;
         }
         .stay {
           display: flex;
           flex-wrap: wrap;
           gap: 4px 12px;
           align-items: center;
           padding: 0 14px 12px 86px;
           font-size: 14px;
           font-weight: 600;
         }
         .nights {
           display: flex;
           gap: 8px;
           align-items: center;
         }
         .nights .rt-input {
           width: 72px;
         }
         .google {
           flex: none;
           display: flex;
           flex-wrap: wrap;
           gap: 8px;
           align-items: center;
         }
     ```

  4. Replace:

     ```ts
           .detail {
             padding-left: 14px;
           }
     ```

     with:

     ```ts
           .detail,
           .stay {
             padding-left: 14px;
           }
     ```

  5. Replace:

     ```ts
         () => this.stops().find((s) => s.stopId === this.openStopId())?.campground.id ?? null,
       );
     ```

     with:

     ```ts
         () => this.stops().find((s) => s.stopId === this.openStopId())?.campground.id ?? null,
       );
       protected readonly google = computed(() =>
         tripLinks(
           this.trip()?.start ?? null,
           this.stops().map(({ campground: c }, i) => ({ number: i + 1, name: c.name, lat: c.lat, lng: c.lng })),
         ),
       );
       protected readonly leftOut = computed(() =>
         this.google()
           .leftOut.map((s) => `${s.name} (stop ${s.number})`)
           .join(', '),
       );
       protected readonly arrivals = computed(() =>
         arrivalDates(
           this.trip()?.startsOn ?? null,
           this.stops().map((s) => s.nights),
         ),
       );
       protected readonly nightsError = signal<{ stopId: string; message: string } | null>(null);
       /** The nights the database holds, for each stop being saved. */
       private readonly savedNights = new Map<string, number>();
     ```

  6. Replace:

     ```ts
       private async reloadStops(): Promise<void> {
         const trip = this.trip();
         if (trip) {
           this.stops.set(await this.tripsService.getTripStops(trip.id));
         }
       }
     ```

     with:

     ```ts
       private async reloadStops(): Promise<void> {
         const trip = this.trip();
         if (trip) {
           const stops = await this.tripsService.getTripStops(trip.id);
           // Nights still being saved stay as typed: the rows just read may be older.
           this.stops.set(
             stops.map((s) => (this.savedNights.has(s.stopId) ? { ...s, nights: this.nightsOf(s.stopId) ?? s.nights } : s)),
           );
         }
       }

       protected applyStart(change: TripStartChange): void {
         this.trip.update((t) => t && { ...t, ...change });
       }

       protected linkLabel({ from, to }: TripLink): string {
         return from === to ? `Stop ${from}` : `Stops ${from}–${to}`;
       }

       private nightsOf(stopId: string): number | undefined {
         return this.stops().find((s) => s.stopId === stopId)?.nights;
       }

       private showNights(stopId: string, nights: number): void {
         this.stops.update((stops) => stops.map((s) => (s.stopId === stopId ? { ...s, nights } : s)));
       }

       protected async setNights({ stopId, nights: before }: TripStop, box: HTMLInputElement): Promise<void> {
         const trip = this.trip();
         const nights = box.value.trim() ? Number(box.value) : NaN;
         if (!trip || !Number.isInteger(nights) || nights < 0 || nights > 60) {
           box.value = String(before);
           this.nightsError.set({ stopId, message: 'Nights can be 0 to 60.' });
           return;
         }
         this.nightsError.set(null);
         this.showNights(stopId, nights);
         if (this.savedNights.has(stopId)) {
           return; // The save already running sends this number next.
         }
         this.savedNights.set(stopId, before);
         try {
           let next = this.nightsOf(stopId);
           while (next !== undefined && next !== this.savedNights.get(stopId)) {
             await this.tripsService.setNights(trip.id, stopId, next);
             this.savedNights.set(stopId, next);
             next = this.nightsOf(stopId);
           }
         } catch {
           this.showNights(stopId, this.savedNights.get(stopId) ?? before);
           this.nightsError.set({ stopId, message: "Couldn't save the nights — try again." });
         } finally {
           this.savedNights.delete(stopId);
         }
       }
     ```

  7. Replace:

     ```ts
           this.trip.set({ ...trip, name });
     ```

     with:

     ```ts
           this.trip.update((t) => t && { ...t, name });
     ```

  In `src/app/features/trips/trip-detail.component.html`:

  1. Replace:

     ```html
           <div class="rt-scroll-list">
     ```

     with:

     ```html
           <div class="rt-scroll-list">
             <app-trip-start [trip]="t" (changed)="applyStart($event)" />
             @if (google(); as g) {
               @if (g.links.length === 1) {
                 <div class="google">
                   <a class="rt-btn rt-btn--sm rt-btn--mustard" target="_blank" rel="noopener" [href]="g.links[0].url"
                     >Open in Google Maps</a
                   >
                 </div>
               } @else if (g.links.length > 1) {
                 <div class="google" role="group" aria-labelledby="google-links">
                   <span id="google-links" class="rt-label">Open in Google Maps</span>
                   @for (link of g.links; track link.from) {
                     <a class="rt-btn rt-btn--sm rt-btn--mustard" target="_blank" rel="noopener" [href]="link.url">{{
                       linkLabel(link)
                     }}</a>
                   }
                 </div>
               }
               @if (leftOut()) {
                 <p class="rt-help">
                   {{ g.links.length ? 'Not in the Google link' : 'No Google link' }}, because we don't have a location:
                   {{ leftOut() }}.
                 </p>
               }
             }
     ```

  2. Replace:

     ```html
                   </button>
                 </div>
     ```

     with:

     ```html
                   </button>
                 </div>
                 <div class="stay">
                   <label class="nights">
                     Nights
                     <input
                       #nightsBox
                       class="rt-input rt-input--sm"
                       type="number"
                       min="0"
                       max="60"
                       [value]="stop.nights"
                       (change)="setNights(stop, nightsBox)"
                     />
                   </label>
                   @if (arrivals()[i]; as arrive) {
                     <span>Arrive {{ arrive | date: 'EEE, MMM d' }}</span>
                   }
                   @if (nightsError(); as e) {
                     @if (e.stopId === stop.stopId) {
                       <span class="rt-error" role="alert">{{ e.message }}</span>
                     }
                   }
                 </div>
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 4: Help.**

  In `src/app/features/help/help.component.html`:

  1. Replace:

     ```html
           <li><strong>Rename</strong> changes the trip's name, and <strong>Delete trip</strong> deletes it.</li>
     ```

     with:

     ```html
           <li>To say where and when you set off, press <strong>Add start and date</strong> on the trip's page. Choose <strong>Use my location</strong> or type the coordinates, pick a start date, and press <strong>Save</strong>. Only you can see your start point.</li>
           <li>Under each stop, <strong>Nights</strong> is how long you stay there; 0 means you're passing through. With a start date set, each stop shows the day you arrive.</li>
           <li><strong>Open in Google Maps</strong> gives you driving directions to your stops, in order. Google takes 4 stops at a time, so a longer trip has a button for each part, like “Stops 1–4”.</li>
           <li><strong>Rename</strong> changes the trip's name, and <strong>Delete trip</strong> deletes it.</li>
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [ ] **Step 5: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 55 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM"; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/trip-links-check.mjs; echo "exit $?"
  # expect: 13 lines starting PASS, then "TRIP LINKS CHECK PASSED: all 13.", then "exit 0" (a MODULE_TYPELESS_PACKAGE_JSON warning is fine)
  node ralphloop/trip-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: 11 lines starting PASS, then "TRIP CHECK PASSED: all 11.", then "exit 0" (on "exit 2", run it once more; "exit 2" twice in a row is a failure, and the ERROR line says where it stopped). It writes its own trips, named "Zzcheck trip …", and removes only those.
  node ralphloop/suggest-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SUGGEST CHECK PASSED: all 12.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/name-search-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "NAME SEARCH CHECK PASSED: all 14.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 22; echo "exit $?"
  # expect: 31 lines starting PASS, then "SEO CHECK (task 22) PASSED: all 31.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | LC_ALL=C sort
  # expect exactly these 8 lines:
  #   src/app/core/models/trip.model.ts
  #   src/app/core/services/trips.service.ts
  #   src/app/core/util/trip-links.ts
  #   src/app/features/help/help.component.html
  #   src/app/features/trips/trip-detail.component.html
  #   src/app/features/trips/trip-detail.component.ts
  #   src/app/features/trips/trip-start.component.html
  #   src/app/features/trips/trip-start.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  grep -rnE '#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(' --include=*.ts --include=*.html src/app/features/trips src/app/core/util
  # expect: nothing (style-task.md self-check: colors only through var(--rt-…))
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the spec's Part A from "UI, on `/trips/:id`" to "Done when", and run `style-task.md`'s self-check.

- [ ] **Step 6: Commit.** `git commit -m "Task 25: trip start, dates, nights and Open in Google Maps (trip routes, Part A)"`

**QC (for Shawn, in the browser; the Vercel preview uses production's data, so a start point you save there is really saved):**
- Open one of your trips. It looks as before, plus **Add start and date**, **Open in Google Maps**, and **Nights** under each stop.
- Press **Add start and date**, then **Use my location**. Name it, pick a date, press **Save**. The line reads "From Home · starts Fri, Jun 4, 2027", and each stop says when you arrive.
- Change the nights at a stop, or move a stop: the later arrival dates follow.
- Press **Open in Google Maps**: directions open in a new tab, with your stops in order.
- On a trip with more than 4 stops, there's a button for each part ("Stops 1–4", "Stop 5").
- Press **Edit**, then **Clear start point**: it's gone, and the date stays.
- Help, "Plan a trip", has three new steps.

---

## Out of Scope (this plan)

- Parts B and C of the design: the driving route on our map, miles and times, and campgrounds along the way.
- A start marker on our map, address search, a "home by" date or a return trip, trip sharing, calendar export, and a start point in the Trips list or on Favorites' **Plan a trip**.
- Every database, edge-function and loop-script change (the migration is live, PR #92).
- The Account page's empty Display name box (`docs/open-work.md`, section 5).
- Everything the archived plans leave out stays out (`ralphloop/archive/task-v1.1.md`, "Out of Scope").

---

## Self-Review Notes

Task 25 (Lisa, 2026-12-27; ralph-architect, Tier M; decisions in `docs/superpowers/reviews/2026-12-27-task25-architect-decisions.md`):
- **The plan's own text is the tested code.** The feature was built first in a separate worktree and this file was generated from it. A replay reads only this file, applies its 3 new files and 21 replacements to `main`, requires each old text to occur exactly once, and gets a tree identical to the tested one (8 files). `trip-links.ts` and `trip-links-check.mjs` are byte copies of the approved part plan's tested files.
- **Every step leaves the app building.** The tree after Step 2 alone passes lint and the production build; Step 3's and Step 4's together are the full tree. (Step 2 was built before the round 1 fix below, which changed one method in it.)
- **Green on the full tree,** on a throwaway Supabase stack on Ralph (`csp25scratch`, ports 5554x): lint; "Prerendered 55 static routes."; `trip-links-check` 13 of 13; `trip-check` 11 of 11; suggest 12, name-search 14, `seo-check 22` 31, help 7, header 7, saved 7, state 8, map 6, scroll 5; `app-check.sh` (16 page loads, no console errors).
- **20 break tests, each alone; 19 stopped,** by the cases meant to catch them: 0,0 let through (4); a half-typed date taken as blank (4); location rounded to 3 decimals (3); the name left behind on clearing (2); the date read as UTC (5); a failed nights save not put back (9); wrong stop numbers (7, 8); no `rel="noopener"` (7); a stop or a trip update that changes no row taken as saved (9, 9); nights up to 600 (6); 10 stops a link (7, 8); the start left out of the link (2); a long name wider than a phone (10); the panel closing on a failed save (9); arrival dates ignoring nights (5); Save in two requests (2); and nights changed during a save, dropped (6) or raced (6).
- **The one that wasn't:** removing `setNights`' early return alone. The loop below it still sends the last number, so the result is right; without the loop, case 6 fails either way.
- **Seen in screenshots:** a 5-stop trip, the open panel at 1280px and 390px, and the seed's sample trip.
- **Not tested here (so named):** that Google accepts the links. The check compares addresses and never opens Google; Lisa opens one of each kind by hand before the merge. Also a typed date on iPhone's own date picker.
- **Plan-adversary, Codex, round 1** (`docs/superpowers/reviews/2026-12-27-task25-plan-adversary-r1.md`): 0 High, 1 Med: Save sent the start point and the date as two requests, so it could save half. Fixed: one update, and case 2 counts the requests. No second round: no High was open.
- **Codex code review** of the built app code and both checks: one warning, fixed. `trip-check` cleaned up by name prefix; it now removes only its own 14 names, and an unrelated "Zzcheck trip" planted before a run was still there after it.
- **One flake found and handled:** a run after a quiet spell failed case 11 on a 401 from the page's first call, the known PostgREST fault (`docs/open-work.md`, section 2). `trip-check` now wakes the API after signing in, as `seo-check` does; 3 runs of 3 passed, each after 35 idle seconds.
- **No SQL in this plan,** so `adversary-sql-check.sh` wasn't needed; the columns were tested with the DB PR (#92: 36 pgTAP tests).
