# Plan adversary: ralphloop/task.md (Task 22), round 1, 2026-12-18

**Verdict:** 0 High, 2 Med, 3 Low. Architect can fix: 3. Decision for the gate: 2.

Scope: Task 22 only, plus the header lines, the spec list, Review Focus 7, 9 and 12, and the "Task 22 leaves out" line. Inputs: the plan PR's working tree (branch `plan/small-update-task22`, base `main` `bac57ae`), the design `2026-12-18-small-update-design.md`, the architect decisions, the `seo-check.mjs` and `saved-check.mjs` diffs, and the four app files on `main`.

## Findings

### F1. The checks don't wait for the search a Miles click starts, because the dev seed does have campgrounds within 250 miles of Minneapolis
- **Severity:** Med
- **For:** architect can fix
- **Where:** `ralphloop/seo-check.mjs` case 31 (`quiet()` after **All** and before the reload); `ralphloop/saved-check.mjs` `finderReady`; the plan's "Why each piece" last bullet; decisions D5 and D6
- **Failure:** The plan, D5 and D6 say the seed has nothing within 250 miles of HOME, but it has 141 (the cs-t22 stack's `nearest_campgrounds` at 402,335 m returns 141 rows). So after `finderReady` clicks **All**, `FINDER_READY` is already true from the 250-mile list. Its wait for the list does nothing, and `settle` doesn't wait either: Playwright's `networkidle` doesn't reset after the first load. So the check reads the page after a fixed 900 ms, and case 1's `withNoPark` can read the 250-mile list (no Ozark, no Missouri State rows) if **All** hasn't finished. The same applies to case 31: after **All** it waits only `SETTLE_MS` (700 ms) and then reloads. If the 5-page **All** search hasn't saved its snapshot by then, the tab restores 250, and "a reload keeps All" fails on correct code. The worker then gets exit 1, which the plan has no rerun rule for, so it may "fix" good code or stall.
- **Fix:** After each Miles or Reset click, wait until the search has finished. In case 31, wait until the list header no longer shows "Updating…" and the session snapshot's `nearMeEnabled` matches the choice (`false` after **All**) before `look()` and the reload. In `finderReady`, wait for "Updating…" to go and for the snapshot to show `nearMeEnabled === false`, not for `FINDER_READY`. Correct the "nothing within 250 miles" wording in task.md and in D5 and D6 (D6's request-distance method can stay).
- **Evidence:** confirmed. On the cs-t22 stack (read-only RPCs): 141 rows within 250 miles. The **All** search is 1000+1000+1000+1000+695 rows, 264–351 ms by curl alone. Playwright 1.63's `coreBundle.js`: `_inflightRequestStarted` stops the idle timer but never removes `networkidle` from `_firedLifecycleEvents`, and `waitForLoadState` returns at once if it's already there. In `cs-t22-third.log` (the main-tree run), all 5 **All** requests were already sent within case 31's 700 ms window, so the margin is a few hundred ms. Whether it actually flakes: reasoning only.

### F2. 250 miles now quietly limits WHERE and PARK picks, so choosing a faraway state or park shows "0 campgrounds"
- **Severity:** Med
- **For:** decision for the gate
- **Where:** Task 22, Step 1 item 2 (design §5; Out of Scope "a message when nothing is within 250 miles")
- **Failure:** A visitor in Minneapolis planning a Utah trip picks **WHERE** = UT (or the West region, or **PARK** = Yellowstone) on a first visit. They get "0 campgrounds": the search is UT AND within 250 miles. Today the default is All, so the same picks list every campground there. The design weighed only "someone more than 250 miles from every campground". It didn't weigh a nearby visitor naming a faraway place, which WHERE and PARK exist for. Only "Open <state> in the finder" turns near-me off.
- **Fix:** Gate question: when a visitor picks a place (WHERE states or regions, PARK), should the 250 default still apply? Options: (a) keep it as designed: Help's new sentence ("choose All to see every campground") is the only hint; (b) the first WHERE or PARK change away from all-selected turns near-me off, as `openState` does (a new rule that needs its own check); (c) a one-line hint when a place filter plus Miles gives 0 (new copy, currently Out of Scope). Architect's default per the approved design: (a).
- **Evidence:** reasoning only. `loadNearest` sends `max_distance_m` and `state_filter` together (`finder.component.ts` 251–256 on `main`). Utah's nearest edge is far more than 250 miles from Minneapolis.

