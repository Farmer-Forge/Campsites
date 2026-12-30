# Activity log: Campsites Trip Basics (Task 25). Earlier plans: ralphloop/archive/

## Task 25, call 1

Step 1: precondition checked. 5 trip basics columns present, campgrounds at 0,0 count >= 3 (t), both check scripts exist. No changes to code.

## Task 25, call 2

Step 2: created core/util/trip-links.ts, updated trip.model.ts and trips.service.ts (setStart, setNights, nights, start fields). Lint, production build, app-check and trip-links-check pass.

## Task 25, call 3

Step 3: added trip-start component (ts/html) and wired trip-detail (start panel, Google links, nights input, arrival dates). Lint, production build and app-check (console check) pass. Note: the plan's "</button></div>" html anchor matches twice; used the one closing card-main (Remove button), so the stay row sits under the card row.

## Task 25, call 4

Step 4: added three Help list items (start and date, nights, Open in Google Maps) before the Rename item. Lint, production build and app-check pass.

## Task 25, call 5

Step 5: verified. Lint, production build (55 routes prerendered), all 12 check scripts (trip-links 13, trip 11, suggest 12, name-search 14, seo 31, help 7, header 7, saved 7, state 8, map 6, scroll 5) and app-check pass. Diff lists exactly the 8 expected files, no stray changes, no hard-coded colors.

## Task 25, call 6

Step 6: commit. Tree already clean; all Task 25 files appear in git log main..HEAD via checkpoint commits. No new commit needed.

TASK 25 COMPLETE

## Task 25, ratify
What I ran:
- Step 1's precondition queries returned 5 and t, and both check scripts are present.
- I compared the three new files (trip-links.ts, trip-start.component.ts/.html) byte for byte against the plan's "exactly this content" blocks, and all three match. I read every replacement in trip.model.ts, trips.service.ts, trip-detail.component.ts/.html and help.component.html against the plan, and each matches what the plan asks for. The task.md diff only ticks the six boxes.
- I ran Step 5 in full. app-check.sh passed: lint, the production build ("Application bundle generation complete", "Prerendered 55 static routes."), and "CONSOLE CHECK PASSED: 16 page loads". trip-links-check passed all 13 cases and trip-check passed all 11. The suggest (12), name-search (14), seo task 22 (31), help (7), header (7 of 7), saved (7), state (8), map (6 of 6) and scroll (5 of 5) checks all passed, each on its first run.
- The changed-file list is exactly the 8 expected files. git status is clean apart from the activity.md change that was already there. The colour grep found nothing. No Zzcheck trips are left in the database.

What I tried to break (through REST with each user's token, against pat's seeded trip and one of its stops):
- I tried to read pat's trip, set its start point, and set a stop's nights as the admin, the moderator and sam (suspended). Every attempt returned [] with zero rows changed. The new setStart and setNights select the id back and throw on zero rows, so the UI reports these as errors rather than false successes. Anonymous reads of trips return [].
- As pat, I tried nights=61 and a half-set start point (lat without lng). The database's check constraints refuse both. Pat's trip and stop rows were the same before and after: no start, no date, nights 1. I created nothing, so there was nothing to clean up.
- Scope: nothing changed under supabase/, scripts/, vercel.json or src/environments. No environment.local.ts or .env file is tracked. The new code has no console calls, so nothing logs the start point. No existing check was touched, and no extra feature was added.
- I never saw the activity log's text.

For the person merging: trip-check case 9 covers a failed save in the browser. The Vercel preview runs on production data, so a start point saved there is really saved, as the QC list says.
RATIFIED: Task 25
