# Campsites Tasks 16–18: architect decisions (2026-12-05)

Tasks 16–18 make the public pages findable by search engines (design `docs/superpowers/specs/2026-11-30-seo-launch-design.md`, approved by Shawn 2026-11-30, launch option B). Task 16: prerendering and search tags. Task 17: the home intro, a calmer location prompt, About's story, `robots.txt` and `sitemap.xml`. Task 18: a page for each state. Frontend and Vercel settings only: no database change.

## Must answer before doloop.sh

- [x] D1: **The loop rewrites `vercel.json` in Task 16** (hard rule 2 says the loop never changes it). The new routes point at `index.csr.html`, which exists only once Task 16's build makes it, so Lisa can't put the file in this plan's PR: on today's `main` every page would 404. Options: **A (default)** the loop writes exactly Task 16 Step 2's content, and CLAUDE.md's hard rule 2 gets a one-time exception (in this PR); `ratify` and Lisa's byte check hold it to that content | B Lisa pushes `vercel.json` onto the Task 16 branch by hand before the merge. **Shawn picked A (2026-12-06).** `ratify-prompt.md` gets the matching exception (plan adversary F1). (task.md: Task 16, Step 2; CLAUDE.md hard rule 2; `ralphloop/ratify-prompt.md`.)
- [ ] D2: **Each task merges, and deploys, on its own,** each with your go in chat, as usual for `main`. Task 16 needs a look at its Vercel preview first (deep links, `/no-such-page`), because `vercel.json` changes. Other: hold all three and merge them together before Dec 23. (Design §6 dates: Task 16 by Dec 16, Tasks 17–18 by Dec 23.)

