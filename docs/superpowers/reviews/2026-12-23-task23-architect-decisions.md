# Campsites Task 23 (name search): architect decisions (2026-12-23)

## Must answer before the loop runs
- [ ] D1: Does the "no match" state offer "Suggest it →"? Options: leave it out until Part C exists | show a link now. Draft assumes leave it out (task.md: Task 23, "Why each piece"; `name-search-check` case 3 requires no "Suggest" text). If wrong: a link with nowhere to go, or Part C's work done early. Part C may change after Shawn sees Part B (Shawn, 2026-12-18), so the draft builds nothing for it.

## Default stands unless you object
D2: The name box sits in the filter bar (spec), so it isn't there while the first location has failed and no search has run; that visitor sees the home page's manual-location panel. Draft: filter bar only (task.md: Task 23, Step 4). Other: also show it in that panel.
D3: "Hidden by your filters" is decided after the search, by whether the picked id is in the results, not by predicting from the agency, WHERE and PARK filters. Draft: after the search (task.md: Step 4, `namePicked`). Other: predict from the filters (misses campgrounds with no state or park, which a state or park filter drops).
D4: **Clear filters** calls the existing `resetFilters()`, which also sets MILES FROM ME back to 250. A pick on its own never changes Miles. Draft: `resetFilters()`. Other: a new method that clears only the filters hiding the pick.
D5: The dropdown shows at most 10 rows (the spec's default), each as the name, then "agency · state" (just the agency when the state is empty). Draft: as written (task.md: Step 2 and Step 3). Other: another limit or layout.
D6: No Help page change. Help's wording is read exactly by `help-check` and `seo-check`, and the spec doesn't ask for one. Draft: none. Other: a Help line about the box, with its checks updated.
D7: The spec said "Search from here" lives only in the map's popup and the plan extracts it. It no longer does: the popup emits `locationPick` and the Finder's `pickLocation` already does the search. Draft: reuse `pickLocation`, now returning its promise (task.md: Step 4). Other: a second, separate method.
D8: A new standalone check, `ralphloop/name-search-check.mjs` (11 cases, written by Lisa and not editable by the worker), instead of new cases in `seo-check.mjs`. It needs the stack's search function and the seed's Amidon row, and case 3 will change when Part C adds the Suggest link. Draft: standalone. Other: fold into `seo-check`.
D9: Typo tolerance is the database function's (trigram similarity above 0.3, already live), so a typo in a long name can miss: "amidon memorail" finds Amidon, but "amidn" doesn't. Draft: no change in this task (migration is live and Codex-approved). Other: a follow-up migration that loosens it.
