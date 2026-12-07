# Campsites Tasks 16–18: architect decisions (2026-12-05)

Tasks 16–18 make the public pages findable by search engines (design `docs/superpowers/specs/2026-11-30-seo-launch-design.md`, approved by Shawn 2026-11-30, launch option B). Task 16: prerendering and search tags. Task 17: the home intro, a calmer location prompt, About's story, `robots.txt` and `sitemap.xml`. Task 18: a page for each state. Frontend and Vercel settings only: no database change.

## Must answer before doloop.sh

- [ ] D1: **The loop rewrites `vercel.json` in Task 16** (hard rule 2 says the loop never changes it). The new routes point at `index.csr.html`, which exists only once Task 16's build makes it, so Lisa can't put the file in this plan's PR: on today's `main` every page would 404. Options: **A (default)** the loop writes exactly Task 16 Step 2's content, and CLAUDE.md's hard rule 2 gets a one-time exception (in this PR); `ratify` and Lisa's byte check hold it to that content | B Lisa pushes `vercel.json` onto the Task 16 branch by hand before the merge. (task.md: Task 16, Step 2; CLAUDE.md hard rule 2.)
- [ ] D2: **Each task merges, and deploys, on its own,** each with your go in chat, as usual for `main`. Task 16 needs a look at its Vercel preview first (deep links, `/no-such-page`), because `vercel.json` changes. Other: hold all three and merge them together before Dec 23. (Design §6 dates: Task 16 by Dec 16, Tasks 17–18 by Dec 23.)

## Default stands unless you object

D3: **No hydration.** The browser builds each page again over the prerendered HTML instead of adopting it. Hydration would need every component (PrimeNG's multiselect, the map, the header) to render identically in Node; the gain is a smaller first paint, which search doesn't need. `seo-check` case 3 requires one header and one h1 after the browser takes over. (task.md: Task 16.)

D4: **The home intro shows only until the Finder has results** (while it locates you, when location is blocked, and in the prerendered page search engines read). Once the map and list come, they have the page as today. The design says "under the finder"; putting the intro and the 51-link grid under the map would push the list down for every returning visitor. Other: always show it below the list. (task.md: Task 17, `home-intro.component.ts`; Task 18 adds the grid inside it.)

D5: **State data comes through a route resolver at prerender time,** from the same `nearest_campgrounds` RPC the Finder uses (all agencies, any distance, `state_filter`), handed to the browser in the page (TransferState). The design (§5.6) said a Node script would write a JSON file before the build. The resolver needs no second code path, and its counts always equal the Finder's (0,0 and retired rows left out, as the Finder does). `sitemap.xml` is a static file listing the 51 fixed slugs; `seo-check` case 8 requires it to match the prerendered pages exactly. The design's §5.6 is amended to say this. (task.md: Task 18, `state-pages.service.ts`.)

D6: **Page weight.** A state page carries its list three times: the HTML list, the JSON-LD and the TransferState hand-off. Utah is about 390 KB of HTML and California about 850 KB (roughly 50 KB and 100 KB gzipped, as Vercel serves them). Accepted for launch. Other: drop the hand-off and let the browser fetch the rows again (one RPC per state page view).

D7: **A state with no campgrounds keeps its page but gets `noindex`** (the home grid links all 51; a thin page isn't indexed). On the dev seed every state has some; in production all 51 do today.

D8: **Map popups on state pages have no "Add to trip…"** (the map's new `tripActions` input, default on). A state page has no trip picker. "View details" scrolls the list to that campground. Other: add the trip picker to state pages.

D9: **The state description's last sentence is "With links to book and directions."** The design's §7 template promises more than every row has (not every campground has a booking link). The intro sentence and title follow §7 exactly, and the title drops " | Campsites" when it's over 60 characters.

D10: **About's story drops §7's last sentence about the email address,** because the contact section right below already shows it. The story ends "Campsites is part of Forge Outdoors, a small set of camping tools from Farmer Forge." The tagline "Because it sounded fun." is gone; its words live on in the story's first paragraph.

D11: **The calm prompt follows the error, not the browser's permission state.** Browsers report "prompt", not "denied", after a dismissed request, so keying on the permission state left it red. Only a denied location (code 1) is calm; a timeout or an unavailable position stays an error.

D12: **Neighbours are land borders** (`us-states.ts`). Alaska links to Washington, Hawaii to California, DC to Maryland and Virginia. The design said "their nearest few"; one each for Alaska and Hawaii keeps the links honest.

D13: **The share image is Lisa's placeholder** (`public/og-image.png`, 1200×630, teal with the badge, "Campsites", "Every public campground, one map"), shipped in this plan's PR so the tags never point at nothing. The real image replaces the file, by hand, whenever it's ready.

D14: **Canonical links and share tags use `https://campsites.forgeoutdoors.app`** from Task 16 on. The domain move (design §5.1, done by others) is live: Shawn confirmed on 2026-12-06 that the domain answers in a browser. So Task 16 can merge as soon as it's ready.

D15: **Builds always pass `--configuration production,local`** (Global Constraints, `style-task.md`). A plain `ng build` now fails with "supabaseUrl is required".

D16: **`scroll-check` case 3 may be rerun once.** While this plan was checked, case 3 (View details at 75% zoom, 390px) failed once in 13 runs, on the Task 16 build's first run. It passed the next four runs on that build, and every run on `main`, Task 17 and Task 18. Each Step 3 allows one rerun of a lone FAIL 3; two in a row is BLOCKED. Other: no rerun, and the step blocks on the first FAIL.

D17: **Known risk, not fixed here: paging over ties.** `CampgroundsService.getNearest` (Task 5) pages through `nearest_campgrounds`, which orders by distance only. Two campgrounds at exactly the same distance that straddle a 1,000-row page boundary could come back once twice and the other not at all. Only a state with more than 1,000 rows can hit it on its page. The Finder has had the same risk since Task 5. `seo-check` case 11 reads its expected rows ordered by id, so it would catch the gap on a page. Other: a tie-breaking order in `getNearest` (it touches the Finder; a separate fix).
