// SEO CHECK — judges Tasks 16–22 (design docs/superpowers/specs/2026-11-30-seo-launch-design.md:
// prerendered public pages, search tags, crawl files, the home intro and the state pages) in a
// production build, against the local stack and the dev seed. The loop's own file: workers never
// edit it.
//
//   node ralphloop/seo-check.mjs dist/campsite-finder/browser <16|17|18|19|20|21|22>
//
// It judges the cases of the task given and of the tasks run before it, plus case 20 (console
// errors) always. The run order is 16, 19, 17, 18, 20, 21, 22 (Shawn, 2026-12-08: the header fix goes live
// first), so "… 19" judges Task 16's cases and 21, and "… 17" and "… 18" include 21. "Raw" means the HTML the server sends, read without running any JavaScript (what a
// search engine reads); "in the browser" means headless Chromium. The server is serve-spa.mjs,
// which answers as vercel.json's routes say.
//
// Task 16 (prerendering and search tags)
//   1. Raw tags: /about and /help carry their exact title, meta description, canonical link
//      (SITE + path), og:type/site_name/title/description/url/image, twitter:card/title/
//      description/image, no robots tag, and their h1 ("About Us", "Help"); / carries its title,
//      description and canonical.
//   2. Served like Vercel: /about and /help are prerendered (200, their h1 in the raw HTML);
//      /favorites, /trips/1, /account, /admin, /moderation, /login, /signup, /forgot-password and
//      /reset-password get the client shell (200, an empty <app-root>); /no-such-page gets the
//      client shell with a 404.
//   3. Tags in the browser: /about boots to exactly one header and one h1 (the prerendered page
//      is replaced, not doubled); clicking the header's "?" moves title, description and canonical
//      to Help's; then its "Sign in" (inside the app) leaves /login with robots noindex and no
//      description, canonical, og:title or twitter:title;
//      /no-such-page has noindex and the title "Page not found · Campsites · Forge Outdoors".
// Task 17 (home intro, location prompt, About, crawl files)
//   4. Raw home: the first h1 is "Every public campground near you, on one map.", followed by
//      the intro's three paragraphs, all before "Finding campgrounds near you".
//   5. Location blocked (no permission, in the browser): the intro's h1 is the first heading in
//      the page's main area, then the prompt "Allow location to see the campgrounds closest to
//      you first.", which isn't styled as an error, and the latitude box. A search from that box
//      that then fails (a stubbed HTTP 500) shows its message styled as an error.
//   6. Raw About Us: the h2 "Why this exists" and the story's three paragraphs, the contact
//      email, the OpenStreetMap credit; "Because it sounded fun." is gone.
//   7. /robots.txt: 200, text/plain, exactly the expected lines.
//   8. /sitemap.xml: 200, XML, a sitemaps.org urlset of exactly the expected URLs (Task 17: /,
//      /about, /help; Task 18: those and the 51 state pages), each one prerendered in the build.
//   9. /og-image.png: 200, image/png, 1200×630.
// Task 18 (state pages)
//  10. Every state's page is prerendered (raw): h1 "Campgrounds in <State>"; with campgrounds,
//      the title "Campgrounds in <State>: <n> Federal & State Sites | Campsites" (without
//      " | Campsites" when that's over 60 characters), a description starting "Map of <n> public
//      campgrounds in <State>: ", the canonical link and no robots tag; with none, robots noindex.
//  11. Counts match the data: each page lists exactly the rows nearest_campgrounds returns for
//      its state (all agencies, any distance), its "By who runs them" counts match per agency,
//      and Utah's intro is exactly the sentence the design's rules give for its counts.
//  12. Utah's JSON-LD: one ld+json script, an ItemList whose numberOfItems and items match the
//      list, each item a Campground with a name and addressRegion "UT".
//  13. Nearby links: Utah's are Arizona, Colorado, Idaho, Nevada, Wyoming; DC's are Maryland,
//      Virginia; each links to that state's page.
//  14. The OpenStreetMap credit is on a state's page exactly when it lists a State campground.
//  15. Raw home: "Browse by state" holds exactly 51 links, in alphabetical order, to the 51
//      state pages.
//  16. In the browser, Utah's page boots without asking Supabase for its rows again (they come in
//      the page), shows one h1, the list and a map; signed in, the map's popups offer no
//      "Add to trip…".
//  17. With location blocked and filters remembered from an earlier visit (NPS only, Yosemite,
//      near me 50 miles, California), "Open Utah in the finder" (/?state=UT) searches at once, from
//      a point in Utah: Utah only, every agency, every park, any distance; no location prompt; and
//      ?state leaves the address. With location allowed, the same link searches from the visitor
//      (Minneapolis), not Utah, and the tab remembers the visitor's location. /?state=zz loses ?state too.
//  18. /campgrounds/narnia: raw 404; in the browser "Page not found · Campsites · Forge Outdoors".
//  19. At 390px, Utah's page and the home page (location blocked) don't scroll sideways.
// Task 19 (spec 2, change #8: the header says "Campsites", once)
//  21. At 1440, 1280, 1024 and 390px signed out, and at 1440px signed in: no CAMPSITES section
//      label; the header's words (visible, and its aria-label and title values) hold "Campsites"
//      exactly once and never "Finder"; its first
//      nav link reads "Campsites" and goes to "/". The not-found page's button reads "Back to
//      Campsites". Help's first how-to (raw) begins "Open the Campsite Finder.", and Help has no
//      bold "Finder".
// Task 20 (MDC conservation areas, design 2026-12-13 Part A). Cases 6, 11 and 14 judge its words too:
// the STATE label "State parks, forests & conservation areas", About's story, and the OpenStreetMap
// credit exactly where an osm: row is listed.
//  22. Every state with campgrounds: the intro and the meta description are exactly the sentences the
//      design's rules give for its counts ("<n> on state lands", "state lands"). Help's STATE words
//      (raw) are "(state parks, state forests and conservation areas)".
//  23. The Missouri Department of Conservation credit, linking to https://mdc.mo.gov/, is on About and
//      on a state's page exactly when it lists an mdc: row. On About, at 390px and 1280px, it sits
//      below the OpenStreetMap credit, not beside it.
//  24. Directions: on every state's page, an mdc: row's link is Google Maps to its own point (MDC's
//      link is an area map, not directions); every other row's is its own link, or Google Maps when
//      it has none. In the browser, Amidon's card in the Finder has the same Google Maps link, and
//      its "Visit website" still goes to MDC's page. Missouri's page at 390px doesn't scroll sideways.
// Task 21 (Browse by state, design 2026-12-15). Cases 1 and 8 judge /campgrounds too: its search tags,
// and its place in the sitemap (55 pages).
//  25. /campgrounds (raw): 200, prerendered, h1 "Campgrounds by state", its intro, and the same 51 links
//      in the same order as the home page's "Browse by state". Every state's page (raw) has one
//      "All states" link to /campgrounds.
//  26. In the Finder with results, at every second width from 320 to 1920px, and 901px: one visible "Browse by
//      state" link, 24px high, all of it tappable, on the first screen: beside "Change location" above 900px,
//      on its own line above the map at 900px and below. The filter bar is as tall as without the link; the map
//      and list are at most 20px lower on a small screen; on a wide one the map doesn't move and the list
//      moves at most 4px. At 1280px and 390px it opens /campgrounds.
//  27. In the browser: from /campgrounds, "Missouri" opens Missouri's page, its "All states" comes
//      back, and /campgrounds/nowhere, reached inside the app, is "Page not found". /campgrounds has one h1
//      and doesn't scroll sideways at 390px. A page opened from the bottom of the one before it opens at its
//      top, with its h1 in view (Wyoming from the list, and the list from Wyoming).
// Task 22 (a small update, design 2026-12-18: account deletion wording, state-page label spaces, and
// MILES FROM ME starting at 250).
//  28. State pages: on all 51 (raw), "Nearby:" and, where the page has counts, "By who runs them:" are
//      followed by whitespace before the next tag or word; in the browser, Missouri's two lines read
//      "By who runs them: …" and "Nearby: …" (innerText) at 1280px and 390px.
//  29. Account, signed in as the camper: "Delete Account" shows exactly the new confirmation sentence and
//      "Yes, delete my account"; "Cancel" closes it. The check never confirms; it blocks any call to the
//      delete-account function, and fails if one is made.
//  30. Help (raw): "My account" step 3 ends with the new sentence about the Forge Outdoors account.
//  31. Finder, location allowed (Minneapolis): on a first visit "250" is the one pressed Miles choice, every
//      search asks for 250 miles (402,335 m) and "Reset filters" is disabled; after "All" every search asks
//      for no limit (20,038,000 m) and "Reset filters" is enabled; a reload keeps "All"; "Reset filters" brings
//      back 250. In a new tab, turning WHERE's West region off gives "All" and a search with no limit and
//      without Utah; then 100, and West back on, keeps 100; then unticking PARK's first option gives "All".
//      Help (raw): the MILES FROM ME step ends with the two sentences about starting at 250.
//      ("Open <state> in the finder" staying at All is case 17's.)
// Always
//  20. No console errors on any page loaded in the browser (except /no-such-page's and
//      /campgrounds/narnia's own 404).
// Exit 0 all pass, 1 a case fails, 2 the check couldn't run (no build, a sign-in or a page failed,
// or only network errors in the console).
//
// Needs the worker image (Playwright through NODE_PATH), the local stack (SUPABASE_URL,
// SUPABASE_ANON_KEY) and the dev seed. Map tiles are stubbed. Written by Lisa, 2026-12-04.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { serveSpa } from './serve-spa.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BUILD_DIR = process.argv[2];
const TASK = Number(process.argv[3]);
// Tasks in the order they run; done(n): task n runs at or before TASK, so its cases are judged.
const RUN_ORDER = [16, 19, 17, 18, 20, 21, 22];
const done = (n) => RUN_ORDER.indexOf(n) <= RUN_ORDER.indexOf(TASK);
const API = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
if (!BUILD_DIR || !RUN_ORDER.includes(TASK) || !API || !ANON) {
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… node seo-check.mjs <build dir> <16|17|18|19|20|21|22>');
  process.exit(2);
}
if (!existsSync(join(BUILD_DIR, 'index.html'))) {
  console.log(`ERROR no build at ${BUILD_DIR}`);
  process.exit(2);
}

