# Plan adversary: ralphloop/task.md (Task 15, Help page), round 1, 2026-11-29

**Verdict:** 2 High, 2 Med, 4 Low. Architect can fix: 7. Decision for Shawn: 1.

Inputs read: Task 15 and the Review Focus in `ralphloop/task.md` (working tree of `plan/task-15-help` against `origin/main` `07f0ad4`), `ralphloop/help-check.mjs`, the `console-check.mjs` diff, the spec 2 / spec 9 / Design.md diffs, the approved design `~/plans/2026-11-29-campsites-help-page-design.md`, `create-new-project.md`, and on `main` the source of every component the Help page describes. `docs/superpowers/reviews/2026-11-29-architect-decisions.md` was **not** read: the skill keeps the adversary away from the architect's notes. There is no `retro-findings.md` in the repo.

Lisa's claims, probed:
- **The embedded files are byte-identical to the tested ones: confirmed.** A script pulled the three new files out of Step 1 and applied the six snippet edits in Steps 1–2 literally to `main`'s files. All nine sha256 prefixes match the Self-Review Notes, and so does `help-check.mjs` (25cfdeabec77). Each anchor matched exactly once, so the edits have only one reading.
- **The 7/7, red-check and break-test results were not reproduced.** There's no Node on Lisa, and the review is read-only. Reading the code gives the same red result on `main`: `/help` is the 404 page, so cases 1–5 fail and 6–7 pass.

## Findings

### F1. Five of the Help page's bold "labels" aren't on screen, so a reader looks for buttons that don't exist
- **Severity:** High
- **For:** architect can fix
- **Where:** Task 15, Step 1 (help.component.html: `#map` step 3, `#trips` step 4)
- **Failure:**
  - "Enlarge map" is only the `aria-label`/`title` of an icon button. The screen shows a window icon.
  - "Show list" is only that same button's `title` while the map is big, and a phone shows no tooltips. A reader looks for a second control called "Show list" that doesn't exist.
  - "Move up" and "Move down" are `aria-label`s on bare arrow buttons (`trip-detail.component.html`).
  - The trip page's button says **Delete trip**, not "Delete". The Trips list's button does say "Delete".
  - Case 4 passes all five, because the strings are in the JS (see F3).
- **Fix:** Describe icon controls by what the reader sees: "the square button at the top right of the map makes it bigger; tap it again to bring the list back"; "the up and down arrows on each stop change the order". Use **Delete trip** on the trip's page. Add these icon-only names to `NOT_LABELS`, or check them as described names rather than visible ones.
- **Evidence:** reasoning only (read `campground-map.component.ts` `paintSizeButton`, `trip-detail.component.html`, `trips-list.component.html`)

### F2. Three how-tos describe the Finder's happy path where the app behaves differently
- **Severity:** High
- **For:** architect can fix
- **Where:** Task 15, Step 1 (help.component.html: `#find` steps 2–3, `#map` step 2, `#no-longer-listed` step 2)
- **Failure:**
  - **Location blocked on first visit.** This is the case the readers most need help with. `pageError` is set, so the Finder shows no filter bar, no map and no **Change location** button. Instead it shows the Latitude/Longitude form and **Use my device location** directly. "Choose Change location" and "right-click any spot on the map" both describe controls that aren't there.
  - **View details on other maps.** "Tap a pin … then View details ▸" does nothing on the Favorites and Trip maps: neither page binds `(viewDetails)`, so the popup just closes.
  - **No longer listed.** "You can't add it to a new trip" implies existing trips still work. In fact the +, the plan tick, the popup's "Add to trip…" and the trip page's add list all refuse retired campgrounds, so it can't be added to any trip.
- **Fix:**
  - `#find`: split it. "If you blocked your location, the Finder shows two boxes: type a **Latitude** and **Longitude** and press **Search this location**." Change location and the map's right-click apply once results are showing.
  - `#map`: say "on the **Finder** map", or "tap a campground in the list to open its details" (that works everywhere).
  - `#no-longer-listed`: "you can't add it to a trip".
- **Evidence:** reasoning only (read `finder.component.html`/`.ts` `loadNearest`, `favorites.component.html`, `trip-detail.component.html`/`.ts` `addable`, `campground-table.component.ts`)

