# Plan adversary: ralphloop/task.md (Tasks 16–19), round 2, 2026-12-07

**Verdict:** 0 High, 0 Med, 4 Low. Architect can fix: 2. Decision for Shawn: 2.

| Round 1 | Status |
|---|---|
| F1 ratify rejects any `vercel.json` change | fixed. `ratify-prompt.md` step 3 now allows `vercel.json` only when "the task's own steps write exactly that content (byte for byte)", and the new-features rule names "its specs and CLAUDE.md". CLAUDE.md lists the SEO launch and Task 19. |
| F2 state link shows nothing with location blocked | fixed. `openState` searches from `UsState.center`. Confirmed by running: blocked visitor, one call from (39.3, -111.7) with `["UT"]`, no prompt. All 51 centres fall inside their own state's boundary in `geo.us_states`. |
| F3 remembered agencies/parks survive the link; `?state` stays | fixed. Case 17 now plants NPS only, Yosemite, near me 50 miles and California, then checks every agency, no park filter, any distance, a point in Utah and a clean URL. Passes on t19. |
| F4 sitemap lists `noindex` states | fixed as a decision (D20: keep the pages, the grid links and the sitemap entries). The option letter is recorded the opposite way round from round 1: see F4 below. |
| F5 Vercel status codes and §8 checks unassigned | fixed. Task 16 QC adds `curl -sI` for 404/200, and Task 18 ends with a "Launch checks" block. Where that block sits is F3 below. |
| F6 D17 overstated case 11 | fixed, going by the Self-Review Notes. D17 itself wasn't read, as instructed. |

## Findings

### F1. The brand link's accessible name still says "Campsites", so a screen reader hears it twice in the header
- **Severity:** Low
- **For:** decision for Shawn
- **Where:** Task 19, Step 1; spec 2 Change #8 ("never says 'Campsites' twice")
- **Failure:** Task 19 leaves `<a class="brand" … aria-label="Forge Outdoors Campsites, home">` as it is. A screen reader therefore reads "Forge Outdoors Campsites, home" and then "Campsites", one link after the other. Case 21 counts only `nav.innerText` (the visible words), so it can't see this.
- **Fix:** Shawn: does "never says 'Campsites' twice" cover the accessible name? Options: (a) Task 19 changes the label to "Forge Outdoors, home", and case 21 also counts `aria-label`s; or (b) the rule covers visible words only, and Change #8 says so.
- **Evidence:** confirmed. I read t19's `src/app/app.html`, and `HEADER_WORDS` in `seo-check.mjs` reads `innerText` only.

### F2. Spec 2 still says "Campsite Finder" no longer appears in the UI, and Change #8 puts it back on Help
- **Severity:** Low
- **For:** architect can fix
- **Where:** spec 2 Change #6 item 2 and Change #8 item 4; Task 19, Step 2 item 2
- **Failure:** Change #6 says "'Campsite Finder' no longer appears in the UI". Change #8 says it replaces only "Change #6's section label", yet its item 4 adds "Open the Campsite Finder." to Help. A ratifier or a later spec reader sees two binding lines that contradict each other. `header-check` case 3 checks only the Finder and About pages, so no check settles it.
- **Fix:** Add one sentence to Change #8: it also lifts Change #6's "no longer appears" for Help's first how-to. Optionally, point Task 19's "Why each piece" at that sentence.
- **Evidence:** reasoning only (spec 2 lines 218 and 232–238).

### F3. Task 18's "Launch checks" sit inside the task section that ratify is told to run
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 18, after QC ("Launch checks", design §8)
- **Failure:** Ratify gets the whole task section (`task-section.md`) and is told to "run the task's own verification steps … exactly as written". The launch block's `curl` commands go to `campsites.forgeoutdoors.app`. Before Task 18 merges, that is production, where `/campgrounds/utah` doesn't exist yet. A ratifier that reads the block as verification sees the failures and can reject Task 18. This assumes the ratifier misses the "after Task 18 is live" qualifier, which the plan doesn't rule out.
- **Fix:** Move the block out of Task 18's section, for example to a "After Task 18 is live (by hand)" section after Task 19. Or open it with "Not for the worker or ratify: production checks after the merge".
- **Evidence:** reasoning only (`ratify-prompt.md`: "task-section.md … steps, Verify and QC lists" and step 1).