const SITE = 'https://campsites.forgeoutdoors.app';
const SUFFIX = 'Campsites · Forge Outdoors';
const IMAGE = `${SITE}/og-image.png`;
const SITE_NAME = 'Forge Outdoors · Campsites';
const PAGES = {
  '/': {
    title: 'Campground Finder: Federal & State Campgrounds Near You',
    description:
      'Find public campgrounds near you on one free map: national parks, national forests, state parks, BLM and Army Corps sites in all 50 states.',
  },
  '/about': {
    title: 'About Campsites · Forge Outdoors',
    description:
      'A free campground map built by one camper who got tired of checking five websites. Federal and state campgrounds, sorted by distance.',
    h1: 'About Us',
  },
  '/help': {
    title: 'How to Use Campsites · Forge Outdoors',
    description:
      'Find campgrounds near you, filter by agency and distance, save favorites, and plan multi-stop camping trips. Quick how-tos.',
    h1: 'Help',
  },
  ...(done(21) && {
    '/campgrounds': {
      title: 'Campgrounds by State | Campsites',
      description:
        'Pick a state to see its public campgrounds on one map: national parks, national forests, BLM land, Army Corps lakes and state lands.',
      h1: 'Campgrounds by state',
    },
  }),
};
const DELETE_CONFIRM = "Delete your Forge Outdoors account? It will be deleted for Campsites and every other Forge Outdoors app. This can't be undone.";
const HELP_DELETE = "It's your Forge Outdoors account, so deleting it deletes it for Campsites and every other Forge Outdoors app. This can't be undone.";
const HELP_MILES = 'It starts at 250 miles; choose All to see every campground, however far. Picking states or parks switches it to All.';
const STATES_INTRO = 'Pick a state to see every public campground in it, on a map and in a list.';
const CLIENT_ONLY = ['/favorites', '/trips/1', '/account', '/admin', '/moderation', '/login', '/signup', '/forgot-password', '/reset-password'];
const INTRO_H1 = 'Every public campground near you, on one map.';
const INTRO = [
  'Campsites shows 7,000+ campgrounds run by the National Park Service, the Forest Service, the Bureau of Land Management, the Army Corps of Engineers and all 50 state park systems. Allow location and the closest ones come up first, with the miles to each.',
  "Narrow it down by who runs the campground, which state or national park it's in, and how far you want to drive. Most listings link straight to Recreation.gov or the state park's site to book, and every one has directions.",
  'Free to use. Sign up to save favorites, keep notes, and plan trips with several stops.',
];
const STORY = [
  'Planning a camping trip meant one tab for Recreation.gov, another for the state parks site, a third for the national forest, and a map to figure out which was closest. I built Campsites to put them all on one map, because it sounded fun and because I wanted it.',
  `It covers federal campgrounds from the National Park Service, Forest Service, BLM, Army Corps of Engineers and Fish & Wildlife Service, plus state parks and state forests in every state${done(20) ? " and Missouri's conservation areas" : ''}. Listings refresh regularly, and if a campground drops out of the source data it's marked “No longer listed” instead of disappearing from your trips.`,
  'Campsites is part of Forge Outdoors, a small set of camping tools from Farmer Forge.',
];
const PROMPT = 'Allow location to see the campgrounds closest to you first.';
const FAILED_SEARCH = 'The search failed (seo-check)'; // case 5's stubbed error
const ROBOTS = [
  'User-agent: *',
  'Allow: /',
  'Disallow: /favorites',
  'Disallow: /trips',
  'Disallow: /account',
  'Disallow: /admin',
  'Disallow: /login',
  'Disallow: /signup',
  'Disallow: /forgot-password',
  'Disallow: /reset-password',
  `Sitemap: ${SITE}/sitemap.xml`,
];
// The 50 states and DC (design §5.6), alphabetical by name. Written out here, apart from the app's own list.
const STATES = [
  ['AL', 'Alabama'], ['AK', 'Alaska'], ['AZ', 'Arizona'], ['AR', 'Arkansas'], ['CA', 'California'],
  ['CO', 'Colorado'], ['CT', 'Connecticut'], ['DE', 'Delaware'], ['DC', 'District of Columbia'],
  ['FL', 'Florida'], ['GA', 'Georgia'], ['HI', 'Hawaii'], ['ID', 'Idaho'], ['IL', 'Illinois'],
  ['IN', 'Indiana'], ['IA', 'Iowa'], ['KS', 'Kansas'], ['KY', 'Kentucky'], ['LA', 'Louisiana'],
  ['ME', 'Maine'], ['MD', 'Maryland'], ['MA', 'Massachusetts'], ['MI', 'Michigan'], ['MN', 'Minnesota'],
  ['MS', 'Mississippi'], ['MO', 'Missouri'], ['MT', 'Montana'], ['NE', 'Nebraska'], ['NV', 'Nevada'],
  ['NH', 'New Hampshire'], ['NJ', 'New Jersey'], ['NM', 'New Mexico'], ['NY', 'New York'],
  ['NC', 'North Carolina'], ['ND', 'North Dakota'], ['OH', 'Ohio'], ['OK', 'Oklahoma'], ['OR', 'Oregon'],
  ['PA', 'Pennsylvania'], ['RI', 'Rhode Island'], ['SC', 'South Carolina'], ['SD', 'South Dakota'],
  ['TN', 'Tennessee'], ['TX', 'Texas'], ['UT', 'Utah'], ['VT', 'Vermont'], ['VA', 'Virginia'],
  ['WA', 'Washington'], ['WV', 'West Virginia'], ['WI', 'Wisconsin'], ['WY', 'Wyoming'],
].map(([code, name]) => ({ code, name, slug: name.toLowerCase().replace(/ /g, '-') }));
const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS', 'STATE'];
const AGENCY_NAMES = {
  NPS: 'National Park Service',
  USFS: 'Forest Service',
  BLM: 'Bureau of Land Management',
  USACE: 'Army Corps of Engineers',
  FWS: 'Fish & Wildlife Service',
  STATE: done(20) ? 'State parks, forests & conservation areas' : 'State parks & forests',
};
const PHRASES = {
  USFS: (n) => `${n} in national forests`,
  BLM: (n) => `${n} on BLM land`,
  STATE: (n) => (done(20) ? `${n} on state lands` : `${n} state park${n === 1 ? '' : 's'}`),
  NPS: (n) => `${n} in national parks`,
  USACE: (n) => `${n} at Army Corps lakes`,
  FWS: (n) => `${n} on wildlife refuges`,
};
// Task 20: the description's places, the MDC row in the dev seed (seed-mdc.sql), and the directions fallback.
const PLACES = { USFS: 'national forests', BLM: 'BLM land', STATE: 'state lands', NPS: 'national parks', USACE: 'Army Corps lakes', FWS: 'wildlife refuges' };
// No full stop: text() leaves a space where the link's closing tag was.
const MDC_CREDIT = 'Missouri conservation area data from the Missouri Department of Conservation';
const MDC_LINK = { href: 'https://mdc.mo.gov/', text: 'Missouri Department of Conservation' };
const AMIDON = 'mdc:8426';
const mapsTo = (r) => `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}`;
const EVERYWHERE = 20038000;
const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const HOME = { latitude: 44.98, longitude: -93.27 };
const CAMPER = { email: 'pat@campsites.test', password: 'campsites-pat' };
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SETTLE_MS = 700;
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;

// ---- Raw HTML helpers (no DOM library: plain patterns over the server's markup) ----
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', copy: '©' };
const decode = (t) =>
  t.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) =>
    e[0] === '#' ? String.fromCodePoint(e[1] === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : (ENTITIES[e] ?? m),
  );
const text = (html) => decode(html.replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();
const headOf = (html) => html.slice(0, html.indexOf('</head>'));
const bodyOf = (html) => html.slice(html.indexOf('<body'));
function tag(html, attr, value) {
  const m = headOf(html).match(new RegExp(`<meta ${attr}="${value.replace(/[.:]/g, '\\$&')}" content="([^"]*)"`));
  return m ? decode(m[1]) : null;
}
const titleOf = (html) => {
  const m = headOf(html).match(/<title>([\s\S]*?)<\/title>/);
  return m ? decode(m[1]) : null;
};
const canonicalOf = (html) => {
  const m = headOf(html).match(/<link rel="canonical" href="([^"]*)"/);
  return m ? decode(m[1]) : null;
};
const h1s = (html) => [...bodyOf(html).matchAll(/<h1\b[^>]*>([\s\S]*?)<\/h1>/g)].map((m) => text(m[1]));
// The element with this class: its inner HTML (nesting of the same tag isn't handled; not needed here).
function byClass(html, el, cls) {
  const m = bodyOf(html).match(new RegExp(`<${el}\\b[^>]*class="(?:[^"]* )?${cls}(?: [^"]*)?"[^>]*>([\\s\\S]*?)</${el}>`));
  return m ? m[1] : null;
}
const links = (html) => [...(html ?? '').matchAll(/<a\b[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/g)].map((m) => ({ href: decode(m[1]), text: text(m[2]) }));
// Every build has index.html, so the home page counts as prerendered only when it has a filled
// <app-root> and the build also made the client shell (index.csr.html).
const isPrerendered = (path) =>
  path === '/'
    ? existsSync(join(BUILD_DIR, 'index.csr.html')) &&
      /<app-root\b[^>]*>\s*<\S/.test(readFileSync(join(BUILD_DIR, 'index.html'), 'utf8'))
    : existsSync(join(BUILD_DIR, `${path.slice(1)}/index.html`));

async function rpcRows(code) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    // order=id: the RPC orders by distance only, so pages of tied rows could overlap without it.
    const res = await fetch(`${API}/rest/v1/rpc/nearest_campgrounds?order=id&offset=${from}&limit=1000`, {
      method: 'POST',
      headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ user_lat: 39.8, user_lng: -98.6, agency_filter: AGENCIES, max_distance_m: EVERYWHERE, state_filter: [code] }),
    });
    if (!res.ok) throw new Error(`nearest_campgrounds for ${code}: HTTP ${res.status}`);
    const page = await res.json();
    rows.push(...page);
    if (page.length < 1000) return rows;
  }
}