### F3. A filter saved without touching Miles now stores "near me, 250", so applying it somewhere else can show nothing
- **Severity:** Low
- **For:** decision for the gate
- **Where:** Task 22, Step 1 item 2 (`saveCurrent` stores `isNearMe: this.nearMeEnabled()`); design §5 "A saved filter applies its own Miles choice"
- **Failure:** Today a user who saves "MO state parks" without touching Miles saves All. After Task 22 they save near-me 250 from wherever they are. Applied later from home, it shows 0 and the map has nothing to move to (Help's Saved step 2 says "the map moves to show the campgrounds"). This depends on users not noticing that **250** is pressed when they save, which the plan doesn't assume either way.
- **Fix:** Gate question: accept it (the 250 is visibly pressed when saving; the design's "keeps its own choice" rule), or add a Help clause on Saved ("Miles is saved too")? Architect's default: accept. A copy change would be new scope.
- **Evidence:** reasoning only (`saveCurrent`, `main` lines 406–413).

### F4. Case 30's "Help no longer says 'Delete your account?'" can never fail
- **Severity:** Low
- **For:** architect can fix
- **Where:** `seo-check.mjs` case 30 (second assertion)
- **Failure:** That sentence is on Account, not Help. `main`'s `help.component.html` has 0 occurrences, so this half of case 30 passes whether or not Task 22 is done. The first half (step 3 ends with the new sentence) does the real work, so nothing is uncovered, but the case's comment over-claims.
- **Fix:** Drop the assertion and its comment line, or swap it for one that can fail (for example, that step 3 still names **Delete Account** in bold, which help-check case 4 relies on).
- **Evidence:** confirmed (`git show main:src/app/features/help/help.component.html | grep -c "Delete your account"` gives 0).

### F5. Case 29 only notices a delete-account call; it doesn't stop one
- **Severity:** Low
- **For:** architect can fix
- **Where:** `seo-check.mjs` case 29; Review Focus 12 ("a check that deletes an account")
- **Failure:** The check records `/functions/v1/delete-account` requests but lets them through. If a worker's template wires **Cancel** (or the first button) to `confirmDelete()`, the run really deletes Pat on the worker's stack. Case 29 fails, but saved-check, state-check and help-check then fail too, with confusing errors, until the gate's reseed. This depends on a wrong template, which the plan doesn't expect but the loop exists to catch.
- **Fix:** In case 29's context, add `ctx.route('**/functions/v1/delete-account', (r) => { deletes.push(r.request().url()); return r.abort(); })` (record and block), so "never deletes" holds by construction.
- **Evidence:** reasoning only.

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | No table, policy or function changes; the delete function is untouched (Out of Scope). Case 29 never confirms. Hardening in F5. |
| 2 Interfaces | Clean. Every Consumes (Delete Account card, MILES FROM ME and **Reset filters**, Help's "Narrow the list" and "My account", the state page's labels and "Open <state>") exists on `main` under those names. Produces nothing. |
| 3 Dark code | Clean. Each Step 1 old text occurs exactly once on `main` (checked for the five `finder.component.ts` replacements: `DEFAULT_RADIUS = 50`, `signal(false)` for `nearMeEnabled`, `!this.nearMeEnabled() &&`, `selectedStates.set([state.code])` in `openState` only, and Reset's two-line block). The copy matches the design word for word (§1, §2, §5). |
| 4 Verification | F1 (waits that don't wait), F4 (an assertion that can't fail). One at a time, each Finder edit left out is caught: no `DEFAULT_RADIUS = 250` → 31 (first visit shows 50); no `signal(true)` → 31 (All pressed); the old `!nearMeEnabled()` in `atStartingFilters` → 31 (Reset enabled on a first visit, disabled after **All**); no `nearMeEnabled.set(false)` in `openState` → 17 (confirmed in `cs-t22-third.log`: "FAIL 17 … max_distance_m: 402335"); Reset setting near-me off → 31 (All after Reset). A saved filter losing its own All is caught by saved-check case 3 (it applies NSR without `finderReady`). `finderReady` would cover up a restored tab losing a non-All choice, but no saved-check case depends on that, and case 31's reload step covers All. |
| 5 Snippets | Not re-run: the caller confirmed that Step 1 applied strictly to `main` matches the tree built and tested on cs-t22. I ran read-only RPC timings and counts on cs-t22 (F1). I started no stack and changed nothing. |
| 6 Loop fit | `doloop.sh` only, stated in the task header (merging deploys). One PR, 3 steps, no browser-only step in the loop (QC is for Shawn). The checks change in the plan PR, not the task, and `saved-check` passes on `main`'s app too. F1 is a loop-fit risk: a FAIL (exit 1) on correct code has no rerun rule. |
| 7 Defaults and retro | N/A: `create-new-project.md` covers project setup and tables, and this is a frontend copy, template and default change. There's no `retro-findings.md` in the repo. |
| 8 Blast radius | Production: merging deploys (`doloop.sh` only, Shawn's go). Tabs that already remembered filters (old snapshots with near-me off, radius 50) restore All as before, and **Reset** now moves them to 250. Saved filters already stored are unchanged; new ones capture 250 (F3). The prerendered `/` now draws **250** pressed before the app starts, which matches a first visit. Account and Help copy is true before and after Gear joins (no app named). No database, edge function, `vercel.json` or shared-project change. |
| 9 Free pass | F2 (the default combined with WHERE and PARK), F3 (saved filters). Checked and clean: Review Focus 7 and 9 now name Task 22; Review Focus 12 matches cases 28–31 and 17; the header and spec list name the design; "Task 22 leaves out" matches the design's non-goals. `applySaved`'s fallback for an unknown radius moves from 50 to 250, which nobody can see (stored radii are 25/50/100/250). The other checks that load the Finder (scroll's `waitForAll` clicks **All** itself; map, state and help work on the 141 nearby rows) don't assume it starts at All. |

## Answers (Lisa, 2026-12-18)

- **F1 (fixed).** The wording is corrected in task.md, D5 and D6 (the seed has 141 rows within 250 miles of Minneapolis; saved-check's cases need the Ozarks, about 500 miles away). The waits are now real. `saved-check`'s `finderReady` waits after pressing **All** until nothing is "Updating…" and the tab's snapshot has `nearMeEnabled: false`. Case 31 waits after every load and click for the list's title, no "Updating…", and the snapshot to match the choice (near-me on or off, the number of states, or a park list). No fixed sleep stands in for a search any more.
- **F2 (decided by Shawn, 2026-12-18): picking a place turns Miles to All.** Design §5 (Codex gate round 5), Step 1 item 2 (`placePicked`), Help's second sentence, and case 31's place steps (West off gives All, then 100, then West back on keeps 100, then a PARK option off gives All). D8 records it. `/code-review` then noted that turning a region *off* counts too (D9). That is kept as Shawn chose, and he has been told.
- **F3 (decision, default stands):** D7. Saving keeps what's on screen.
- **F4 (fixed).** The "no longer says 'Delete your account?'" assertion is removed from case 30.
- **F5 (fixed).** Case 29 now aborts any `delete-account` request with `ctx.route`, as well as failing on it.
