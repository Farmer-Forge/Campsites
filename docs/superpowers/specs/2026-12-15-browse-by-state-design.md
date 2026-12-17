# Campsites: reach the state pages from the Finder (Browse by state)

**Date:** 2026-12-15 · **Repo:** `Farmer-Forge/Campsites` · **Status:** approved by the Codex gate, round 2 (2026-12-15); amended the same day while the plan was being tested (where the link goes on a computer), and the plan PR's gate reviews the amendment · **Build:** one loop task (Task 21), `doloop.sh` only. Frontend only: no database change.

## Why

Shawn asked how to get from the home page to a state page (2026-12-15). For most visitors there is no practical way. The home page's "Browse by state" list belongs to the welcome text, which the Finder shows only while it looks for a location, or when location is blocked or fails. Once campgrounds load, the map and list replace it. The 51 state pages are useful for planning a trip somewhere else, but today they are reached mainly from search engines.

**Success:** with campgrounds on screen, a visitor reaches any state's page in two clicks, on a phone or a computer, and Help says how.

## Goals

- **G1.** A **Browse by state** link that is on the Finder whenever results are (except with the map maximized on a computer, see §1).
- **G2.** A page at `/campgrounds` listing all the states, which that link opens.
- **G3.** A way back up: each state page links to the list.
- **G4.** A Help section about browsing a state (Shawn, 2026-12-15: "it would need to be in the help files").

## Non-goals

