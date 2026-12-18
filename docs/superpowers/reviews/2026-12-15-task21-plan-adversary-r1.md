# Plan adversary: ralphloop/task.md (Task 21 only), round 1, 2026-12-15

**Verdict:** 0 High, 4 Med, 2 Low. Architect can fix: 3. Decision for the gate: 3.

## Findings

### F1. With the map maximized on a computer, the Finder has no "Browse by state" link
- **Severity:** Med
- **For:** decision for the gate
- **Where:** Task 21, Step 1 items 7, 8 and 11; `seo-check` case 26; the design's G1 and §1 (amended placement)
- **Failure:** above 900px the only shown link is inside `.rt-side`, which `.rt-map-layout--max` hides, and the choice is remembered for the browser tab. Results are on screen with no link at all, against G1 ("on the Finder whenever results are") and Help's "It's above the list on a computer". Case 26 never maximizes the map, so it passes.
- **Fix:** Accept it or keep a link there? Options: (a) accept, since the reader hid the list, and say so in the design's §1 and G1, spec 3 #16 and Review Focus 11; (b) show the filter-bar link while the map is maximized, allowing the extra row at some widths, with a case 26 step for it. No architect default is recorded.
- **Evidence:** confirmed (built the plan's text, Chromium: visible links go from 1 to 0 on maximizing at 1280, 920 and 901px; at 390px the link stays)

### F2. On a phone, picking a state from the lower half of /campgrounds opens its page already scrolled past the heading
- **Severity:** Med
- **For:** decision for the gate
- **Where:** Task 21, Step 1 items 3 and 4; `seo-check` case 27
- **Failure:** `.app-main` scrolls, not the window, and nothing resets it on navigation. Texas at 390x844 opens at scrollTop 273 with the h1 hidden (Wyoming too; Missouri at 390x664 opens at 268). The same gap is live on the home page's list, but this task makes the list the main route, and case 27 reads only the h1's text, so it passes.
- **Fix:** Fix it here or log it? Options: (a) reset `.app-main`'s scroll on forward navigation in this task (a change to the app shell, one more file in the exact list, and a case 27 assertion that the h1 is in view after picking Wyoming); (b) leave it out, and add it to `docs/open-work.md` and Out of Scope. No architect default is recorded.
- **Evidence:** confirmed (built the plan's text, Chromium: Georgia, Missouri, Texas at four viewports, plus Wyoming at 390x844)

### F3. The new shared component needs a Design.md entry that the plan forbids
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 21, **Files** ("No other file"), Step 1 item 1, Step 2 (the exact 11-file list and the `style-task.md` self-check)
- **Failure:** `app-state-links` is a new component in `src/app/shared/ui/`. Worker rule 8 and the self-check that Step 2 orders require a matching `Design.md` entry in the same step. Adding it breaks the 11-file list, and skipping it fails the self-check, so a literal worker can't tick Step 2 honestly and may write BLOCKED.
- **Fix:** Either add the `app-state-links` row to `Design.md`'s Shared components table in this plan PR and say so in Step 2, or add an exact `Design.md` replacement to Step 1 and make the list 12 files.
- **Evidence:** confirmed (read `style-task.md`, worker rule 8 in `doloop.sh`, and `Design.md`'s table, which has no such row)

### F4. The Vercel preview check that Review Focus 11 relies on isn't in the task
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 21 QC; Review Focus 11 ("only the Vercel preview proves how Vercel serves it (QC, by Lisa)")
- **Failure:** the QC list has no such item. If Vercel serves the `campgrounds` folder differently from `serve-spa.mjs`, the link works inside the app while a reload, a shared link or a search visit to `/campgrounds` gets a 404, and every listed check is green.
- **Fix:** Add a QC bullet, marked for Lisa before asking for the go: on the preview, `/campgrounds` and `/campgrounds/missouri` return 200 with their own h1 in the raw HTML, and `/campgrounds/nowhere` returns 404.
- **Evidence:** confirmed that the bullet is missing; the Vercel behavior itself is reasoning only

### F5. New Help text uses "Campsite Finder", which the step's own self-check bans
- **Severity:** Low
- **For:** decision for the gate
- **Where:** Task 21, Step 1 item 11; the design's §4, step 1
- **Failure:** the self-check's last box wants the spec's exact text and also says "Campsite Finder" never appears in the UI, so the box contradicts itself here. The header button a reader must find says "Campsites" (Task 19), so the new sentence names a page that isn't labelled that way.
- **Fix:** Which wording? Options: (a) "On the **Campsites** page, choose …" in the design and the plan; (b) keep it, matching Help's existing "Open the Campsite Finder" that Task 19 left out, with a line in Step 2 saying the phrase is intended. The plan's default is (b) without that line.
- **Evidence:** confirmed (read `style-task.md`, `app.html`, `help.component.html`)

### F6. CLAUDE.md's list of approved features still leaves out Browse by state
- **Severity:** Low
- **For:** architect can fix
- **Where:** `CLAUDE.md`, "What this project is" ("No other new features, except …"; "Other new ideas wait for V1.2"), read with `ratify-prompt.md` item 3
- **Failure:** ratify is told to reject features beyond those the specs and `CLAUDE.md` list as approved. The exception list names Help, the SEO launch and the header change, but not this one; only the status section mentions Task 21. This matters only if the ratifier reads that list strictly.
- **Fix:** Add "and Browse by state (2026-12-15; the design doc, spec 3 change #16, Task 21; frontend only)" to that sentence in this PR.
- **Evidence:** confirmed that the text is missing; the rejection is reasoning only

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | N/A: no table, function, grant, auth or data change; the new page reads no data |
| 2 Interfaces | clean: `US_STATES`, `PageSeo`, the home nav, `SECTIONS` and the Finder's existing `RouterLink` use all match |
| 3 Dark code | F3 |
| 4 Verification | F1, F2, F4 |
| 5 Snippets | clean: all 16 replacements matched exactly once; lint clean; "Prerendered 55 static routes."; help-check 7 of 7; seo-check cases 25–27 pass. Run on Lisa against a mock REST server, with one click in a scratch copy of seo-check changed. Cases 14, 16 and 22 failed there because of the mock's missing OSM rows and that changed click, so they're not judged. Not run: the header, saved, state, map and scroll checks, `app-check.sh` and the database gate (they need the real stack, which was in use) |
| 6 Loop fit | F3, F4 |
| 7 Defaults and retro | not run: `create-new-project.md` and retro items weren't in the files given for this one-task review |
| 8 Blast radius | F2 (the app shell's scrolling area, shared by every page). `help-check` failing on `main` until Task 21 merges is recorded as D4 |
| 9 Free pass | F5, F6. No wording from the old placement is left in the design, spec 3, spec 9, the SEO design, Help, case 26 or Review Focus 11 |

## Architect's answers (Lisa, 2026-12-15)

- **F1:** accepted as designed, and now written down (design G1 and §1, spec 3 change 16, Review Focus 11, D5).
- **F2:** fixed in this task: `app.ts` opens each page at its top (design §5, spec 2 change #9, D6). Case 27 now opens Wyoming from the bottom of the list, and the list from the bottom of Wyoming.
- **F3:** fixed: this PR adds the `app-state-links` row to `Design.md`, and the task says so.
- **F4:** fixed: the QC list has the preview check, for Lisa.
- **F5:** fixed: Help says "On the **Campsites** page" (D7).
- **F6:** no change needed. `CLAUDE.md` already allows "the behavior changes in specs 2 and 3's 'Changes from V1' sections", and this task's are spec 3 change 16 and spec 2 change #9. The task's own header also records Shawn's request.

After this review, `/code-review` found that the phone link beside WHERE added a filter-bar row at 406–512px and around 834px, which case 26's sample widths missed. The link moved to its own line above the map, and case 26 now sweeps the widths.