- [x] D18: **"Open <State> in the finder" with location blocked** (plan adversary F2). Options: A search at once from the middle of the state | B keep asking for location first. **Shawn picked A (2026-12-06).** `us-states.ts` gets a `center` for each state, and `seo-check` case 17 runs with location blocked. **Amended 2026-12-08 (code review):** a visitor who already allows location searches from where they are, and the middle of the state is used only otherwise, so it never becomes the tab's saved location; `?state` leaves the address for any value. (task.md: Task 18, Step 2.)
- [x] D19: **Filters remembered from an earlier visit** (plan adversary F3). Options: A the link shows every campground in the state (all agencies, all parks, any distance), and `?state` leaves the address once applied | B keep the saved agency and park filters. **Shawn picked A (2026-12-06).** Case 17 plants NPS only, Yosemite, near me 50 miles, California, and requires all agencies, no park filter, any distance, and the address `/`. (task.md: Task 18, Step 2.)
- [x] D20: **States with no campgrounds** (plan adversary F4). Options: A keep them in the home grid and the sitemap, `noindex` | B leave them out, which means generating the sitemap from the data. **Shawn picked A (2026-12-06).** The dev seed has none in DC, Delaware and Rhode Island; production's counts weren't checked (Lisa's read access was refused), so Search Console may list a few pages as "excluded by noindex", which is harmless.

## Default stands unless you object

D3: **No hydration.** The browser builds each page again over the prerendered HTML instead of adopting it. Hydration would need every component (PrimeNG's multiselect, the map, the header) to render identically in Node; the gain is a smaller first paint, which search doesn't need. `seo-check` case 3 requires one header and one h1 after the browser takes over. (task.md: Task 16.)

D4: **The home intro shows only until the Finder has results** (while it locates you, when location is blocked, and in the prerendered page search engines read). Once the map and list come, they have the page as today. The design says "under the finder"; putting the intro and the 51-link grid under the map would push the list down for every returning visitor. Other: always show it below the list. (task.md: Task 17, `home-intro.component.ts`; Task 18 adds the grid inside it.)

D5: **State data comes through a route resolver at prerender time,** from the same `nearest_campgrounds` RPC the Finder uses (all agencies, any distance, `state_filter`), handed to the browser in the page (TransferState). The design (§5.6) said a Node script would write a JSON file before the build. The resolver needs no second code path, and its counts always equal the Finder's (0,0 and retired rows left out, as the Finder does). `sitemap.xml` is a static file listing the 51 fixed slugs; `seo-check` case 8 requires it to match the prerendered pages exactly. The design's §5.6 is amended to say this. (task.md: Task 18, `state-pages.service.ts`.)

D6: **Page weight.** A state page carries its list three times: the HTML list, the JSON-LD and the TransferState hand-off. Utah is about 390 KB of HTML and California about 850 KB (roughly 50 KB and 100 KB gzipped, as Vercel serves them). Accepted for launch. Other: drop the hand-off and let the browser fetch the rows again (one RPC per state page view).

D7: **A state with no campgrounds keeps its page but gets `noindex`** (the home grid links all 51; a thin page isn't indexed). See D20: the dev seed has none in DC, Delaware and Rhode Island.

D8: **Map popups on state pages have no "Add to trip…"** (the map's new `tripActions` input, default on). A state page has no trip picker. "View details" scrolls the list to that campground. Other: add the trip picker to state pages.

D9: **The state description's last sentence is "With links to book and directions."** The design's §7 template promises more than every row has (not every campground has a booking link). The intro sentence and title follow §7 exactly, and the title drops " | Campsites" when it's over 60 characters.

D10: **About's story drops §7's last sentence about the email address,** because the contact section right below already shows it. The story ends "Campsites is part of Forge Outdoors, a small set of camping tools from Farmer Forge." The tagline "Because it sounded fun." is gone; its words live on in the story's first paragraph.

D11: **The calm prompt follows the error, not the browser's permission state.** Browsers report "prompt", not "denied", after a dismissed request, so keying on the permission state left it red. Only a denied location (code 1) is calm; a timeout or an unavailable position stays an error.

D12: **Neighbours are land borders** (`us-states.ts`). Alaska links to Washington, Hawaii to California, DC to Maryland and Virginia. The design said "their nearest few"; one each for Alaska and Hawaii keeps the links honest.

D13: **The share image is Lisa's placeholder** (`public/og-image.png`, 1200×630, teal with the badge, "Campsites", "Every public campground, one map"), shipped in this plan's PR so the tags never point at nothing. The real image replaces the file, by hand, whenever it's ready.

D14: **Canonical links and share tags use `https://campsites.forgeoutdoors.app`** from Task 16 on. The domain move (design §5.1, done by others) is live: Shawn confirmed on 2026-12-06 that the domain answers in a browser. So Task 16 can merge as soon as it's ready.

D15: **Builds always pass `--configuration production,local`** (Global Constraints, `style-task.md`). A plain `ng build` now fails with "supabaseUrl is required".

D16: **`scroll-check` case 3 may be rerun once.** While this plan was checked, case 3 (View details at 75% zoom, 390px) failed once in 13 runs, on the Task 16 build's first run. It passed the next four runs on that build, and every run on `main`, Task 17 and Task 18. Each Step 3 allows one rerun of a lone FAIL 3; two in a row is BLOCKED. Other: no rerun, and the step blocks on the first FAIL.

D17: **Known risk, not fixed here: paging over ties** (plan adversary F6). `CampgroundsService.getNearest` (Task 5) pages through `nearest_campgrounds` 1,000 rows at a time, and the RPC orders by distance only. Two campgrounds at the same spot that straddle a page boundary could come back one twice and the other not at all. The dev seed has 77 shared coordinates covering 373 rows, but its biggest state is California with 739 rows, so no check ever reaches a second page. Only production states over 1,000 rows can hit it, and the Finder has had the same risk since Task 5. Options: **A (default)** accept for launch, and Lisa spot-checks California's count against the Finder after Task 18 deploys (the launch checks) | B an additive migration `0029` that adds `id` as the tie-breaker in `nearest_campgrounds`'s `ORDER BY`. That fixes the Finder too, but it's a hosted migration, your go, a separate PR.