async function signIn({ email, password }) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in as ${email} failed: HTTP ${res.status}`);
  const s = await res.json();
  s.expires_at ??= Math.floor(Date.now() / 1000) + s.expires_in;
  // Wake the API. After about 30 quiet seconds PostgREST sometimes rejects one of a page's first
  // calls with a new token (401 PGRST303 "JWT issued at future", a known PostgREST bug), which
  // case 20 then reports. The answer here is ignored; case 20 still sees any 401 the app gets.
  await fetch(`${API}/rest/v1/users?select=id&limit=1`, { headers: { apikey: ANON, Authorization: `Bearer ${s.access_token}` } }).then((r) => r.text());
  return s;
}

const errors = []; // case 20
const EXPECTED_404 = ['/no-such-page', '/campgrounds/narnia'];
const stubbedSearch = new WeakSet(); // pages whose campground search is made to fail on purpose (case 5)

async function newContext(browser, viewport, { session = null, located = true } = {}) {
  const ctx = await browser.newContext(located ? { viewport, geolocation: HOME, permissions: ['geolocation'] } : { viewport });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }));
  if (session) {
    await ctx.addInitScript(
      ([k, v]) => {
        if (!localStorage.getItem(k)) localStorage.setItem(k, v);
      },
      [KEY, JSON.stringify(session)],
    );
  }
  return ctx;
}

async function open(ctx, base, path, label, before) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    if (EXPECTED_404.includes(path) && m.location().url === base + path && / 404 /.test(m.text())) return;
    if (stubbedSearch.has(page) && m.location().url.includes('/rpc/nearest_campgrounds') && / 500 /.test(m.text())) return;
    errors.push(`${label}: console ${m.text()}`);
  });
  if (before) await before(page);
  await page.goto(base + path, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('nav.app-nav', { timeout: 30000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(SETTLE_MS);
  return page;
}

// Runs in the page: the search tags as the browser has them now.
const TAGS = () => ({
  title: document.title,
  description: document.querySelector('meta[name="description"]')?.getAttribute('content') ?? null,
  robots: document.querySelector('meta[name="robots"]')?.getAttribute('content') ?? null,
  canonical: [...document.querySelectorAll('link[rel="canonical"]')].map((l) => l.getAttribute('href')),
  ogTitle: document.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? null,
  cardTitle: document.querySelector('meta[name="twitter:title"]')?.getAttribute('content') ?? null,
  navs: document.querySelectorAll('nav.app-nav').length,
  h1s: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
});
// Runs in the page: the header's visible words (case 21). innerText leaves out hidden elements and
// gives the uppercase the CSS shows, so the matches ignore case.
const HEADER_WORDS = () => {
  const nav = document.querySelector('nav.app-nav');
  const first = nav?.querySelector('.nav-link');
  // Visible words, and the words a screen reader hears from labels (the brand link's aria-label).
  const labels = [...(nav?.querySelectorAll('[aria-label], [title]') ?? [])].map((e) => `${e.getAttribute('aria-label') ?? ''} ${e.getAttribute('title') ?? ''}`);
  const words = [nav?.innerText ?? '', ...labels].join(' ');
  return {
    label: Boolean(nav?.querySelector('.section-label')),
    campsites: (words.match(/campsites?/gi) ?? []).length,
    finder: /finder/i.test(words),
    first: first ? { text: first.textContent.trim(), href: first.getAttribute('href') } : null,
  };
};
// Runs in the page: sideways scroll of the page and of .app-main.
const SIDEWAYS = () => {
  const main = document.querySelector('.app-main');
  return {
    page: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1,
    main: main ? main.scrollWidth > main.clientWidth + 1 : null,
  };
};

const results = {};
let server = null;
let browser = null;
try {
  const served = await serveSpa(BUILD_DIR);
  server = served.server;
  const base = served.url;
  const raw = {};
  async function get(path) {
    if (!raw[path]) {
      const res = await fetch(base + path);
      const body = Buffer.from(await res.arrayBuffer());
      raw[path] = { status: res.status, type: res.headers.get('content-type') ?? '', body, html: body.toString('utf8') };
    }
    return raw[path];
  }
  browser = await chromium.launch();

  // ---- Task 16 ----
  for (const p of [...Object.keys(PAGES), ...CLIENT_ONLY, '/no-such-page']) await get(p);
  {
    const ctx = await newContext(browser, WIDE);
    const page = await open(ctx, base, '/about', 'case3 /about');
    const about = await page.evaluate(TAGS);
    await page.click('nav.app-nav a.nav-help');
    await page.waitForURL('**/help', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(SETTLE_MS);
    const help = await page.evaluate(TAGS);
    // Inside the app, from a public page to a private one: none of Help's tags may linger.
    await page.click('nav.app-nav a:has-text("Sign in")');
    await page.waitForURL('**/login', { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(SETTLE_MS);
    const login = await page.evaluate(TAGS);
    const missing = await (await open(ctx, base, '/no-such-page', 'case3 /no-such-page')).evaluate(TAGS);
    results[3] = { about, help, login, missing };
    await ctx.close();
  }

  // ---- Task 17 ----
  if (done(17)) {
    for (const p of ['/robots.txt', '/sitemap.xml', '/og-image.png']) await get(p);
    const ctx = await newContext(browser, WIDE, { located: false });
    const page = await open(ctx, base, '/', 'case5 / blocked');
    await page.waitForFunction((t) => document.body.innerText.includes(t), PROMPT, { timeout: 15000 }).catch(() => {});
    results[5] = await page.evaluate((prompt) => {
      const main = document.querySelector('main.app-main');
      const headings = [...main.querySelectorAll('h1, h2')].map((h) => h.textContent.trim());
      const message = [...main.querySelectorAll('p')].find((p) => p.textContent.includes(prompt));
      const h1 = main.querySelector('h1');
      return {
        headings,
        message: message ? message.textContent.trim() : null,
        error: message ? message.classList.contains('rt-message--error') : null,
        order: h1 && message ? Boolean(h1.compareDocumentPosition(message) & Node.DOCUMENT_POSITION_FOLLOWING) : null,
        latitude: Boolean(main.querySelector('input[name="lat"]')),
      };
    }, PROMPT);
    // A real error after the denial: the manual search fails. A form that can't be used leaves
    // error5 null, which is case 5's FAIL.
    results.error5 = null;
    if (results[5].latitude) {
      stubbedSearch.add(page);
      await page.route('**/rest/v1/rpc/nearest_campgrounds*', (r) =>
        r.fulfill({ status: 500, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ message: FAILED_SEARCH }) }),
      );
      try {
        await page.fill('main.app-main input[name="lat"]', '44.31', { timeout: 10000 });
        await page.fill('main.app-main input[name="lng"]', '-68.21', { timeout: 10000 });
        await page.click('main.app-main button:has-text("Search this location")', { timeout: 10000 });
        await page.waitForFunction((t) => document.body.innerText.includes(t), FAILED_SEARCH, { timeout: 15000 });
      } catch {
        // Judged by case 5.
      }
      results.error5 = await page.evaluate((t) => {
        const message = [...document.querySelectorAll('main.app-main p')].find((p) => p.textContent.includes(t));
        return message ? message.classList.contains('rt-message--error') : null;
      }, FAILED_SEARCH);
    }
    await ctx.close();
    const phone = await newContext(browser, PHONE, { located: false });
    results.homePhone = await (await open(phone, base, '/', 'case19 / 390')).evaluate(SIDEWAYS);
    await phone.close();
  }

  // ---- Task 18 ----
  if (done(18)) {
    for (const s of STATES) await get(`/campgrounds/${s.slug}`);
    await get('/campgrounds/narnia');
    results.rows = {};
    for (const s of STATES) results.rows[s.code] = await rpcRows(s.code);

    const camper = await signIn(CAMPER);
    const ctx = await newContext(browser, WIDE, { session: camper });
    const rpcCalls = [];
    const page = await open(ctx, base, '/campgrounds/utah', 'case16 /campgrounds/utah', (p) =>
      p.on('request', (r) => {
        if (r.url().includes('/rpc/nearest_campgrounds')) rpcCalls.push(r.postData() ?? '');
      }),
    );
    await page.waitForSelector('.leaflet-container', { timeout: 20000 }).catch(() => {});
    const bootCalls = rpcCalls.length;
    const state = await page.evaluate(() => ({
      h1s: [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()),
      rows: document.querySelectorAll('.state-list li[id^="cg-"]').length,
      map: Boolean(document.querySelector('.state-map .leaflet-container')),
      markers: document.querySelectorAll('.leaflet-marker-icon').length,
    }));
    // A popup: zoom in until single markers (not clusters) show, then open one.
    let popup = null;
    const markers = page.locator('.state-map .leaflet-marker-icon:not(.marker-cluster)');
    for (let i = 0; i < 10 && (await markers.count()) === 0; i++) {
      await page.locator('.state-map .leaflet-control-zoom-in').click().catch(() => {});
      await page.waitForTimeout(500);
    }
    if ((await markers.count()) > 0) {
      await markers.first().click({ force: true });
      await page.waitForSelector('.leaflet-popup-content', { timeout: 5000 }).catch(() => {});
      popup = await page.evaluate(() => document.querySelector('.leaflet-popup-content')?.textContent ?? null);
    }
    results[16] = { bootCalls, ...state, popup };

    const missing = await open(ctx, base, '/campgrounds/narnia', 'case18 /campgrounds/narnia');
    results[18] = await missing.evaluate(() => document.title);
    await ctx.close();

    // Case 17: "Open Utah in the finder", for a visitor with location blocked and filters remembered from
    // an earlier visit (NPS only, Yosemite, near me 50 miles, California). No such link (before Task 18 the
    // page is "Page not found") is this case's FAIL, not a check that couldn't run.
    {
      const blocked = await newContext(browser, WIDE, { located: false });
      const calls = [];
      const p = await open(blocked, base, '/campgrounds/utah', 'case17 /campgrounds/utah', (pg) =>
        pg.on('request', (r) => {
          if (r.url().includes('/rpc/nearest_campgrounds')) calls.push(r.postData() ?? '');
        }),
      );
      await p.evaluate(() =>
        sessionStorage.setItem(
          'campsite-finder.finder',
          JSON.stringify({
            location: { lat: 37.75, lng: -119.59 },
            agencies: ['NPS'],
            states: ['CA'],
            regions: [],
            parks: ['yose'],
            nearMeEnabled: true,
            radiusMiles: 50,
            agenciesVersion: 2,
          }),
        ),
      );
      const link = p.locator('a:has-text("Open Utah in the finder")').first();
      const hasLink = (await link.count()) > 0;
      const href = hasLink ? await link.getAttribute('href') : null;
      let after = null;
      if (hasLink) {
        calls.length = 0;
        await link.click();
        await p.waitForURL((u) => u.pathname === '/' && !u.search.includes('state'), { timeout: 10000 }).catch(() => {});
        await p.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        await p.waitForTimeout(SETTLE_MS);
        after = await p.evaluate((prompt) => ({ prompt: document.body.innerText.includes(prompt) }), PROMPT);
      }
      results[17] = { hasLink, href, url: p.url().replace(base, ''), calls: calls.map((b) => JSON.parse(b || '{}')), after };
      await blocked.close();

      // The same link for a visitor who allows location (HOME, Minneapolis): the search is from them.
      const located = await newContext(browser, WIDE);
      const lcalls = [];
      const lp = await open(located, base, '/campgrounds/utah', 'case17 located /campgrounds/utah', (pg) =>
        pg.on('request', (r) => {
          if (r.url().includes('/rpc/nearest_campgrounds')) lcalls.push(r.postData() ?? '');
        }),
      );
      const llink = lp.locator('a:has-text("Open Utah in the finder")').first();
      let saved = null;
      if ((await llink.count()) > 0) {
        await llink.click();
        await lp.waitForURL((u) => u.pathname === '/' && !u.search.includes('state'), { timeout: 10000 }).catch(() => {});
        await lp.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
        await lp.waitForTimeout(SETTLE_MS);
        saved = await lp.evaluate(() => JSON.parse(sessionStorage.getItem('campsite-finder.finder') ?? 'null')?.location ?? null);
      }
      // Which MILES FROM ME choice is pressed (Task 22: the Finder starts at 250, but this link opens at All).
      const pressed = await lp.evaluate(() =>
        [...document.querySelectorAll('.radius-group button[aria-pressed="true"]')].map((b) => b.textContent.trim()),
      );
      results.located17 = { calls: lcalls.map((b) => JSON.parse(b || '{}')), saved, pressed };
      const bogus = await open(located, base, '/?state=zz', 'case17 /?state=zz');
      await bogus.waitForURL((u) => !u.search.includes('state'), { timeout: 10000 }).catch(() => {});
      results.bogus17 = bogus.url().replace(base, '');
      await located.close();
    }

    const phone = await newContext(browser, PHONE);
    results.statePhone = await (await open(phone, base, '/campgrounds/utah', 'case19 utah 390')).evaluate(SIDEWAYS);
    await phone.close();
  }

  // ---- Task 20 ----
  if (done(20)) {
    const amidon = results.rows.MO.find((r) => r.id === AMIDON);
    if (!amidon) throw new Error(`the dev seed has no ${AMIDON} (run seed-dev.sh)`);
    results.aboutCredits = {};
    for (const viewport of [PHONE, WIDE]) {
      const c = await newContext(browser, viewport);
      const about = await open(c, base, '/about', `case23 about ${viewport.width}`);
      results.aboutCredits[viewport.width] = await about.evaluate(() => {
        const box = (href) => document.querySelector(`.credits a[href="${href}"]`)?.closest('p')?.getBoundingClientRect();
        const osm = box('https://www.openstreetmap.org/copyright');
        const mdc = box('https://mdc.mo.gov/');
        return osm && mdc ? { osmBottom: Math.round(osm.bottom), mdcTop: Math.round(mdc.top) } : null;
      });
      await c.close();
    }
    const phone = await newContext(browser, PHONE);
    results.moPhone = await (await open(phone, base, '/campgrounds/missouri', 'case24 missouri 390')).evaluate(SIDEWAYS);
    await phone.close();
    // The Finder for a visitor standing at Amidon: its card is in the list; open it and read its links.
    const ctx = await browser.newContext({ viewport: WIDE, geolocation: { latitude: amidon.lat, longitude: amidon.lng }, permissions: ['geolocation'] });
    await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }));
    const page = await open(ctx, base, '/', 'case24 finder');
    const card = page.locator(`.campground-card[data-id="${AMIDON}"]`);
    await card.waitFor({ timeout: 15000 }).catch(() => {});
    if ((await card.count()) === 1) {
      await card.locator('.card-main').press('Enter');
      await card.locator('.campground-detail-panel').waitFor({ timeout: 5000 }).catch(() => {});
      results.amidonLinks = await card.evaluate((c) =>
        [...c.querySelectorAll('.campground-detail-panel .links a')].map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() })),
      );
    }
    await ctx.close();
  }

  // ---- Task 21 ----
  if (done(21)) {
    results.browse = {};
    const path = (page) => new URL(page.url()).pathname;
    const h1 = (page) => page.evaluate(() => [...document.querySelectorAll('h1')].map((h) => h.textContent.trim()));
    {
      // One page, resized: the link's place at every second width, because a few sample widths missed where the layout wraps.
      const ctx = await newContext(browser, { width: 1280, height: 800 });
      const page = await open(ctx, base, '/', 'case26 finder');
      await page.waitForSelector('.rt-map-layout', { timeout: 15000 });
      const widths = [901];
      for (let w = 320; w <= 1920; w += 2) widths.push(w);
      for (const width of widths) {
        await page.setViewportSize({ width, height: 800 });
        await page.waitForFunction((w) => innerWidth === w, width);
        results.browse[width] = await page.evaluate(() => {
          const all = [...document.querySelectorAll('a')].filter((a) => a.textContent.trim() === 'Browse by state');
          const links = all.filter((a) => a.getClientRects().length > 0);
          if (links.length !== 1) return { links: links.length };
          const a = links[0];
          const box = a.getBoundingClientRect();
          const tops = () => ['.rt-map-frame', '.rt-side .rt-scroll-list'].map((q) => document.querySelector(q)?.getBoundingClientRect().top ?? NaN);
          const frame = document.querySelector('.rt-map-frame').getBoundingClientRect();
          const out = {
            links: 1,
            place: a.closest('.filter-bar') ? 'the filter bar' : a.closest('.location-controls') ? 'location' : box.bottom <= frame.top ? 'above the map' : 'elsewhere',
            height: Math.round(box.height),
            firstScreen: box.top >= 0 && box.bottom <= innerHeight,
            tappable: [1, box.height / 2, box.height - 1].every((y) => document.elementFromPoint(box.left + box.width / 2, box.top + y) === a),
          };
          const bar = document.querySelector('.filter-bar').offsetHeight;
          const [map, list] = tops();
          all.forEach((x) => x.style.setProperty('display', 'none', 'important'));
          const [map0, list0] = tops();
          out.bar = bar - document.querySelector('.filter-bar').offsetHeight;
          out.map = Math.round(map - map0);
          out.list = Math.round(list - list0);
          all.forEach((x) => x.style.removeProperty('display'));
          return out;
        });
      }
      await ctx.close();
    }
    results.browseClick = {};
    for (const viewport of [WIDE, PHONE]) {
      const ctx = await newContext(browser, viewport);
      const page = await open(ctx, base, '/', `case26 click ${viewport.width}`);
      await page.waitForSelector('.rt-map-layout', { timeout: 15000 });
      const link = page.locator('a:visible', { hasText: /^Browse by state$/ });
      if ((await link.count()) === 1) {
        await link.click();
        await page.waitForURL('**/campgrounds', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(SETTLE_MS);
        results.browseClick[viewport.width] = { path: path(page), h1s: await h1(page) };
      }
      await ctx.close();
    }
    const ctx = await newContext(browser, PHONE);
    const page = await open(ctx, base, '/campgrounds', 'case27 /campgrounds 390');
    const walk = { list: await h1(page), sideways: await page.evaluate(SIDEWAYS) };
    // Where the h1 is inside the scrolling part of the page, and how far that is scrolled.
    const top = () =>
      page.evaluate(() => {
        const main = document.querySelector('.app-main');
        const box = document.querySelector('h1')?.getBoundingClientRect();
        const view = main.getBoundingClientRect();
        return { scrolled: Math.round(main.scrollTop), inView: !!box && box.top >= view.top && box.bottom <= view.bottom };
      });
    const scrollDown = () => page.evaluate(() => {
      const main = document.querySelector('.app-main');
      main.scrollTop = main.scrollHeight;
      return Math.round(main.scrollTop);
    });
    const missouri = page.locator('.app-main a', { hasText: /^Missouri$/ });
    if ((await missouri.count()) === 1) {
      await missouri.click();
      await page.waitForURL('**/campgrounds/missouri', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(SETTLE_MS);
      walk.state = { path: path(page), h1s: await h1(page) };
      const all = page.locator('.app-main a', { hasText: /^All states$/ });
      if ((await all.count()) === 1) {
        await all.click();
        await page.waitForURL('**/campgrounds', { timeout: 10000 }).catch(() => {});
        await page.waitForTimeout(SETTLE_MS);
        walk.back = { path: path(page), h1s: await h1(page) };
      }
    }
    // From the bottom of the list (Wyoming), and back from a scrolled state page: each page opens at its top.
    if (walk.back?.path === '/campgrounds') {
      walk.listDown = await scrollDown();
      await page.locator('.app-main a', { hasText: /^Wyoming$/ }).click();
      await page.waitForURL('**/campgrounds/wyoming', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(SETTLE_MS);
      walk.wyoming = { path: path(page), ...(await top()) };
      walk.stateDown = await scrollDown();
      await page.evaluate(() => [...document.querySelectorAll('.app-main a')].find((a) => a.textContent.trim() === 'All states')?.click());
      await page.waitForURL('**/campgrounds', { timeout: 10000 }).catch(() => {});
      await page.waitForTimeout(SETTLE_MS);
      walk.listAgain = { path: path(page), ...(await top()) };
    }
    await page.evaluate(() => {
      history.pushState(null, '', '/campgrounds/nowhere');
      dispatchEvent(new PopStateEvent('popstate', { state: null }));
    });
    await page.waitForTimeout(SETTLE_MS);
    walk.nowhere = await page.title();
    results.walk = walk;
    await ctx.close();
  }

  // ---- Task 22 ----
  if (done(22)) {
    results.labels = {};
    for (const viewport of [WIDE, PHONE]) {
      const ctx = await newContext(browser, viewport, { located: false });
      const page = await open(ctx, base, '/campgrounds/missouri', `case28 /campgrounds/missouri ${viewport.width}`);
      results.labels[viewport.width] = await page.evaluate(() =>
        ['.by-agency', '.nearby'].map((q) => document.querySelector(q)?.innerText.replace(/\s+/g, ' ').trim().slice(0, 40) ?? null),
      );
      await ctx.close();
    }
    const camper = await signIn(CAMPER);
    const ctx = await newContext(browser, WIDE, { session: camper, located: false });
    const deletes = [];
    // Any delete call is recorded and blocked, so no run can delete the seeded camper.
    await ctx.route(/\/functions\/v1\/delete-account/, (r) => r.abort());
    const page = await open(ctx, base, '/account', 'case29 /account', (p) =>
      p.on('request', (r) => {
        if (r.url().includes('/functions/v1/delete-account')) deletes.push(r.url());
      }),
    );
    const account = { deletes };
    const start = page.locator('button', { hasText: /^\s*Delete Account\s*$/ });
    await start.waitFor({ timeout: 15000 }).catch(() => {});
    if ((await start.count()) === 1) {
      await start.click();
      await page.waitForTimeout(300);
      account.confirm = await page.evaluate(() => document.querySelector('.danger-zone .confirm-text')?.innerText.replace(/\s+/g, ' ').trim() ?? null);
      account.yes = await page.locator('button:visible', { hasText: /^\s*Yes, delete my account\s*$/ }).count();
      await page.locator('button', { hasText: /^\s*Cancel\s*$/ }).click().catch(() => {});
      await page.waitForTimeout(300);
      account.closed = (await page.locator('.danger-zone .confirm-text').count()) === 0;
    }
    results.account = account;
    await ctx.close();

    // Case 31: MILES FROM ME starts at 250, and picking a place turns it to All (location allowed, HOME).
    // Opens the Finder in a new tab and records the body of every search it sends.
    const finder31 = async (label) => {
      const c = await newContext(browser, WIDE);
      const calls = [];
      const p = await open(c, base, '/', label, (pg) =>
        pg.on('request', (r) => {
          if (r.url().includes('/rpc/nearest_campgrounds')) calls.push(r.postData() ?? '');
        }),
      );
      const miles = p.locator('.filter-group', { has: p.locator('.rt-label', { hasText: /^MILES FROM ME$/ }) }).locator('button');
      const reset = p.locator('button', { hasText: /^\s*Reset filters\s*$/ });
      // Waits for the search a load or click started: the list's title is up (it shows once a search has
      // finished), nothing is "Updating…", and the tab's snapshot (written after a search succeeds) matches
      // `want` (nearMeEnabled, stateCount: how many states, parksSet: a park list rather than all parks).
      // A wrong app times out here and fails below.
      const searched = (want) =>
        p
          .waitForFunction(
            ([k, w]) => {
              const s = JSON.parse(sessionStorage.getItem(k) ?? 'null');
              if (!s || !document.querySelector('.rt-list-title') || document.body.innerText.includes('Updating…')) return false;
              return Object.entries(w).every(([key, v]) =>
                key === 'stateCount' ? s.states?.length === v : key === 'parksSet' ? (s.parks !== null) === v : s[key] === v,
              );
            },
            ['campsite-finder.finder', want],
            { timeout: 30000 },
          )
          .catch(() => {});
      // The pressed choices, whether Reset is disabled, and the distance each search since the last look asked for.
      const look = async () => {
        const bodies = calls.splice(0).map((b) => JSON.parse(b || '{}'));
        return {
          pressed: await miles.evaluateAll((bs) => bs.filter((b) => b.getAttribute('aria-pressed') === 'true').map((b) => b.textContent.trim())),
          resetDisabled: (await reset.count()) === 1 ? await reset.isDisabled() : null,
          distances: bodies.map((b) => b.max_distance_m ?? null),
          states: bodies.length ? (bodies[bodies.length - 1].state_filter ?? null) : undefined,
        };
      };
      const choose = async (name) => {
        const b = miles.filter({ hasText: new RegExp(`^\\s*${name}\\s*$`) });
        if ((await b.count()) !== 1) return false;
        await b.click();
        return true;
      };
      return { c, p, reset, searched, look, choose };
    };
    const m31 = {};
    {
      const { c, p, reset, searched, look, choose } = await finder31('case31 /');
      await searched({ nearMeEnabled: true });
      m31.first = await look();
      if (await choose('All')) {
        await searched({ nearMeEnabled: false });
        m31.all = await look();
        await p.reload({ waitUntil: 'load' });
        await p.waitForSelector('nav.app-nav', { timeout: 30000 });
        await searched({ nearMeEnabled: false });
        m31.reloaded = await look();
        if ((await reset.count()) === 1 && !(await reset.isDisabled())) {
          await reset.click();
          await searched({ nearMeEnabled: true });
        }
        m31.reset = await look();
      }
      await c.close();
    }
    {
      // Places: WHERE's West region off, 100, West back on, then PARK's first option ("Not in a national park") off.
      const { c, p, searched, look, choose } = await finder31('case31 places');
      await searched({ nearMeEnabled: true });
      await look();
      const where = p.locator('.filter-group', { has: p.locator('.rt-label', { hasText: /^WHERE$/ }) }).locator('p-multiselect');
      const west = p.locator('button.rt-text-btn', { hasText: /\bWest\s*$/ });
      // The dropdown animates open and redraws its region buttons when the states change, so the click is
      // retried, and the dropdown is closed before it's opened again.
      const overlay = p.locator('.p-multiselect-overlay');
      const toggleWest = async () => {
        for (let t = 0; t < 3; t++) {
          if (!(await overlay.isVisible())) await where.click();
          await west.first().waitFor({ timeout: 10000 }).catch(() => {});
          if ((await west.count()) !== 1) return false;
          try {
            await west.click({ timeout: 5000 });
          } catch {
            continue;
          }
          await p.keyboard.press('Escape');
          await overlay.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
          return true;
        }
        return false;
      };
      if (await toggleWest()) {
        await searched({ nearMeEnabled: false, stateCount: 38 });
        m31.westOff = await look();
        if (await choose('100')) {
          await searched({ nearMeEnabled: true, radiusMiles: 100 });
          await look();
          if (await toggleWest()) {
            await searched({ nearMeEnabled: true, stateCount: 51 });
            m31.westOn = await look();
          }
        }
      }
      const park = p.locator('.filter-group', { has: p.locator('.rt-label', { hasText: /^PARK$/ }) }).locator('p-multiselect');
      if (await overlay.isVisible()) {
        await p.keyboard.press('Escape');
        await overlay.waitFor({ state: 'hidden', timeout: 5000 }).catch(() => {});
      }
      await park.click();
      const option = p.locator('[role="option"]').first();
      await option.waitFor({ timeout: 10000 }).catch(() => {});
      if ((await option.count()) === 1) {
        await option.click();
        await p.keyboard.press('Escape');
        await searched({ nearMeEnabled: false, parksSet: true });
        m31.parkOff = await look();
      }
      await c.close();
    }
    results.miles = m31;
  }

  // ---- Task 19 ----
  if (done(19)) {
    await get('/help');
    results.header = {};
    const sizes = [
      ['1440', { width: 1440, height: 900 }, null],
      ['1280', WIDE, null],
      ['1024', { width: 1024, height: 800 }, null],
      ['390', PHONE, null],
      ['signed in 1440', { width: 1440, height: 900 }, CAMPER],
    ];
    for (const [k, viewport, who] of sizes) {
      // Signed in here, right before the page that uses it, so the API is still awake (see signIn).
      const session = who && (await signIn(who));
      const ctx = await newContext(browser, viewport, { session, located: false });
      results.header[k] = await (await open(ctx, base, '/about', `case21 /about ${k}`)).evaluate(HEADER_WORDS);
      if (k === '1280') {
        const nf = await open(ctx, base, '/no-such-page', 'case21 /no-such-page');
        results.notFoundLinks = await nf.evaluate(() => [...document.querySelectorAll('.app-main a')].map((a) => a.textContent.trim()));
      }
      await ctx.close();
    }
  }
  results.raw = raw;
} catch (err) {
  console.log(`ERROR ${err.stack || err.message}`);
  process.exit(2);
} finally {
  await browser?.close();
  server?.close();
}

// ---- Verdicts ----
const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });
const raw = results.raw;
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function publicTags(path, want, bad) {
  const h = raw[path].html;
  const url = SITE + path;
  const expect = {
    title: [titleOf(h), want.title],
    description: [tag(h, 'name', 'description'), want.description],
    canonical: [canonicalOf(h), url],
  };
  if (path !== '/') {
    Object.assign(expect, {
      'og:type': [tag(h, 'property', 'og:type'), 'website'],
      'og:site_name': [tag(h, 'property', 'og:site_name'), SITE_NAME],
      'og:title': [tag(h, 'property', 'og:title'), want.title],
      'og:description': [tag(h, 'property', 'og:description'), want.description],
      'og:url': [tag(h, 'property', 'og:url'), url],
      'og:image': [tag(h, 'property', 'og:image'), IMAGE],
      'twitter:card': [tag(h, 'name', 'twitter:card'), 'summary_large_image'],
      'twitter:title': [tag(h, 'name', 'twitter:title'), want.title],
      'twitter:description': [tag(h, 'name', 'twitter:description'), want.description],
      'twitter:image': [tag(h, 'name', 'twitter:image'), IMAGE],
    });
  }
  for (const [k, [got, w]] of Object.entries(expect)) if (got !== w) bad.push(`${path} ${k} ${JSON.stringify(got)}`);
  if (tag(h, 'name', 'robots') !== null) bad.push(`${path} has a robots tag`);
  if (want.h1 && !h1s(h).includes(want.h1)) bad.push(`${path} h1 ${JSON.stringify(h1s(h))}`);
}

{
  const bad = [];
  for (const [path, want] of Object.entries(PAGES)) publicTags(path, want, bad);
  judge(1, 'raw search tags', bad);
}
{
  const bad = [];
  for (const p of ['/about', '/help']) {
    if (raw[p].status !== 200 || !h1s(raw[p].html).includes(PAGES[p].h1)) bad.push(`${p}: ${raw[p].status}, h1 ${JSON.stringify(h1s(raw[p].html))}`);
  }
  const shell = (h) => /<app-root[^>]*>\s*<\/app-root>/.test(h);
  for (const p of CLIENT_ONLY) if (raw[p].status !== 200 || !shell(raw[p].html)) bad.push(`${p}: ${raw[p].status}, ${shell(raw[p].html) ? 'shell' : 'not the client shell'}`);
  const m = raw['/no-such-page'];
  if (m.status !== 404 || !shell(m.html)) bad.push(`/no-such-page: ${m.status}, ${shell(m.html) ? 'shell' : 'not the client shell'}`);
  judge(2, 'served like Vercel', bad);
}
{
  const r = results[3];
  const bad = [];
  if (r.about.navs !== 1 || r.about.h1s.length !== 1) bad.push(`/about booted to ${r.about.navs} headers and h1s ${JSON.stringify(r.about.h1s)}`);
  if (r.about.title !== PAGES['/about'].title) bad.push(`/about title ${JSON.stringify(r.about.title)}`);
  const help = PAGES['/help'];
  if (r.help.title !== help.title || r.help.description !== help.description || !same(r.help.canonical, [`${SITE}/help`]))
    bad.push(`after "?": ${JSON.stringify({ title: r.help.title, description: r.help.description, canonical: r.help.canonical })}`);
  if (r.login.robots !== 'noindex' || r.login.description !== null || r.login.canonical.length || r.login.ogTitle !== null || r.login.cardTitle !== null)
    bad.push(`/login: ${JSON.stringify(r.login)}`);
  if (r.missing.robots !== 'noindex' || r.missing.title !== `Page not found · ${SUFFIX}`) bad.push(`/no-such-page: ${JSON.stringify(r.missing)}`);
  judge(3, 'tags in the browser', bad);
}

if (done(17)) {
  {
    const h = raw['/'].html;
    const bad = [];
    if (h1s(h)[0] !== INTRO_H1) bad.push(`first h1 ${JSON.stringify(h1s(h)[0])}`);
    const t = text(bodyOf(h));
    const at = [INTRO_H1, ...INTRO].map((s) => t.indexOf(s));
    if (at.some((i) => i < 0)) bad.push(`intro text missing: ${JSON.stringify(at)}`);
    else if (at.some((i, k) => k > 0 && i < at[k - 1])) bad.push('intro paragraphs out of order');
    const finding = t.indexOf('Finding campgrounds near you');
    if (finding >= 0 && at[3] > finding) bad.push('"Finding campgrounds near you" comes before the intro');
    judge(4, 'raw home intro', bad);
  }
  {
    const r = results[5];
    const bad = [];
    if (r.headings[0] !== INTRO_H1) bad.push(`first heading ${JSON.stringify(r.headings[0])}`);
    if (!r.message?.startsWith(PROMPT)) bad.push(`prompt ${JSON.stringify(r.message)}`);
    if (r.error !== false) bad.push('the prompt is styled as an error');
    if (r.order !== true) bad.push('the prompt is not after the intro');
    if (!r.latitude) bad.push('no latitude box');
    else if (results.error5 === null) bad.push('a failed search after the prompt shows no message');
    else if (results.error5 !== true) bad.push('a failed search after the prompt is not styled as an error');
    judge(5, 'location blocked', bad);
  }
  {
    const h = raw['/about'].html;
    const t = text(bodyOf(h));
    const bad = [];
    if (!/<h2\b[^>]*>\s*Why this exists\s*<\/h2>/.test(h)) bad.push('no h2 "Why this exists"');
    for (const s of STORY) if (!t.includes(s)) bad.push(`missing: ${JSON.stringify(s.slice(0, 50))}…`);
    if (!/mailto:admin@farmer-forge\.com/i.test(h)) bad.push('no contact email');
    if (!t.includes('State campground data © OpenStreetMap contributors')) bad.push('no OpenStreetMap credit');
    if (t.includes('Because it sounded fun.')) bad.push('"Because it sounded fun." is still there');
    judge(6, 'raw About Us', bad);
  }
  {
    const r = raw['/robots.txt'];
    const lines = r.html.split('\n').map((l) => l.trim()).filter(Boolean);
    const bad = [];
    if (r.status !== 200 || !r.type.startsWith('text/plain')) bad.push(`${r.status} ${r.type}`);
    if (!same(lines, ROBOTS)) bad.push(`lines ${JSON.stringify(lines)}`);
    judge(7, 'robots.txt', bad);
  }
  {
    const r = raw['/sitemap.xml'];
    const want = ['/', '/about', '/help', ...(done(21) ? ['/campgrounds'] : []), ...(done(18) ? STATES.map((s) => `/campgrounds/${s.slug}`) : [])];
    const locs = [...r.html.matchAll(/<url>\s*<loc>([^<]*)<\/loc>\s*<\/url>/g)].map((m) => decode(m[1]));
    const bad = [];
    if (r.status !== 200 || !/xml/.test(r.type)) bad.push(`${r.status} ${r.type}`);
    if (!/^<\?xml version="1\.0" encoding="UTF-8"\?>\s*<urlset xmlns="http:\/\/www\.sitemaps\.org\/schemas\/sitemap\/0\.9">/.test(r.html) || !r.html.trim().endsWith('</urlset>'))
      bad.push('not a sitemaps.org urlset');
    if ((r.html.match(/<url>/g) ?? []).length !== locs.length) bad.push('a <url> without exactly one <loc>');
    if (!same(locs, want.map((p) => SITE + p))) bad.push(`URLs ${JSON.stringify(locs.map((l) => l.replace(SITE, '')))}`);
    for (const p of want) if (!isPrerendered(p)) bad.push(`${p} isn't prerendered`);
    judge(8, 'sitemap.xml', bad);
  }
  {
    const r = raw['/og-image.png'];
    const bad = [];
    const png = r.body.length > 24 && r.body.toString('latin1', 1, 4) === 'PNG';
    if (r.status !== 200 || r.type !== 'image/png' || !png) bad.push(`${r.status} ${r.type} ${png ? 'PNG' : 'not a PNG'}`);
    else if (r.body.readUInt32BE(16) !== 1200 || r.body.readUInt32BE(20) !== 630) bad.push(`${r.body.readUInt32BE(16)}×${r.body.readUInt32BE(20)}`);
    judge(9, 'share image', bad);
  }
}