### F3. Case 4 ("the words match the app") can't fail for most of the labels it claims to guard
- **Severity:** Med
- **For:** architect can fix
- **Where:** `ralphloop/help-check.mjs` case 4; Review Focus 1; the Check script paragraph ("so a renamed button fails it")
- **Failure:** The check is a case-sensitive substring test against every JS file except the Help chunk, vendor code included (PrimeNG, supabase-js, Leaflet). It also matches strings that are never visible: `aria-label`, `title`, placeholders. That is how F1's five names pass. Short or common names pass whatever the button says:
  - "Delete" is found in "Delete trip", "Delete Account" and `'Delete ' + name`;
  - "Sign in" is found in "Sign in to save filters";
  - "Add", "Save", "Remove", "Saved" and "STATE" are found in many strings.

  So renaming the header's Sign in, the trip page's Remove, or the Save button still passes. The break-test ("Save Name" → "Save name") only shows that long, unique labels are caught. Entities and non-ASCII are fine as written: Angular decodes `&amp;` at compile time and DOM `textContent` is decoded too. Whether "…", "▸" and "✕" survive depends on the builder's UTF-8 output, which Lisa's 7/7 run implies but this review couldn't confirm.
- **Fix:** Judge visible text instead. For each section, open the page where its labels live (Finder signed in with a saved-filter menu open, Favorites, a trip, Account, Login/Signup). Require each bold name in the `innerText` of a visible button, link, label or heading there, or in a placeholder for the named boxes. If that's too costly, at least require quote-bounded literals (`"Remove"`/`'Remove'` after trimming), drop vendor chunks from the haystack, and don't count matches inside `aria-label`/`title` attributes. Then soften the "a renamed button fails it" claim to match what's checked.
- **Evidence:** reasoning only (read `help-check.mjs` lines 210–218 and the components above)

### F4. As the admin, the header wraps to two rows between 1240px and about 1262px
- **Severity:** Med
- **For:** decision for Shawn
- **Where:** Task 15, Step 2.2 (`app.scss` media block); spec 2 change #7; `header-check.mjs` case 7 widths
- **Failure:** The plan's own measurements give the gap:
  - Task 11 measured one row as the admin down to 1052px without the CAMPSITES label. With the label it needed about 1212px.
  - The "?" adds about 50px, so the admin header with the label now needs about 1262px.
  - The tightening (and the hidden label) stop at 1240px. Between 1240 and about 1262px the label returns, the pills widen again, and the header wraps.
  - `header-check` tests only 1280 and 1100 as the admin, so this band is never measured.
- **Fix:** Shawn: which do you want?
  - (a) Extend the tightening up to about 1300px, so the label shows with tighter pills.
  - (b) Raise the label's hide breakpoint from 1240 to about 1270px.
  - (c) Accept a two-row admin header in that band.

  For (a) or (b), the architect re-measures the band and adds a 1250px admin width to `header-check.mjs` case 7.
- **Evidence:** reasoning only (arithmetic from Task 11's Round 2 notes and this task's "the '?' cost about 50px"; no browser on Lisa)

### F5. Case 3 tests only the last jump link and doesn't check that Back to top moves focus
- **Severity:** Low
- **For:** architect can fix
- **Where:** `help-check.mjs` case 3; Review Focus 3
- **Failure:**
  - The design asks that each jump link bring its section into view. The check clicks only `#contact`, the last section, which is where "scroll to the end" would land anyway. A `jump()` that scrolls `.app-main` to the bottom and focuses the target would still pass.
  - Spec 9 says the links "move focus to the heading". For Back to top that means the h1, and `back.focused` is collected but never judged.
- **Fix:** Also click a middle link (for example `#favorites`) and require its heading near the top of `.app-main`, with focus on it. Judge `back.focused` too.
- **Evidence:** reasoning only

