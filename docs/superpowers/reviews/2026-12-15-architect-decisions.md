# Campsites Task 20: architect decisions (2026-12-15)

Task 20 is the frontend of Part A of the MDC design (`docs/superpowers/specs/2026-12-13-mdc-name-search-suggestions-design.md`): the new `STATE` words, the MDC credit, and working directions for MDC campgrounds. Frontend only; the database half (`0029`, `0030`, `mdc-sync`) has been live since 2026-12-14.

The Codex gate rules on these (Shawn, 2026-12-12). Only the deploys are Shawn's.

## Must answer before doloop.sh

- [ ] D1: **An MDC campground's Directions button opens MDC's area-map page, not directions.** The approved spec set `directions_url` to MDC's `Map_Link`, and it's live on all 234 areas. Checked 2026-12-15: the page is "Conservation Area Maps", with a PDF. Options: **A (default)** the app ignores an `mdc:` row's link in `toCampground`, so every screen falls back to Google Maps at the campground's point | B `mdc-sync` sends an empty `directions_url`, which needs an edge-function deploy and another forced production run | C leave it. Draft assumes A (task.md: Task 20, Step 1, item 1), because it fixes every screen in the deploy this task needs anyway. The stored link stays in `campgrounds` and `mdc_campgrounds.map_link`. If wrong: one line to change. The spec's table is amended to say this.

## Default stands unless the gate objects

D2: **State pages credit the sources they list.** The spec asks for MDC's credit on About only. But state pages show a credit whenever they list a `STATE` row, and it names only OpenStreetMap, so Missouri would credit MDC's data to OpenStreetMap. Draft: the OpenStreetMap credit when an `osm:` row is listed, and the MDC credit when an `mdc:` row is (task.md: Step 1, items 3–4). Other: About only, as the spec says.

D3: **About's story gains "and Missouri's conservation areas"** after "state parks and state forests in every state" (task.md: Step 1, item 5). The spec asks only for the credit line. Without it the story leaves out 234 listed places. Other: the credit line only.

D4: **Help's STATE button reads "(state parks, state forests and conservation areas)"** (task.md: Step 1, item 6). The spec doesn't mention Help, whose words should match the state pages. Other: leave Help as it is.

D5: **The credit's words:** "Missouri conservation area data from the Missouri Department of Conservation.", linking to `https://mdc.mo.gov/`. The spec gives no text. MDC's data is public, with a "no warranty" notice and no required wording.

D6: **The home page's words don't change** ("all 50 state park systems", "state parks" in its search description). The spec's wording change covers the state pages. The home page's line is launch marketing copy, so any change there is its own decision.

D7: **The long agency label also appears as the tag on each state-run row** of a state page, as "State parks & forests" does today. It wraps on a phone; `seo-check` case 24 requires no sideways scroll on Missouri's page at 390px.

## To know before the merges (Shawn's go)

**The live Missouri page needs Task 20 already.** Checked 2026-12-15: it lists all 234 conservation areas, counts them as "324 state parks", and credits only OpenStreetMap. Merging this plan's PR rebuilds the site but doesn't change that; Task 20's merge does. Keep the two merges close together.
