# Campsites Task 22: architect decisions (2026-12-18)

Task 22 is the small update (`docs/superpowers/specs/2026-12-18-small-update-design.md`, approved by the Codex gate in round 5). Frontend copy, one template fix, and MILES FROM ME starting at 250. The Codex gate rules on these; only the deploys are Shawn's.

## Must answer before doloop.sh

None.

## Default stands unless the gate objects

D1: **The Account sentence wraps over three lines in the template** (task.md: Step 1, item 1), as the project's Prettier width (120) lays it out. HTML collapses the line breaks, and `seo-check` case 29 compares the visible text. Other: one long line.

D2: **The check signs in as the seeded camper and stops at the confirmation** (case 29): it presses **Cancel** and fails if `delete-account` is called, so no run can delete a seeded user. Other: also test a real delete on a throwaway user, which needs a new seeded account and adds nothing the copy change needs.

D3: **Case 28 checks the raw HTML of all 51 state pages, and the visible text only on Missouri** (at 1280px and 390px). The raw check covers every page; one page in the browser proves the space shows on screen. Other: every page in the browser, about a minute longer per run.

D4: **No new message when nothing is within 250 miles** (design §5; task.md: Out of Scope). Someone far from every campground sees "0 campgrounds" until they choose **All**, as after choosing 25 today, and Help says All shows every campground. Other: a line under the count, "Nothing within 250 miles. Choose All", which is new copy and a new state to check.

D5: **`saved-check` chooses All after each load, instead of moving its location** (this PR's `saved-check.mjs`, `finderReady`). It keeps every case's data and counts exactly as they were (cases 1 and 3–5 need the Ozarks, about 500 miles from Minneapolis); it only presses **All** when a search has finished and **All** isn't already on, so a restored tab keeps its own choice, and then waits for All's search to finish. Other: move HOME near the Ozarks, which changes what cases 1–5 see and needs their counts re-derived.

D6: **Case 31 checks the distance each search asks for, from the request** (`max_distance_m`: 402,335 for 250 miles, 20,038,000 for All), not the number of rows shown. A row count depends on the dev seed (141 rows within 250 miles of Minneapolis today) and changes whenever the seed does; the request's distance doesn't. It waits for each search to finish (the list's title, nothing "Updating…", the tab's snapshot), not a fixed time (plan-adversary F1). Other: a location with campgrounds at several distances, a second fixed point to maintain.

D7: **A filter saved without touching Miles stores "near me, 250"** (plan-adversary F3). Saving keeps what's on screen, as it always has; applying it far away can then show nothing until **All**. Other: save Miles as All unless the visitor chose a distance, which makes a saved filter differ from the screen it was saved from.

D8: **Picking a place turns Miles to All.** Decided by Shawn, 2026-12-18, answering plan-adversary F2 (from Minneapolis, WHERE = Utah on a first visit showed "0 campgrounds"). Design §5 (Codex gate round 5) and Step 1, item 2. The other options were to leave it (Help's sentence the only hint) or a line when the list is empty.

D9: **Turning a region or state off also counts as picking a place** (`/code-review`, 2026-12-18). The rule is "less than everything selected → All", as Shawn chose, so hiding West from Minneapolis searches the other 38 states at every distance: the slower first load comes back for that search. At 250 miles a faraway region is mostly out of range anyway, so it should be rare. Other: switch to All only when a few states are left, which needs a number and a harder Help sentence. Kept as Shawn chose; told to him, 2026-12-18.

## To know before the merges (Shawn's go)

Merging this plan's PR rebuilds the site with the same app code. Nothing visible changes until Task 22 merges. `saved-check` changes in this PR too, and it passes on `main`'s app as well as Task 22's (it only presses **All** when **All** isn't on).
