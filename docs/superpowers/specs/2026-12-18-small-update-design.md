# Campsites: a small update before the shared database (Task 22)

**Date:** 2026-12-18 · **Repo:** `Farmer-Forge/Campsites` · **Status:** draft, for the Codex gate (round 3: round 1's two Meds and two Lows answered below. Round 2's APPROVE was given on the unrevised file, because the revision failed to save, so it doesn't count. §5, the Miles default, is new. Round 4: round 3's date finding and the "one request" wording answered. Round 5: §5 adds "picking a place turns Miles to All", Shawn's answer to a plan-adversary finding) · **Build:** one loop task (Task 22), `doloop.sh` only. Frontend copy, one template fix, the Finder's Miles default, and docs. No database change.

## Why

1. **Gear's database is joining Campsites' hosted Supabase project** ("Stage A", spec `~/plans/2026-12-17-outdoor-shared-project-stage-a-design.md` on Lisa, approved by the Codex gate in round 2). The GearForge session asked Campsites for two changes before that goes live (Tongs thread `threads/2026-12-17-campsites-before-shared-database.md`):
   - **New migrations get timestamp names** (Stage A spec D2).
   - **Deleting an account says it deletes the Forge Outdoors account** (Stage A spec D5; Shawn, 2026-12-17: "delete from Forge Outdoors"). With one `auth.users`, one sign-in serves every Forge Outdoors app, so deleting it ends it everywhere.
2. **Two status lines in the repo's docs are out of date** after Task 21 (production commit, task count).
3. **A small bug on the live state pages:** no space after "By who runs them:" and "Nearby:" (`docs/open-work.md` §5, seen 2026-12-15). The page reads "Nearby:Arkansas", and search engines read the same text.

4. **The Finder is slow to open** (Shawn, 2026-12-18: "lets defult miles at 250, the load time is starting to drag"). MILES FROM ME starts at **All**, so the first search asks for every campground: on production, measured from Ralph (Columbia, MO) on 2026-12-18, that is 8 requests of 1000 rows one after another, about 13.5 MB, about 3.7 s. The same search at 250 miles is one request, 665 rows, 0.8 MB, about 0.27 s.

Shawn said "start the small update" (2026-12-18).

## Goals

- **G1.** Account's delete confirmation, and Help's line about deleting, say that the account is the Forge Outdoors account and that deleting it ends it for every Forge Outdoors app.
- **G2.** A space after "By who runs them:" and "Nearby:" on all 51 state pages, in the prerendered HTML too.
- **G3.** Campsites' `CLAUDE.md` states the migration naming rule, and its status lines match production.
- **G4.** The Finder opens at 250 miles, so its first search is far smaller (one request of 665 rows from Columbia, MO, instead of eight of 1000; a place with more than 1000 campgrounds within 250 miles would need two or more), and **All** is still one click away.

## Non-goals

- Any change to `delete-account`, `admin-delete-account` or what deleting removes.
- The Admin page. Its delete control has no sentence to change: just **Delete**, then **Yes, delete**.
- Renaming the existing migrations `0001`–`0030`. The hosted history lists them.
- MDC Part B (name search). It gets its own spec, and its migration uses the new rule.
- Making each row lighter, or changing how "All" fetches its pages. That would speed up **All** too, but it touches the search function. Later, if 250 isn't enough.
- What a saved filter or a remembered tab restores. They keep their own Miles choice.

## Anti-goals

- **Copy that's false today.** Gear isn't on the hosted project yet and has no public users. Wording that says "deletes it for Campsites and Gear" would be wrong until Stage A goes live. The copy has to be true both before and after.
- **Scaring people off.** One plain sentence, not a wall of warnings.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **1 (picked)** | **Name the Forge Outdoors account and "every Forge Outdoors app", without naming Gear** | True now and after Stage A, and when more apps join. Doesn't say which other apps there are. |
| 2 | The thread's example, "This deletes it for Campsites and Gear" | Names both apps, but it's false until Stage A is live, and needs another edit when a third app comes. |
| 3 | Ship wording 2 inside Stage A's live window | True on the day, but it ties a production deploy to the database window, which the thread wants kept separate. |

**For the Miles default (§5):**

| | Approach | Trade-off |
|---|---|---|
| **1 (picked)** | **Start at 250 miles; All stays a click away** | Shawn's ask. A much smaller first search for most visitors (one request from Columbia, MO). Someone more than 250 miles from any campground sees none until they choose All. |
| 2 | Keep All, send lighter rows | Speeds up All too, but changes the database function and the service. Too big for this task. |
| 3 | Start at 100 | Faster still, but Shawn said 250. |

## Design

### 1. Account: the delete confirmation

`account.component.html`, Delete Account card. Today: "Delete your account? This cannot be undone." Becomes:

> Delete your Forge Outdoors account? It will be deleted for Campsites and every other Forge Outdoors app. This can't be undone.

The heading **Delete Account**, the buttons **Delete Account**, **Cancel** and **Yes, delete my account**, and the error message stay as they are. Spec 5 is amended to match.

### 2. Help: the account section

`help.component.html`, "My account", step 3. After the existing sentence, add:

> It's your Forge Outdoors account, so deleting it deletes it for Campsites and every other Forge Outdoors app. This can't be undone.

Both sentences say the account itself is deleted, and for every app (Stage A D5), without naming an app that isn't live yet. No new bold names. `help-check` case 4 reads only the bold names on the Help page (each must be a visible string elsewhere in the built app; `help-check.mjs` lines 16–19 and 316–321), so a plain sentence can't change its result. Spec 9 is amended to match.

### 3. State pages: the missing spaces

`state-page.component.html`. A `{{ ' ' }}` after each `<span class="rt-label">…</span>`, so the space is real text: in the prerendered HTML, in what a screen reader reads, and on screen. (An interpolation is a text node; Angular strips only whitespace-only text written in the template.) Angular drops plain whitespace between elements, which is the cause.

### 4. Docs (in the plan PR, not the loop)

- **`CLAUDE.md`, the schema-contract rule (hard rule 3):** "New migrations are named `YYYYMMDDHHMMSS_name.sql` (UTC). `0001`–`0030` keep their names." with the reason (they would sort before Gear's migrations in the shared history, and `db push` would refuse them).
- **`CLAUDE.md` and `docs/open-work.md`:** production is `main` `bac57ae` (PR #73, docs only, 2026-12-18 18:18 CST, which is 2026-12-19 00:18 UTC: `git log -1 --date=iso bac57ae` and `TZ=UTC git log -1 --format=%cd --date=iso-local bac57ae`; the app code is Task 21's `907c74b`, 2026-12-17); Tasks 1–21 done, Task 22 open. Evidence: `git log --oneline -2 origin/main` gives `bac57ae` then `907c74b`; `gh api repos/Farmer-Forge/Campsites/commits/bac57ae/status` is `success` (the Vercel production deploy); Task 21's three steps are `[x]` in `ralphloop/task.md`. The plan rechecks these on the day it's written, in case `main` moves again. Remove the fixed bug from `open-work.md` §5.
- **`docs/open-work.md`:** Part C (Suggestions) may change after Shawn sees Part B (Shawn, 2026-12-18: "I might change my mind on this one once I see it"). Plan it only after Part B is live.

### 5. Finder: MILES FROM ME starts at 250

`finder.component.ts`. The starting Miles choice becomes **250** (near-me on, radius 250) instead of **All**.

- **First visit in a tab** (no remembered filters) and **Reset filters** both give 250. **Reset filters** is disabled at 250, as it is today at the starting filters, and enabled after choosing All, 25, 50 or 100.
- **All**, 25, 50 and 100 work as today.
- **Picking a place turns Miles to All** (Shawn, 2026-12-18, answering plan-adversary F2: from Minneapolis, WHERE = Utah would otherwise show "0 campgrounds", and Iowa only the part within 250 miles). Any WHERE change (states or a region) or PARK change that leaves less than everything selected sets near-me off, as "Open <state> in the finder" does. A distance chosen after that stays until the next such change. A change back to everything selected leaves Miles as it is. Agency chips aren't a place and don't touch Miles. A place narrows the search, so All stays quick for a state or a park.
- **Filters remembered in the tab** (the Finder state kept in session storage) restore their own Miles choice, All included. **A saved filter** applies its own Miles choice, as today, even when it names states or parks (applying it isn't a WHERE or PARK change).
- **"Open <state> in the finder"** stays at **All**: it sets near-me off itself, without relying on the starting value. It promises every campground in the state, and it searches from the state's middle when the location isn't known, so a 250-mile circle would cut off part of a big state (Texas, Alaska).
- **Help**, "Finding campgrounds", the MILES FROM ME step becomes: "**MILES FROM ME** keeps only campgrounds within that distance. It starts at 250 miles; choose All to see every campground, however far. Picking states or parks switches it to All." No new bold names.
- **No new empty message.** Someone more than 250 miles from every campground (outside the US, say) sees "0 campgrounds" until they choose All or pick a place, the same as choosing 25 today.
- Spec 3 (the Finder) is amended to match: the default (§ MILES FROM ME) and **Reset filters**.

## Constraints

- **Order:** before Stage A's live window, which waits on this. Before MDC Part B.
- Every merge to `main` deploys: the task's merge needs Shawn's look at the preview and his go.

## How we'll know it works

Checks, which the plan adds (each break-tested):

- **State pages, raw HTML, all 51:** the text reads "By who runs them: " and "Nearby: " followed by a name, never "them:A" or "Nearby:A".
- **State page in the browser (Missouri, 1280px and 390px):** the visible text (`innerText`) of those two lines has the space too.
- **Account, signed in as the camper:** after **Delete Account**, the confirmation's visible text reads exactly the sentence in §1, and **Yes, delete my account** is there. (The check stops there and presses **Cancel**; it never deletes.)
- **Help:** "My account" step 3 holds the sentence in §2; `help-check` still passes (its bold-label rule is unchanged).
- **Finder, Miles:** on a first visit, **250** is the one pressed choice and the search asks for 250 miles (402,335 m); **Reset filters** is disabled. After **All**, the search asks for no limit and **Reset filters** is enabled; pressing it brings back 250. "Open Missouri in the finder" opens with **All** pressed. A tab that remembered **All** opens with **All** after a reload. On a first visit, turning a region off in WHERE gives **All** and a search with no limit; choosing 100 and then turning the region back on keeps 100; unticking a PARK option gives **All** again.
- **Help:** the MILES FROM ME step holds the two sentences in §5.
- The existing seo, header, saved, state, map, scroll, help and console checks still pass. Where one of them assumed the Finder starts at All, the plan changes it to choose All first and says so.

## Left to the builder

Nothing: the copy is fixed above.
