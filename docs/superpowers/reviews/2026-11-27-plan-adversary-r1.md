# Plan adversary: ralphloop/task.md (Task 14), round 1, 2026-11-27

**Verdict:** 0 High, 6 Med, 5 Low. Architect can fix: 9. Decision for Shawn: 2.

## Findings

### F1. `fitResults` is a lasting flag set before the search runs, not tied to the applied search's results
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 14, Step 2 (`refresh(fit)`, `applySaved`, `loadNearest`); spec 3 change #15 "Applying"
- **Failure:** `refresh(true)` sets `fitResults` straight away, so the map's effect runs `renderMarkers(oldList, …, fit=true)` and fits to the *previous* results before the new ones arrive. When an applied filter returns nothing, the map ends up zoomed to the old results (for the default view, the whole US), but the spec says "With no results the map stays put". The flag also stays true after the apply. "Use my device location" (and the error-state retry) call `loadNearest()` directly, skip `refresh`, and fit the map again, though the spec says any later search leaves the map where it is. No case covers either path: case 3 checks only the end state, and case 4 checks only a chip.
- **Fix:** Pass `fit` into `loadNearest(coords, fit = false)` and set `fitResults` in the same synchronous block as `results.set(…)`, so the map only ever sees a fit together with its own results, and every other search clears it. Add a case: REST-insert a `check-empty` filter that matches nothing (e.g. agencies `{FWS}`, states `{RI}`), apply it, and assert the view is unchanged; then apply the seeded filter, press "Use my device location", and assert the map doesn't move.
- **Evidence:** reasoning only (read `campground-map.component.ts`: the effect tracks `campgrounds`, `ordered` and `fitToCampgrounds` and fits whenever `fit` is true).

### F2. Nothing requires `0028` to be live in production before Task 14's PR merges (and so deploys)
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 14 header note, QC; architect decisions
- **Failure:** Spec 1 Fixes #13 says `0028` is "Not yet in production", and merging to `main` deploys to Vercel. If the PR merges first:
  - production's Saved menu shows "Couldn't load your saved filters", and every save fails;
  - production's old `nearest_campgrounds` treats `''` as a literal park code, so "Ozark + Not in a national park" quietly returns Ozark only, with the notice hidden.
- **Fix:** State a merge precondition in Task 14's note, the QC list and the decisions file: push `0028` to production by hand with Shawn's go-ahead, check it (`list_migrations`, read-only), and only then merge Task 14.
- **Evidence:** reasoning only (`docs/superpowers/specs/2026-10-24-schema-contract-design.md` line 267).

### F3. Case 7 can't fail on an HTTP error; it makes the whole check exit 2 and prints no verdicts
- **Severity:** Med
- **For:** architect can fix
- **Where:** `ralphloop/saved-check.mjs` (`watch`, case 7 block); Task 14 Step 1 and Step 3 rerun/BLOCKED rules
- **Failure:** Two filters combine:
  - `watch` drops every 400/409 on every page, not just case 5's refused saves;
  - `real` drops every "Failed to load resource", which is Chromium's text for any HTTP 4xx/5xx, not only for `net::ERR_`.
  
  So a build that makes a 403/404/500 request gives "ERROR only network errors" and `exit 2` before any PASS/FAIL line prints. The worker reruns once, then writes `BLOCKED:` with no diagnosis. A stray 400 from the search is never reported at all. (`state-check.mjs` has the same filter; `map-check.mjs` correctly matches only `net::ERR_`.)
- **Fix:** Count only `net::ERR_` as network noise. Allow 400/409 only for `saved_filters` POSTs during case 5, using a flag set around `saveAs` and `page.on('response')` to match the URL. Print every verdict before any `exit 2`.
- **Evidence:** reasoning only.

