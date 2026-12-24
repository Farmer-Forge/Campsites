## Task 2, call 1
- Step 1: generated the Angular 22 workspace in /tmp/scaffold, copied angular.json, package.json(+lock), tsconfigs, .editorconfig, .prettierrc, public/, src/ into the repo; appended Angular entries to .gitignore (kept existing lines). Generator added no test target or test deps; removed the unused "test" npm script. Verified git status shows only the listed files and .gitignore; nothing under supabase/ or ralphloop/ changed. Scaffold app.html is the generator placeholder (to be replaced later).

## Task 2, call 2
- Step 2: installed the runtime and dev dependencies exactly as listed. `npx ng build` succeeds; all @angular/* packages are major 22. npm audit reports 2 vulnerabilities (1 low, 1 high), not addressed (out of scope).

## Task 2, call 3
- Step 3: ran `ng add angular-eslint` (added eslint.config.js, lint target in angular.json, devDeps). Set .prettierrc printWidth to 120 (kept singleQuote and the existing html/angular parser override). Added npm script "lint"; "build" already existed. `npx ng lint` passes with no errors.

## Task 2, call 4
- Step 4: configured angular.json (leaflet png assets, leaflet/markercluster/styles.scss styles in order, development fileReplacements to environment.local.ts, optimization off, sourceMap on). Project name, prefix, SCSS, budgets and defaults were already right. `ng build` (production) and `ng lint` pass. The development build needs environment.ts/environment.local.ts (Step 5; local is gitignored, so dev builds only work where it exists).

## Task 2, call 5
- Step 5: wrote src/environments/environment.ts exactly as given and environment.local.ts from the worker's SUPABASE_URL/SUPABASE_ANON_KEY. Verified `git status --short -uall` lists only environment.ts (not the local file) and `git check-ignore` prints the local path. `ng lint` and `ng build` pass.

## Task 2, call 6
- Step 6: rewrote src/index.html (title "Campsite Finder", Google Fonts preconnects and stylesheet, rest as the generator had it). `ng lint` and `ng build` pass.

## Task 2, call 7
- Step 7: wrote src/styles.scss verbatim from the step (524 lines, no code fences). `ng lint` and `ng build` pass.

## Task 2, call 8
- Step 8: wrote user.model.ts, supabase.service.ts (client, readonly session signal, ready, isAuthenticated, onSignOut, signOut, resets also run on SIGNED_OUT) and user.service.ts (profile signal, loadProfile reads own users row, resets on sign-out). `ng lint` and `ng build` pass.

## Task 2, call 9
- Step 9: wrote src/app/core/guards/auth.guard.ts and admin.guard.ts (both await supabase.ready; admin loads the profile if null, non-admin goes to /). `ng lint` and `ng build` pass.

## Task 2, call 10
- Step 10: wrote app.config.ts (zone change detection, router, async animations, PrimeNG Aura + license); main.ts already matched. The Angular 22 scaffold is zoneless and had no zone.js, so "keep the default zone.js polyfill" had nothing to keep: installed zone.js and added `"polyfills": ["zone.js"]` to the build options in angular.json. `ng lint` and `ng build` pass.

## Task 2, call 11
- Step 11: wrote app.ts (injects SupabaseService/UserService; effect loads the profile when session() is non-null), app.html (nav per step; Account/Admin/Sign out when signed in, Sign in otherwise) and app.scss verbatim. Links: /favorites, /trips, /about, /account, /admin, /login. `ng lint` and `ng build` pass (bundle budget warning only, pre-existing). No raw colors in app.html/app.ts; button uses rt-btn classes that exist in styles.scss.

## Task 2, call 12
- Step 12: wrote app.routes.ts (all lazy; guards on favorites/trips/trips/:id/account/admin; placeholders for Finder and auth routes; about; `**` → 404), features/placeholder ("Coming soon"), features/not-found, features/about (html/ts/scss verbatim). `ng lint` and `ng build` pass (bundle budget warning pre-existing).

## Task 2, call 13
- Step 13: `ng lint` and `ng build` clean, dist index.html exists. Served on 4201: `/` and `/about` both return index with one `<app-root`. Server stopped. environment.ts has no supabase.co or key. Re-read spec 2: routes, guards, session, nav and changes #1, #3, #4, #5 are in place. Gaps: none (no theme in the profile, by design: no dark mode). Only the Account/Admin pages and auth pages are placeholders for later tasks.

## Task 2, call 14
- Step 14: worktree clean; git commit would have nothing to commit. Confirmed the step files (package.json, angular.json, eslint.config.js, src/...) appear in `git log main..HEAD --stat` via checkpoint commits. Step treated as done.

TASK 2 COMPLETE

## Task 3, call 1
- Step 1: wrote src/app/features/auth/auth.scss verbatim from the step (68 lines). `ng lint` passes.

## Task 3, call 2
- Step 2: wrote features/auth/login.component.{ts,html} (not routed yet; Step 5 does routes). Sign in per spec 4 with ?reset=done notice, suspension check (read failure → friendly message + signOut via SupabaseService), safe returnUrl. `ng lint` and `ng build` pass; no raw colors.

## Task 3, call 3
- Step 3: wrote signup.component.{ts,html} (not routed yet). Display name trimmed; button disabled while submitting or any field empty/blank name; session returned → `/`, else "Check your email to verify your account." replaces the form. `ng lint` and `ng build` pass.

## Task 3, call 4
- Step 4: wrote forgot-password.component.{ts,html} and reset-password.component.{ts,html} (not routed yet) with the spec's exact texts. Forgot shows the same notice on any success and only a request error otherwise. Reset awaits `ready`, then has checking/invalid/suspended/ready states; suspended or failed read signs out via `SupabaseService.signOut()`; save checks the passwords match, calls `updateUser`, signs out via the service, and goes to `/login?reset=done`. `ng lint` and `ng build` pass.

## Task 3, call 5
- Step 5: authGuard/adminGuard now redirect to /login?returnUrl=<state.url>; added guestGuard (awaits ready, signed in → /); login/signup routes use real components with guestGuard, forgot/reset routes use real components. `ng lint` and `ng build` pass.

## Task 3, call 6
- Step 7: worktree clean; nothing to commit. Confirmed the auth files, guards and app.routes.ts appear in `git log main..HEAD --stat` via checkpoint commits. Step treated as done.

TASK 3 COMPLETE

## Task 4, call 1
- Step 1: added updateDisplayName (users row, auth metadata, then profile signal), updatePassword and deleteAccount (delete-account function, then SupabaseService.signOut) to UserService. All throw on error so the page can show messages. `ng lint` and `ng build` pass.

## Task 4, call 2
- Step 2: wrote features/account/account.component.{ts,html} (not routed yet; Step 3). Display name, password and delete cards with spec texts, inline styles verbatim minus theme rules, last-admin hint appended on failed delete when role is admin, no theme. Success lines use rt-notice, errors rt-error. No raw colors; `ng lint` and `ng build` pass.

## Task 4, call 3
- Step 3: account route now lazy-loads AccountComponent with authGuard. `ng lint` and `ng build` pass.

## Task 4, call 4
- Step 4: `ng lint` and `ng build` pass (budget warning pre-existing). grep for "theme" in account and user.service finds nothing. Re-read spec 5: all three cards, exact texts, last-admin hint, no Theme card match.

## Task 4, call 5
- Step 5: worktree clean; nothing to commit. Confirmed the account component and UserService files appear in `git log main..HEAD --stat` via checkpoint commits. Step treated as done.

TASK 4 COMPLETE

## Task 3, call 7
- Step 6: `ng lint` passes and `ng build` succeeds. Pat password login returns an access_token (count 1); Sam `users.suspended` is `t`. Re-read spec 4 and grepped every exact text (headings, buttons, notices, reset states, errors): all present. Gaps: none.

TASK 3 COMPLETE

## Task 5, call 1
- Step 1: added campground.model.ts, trip.model.ts and CampgroundsService (getNearest pages with `.range()` and sends no `result_limit`; getByIds, getParkCodes (paged, distinct, sorted), getParkNames, searchByName with `\`, `%`, `_` escaped). `Coordinates` exported. `ng lint` and `ng build` pass (budget warning pre-existing).

## Task 5, call 2
- Step 2: wrote FavoritesService (signals, loadFavoriteIds, toggleFavorite, updateNote with `.select()` and "No matching favorite to update", onSignOut reset) and TripsService (all spec 7 methods; createTrip deletes the new trip if the stops insert fails; reorderStops calls `reorder_trip_stops`; onSignOut clears `trips`). app.ts session effect also calls `loadFavoriteIds()` (errors swallowed so the effect never throws). `ng lint` and `ng build` pass.

## Task 5, call 3
- Step 3: added `hasLocation(c)` to campground.model.ts and `app-campground-detail-panel` (input `campground`; description via `[innerHTML]`; Reserve only when `reservationUrl` set; Directions hidden when no location, falls back to the Google Maps dir URL). Inline styles verbatim. No raw colors; `ng lint` and `ng build` pass (budget warning pre-existing).

## Task 5, call 4
- Step 4: added shared/ui/favorite-toggle (`app-favorite-toggle`, input `campgroundId`). Renders only when signed in; `rt-icon-btn favorite-button`, heart SVG filled when in `favoriteIds`, title/aria-pressed, `stopPropagation()` on click. It only reads `favoriteIds` (no per-heart load, change #1). Toggle errors are swallowed. `ng lint` and `ng build` pass.

## Task 5, call 5
- Step 5: added shared/ui/add-to-trip (`app-add-to-trip`, input `campgroundId`, output `done`). On init it loads trips and the trips containing the campground; one button per trip (disabled with " (added)"), "New trip name" input + "Create & Add" (or Enter, blank does nothing); the three spec error texts; emits `done` after a successful add/create. Inline styles verbatim. No stopPropagation on the panel (lint forbids a click handler on a div), so the card in Step 6 must stop clicks in the panel from toggling the card. `ng lint` and `ng build` pass.

## Task 5, call 6
- Step 6: added shared/ui/campground-table (`app-campground-table`; inputs campgrounds, selected, showDistance, showNotes, notes, planMode, planSelected; outputs selectedChange, noteChange, planToggle). Plain `rt-scroll-list` with `@for`, `content-visibility: auto` on cards, no CDK virtual scroll; `npm uninstall @angular/cdk-experimental` done. External `selected` expands the card and scrolls it in via `afterNextRender`. Only one add-to-trip panel open at a time (`pickerId` signal); the panel sits outside `.card-main`, so its clicks don't toggle the card. Notes keep a draft while typing and emit on blur (blank → null). No extra :host height rule needed. Step 7 must add the `openPickerFor` input (set `pickerId`) to this component. `ng lint`, `ng build` and `ngc --noEmit` pass.

## Task 5, call 7
- Step 7: added shared/ui/campground-map (`app-campground-map`; inputs campgrounds, selectedId, ordered, searchLocation, allowLocationPick; outputs viewDetails, addToTrip, locationPick) with the verbatim scss. Cluster uses `chunkedLoading`; popups are plain DOM ("View details ▸", and "Add to trip…" only when signed in); right-click (`contextmenu`) pick popup with "Search from here"; no-location campgrounds get no marker/route point and keep stop numbers from the full list; marker click and selection use max(12, current zoom) plus `zoomToShowLayer`. Added `openPickerFor` input to `app-campground-table`. `ng lint`, `ng build` and `ngc --noEmit` pass (map isn't imported by any page yet, so it isn't in the bundle). Not exercised in a browser.

## Task 5, call 8
- Step 8: `ng lint` passes; `ng build` succeeds (initial-bundle budget warning only, no error). Paging check prints 1000. grep for cdk-virtual/scrollToIndex/cdk-experimental finds nothing; `contextmenu` found in campground-map.component.ts:93. Re-read spec 3 Changes #1–#4 against the implementation: all covered.

## Task 5, call 9
- Step 9: worktree clean; nothing to commit. Confirmed the services, models and shared components appear in `git log main..HEAD --stat` via checkpoint commits. Step treated as done.

TASK 5 COMPLETE

## Task 6, call 1
- Step 1: added GeolocationService (10s timeout, spec 3's exact messages, unknown codes fall back to the "could not be determined" text; `checkPermissionState` returns 'unsupported' on a throw) and FinderStateService (memory first, then `sessionStorage['campsite-finder.finder']`, spec 3 validation, storage errors swallowed). `ng lint` and `ng build` pass (budget warning pre-existing).
- Note: Step 2 was already ticked in task.md, but `src/app/features/finder/` doesn't exist yet, so no Finder logic is in the tree. Step 3 should create finder.component.ts with the Step 2 logic (constants, `loading`/`updating`, Where picker, Reset filters) along with the template.

## Task 6, call 2
- Step 3: Step 2's logic was missing from the tree (see call 1 note), so I wrote it together with the template: `features/finder/finder.component.ts` + `.html` (no `styleUrl` yet; Step 4 adds `finder.component.scss` and must add `styleUrl: './finder.component.scss'`). Logic: constants, first-load-only `loading` and `updating` signals, single grouped Where multiselect (region group header is a button via the `#group` template that toggles the region's states), Park multiselect with the NPS-only `rt-notice`, radius segmented control, Reset filters (disabled at starting values, one search from the current location), saved-state restore on open, request counter so stale responses are ignored. The manual panel is one `ng-template` (no `@if`); the map tip uses `[hidden]` on its context value. `addToTrip` sets selection and `openPickerFor`. `ng lint`, `ng build` and `ngc --noEmit` pass; no raw colors. Not yet routed (Step 5), so not exercised in a browser.

## Task 6, call 3
- Step 4: wrote `finder.component.scss` verbatim from task.md (134 lines) and added `styleUrl: './finder.component.scss'` to finder.component.ts. `ng lint` and `ng build` pass (budget warning pre-existing; the Finder isn't routed yet, Step 5).

## Task 6, call 4
- Step 5: `app.routes.ts` `''` now lazy-loads `FinderComponent` (placeholder still used by other routes). `ng lint` and `ng build` pass (leaflet.markercluster non-ESM warning only).

## Task 6, call 5
- Step 6: `ng lint` passes; `ng build` succeeds (leaflet.markercluster non-ESM warning only). Re-read spec 3 against the code: every exact text found (4 location messages + unsupported in geolocation.service.ts; blocked help, "Finding campgrounds near you...", manual panel labels/help/tip, "Search this location", "Use my device location", "Change location", "nearest first" in the template; "Unable to load nearby campgrounds." in finder.component.ts). Region/State labels ("All regions" etc.) are absent by design: change #7 replaces them with one "Where" picker ("All states"/"{n} states"). No gaps. Not exercised in a browser.

## Task 6, call 6
- Step 7: worktree clean; Finder files (features/finder, geolocation and finder-state services, route) appear in `git log main..HEAD --stat` via checkpoint commits. Treated as done.

TASK 6 COMPLETE

## Task 7, call 1
- Step 1: created `features/favorites/favorites.component.ts` + `.html` (styles verbatim, inline). Favorites shown = loaded campgrounds filtered by `favoriteIds` (change #1); empty text, load error + "Try again", note error, plan mode with tick order, Save Trip → `/trips/{id}`. `ng lint` and `ng build` pass; no raw colors; not exercised in a browser.
- Note: Step 2 was ticked but `fitToCampgrounds` was missing from the map, so I added it (input; `fitBounds` with 32px padding when true, as in ordered mode). I also routed `favorites` to the component (Step 3's work) in `app.routes.ts`; Step 3 only needs checking.

## Task 7, call 2
- Step 3: checked `app.routes.ts`: `favorites` lazy-loads `FavoritesComponent` with `authGuard` (added in call 1). Nothing more to change.

## Task 7, call 3
- Step 4: `ng lint` and `ng build` pass (leaflet.markercluster non-ESM warning only). Re-read spec 6 Favorites and changes #1–#4 against the component: header/Plan a trip button, planner hint/name/Save Trip/error, load error + Try again, "Tap the heart" empty text, note error above list, `fitToCampgrounds` on the map, route with authGuard. No gaps. Not exercised in a browser.

## Task 7, call 4
- Step 5: worktree clean; favorites files appear in `git log main..HEAD --stat` via checkpoint commits. Treated as done.

TASK 7 COMPLETE

## Task 8, call 1
- Step 1: added `TripsService.loadAllStops(tripIds)`: one `trip_stops` select (`in trip_id`, `order by position`), one `getByIds` for the distinct campgrounds; returns a Map with an entry (possibly empty) per trip id. `ng lint` and `ng build` pass.
- Note: Step 2 is ticked but `src/app/features/trips/` doesn't exist, so the Trips list component isn't in the tree. Step 3 (or a later call) must create `trips-list.component.ts/.html` with Step 2's structure and styles, as happened in Tasks 6 and 7.

## Task 8, call 2
- Step 3: created `features/trips/trips-list.component.ts/.html` (missing from call 1's Step 2: postcards, inline delete confirmation, load error + Try again, delete error) and `trip-detail.component.ts/.html` (not found vs load error, ordered map, rename with Cancel, inline delete confirm, optimistic move via `reorderStops` with re-read on failure, remove, add from favorites not in the trip). Styles verbatim, inline.
- Also routed `trips` and `trips/:id` to the real components with `authGuard` in `app.routes.ts` (Step 4's work), so ticked Step 4 too. `ng lint` and `ng build` pass; no `confirm(` in src/app. Not exercised in a browser.

## Task 8, call 3
- Step 5: `ng lint` and `ng build` pass (leaflet.markercluster non-ESM warning only); `grep "confirm("` in src/app finds nothing. Re-read spec 7 and changes #3, #5–#8, #10 against trips-list and trip-detail: all texts, inline delete confirmation, rename Cancel, reorder via `reorderStops`, load error + Try again present. Not exercised in a browser.

## Task 8, call 4
- Step 6: worktree clean; trips list and detail components, `trips.service.ts` and routes appear in `git log main..HEAD --stat` via checkpoint commits. Treated as done.

TASK 8 COMPLETE

## Task 9, call 1
- Step 1: created `admin-user.model.ts`, `campground-attribute.model.ts`, and `admin-users.service.ts`, `admin-stats.service.ts`, `campground-attributes.service.ts`. Edge functions go through one private `invoke` helper (FunctionsHttpError → `Error(await error.context.text() || error.message)`). Users sort newest first and update in place after each change. `ng lint` and `ng build` pass. Not exercised against the database.
- Note: Step 2 is ticked but `features/admin/` doesn't exist, and Step 3 (route → AdminComponent) is unchecked: the admin route is still a placeholder. A later call must create `admin.component.ts/.html` (Step 2's structure and styles, spec 8 changes #1–#4, including the `%`/`_` escape in the campground search) before Step 3.

## Task 9, call 2
- Step 3: created `features/admin/admin.component.ts/.html` (stats pills, role=tab Users / Campground Attributes, invite form, users table with "You" row, role select, suspend, edit, inline delete confirm, attributes autocomplete + table + add row; styles verbatim inline; plain-English errors for "last admin" / "not authorized"; stats refresh after delete; search uses `CampgroundsService.searchByName`, which escapes `%`/`_`). Routed `admin` → `AdminComponent` with `adminGuard` and removed the placeholder helper from `app.routes.ts`. `ng lint` and `ng build` pass; no raw colors. Not exercised in a browser.
- Note: `features/placeholder/` still exists on disk; Step 4 says to delete it (it's ticked already, so check that in the next call).

## Task 10, call 1 — ended without completing a step (worker failed, exit code 0) at 2026-11-15 02:17 UTC

## Task 10, call 2
- Step 1: red check ran first (FAIL 1–4, PASS 5, exit 1). Then made the five edits in `campground-table.component.ts` only (MAX_SCROLL_PASSES, scrollRun/clickedId, second effect, toggleCard, revealCard/scrollCardToTop/scrollAreaOf). Verified: `ng lint` clean, production build OK, `scroll-check.mjs` PASSED 5 of 5, `app-check.sh` passed.

## Task 10, call 3
- Step 2: verified. `ng lint` clean, production build OK, `scroll-check.mjs` PASSED 5 of 5 (exit 0), one `scrollIntoView(`, all five marker strings found once, only `campground-table.component.ts` changed besides task.md/activity.md, `app-check.sh` ends "CONSOLE CHECK PASSED". Spec 3 change #12 re-read against the code: consistent.

## Task 10, call 4
- Step 3: Commit. Nothing left to commit; `campground-table.component.ts` is in checkpoint 53762f4 (`git log main..HEAD --stat`). Step treated as done.

TASK 10 COMPLETE

## Task 10, ratify
What I ran (the task's Step 2, as written, on this branch):
- npx ng lint: "All files pass linting."
- npx ng build --configuration production,local: "Application bundle generation complete", no errors.
- node ralphloop/scroll-check.mjs dist/campsite-finder/browser: PASS 1-5, "SCROLL CHECK PASSED: 5 of 5.", exit 0.
  - Cases 1-3 land at offBy 0.
  - At 1400px the scroller is the list, and main and the page stay at 0.
  - At 390px the scroller is main.app-main, and the page stays at 0.
  - Case 4 (the last card) ends at the end of the list with the card fully in view.
  - Case 5 (a click in the list) moves the list 28px, the same as main.
- grep: scrollIntoView( appears once, and each of the five required strings appears once.
- git diff against the merge base, without task.md and activity.md: only campground-table.component.ts.
- bash ralphloop/app-check.sh: ends with "CONSOLE CHECK PASSED: 15 page loads, no console errors."

What I checked by reading the code:
- The component diff matches Step 1's five code blocks line for line. Nothing else in the file changed: no template or style changes, and content-visibility and contain-intrinsic-size are untouched.
- Review focus 1 (a one-shot scroll passing for the fix): it isn't one. The code makes repeated correction passes, finds the right scroller, and keeps a separate path for clicks in the list.
- Review focus 2 (scrolling the wrong element): scrollAreaOf walks up from the list to the nearest element that can scroll, and the 390px case confirms that's main.
- Review focus 3 (more than one file): ralphloop/scroll-check.mjs is unchanged from main. Nothing under supabase/, vercel.json, scripts/ or src/environments/ changed. No new tests, and no console output silenced.
- The scroll-run counter stops an older selection's passes when a newer one starts. Both users of the component (Finder and Favorites) bind [selected], so a click in the list always comes back through the effect, which clears clickedId. It can't be left set.
- The task touches no database code or access rules. I made no database calls and changed nothing in the database or the repo, apart from the gitignored environment.local.ts and dist/ that app-check writes anyway.

Worth a look by hand: the plan's own note says a busy map (still zooming while the passes run) wasn't re-probed with the two-calm-passes stop rule. It's on the QC list.
RATIFIED: Task 10

## Task 11, call 1
- Step 1: red check ran as expected (FAIL 1–6, PASS 7, exit 1). Then edited src/styles.scss (tokens, `--rt-teal-deep`, Archivo, four color-mix lines) and src/index.html (title, font link).
- Verified: ng lint passes; production build OK; header-check now PASS 6 and 7, with 1–5 still failing (Steps 2–3 cover the header and titles); app-check.sh console check passed.
- Note: no python in the worker; use node for scripted edits.

## Task 11, call 2
- Step 2: replaced app.html and app.scss with the plan's blocks (extracted by script from task.md, so verbatim). Verified: ng lint passes; production build OK; header-check now PASS 2, 4, 5, 6, 7; FAIL 1 (titles) and 3 (About page's "Campsite Finder") remain for Step 3; app-check.sh console check passed.

## Task 11, call 3
- Step 3: created brand-title.strategy.ts, wired TitleStrategy in app.config.ts, replaced app.routes.ts (titles on all routes but Finder), changed About eyebrow. Code extracted by script from task.md.
- Verified: ng lint clean; app-check.sh console check passed; header-check PASSED 7 of 7.

## Task 11, call 4
- Step 4: ran every check as written. ng lint clean; production build OK; header-check PASSED 7 of 7 (exit 0); colour greps as expected (no matches in app files; only the blue marker's rgba/hex in styles.scss); no "campsite finder|work sans|--fo-" in src/; badge sha256 unchanged; the diff lists exactly the eight expected files; git status clean; app-check.sh ends "CONSOLE CHECK PASSED: 15 page loads".
- Style self-check: shell-only change, tokens used throughout, no one-off colors.

## Task 11, call 5
- Step 5: Commit. The step's files (styles.scss, index.html, app.html, app.scss, app.config.ts, app.routes.ts, brand-title.strategy.ts, about.component.html) are already in the checkpoint commits (`git log main..HEAD --stat`), and `git status` is clean, so there was nothing to commit. Treated as done.
TASK 11 COMPLETE

## Task 11, ratify
What I ran (on this branch's final state):
- Step 4, word for word: `ng lint` (All files pass linting), `ng build -c production,local` (it built; the only warning is the existing leaflet.markercluster CommonJS one), `header-check.mjs`: PASS 1-7, "HEADER CHECK PASSED: 7 of 7.", exit 0. Hex/rgb grep on the shell files: no matches. The 'campsite finder|work sans|--fo-' grep on src/: no matches. styles.scss rgba(): one line only, rgba(37, 99, 235, 0.4). Hex outside :root: the three current-location marker lines only (two #2563eb, one #fff). Badge sha256 409eb7e5…d584, unchanged. The whole-tree diff against the merge base lists exactly the eight planned files. git status shows only the activity.md placeholder. `bash ralphloop/app-check.sh` ends with "CONSOLE CHECK PASSED: 15 page loads, no console errors."
- Verbatim check: I pulled every code block out of task-section.md with a script and diffed each against the repo. app.html, app.scss, brand-title.strategy.ts, app.routes.ts and the styles.scss :root block all match exactly. The edits to index.html, app.config.ts, about.component.html and the four color-mix lines in styles.scss are exactly the ones the plan lists, and nothing else in those files changed.
- What I tried to break:
  - Behavior or route drift: with the `title:` lines removed, app.routes.ts is identical to main's, so guards, paths and lazy loads are unchanged. In app.html only the brand link and the section label changed; the nav links, the session/admin conditionals and Sign out are unchanged.
  - Contrast, tap size, fit and tokens (review focus 1-3): header-check cases 4-7 pass on the production build.
  - Scope (review focus 4): no changes under supabase/, vercel.json, scripts/ or config.toml. environment.ts is still empty, environment.local.ts isn't tracked, no spec files, no new features, no private details.
  - task.md: the diff only ticks Task 11's five boxes.
- Not run: Step 1's red check. src/ already differs from main, so the plan itself says to skip it. The plan's own notes record that main's build fails cases 1-6.
- For the person merging: the QC items are visual (Archivo body text, the warmer cream, the deeper red, phone wrapping). Check them in the browser as listed.
- Cleanup: I rewrote the gitignored environment.local.ts from $SUPABASE_URL/$SUPABASE_ANON_KEY and rebuilt dist/ (both gitignored). I wrote nothing to the database and changed nothing in the repo.
RATIFIED: Task 11

## Task 12, call 1
- Step 1: red check run first (src matched main): FAIL 1-5, PASS 6, "MAP CHECK FAILED: 5 of 6.", exit 1, as expected. Created map-size.service.ts verbatim from the plan.
- Verified: ng lint clean; app-check.sh console check passed (15 page loads).

## Task 12, call 2
- Step 2: replaced campground-map.component.ts with the plan's block and made the four styles.scss edits and the app.scss insert (all extracted by script from task.md, so verbatim).
- Verified: ng lint passes; production build OK; app-check.sh ends "CONSOLE CHECK PASSED: 15 page loads". The pages don't bind the layout class until Step 3, so map-check isn't expected to pass yet.

## Task 12, call 3
- Step 3: in Finder, Favorites and Trip detail, bound `[class.rt-map-layout--max]="mapSize.maximized()"` on the layout div, added the MapSizeService import and `mapSize` field, and made Finder's `viewDetails` call `mapSize.reduce()` first (scripted edit).
- Verified: ng lint clean; app-check.sh "CONSOLE CHECK PASSED: 15 page loads"; map-check.mjs PASSED 6 of 6 (exit 0).

## Task 12, call 4
- Step 4 (Verify): ng lint clean; production build OK; map-check 6 of 6, scroll-check 5 of 5, header-check 7 of 7 (all exit 0); colour greps as expected (none, 1, 3); the ten-file diff list matches; no uncommitted app files; app-check.sh "CONSOLE CHECK PASSED: 15 page loads". No new code, so the style self-check is unchanged from Step 3.

## Task 12, call 5
- Step 5 (Commit): checkpoint commits already hold all ten files (confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 12 COMPLETE

## Task 12, ratify
What I ran: every Step 4 check, exactly as written. `npx ng lint` passed ("All files pass linting."). `ng build -c production,local` succeeded with no errors. `map-check.mjs` passed 6 of 6, `scroll-check.mjs` 5 of 5 and `header-check.mjs` 7 of 7. The color greps gave: no matches and grep exit 1 on the three files, 1 `rgba()` in styles.scss, and 3 hex values outside `--rt-` tokens. The merge-base `git diff --name-only` (task.md and activity.md excluded) listed exactly the ten planned files. `git status --porcelain` showed nothing beyond the read-only activity.md, which was already marked modified at the start. `bash ralphloop/app-check.sh` ended "CONSOLE CHECK PASSED: 15 page loads, no console errors." The committed environment.ts is still empty. I didn't rerun Step 1's red check: `src/` no longer matches main, so the plan says to skip it.

Diff review: I extracted the plan's verbatim code from the task section and diffed it against the files. campground-map.component.ts and map-size.service.ts are identical to the plan. The styles.scss edits (four), the app.scss block, the three `[class.rt-map-layout--max]` bindings, the three `inject(MapSizeService)` lines and Finder's `reduce()` in `viewDetails()` all match the plan's wording. The only change to task.md is the five ticked step boxes. Nothing under supabase/, and no change to vercel.json, scripts/ or config.toml. No tests or check scripts were touched. No catch blocks were emptied beyond the plan's two sessionStorage guards, which the plan gives verbatim. No private details. Nothing beyond spec 3 change #13.

What I tried to break: I wrote my own Playwright probe (scratch under /tmp, its own serveSpa, closed afterwards) against the production build, signed in as pat at 390px.
- Trip detail: maximizing took the map frame from 380 to 590px inside the 622px `.app-main`. Nothing scrolled sideways, `.rt-side` was hidden, and the tooltip changed to "Show list".
- Favorites in the same tab opened already maximized (the setting is remembered), and reducing it there worked.
- With the setting still on, I visited /about, /account and /trips. On each, `.app-main` had `container-type: normal` and the full 622px height, and content rendered (/account still scrolls: scrollHeight 685). So size containment doesn't leak to pages without a map.
- On the Finder, I went from 390px to 1280px and then pressed Enter on the focused switch. The list hid, sessionStorage held '1', and the URL didn't change (no '#' navigation).
- The probe saw no console errors.
All writes were browser-side only (sessionStorage). Nothing was written to the database.

For the person merging: as spec 3 accepts (D9), maximizing also hides each page's title row (Rename/Delete on a trip, "Plan a trip" on Favorites), since those live in `.rt-side`. Worth a look in QC on a phone, together with the scroll into view.

RATIFIED: Task 12

## Task 13, call 1
- Step 1: red check run first (src matched main): FAIL 1-7, PASS 8, "STATE CHECK FAILED: 7 of 8.", exit 1, as expected. Added `retired: boolean` to the Campground model and `retired: row.retired === true` in `toCampground`.
- Verified: ng lint clean; production build OK; app-check.sh "CONSOLE CHECK PASSED: 15 page loads".

## Task 13, call 2
- Step 2: added `agenciesVersion?` to FinderSnapshot; in finder.component.ts added STATE to AGENCIES, AGENCIES_VERSION = 2, the upgrade of older saved snapshots in ngOnInit, and saving agenciesVersion. (Scripted with node; no python here. The first app-check run hit transient ERR_NETWORK_CHANGED errors before edits applied; the rerun passed.)
- Verified: ng lint clean; app-check.sh "CONSOLE CHECK PASSED: 15 page loads".

## Task 13, call 3
- Step 3: scripted edits (exact-match, each applied once): "No longer listed" tag, disabled + `plusTitle` on the add-to-trip and plan-check buttons in the table; OSM attribution link and `!c.retired` guard on the popup's add button in the map; "Visit website" for STATE in the detail panel; `.rt-icon-btn` disabled style in styles.scss.
- Verified: ng lint clean; app-check.sh "CONSOLE CHECK PASSED: 15 page loads".

## Task 13, call 4
- Step 4: trip-detail `addable` now skips retired favorites; "No longer listed" tag on retired stops in trip-detail.html; OpenStreetMap credit section on About (+ `.credits` padding-top: 0 in the scss). Scripted exact-match edits.
- Verified: ng lint run; app-check.sh "CONSOLE CHECK PASSED: 15 page loads".

## Task 13, call 5
- Step 5 (Verify): ng lint clean; production build OK; state-check 8 of 8, map-check 6 of 6, scroll-check 5 of 5, header-check 7 of 7 (all exit 0); colour greps 1 and 3 as expected; the twelve-file diff list matches; no uncommitted app files; app-check.sh "CONSOLE CHECK PASSED: 15 page loads". No new code, so the style self-check is unchanged from Steps 3–4.

## Task 13, call 6
- Step 6 (Commit): checkpoint commits already hold all twelve files (confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 13 COMPLETE

## Task 13, ratify
What I ran: `bash ralphloop/app-check.sh` (lint "All files pass linting.", the production build with only the existing budget and leaflet ESM warnings and no Sass deprecation warnings, CONSOLE CHECK PASSED: 15 page loads). Then Step 5's checks on that build. `state-check.mjs` first exited 2 (ERROR: only net::ERR_NETWORK_CHANGED on case 6). The step allows one rerun, and the rerun passed all 8 (exit 0). `map-check.mjs` passed 6 of 6, `scroll-check.mjs` 5 of 5 and `header-check.mjs` 7 of 7. The styles.scss colour counts are 1 rgba() and 3 hex outside :root, as before. The whole-tree diff against the merge base lists exactly the twelve planned files, and `git status --porcelain` is empty apart from the read-only activity.md, which was already modified when I started. I didn't read the activity log.

Diff review: every change matches Steps 1–4's snippets. The anchors are right, the `aria-label` on the + is kept, `.contact.credits` sits right after `padding: 48px 32px;` as the plan says, and the `.rt-icon-btn` hover and disabled rules are as written. In ralphloop/task.md only the six step checkboxes changed. Nothing changed under supabase/, and there are no changes to vercel.json, scripts/, config.toml or environment files. No console.error calls were removed, no catch blocks were emptied, no tests changed, and no private details were added.

What I tried to break: I looked for every way the app can add a stop (addStop, createTrip, app-add-to-trip, the map's addToTrip output, the Favorites plan order).
- The card + (disabled), the plan tick (disabled, so a disabled button's click never fires and planOrder can't get the id), the map popup's "Add to trip…" (dropped for retired) and Trip detail's `addable` (filters retired) are the only ways in from Favorites and Trip detail, and all four are shut.
- Finder rows come from nearest_campgrounds, which leaves out retired ones (`retired` is always false there).
- The Finder's saved snapshot: a missing or old agenciesVersion turns STATE on, and the save always writes 2. A version-2 snapshot with STATE off stays off (state-check case 2).

The database itself doesn't stop a direct REST insert of a retired campground into trip_stops. That's out of this task's scope (no DB changes, `0025`–`0026` are hand-written) and isn't a task defect.

For the person merging: the `state-check` network blip was a rerun-once case, not a failure. The QC list's after-rollout performance line can't be judged on the dev seed.

RATIFIED: Task 13

## Task 15, call 1
- Step 1: red check first run gave FAIL 1–5, PASS 6–7, "HELP CHECK FAILED: 5 of 7", exit 1, as expected. Created the Help component (.ts, .html, .scss) from the plan's snippets and added the `help` route before `**`.
- Verified: app-check.sh "CONSOLE CHECK PASSED: 16 page loads"; help-check now passes 2, 3, 4, 6, 7; 1 and 5 still fail (header "?" and About link are Step 2).

## Task 15, call 2
- Step 2: added the header "?" (`a.nav-pill.nav-help`) in app.html, `.nav-help` and the <1300px pill-tightening media block in app.scss, the `RouterLink` import and "How to use Campsites" section on About (+ `&.help-link` in its scss). Scripted exact-match edits, each applied once. No new colours or one-off styles.
- Verified: app-check.sh "CONSOLE CHECK PASSED: 16 page loads"; help-check.mjs "HELP CHECK PASSED: all 7" (exit 0).

## Task 15, call 3
- Step 3 (Verify): ng lint clean; production build OK; help-check 7 of 7, header-check 7 of 7, saved-check 7 of 7, state-check 8 of 8, map-check 6 of 6, scroll-check 5 of 5 (all exit 0); styles.scss rgba count 1; no hex in help.component.scss or app.scss (grep exit 1); the diff lists exactly the nine planned files; no uncommitted app files; app-check.sh "CONSOLE CHECK PASSED: 16 page loads". Style self-check unchanged from Steps 1–2 (no new patterns, tokens only).

## Task 15, call 4
- Step 4 (Commit): checkpoint commits already hold all nine files (confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 15 COMPLETE

## Task 15, ratify
What I ran: the Step 3 checks on this branch's final state. `bash ralphloop/app-check.sh` passed: lint, the production build, and CONSOLE CHECK PASSED with 16 page loads, /help included. On that production build: help-check 7/7 (exit 0), header-check 7/7, saved-check 7/7, state-check 8/8, map-check 6/6 and scroll-check 5/5, each exit 0. The colour checks passed too: `grep -cE 'rgba?\(' src/styles.scss` gives 1, and there are no hex values in help.component.scss or app.scss (grep exit 1). I didn't re-run the Step 1 red check, because src/ already differs from main. The plan records that main's build fails cases 1-5.

Scope and contract: `git diff --name-only main..HEAD`, leaving out activity.md, lists exactly the nine planned files plus ralphloop/task.md. The task.md changes are only the four Step checkboxes. Nothing changed under supabase/, vercel.json, scripts/, config.toml or src/environments/. No env file or test was added or changed. `git status` is clean apart from the read-only activity.md placeholder. I checked all nine source files and ralphloop/help-check.mjs against the sha256 prefixes in the plan's Self-Review Notes. Every one matches byte for byte (796d544b8baf, 8a6036fa4d4a, 62417a2cb218, 53bf156b821d, 33fd8ab7c69b, d7d063a477bd, 46f6a49eec64, da6d8054e021, f88bd629fa24, c234b0ad619a). So the code is the reference Shawn's architect tested, and the loop's check script wasn't edited. The route `help` (title "Help") sits right before `**`.

What I tried to break: this task adds no data access and no guards, so the user-role attacks don't apply. /help is a public page of static text. The jump code only uses querySelector for ids on the fixed SECTIONS list (or "top"), so a made-up URL hash can't inject a selector. No console error is hidden: the diff adds no catch block and no console override. The added features are only those spec 2 change #7 and spec 9 Help ask for. I found no defect.

For the person merging: a merge to main deploys to production (the task says doloop only). Do the QC list in the browser, especially following two or three how-tos word for word on the Finder.
RATIFIED: Task 15

## Task 16, call 1
- Step 1: red check gave FAIL 1–3, PASS 20, exit 1 as expected. Installed @angular/ssr/platform-server/router (package.json diff as planned), added server entry, server config, server routes, platform guards in SupabaseService and Finder, and @defer around the map. angular.json's indentation differs from the plan snippet, so I matched the real file. No python on the worker, so edits were scripted in node.
- Verified: build prints "Prerendered 3 static routes."; all four html files exist; app-check.sh "CONSOLE CHECK PASSED: 16 page loads".

## Task 16, call 2
- Step 2: added core/seo.ts, rewrote BrandTitleStrategy (public tags for routes with data.seo, noindex otherwise), added HOME/ABOUT/HELP_SEO route data, and replaced vercel.json with the plan's exact content.
- Verified: app-check.sh passes (lint, production build, CONSOLE CHECK PASSED 16 page loads).

## Task 16, call 3
- Step 3 (Verify): ng lint clean; production build OK with "Prerendered 3 static routes."; seo-check 16 passed all 4, header-check 7/7, help-check 7/7, saved-check 7/7, state-check 8/8, map-check 6/6, scroll-check 5/5 (all exit 0); the three prerendered/shell files exist; the diff lists exactly the 13 planned files; no uncommitted app files; app-check.sh "CONSOLE CHECK PASSED: 16 page loads".

RESTORED: Task 16, call 3 changed 3 line(s) of task.md outside its own section; they were put back.

## Task 16, call 4
- Step 4 (Commit): checkpoint commits already hold all 13 planned files (confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 16 COMPLETE

RESTORED: Task 16, call 4 changed 3 line(s) of task.md outside its own section; they were put back.

## Task 16, ratify
What I ran (Step 3, as written): ng lint ("All files pass linting."); rm -rf dist + ng build -c production,local ("Prerendered 3 static routes.", only the expected budget (825 kB) and leaflet ESM warnings); seo-check 16 (PASS 1, 2, 3, 20, "PASSED: all 4", exit 0); header-check 7/7; help-check 7/7; saved-check 7/7; state-check 8/8; map-check 6/6; scroll-check 5/5 (all exit 0); the three build files exist; app-check.sh exit 0, "CONSOLE CHECK PASSED: 16 page loads". The whole-tree diff from main lists exactly the 13 allowed files plus ralphloop/task.md, where only Task 16's four checkboxes were ticked. git status was clean apart from the pre-existing activity.md mark. I didn't read the activity log.

Diff review: every new and changed source file matches the plan's code word for word (seo.ts, brand-title.strategy.ts, app.routes.ts SEO data, app.routes.server.ts, app.config.server.ts, main.server.ts, supabase.service.ts guard, finder isBrowser guard and @defer map, the angular.json server/outputMode lines). I pulled vercel.json's content out of the plan's Step 2.7 and diffed it against the file: identical, byte for byte. package.json changes only router ^22.2.0 -> ^22.2.3 and adds platform-server ^22.2.3 and ssr ^22.2.4. The lock changes match an npm install of those packages: platform-server, ssr, xhr2, and "dev": true dropped from beasties' tree. No changes to supabase/, scripts/write-env.mjs, config.toml or environment.ts, no committed environment.local.ts, no silenced errors, no test edits.

What I tried to break: in the raw prerendered HTML, / , /about and /help carry their §7 titles and canonicals with no robots tag, and index.csr.html is an empty <app-root> shell. The anon key isn't in any HTML file (it's in the JS bundle, as before). In the production build through serve-spa, which uses vercel.json's routes, signed in as pat: deep-link reloads of /account, /trips/<pat's trip id>, the same with a trailing slash, and /favorites all open with a 200 and their content, with noindex. /admin as pat is redirected to the Finder. /login while signed in goes to the Finder. /trips/x/y gives a 404 with "Page not found" and noindex. /about and / rebuild in the browser to one h1 with the signed-in header, the Finder loads results (4692), and public pages have no robots tag. Admin: /admin and /admin/ open the Admin page. The only console error was the deliberate 404 resource on /trips/x/y. Nothing failed.

For the person merging: the QC items still need the Vercel preview by hand (curl -sI status codes for /no-such-page = 404, and /favorites, /trips/x and /login = 200), because the local checks only mimic Vercel's routing through serve-spa.mjs.
RATIFIED: Task 16

## Task 19, call 1
- Step 1: red check ran first (PASS 1, 2, 3, 20; FAIL 21; exit 1, as expected). Then made the 7 edits in app.html and app.scss (brand aria-label, section label removed, first nav link "Campsites", the three .section-label CSS blocks, the comment reworded). Nothing else changed.
- Verified: `grep section-label src/` has no matches; app-check.sh passes (lint, build, CONSOLE CHECK PASSED 16 page loads). Case 21 still fails until Step 2 (not-found button and Help text), which is expected.

## Task 19, call 2
- Step 2: not-found button now "Back to Campsites"; Help first how-to now plain "Open the Campsite Finder."
- Verified: seo-check 19 passed all 5 (after one net::ERR_NETWORK_CHANGED retry); app-check.sh CONSOLE CHECK PASSED.

## Task 19, call 3
- Step 3 (Verify): ng lint clean; production build OK; seo-check 19 passed all 5; header-check 7/7 (first run exit 2 on a font-load blip, rerun passed); help-check 7/7; saved-check 7/7; state-check 8/8; map-check 6/6; scroll-check 5/5; no `section-label` in src/; diff lists exactly the 4 planned files; no uncommitted app files; app-check.sh "CONSOLE CHECK PASSED: 16 page loads".

## Task 19, call 4
- Step 4 (Commit): checkpoint commits already hold all 4 planned files (app.html, app.scss, help.component.html, not-found.component.html; confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 19 COMPLETE

## Task 19, ratify
What I ran: I wrote environment.local.ts (gitignored), then ran Step 3 as written. ng lint: "All files pass linting." The clean production,local build finished, with "Prerendered 3 static routes." and only the known budget warning (824.93 kB). Every check passed:
- seo-check 19: PASS 1, 2, 3, 20 and 21, so all 5 passed.
- header-check: 7 of 7.
- help-check: all 7.
- saved-check: all 7.
- state-check: all 8.
- map-check: 6 of 6.
- scroll-check: 5 of 5.
On the first run, help-check and saved-check each ended with an ERROR line (page.goto timed out after 30s), which is the exit-2 network case. As the plan allows, I ran each once more and both passed in full. `grep section-label src/` found nothing (exit 1). The changed-file list is exactly the 4 expected files, and git status is clean apart from activity.md. `bash ralphloop/app-check.sh` exited 0 and ended "CONSOLE CHECK PASSED: 16 page loads, no console errors."

What I tried to break: I read seo-check's case 21 to see whether it tests what it claims. It does. It collects the header's innerText plus every aria-label and title inside nav.app-nav. It requires exactly one "Campsites", no "Finder" and no .section-label, and requires the first .nav-link to read "Campsites" and go to "/". It checks this at 1440, 1280, 1024 and 390px signed out and at 1440px signed in. It also checks the not-found button text, that Help's first step begins "Open the Campsite Finder." and that Help has no bold "Finder" in its raw HTML.

I also checked the prerendered /about HTML myself. Its header text reads "Forge Outdoors Campsites Favorites Trips About Us ? Sign in", and its only aria-labels are "Forge Outdoors, home" and "Help". The built bundles contain "Back to Campsites", and no file in dist mentions section-label. When signed in, the header only adds Account, Admin and Sign out, none of which say Campsites or Finder. header-check case 7 still shows the header fits on one row.

What I read in the diff: it matches Steps 1 and 2 line for line (app.html, app.scss, not-found, help). The SCSS deletions and the replaced comment are exactly the blocks the plan gives. task.md changes only in this task's four checkboxes. Nothing changed under supabase/, vercel.json, scripts/ or environments, there are no new features, and no tests were touched or weakened. The other "Finder" mentions the plan keeps (Help's later steps, the search title and so on) are unchanged, as the plan intends.

For the person merging: per the plan, run this task with doloop.sh only, because merging to main deploys to production. QC screenshots at 1440, 1280, 1024 and 390px are still for Lisa and Shawn.
RATIFIED: Task 19

## Task 17, call 1
- Step 1: red check gave the expected 5 FAILs (4–8); then added home-intro.component.ts, Finder wiring (locationDenied signal, app-home-intro wrapping the status area), LocationDeniedError and the calmer message in geolocation.service.ts.
- Verified: ng lint clean; seo-check 17 now passes 1–5, 9, 20, 21 (6–8 are Step 2); app-check.sh run.

## Task 17, call 2
- Step 2: About story section added, tagline removed (html + scss), `.story` styles added (the scss had a combined `&.credits, &.help-link` selector, so I added `&.story` after it), robots.txt and sitemap.xml created.
- Verified: ng lint clean; build prerendered 3 routes; seo-check 17 PASSED all 11; app-check.sh CONSOLE CHECK PASSED.

## Task 17, call 3
- Step 3 (Verify): ng lint clean; production build prerendered 3 routes; seo-check 17 passed all 11; header 7/7, help 7/7, saved 7/7, state 8/8, map 6/6, scroll 5/5 (all first try); no "Location access was denied" left; no hex colors in the new files; diff lists exactly the 8 planned files; no uncommitted app files; app-check.sh CONSOLE CHECK PASSED (16 page loads).

## Task 17, call 3
- Step 3 (Verify): ng lint clean; production build prerendered 3 routes; seo-check 17 passed all 11; header 7/7, help 7/7, saved 7/7, state 8/8, map 6/6, scroll 5/5 (all first try); no "Location access was denied" left; no hex colors in the new files; diff lists exactly the 8 planned files; no uncommitted app files; app-check.sh CONSOLE CHECK PASSED (16 page loads).

## Task 17, call 4
- Step 4 (Commit): checkpoint commits already hold all 8 planned files (home-intro.component.ts, finder.component.html/.ts, geolocation.service.ts, about html/scss, robots.txt, sitemap.xml; confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 17 COMPLETE

## Task 17, ratify
What I ran: I wrote the gitignored environment.local.ts and ran Step 3 exactly as written. `npx ng lint` reported "All files pass linting." The production,local build completed with "Prerendered 3 static routes." and only the known warnings (initial budget at 824.93 kB, leaflet not ESM). Every check script passed on its first run: seo-check 17 passed all 11 (cases 1-9, 20 and 21), header-check 7 of 7, help-check all 7, saved-check all 7, state-check all 8, map-check 6 of 6 and scroll-check 5 of 5. Both greps found nothing ("Location access was denied" and hex colours), each exiting 1. The changed-file list is exactly the 8 expected files, the porcelain status is clean, and `bash ralphloop/app-check.sh` ended with "CONSOLE CHECK PASSED: 16 page loads, no console errors." The prerendered index.html has the intro h1 and "Finding campgrounds near you".

What I tried to break (Review Focus 4, a calm prompt hiding a real error): seo-check case 5 covers a denial followed by a failed search (stubbed 500), but not the other location errors. So I wrote my own Playwright script against the production build. It replaces navigator.geolocation.getCurrentPosition with a stub that returns error code 1, 2 or 3:
- code 1 (denied): "Allow location to see the campgrounds closest to you first. ..." has class rt-message only, in ink colour (calm);
- code 2 (unavailable): rt-message rt-message--error, in red;
- code 3 (timeout): rt-message rt-message--error, in red.
In all three the intro's h1 came first and there were no console errors. In the code, `locationDenied` is cleared at the start of every loadNearest. pageError is set in only two places, both inside loadNearest after that clear, so a stale prompt can't hide a later failure. The deviceError path (a location failure once results are already showing) is unchanged from main.

Diff review: the diff matches the plan's text for every file, including robots.txt and sitemap.xml byte for byte, the verbatim HomeIntroComponent, the About story and SCSS, and the geolocation and Finder edits. Besides those, only the checkboxes in ralphloop/task.md changed. Nothing changed under supabase/, vercel.json, scripts/write-env.mjs, src/environments or the check scripts. There are no spec files, no silenced console errors and no private details. I didn't see the activity log's text.

For the person merging: the story's `&.story` rule sits inside `.contact` before its existing `display: flex` declaration, exactly where the plan puts it. Sass may warn about declarations mixed with nested rules, but this build showed no such warning. Merging to main deploys to production, as the task notes.

I changed nothing in the repository and made no changes to the database; only gitignored build output and environment.local.ts were rewritten.
RATIFIED: Task 17

## Task 18, call 1
- Step 1: red check gave the expected 10 FAILs; then added us-states.ts, the state/ service, component (ts/html/scss), the map's `tripActions` input, the `campgrounds/:state` route and the prerender params (files extracted verbatim from the plan; no python on the worker, so edits were done with node).
- Verified: ng lint clean; build prints "Prerendered 54 static routes."; seo-check 18 now passes 10–14, 16, 18–21 (8, 15, 17 are Step 2); app-check.sh CONSOLE CHECK PASSED.

## Task 18, call 2
- Step 2: applied the plan's edits to finder.component.ts (?state handling + openState), replaced home-intro.component.ts (adds "Browse by state" grid) and public/sitemap.xml (53 urls), via a node script that reads the plan's code blocks.
- Verified: ng lint clean; app-check.sh CONSOLE CHECK PASSED; seo-check 18 PASSED all 21 (incl. 8, 15, 17).

## Task 18, call 3
- Step 3 (Verify): ng lint clean; production build done; seo-check 18 passed all 21; header 7/7, help 7/7, saved 7/7, state 8/8, map 6/6, scroll 5/5 (all first try); 51 dirs under dist/.../campgrounds; no hex colors in the new scss/home-intro; diff lists exactly the 11 planned files; no uncommitted app files; app-check.sh CONSOLE CHECK PASSED (16 page loads).

## Task 18, call 4
- Step 4 (Commit): checkpoint commits already hold all 11 planned files (state page component/service/us-states, routes, map, finder, home-intro, sitemap; confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 18 COMPLETE

## Task 18, ratify
What I ran (in the worktree, against the gate's database): wrote the local environment; `npx ng lint` (All files pass linting); `rm -rf dist` then `ng build -c production,local` (first try: "Prerendered 54 static routes.", "Application bundle generation complete", no errors); `seo-check.mjs … 18` (PASSED: all 21, exit 0, first try); header 7/7, help 7/7, saved 7/7, state 8/8, map 6/6, scroll 5/5 (all first try); `ls dist/campsite-finder/browser/campgrounds | wc -l` = 51; the hex-colour grep finds nothing (exit 1); `bash ralphloop/app-check.sh` exit 0, CONSOLE CHECK PASSED (16 page loads).

Scope: `git diff --name-only` against the merge base lists exactly the 11 files Step 3 expects, plus ralphloop/task.md, whose only change is ticking Task 18's four boxes. Nothing under supabase/, no vercel.json, scripts/write-env.mjs or config.toml change, environment.ts is still empty, and no environment.local.ts or .env file is committed. I hashed every changed file (sha256, first 12) and compared it with the plan's Self-Review list of tested Task 18 files. All 11 match byte for byte (sitemap 6fb561d2229d, routes.server 35c60c3acd33, routes 2610accaed40, us-states ee5c66fbd45d, finder.ts bbd8d3ccfc8d, home-intro 9eab30ca61c6, state-page html/scss/ts 7e0400d80a25/60a304f987d0/bdaf05db996c, state-pages.service a3bae871d72f, campground-map 2135ff257cd6). So the code is exactly the plan's reviewed code: no extra features, no silenced errors, and no test or check files touched.

What I tried to break:
- Review Focus 5 (counts): case 11 compares each page against the rows `nearest_campgrounds` returns for that state.
- Review Focus 6 (a page that ships empty): the server path rethrows when a load fails, so a failed prerender fails the build. The build produced all 51 pages.
- The seed has no campgrounds in DE, RI or DC. Their pages carry `<meta name="robots" content="noindex">` and the plain brand title, as decision D20 says. Utah's page is indexable, its title is "Campgrounds in Utah: 312 Federal & State Sites | Campsites" (58 characters, so " | Campsites" stays), and it lists all 312.
- JSON-LD escapes `<`.
- `/campgrounds/narnia` (404), `?state` removal including `zz`, no location prompt, ignoring remembered filters, and signed-in popups without "Add to trip…" are all covered by seo cases 16–18, which pass.
- The task adds no database writes, RPCs or auth paths, so the camper, suspended-user and admin attacks don't apply here.

For the person merging:
- The task note says to run it with doloop.sh only, because merging to main deploys the state pages to production.
- The design's launch checks (§8) are for Lisa after the merge.

RATIFIED: Task 18

## Task 20, call 1
- Step 1: applied all six edits (MDC directions dropped in toCampground, state words, OSM/MDC credits on state pages, About story and credit section, Help STATE line).
- Verified: ng lint clean; app-check.sh CONSOLE CHECK PASSED. Full checks are Step 2.

## Task 20, call 2
- Step 2 (Verify): lint clean; build ok (prerendered); seo-check 20 passed all 24; header 7, help 7, saved 7, state 8, map 6, scroll 5 all first try; diff lists exactly the 6 planned files; no stray changes; app-check.sh CONSOLE CHECK PASSED (16 loads).

## Task 20, call 3
- Step 3 (Commit): checkpoint commits already hold all 6 planned files (confirmed in `git log main..HEAD --stat`); nothing to commit, no empty commit made. Step ticked.

TASK 20 COMPLETE

## Task 20, ratify
What I ran: Task 20's own Step 2 Verify, in full, on this branch. `ng lint` passed ("All files pass linting."). A clean `ng build -c production,local` gave "Prerendered 54 static routes." and "Application bundle generation complete". All of these passed on the first try with exit 0: seo-check 20 (all 24), header-check (7 of 7), help-check (all 7), saved-check (all 7), state-check (all 8), map-check (6 of 6) and scroll-check (5 of 5). The whole-tree diff from the merge base lists exactly the 6 files the plan names. `git status --porcelain`, leaving out task.md and activity.md, is empty. `app-check.sh` ends with "CONSOLE CHECK PASSED: 16 page loads, no console errors."

Diff review: diff.patch matches Step 1's six replacements word for word. task.md changes only the three checkboxes. Nothing changed under supabase/, vercel.json, scripts/, config.toml or environments, and there are no new classes or styles. About's MDC credit is a separate `section.contact.credits`, as the plan says. That class already exists in about.component.scss, so no style change was needed.

What I tried to break:
- Directions reaching MDC's map link. All campground data comes through toCampground: getNearest, get_campgrounds_by_ids for Favorites and Trips, and the state pages through getNearest. The other `.from('campgrounds')` reads select only park_code or id and name. So blanking directionsUrl for `mdc:` ids covers every Directions button. The detail panel and the state page both fall back to Google Maps when it's empty. Grepping the whole prerendered dist/ finds no `media/area/map` URL. The database still holds `mdc:8426`'s map URL, so the hiding is done by the frontend, as intended. seo-check case 24 also covers Amidon's card in the Finder.
- Credits going to the wrong source. In the prerendered HTML, Missouri has both the OSM credit and the MDC credit (the seed has 2 `osm:` rows in MO plus `mdc:8426`). Rhode Island's only STATE row is the User-added `user:900000008`, and its page shows neither credit even though it uses the new STATE wording. Utah has no `osm:` rows in the seed, so it correctly shows no credit locally (QC on production data will show OSM there). The credits depend on the row ids, not on the agency or the state.
- Wording. Missouri's prerendered page has "on state lands" and "State parks, forests & conservation areas". About has "Missouri's conservation areas" and the MDC credit. Help has "state parks, state forests and conservation areas".

Nothing here touches auth, RLS or the route guards, so the per-user attacks don't apply. The gate covers the database side.

I found no defects. For the person merging, one note: `row.id.startsWith` assumes every row has an id. Both RPCs always return one, so this is fine. The QC list still needs a check in the browser on production data: Utah should show the OSM credit, and the About credit layout should look right on a phone and on a wide screen. I changed no repo files. The activity.md modification was already there before I started, and I didn't read it.
RATIFIED: Task 20

## Task 21, call 1
- Step 1: applied all 12 edits from the plan (app.ts scroll-to-top, state-links component, home-intro, states page, route + prerender + sitemap, Finder link twice with styles, "All states" link, Help section). Applied by script from the plan text; the 12 files' sha256 prefixes match the plan's Self-Review Notes.
- Verified: ng lint "All files pass linting."; app-check.sh CONSOLE CHECK PASSED (16 loads). Full checks are Step 2.

## Task 21, call 1 — GATE FAILED: Step 1: The link, the page, the way back and Help. (attempt 1/3)
~~~
chunk-DhgOOrXR.js     | reset-password-component |   4.58 kB |                 1.71 kB
chunk-RCOh6nH2.js     | signup-component         |   4.09 kB |                 1.52 kB
...and 11 more lazy chunks files. Use "--verbose" to show all the files.

Prerendered 55 static routes.
Application bundle generation complete. [10.375 seconds] - 2026-12-18T01:00:59.869Z

▲ [WARNING] bundle initial exceeded maximum budget. Budget 500.00 kB was not met by 332.48 kB with a total of 832.48 kB.


▲ [WARNING] Module 'leaflet' used by 'src/app/shared/ui/campground-map/campground-map.component.ts' is not ESM

  CommonJS or AMD dependencies can cause optimization bailouts.
  For more information see: https://angular.dev/tools/cli/build#configuring-commonjs-dependencies


▲ [WARNING] Module 'leaflet.markercluster' used by 'src/app/shared/ui/campground-map/campground-map.component.ts' is not ESM

  CommonJS or AMD dependencies can cause optimization bailouts.
  For more information see: https://angular.dev/tools/cli/build#configuring-commonjs-dependencies


Output location: /home/claude/projects/Campsites-worktrees/task-21/dist/campsite-finder

== app check: console check
CONSOLE CHECK FAILED: 4 problem(s) on 16 page load(s):
  - [admin] /: console error: Failed to load resource: net::ERR_CONNECTION_REFUSED
  - [admin] /: console error: Failed to load resource: net::ERR_CONNECTION_REFUSED
  - [admin] /: console error: Failed to load resource: net::ERR_CONNECTION_REFUSED
  - [admin] /favorites: console error: Failed to load resource: net::ERR_CONNECTION_REFUSED
~~~

## Task 21, call 2
- Step 1: the previous gate failure was ERR_CONNECTION_REFUSED on admin loads (the local API wasn't reachable during the gate, apparently the stack was mid-reset). No code change was needed. Re-ran `bash ralphloop/app-check.sh`: lint passes, build passes, CONSOLE CHECK PASSED (16 page loads). Ticked Step 1.

## Task 21, call 3
- Step 2: ran all checks. lint, build (55 routes), seo 27, help 7, header 7, saved 7, state 8 (one ERR_NETWORK_CHANGED retry, then pass), map 6, scroll 5, 12-file diff list exact, tree clean, app-check CONSOLE CHECK PASSED. Ticked.

## Task 21, call 4
- Step 3: Commit. Checkpoint commits already hold all Task 21 files (`git log main..HEAD --stat`); tree clean, nothing to commit. Ticked.

TASK 21 COMPLETE

## Task 21, ratify
What I ran (on this branch, in this checkout): every Step 2 Verify command, as written. `npx ng lint` gave "All files pass linting." `rm -rf dist` then `ng build -c production,local` gave "Prerendered 55 static routes." and "Application bundle generation complete". seo-check 21: "SEO CHECK (task 21) PASSED: all 27." help-check: all 7. header-check: 7 of 7. saved-check: all 7. state-check: all 8. map-check: 6 of 6. scroll-check: 5 of 5. Every one exited 0. The whole-tree diff against the merge base lists exactly the 12 planned files, and `git status` (outside task.md and activity.md) is clean. `bash ralphloop/app-check.sh` ended with "CONSOLE CHECK PASSED: 16 page loads, no console errors."

Diff review: I compared diff.patch with Step 1's twelve sub-steps, edit by edit. Each one matches the plan's text: app.ts scroll-to-top, StateLinksComponent, the home-intro refactor, StatesPageComponent, the route and its SEO, the server prerender route, the sitemap line, both Finder links and their SCSS, "All states" on the state page, and the Help section and its SECTIONS entry. The only other change is task.md, where three checkboxes were ticked. Nothing changed under supabase/, nor in vercel.json, scripts/write-env.mjs, config.toml, environment files, tests or package.json. No console handling was silenced, and no private details were added.

What I tried to break:
- The `routerLink` attribute only works if its component imports RouterLink. Without the import the link renders as a dead plain attribute and the build doesn't flag it. FinderComponent and StatePageComponent both already import RouterLink, so the links are live.
- In the production prerender, campgrounds/index.html sits beside the 51 state folders: 52 entries in all. It has its own h1 ("Campgrounds by state") and title ("Campgrounds by State | Campsites"), and 51 distinct /campgrounds/<state> links. The prerendered missouri page has "All states".
- The Router can't confuse the routes: `campgrounds` needs one segment and `campgrounds/:state` needs two.
- The scroll reset ignores query-only changes (path compare) and addresses with a #section. That keeps the Finder's filter URL updates and Help's jumps unaffected. scroll-check, saved-check and seo-check cases 26–27 agree.
- The task is frontend only and touches no data, RPC, RLS or guard code. So the per-user attacks (pat, sam, admin) have nothing new to reach, and I didn't repeat them.

For the person merging: as the QC list says, only the Vercel preview can prove that /campgrounds (both a page and a folder of pages) returns 200 with its heading, and that /campgrounds/nowhere still returns 404. Also, the router's scroll reset runs on back/forward navigation too, so going back opens the earlier page at its top rather than where it was left. That follows the plan as written; it isn't a defect. I didn't see the activity log's text. I changed no repository file: the build wrote only the gitignored dist/ and environment.local.ts.
RATIFIED: Task 21

## Task 22, call 1
- Step 1: made the four-file edits (Account confirm text, Finder Miles 250 + placePicked, Help sentences, state-page label spaces). lint passes; app-check passes (build, CONSOLE CHECK PASSED 16 loads). Step 2 runs the full check set.

## Task 22, call 2
- Step 2: ran every Verify command. lint pass, build (55 routes), seo 22 all 31, help 7, header 7, saved 7, state 8, map 6, scroll 5, diff list is exactly the 4 files, tree clean, app-check CONSOLE CHECK PASSED. Changes are copy/logic only, no new UI pattern. Ticked.

## Task 22, call 3
- Step 3: Commit. Checkpoint commits already hold all four app files (`git log main..HEAD --stat`); tree clean, nothing to commit. Ticked.

TASK 22 COMPLETE

## Task 22, ratify
What I ran (Step 2, as written): `npx ng lint` passed ("All files pass linting."). A clean production,local build prerendered 55 static routes and completed with no errors. Every browser check passed on that build: seo-check 22 (all 31, exit 0), help-check (all 7), header-check (7 of 7), saved-check (all 7), state-check (all 8), map-check (6 of 6) and scroll-check (5 of 5). The changed-file list from the merge base, leaving out task.md and activity.md, is exactly the four planned files. `git status` for the same paths is empty. `bash ralphloop/app-check.sh` ends "CONSOLE CHECK PASSED: 16 page loads, no console errors."

Diff review: every hunk in account.component.html, finder.component.ts, help.component.html and state-page.component.html is the plan's replacement text, byte for byte. The task.md change only ticks the three boxes. Nothing changed under supabase/, nothing in vercel.json, scripts/, environments or the tests, and nothing outside the task's scope. No private details. ralphloop/activity.md already showed as modified in the checkout before I ran anything, and I didn't read its contents.

What I tried to break (Miles default, Review Focus 12):
- Region chips: toggleRegion goes through onStatesChange, so turning off a region (anything less than all states) switches Miles to All. Turning it back on to all states leaves Miles alone, so a distance chosen in between stays. This matches the design.
- PARK: placePicked(!allParksSelected()) runs after selectedParks is set, so it reads the new value.
- Agency chips don't touch nearMeEnabled.
- "Open <state> in the finder" (openState) sets near-me off before the search, so case 17's no-limit search still holds.
- A restored tab snapshot (line 176) and an applied saved filter (line 452) set nearMeEnabled directly, from their own stored value, not through placePicked. They keep their own Miles choice, as the plan says.
- The isDefault computed now needs nearMeEnabled && radius === 250, which matches the new start and Reset filters, so the Reset button state stays right.
- With location denied, the first visit behaves as before (the same error path). The radius only applies once a location is known.
- Delete account: the delete call and its handler are unchanged; only the confirmation text changed. seo-check case 29 presses Cancel and fails on any delete-account call, and it passed.
- State-page spaces: the interpolated {{ ' ' }} is in both places. Case 28 checks all 51 pages, raw and on screen, and passed.

I wrote nothing to the database and left no rows behind. For the person merging: the QC list's browser checks on the Vercel preview, especially that the first Finder load at 250 miles feels quicker on production data, and that Missouri's "Open Missouri in the finder" opens at All.
RATIFIED: Task 22
