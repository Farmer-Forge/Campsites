# Campsites: open work (punch list)

Last updated 2026-12-29 by Lisa. **Start here** when picking Campsites back up. Shawn's shared list across projects is Tongs' `TODO.md`. This file is Campsites' own copy, with more detail.

**Order (Shawn, 2026-12-12):** the Ralph loop matrix upgrade comes first, across the loops. **Done (Shawn, 2026-12-13).** The MDC design's Part A is live (Task 20, 2026-12-15), and so are Browse by state (Task 21, 2026-12-17) and the small update (Task 22, 2026-12-19: the Forge Outdoors delete wording, the state-page label spaces, and MILES FROM ME starting at 250). Name search (Part B) is live (Task 23, 2026-12-25). Suggestions (Part C) is live (its database 2026-12-26, its pages 2026-12-27: Task 24, #91). **Trip routes, Part A** (`docs/superpowers/specs/2026-12-26-trip-routes-design.md`): live, database (#92) and pages (#94, Task 25). **Next: Part B**, the driving route: its database and `trip-route` function are live (spec 1, **Fixes** #19; #95, 2026-12-28), and its page is Task 26, planned in `ralphloop/task.md`. The loop starts once Shawn's live route check has passed (`~/bin/trip-route-live-check.py` on Lisa, 2 minutes). Part C (campgrounds along the way) comes after, with its own plan. Shawn's own launch checks (section 1) can happen any time. **Dropped:** federal agencies in a dropdown (Shawn, 2026-12-19: "lets not put the agency in a drop down"); the AGENCY chips stay.

Each code change still goes spec → plan → `doloop.sh`, and every merge to `main` deploys to production, so each one needs Shawn's review of the preview and his go (see `CLAUDE.md` and `~/CLAUDE.md` on Lisa).

## Where things stand