if (done(18)) {
  const counts = (rows) =>
    AGENCIES.map((a) => ({ a, n: rows.filter((r) => r.agency === a).length }))
      .filter((c) => c.n > 0)
      .sort((x, y) => y.n - x.n || AGENCIES.indexOf(x.a) - AGENCIES.indexOf(y.a));
  const joinAnd = (p) => (p.length < 2 ? p.join('') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`);
  {
    const bad = [];
    for (const s of STATES) {
      const path = `/campgrounds/${s.slug}`;
      const r = raw[path];
      const n = results.rows[s.code].length;
      if (r.status !== 200 || !isPrerendered(path)) bad.push(`${s.slug}: ${r.status}${isPrerendered(path) ? '' : ', not prerendered'}`);
      if (h1s(r.html)[0] !== `Campgrounds in ${s.name}`) bad.push(`${s.slug} h1 ${JSON.stringify(h1s(r.html))}`);
      if (n === 0) {
        if (tag(r.html, 'name', 'robots') !== 'noindex') bad.push(`${s.slug} (no campgrounds) isn't noindex`);
        continue;
      }
      const full = `Campgrounds in ${s.name}: ${n} Federal & State Sites | Campsites`;
      const title = full.length <= 60 ? full : full.slice(0, full.lastIndexOf(' | '));
      if (titleOf(r.html) !== title) bad.push(`${s.slug} title ${JSON.stringify(titleOf(r.html))}`);
      if (!tag(r.html, 'name', 'description')?.startsWith(`Map of ${n} public campgrounds in ${s.name}: `))
        bad.push(`${s.slug} description ${JSON.stringify(tag(r.html, 'name', 'description'))}`);
      if (canonicalOf(r.html) !== SITE + path) bad.push(`${s.slug} canonical ${JSON.stringify(canonicalOf(r.html))}`);
      if (tag(r.html, 'name', 'robots') !== null) bad.push(`${s.slug} has a robots tag`);
    }
    judge(10, 'state pages prerendered', bad);
  }
  {
    const bad = [];
    for (const s of STATES) {
      const rows = results.rows[s.code];
      const h = raw[`/campgrounds/${s.slug}`].html;
      const listed = [...h.matchAll(/<li\b[^>]*id="cg-([^"]+)"/g)].map((m) => decode(m[1]));
      if (!same([...listed].sort(), rows.map((r) => r.id).sort())) bad.push(`${s.slug}: ${listed.length} rows listed, ${rows.length} in the data`);
      const shown = [...h.matchAll(/<span\b[^>]*class="agency-count"[^>]*>([\s\S]*?)<\/span>/g)].map((m) => text(m[1]));
      const want = counts(rows).map((c) => `${AGENCY_NAMES[c.a]} ${c.n}`);
      if (!same(shown, want)) bad.push(`${s.slug} counts ${JSON.stringify(shown)}, want ${JSON.stringify(want)}`);
    }
    const ut = results.rows.UT;
    const intro =
      `Campsites lists ${ut.length} public campground${ut.length === 1 ? '' : 's'} in Utah: ` +
      `${joinAnd(counts(ut).map((c) => PHRASES[c.a](c.n)))}. Pick a spot on the map or start from your location to see the closest ones first.`;
    if (!text(bodyOf(raw['/campgrounds/utah'].html)).includes(intro)) bad.push(`Utah's intro isn't ${JSON.stringify(intro)}`);
    judge(11, 'counts match the data', bad);
  }
  {
    const h = raw['/campgrounds/utah'].html;
    const scripts = [...h.matchAll(/<script\b[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
    const bad = [];
    const n = results.rows.UT.length;
    if (scripts.length !== 1) bad.push(`${scripts.length} ld+json scripts`);
    else {
      try {
        const d = JSON.parse(scripts[0]);
        if (d['@context'] !== 'https://schema.org' || d['@type'] !== 'ItemList') bad.push(`${d['@context']} ${d['@type']}`);
        if (d.numberOfItems !== n || d.itemListElement?.length !== n) bad.push(`numberOfItems ${d.numberOfItems}, ${d.itemListElement?.length} items, ${n} rows`);
        const off = (d.itemListElement ?? []).filter(
          (e, i) => e.position !== i + 1 || e.item?.['@type'] !== 'Campground' || !e.item?.name || e.item?.address?.addressRegion !== 'UT',
        );
        if (off.length) bad.push(`${off.length} items not a numbered Campground in UT, e.g. ${JSON.stringify(off[0]).slice(0, 120)}`);
      } catch (e) {
        bad.push(`doesn't parse: ${e.message}`);
      }
    }
    judge(12, "Utah's JSON-LD", bad);
  }
  {
    const bad = [];
    for (const [slug, names] of [['utah', ['Arizona', 'Colorado', 'Idaho', 'Nevada', 'Wyoming']], ['district-of-columbia', ['Maryland', 'Virginia']]]) {
      const got = links(byClass(raw[`/campgrounds/${slug}`].html, 'p', 'nearby'));
      const want = names.map((n) => ({ href: `/campgrounds/${n.toLowerCase().replace(/ /g, '-')}`, text: n }));
      if (!same(got, want)) bad.push(`${slug}: ${JSON.stringify(got)}`);
    }
    judge(13, 'nearby links', bad);
  }
  {
    const bad = [];
    let withState = 0;
    for (const s of STATES) {
      const has = results.rows[s.code].some((r) => (done(20) ? r.id.startsWith('osm:') : r.agency === 'STATE'));
      withState += has ? 1 : 0;
      const credit = text(bodyOf(raw[`/campgrounds/${s.slug}`].html)).includes('State campground data © OpenStreetMap contributors');
      if (has !== credit) bad.push(`${s.slug}: ${has ? 'State campgrounds, no credit' : 'credit without State campgrounds from OpenStreetMap'}`);
    }
    if (withState === 0) bad.push('no state has a State campground in the data, so the credit was never seen (is the dev seed loaded?)');
    judge(14, 'OpenStreetMap credit', bad);
  }
  {
    const nav = raw['/'].html.match(/<nav\b[^>]*class="by-state"[^>]*>([\s\S]*?)<\/nav>/);
    const got = links(nav?.[1]);
    const want = STATES.map((s) => ({ href: `/campgrounds/${s.slug}`, text: s.name }));
    const bad = [];
    if (!nav || !/Browse by state/.test(nav[1])) bad.push('no "Browse by state"');
    if (!same(got, want)) bad.push(`${got.length} links, first differences: ${JSON.stringify(got.filter((l, i) => !same(l, want[i])).slice(0, 3))}`);
    judge(15, 'raw home state grid', bad);
  }
  {
    const r = results[16];
    const bad = [];
    if (r.bootCalls !== 0) bad.push(`asked Supabase for the rows ${r.bootCalls} time(s) on boot`);
    if (!same(r.h1s, ['Campgrounds in Utah'])) bad.push(`h1s ${JSON.stringify(r.h1s)}`);
    if (r.rows !== results.rows.UT.length) bad.push(`${r.rows} rows in the browser, ${results.rows.UT.length} in the data`);
    if (!r.map) bad.push('no map');
    if (r.popup === null) bad.push("couldn't open a map popup");
    else if (/Add to trip/.test(r.popup)) bad.push(`popup offers "Add to trip…": ${JSON.stringify(r.popup)}`);
    judge(16, "Utah's page in the browser", bad);
  }
  {
    const r = results[17];
    const bad = [];
    const last = r.calls[r.calls.length - 1];
    if (!r.hasLink) bad.push('no "Open Utah in the finder" link');
    else {
      if (r.href !== '/?state=UT') bad.push(`the link goes to ${r.href}`);
      if (r.url !== '/') bad.push(`the address is ${r.url}, not / (?state should leave it once applied)`);
      if (r.after?.prompt) bad.push('the finder asked for location instead of searching');
      if (!last) bad.push('the finder made no search');
      else {
        const where = { state_filter: last.state_filter, max_distance_m: last.max_distance_m, agency_filter: last.agency_filter, park_filter: last.park_filter ?? null, at: [last.user_lat, last.user_lng] };
        const inUtah = last.user_lat > 37 && last.user_lat < 42 && last.user_lng > -114.05 && last.user_lng < -109.04;
        if (!same(last.state_filter, ['UT']) || last.max_distance_m !== EVERYWHERE || !same([...(last.agency_filter ?? [])].sort(), [...AGENCIES].sort()) || (last.park_filter ?? null) !== null || !inUtah)
          bad.push(`the search: ${JSON.stringify(where)}`);
      }
      const l = results.located17;
      const llast = l.calls[l.calls.length - 1];
      const near = (a, b) => Math.abs(a - b) < 0.01;
      if (!llast) bad.push('location allowed: the finder made no search');
      else if (!same(llast.state_filter, ['UT']) || !near(llast.user_lat, HOME.latitude) || !near(llast.user_lng, HOME.longitude))
        bad.push(`location allowed: the search ran from ${JSON.stringify([llast.user_lat, llast.user_lng])} for ${JSON.stringify(llast.state_filter)}, not from the visitor for Utah`);
      else if (llast.max_distance_m !== EVERYWHERE) bad.push(`location allowed: the search asked for ${llast.max_distance_m} m, not every distance`);
      if (!same(l.pressed, ['All'])) bad.push(`location allowed: MILES FROM ME shows ${JSON.stringify(l.pressed)} pressed, not only All`);
      if (!l.saved || !near(l.saved.lat, HOME.latitude) || !near(l.saved.lng, HOME.longitude))
        bad.push(`location allowed: the tab remembers ${JSON.stringify(l.saved)} as the visitor's location`);
      if (results.bogus17 !== '/') bad.push(`/?state=zz: the address is ${results.bogus17}, not /`);
    }
    judge(17, 'Open in the finder', bad);
  }
  {
    const bad = [];
    if (raw['/campgrounds/narnia'].status !== 404) bad.push(`raw ${raw['/campgrounds/narnia'].status}`);
    if (results[18] !== `Page not found · ${SUFFIX}`) bad.push(`title ${JSON.stringify(results[18])}`);
    judge(18, 'unknown state', bad);
  }
  {
    const bad = [];
    for (const [k, r] of [['home', results.homePhone], ['utah', results.statePhone]]) if (r.page || r.main) bad.push(`${k} ${JSON.stringify(r)}`);
    judge(19, 'no sideways scroll at 390px', bad);
  }
}
{
  const real = errors.filter((e) => !/net::ERR_/.test(e));
  if (errors.length > 0 && real.length === 0) {
    console.log(`ERROR only network errors in the console: ${errors.join(' | ')}`);
    process.exit(2);
  }
  judge(20, 'no console errors', real);
}
if (done(20)) {
  const listed = (r) => Boolean(r.lat || r.lng); // the app's hasLocation: 0,0 has no directions
  {
    const bad = [];
    let intros = 0;
    let places = 0;
    for (const s of STATES) {
      const rows = results.rows[s.code];
      if (rows.length === 0) continue;
      const c = AGENCIES.map((a) => ({ a, n: rows.filter((r) => r.agency === a).length }))
        .filter((x) => x.n > 0)
        .sort((x, y) => y.n - x.n || AGENCIES.indexOf(x.a) - AGENCIES.indexOf(y.a));
      const and = (p) => (p.length < 2 ? p.join('') : `${p.slice(0, -1).join(', ')} and ${p[p.length - 1]}`);
      const h = raw[`/campgrounds/${s.slug}`].html;
      const intro = `Campsites lists ${rows.length} public campground${rows.length === 1 ? '' : 's'} in ${s.name}: ${and(c.map((x) => PHRASES[x.a](x.n)))}. Pick a spot on the map or start from your location to see the closest ones first.`;
      const description = `Map of ${rows.length} public campgrounds in ${s.name}: ${and(c.slice(0, 3).map((x) => PLACES[x.a]))}. With links to book and directions.`;
      if (!text(bodyOf(h)).includes(intro)) bad.push(`${s.slug}'s intro isn't ${JSON.stringify(intro)}`);
      if (tag(h, 'name', 'description') !== description) bad.push(`${s.slug}'s description is ${JSON.stringify(tag(h, 'name', 'description'))}, not ${JSON.stringify(description)}`);
      if (c.some((x) => x.a === 'STATE')) intros++;
      if (c.slice(0, 3).some((x) => x.a === 'STATE')) places++;
    }
    if (intros === 0) bad.push('no state has a State campground in the data, so "on state lands" was never seen (is the dev seed loaded?)');
    if (places === 0) bad.push('no state has STATE in its top three agencies, so the description\'s "state lands" was never seen (is the dev seed loaded?)');
    if (!text(bodyOf(raw['/help'].html)).includes('STATE (state parks, state forests and conservation areas).')) bad.push("Help's STATE words are not the new ones");
    judge(22, 'state lands wording', bad);
  }
  {
    const bad = [];
    const credited = (h) => text(bodyOf(h)).includes(MDC_CREDIT) && links(bodyOf(h)).some((l) => same(l, MDC_LINK));
    if (!credited(raw['/about'].html)) bad.push('About: no MDC credit with its link');
    for (const [w, r] of Object.entries(results.aboutCredits))
      if (!r || r.mdcTop < r.osmBottom) bad.push(`About at ${w}px: the MDC credit isn't below the OpenStreetMap credit ${JSON.stringify(r)}`);
    let withMdc = 0;
    for (const s of STATES) {
      const has = results.rows[s.code].some((r) => r.id.startsWith('mdc:'));
      withMdc += has ? 1 : 0;
      const h = raw[`/campgrounds/${s.slug}`].html;
      if (has && !credited(h)) bad.push(`${s.slug}: MDC rows, no credit with its link`);
      if (!has && text(bodyOf(h)).includes(MDC_CREDIT)) bad.push(`${s.slug}: MDC credit without MDC rows`);
    }
    if (withMdc === 0) bad.push('no state lists an mdc: row, so the credit was never seen (is the dev seed loaded?)');
    judge(23, 'MDC credit', bad);
  }
  {
    const bad = [];
    let mdc = 0;
    let own = 0;
    for (const s of STATES) {
      const h = bodyOf(raw[`/campgrounds/${s.slug}`].html);
      const byId = new Map([...h.matchAll(/<li\b[^>]*id="cg-([^"]+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => [decode(m[1]), links(m[2]).find((l) => l.text === 'Directions')?.href ?? null]));
      const off = results.rows[s.code].filter((r) => {
        const isMdc = r.id.startsWith('mdc:');
        if (isMdc) mdc++;
        else if (r.directions_url) own++;
        const want = !listed(r) ? null : isMdc ? mapsTo(r) : r.directions_url || mapsTo(r);
        return (byId.get(r.id) ?? null) !== want;
      });
      if (off.length) bad.push(`${s.slug}: ${off.length} rows with the wrong Directions link, e.g. ${off[0].id} ${JSON.stringify(byId.get(off[0].id) ?? null)}`);
    }
    if (mdc === 0 || own === 0) bad.push(`the data has ${mdc} mdc: rows and ${own} others with their own directions link; both are needed to judge this`);
    const a = results.rows.MO.find((r) => r.id === AMIDON);
    const want = [{ href: a.reservation_url, text: 'Visit website' }, { href: mapsTo(a), text: 'Directions' }];
    if (!same(results.amidonLinks, want)) bad.push(`Amidon's card in the Finder has ${JSON.stringify(results.amidonLinks ?? 'no card')}, not ${JSON.stringify(want)}`);
    if (results.moPhone.page || results.moPhone.main) bad.push(`Missouri scrolls sideways at 390px ${JSON.stringify(results.moPhone)}`);
    judge(24, 'directions', bad);
  }
}
if (done(21)) {
  {
    const bad = [];
    const r = raw['/campgrounds'];
    const home = links(raw['/'].html.match(/<nav\b[^>]*class="by-state"[^>]*>([\s\S]*?)<\/nav>/)?.[1]);
    const got = links(byClass(r.html, 'main', 'app-main'));
    if (r.status !== 200 || !isPrerendered('/campgrounds')) bad.push(`${r.status}${isPrerendered('/campgrounds') ? '' : ', not prerendered'}`);
    if (!same(h1s(r.html), [PAGES['/campgrounds'].h1])) bad.push(`h1s ${JSON.stringify(h1s(r.html))}`);
    if (!text(bodyOf(r.html)).includes(STATES_INTRO)) bad.push('no intro');
    if (home.length !== 51 || !same(got, home)) bad.push(`${got.length} links, the home page has ${home.length}; first differences: ${JSON.stringify(got.filter((l, i) => !same(l, home[i])).slice(0, 3))}`);
    const without = STATES.filter((s) => links(bodyOf(raw[`/campgrounds/${s.slug}`].html)).filter((l) => same(l, { href: '/campgrounds', text: 'All states' })).length !== 1);
    if (without.length) bad.push(`${without.length} state pages without exactly one "All states" link, e.g. ${without[0].slug}`);
    judge(25, 'the list of states', bad);
  }
  {
    const bad = [];
    const at = {}; // each fault and the widths it's seen at
    const fault = (w, text) => (at[text] ??= []).push(Number(w));
    for (const [w, r] of Object.entries(results.browse)) {
      if (r.links !== 1) {
        fault(w, `${r.links} visible "Browse by state" links`);
        continue;
      }
      const small = Number(w) <= 900;
      if (r.place !== (small ? 'above the map' : 'location')) fault(w, `the link is in/at: ${r.place}`);
      if (r.height !== 24) fault(w, `the link is ${r.height}px high`);
      if (!r.firstScreen) fault(w, "the link isn't on the first screen");
      if (!r.tappable) fault(w, "part of the link can't be tapped");
      if (r.bar !== 0) fault(w, `the filter bar is ${r.bar}px taller`);
      // On a small screen the list is below the map and moves with it.
      if (!(r.map <= (small ? 20 : 0))) fault(w, `the map is ${r.map}px lower`);
      if (!(r.list <= (small ? 20 : 4))) fault(w, `the list is ${r.list}px lower`);
    }
    for (const [text, ws] of Object.entries(at)) bad.push(`${text} (${ws.length} widths, ${Math.min(...ws)} to ${Math.max(...ws)}px)`);
    if (Object.keys(results.browse).length !== 802) bad.push(`measured ${Object.keys(results.browse).length} widths, not 802`);
    for (const w of [WIDE.width, PHONE.width]) {
      if (!same(results.browseClick[w], { path: '/campgrounds', h1s: ['Campgrounds by state'] })) bad.push(`${w}px: clicking it gave ${JSON.stringify(results.browseClick[w])}`);
    }
    judge(26, 'Browse by state in the Finder', bad);
  }
  {
    const w = results.walk;
    const bad = [];
    if (!same(w.list, ['Campgrounds by state'])) bad.push(`h1s ${JSON.stringify(w.list)}`);
    if (w.sideways.page || w.sideways.main) bad.push(`scrolls sideways at 390px ${JSON.stringify(w.sideways)}`);
    if (!same(w.state, { path: '/campgrounds/missouri', h1s: ['Campgrounds in Missouri'] })) bad.push(`"Missouri" gave ${JSON.stringify(w.state)}`);
    if (!same(w.back, { path: '/campgrounds', h1s: ['Campgrounds by state'] })) bad.push(`"All states" gave ${JSON.stringify(w.back)}`);
    if (!(w.listDown > 0 && w.stateDown > 0)) bad.push(`nothing to scroll: the list ${w.listDown}px, Wyoming ${w.stateDown}px`);
    if (!same(w.wyoming, { path: '/campgrounds/wyoming', scrolled: 0, inView: true })) bad.push(`"Wyoming", from the bottom of the list, gave ${JSON.stringify(w.wyoming)}`);
    if (!same(w.listAgain, { path: '/campgrounds', scrolled: 0, inView: true })) bad.push(`"All states", from the bottom of Wyoming, gave ${JSON.stringify(w.listAgain)}`);
    if (w.nowhere !== `Page not found · ${SUFFIX}`) bad.push(`/campgrounds/nowhere inside the app: ${JSON.stringify(w.nowhere)}`);
    judge(27, 'to a state and back', bad);
  }
}
if (done(19)) {
  const bad = [];
  for (const [k, h] of Object.entries(results.header)) {
    if (h.label) bad.push(`${k}: the CAMPSITES section label is still there`);
    if (h.campsites !== 1) bad.push(`${k}: "Campsites" ${h.campsites} times in the header`);
    if (h.finder) bad.push(`${k}: "Finder" in the header`);
    if (h.first?.text !== 'Campsites' || h.first?.href !== '/') bad.push(`${k}: first nav link ${JSON.stringify(h.first)}`);
  }
  if (!results.notFoundLinks?.includes('Back to Campsites')) bad.push(`not-found links ${JSON.stringify(results.notFoundLinks)}`);
  const help = raw['/help'].html;
  const step = text(help.match(/id="find"[\s\S]*?<li\b[^>]*>([\s\S]*?)<\/li>/)?.[1] ?? '');
  if (!step.startsWith('Open the Campsite Finder. ')) bad.push(`Help's first step: ${JSON.stringify(step.slice(0, 60))}`);
  if (/<strong\b[^>]*>\s*Finder\s*<\/strong>/i.test(help)) bad.push('Help still names a bold "Finder"');
  judge(21, 'the header says Campsites once', bad);
}

if (done(22)) {
  {
    const bad = [];
    for (const s of STATES) {
      const html = bodyOf(raw[`/campgrounds/${s.slug}`].html);
      for (const label of ['By who runs them:', 'Nearby:']) {
        const at = html.indexOf(`${label}</span>`);
        if (at < 0) {
          if (label === 'Nearby:') bad.push(`${s.slug}: no "Nearby:" label`);
          continue;
        }
        if (!/^\s/.test(html.slice(at + label.length + '</span>'.length))) bad.push(`${s.slug}: no space after "${label}"`);
      }
    }
    for (const [w, [counts, near]] of Object.entries(results.labels)) {
      if (!/^By who runs them: \S/.test(counts ?? '')) bad.push(`${w}px Missouri shows ${JSON.stringify(counts)}`);
      if (!/^Nearby: \S/.test(near ?? '')) bad.push(`${w}px Missouri shows ${JSON.stringify(near)}`);
    }
    judge(28, 'state page label spaces', bad.length > 6 ? [...bad.slice(0, 6), `and ${bad.length - 6} more`] : bad);
  }
  {
    const a = results.account;
    const bad = [];
    if (a.confirm !== DELETE_CONFIRM) bad.push(`the confirmation reads ${JSON.stringify(a.confirm)}`);
    if (a.yes !== 1) bad.push(`${a.yes ?? 0} visible "Yes, delete my account" buttons`);
    if (!a.closed) bad.push('"Cancel" left the confirmation open');
    if (a.deletes.length) bad.push(`delete-account was called ${a.deletes.length} times`);
    judge(29, 'account deletion wording', bad);
  }
  {
    const help = raw['/help'].html;
    const bad = [];
    const steps = [...(help.match(/id="account"[\s\S]*?<\/ol>/)?.[0] ?? '').matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)].map((m) => text(m[1]));
    if (!steps[2]?.endsWith(HELP_DELETE)) bad.push(`"My account" step 3 reads ${JSON.stringify(steps[2] ?? null)}`);
    judge(30, 'Help on deleting the account', bad);
  }
  {
    const m = results.miles;
    const bad = [];
    const at250 = (d) => d?.length > 0 && d.every((x) => Math.abs(x - 250 * 1609.34) < 1);
    const atAll = (d) => d?.length > 0 && d.every((x) => x === EVERYWHERE);
    const only = (l, want) => same(l?.pressed, [want]);
    if (!only(m.first, '250') || m.first.resetDisabled !== true || !at250(m.first.distances)) bad.push(`first visit ${JSON.stringify(m.first)}`);
    if (!only(m.all, 'All') || m.all?.resetDisabled !== false || !atAll(m.all?.distances)) bad.push(`after "All" ${JSON.stringify(m.all ?? null)}`);
    if (!only(m.reloaded, 'All') || !atAll(m.reloaded?.distances)) bad.push(`after a reload ${JSON.stringify(m.reloaded ?? null)}`);
    if (!only(m.reset, '250') || m.reset?.resetDisabled !== true || !at250(m.reset?.distances)) bad.push(`after "Reset filters" ${JSON.stringify(m.reset ?? null)}`);
    const w = m.westOff;
    if (!only(w, 'All') || !atAll(w?.distances) || w.states?.length !== 38 || w.states.includes('UT')) bad.push(`after turning West off ${JSON.stringify(w ?? null)}`);
    const at100 = (d) => d?.length > 0 && d.every((x) => Math.abs(x - 100 * 1609.34) < 1);
    if (!only(m.westOn, '100') || !at100(m.westOn?.distances) || m.westOn.states !== null) bad.push(`after 100 and West back on ${JSON.stringify(m.westOn ?? null)}`);
    if (!only(m.parkOff, 'All') || !atAll(m.parkOff?.distances)) bad.push(`after unticking a PARK option ${JSON.stringify(m.parkOff ?? null)}`);
    const help = raw['/help'].html;
    const step = [...(help.match(/id="filters"[\s\S]*?<\/ol>/)?.[0] ?? '').matchAll(/<li\b[^>]*>([\s\S]*?)<\/li>/g)]
      .map((x) => text(x[1]))
      .find((t) => t.startsWith('MILES FROM ME'));
    if (!step?.endsWith(HELP_MILES)) bad.push(`Help's MILES FROM ME step reads ${JSON.stringify(step ?? null)}`);
    judge(31, 'MILES FROM ME starts at 250', bad);
  }
}

let failed = 0;
for (const v of verdicts) {
  if (v.bad.length === 0) console.log(`PASS ${v.n} ${v.title}`);
  else {
    failed++;
    console.log(`FAIL ${v.n} ${v.title}: ${v.bad.join('; ')}`);
  }
}
if (failed > 0) {
  console.log(`SEO CHECK (task ${TASK}) FAILED: ${failed} of ${verdicts.length}.`);
  process.exit(1);
}
console.log(`SEO CHECK (task ${TASK}) PASSED: all ${verdicts.length}.`);