### F6. The `#id` hrefs resolve against `<base href="/">`, so they point at the Finder
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 15, Step 1 (help.component.html jump and back links)
- **Failure:** `href="#find"` resolves to `/#find`. Middle-click, "open in new tab", or a copied link opens the Finder, not Help. A link like `/help#saved` (for example, emailed by the admin in reply to "Still stuck?") opens Help at the top, because nothing reads the fragment on load.
- **Fix:** Either use `[href]="'/help#' + id"` (and update case 2's `#id` attribute checks to match) and scroll to `route.fragment` once on init, or record it as accepted in Out of Scope.
- **Evidence:** reasoning only

### F7. Plain-language gaps: several how-tos skip a step a first-time reader needs
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 15, Step 1 (help.component.html)
- **Failure:**
  - `#account` never says to press **Sign Up**.
  - `#account` doesn't name the password button (**Update Password**).
  - `#trips` says "On a trip's page" but never says how to get there (**Trips**, then **Open**).
  - `#favorites` bolds "Add a note" as if it were a button. It's a text box, saved when you tap away.
  - Nowhere says that tapping a campground in the list opens its details, which is the main way to reach Reserve and Directions.
- **Fix:** Add those words. Each new bold name is a real visible label.
- **Evidence:** reasoning only (read `signup`, `account`, `trips-list`, `campground-table` sources)

### F8. The spec references don't line up
- **Severity:** Low
- **For:** architect can fix
- **Where:** spec 2 (app-shell) change #7; help.component.ts and help-check.mjs header comments; project `CLAUDE.md`
- **Failure:**
  - "Spec 2 change #7" is numbered as item 7 inside **Change #6**, next to an existing item 7 (the About eyebrow). It also sits under Change #6's line "routes, guards, nav items and behaviour don't change", which it contradicts. The worker is told to "read spec 2's Change #7" and finds no such heading.
  - The component and the check say "spec 9, change #3". Spec 9's change #3 is "Stats refresh after deleting a user".
  - `CLAUDE.md` says post-launch features are recorded in spec 1's **Fixes**, and Help isn't recorded there.
- **Fix:** Make it a `## Change #7: Help` section of its own in spec 2, and cite "spec 9, Help" in both comments. Add a spec 1 Fixes entry, or a CLAUDE.md line, that records the Help page as approved (2026-11-28).
- **Evidence:** reasoning only

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | Clean. Frontend only: no table, RPC, grant or new data path. The Help page uses no `innerHTML`, and the only dynamic value is a fixed mailto. |
| 2 Interfaces | Clean. Every Consumes exists on `main` (`.nav-pill`, `.app-main`, `rt-content`/`rt-title`/`rt-page-card`/`rt-heading`, About's `.contact` with `&.credits`, the brand title strategy). The ids in Produces match the template and the check. |
| 3 Dark code | F8. Otherwise none: every edit is a literal snippet with a unique anchor. A script applied them and reproduced all nine claimed hashes. |
| 4 Verification | F3, F5. The red check's expected lines match what `main` would produce (cases 1–5 fail, 6–7 pass). Case 5's `a[href="/help"]` set on About also includes the header "?", which is harmless because the case uses `includes`. |
| 5 Snippets | Not run: no Node or esbuild on Lisa, and ESLint wasn't run either. Applied by script against `main`: anchors unique, results equal to Lisa's tested files. No SQL. |
| 6 Loop fit | Clean. `doloop.sh` only, one PR, QC is outside the loop, and the check script ships in the plan PR. The plan PR must merge to `main` before the loop runs, or Step 3's "exactly nine files" diff also lists `help-check.mjs` and the docs. |
| 7 Defaults and retro | Clean. Nav stays owned by the shell (`app.html`), not the pages. There's a QC list. The core-plan defaults are N/A (Campsites excludes them). No `retro-findings.md` exists. |
| 8 Blast radius | F4. The header is on every page, and the 640–1240px tightening changes every user's nav spacing (Shawn's option A). `console-check.mjs` is the gate for every step and now loads `/help`, which is the 404 page until Step 1. That's harmless. The Task 15 merge deploys to production (Shawn's go). No DB, `auth.users` or shared-schema touch. |
| 9 Free pass | F1, F2, F6, F7: the content against the real app, read as a non-technical user. Accessibility otherwise holds: one h1, labelled sections, focusable headings, a 44px named "?", the global `:focus-visible` ring. |
