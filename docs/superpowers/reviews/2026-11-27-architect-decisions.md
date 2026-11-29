# Campsites Task 14: architect decisions (2026-11-27)

Task 14 adds saved filters and the Park option "Not in a national park" (spec 3, change #15). The database side (`0028`) is on `main` from PR #61, hand-written by Lisa.

## Must answer before doloop.sh

- [ ] D1: **Ralph's Campsites stack has to be reset and reseeded before Task 14 starts.** It's at `0027`, without `0028`'s table or Pat's saved filter. Step 1's red check runs before the loop's first gate, so on today's stack it would stop with `ERROR … saved filters named` (a `BLOCKED:`). Draft: Lisa runs `supabase db reset` + `./ralphloop/seed-dev.sh` in `~/projects/Campsites` on Ralph, then `doloop.sh` (Shawn's standing OK for Task 13; under the 2026-11-27 rules Lisa runs loops). (task.md: Task 14 Step 1.)

- [x] D7: **`0028` must be in production before Task 14's PR merges** (plan adversary F2): without it the Saved menu fails and the new Park option quietly returns only the chosen parks. Shawn's go, 2026-11-28 ("I need this last change into Vercel asap"): Lisa pushes `0028` (backup and restore test first), then merges.

## Default stands unless you object

D2: **The menu is the app's own small panel (`rt-menu`), not a PrimeNG overlay.** PrimeNG is restyled globally only for `p-multiselect`, `p-select` and `p-autocomplete`; a popover would need new global styling. Other: `p-menu`/`p-popover` plus global styles. (task.md: Step 2; Design.md **Menu**.)

D3: **The list loads the first time the menu opens**, not at sign-in like favorites, so the Finder costs no extra request until someone uses it. Other: load at sign-in. (task.md: Step 1, `SavedFiltersService.load()`.)

D4: **Clicking outside the menu doesn't close it**; the Saved button, Escape, and applying a filter do. Other: close on any outside click (a document listener). (task.md: Step 2.)

D5: **"Saved ▾" is the button's text** (with the arrow as text). Other: "Saved filters". (task.md: Step 2; spec 3 change #15.)

D6: **Saving with every agency chip off** says "Turn on at least one agency to save." (the database refuses an empty list). Other: allow it and save "no agencies". (task.md: Step 2, `saveCurrent()`.)

D8: **Saving with no states or no parks selected** says "Choose at least one state and one park to save." (the database refuses empty lists; plan adversary F7). Other: save "nothing selected" as all. (task.md: Step 2, `saveCurrent()`.)

D9: **The Park label counts only real parks:** "1 park + not in a park", "3 parks", "All parks" (plan adversary F11). Other: PrimeNG's "{0} parks", which counts the option. (task.md: Step 2, `parkLabel`.)