### F4. The Self-Review Notes record the empty-state decision under the opposite letter from round 1
- **Severity:** Low
- **For:** decision for Shawn
- **Where:** Self-Review Notes, "Plan adversary round 1", F4 (task.md line 6485)
- **Failure:** In round 1, option (a) was "leave the empty states out of the sitemap and the grid" and (b) was "accept the Search Console warning". The plan says "Shawn picked A (D20): they keep their `noindex` pages, in the grid and the sitemap", which is round 1's (b). Either D20 relabelled the options, or the plan built the option Shawn didn't pick. Round 1's first step, counting production's live rows per state to correct D7, also has no trace in the plan. So it's still unknown whether DC (or any other state) ships as a `noindex` page listed in the sitemap.
- **Fix:** Shawn confirms he chose to keep empty states in the grid and the sitemap. The architect records the choice in words, not a letter, plus the production per-state count, if it was taken.
- **Evidence:** reasoning only. I compared the round-1 file with task.md. D20 wasn't read, as instructed.

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean. No schema, RLS or function change. `?state` is checked against `STATE_BY_CODE` and `ALL_STATES` before use (`?state=ut` and `?state=DC` behave; anything else falls through to the normal start). `router.navigate` with `queryParamsHandling: 'merge'` drops only `state`, so other parameters (UTM tags) survive. Task 19 is markup and copy only. |
| 2 Interfaces | clean. Task 18's new Consumes (`loadParks`, `loadNearest(coords)`, `pendingFit`, `selectedStates`) exist in the Task 17 tree. `UsState.center` is produced and consumed in the same task. Task 19's `.section-label`, `.nav-link`, the not-found link and Help's first `<li>` match the t18 tree exactly. |
| 3 Dark code | F1 and F2: two readings of Change #8 ("says" means visible words or the accessible name; Help's "Campsite Finder" against Change #6). Every file and edit is otherwise given in full. |
| 4 Verification | Case 21 catches the label left in place (even if only hidden, through the `.section-label` probe), "Finder" or "CAMPSITES" as link text, a wrong not-found button and a bold "Finder" or "Campsite Finder" (with help-check case 4). Step 3's `grep section-label` catches dead CSS. Case 17 runs only for a blocked visitor, so code that searched from the visitor's own position when they allow location would pass. Lisa's byte check against the plan closes that gap. The direct-load path (`/?state=UT` typed or bookmarked, not clicked) isn't in case 17, so I probed it: it works (below). |
| 5 Snippets | Ran on Ralph (`cs-seo`, t19): lint "All files pass linting."; build "Prerendered 54"; `seo-check 19` 21 of 21; header 7 of 7 (22 s); help 7 of 7 (30 s). I parsed every Create/Replace/delete item of Tasks 16, 17, 18 and 19 out of task.md and applied each task's items to the tree before it (plan-base, t16, t17, t18, where plan-base equals this branch's `src/`, `public/`, `angular.json` and `vercel.json`). All anchors were unique, and the 34 resulting files are byte-identical to t16–t19 and to the plan's listed hashes. A Playwright probe on the t19 build covered: direct `/?state=UT` blocked, located, and lowercase `ut`, plus `/?state=DC` (one search from the state centre each time, URL `/`, home title and canonical, no `robots` tag, no console errors); a reload restores Utah from the snapshot; and with location allowed, `/` → Utah's page → the link → Back → Forward (Back lands on `/campgrounds/utah`). The 51 centres were checked with read-only `st_contains` against `geo.us_states` on `cs-seo`: all inside. |
| 6 Loop fit | F3. Otherwise fine: `doloop.sh` only, one PR per task, no human step inside a task. Task 19's red check expects FAIL 21 only, which matches the case order. |
| 7 Defaults and retro | N/A: the inputs I was given don't include `create-new-project.md`, and its defaults are about schema, which this frontend-only plan doesn't touch. There's no `retro-findings.md`. |
| 8 Blast radius | (1) Task 19 changes the header on every page, plus the not-found page and Help. header-check, help-check and seo-check cover them, and each merge deploys to production (Shawn's go). (2) This plan's PR relaxes `header-check` case 2, so from then until Task 19 nothing requires the label to exist. That's harmless, since nothing else removes it. (3) `ratify-prompt.md`'s `vercel.json` exception applies to every later task in this repo, limited to content a task's steps write byte for byte. (4) After the state link, the tab's saved Finder state holds the state's centre and that one state, so going back to the Finder later restores Utah's middle until "Use my device location" or Reset. That's consistent with the D19 decision. (5) Ralph: only `cs-seo` (553xx) and its scratch clone were used. My probe files were deleted, and the clone is back on `t19` with a t19 `dist/`. Ralph was idle (tmux-excluding check). The other projects' long-running worker containers were left alone. |
| 9 Free pass | F4. Read as an attacker: `?state` is the only new input, and it's validated. Read as the worker: every step is literal and reproduces the tested trees. The Help copy keeps "the Finder" elsewhere, and the DC button opens "0 campgrounds" on the seed. Both are covered by Change #8's "Nothing else changes" and D20 respectively. |
