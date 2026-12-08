# Plan adversary: ralphloop/task.md (Tasks 16–18), round 1, 2026-12-06

**Verdict:** 1 High, 2 Med, 3 Low. Architect can fix: 3. Decision for Shawn: 3.

## Findings

### F1. Ratify is told to reject any change to `vercel.json`, which Task 16 must make
- **Severity:** High
- **For:** architect can fix
- **Where:** Task 16, Step 2 item 7 (and `ralphloop/ratify-prompt.md`, which this plan doesn't touch)
- **Failure:** `ratify-prompt.md` step 3 says, with no exception: "So is a change to vercel.json, scripts/write-env.mjs or supabase/config.toml" is a rejection. It also says "features the specs don't ask for (V1.1 adds no new features)". Only CLAUDE.md hard rule 2 got the Task 16 exception, and the ratifier is never pointed at it. An Opus ratifier that follows its prompt writes `REJECTED: Task 16`, so the loop stops with no PR. CLAUDE.md even says "`ratify` … hold[s] it to that content", but nothing tells ratify that.
- **Fix:** In this plan's PR, change `ratify-prompt.md`'s rule to "a change to vercel.json … unless the task's own steps write exactly that change (Task 16, Step 2)", as UFOPager's ratify prompt already says. Also reword "V1.1 adds no new features" so it names the approved additions (CLAUDE.md's list, the SEO launch included). Then rerun `ralphloop/tests/run-on-ralph.sh` if any test pins the prompt text.
- **Evidence:** reasoning only. I read `ralphloop/ratify-prompt.md` lines 59–68, and `git diff main...plan/seo-launch` doesn't touch it. I didn't run a ratify call.

### F2. "Open <State> in the finder" shows nothing to a new visitor who doesn't share their location
- **Severity:** Med
- **For:** decision for Shawn
- **Where:** Task 18, Step 2 items 3–5 (`showOnlyState`), and seo-check case 17
- **Failure:** A visitor who lands on a state page from a search has no saved finder state. Clicking the button runs `showOnlyState` and then `loadNearest()`, which waits for geolocation. If they decline, they get the intro and the "Allow location…" prompt: the Where filter is set to Utah but no search runs. `pendingFit` is also used up by that failed call, so a later manual-coordinates search isn't fitted to Utah. The design's §8 says "`/?state=UT` opens the finder filtered to Utah". Case 17 tests only a visitor who has granted location and has a remembered filter, so it can't catch this.
- **Fix:** Shawn: when the link carries a state and there's no location, should the Finder (a) search right away from a fixed point in that state (the architect adds a centre to each state in `us-states.ts`; distances are measured from there until the visitor shares a location), or (b) stay as planned, asking for location first, with manual coordinates as the fallback? Either way, add a case 17 variant: a fresh context with location blocked.
- **Evidence:** confirmed. On the t18 build with the `cs-seo` stack, Playwright loaded `/?state=UT` in a new context. With no geolocation permission: no `nearest_campgrounds` call in 6 s, and the page showed the intro and the prompt. With permission granted: one call with `state_filter ["UT"]` and `max_distance_m` 20038000.

### F3. Remembered agency and park filters survive "Open <State> in the finder", so the Finder can show a fraction of the page's count, or none
- **Severity:** Med
- **For:** decision for Shawn
- **Where:** Task 18, Step 2 items 3–5; seo-check case 17
- **Failure:** `showOnlyState` resets only the states and "near me". Agencies and parks restored from `sessionStorage` stay as they were:
  - With a remembered park filter of `yose`, Utah's page says 312 and the Finder then shows "0 campgrounds".
  - With remembered agencies NPS only, the Finder shows 25 of 312.

  `?state=UT` also stays in the address bar, so a reload re-applies Utah over whatever the visitor chose afterwards. Case 17 plants all agencies and `parks: null`, and checks only `state_filter` and `max_distance_m`, so none of this can fail it. The design says "a `state` in the URL wins over any finder state restored from an earlier visit", which can be read either way.
- **Fix:** Shawn: should the link (a) reset every filter except Where to its default (all agencies, all parks, any distance) so the count matches the page, or (b) keep the remembered agencies and parks (as planned)? And should the Finder drop `?state=` from the URL once it has applied it (`replaceUrl`)? Whichever he picks, case 17 should plant a park and agency subset and check `agency_filter` and `park_filter` too.
- **Evidence:** confirmed. On the t18 build, Playwright planted the remembered filter, clicked "Open Utah in the finder", and recorded the last RPC call:
  - with `park_filter ["yose"]`: "0 campgrounds";
  - with `agency_filter ["NPS"]`: "25 campgrounds".

  The reload behaviour is reasoning only, from `ngOnInit` re-reading the query parameter.