### F4. The check never verifies what a save stores, the save→apply round trip, newest-first order, or Escape
- **Severity:** Med
- **For:** architect can fix
- **Where:** `saved-check.mjs` case 5; Review Focus 3
- **Failure:** Case 5 only looks for the name "check-one" in the menu. Case 3 applies a row the seed wrote. So these all pass 7/7 even though they're wrong:
  - a `saveCurrent` that stores `states: null` always, stores `parks` with every code when all parks are selected, or flips `isNearMe`;
  - a list that appends new filters instead of putting them at the top;
  - a menu that ignores Escape (spec 3 #15: "Escape closes the menu").
  
  The task.md QC also drops the design's "save it, reload, apply it" check.
- **Fix:** Before case 5's save:
  - set non-default filters (STATE off, Where = MO, Miles 100);
  - after saving, GET the row over REST and compare `agencies`, `states`, `parks`, `is_near_me` and `radius_miles` with those settings;
  - assert check-one is the first item;
  - Reset filters, apply check-one, and assert the chips, Where and Miles come back;
  - press Escape and assert `.rt-menu` is gone.
  
  Add the design's round trip to QC.
- **Evidence:** reasoning only.

### F5. The Saved menu uses `role="menu"` without menu behaviour, and it contains things a menu can't hold
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 14 Step 2 (finder.component.html); spec 3 change #15
- **Failure:**
  - `role="menu"` promises arrow-key navigation, which isn't there, and its children include a plain ✕ `<button>`, a `<form>` with an input, Save/Cancel buttons and a `<p class="rt-error">`. That breaks ARIA's required-owned-elements rule, and screen readers in menu mode can skip them.
  - The errors aren't announced (no live region).
  - Opening the menu doesn't move focus into it. Pressing Escape inside it removes the focused element, so focus falls to `<body>`.
  - "Saved ▾" is read aloud with its arrow.
- **Fix:** Use the disclosure pattern:
  - drop `role="menu"`, `role="menuitem"` and `aria-haspopup="menu"`;
  - give the button `aria-controls` with `aria-expanded`;
  - put `role="alert"` (or `aria-live="polite"`) on `.rt-error`;
  - move focus back to `.saved-toggle` when Escape closes the menu;
  - wrap the ▾ in `aria-hidden="true"`.
  
  Nothing changes visually.
- **Evidence:** reasoning only.

### F6. On phones the menu likely hangs off the left edge and is clipped
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 14 Step 2.4 (`.rt-menu`: `right: 0; min-width: 260px; max-width: 320px`); Design.md Menu row
- **Failure:** Under 900px the filter bar wraps and `.radius-group` loses `margin-left: auto`, so Reset filters and Saved sit near the left of their row (Saved's right edge is about 240px from the left at 390px wide). A menu 260–320px wide, right-aligned to that edge, starts at about −20 to −80px. `.app-main` hides sideways overflow, so the start of each name and the input are cut off and can't be scrolled to. `saved-check.mjs` runs only at 1280×800.
- **Fix:** Under 900px, use `left: 0; right: auto; max-width: calc(100vw - 32px)`, or keep the panel inside the viewport some other way. Add a 390px case that opens the menu and asserts its `getBoundingClientRect()` is inside the viewport.
- **Evidence:** reasoning only (finder.component.scss and styles.scss read; no layout run).

### F7. Saving with no states or no parks selected always fails with "Couldn't save. Try again."
- **Severity:** Low
- **For:** decision for Shawn
- **Where:** Task 14 Step 2 (`saveCurrent`); spec 3 change #15 error list
- **Failure:** With Where = "No states" or Park = "No parks", `saveCurrent` sends `states: []` or `parks: []`. `0028` refuses both (`cardinality > 0`, 23514), and the app says "Try again", which never helps. The empty-agency case (D6) also sends the doomed request first and decides the message from the state afterwards.
- **Fix:** Question: what should an empty Where or Park list do on save? Options:
  - (a) new messages "Choose at least one state to save." and "Choose at least one park to save.", checked before sending, as D6 does for agencies;
  - (b) disable Save while any list is empty;
  - (c) leave it.
  
  Either way, check before sending rather than in the `catch`.
- **Evidence:** reasoning only (0028 check constraints).

### F8. `allParksSelected` is wrong while there are no park codes
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 14 Step 2 (`allParksSelected`, `applySaved`, `loadParks`)
- **Failure:**
  - `selectedParks().length === parkCodes().length + 1` is false while park codes are loading, and stays false for good if they fail to load. So `atStartingFilters` is false and Reset filters is enabled at the starting filters (on main it's disabled).
  - In that window, `applySaved` selects only `['']`, and `parkFilter()` ignores it.
  - A `loadParks` that finishes later overwrites the park list just applied.
- **Fix:** `parkCodes().length === 0 || selectedParks().length === parkCodes().length + 1`. Have `loadParks` skip its `selectedParks.set` if a saved filter was applied while it ran (or hold applying until park codes are known).
- **Evidence:** reasoning only.

### F9. `SavedFiltersService` races: late session, a save during a load, and sign-out during a load
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 14 Step 1 (`load`, `save`), Step 2 (`toggleSaved`)
- **Failure:**
  - The list loads only from `toggleSaved` with a session. If the menu opens before the session is restored, the signed-in branch then shows an empty list ("no saved filters") until the menu is reopened.
  - A save during the first load can be wiped by the load's older answer.
  - A load still running at sign-out puts the previous user's rows and `loadedFor` back. The next account on the same browser sees those names until its own load finishes. It's display only; RLS still guards the data.
- **Fix:** In `load()`, keep the user id and a generation counter, and drop the answer if the session user changed or a save or remove happened meanwhile. Have `clear()` bump the counter too. In the Finder, load when `savedOpen() && session()` becomes true (an effect), not only on the click.
- **Evidence:** reasoning only.

### F10. The self-review's "built and judged" claims leave nothing a reviewer can check
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 14 Self-Review Notes
- **Failure:** The notes claim the Ralph run results (7/7, 8/8, 6/6, 5/5, 7/7), red 6 of 7, four break-tests, and blocks "generated from the tested files themselves", but record no hashes, stack name or run log. From Lisa I could only confirm that the Step 2 `.ts`/`.html` blocks differ from `main` in exactly the listed places and nowhere else.
- **Fix:** Record the sha256 of each tested file and the throwaway stack's name, so the next round can compare the extracted blocks byte for byte.
- **Evidence:** confirmed (extracted the Step 2 `.ts`/`.html` blocks from task.md with awk and diffed them against `origin/main`'s finder files: only the listed additions); the run claims are not confirmed.

### F11. The Park label counts "Not in a national park" as a park
- **Severity:** Low
- **For:** decision for Shawn
- **Where:** Task 14 Step 2 (`parkLabel`, `selectedItemsLabel="{0} parks"`)
- **Failure:** The saved "NSR + MO state parks" filter shows "2 parks" (Ozark + the no-park option). "Not in a national park" alone shows "1 parks".
- **Fix:** Question: keep "{0} parks", or label it differently? Options: (a) leave it; (b) a computed label, e.g. "Ozark + outside parks", or count real parks only ("1 park + outside parks").
- **Evidence:** reasoning only.

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | Clean for this plan. The app sets `user_id` from the session; `0028`'s policies (own rows, active user, no update, `anon` revoked) and the `security definer` trigger (pinned `search_path`, revoked execute) enforce the rest. Names go through interpolation or attribute binding (no HTML injection). F9's stale list is client-side display only. |
| 2 Interfaces | Clean. `SupabaseService.session()`, `.client` and `.onSignOut()`, `app-campground-map`'s `fitToCampgrounds` input, and `FinderStateService` (`parks: string[] \| null` accepts `''`) all match on `main`. |
| 3 Dark code | F7, F8, F9, F11 |
| 4 Verification | F1 (no-results and device-location paths unchecked), F3, F4, F6 |
| 5 Snippets | Not run: there's no Node on Lisa, and the caller ruled out stacks, servers and Docker. Textual check only: the Step 2 blocks diffed against `main` (F10); the `styles.scss` anchor `/* ---------- Inputs ---------- */` is unique; `rt-input--sm`, `rt-text-btn--cherry`, `rt-error` and `rt-btn--sm` exist; no `rt-menu` exists yet. |
| 6 Loop fit | `doloop.sh` only (merge deploys) ✓; Step 1 → 2 order is sound (service before the Finder imports it; `.ts` and `.html` in one step); D1 (reset and reseed Ralph's stack before Step 1) must be done; F2 (deploy order) |
| 7 Defaults and retro | Not reviewed: `create-new-project.md` and `retro-findings.md` weren't among the inputs given for this round. |
| 8 Blast radius | Production: Vercel deploy on merge, and the hosted DB's `nearest_campgrounds` and `saved_filters` (F2). `SupabaseService`'s sign-out reset list gains one entry (harmless). The tab snapshot now can hold `''` in `parks`; an older build would drop it (it filters by real codes), so no harm. The new global `rt-menu*` classes don't collide with anything. |
| 9 Free pass | F5, F10, F11 |
