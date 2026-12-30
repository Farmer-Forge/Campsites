# Campsites Driving Route Implementation Plan (Task 26)
Tier: L — the page half of trip routes Part B, whose spec has privacy rules that reach the page (what is sent, and an old route that must not stay on screen). No step touches SQL, RLS, grants, edge functions, loop scripts or `vercel.json`: the database and `trip-route` are already live (PR #95, hosted 2026-12-28).
> **For the loop:** `ralphloop/doloop.sh` (never `chain.sh`: merging to `main` deploys to production) works through this file one worker call per unchecked `- [ ]` step, one PR per task. Task 26 is the only task. Earlier tasks are in `ralphloop/archive/` (1–22: `task-v1.1.md`; 23: `task-2026-12-25.md`; 24: `task-2026-12-27.md`; 25: `task-2026-12-27-2.md`), with their logs beside them. Task numbers continue from there.
>
> **Spec (binding, approved by the Codex gate, amended 2026-12-27):** `docs/superpowers/specs/2026-12-26-trip-routes-design.md`, "Part B" (its UI and Done when) and "Applies to every part". Terms: `CONTEXT.md` (Trip, Stop, Start point, Route, Leg, Start area). The older specs listed in `ralphloop/archive/task-v1.1.md` still bind; each spec's "Changes from V1" section wins over its V1 description. Every UI step follows `docs/superpowers/style-task.md` (worker prompt rule 8).

**Goal:** A trip's page draws the real driving route on its map, with miles and driving time above each stop and totals at the top. If the route can't be had for any reason, the page keeps today's straight lines and says so in a sentence.

**Architecture:** An Angular 22 standalone SPA talking directly to Supabase (Postgres + Auth + RLS, plus edge functions) through `@supabase/supabase-js`, with no app server. The public pages are prerendered; every other page is client-only. The page sends only a trip's id to the `trip-route` edge function, which holds the provider key and saves the route. This plan never writes SQL migrations or edge functions.

**Tech Stack:** Angular 22.x (standalone, signals, `@if`/`@for`), PrimeNG 22 (Aura), Leaflet 1.9 + `@bluehalo/ngx-leaflet` 22 + markercluster, `@supabase/supabase-js` ^2.112.3, TypeScript ~6.0, `angular-eslint`, Prettier.

## Global Constraints

Every task's requirements implicitly include this section.

**Never**
- **Never edit `supabase/migrations/`, `supabase/functions/`, `supabase/tests/` or `deno.lock`,** and never run DDL against the database (worker prompt rule 4). If a step seems to need a schema or edge-function change, write a `BLOCKED:` line (rule 6).
- **Never call the `trip-route` edge function or openrouteservice** from a check, a script or by hand (Task 26). The browser checks answer `trip-route` themselves.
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
- Reach the database only with `psql "$DATABASE_URL"`, for reads. Three exceptions. `ralphloop/suggest-check.mjs` (Task 24) writes to the local database by itself: rows named "Zzcheck…", which it removes, and the dev moderator's suspended flag, which it puts back. So does `ralphloop/trip-check.mjs` (Task 25): trips of Pat's named "Zzcheck trip …", which it removes. And so does `ralphloop/trip-route-check.mjs` (Task 26): trips of Pat's named "Zzcheck route …", which it removes. Run them as given; never write rows yourself.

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
7. **Breaking Tasks 10–15, or other pages** (Tasks 16–18 and Tasks 20–26). Each Verify step reruns `header-check.mjs`, `help-check.mjs`, `saved-check.mjs`, `state-check.mjs`, `map-check.mjs` and `scroll-check.mjs`, plus `app-check.sh`.
8. **A header that says "Campsites" twice, or "Finder"** (Task 19). `seo-check` case 21 reads the header's visible words at four widths, signed out and in; `help-check` case 4 keeps Help's bold names real labels.
9. **Touching more than the task's files** (Tasks 16–26), `vercel.json` beyond Task 16's exact content, or `package.json` by hand. Each Verify step's whole-tree `git diff` must list exactly the task's files.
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
27. **An old route left on the screen** (Task 26). Its line can begin near someone's home. Any change to the stops or the start takes the line, marker, miles, totals and credit away at once, before the change is saved, and an answer to an earlier question is dropped (`routeTurn`). `trip-route-check` cases 5, 7 and 8, with slow saves, a save that fails, and a slow old answer or failure.
28. **Miles beside the wrong stops** (Task 26). A leg is joined to its stops by id, never by its place in the list, and an answer that doesn't fit the stops on the page is never shown. Case 3 puts a stop with no location first, in the middle and last; case 11 sends a route for other stops.
29. **Asking too often** (Task 26). Each question can use one of the camper's 50 new routes a day and one of the provider's shared 2,000. Case 5: several quick reorders ask once. Case 6: nothing is asked while a reorder is still being saved. Case 7: dates, names and nights ask for nothing. Cases 10 to 12: asking again stops after about 15 seconds, after 3 reloads, and when the page is left, even if a save ends later.
30. **A page that waits for the route, or breaks without it** (Task 26). Case 4: stops, straight lines and favorites show while the answer is held back. Case 9: every refusal, an HTTP 500 and no connection leave a working page with the agreed words.
31. **More than the trip's id sent, or the provider's key or address in the app** (Task 26). Case 14 reads the body of every request the whole check makes; the Verify step searches the built app.
32. **A map that cuts the route off** (Task 26). Leaflet drops a zoom asked for during another, so a route that arrives mid-zoom would leave the start area off the map. Case 13 needs it on the map; case 15 needs a stop the camper has open to stay where it is.
33. **A check that reaches the real provider** (Task 26). `trip-route-check` and the five older checks that open a trip page (`console`, `header`, `map`, `state`, `trip`) answer `trip-route` themselves. Never call the function any other way.

---

## Task 26: The driving route on a trip's page (trip routes design, Part B)

> Added 2026-12-29 (Shawn: "write the Task 26 plan for trip routes Part B"; spec Part B, read it first). The database and the `trip-route` function are live: PR #95 (`3d88abd`), hosted 2026-12-28. Frontend only. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production, and the merge needs Shawn's review of the preview and his go. **The loop doesn't start until the live route check has passed** (the approved plan's step 11: Shawn runs `~/bin/trip-route-live-check.py` on Lisa).

**Files:** Create: `src/app/core/util/trip-route.ts`, `src/app/core/services/trip-route.service.ts`. Modify: `src/app/shared/ui/campground-map/campground-map.component.ts`, `src/app/features/trips/trip-start.component.ts`, `src/app/features/trips/trip-detail.component.ts`, `src/app/features/trips/trip-detail.component.html`, `src/app/features/trips/trip-start.component.html`, `src/app/features/help/help.component.html`. No other file. (This plan's PR already added what the loop may not write: `ralphloop/trip-route-check.mjs`, and a stand-in for `trip-route` in `console-check.mjs`, `header-check.mjs`, `map-check.mjs`, `state-check.mjs` and `trip-check.mjs`. Never edit them.)

**Interfaces:** Consumes: the `trip-route` edge function (request `{ tripId }`; answers `ok` with `line`, `legs`, `metres`, `seconds` and `fromStartArea`, or one of `no_route`, `too_many_stops`, `in_progress`, `out_of_date`, `limit_reached`, `failed`; 401, 404 and 500 are errors); `TripsService.getTrip`, `getTripStops`; `hasLocation(campground)`; `Trip.start`. Produces: `TripRoute`, `TripRouteAnswer`, `RouteLeg`, `RouteStop`; `driveText(metres, seconds)`, `routeFits(route, stops, hasStart)`, `legLabels(route, stops)`; `TripRouteService.getRoute(tripId) → Promise<TripRouteAnswer>` (never throws); `RouteLine` and `CampgroundMapComponent`'s input `routeLine: RouteLine | null` (null keeps today's map exactly); `TripStartComponent`'s output `moving: Promise<void>`, which never rejects.

**Why each piece:**
- **The words and the matching are pure functions** (`core/util/trip-route.ts`), so case 16 tests them without a page.
- **`getRoute` never throws.** A 500, a timeout and a lost connection all become `failed`, so the page has one path for "no route".
- **`routeTurn`** goes up whenever the route on the page stops being right. Every question remembers its turn, and an answer from an earlier turn is dropped.
- **`changingRoute`** wraps every change to the route's points (move, remove and add a stop, and a start point being moved or cleared): the old route goes before the save starts, and the new one is asked for a second after the last save ends, whether or not it worked (a failed save may still have changed the database). Once the page is left, nothing is asked (`left`).
- **The start panel says when a save that moves the point begins** (`moving`), so the old route goes when the button is pressed, not when the save ends. A change of name or date alone doesn't.
- **`routeFits`** guards against a route for an older trip, for example after a change in another tab. A misfit counts as `out_of_date`: read the trip again and ask again, at most 3 times.
- **`fitToRoute` waits for `zoomend`,** because Leaflet drops a zoom asked for during another. It leaves the map alone when a stop is open.
- **The map waits for a running zoom to end before it's removed.** Leaflet ends a zoom on a timer, which fails on a removed map, and dropping a route starts a zoom.
- **The credit comes and goes with the line.** Its wording is HeiGIT's own; don't change it.

- [x] **Step 1: Precondition: the stack has the route tables, a campground with no location and a favorite of Pat's, and the checks answer `trip-route` themselves.**
  ```bash
  psql "$DATABASE_URL" -Atc "select to_regclass('public.trip_routes') is not null"
  # expect: t
  psql "$DATABASE_URL" -Atc "select count(*) >= 1 from public.campgrounds where retired_at is null and st_x(location::geometry) = 0 and st_y(location::geometry) = 0"
  # expect: t
  psql "$DATABASE_URL" -Atc "select count(*) >= 1 from public.favorites f join auth.users u on u.id = f.user_id where u.email = 'pat@campsites.test'"
  # expect: t
  grep -lE 'functions.{1,4}v1.{1,4}trip-route' ralphloop/*-check.mjs | LC_ALL=C sort
  # expect exactly these 6 lines:
  #   ralphloop/console-check.mjs
  #   ralphloop/header-check.mjs
  #   ralphloop/map-check.mjs
  #   ralphloop/state-check.mjs
  #   ralphloop/trip-check.mjs
  #   ralphloop/trip-route-check.mjs
  ```
  If any of them prints something else, the stack predates `20261228023021`, the seed is missing or the branch is old: write a `BLOCKED:` line (rule 6). The gate resets and reseeds; never write SQL, and never edit a check.

- [x] **Step 2: The words, the matching and the call.**

  Create `src/app/core/util/trip-route.ts` with exactly this content:

  ```ts
  /** One stretch of driving, joined to its stops by id: never by its place in the list. */
  export interface RouteLeg {
    /** Null when it leaves the start area. */
    fromStopId: string | null;
    toStopId: string;
    metres: number;
    seconds: number;
  }

  export interface TripRoute {
    /** Longitude first, as the function sends it. */
    line: [lng: number, lat: number][];
    legs: RouteLeg[];
    metres: number;
    seconds: number;
    fromStartArea: boolean;
  }

  /** What the trip-route function answers. "failed" also stands for no answer at all. */
  export type TripRouteAnswer =
    | ({ status: 'ok' } & TripRoute)
    | { status: 'no_route' | 'too_many_stops' | 'in_progress' | 'out_of_date' | 'limit_reached' | 'failed' };

  /** A stop as the labels need it. `placed` is false when the campground has no location. */
  export interface RouteStop {
    stopId: string;
    name: string;
    placed: boolean;
  }

  /** "142 mi · 2 h 35 min": whole miles (one decimal under 10), and 5-minute steps (single minutes under an hour). */
  export function driveText(metres: number, seconds: number): string {
    const miles = metres / 1609.344;
    const tenths = Math.round(miles * 10) / 10;
    const far = tenths < 10 ? String(tenths) : Math.round(miles).toLocaleString('en-US');
    let minutes = Math.round(seconds / 60);
    if (minutes >= 60) {
      minutes = Math.round(minutes / 5) * 5;
    }
    const [h, m] = [Math.floor(minutes / 60), minutes % 60];
    const time = [h && `${h} h`, (m || !h) && `${m} min`].filter(Boolean).join(' ');
    return `${far} mi · ${time}`;
  }

  /** Whether the route is for these stops, in this order, with this start: an answer can be for an older trip. */
  export function routeFits(route: TripRoute, stops: RouteStop[], hasStart: boolean): boolean {
    const ids = stops.filter((s) => s.placed).map((s) => s.stopId);
    const want = [...(hasStart ? [null] : []), ...ids];
    return (
      route.fromStartArea === hasStart &&
      route.legs.length === want.length - 1 &&
      route.legs.every((leg, i) => leg.fromStopId === want[i] && leg.toStopId === want[i + 1])
    );
  }

  /** The words above each stop, by stop id: the drive that ends there. */
  export function legLabels(route: TripRoute, stops: RouteStop[]): Map<string, string> {
    const labels = new Map<string, string>();
    for (const { fromStopId, toStopId, metres, seconds } of route.legs) {
      const drive = driveText(metres, seconds);
      const to = stops.findIndex((s) => s.stopId === toStopId);
      const from = stops.findIndex((s) => s.stopId === fromStopId);
      if (fromStopId === null) {
        labels.set(toStopId, `about ${drive} from your start area`);
      } else {
        // Stops with no location in between are passed over, so say where the drive is measured from.
        labels.set(toStopId, to - from === 1 ? drive : `${drive} from ${stops[from].name}`);
      }
    }
    return labels;
  }
  ```

  Create `src/app/core/services/trip-route.service.ts` with exactly this content:

  ```ts
  import { inject, Injectable } from '@angular/core';
  import { TripRouteAnswer } from '../util/trip-route';
  import { SupabaseService } from './supabase.service';

  /** Longer than the function gives the provider (15 s), so a lost connection ends too. */
  const TIMEOUT_MS = 30_000;

  /** A trip's driving route, from the trip-route function. Only the trip's id is sent. */
  @Injectable({ providedIn: 'root' })
  export class TripRouteService {
    private readonly supabase = inject(SupabaseService);

    /** Never throws: anything but an answer is "failed". */
    async getRoute(tripId: string): Promise<TripRouteAnswer> {
      try {
        const { data, error } = await this.supabase.client.functions.invoke<TripRouteAnswer>('trip-route', {
          body: { tripId },
          timeout: TIMEOUT_MS,
        });
        return error || !data?.status ? { status: 'failed' } : data;
      } catch {
        return { status: 'failed' };
      }
    }
  }
  ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 3: The map draws a route.**

  In `src/app/shared/ui/campground-map/campground-map.component.ts`:

  1. Replace:

     ```ts
     const US_CENTER: L.LatLngTuple = [39.8283, -98.5795];
     ```

     with:

     ```ts
     const US_CENTER: L.LatLngTuple = [39.8283, -98.5795];
     /** The wording HeiGIT's terms ask for. */
     const ROUTE_CREDIT = '&copy; openrouteservice by HeiGIT | Data from OpenStreetMap';

     /** A driving route to draw in place of the straight lines between stops. */
     export interface RouteLine {
       points: [lat: number, lng: number][];
       /** It leaves from the trip's start area, so mark where it begins. */
       fromStartArea: boolean;
     }
     ```

  2. Replace:

     ```ts
       readonly searchLocation = input<Coordinates | null>(null);
     ```

     with:

     ```ts
       /** With `ordered`: the driving route. Null draws straight lines between the stops. */
       readonly routeLine = input<RouteLine | null>(null);
       readonly searchLocation = input<Coordinates | null>(null);
     ```

  3. Replace:

     ```ts
       private locationMarker: L.Marker | null = null;
     ```

     with:

     ```ts
       private startMarker: L.Marker | null = null;
       private stopPoints: L.LatLngTuple[] = [];
       private locationMarker: L.Marker | null = null;
     ```

  4. Replace:

     ```ts
       private ready = false;
     ```

     with:

     ```ts
       private ready = false;
       private zooming = false;
     ```

  5. Replace:

     ```ts
         effect(() => {
           const list = this.campgrounds();
           const ordered = this.ordered();
           const fit = this.fitToCampgrounds();
           if (!this.ready) {
             return;
           }
           untracked(() => this.renderMarkers(list, ordered, fit));
         });
     ```

     with:

     ```ts
         effect(() => {
           const list = this.campgrounds();
           const ordered = this.ordered();
           const fit = this.fitToCampgrounds();
           if (!this.ready) {
             return;
           }
           untracked(() => this.renderMarkers(list, ordered, fit));
         });

         effect(() => {
           const line = this.routeLine();
           if (!this.ready) {
             return;
           }
           untracked(() => {
             this.drawRoute();
             if (line) {
               this.fitToRoute();
             }
           });
         });
     ```

  6. Replace:

     ```ts
         map.on('contextmenu', (e: L.LeafletMouseEvent) => {
           if (this.allowLocationPick()) {
             this.openPickPopup(e.latlng);
           }
         });
     ```

     with:

     ```ts
         map.on('zoomstart', () => (this.zooming = true));
         map.on('zoomend', () => (this.zooming = false));
         map.on('contextmenu', (e: L.LeafletMouseEvent) => {
           if (this.allowLocationPick()) {
             this.openPickPopup(e.latlng);
           }
         });
     ```

  7. Replace:

     ```ts
         this.map?.remove();
         this.map = null;
     ```

     with:

     ```ts
         const map = this.map;
         this.map = null;
         if (this.zooming) {
           // Leaflet finishes a zoom on a timer, which fails on a removed map. "moveend" is the last thing it does.
           map?.once('moveend', () => map.remove());
         } else {
           map?.remove();
         }
     ```

  8. Replace:

     ```ts
         this.route?.remove();
         this.route = null;
         this.markers = new Map();
     ```

     with:

     ```ts
         this.markers = new Map();
     ```

  9. Replace:

     ```ts
         if (ordered) {
           if (points.length >= 2) {
             this.route = L.polyline(points).addTo(map);
           }
         }
         if ((ordered || fit) && points.length > 0) {
           map.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
     ```

     with:

     ```ts
         this.stopPoints = points;
         this.drawRoute();
         if (ordered || fit) {
           this.fitToStops();
         }
       }

       /** The line through an ordered list's stops: the driving route if there is one, or else straight lines. */
       private drawRoute(): void {
         const map = this.map;
         if (!map) {
           return;
         }
         this.route?.remove();
         this.route = null;
         this.startMarker?.remove();
         this.startMarker = null;
         map.attributionControl.removeAttribution(ROUTE_CREDIT);
         if (!this.ordered()) {
           return;
         }
         const line = this.routeLine();
         if (line) {
           this.route = L.polyline(line.points).addTo(map);
           map.attributionControl.addAttribution(ROUTE_CREDIT);
           if (line.fromStartArea) {
             this.startMarker = L.marker(line.points[0], {
               icon: L.divIcon({ className: 'current-location-marker', iconSize: [16, 16] }),
               keyboard: false,
               zIndexOffset: -1000,
             })
               .bindTooltip('Start area (approximate)', { permanent: true, direction: 'top', offset: [0, -8] })
               .addTo(map);
           }
         } else if (this.stopPoints.length >= 2) {
           this.route = L.polyline(this.stopPoints).addTo(map);
         }
       }

       /** Zooms out to the whole route, unless a stop is open. Leaflet drops a zoom asked for during another, so wait. */
       private fitToRoute(): void {
         if (this.zooming) {
           this.map?.once('zoomend', () => this.fitToRoute());
         } else if (this.routeLine() && !this.selectedId()) {
           this.fitToStops();
         }
       }

       private fitToStops(): void {
         const points = [...this.stopPoints, ...((this.ordered() && this.routeLine()?.points) || [])];
         if (points.length > 0) {
           this.map?.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 4: The trip page: ask, show, and drop the route.**

  In `src/app/features/trips/trip-start.component.ts`:

  1. Replace:

     ```ts
       readonly changed = output<TripStartChange>();
     ```

     with:

     ```ts
       readonly changed = output<TripStartChange>();
       /** A save that moves or clears the start point, as it begins. It settles when the save ends, and never rejects. */
       readonly moving = output<Promise<void>>();
     ```

  2. Replace:

     ```ts
           await this.tripsService.setStart(this.trip().id, change);
     ```

     with:

     ```ts
           const { id, start } = this.trip();
           const save = this.tripsService.setStart(id, change);
           if (change.start !== undefined && (change.start?.lat !== start?.lat || change.start?.lng !== start?.lng)) {
             this.moving.emit(save.catch(() => undefined));
           }
           await save;
     ```

  In `src/app/features/trips/trip-detail.component.ts`:

  1. Replace:

     ```ts
     import { Component, computed, inject, OnInit, signal } from '@angular/core';
     import { FormsModule } from '@angular/forms';
     import { ActivatedRoute, Router, RouterLink } from '@angular/router';
     import { Campground } from '../../core/models/campground.model';
     import { Trip, TripStartChange, TripStop } from '../../core/models/trip.model';
     import { CampgroundsService } from '../../core/services/campgrounds.service';
     import { FavoritesService } from '../../core/services/favorites.service';
     import { TripsService } from '../../core/services/trips.service';
     import { CampgroundDetailPanelComponent } from '../../shared/ui/campground-detail-panel/campground-detail-panel.component';
     import { CampgroundMapComponent } from '../../shared/ui/campground-map/campground-map.component';
     import { MapSizeService } from '../../core/services/map-size.service';
     import { arrivalDates, TripLink, tripLinks } from '../../core/util/trip-links';
     import { TripStartComponent } from './trip-start.component';
     ```

     with:

     ```ts
     import { Component, computed, inject, OnDestroy, OnInit, signal } from '@angular/core';
     import { FormsModule } from '@angular/forms';
     import { ActivatedRoute, Router, RouterLink } from '@angular/router';
     import { Campground, hasLocation } from '../../core/models/campground.model';
     import { Trip, TripStartChange, TripStop } from '../../core/models/trip.model';
     import { CampgroundsService } from '../../core/services/campgrounds.service';
     import { FavoritesService } from '../../core/services/favorites.service';
     import { TripRouteService } from '../../core/services/trip-route.service';
     import { TripsService } from '../../core/services/trips.service';
     import { CampgroundDetailPanelComponent } from '../../shared/ui/campground-detail-panel/campground-detail-panel.component';
     import { CampgroundMapComponent, RouteLine } from '../../shared/ui/campground-map/campground-map.component';
     import { MapSizeService } from '../../core/services/map-size.service';
     import { arrivalDates, TripLink, tripLinks } from '../../core/util/trip-links';
     import { driveText, legLabels, routeFits, RouteStop, TripRoute } from '../../core/util/trip-route';
     import { TripStartComponent } from './trip-start.component';

     /** How long to wait after a change before asking for a new route, so a run of changes asks once. */
     const SETTLE_MS = 1000;
     /** Another tab is already working the route out: how often to ask again, and for how long. */
     const RETRY_MS = 2000;
     const GIVE_UP_MS = 15_000;
     const MAX_RELOADS = 3;

     const ROUTE_FAILED = "Couldn't work out the driving route right now.";
     const ROUTE_MESSAGES = {
       no_route: '',
       too_many_stops: 'This trip has too many stops for a driving route. The limit is 50, counting the start.',
       limit_reached: "You've reached today's limit for new driving routes. Try again tomorrow.",
     };

     const wait = (ms: number): Promise<void> => new Promise((done) => setTimeout(done, ms));
     ```

  2. Replace:

     ```ts
         .meta {
           font-size: 14px;
           font-weight: 600;
           margin-right: auto;
         }
     ```

     with:

     ```ts
         .meta {
           font-size: 14px;
           font-weight: 600;
           margin-right: auto;
         }
         .drive {
           flex: none;
           padding: 0 14px;
           font-weight: 600;
         }
     ```

  3. Replace:

     ```ts
     export class TripDetailComponent implements OnInit {
       private readonly route = inject(ActivatedRoute);
       private readonly router = inject(Router);
       private readonly tripsService = inject(TripsService);
       private readonly favoritesService = inject(FavoritesService);
       private readonly campgroundsService = inject(CampgroundsService);
       protected readonly mapSize = inject(MapSizeService);
     ```

     with:

     ```ts
     export class TripDetailComponent implements OnInit, OnDestroy {
       private readonly route = inject(ActivatedRoute);
       private readonly router = inject(Router);
       private readonly tripsService = inject(TripsService);
       private readonly tripRouteService = inject(TripRouteService);
       private readonly favoritesService = inject(FavoritesService);
       private readonly campgroundsService = inject(CampgroundsService);
       protected readonly mapSize = inject(MapSizeService);
       protected readonly hasLocation = hasLocation;
     ```

  4. Replace:

     ```ts
       protected readonly nightsError = signal<{ stopId: string; message: string } | null>(null);
     ```

     with:

     ```ts
       /** The driving route for the stops as they are now. Null while it's being worked out, and when there isn't one. */
       protected readonly drivingRoute = signal<TripRoute | null>(null);
       protected readonly routeMessage = signal('');
       protected readonly routeLine = computed<RouteLine | null>(() => {
         const route = this.drivingRoute();
         return route && { points: route.line.map(([lng, lat]) => [lat, lng]), fromStartArea: route.fromStartArea };
       });
       protected readonly routeTotal = computed(() => {
         const route = this.drivingRoute();
         return route && `${route.fromStartArea ? 'About ' : ''}${driveText(route.metres, route.seconds)} of driving`;
       });
       protected readonly drives = computed(() => {
         const route = this.drivingRoute();
         return route ? legLabels(route, this.routeStops()) : new Map<string, string>();
       });
       private readonly routeStops = computed<RouteStop[]>(() =>
         this.stops().map(({ stopId, campground: c }) => ({ stopId, name: c.name, placed: hasLocation(c) })),
       );
       /** Goes up whenever the route on the page stops being right, so an answer to an earlier question is ignored. */
       private routeTurn = 0;
       private routeTimer: ReturnType<typeof setTimeout> | undefined;
       private savesUnderWay = 0;
       private left = false;
       protected readonly nightsError = signal<{ stopId: string; message: string } | null>(null);
     ```

  5. Replace:

     ```ts
       protected async load(): Promise<void> {
         const id = this.route.snapshot.paramMap.get('id');
     ```

     with:

     ```ts
       ngOnDestroy(): void {
         this.left = true;
         this.dropRoute();
       }

       protected async load(): Promise<void> {
         const id = this.route.snapshot.paramMap.get('id');
         this.dropRoute();
     ```

  6. Replace:

     ```ts
         if (!this.trip()) {
           return;
         }
     ```

     with:

     ```ts
         if (!this.trip()) {
           return;
         }
         void this.askRoute(this.routeTurn);
     ```

  7. Replace:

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
     ```

     with:

     ```ts
       private async reloadStops(): Promise<void> {
         const trip = this.trip();
         if (trip) {
           this.showStops(await this.tripsService.getTripStops(trip.id));
         }
       }

       private showStops(stops: TripStop[]): void {
         // Nights still being saved stay as typed: the rows just read may be older.
         this.stops.set(
           stops.map((s) => (this.savedNights.has(s.stopId) ? { ...s, nights: this.nightsOf(s.stopId) ?? s.nights } : s)),
         );
       }
     ```

  8. Replace:

     ```ts
       protected applyStart(change: TripStartChange): void {
         this.trip.update((t) => t && { ...t, ...change });
       }
     ```

     with:

     ```ts
       protected applyStart(change: TripStartChange): void {
         this.trip.update((t) => t && { ...t, ...change });
       }

       /** The start point is being moved or cleared. */
       protected startMoving(save: Promise<void>): void {
         void this.changingRoute(() => save);
       }

       /** Takes the route off the page and off the map: it's no longer this trip's, or may soon not be. */
       private dropRoute(): void {
         this.routeTurn++;
         clearTimeout(this.routeTimer);
         this.drivingRoute.set(null);
         this.routeMessage.set('');
       }

       private askRouteSoon(): void {
         clearTimeout(this.routeTimer);
         // While something is still being saved, that save asks when it ends.
         if (!this.savesUnderWay) {
           const turn = this.routeTurn;
           this.routeTimer = setTimeout(() => void this.askRoute(turn), SETTLE_MS);
         }
       }

       /** Runs a change to the stops or the start point. The old route goes at once, and a new one is asked for once every change is saved. */
       private async changingRoute(change: () => Promise<void>): Promise<void> {
         this.dropRoute();
         this.savesUnderWay++;
         try {
           await change();
         } finally {
           this.savesUnderWay--;
           this.askRouteSoon();
         }
       }

       /** Asks for the route and shows it, unless the trip changes first. The rest of the page never waits for it. */
       private async askRoute(turn: number): Promise<void> {
         const trip = this.trip();
         // A load or a save can end after the page is left: nothing is asked for then.
         if (!trip || this.left || turn !== this.routeTurn) {
           return;
         }
         const giveUpAt = Date.now() + GIVE_UP_MS;
         let reloads = 0;
         for (;;) {
           const answer = await this.tripRouteService.getRoute(trip.id);
           if (turn !== this.routeTurn) {
             return;
           }
           if (answer.status === 'ok' && routeFits(answer, this.routeStops(), !!this.trip()?.start)) {
             this.drivingRoute.set(answer);
             return;
           }
           if (answer.status === 'in_progress' && Date.now() + RETRY_MS <= giveUpAt) {
             await wait(RETRY_MS);
           } else if ((answer.status === 'out_of_date' || answer.status === 'ok') && reloads < MAX_RELOADS) {
             // The trip was changed somewhere else, in another tab for example.
             reloads++;
             try {
               const [latest, stops] = await Promise.all([
                 this.tripsService.getTrip(trip.id),
                 this.tripsService.getTripStops(trip.id),
               ]);
               if (turn === this.routeTurn && latest) {
                 this.applyLatest(latest, stops);
               }
             } catch {
               // Ask again with what's on the page; the tries run out if it doesn't fit.
             }
           } else {
             this.routeMessage.set(
               answer.status in ROUTE_MESSAGES ? ROUTE_MESSAGES[answer.status as keyof typeof ROUTE_MESSAGES] : ROUTE_FAILED,
             );
             return;
           }
           if (turn !== this.routeTurn) {
             return;
           }
         }
       }

       private applyLatest({ start }: Trip, stops: TripStop[]): void {
         this.trip.update((t) => t && { ...t, start });
         this.showStops(stops);
       }
     ```

  9. Replace:

     ```ts
         this.error.set('');
         try {
           await this.tripsService.reorderStops(
             trip.id,
             next.map((s) => s.stopId),
           );
         } catch {
           this.error.set("Couldn't reorder stops — try again.");
           try {
             await this.reloadStops();
           } catch {
             this.stops.set(before);
           }
         }
     ```

     with:

     ```ts
         await this.changingRoute(async () => {
           this.error.set('');
           try {
             await this.tripsService.reorderStops(
               trip.id,
               next.map((s) => s.stopId),
             );
           } catch {
             this.error.set("Couldn't reorder stops — try again.");
             try {
               await this.reloadStops();
             } catch {
               this.stops.set(before);
             }
           }
         });
     ```

  10. Replace:

     ```ts
         this.error.set('');
         try {
           await this.tripsService.removeStop(trip.id, stopId);
           this.stops.update((s) => s.filter((x) => x.stopId !== stopId));
         } catch {
           this.error.set("Couldn't remove that stop — try again.");
         }
     ```

     with:

     ```ts
         await this.changingRoute(async () => {
           this.error.set('');
           try {
             await this.tripsService.removeStop(trip.id, stopId);
             this.stops.update((s) => s.filter((x) => x.stopId !== stopId));
           } catch {
             this.error.set("Couldn't remove that stop — try again.");
           }
         });
     ```

  11. Replace:

     ```ts
         this.error.set('');
         try {
           await this.tripsService.addStop(trip.id, campgroundId);
           this.addChoice.set('');
           await this.reloadStops();
         } catch {
           this.error.set("Couldn't add that stop — try again.");
         }
     ```

     with:

     ```ts
         await this.changingRoute(async () => {
           this.error.set('');
           try {
             await this.tripsService.addStop(trip.id, campgroundId);
             this.addChoice.set('');
             await this.reloadStops();
           } catch {
             this.error.set("Couldn't add that stop — try again.");
           }
         });
     ```

  In `src/app/features/trips/trip-detail.component.html`:

  1. Replace:

     ```html
             [fitToCampgrounds]="true"
     ```

     with:

     ```html
             [fitToCampgrounds]="true"
             [routeLine]="routeLine()"
     ```

  2. Replace:

     ```html
             </div>
           </div>
     ```

     with:

     ```html
             </div>
             @if (routeTotal(); as total) {
               <p class="rt-help">
                 <strong>{{ total }}</strong
                 ><br />Estimates: no traffic, stops or towing.
               </p>
             } @else if (routeMessage()) {
               <p class="rt-help" role="status">{{ routeMessage() }}</p>
             }
           </div>
     ```

  3. Replace:

     ```html
             <app-trip-start [trip]="t" (changed)="applyStart($event)" />
     ```

     with:

     ```html
             <app-trip-start [trip]="t" (changed)="applyStart($event)" (moving)="startMoving($event)" />
     ```

  4. Replace:

     ```html
               <div class="stop-card" [class.is-open]="openStopId() === stop.stopId">
     ```

     with:

     ```html
               @if (drives().get(stop.stopId); as drive) {
                 <p class="rt-help drive">{{ drive }}</p>
               } @else if (drivingRoute() && !hasLocation(stop.campground)) {
                 <p class="rt-help drive">No location, not in the route</p>
               }
               <div class="stop-card" [class.is-open]="openStopId() === stop.stopId">
     ```

  In `src/app/features/trips/trip-start.component.html`:

  1. Replace:

     ```html
         <p class="rt-help">Only you can see this. It goes to Google when you open the trip in Google Maps.</p>
     ```

     with:

     ```html
         <p class="rt-help">
           Only you can see this. To work out the driving route, we send openrouteservice a point up to about 2 miles away,
           not the exact one. Google Maps gets the exact point when you open the trip there.
         </p>
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 5: Help.**

  In `src/app/features/help/help.component.html`:

  1. Replace:

     ```html
           <li>To say where and when you set off, press <strong>Add start and date</strong> on the trip's page. Choose <strong>Use my location</strong> or type the coordinates, pick a start date, and press <strong>Save</strong>. Only you can see your start point.</li>
           <li>Under each stop, <strong>Nights</strong> is how long you stay there; 0 means you're passing through. With a start date set, each stop shows the day you arrive.</li>
     ```

     with:

     ```html
           <li>To say where and when you set off, press <strong>Add start and date</strong> on the trip's page. Choose <strong>Use my location</strong> or type the coordinates, pick a start date, and press <strong>Save</strong>. Only you can see your start point. To work out the driving route, we send openrouteservice a point up to about 2 miles away, not the exact one.</li>
           <li>Under each stop, <strong>Nights</strong> is how long you stay there; 0 means you're passing through. With a start date set, each stop shows the day you arrive.</li>
           <li>The map draws the driving route through your stops, and each stop shows the miles and time to drive there. They're estimates: they don't count traffic, stops or towing.</li>
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 6: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 55 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM"; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/trip-route-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: 17 lines starting PASS, then "TRIP ROUTE CHECK PASSED: all 17.", then "exit 0" (about a minute; a MODULE_TYPELESS_PACKAGE_JSON warning is fine; on "exit 2", run it once more; "exit 2" twice in a row is a failure, and the ERROR line says where it stopped). It writes its own trips, named "Zzcheck route …", and removes only those.
  grep -rlE 'ORS_API_KEY|api\.heigit\.org|api\.openrouteservice\.org' dist/campsite-finder; grep -rl 'openrouteservice by HeiGIT' dist/campsite-finder/browser --include=*.js | wc -l
  # expect: no file names, then a number of at least 1 (the credit is found, so the search works; the key's name and the provider's address aren't in the app)
  node ralphloop/trip-links-check.mjs; echo "exit $?"
  # expect: 13 lines starting PASS, then "TRIP LINKS CHECK PASSED: all 13.", then "exit 0" (a MODULE_TYPELESS_PACKAGE_JSON warning is fine)
  node ralphloop/trip-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: 11 lines starting PASS, then "TRIP CHECK PASSED: all 11.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/suggest-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SUGGEST CHECK PASSED: all 12.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/name-search-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "NAME SEARCH CHECK PASSED: all 14.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 22; echo "exit $?"
  # expect: 31 lines starting PASS, then "SEO CHECK (task 22) PASSED: all 31.", then "exit 0" (on "exit 2", or a lone net::ERR_NETWORK_CHANGED, run it once more)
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
  #   src/app/core/services/trip-route.service.ts
  #   src/app/core/util/trip-route.ts
  #   src/app/features/help/help.component.html
  #   src/app/features/trips/trip-detail.component.html
  #   src/app/features/trips/trip-detail.component.ts
  #   src/app/features/trips/trip-start.component.html
  #   src/app/features/trips/trip-start.component.ts
  #   src/app/shared/ui/campground-map/campground-map.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  grep -rnE '#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(' --include=*.ts --include=*.html src/app/features/trips src/app/core/util
  # expect: nothing (style-task.md self-check: colors only through var(--rt-…))
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the spec's Part B, "UI" and "Done when" (its database and function lines were proved in PR #95), and run `style-task.md`'s self-check.

- [x] **Step 7: Commit.** `git commit -m "Task 26: the driving route on a trip's page (trip routes, Part B)"`

**QC (for Shawn, in the browser; the Vercel preview uses production's data and the real route provider, and each new route counts towards your 50 a day):**
- Open a trip with two or more stops. The straight lines show first, then the road route takes their place, with miles and driving time above each stop after the first, and the totals at the top.
- With a start point set, the first stop reads "about … from your start area", the totals say "About", and the map marks "Start area (approximate)", a little away from the exact place.
- Move a stop. The route and miles go at once, and come back for the new order a moment later.
- Press **Edit**, then **Clear start point**: the line, the marker and "about" go at once.
- Compare one trip's miles with **Open in Google Maps**: close, though not the same.
- The map's corner credits openrouteservice while a route shows.
- On your phone, nothing scrolls sideways.
- Help, "Plan a trip", explains the miles and times.

---

## Out of Scope (this plan)

- Part C of the design: campgrounds along the way.
- Routes, miles or times in the Trips list; the drive home; traffic, RV routing, other routes, turn-by-turn directions.
- Sharing or exporting a route (the licence would need another look).
- Saying "working out the route…" while the page waits.
- Every database, edge-function and loop-script change (live, PR #95).
- The Account page's empty Display name box (`docs/open-work.md`, section 5).
- Everything the archived plans leave out stays out (`ralphloop/archive/task-v1.1.md`, "Out of Scope").

---

## Self-Review Notes

Task 26 (Lisa, 2026-12-29; ralph-architect, Tier L; decisions in `docs/superpowers/reviews/2026-12-29-task26-architect-decisions.md`):
- **The plan's own text is the tested code.** The page was built first on branch `task26-build` (never merged) and this file was generated from it. A replay reads only this file, applies its 2 new files and 28 replacements to `main`, requires each old text to occur exactly once, and gets the 8 tested files byte for byte.
- **Every step leaves the app building.** The trees after Steps 2, 3, 4 and 5 each pass lint and the production build ("Prerendered 55 static routes.").
- **Green on the full tree,** on a throwaway Supabase stack on Ralph (`tripb`, ports 5531x): `trip-route-check` 17 of 17; trip-links 13, trip 11, suggest 12, name-search 14, `seo-check 22` 31, help 7, header 7, saved 7, state 8, map 6, scroll 5; the console check (16 page loads, no console errors). The built app holds neither `ORS_API_KEY` nor the provider's address.
- **34 break tests, each alone, each with its own build; all 34 stopped,** by the cases meant to catch them. Among them: a late answer or failure for an older order (5); the old route left up while a stop or the start is being saved (5, 7, 8); asking during a save, or during the slower of two (6); the route dropped for a date (7); credit or marker left behind (7); asking after leaving, also when a save ends later (12), for too long (10) or without pausing (10); a route for other stops accepted (11); a change in another tab not read (11); legs without the stop they're measured from (3); latitude and longitude swapped (1); "about" missing (2); the map cutting off the route (2, 13) or moving an open stop (15); the map removed mid-zoom (17); more than the trip's id sent (14).
- **The breaks themselves found holes only in the check.** Cases 5, 6, 8, 9, 10, 11, 15 and 16 were added or widened because of them or on the way there: two overlapping saves, a late failure, giving up after 15 seconds, a start cleared in another tab, a failed reorder, no connection, an open stop, and short drives.
- **Plan-adversary, Codex, round 1** (`docs/superpowers/reviews/2026-12-29-task26-plan-adversary-r1.md`): 0 High, 2 Med, both fixed. The old route stayed up until a start point save had finished: now it goes as the save begins (case 7, with a slow save and a failed one). Case 14 read only some requests: now it reads all of them. No second round: no High was open.
- **Codex code review** of the built page and the checks: one warning, fixed. Leaving while the trip itself was still loading asked for a route afterwards. The test is now in `askRoute`, which every question goes through (case 12).
- **Two more faults found while fixing those, both fixed:** a stop change still being saved when the camper left the page asked for a route afterwards (case 12), and leaving mid-zoom logged a Leaflet error (case 17).
- **A real fault found earlier, from a screenshot:** a route that arrived while the map was still zooming left the start area off the map. `fitToRoute` waits for `zoomend` (case 13 failed before, passes after).
- **Five older checks changed in this PR** because they open a trip page, which now asks for a route: each answers `trip-route` itself. `trip-check` also expects the new note about the start point.
- **Not tested here (so named):** the real provider and the real function from the page (the live route check, then Lisa on the preview before the merge); the 30-second timeout in `TripRouteService`; an iPhone.
- **No SQL in this plan,** so `adversary-sql-check.sh` wasn't needed. The database and function were tested in PR #95 (527 pgTAP, 123 Deno and 57 end-to-end checks).
