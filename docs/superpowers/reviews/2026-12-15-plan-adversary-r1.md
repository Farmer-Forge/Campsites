# Plan adversary: ralphloop/task.md (Task 20), round 1, 2026-12-15

**Verdict:** 0 High, 1 Med, 3 Low. Architect can fix: 4. Decision for the gate: 0.

## Findings

### F1. About's two credits are drawn side by side as two squeezed columns, not one under the other
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 20, Step 1 item 5 (second replacement), **Files**, and Step 2's list of 6 files
- **Failure:** The step adds a second `<p>` to `<section class="contact credits">`, but `.contact` in `about.component.scss` is `display: flex` with no direction (only `.story` sets a column), so the two paragraphs become flex items in one row with no gap. At 390px the OpenStreetMap credit is 182px wide and the MDC credit 144px, each wrapped over six lines. At 1280px they run on as if they were one line of text. Every check passes, because cases 6 and 23 read only the raw words and link, and the worker can't fix it without breaking "No other file".
- **Fix:** Stack the credits. Either add `about.component.scss` to **Files** and Step 2's list (now 7) and give `.credits` `flex-direction: column; align-items: center` and a gap, as `.story` has, or give the MDC credit its own `<section class="contact credits">` and keep 6 files. Add an assertion to case 23 (About at 390px and 1280px: the MDC paragraph's top is at or below the OpenStreetMap paragraph's bottom), and a line to the About QC bullet.
- **Evidence:** confirmed (Task 20's build on `cs-a20` in headless Chromium, measured as left/top/width/height: 390px `[32,1551,182,173]` and `[214,1551,144,173]`; 1280px `[32,1135,640,58]` and `[672,1135,576,58]`; also side by side at 768, 360 and 320px, and seen in screenshots). The state page's two credits stack correctly at all five widths.

### F2. No check can tell "the credits follow the rows" from the old agency rule or a hard-coded Missouri
- **Severity:** Low
- **For:** architect can fix
- **Where:** Review Focus 10; Task 20, Step 1 items 3–4; `seo-check.mjs` cases 14 and 23; the dev seed
- **Failure:** In the seed, every state with a `STATE` row has an `osm:` row, and the only `mdc:` row is in Missouri. So `hasOsmRows` as `agency === 'STATE'` (today's rule) and `hasMdcRows` as `state.code === 'MO'` both pass all 24 cases, although Review Focus 10 says cases 14 and 23 require the credits by row. It's Low because the worker copies exact text and today's data gives the same pages either way; it matters once a state lists `STATE` rows with no `osm:` row (Part C's `user:` rows could do that).
- **Fix:** Seed a live `mdc:` sample row in a state with no `osm:` row, which makes both wrong versions fail (keep it out of Missouri, as `seed-mdc.sql`'s header explains). Or have Review Focus 10 say the seed can't separate these.
- **Evidence:** confirmed (built with both wrong conditions in place on `cs-a20`: "SEO CHECK (task 20) PASSED: all 24."; seed counts read with `psql`)

### F3. The ratifier isn't given the Review Focus items on breaking earlier tasks and touching extra files
- **Severity:** Low
- **For:** architect can fix
- **Where:** Review Focus 7 ("Tasks 16–18") and 9 ("Tasks 16–19")
- **Failure:** `review_focus_for_task` keeps only items containing the literal text "Task 20", so `review-focus.md` holds item 10 alone. The two regression and scope items, which apply equally to Task 20, never reach the ratifier. It's Low because Step 2 still reruns the six older checks and compares the file list.
- **Fix:** Name the task literally in both items, for example "(Tasks 16–19, and Task 20)". "Tasks 16–20" wouldn't match, because the pattern is `Task 20`.
- **Evidence:** confirmed (ran `review_focus_for_task ralphloop/task.md 20` from `loop-lib.sh`: only item 10 comes back)

### F4. Task 20's section runs to the end of the file, so the ratifier is handed the architect's Self-Review Notes
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 20 (the last task in the file); `task_section_range` in `ralphloop/loop-lib.sh`
- **Failure:** The function ends a section only at the next `## Task N:` heading, so Task 20's range is lines 6445–6810, through Out of Scope and the Self-Review Notes. The ratifier, meant to treat all claims as unproven, gets the architect's own account of the plan inside `task-section.md`. A worker's edit to those sections would also not be put back by the "outside its own section" guard. How much this sways a verdict is an assumption.
- **Fix:** End the section at any `## ` heading outside a code fence, with a test in `ralphloop/tests/`, as a loop-tooling PR merged before the run. Or move Out of Scope and the Self-Review Notes above the first task.
- **Evidence:** confirmed (ran `task_section_range ralphloop/task.md 20`: `6445 6810`); the effect on a verdict is reasoning only

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean. No schema, grant, RPC or auth change. The new links are fixed `https://mdc.mo.gov/` text, and the Google Maps link is built from numeric coordinates. Only rows that are already public are shown. |
| 2 Interfaces | clean. `toCampground`, `AGENCY_NAMES`, `PHRASES`, `PLACES`, `hasStateRows` (no other user), `.credits` and the `mdc:8426` seed row all exist as the task says. `nearest_campgrounds` and `get_campgrounds_by_ids` both go through `toCampground`, so Finder, Favorites, Trips and state pages all get the directions change. |
| 3 Dark code | clean. Every edit is literal, and each old text occurs exactly once in today's `src/`. |
| 4 Verification | F1 (no layout check on About), F2. Case 24 compares each row's link on all 51 state pages and Amidon's Finder card. Favorites and Trips aren't checked for Directions, but they use the same mapping and the same detail panel. `seo-check 18` on the Task 20 build fails cases 6 and 11, so those two do see the new words. |
| 5 Snippets | Ran on Ralph (`cs-a20`). I extracted Step 1's replacements from task.md and applied them to the branch's `src/`: identical to the tested tree. `seo-check 20` 24 of 24, header 7, help 7, saved 7, state 8, map 6, scroll 5, and `app-check.sh` (lint, production build, 16 page loads) passed. No SQL in the task; the seed was already loaded in the stack and wasn't re-run. The shared stack was left running, as instructed. |
| 6 Loop fit | F3, F4. Otherwise fine: one PR, `doloop.sh` only, no human step inside a step. The gate reseeds after Step 1, so Delaware and Amidon are there for Step 2. The Vercel preview look is QC before the merge. |
| 7 Defaults and retro | N/A: frontend-only on a fixed schema, and `create-new-project.md`'s setup and plan defaults don't bear on it. No `retro-findings.md` in the repo. |
| 8 Blast radius | (1) The `STATE` words change on every state page with State campgrounds, as the spec says. (2) `toCampground` is shared by four screens; only `mdc:` ids change. (3) `seed-osm.sql`'s new Delaware row reaches the review app and every check script: all six older checks still pass with it. (4) `seo-check.mjs` keeps the old words for tasks 16–19 behind `done(20)`. (5) The merge rebuilds all 54 prerendered pages from production's data, which the spec intends. |
| 9 Free pass | Nothing beyond F1–F4. As an attacker with a login: nothing new is reachable. As the worker: each edit is reproducible. I checked the "area map, not directions" claim on MDC's site: Amidon's `Map_Link` opens a page offering a PDF, and the area's own page links the same PDF. The longest new tag (253px) fits at 320px, and neither About, Help nor Missouri scrolls sideways from 320 to 1280px. |