- Campground counts, a map or a search box on the new page.
- Changing the Where filter, or what the Finder remembers.
- A new button in the header, or a link from About Us (About already links to Help).
- The empty District of Columbia page (bug #12, PR #73). That's a separate decision for Shawn. DC is listed here exactly as it is on the home page today.
- Name search (the MDC design's Part B).

## Anti-goals

- **Pushing the map or list down.** The Finder's filter bar must not gain a row. (On phones and tablets the link's own line moves the map 20px, the same at every width.)
- **Confusing the link with the Where filter.** Where narrows the Finder's own list; the link opens a different page. Help explains both.
- **Two copies of the state list that can drift.** The home page and the new page share one.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **1 (picked)** | **A link opening a new `/campgrounds` page: beside "Change location" above 900px, on its own line above the map at 900px and below** | Needs a small new page, and the link is in the template twice with one shown. It's on the first screen at every width, and the filter bar never changes. On phones and tablets the map moves down 20px. |
| 1a | The link beside the Where filter at every width (picked at first) | One link, next to the other state control. But at many widths, phones included, it pushes the filter bar onto another row. |
| 2 | The link beside "Change location" at every width | One link. On a phone it lands below the map, off the first screen. |
| 3 | A "States" button in the header | Seen on every page, but the header already wraps to three rows on a phone, and `help-check` holds it to one row for an admin at 1250px. |
| 4 | Keep the home page's list under the map and results | No new page, but on a computer the Finder fills the screen and scrolls inside itself, so there is no "under". |

**Measured** on the live site with a test link added (2026-12-15, Chromium, location allowed):

| Width | Filter bar today | With the link by Where | Link's distance from the top, by Where | Beside "Change location" |
|---|---|---|---|---|
| 1920 | 71px | 71px | 112px | 224px |
| 1440 | 120px | 121px | 112px | 273px |
| 1280 | 121px | 121px | 112px | 274px |
| 1024 | 121px | 124px | 112px | 274px |
| 390 | 334px | 334px | 333px | 1050px |

**What that first measurement missed.** It used five widths and the default labels. While the plan was being tested, measuring more widths showed that a link by Where pushes the filter bar onto another row, about 50px, at many of them: about 1,580–1,760px on computers, 406–512px on phones (most large ones) and around 834px on tablets. That breaks the first anti-goal. So the link is never in the filter bar. On computers it's beside "Change location", and on phones and tablets it has its own line above the map. The check now measures every second width from 320 to 1920px.

## Design

### 1. The Finder's link

Above 900px, over the results list, after "Use my device location":

```
4695 campgrounds  nearest first
Change location   Use my device location   Browse by state
```

At 900px and below, where the list is under the map, on its own line between the filter bar and the map:

```
[ Reset filters ]  [ Saved v ]
- - - - - - - - - - - - - - - -
Browse by state
+------------- map ------------+
```

- A plain text link to `/campgrounds`, in the app's link style, at least 24px high so it's easy to tap.
- Exactly one shows at any width. The other is `display: none`, so screen readers and the Tab key skip it too.
- It shows whenever results do, with one exception: with the map maximized above 900px, the whole results side is hidden, this link and "Change location" included. Restoring the map brings it back. When location is blocked or fails, the bar is hidden, but the home page's own list is on screen instead.

### 2. The page `/campgrounds`

```
Campgrounds by state
Pick a state to see every public campground in it, on a map and in a list.

Alabama        Alaska         Arizona        Arkansas
California     Colorado       …
```

- **Heading:** "Campgrounds by state". **Intro:** as above.
- **The list:** the home page's 51 links, in the same order. The grid moves out of `HomeIntroComponent` into a shared component that both pages use. The home page keeps its "Browse by state" heading and looks the same.
- **Search tags:** title "Campgrounds by State | Campsites"; description "Pick a state to see its public campgrounds on one map: national parks, national forests, BLM land, Army Corps lakes and state lands."; canonical `https://campsites.forgeoutdoors.app/campgrounds`.
- **Prerendered** like the other public pages, and added to `sitemap.xml` (54 pages become 55). An unknown `/campgrounds/<name>` is still a 404.
- **Routes:** `/campgrounds` gets its own entry in `app.routes.ts` and `app.routes.server.ts`, placed just before `campgrounds/:state`. The two can't collide: `campgrounds/:state` needs two URL segments, so it never matches `/campgrounds` (which is a 404 today), and the new one-segment route never matches `/campgrounds/<name>`. An unknown state keeps falling through `canMatch` to "Page not found".

### 3. State pages

After the **Nearby** links, a link to `/campgrounds` reading **All states**.

### 4. Help

A new section, **"See every campground in a state"** (id `states`), after "Narrow the list". It also joins "Jump to a question", making ten sections:

1. On the **Campsites** page, choose **Browse by state** and pick a state. It's above the list on a computer, and above the map on a phone.
2. The state's page shows all its campgrounds on a map and in a list, with links to book and directions.
3. To use the filters, choose the red "Open … in the finder" button on that page. It opens the Finder showing just that state.
4. **All states** takes you back to the list of states.

The WHERE step in "Narrow the list" stays as it is. "Open … in the finder" isn't bold, because the app builds that label from the state's name and `help-check` case 4 accepts only labels that appear whole in the app.

### 5. A page opens at its top

Found by the plan's review. Pages scroll inside the app's main area, not the window, and nothing resets it when the page changes. On a phone, Texas or Wyoming, picked low in the list, would open already scrolled past the heading. So a new page now starts at its top, anywhere in the app. An address with a `#section` is left alone, because Help goes to the section itself. It's one rule in `app.ts` (spec 2, change #9).

## Constraints

- **Order:** after Task 20 (PR #77), which also edits Help and the state page, and before name search (Part B), which adds its box to the top of the same filter bar.
- **Specs to amend in the plan PR:** the SEO design (§5.2 pages, §5.4 sitemap, §5.5 home page, §5.6 state pages), spec 2 (app shell, change #9), spec 3 (Finder, the filter bar) and spec 9 (Help's sections).
- Every merge to `main` deploys, so the task's merge needs Shawn's look at the preview and his go.

## How we'll know it works

Checks, which the plan adds or updates (each break-tested):

- **Finder, with results, at every second width from 320 to 1920px, and 901px:** exactly one visible "Browse by state" link, 24px high, all of it tappable, on the first screen. Above 900px it's beside "Change location"; at 900px and below it's on its own line above the map. The filter bar is exactly as tall as without the link. At 900px and below the map and list are at most 20px lower; above 900px the map doesn't move and the list moves at most 4px. At 1280px and 390px, clicking it opens `/campgrounds`.
- **`/campgrounds`:** prerendered, with its heading, tags and canonical, and the same 51 links in the same order as the home page. It doesn't scroll sideways at 390px, and has no console errors.
- **Routes:** `/campgrounds` shows the list page, `/campgrounds/missouri` shows Missouri, and `/campgrounds/nowhere` shows "Page not found", both opened directly and reached by a link inside the app.
- **Sitemap** (`seo-check` case 8): `sitemap.xml` holds exactly these 55 URLs: `/`, `/about`, `/help`, `/campgrounds` and the 51 state pages.
- **Prerendered build, checked separately:** the build reports "Prerendered 55 static routes", and each of those 55 URLs has its own HTML file with its heading in it.
- **State pages:** all 51 link to `/campgrounds`.
- **Opening at the top,** at 390px: Wyoming, picked from the bottom of the list, and the list, opened from the bottom of Wyoming's page, each open unscrolled with the heading in view.
- **Help** (`help-check` cases 2 and 4, whose nine hard-coded sections become ten): the ids are `find`, `filters`, `states`, `saved`, `map`, `favorites`, `trips`, `account`, `no-longer-listed`, `contact`, in that order, and "Jump to a question" lists the same ten, each linking to `/help#<id>`. `/help#states` opens at the new section. Case 4's rule is unchanged: every bold name is a whole label a reader can see in the app.
- **On the Vercel preview:** `/campgrounds` and `/campgrounds/missouri` return 200 with their own headings, and `/campgrounds/nowhere` returns 404. The local check server can't prove this: `/campgrounds` is both a page and a folder of pages, which Vercel may serve differently. Lisa checks it on the preview before asking for the go.
- The existing header, saved-filter, state, map, scroll and console checks still pass.

## Left to the builder

File and component names, and the link's exact spacing.