### F4. The sitemap submits pages that will be `noindex`: D7's "every state has campgrounds" doesn't hold for the seed and likely not for production
- **Severity:** Low
- **For:** decision for Shawn
- **Where:** Task 17 Step 2 item 6 and Task 18 Step 2 item 7 (`sitemap.xml`); decisions D7
- **Failure:** The dev seed has no live campgrounds in DC, Delaware or Rhode Island. It's the production backup's campgrounds plus sample OSM rows, and it has Virgin Islands rows that get no page. D7's line "on the dev seed every state has some" is therefore wrong. DC has no federal or state-park campground in the source data, so in production `/campgrounds/district-of-columbia` is most likely `noindex`, yet it's still in `sitemap.xml` and in the home page's grid. Search Console then reports "Submitted URL marked 'noindex'", and the home page links a thin page. On the dev seed, case 10's `noindex` branch does run (DC, DE), which is good.
- **Fix:** First, the architect counts live rows per state in production with read-only `psql` (hard rule 1) and corrects D7. If DC (or any state) has 0, Shawn picks: (a) leave the empty states out of the sitemap and the grid (the static sitemap, case 8's list and case 15 change to match), or (b) accept the Search Console warning.
- **Evidence:** confirmed for the seed (read-only `psql` on `cs-seo`: no DC, DE or RI rows; VI has 1; Playwright: DC's and Delaware's pages carry `noindex`). Production is reasoning only: I didn't read it.

### F5. The Vercel-only behaviour is checked by a QC line that can't see status codes, and the design's own "done when" checks are in no QC list
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 16 QC; Review Focus 2; Tasks 17–18 QC
- **Failure:** `serve-spa.mjs` simulates Vercel's `routes`. Only the preview proves them, and Task 16's QC line "`/no-such-page` shows 'Page not found'" also passes when the server sends a 200 (today's behaviour). The design's §8 checks are assigned to no one: Lighthouse SEO 95+, the Rich Results Test, the LinkedIn post inspector, `curl` on the new domain, and `/robots.txt` served as `text/plain`.
- **Fix:** Add QC lines that read status codes on the preview: `curl -sI` (or DevTools → Network) for `/no-such-page` → 404, `/trips/1` and `/about/` → 200, and, from Task 17, `/robots.txt` → `text/plain`. Add a closing QC block to Task 18 (or Shawn's §6 step 5) for Lighthouse, the Rich Results Test and the LinkedIn inspector.
- **Evidence:** reasoning only.

### F6. D17 overstates what the check covers: no state reaches a second page of rows on the dev seed
- **Severity:** Low
- **For:** architect can fix
- **Where:** decisions D17; Task 18 seo-check case 11
- **Failure:** D17 says case 11 "would catch the gap on a page", but the largest state on the dev seed is California with 739 rows, so no state page ever pages past 1,000 rows in the check. The tie risk is real: 77 coordinates in the seed are shared by 373 live rows. It can only show up in production builds, which no check reads. Shawn is deciding D17 on a weaker safety net than it says.
- **Fix:** Reword D17: case 11 can't see this on the dev seed, and only a production state with more than 1,000 rows is exposed. Alternatively, pass a smaller page size in the check build. That's out of scope, so just say so.
- **Evidence:** confirmed (read-only `psql` on `cs-seo`: per-state counts, max CA 739; duplicate-coordinate count 77 groups / 373 rows).

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean. No schema change. The state rows are public data. The JSON-LD escapes `<`, and Angular escapes the TransferState script. OSM `reservationUrl` values go through Angular's URL sanitizer in `[href]`, on the server too. `?state=` is checked against `ALL_STATES`. |
| 2 Interfaces | clean. `getNearest(coords, agencies, max, states?, parks?)`, `ALL_STATES`, `selectedStates`, `nearMeEnabled`, `pendingFit`, `hasLocation`, `Campground` and `viewDetails` match the t18 tree, and the build and lint pass. |
| 3 Dark code | F3 (the design's "wins over any finder state" read narrowly). The plan otherwise gives every file in full. |
| 4 Verification | F2, F3 (case 17 can't fail on a blocked visitor or on remembered agencies and parks), F5, F6. Proved by running: a prerender with Supabase unreachable (dead port) and with a bad anon key both fail the build (exit 1, no state pages), so Review Focus 6 holds. In-app Utah → Arizona → About → back → Sign in moves the title, canonical and JSON-LD correctly, and no JSON-LD lingers. |
| 5 Snippets | Ran on Ralph (`cs-seo`, t18): lint clean, "Prerendered 54 static routes.", `seo-check 18` 20 of 20, `console-check` 16 loads. I extracted all 17 whole-file blocks of Tasks 16–18 from task.md: each equals the tested branch file and the plan's listed hash. The Replace snippets weren't re-extracted (the architect's script covers them). The gate after Task 16 Step 1 alone (old `vercel.json` and title strategy): lint clean, prerender 3, console check passed. |
| 6 Loop fit | F1. Otherwise fine: `doloop.sh` only, one PR per task, no human step inside a task. The Vercel preview look happens at merge (D2). Timing: the t18 build (cached) took 4 s, `seo-check 18` 14 s and `console-check` 35 s, well inside the gate's 900 s and the tool limits. |
| 7 Defaults and retro | N/A: `create-new-project.md`'s plan defaults (CRUD, admin, int ids, grants) are about a project's schema, and this plan is frontend-only on a fixed schema. There's no `retro-findings.md` in the repo. |
| 8 Blast radius | (1) `vercel.json` routes every production path: auth email links land on `/` (prerendered) and `/reset-password` (client shell), both still served. (2) From Task 18, every Vercel build (preview and production) reads the hosted database the V1 and V1.1 apps share (51+ RPC calls). A Supabase outage now fails every deploy, hotfixes included, by design. (3) `serve-spa.mjs` and `console-check.mjs` are shared by the gate (the main checkout's copy, reading `vercel.json` from the worktree), every check script and `review.sh` (run from the repo root, so routes load). (4) `CampgroundMapComponent`'s new input defaults to the old behaviour for Favorites and Trip detail. (5) The plan PR itself adds `public/og-image.png`, so merging it deploys to production and needs Shawn's go like any `main` merge. (6) Ralph: only `cs-seo` (5534x) and its scratch clone were used. A UFOPager `doloop.sh` (Task 13 ratify) was running during this review, and I left it alone. |
| 9 Free pass | F2, F4. Read as an attacker (anon or camper): nothing new reachable, since the pages expose only already-public rows. Read as the worker: every step is literal and reproducible. |
