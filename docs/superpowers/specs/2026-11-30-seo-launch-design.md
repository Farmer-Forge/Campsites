# Campsites: search-engine launch (domain move, prerendering, state pages) — design

**Status:** **approved (Shawn, 2026-11-30).** Approach 1 and launch option B picked by Shawn. Built with the standard loop flow: ralph-architect → plan-adversary → Shawn approves the plan → `doloop.sh`.
**Built and live (2026-12-11):** Tasks 16 (#66), 19 (#68, the header), 17 (#70) and 18 (#71), in that order. What's left of §5.7 and §8 (Search Console, Bing, analytics, Lighthouse, Rich Results, LinkedIn and the auth-redirect check) is Shawn's, listed in `docs/open-work.md` §1.
**Repo:** `Farmer-Forge/Campsites` (Angular 22, Leaflet, PrimeNG, Supabase). Owned by the **Campsite loop** session. Code is built by the loop with `doloop.sh` (not `chain.sh`: `main` deploys to production).
**Source:** the marketing hand-off "Campsite Finder — SEO & Domain Move Handoff" (2026-11-30), cut down to option B below.

## 1. Why

Marketing for Campsites starts in late January 2027. Today a search engine that loads any Campsites URL gets an empty 4.8 KB shell: a `<title>` and a script tag, with no description, no body text and no real `robots.txt` or `sitemap.xml`. If Google runs the JavaScript, the home page's only text is the "Location access was denied" message. Nothing can rank until public pages come back as real HTML. They also need to be live by about **Dec 23** so they're indexed by mid-January.

Marketing also wants the app on its new brand domain, `campsites.forgeoutdoors.app`, before anything gets indexed, so nothing is indexed twice.

## 2. Goals, non-goals, anti-goals

**Goals (the launch set)**
1. **Domain move:** the app is served at `campsites.forgeoutdoors.app`. `campsites.farmer-forge.com` permanently redirects there, keeping the path and query: LinkedIn posts from Oct 12 and Oct 26 link to the old domain.
2. **Prerendered public pages:** `/`, `/about`, `/help` and the 51 state pages come back from the server as full HTML, including the heading and body text, without JavaScript.
3. **Per-page search tags:** title, meta description, canonical link on the new domain, and Open Graph and Twitter card tags.
4. **Crawl files:** a real `robots.txt`, a `sitemap.xml` generated at build time, a share image, and a real 404 status for unknown URLs.
5. **Home page content:** intro copy plus a "Browse by state" grid of 51 links, readable before any location prompt.
6. **51 state pages** at `/campgrounds/{state-slug}`.
7. **Search Console and Bing Webmaster** verified, with the sitemap submitted. Vercel Web Analytics on, plus a sign-up event.

**Non-goals (deferred on purpose)**
- **National park pages** (`/national-parks/{park}`, 117): **February**, as a follow-up on the same setup (Shawn, 2026-11-30).
- **State + agency pages** (`/campgrounds/{state}/{agency}`, 140 at a 5-campground minimum): after the park pages, if at all. Lisa's call: these are the most likely to read as copies of the state pages. Shawn can pull them forward.
- Anything on the `forgeoutdoors.app` apex, GearForge, a visual redesign, and auto-deploy for the loop. All are out of scope in the hand-off too.
- Weekly rebuilds after the OpenStreetMap sync (the hand-off's WP5.5). State counts move slowly, and a manual redeploy is enough until the park pages ship.

**Anti-goals: these count as failure even if the pages render**
- The finder, Favorites, Trips, sign-in or Admin behaving any differently than they do today.
- Signed-in users losing anything beyond one extra sign-in after the domain move.
- State pages that differ only by state name. Each must carry its real counts and real campground list.
- Any page that shows OpenStreetMap's State campground data without the OpenStreetMap (ODbL) credit.
- Building search-engine features into pages that need a signed-in user.

## 3. Approaches considered

1. **Angular build-time prerendering (picked: Shawn, 2026-11-30).** Add `@angular/ssr` with static output. Public routes are prerendered when the Vercel build runs; signed-in routes stay browser-only. State pages come from a single route whose parameters, the 51 states, are read from Supabase during the build. This is one codebase, the landing pages are real app pages, and the February park pages are one more template on the same setup. The cost: app code now also runs in Node during the build, so browser-only code has to be fenced off.
2. **A separate static-HTML generator.** It doesn't touch Angular, but it copies the header, footer and OSM credit into a second set of templates. It also does nothing for `/`, `/about` and `/help`. Dropped.
3. **A third-party prerender service for bots.** No code, but it adds a monthly fee and a dependency, and Google calls this "dynamic rendering", a stopgap it no longer recommends. Dropped.

## 4. What exists today (checked 2026-11-30)

- **Routes** (`src/app/app.routes.ts`): public routes are `''` (finder), `about`, `help`, `login`, `signup`, `forgot-password`, `reset-password` and `**` (not-found). Guarded routes are `favorites`, `trips`, `trips/:id`, `account` and `admin`.
- **Vercel** (`vercel.json`): `buildCommand` is `node scripts/write-env.mjs && npm run build`, the output is `dist/campsite-finder/browser`, and every path is rewritten to `/index.html`, which is why `/robots.txt` and unknown URLs return the app with a 200.
- **Browser-only code:**
  - `shared/ui/campground-map/campground-map.component.ts` imports Leaflet and markercluster at the top of the file. Markercluster attaches itself to `window.L`.
  - `core/services/geolocation.service.ts` uses `navigator.geolocation` and `navigator.permissions`.
  - `core/services/supabase.service.ts` calls `createClient` when the service is constructed. Session storage is `localStorage`.
  - The finder, Favorites and Trip detail use the map.
- **Auth redirects** already use `window.location.origin`: `forgot-password` builds `${origin}/reset-password`. No `farmer-forge.com` appears anywhere in `src`.
- **Tab titles** come from `BrandTitleStrategy`: "`<route title>` · Campsites · Forge Outdoors".
- **The finder has no URL parameters.** Its filters live in `FinderStateService` only.
- **Data:** `campgrounds` and `parks` both have an "anyone can read" policy, so the anon key can read them during the build. Live rows are those with `retired_at is null`. There are 51 distinct states, and Utah has 346 (USFS 217, BLM 76, State 28, NPS 25), which matches the hand-off. `location` is a PostGIS column. A row's state can be set by `state` or by `state_override`.
- **`parks` holds only `park_code` and `name`.** It has no location (this matters for the February park pages, not now).

## 5. Decisions

### 5.1 Domain move (hand-off WP1)
- This is all settings, with no code change expected. It covers the Porkbun (or other registrar) CNAME, adding the domain in Vercel as production, the old domain redirecting with a 308, and Supabase Auth's Site URL and redirect allow-list. The old domain stays on the allow-list for a few weeks.
- It **runs first and separately**, before the prerendering work merges. **Others are doing it** (Shawn, 2026-11-30); it is not a loop task. The loop's work only assumes the canonical domain `campsites.forgeoutdoors.app`.
- The builder still searches the email templates and env vars for hard-coded old-domain URLs.
- The contact email stays `admin@farmer-forge.com` for now.

### 5.2 Prerendering
- Add `@angular/ssr` with `outputMode: "static"`. Server routes:
  - **Prerender:** `''`, `about`, `help`, `campgrounds` (Task 21), `campgrounds/:state` (params = the 51 state slugs).
  - **Client-only:** everything else (`favorites`, `trips/**`, `account`, `admin`, `login`, `signup`, `forgot-password`, `reset-password`).
- **The map renders only in the browser** (Lisa's call): it sits in a `@defer` block so Leaflet never loads in Node. The builder decides between that and `afterNextRender` with a dynamic `import('leaflet')`. The rule is that **no top-level Leaflet import may run during prerendering**.
- Geolocation and the Supabase session are guarded with `isPlatformBrowser` (or equivalent), so prerendering never touches `navigator`, `window` or `localStorage`. The finder's location prompt behaves exactly as today in the browser.
- The Vercel output must serve the prerendered files first, with `index.html` as the fallback only for the client-only routes. The current catch-all rewrite to `/index.html` has to change accordingly (see 5.4 for 404s).

### 5.3 Search tags
- **One SEO service** sets the title, meta description, `<link rel="canonical">` (always `https://campsites.forgeoutdoors.app<path>`, without the query), and the OG and Twitter tags, per route. Signed-in and sign-in routes get `noindex`.
- **The titles and descriptions in §7 replace `BrandTitleStrategy`'s suffix on public pages.** The suffix stays on the other pages.

### 5.4 Crawl files and 404s
- **`robots.txt`:** allow all. Disallow `/favorites`, `/trips`, `/account`, `/admin`, `/login`, `/signup`, `/forgot-password`, `/reset-password`. Add a `Sitemap:` line. Served as `text/plain`.
- **`sitemap.xml`:** a static file listing the same pages as the state list (amended 2026-12-05, see 5.6): `/`, `/about`, `/help`, `/campgrounds` (Task 21) and the 51 state pages: 55 in all.
- **Unknown URLs** return the not-found page with **HTTP 404** and `noindex`. Client-only routes still return the app shell with a 200. The builder works out the Vercel routing that does this.
- **Share image:** 1200×630 in the retro national-park style, **made by others** (Shawn, 2026-11-30). The loop references it at a fixed path (`/og-image.png`) and ships a plain placeholder in the brand colours there, so the tags are never empty; the real image replaces the file.

### 5.5 Home page (hand-off WP4)
- Under the finder: the intro copy (§7), then a "Browse by state" grid of 51 links to the state pages. It's in the prerendered HTML. **Since Task 21 (2026-12-15; `2026-12-15-browse-by-state-design.md`)** the same list is also the page `/campgrounds`, which the Finder links to once it has results.
- If location hasn't been asked yet or is blocked, the first text on the page is the H1 and the intro, not an error. The denied-location message becomes a calmer prompt that still offers manual search.
- **About** gets the new copy and keeps the OpenStreetMap credit.

### 5.6 State pages
- **URL:** `/campgrounds/{slug}`, where the slug is the full state name, lowercased and hyphenated (`new-mexico`, `district-of-columbia`).
- **Data at build time** (amended 2026-12-05, architect decision D5): the state route's resolver reads each state's campgrounds while prerendering. It uses the Finder's own `nearest_campgrounds` RPC (all agencies, any distance, `state_filter` = the state), so a page counts exactly what the Finder shows: the Where filter's rule, with 0,0 and retired rows left out. The rows are passed to the browser inside the page (TransferState), so it doesn't fetch them again. A prerender that can't load a state fails the build. `sitemap.xml` is a static file of the 51 fixed slugs, and the check requires it to match the prerendered pages. (Was: a Node script before the build writing one JSON file.)
- **Each page, in the prerendered HTML:**
  - H1: "Campgrounds in {State}".
  - The intro sentence from §7, leaving out agencies with 0 campgrounds.
  - Counts by agency.
  - The full campground list, sorted by name. Each row shows the name and agency, with the reservation or website link where `reservation_url` exists and a directions link built from the coordinates, as the detail panel already does.
  - Links to neighbouring states, then **All states**, to `/campgrounds` (Task 21).
  - An **"Open in the finder"** button.
  - The OSM credit whenever the page lists a State campground from OpenStreetMap (an `osm:` row; see the 2026-12-15 amendment).
  - The map is browser-only (5.2).
- **"Open in the finder"** links to `/?state={code}`, and the finder applies that as its Where filter on load. **This is new finder behaviour.** It's the only change to the finder beyond the guards and the home content. Lisa's call: only `state` is supported now. **Amended 2026-12-06 (Shawn, plan review F2–F3):** the link shows every campground in that state at once, from the middle of the state, so it needs no location. Filters restored from an earlier visit don't apply, and `?state` leaves the address once read (any value). **Amended 2026-12-08 (Lisa, code review):** a visitor who already allows location searches from where they are; only visitors who haven't allowed it search from the middle of the state, so the state's middle is never saved as a visitor's location.
- **JSON-LD:** an `ItemList` of `Campground` (name, geo, state, url = the reservation link or the state page).
- **Neighbouring states:** a static map of land borders, kept in the repo. Alaska, Hawaii and DC link to their nearest few states.

### 5.7 Search Console and analytics (hand-off WP6)
- Shawn clicks through these: a DNS TXT for the domain property in Google Search Console, the same in Bing, sitemap submission, and Vercel Web Analytics plus a sign-up event (the event is code).
- Use Change of Address only if Google has indexed the old domain. Check first.
- Lisa's call: Vercel Web Analytics custom events need a Pro plan. If the team is on Hobby, the sign-up event is dropped rather than buying Pro for it. Page views still work.

## 6. Order and dates

| Step | What | Who | Target |
|---|---|---|---|
| 1 | Domain move (5.1) | others (settings), Lisa checks | Dec 5 |
| 2 | Prerendering, guards, SEO service (5.2–5.3) | loop | Dec 16 |
| 3 | Crawl files, 404, home content (5.4–5.5) | loop | Dec 23 |
| 4 | State pages (5.6) | loop | Dec 23 |
| 5 | Search Console, sitemap submitted (5.7) | Shawn | after 3–4 |
| — | Park pages (separate spec) | — | February |

Every production deploy (each merge to `main`) needs Shawn's go, as usual.

## 7. Copy

**The name stays "Campsites"** (Shawn, 2026-11-30). The marketing copy below is the "Campsite Finder — Marketing & SEO Plan" (2026-11-30), section 4, with "Campsite Finder" swapped for "Campsites". That keeps the copy consistent with the header ("Forge Outdoors · Campsites") and the tab titles ("… · Campsites · Forge Outdoors"). Titles stay under 60 characters and descriptions under 155.

| Page | Title | Description |
|---|---|---|
| Home | Campground Finder: Federal & State Campgrounds Near You | Find public campgrounds near you on one free map: national parks, national forests, state parks, BLM and Army Corps sites in all 50 states. |
| About | About Campsites · Forge Outdoors | A free campground map built by one camper who got tired of checking five websites. Federal and state campgrounds, sorted by distance. |
| Help | How to Use Campsites · Forge Outdoors | Find campgrounds near you, filter by agency and distance, save favorites, and plan multi-stop camping trips. Quick how-tos. |
| State | Campgrounds in {State}: {n} Federal & State Sites \| Campsites | Map of {n} public campgrounds in {State}: {top agencies}. Sorted by distance, with links to book. |

- **The home title keeps "Campground Finder" as a description, not a name.** It's the search phrase people type. Lisa's call.
- **State titles over 60 characters drop the " | Campsites" suffix.** Lisa's call.

**Home page intro** (under the finder). H1:

> Every public campground near you, on one map.
>
> Campsites shows 7,000+ campgrounds run by the National Park Service, the Forest Service, the Bureau of Land Management, the Army Corps of Engineers and all 50 state park systems. Allow location and the closest ones come up first, with the miles to each.
>
> Narrow it down by who runs the campground, which state or national park it's in, and how far you want to drive. Most listings link straight to Recreation.gov or the state park's site to book, and every one has directions.
>
> Free to use. Sign up to save favorites, keep notes, and plan trips with several stops.

Lisa's change: marketing's line was "Every listing links straight to Recreation.gov or the state park's site to book". On 2026-11-30, 1,502 of 2,108 State campgrounds and 151 of 311 BLM campgrounds had no booking link. Directions are built from coordinates, so every listing has them.

**About** (replaces the "Because it sounded fun." tagline and body; the OpenStreetMap credit line stays under it as it is now). H2 "Why this exists":

> Planning a camping trip meant one tab for Recreation.gov, another for the state parks site, a third for the national forest, and a map to figure out which was closest. I built Campsites to put them all on one map, because it sounded fun and because I wanted it.
>
> It covers federal campgrounds from the National Park Service, Forest Service, BLM, Army Corps of Engineers and Fish & Wildlife Service, plus state parks and state forests in every state. Listings refresh regularly, and if a campground drops out of the source data it's marked "No longer listed" instead of disappearing from your trips.
>
> Campsites is part of Forge Outdoors, a small set of camping tools from Farmer Forge. Questions, bugs or ideas: admin@farmer-forge.com.

**State page intro** (the Utah sample, with real counts):

> Campsites lists 346 public campgrounds in Utah: 217 in national forests, 76 on BLM land, 28 state parks and 25 in national parks. Pick a spot on the map or start from your location to see the closest ones first.

- Leave out any agency with 0. USACE ("{n} at Army Corps lakes") and FWS ("{n} on wildlife refuges") are added in the same pattern when non-zero, ordered by count.
- Then the "By who runs them:" line, then the "Open {State} in the finder" button and "Nearby:" links.

**Agency display names:** National Park Service, Forest Service, Bureau of Land Management, Army Corps of Engineers, Fish & Wildlife Service, State parks & forests.

**Amended 2026-12-15 (Task 20; the MDC design, Part A):** the `STATE` name is "State parks, forests & conservation areas", its count reads "{n} on state lands" instead of "{n} state parks", and its place in the description is "state lands". About's story adds "and Missouri's conservation areas" after "state forests in every state". A state page shows the OpenStreetMap credit when it lists an `osm:` row, and "Missouri conservation area data from the Missouri Department of Conservation." when it lists an `mdc:` row.

## 8. Done when

- On the new domain, `curl` of `/`, `/about`, `/help` and `/campgrounds/utah` returns the H1 and body text in the raw HTML. The Utah page says 346, with USFS 217, BLM 76, State 28 and NPS 25 as of the build.
- Any old-domain URL lands on the same path on the new domain after one 308. Sign-up, email verify and password reset all land on the new domain.
- The finder, Favorites, Trips, the sign-in pages and Admin behave as before, and the loop's existing browser checks (map, header, scroll, saved filters, help, console) still pass.
- `/?state=UT` opens the finder filtered to Utah.
- `/robots.txt` and `/sitemap.xml` are real files and the sitemap validates. `/nope` returns 404.
- Lighthouse SEO is 95+ on `/`, `/about`, `/help` and one state page. Google's Rich Results Test reads one state page's JSON-LD with no errors.
- A LinkedIn post-inspector preview shows the title and the share image.

## 9. Open (Shawn's; none blocks the design)

- Whether the old `campsite-finder` Vercel project is safe to archive.

## 10. Left to the builder

- `@defer` versus `afterNextRender` for the map. How the Supabase client is kept out of the prerender: a server-safe client or no client at all on prerendered routes.
- The exact Vercel routing for prerendered files, the client-only fallback and real 404s.
- How the build-time data script gets lat/lng out of the PostGIS `location` column: an existing RPC or view, or a new read-only one. A new database object is a migration and needs Shawn's go for production.
- How the loop's Ralph stack feeds the data script: seeded local data versus hosted. The checks must not depend on the hosted counts.
- Page layout and styling within the existing look.