- **Production:** `campsites.forgeoutdoors.app`, `main` `3d88abd` (PR #95; the app code is Task 25's, #94). The old domain `campsites.farmer-forge.com` answers 308 to the same path on the new one.
- **The SEO launch is live:** all four tasks (16 #66, 19 #68, 17 #70, 18 #71). The public pages `/`, `/about`, `/help` and the 51 state pages (`/campgrounds/<state>`) are prerendered at build time. `robots.txt`, `sitemap.xml` (55 pages since Task 21) and real 404s are in place. Spec: `docs/superpowers/specs/2026-11-30-seo-launch-design.md`. Running notes: Tongs thread `threads/2026-12-08-campsites-seo-launch.md`.
- **Database:** migrations through `20261228023021` in production (2026-12-28, trip routes Part B). Missouri's 234 conservation areas are refreshed by `mdc-sync` (a daily check, a sync about every 27 days).
- **Ralph:** the clone is on `main`, and the review app (4200) is refreshed. `task.md` is Task 26's plan; Tasks 1–25 are done. The `cs-seo` scratch stack (553xx) is stopped.

## 1. Shawn's launch checks (before marketing, late January 2027)

From the SEO spec's §5.7 and §8 ("Done when"):

- [ ] Google Search Console: verify the domain property (DNS TXT) and submit `https://campsites.forgeoutdoors.app/sitemap.xml`. Use Change of Address only if Google has indexed the old domain (check first).
- [ ] Bing Webmaster Tools: the same.
- [ ] Lighthouse SEO 95+ on `/`, `/about`, `/help` and one state page.
- [ ] Google's Rich Results Test reads one state page's JSON-LD with no errors.
- [ ] LinkedIn's Post Inspector shows the title and the share image for `/`.
- [ ] Sign-up, email verification and password reset land on the new domain. This depends on Supabase Auth's Site URL and redirect URLs. Nothing records a check since the domain move.
- [ ] Vercel Web Analytics on. The sign-up event is code and needs Vercel Pro. On Hobby, drop it (spec §5.7). Not built.
- [ ] Decide whether the old `campsite-finder` Vercel project can be archived (spec §9).

## 2. Risks to check

- [ ] **The login 401 ("JWT issued at future", `PGRST303`).** On Ralph's local stack, PostgREST v16.2 rejected 7 of 36 calls made with a just-issued token after 30 s or more of idle, and 0 of 799 calls under 30 s. It looks like PostgREST uses a stale "now" after idling, so a token minted a moment ago reads as "from the future". If production does the same, the first sign-in after a quiet spell fails: `login.component.ts` signs the camper back out with "Something went wrong signing in. Please try again." (a retry works). Supabase's help pages call it a known bug fixed in 14.18+, but v16.2 still does it locally. **Not checked on production.** Steps:
  1. Read production's API logs (`query_logs`, allowed read-only by hard rule 1) for 401s with `PGRST303`.
  2. If needed, about 10 sign-ins on production a minute apart. This needs a test account, so Shawn.
  3. If it's real: have the app retry that first call once on `PGRST303` (small, works on any version), or upgrade under Supabase Project Settings › Infrastructure.

  `ralphloop/seo-check.mjs`'s `signIn()` already works around it for the checks. The app doesn't. Also in `docs/next-loop-bugs.md` #11.

## 3. Data

- [ ] **RIDB and NPS data are stale.** Last synced 2026-10-11 (RIDB) and 2026-08-16 (NPS), and neither sync is scheduled. The weekly OpenStreetMap sync (state parks) is on.
- [ ] **The state pages are a snapshot from the last deploy.** New data shows only after a rebuild (any merge to `main`, or a redeploy in Vercel). The spec deferred weekly rebuilds on purpose (§2 non-goals) "until the park pages ship". Pair a scheduled rebuild (for example a Vercel deploy hook on a cron) with the item above. Needs a spec.
- [ ] **`ridb-sync` skips Bureau of Reclamation campgrounds** (no `BOR` in its agency map; found 2026-11-26). Its own small spec.
- [x] **Fort Ebey State Park's coordinate** (pin in TX, park in WA): live 2026-12-25 (PR #87; spec 1, **Fixes** #15).
- [ ] **9 Minnesota State campgrounds have no state** (`no_boundary`: their points fall outside the boundaries).
- [ ] **`nps-sync` 200 check:** retry once NPS's API stops returning 503.

## 4. Security and housekeeping

- [ ] **Supabase advisors triage:** 1 ERROR (PostGIS `spatial_ref_sys`), SECURITY DEFINER exposure to check, leaked-password protection off, 7 RLS initplan warnings, 4 unindexed foreign keys. Worth doing before marketing brings sign-ups. Details are in the Tongs cutover thread.
- [ ] **Leftover edge functions** `temp-verify-helper` and `temp-verify-helper-t5` (`-t5` has `verify_jwt` off). Delete or keep: Shawn. Lisa's suggestion is to delete both.
- [ ] **Admin-function smoke test** (invite, email change, account delete): no result recorded. Shawn.
- [ ] **Remove the `cs-seo` scratch clone** on Ralph (`~/scratch/cs-seo`, `~/scratch/cs-seo-push`) after section 1's checks.

- [ ] **Record who uses Campsites** (2026-12-29): the function and its backfill are in `20261230000300`, waiting for the `outdoor-db` push with Shawn's go. Then a small PR makes `UserService.loadProfile()` call it. Contract: spec 1, **Fixes** #20.

## 5. Small UI items (`docs/next-loop-bugs.md`)

- [ ] **Account: the Display name box is empty** when the page opens, though the account has a name (found 2026-12-27, live in production's code since before Task 24). `displayName` is a plain field set after an `await`, so nothing redraws it. A Tier S fix.
- [ ] **#9:** a list click on a tall card scrolls further than expected (seen, not diagnosed).
- [ ] **#10:** two location-message oddities, both live since before the SEO launch.
- [ ] **State page search description, one campground:** it would read "Map of 1 public campgrounds in …". No live state has only one (Rhode Island has the fewest, 2, on 2026-12-15). `seo-check` case 22 expects today's words, so change both together.
- [x] **State pages: no space after "By who runs them:" and "Nearby:"** (live since Task 18; seen 2026-12-15). **Fixed by Task 22, live 2026-12-19.**

## 6. Later (not scheduled)

- **National park pages** (`/national-parks/<park>`, 117): February, on the same prerender setup, with a separate spec (SEO spec §2).
- **State + agency pages:** after the park pages, if at all.
- **Admin state log and override screen:** `docs/next-loop-bugs.md` #7. The database side shipped with `0024`.
- **Beta testers**, when the time comes.
- **Encrypting the database backups off the machine:** parked (Shawn, 2026-11-21). Shawn runs gpg.
