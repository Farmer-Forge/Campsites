// NAME SEARCH CHECK — judges Task 23 (MDC design, Part B: the Finder's "Find a campground by
// name") in a production build, against the local stack and the dev seed (Amidon Memorial
// Conservation Area, mdc:8426, from seed-mdc.sql; the Part B migration's search function). The
// loop's own file: workers never edit it.
//
//   1. Typing: under 3 characters shows nothing and sends nothing; typing "amidon" quickly sends
//      exactly one search, "amidon"; the dropdown's first row is Amidon with "STATE · MO".
//   2. A typo ("amidon memorail") still lists Amidon.
//   3. No match ("zzzzqqqq") says `No campgrounds match “zzzzqqqq”.` and "Know a place we're missing?
//      Suggest it →", a link to /login when signed out; a query of only generic words ("campground")
//      lists nothing.
//  3b. Signed out, that link goes to /login and, once Pat signs in, comes back to the Finder.
//  3c. Signed in, it is a button; it opens the Suggest a campground dialog with the name filled in
//      ("zzzzqqqq") and stays on the Finder (Task 24; suggest-check.mjs judges the dialog itself).
//   4. A retired campground (one with no live twin of the same name) is never listed.
//   5. Picking Amidon from Minneapolis: Miles stays where it was (250), the list's first card is
//      Amidon, the map is centred on it, the dropdown closes and nothing says it's hidden.
//   6. With the STATE chip off, picking Amidon says "“Amidon Memorial Conservation Area” is hidden by
//      your filters." with a Clear filters button; the list doesn't include it. Clear filters turns
//      the chip on and puts Amidon first.
//   7. The same when WHERE leaves out Missouri, and when PARK is Ozark only.
//   8. Keyboard: ArrowDown marks the first row (aria-selected), Enter picks it; Escape closes the
//      dropdown and keeps the text.
//   9. At 390px wide the open dropdown sits inside the screen and the page doesn't scroll sideways.
//  10. Typing another character drops the old rows at once, so none can be shown (ArrowDown included)
//      or picked before the new text's answer arrives; and leaving the box while a search is on its
//      way means its answer doesn't open the list.
//  11. No console errors on any page above.
// Exit 0 all pass, 1 a case fails, 2 the check couldn't run (no build, the stack or the seed
// missing, or only network errors in the console).
//
//   node ralphloop/name-search-check.mjs dist/campsite-finder/browser
//
// Needs the worker image (Playwright through NODE_PATH), the local stack (SUPABASE_URL,
// SUPABASE_ANON_KEY) and the dev seed with the Part B migration. Map tiles are stubbed. Leaflet's map
// is reached by hooking window.L as the page loads, as in saved-check.mjs. It writes nothing.
// Written by Lisa, 2026-12-23.
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveSpa } from './serve-spa.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BUILD_DIR = process.argv[2];
const API = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
if (!BUILD_DIR || !API || !ANON) {
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… node name-search-check.mjs <build dir>');
  process.exit(2);
}
if (!existsSync(`${BUILD_DIR}/index.html`)) {
  console.log(`ERROR no build at ${BUILD_DIR}`);
  process.exit(2);
}
const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const CAMPER = { email: 'pat@campsites.test', password: 'campsites-pat' };
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
const HOME = { latitude: 44.98, longitude: -93.27 }; // Minneapolis, far from Amidon (southeast Missouri)
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SETTLE_MS = 700;
const FINDER_KEY = 'campsite-finder.finder';
const AMIDON = { id: 'mdc:8426', name: 'Amidon Memorial Conservation Area' };
const BOX = 'input[aria-label="Find a campground by name"]';
const HIDDEN_TEXT = `“${AMIDON.name}” is hidden by your filters.`;

const HOOK = () => {
  let real;
  Object.defineProperty(window, 'L', {
    configurable: true,
    get: () => real,
    set: (v) => {
      real = v;
      try {
        v.Map.addInitHook(function () {
          window.__map = this;
        });
      } catch {}
    },
  });
};

const errors = [];
const searches = []; // every search_campgrounds_by_name request's q, in order

async function rest(method, path, body) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    method,
    headers: { apikey: ANON, Authorization: `Bearer ${ANON}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} failed: HTTP ${res.status} ${await res.text()}`);
  return res.json();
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
  return s;
}

async function newContext(browser, viewport = WIDE, session = null) {
  const ctx = await browser.newContext({ viewport, geolocation: HOME, permissions: ['geolocation'] });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }));
  await ctx.addInitScript(HOOK);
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

function watch(page, label) {
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${label}: console ${m.text()}`);
  });
  page.on('request', (r) => {
    if (r.method() === 'POST' && r.url().includes('/rpc/search_campgrounds_by_name')) {
      try {
        searches.push(JSON.parse(r.postData() ?? '{}').q);
      } catch {
        searches.push('?');
      }
    }
  });
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(SETTLE_MS);
}

// A search has finished (the list's title shows only then) and the map is up. From Minneapolis at 250
// miles the seed's list is empty (its campgrounds are in the Ozarks and Rhode Island), so no card is needed.
const SEARCHED = () => !!window.__map && !!document.querySelector('.rt-list-title');
const NOT_UPDATING = () => !document.body.innerText.includes('Updating…');

async function openFinder(ctx, label) {
  const page = await ctx.newPage();
  watch(page, label);
  await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForFunction(SEARCHED, null, { timeout: 30000 });
  await page.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
  await settle(page);
  return page;
}

async function reloadFinder(page) {
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(SEARCHED, null, { timeout: 30000 });
  await page.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
  await settle(page);
}

// Runs in the page: the dropdown, the list and the controls.
const STATE = () => {
  const options = [...document.querySelectorAll('.name-option')].map((o) => ({
    id: o.getAttribute('data-id'),
    text: o.textContent.replace(/\s+/g, ' ').trim(),
    selected: o.getAttribute('aria-selected') === 'true',
  }));
  const miles = [...document.querySelectorAll('.filter-group')].find((g) => g.querySelector('.rt-label')?.textContent.trim() === 'MILES FROM ME');
  const chip = (name) => [...document.querySelectorAll('.chip')].find((c) => c.textContent.trim() === name)?.getAttribute('aria-pressed');
  const box = document.querySelector('input[aria-label="Find a campground by name"]');
  const list = document.querySelector('.name-menu');
  const rect = list?.getBoundingClientRect();
  let center = null;
  try {
    center = window.__map?.getCenter() ?? null;
  } catch {
    // On a page with no map (the login page), Leaflet's last map is gone.
  }
  return {
    options,
    listOpen: !!document.querySelector('[role="listbox"]'),
    empty: document.querySelector('.name-empty p')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
    miles: miles?.querySelector('button[aria-pressed="true"]')?.textContent.trim() ?? null,
    firstCard: document.querySelector('.campground-card')?.getAttribute('data-id') ?? null,
    cards: [...document.querySelectorAll('.campground-card')].map((c) => c.getAttribute('data-id')),
    hidden: [...document.querySelectorAll('.pick-hidden')].map((e) => e.textContent.replace(/\s+/g, ' ').trim()).find((t) => t.includes('is hidden by your filters')) ?? null,
    dialog: (() => {
      const d = document.querySelector('dialog[open]');
      return d ? { title: d.querySelector('h2')?.textContent.trim() ?? null, name: d.querySelector('input[name="suggestName"]')?.value ?? null } : null;
    })(),
    suggest: (() => {
      const e = document.querySelector('.name-suggest a, .name-suggest button');
      return e ? { tag: e.tagName, text: e.textContent.replace(/\s+/g, ' ').trim(), href: e.getAttribute('href'), around: e.parentElement.textContent.replace(/\s+/g, ' ').trim() } : null;
    })(),
    where: location.pathname + location.search,
    clearButton: !![...document.querySelectorAll('.pick-hidden button')].find((b) => b.textContent.trim() === 'Clear filters'),
    stateChip: chip('STATE'),
    boxText: box?.value ?? null,
    expanded: box?.getAttribute('aria-expanded') ?? null,
    center: center ? { lat: center.lat, lng: center.lng } : null,
    snapshot: JSON.parse(sessionStorage.getItem('campsite-finder.finder') ?? 'null'),
    listRight: rect?.right ?? null,
    listLeft: rect?.left ?? null,
    scrollWidth: document.scrollingElement.scrollWidth,
    bodyText: document.body.innerText,
  };
};

const state = (page) => page.evaluate(STATE);

async function typeSlowly(page, text, delay = 40) {
  await page.locator(BOX).click();
  await page.locator(BOX).pressSequentially(text, { delay });
}

async function typeAndWait(page, text) {
  const sent = searches.length;
  await page.locator(BOX).fill('');
  await page.locator(BOX).fill(text);
  // The search goes out after the 250 ms debounce; give its answer time to be drawn.
  for (let i = 0; i < 100 && searches.length === sent; i++) await page.waitForTimeout(100);
  await page.waitForTimeout(700);
}

async function pickAmidon(page) {
  await typeAndWait(page, 'amidon');
  await page.locator(`.name-option[data-id="${AMIDON.id}"]`).click();
  await page.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
  await page.waitForFunction(() => !document.body.innerText.includes('Finding campgrounds'), null, { timeout: 30000 });
  await settle(page);
}

let BASE = '';
const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });
let server = null;
let browser = null;
const r = {};
try {
  const served = await serveSpa(BUILD_DIR);
  server = served.server;
  BASE = served.url;
  browser = await chromium.launch();

  // The seed: Amidon (through the search function itself) and a retired campground with no live twin.
  const seeded = await rest('POST', 'rpc/search_campgrounds_by_name', { q: 'amidon memorial', max_results: 5 }).catch(() => null);
  const amidon = seeded?.find((m) => m.id === AMIDON.id);
  if (!amidon) throw new Error('search_campgrounds_by_name did not return Amidon (the stack lacks the Part B migration or seed-mdc.sql)');
  const retired = await rest('GET', 'campgrounds?select=id,name&retired_at=not.is.null&limit=50');
  let retiredPick = null;
  for (const c of retired) {
    const live = await rest('GET', `campgrounds?select=id&retired_at=is.null&name=eq.${encodeURIComponent(c.name)}`);
    if (live.length === 0 && c.name.trim().length >= 3) {
      retiredPick = c;
      break;
    }
  }
  if (!retiredPick) throw new Error('the dev seed has no retired campground without a live twin (seed-osm.sql)');

  const ctx = await newContext(browser);
  const page = await openFinder(ctx, 'wide');
  const start = await state(page);
  if (start.miles !== '250') throw new Error(`a first visit starts at Miles ${start.miles}, not 250 (Task 22)`);

  // Case 1: typing.
  searches.length = 0;
  await typeSlowly(page, 'am');
  await page.waitForTimeout(700);
  const two = { ...(await state(page)), searches: [...searches] };
  await page.locator(BOX).pressSequentially('idon', { delay: 40 });
  await page.waitForSelector('.name-option', { timeout: 10000 }).catch(() => {});
  await page.waitForTimeout(500);
  r[1] = { two, six: { ...(await state(page)), searches: [...searches] } };

  // Case 2: a typo.
  await typeAndWait(page, 'amidon memorail');
  r[2] = await state(page);

  // Case 10: one more character, and the rows for the old text must be gone before its answer arrives.
  await page.locator(BOX).pressSequentially('x');
  await page.waitForTimeout(60);
  const typed = await state(page);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(60);
  const arrowed = await state(page);
  // And a search on its way when the box loses focus must not open the list afterwards.
  await page.locator(BOX).fill('amidon');
  await page.locator(BOX).blur();
  await page.waitForTimeout(1200);
  r[10] = { typed, arrowed, blurred: await state(page) };

  // Case 3: no match, and generic words only.
  await typeAndWait(page, 'zzzzqqqq');
  const none = await state(page);
  await typeAndWait(page, 'campground');
  r[3] = { none, generic: await state(page) };

  // Case 4: a retired campground.
  await typeAndWait(page, retiredPick.name);
  r[4] = { retired: retiredPick, after: await state(page) };
  await ctx.close();

  // Case 3b: signed out, "Suggest it" goes to /login and Pat's sign-in comes back to the Finder.
  const ctx3b = await newContext(browser);
  const p3b = await openFinder(ctx3b, 'suggest-out');
  await typeAndWait(p3b, 'zzzzqqqq');
  await p3b.locator('.name-suggest a').click();
  await p3b.waitForURL(/\/login/, { timeout: 15000 });
  const atLogin = await state(p3b);
  await p3b.fill('input[name="email"]', CAMPER.email);
  await p3b.fill('input[name="password"]', CAMPER.password);
  await p3b.locator('button[type="submit"]').click();
  await p3b.waitForFunction(() => location.pathname === '/' && !!document.querySelector('.rt-list-title'), null, { timeout: 30000 }).catch(() => {});
  await settle(p3b);
  r['3b'] = { atLogin, back: await state(p3b) };
  await ctx3b.close();

  // Case 3c: signed in, it is a button and opens the dialog.
  const camper = await signIn(CAMPER);
  const ctx3c = await newContext(browser, WIDE, camper);
  const p3c = await openFinder(ctx3c, 'suggest-in');
  await typeAndWait(p3c, 'zzzzqqqq');
  const beforeClick = await state(p3c);
  await p3c.locator('.name-suggest button').click();
  await p3c.waitForSelector('dialog[open]', { timeout: 10000 }).catch(() => {});
  await p3c.waitForTimeout(400);
  r['3c'] = { beforeClick, after: await state(p3c) };
  await ctx3c.close();

  // Case 5: picking Amidon.
  const ctx5 = await newContext(browser);
  const p5 = await openFinder(ctx5, 'pick');
  const before5 = await state(p5);
  await pickAmidon(p5);
  r[5] = { before: before5, after: await state(p5), amidon };
  await ctx5.close();

  // Case 6: the agency chip.
  const ctx6 = await newContext(browser);
  const p6 = await openFinder(ctx6, 'chip');
  await p6.locator('.chip', { hasText: /^\s*STATE\s*$/ }).click();
  await p6.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
  await settle(p6);
  const milesBefore6 = (await state(p6)).miles;
  await pickAmidon(p6);
  const hidden6 = await state(p6);
  await p6.locator('.pick-hidden button', { hasText: 'Clear filters' }).click().catch(() => {});
  await p6.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
  await settle(p6);
  r[6] = { milesBefore: milesBefore6, hidden: hidden6, cleared: await state(p6) };
  await ctx6.close();

  // Case 7: WHERE without Missouri, then PARK = Ozark only. A restored tab sets them, as saved-check does.
  const ctx7 = await newContext(browser);
  const p7 = await openFinder(ctx7, 'where');
  const snap = (await state(p7)).snapshot;
  if (!snap) throw new Error('the Finder saved no snapshot to sessionStorage');
  r[7] = {};
  for (const [label, change] of [
    ['where', { states: ['CA'], regions: [] }],
    ['park', { parks: ['ozar'] }],
  ]) {
    await p7.evaluate(([k, v]) => sessionStorage.setItem(k, v), [FINDER_KEY, JSON.stringify({ ...snap, ...change })]);
    await reloadFinder(p7);
    await pickAmidon(p7);
    const hidden = await state(p7);
    await p7.locator('.pick-hidden button', { hasText: 'Clear filters' }).click().catch(() => {});
    await p7.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
    await settle(p7);
    r[7][label] = { hidden, cleared: await state(p7) };
  }
  await ctx7.close();

  // Case 8: the keyboard.
  const ctx8 = await newContext(browser);
  const p8 = await openFinder(ctx8, 'keys');
  await typeAndWait(p8, 'amidon');
  await p8.keyboard.press('ArrowDown');
  await p8.waitForTimeout(300);
  const down = await state(p8);
  await p8.keyboard.press('Escape');
  await p8.waitForTimeout(300);
  const escaped = await state(p8);
  await p8.keyboard.press('ArrowDown');
  await p8.waitForTimeout(300);
  await p8.keyboard.press('Enter');
  await p8.waitForFunction(NOT_UPDATING, null, { timeout: 30000 });
  await settle(p8);
  r[8] = { down, escaped, entered: await state(p8) };
  await ctx8.close();

  // Case 9: a phone.
  const ctx9 = await newContext(browser, PHONE);
  const p9 = await openFinder(ctx9, 'phone');
  await typeAndWait(p9, 'amidon');
  r[9] = await state(p9);
  await ctx9.close();
} catch (e) {
  console.log(`ERROR ${e.message}`);
  await browser?.close();
  server?.close();
  process.exit(2);
}
await browser.close();
server.close();

const near = (a, b, tol = 0.05) => a !== null && b !== null && Math.abs(a - b) <= tol;

{
  const { two, six } = r[1];
  const bad = [];
  if (two.listOpen || two.empty || two.options.length) bad.push('2 characters opened the dropdown');
  if (two.searches.length) bad.push(`2 characters sent ${JSON.stringify(two.searches)}`);
  if (JSON.stringify(six.searches) !== '["amidon"]') bad.push(`typing "amidon" quickly sent ${JSON.stringify(six.searches)}, want exactly ["amidon"] (3+ characters, 250 ms debounce)`);
  const first = six.options[0];
  if (first?.id !== AMIDON.id || !first.text.includes(AMIDON.name)) bad.push(`the first row is ${JSON.stringify(first)}`);
  else if (!first.text.includes('STATE · MO')) bad.push(`the first row reads ${JSON.stringify(first.text)}, missing "STATE · MO"`);
  judge(1, 'typing, debounce and the row', bad);
}
judge(2, 'a typo still finds it', r[2].options.some((o) => o.id === AMIDON.id) ? [] : [`"amidon memorail" listed ${JSON.stringify(r[2].options.map((o) => o.text))}`]);
{
  const { none, generic } = r[3];
  const bad = [];
  if (none.empty !== 'No campgrounds match “zzzzqqqq”.') bad.push(`no match said ${JSON.stringify(none.empty)}`);
  if (none.options.length) bad.push('no match still listed rows');
  const sg = none.suggest;
  if (!sg || sg.text !== 'Suggest it →') bad.push(`the Suggest link is ${JSON.stringify(sg)}`);
  else {
    if (!sg.around.startsWith("Know a place we're missing?")) bad.push(`the line around it reads ${JSON.stringify(sg.around)}`);
    if (sg.tag !== 'A' || !/^\/login(\?|$)/.test(sg.href ?? '')) bad.push(`signed out, the Suggest link is ${sg.tag} ${JSON.stringify(sg.href)}, want a link to /login`);
  }
  if (generic.options.length || generic.listOpen) bad.push(`"campground" listed ${generic.options.length} rows`);
  judge(3, 'no match and generic words', bad);
}
{
  const { atLogin, back } = r['3b'];
  const bad = [];
  if (!atLogin.where.startsWith('/login')) bad.push(`it went to ${atLogin.where}`);
  if (!/returnUrl=(%2F|\/)(&|$)/.test(atLogin.where)) bad.push(`the login address ${atLogin.where} has no returnUrl for the Finder`);
  if (back.where !== '/') bad.push(`after signing in it is at ${back.where}, want the Finder at /`);
  judge('3b', 'Suggest it, signed out, round trip', bad);
}
{
  const { beforeClick, after } = r['3c'];
  const bad = [];
  if (beforeClick.suggest?.tag !== 'BUTTON') bad.push(`signed in, the Suggest control is ${JSON.stringify(beforeClick.suggest)}, want a button`);
  if (after.dialog?.title !== 'Suggest a campground' || after.dialog?.name !== 'zzzzqqqq') bad.push(`after pressing it the dialog is ${JSON.stringify(after.dialog)}`);
  if (after.where !== '/') bad.push(`pressing it left the Finder for ${after.where}`);
  judge('3c', 'Suggest it, signed in', bad);
}
{
  const { retired, after } = r[4];
  const bad = [];
  if (after.options.some((o) => o.id === retired.id)) bad.push(`retired ${retired.id} (${retired.name}) was listed`);
  judge(4, 'retired campgrounds are never listed', bad);
}
{
  const { before, after, amidon } = r[5];
  const bad = [];
  if (after.miles !== before.miles) bad.push(`Miles went from ${before.miles} to ${after.miles}`);
  if (after.firstCard !== AMIDON.id) bad.push(`the first card is ${after.firstCard}, want ${AMIDON.id}`);
  if (!near(after.center?.lat ?? null, amidon.lat) || !near(after.center?.lng ?? null, amidon.lng)) bad.push(`the map is at ${JSON.stringify(after.center)}, want near ${amidon.lat}, ${amidon.lng}`);
  if (!near(after.snapshot?.location?.lat ?? null, amidon.lat, 1e-4) || !near(after.snapshot?.location?.lng ?? null, amidon.lng, 1e-4)) bad.push(`the search location is ${JSON.stringify(after.snapshot?.location)}`);
  if (after.listOpen || after.expanded !== 'false') bad.push('the dropdown stayed open');
  if (after.hidden) bad.push(`it says ${JSON.stringify(after.hidden)}`);
  judge(5, 'picking Amidon', bad);
}
for (const [n, title, c] of [
  [6, 'hidden by an agency chip', r[6]],
  [7, 'hidden by WHERE', r[7]?.where && { milesBefore: null, ...r[7].where }],
]) {
  const bad = [];
  if (!c) bad.push('not run');
  else {
    const h = c.hidden;
    if (!h.hidden?.startsWith(HIDDEN_TEXT)) bad.push(`the message is ${JSON.stringify(h.hidden)}`);
    if (!h.clearButton) bad.push('no Clear filters button');
    if (h.cards.includes(AMIDON.id)) bad.push('the list includes Amidon even though it should be filtered out');
    if (c.milesBefore !== null && h.miles !== c.milesBefore) bad.push(`Miles went from ${c.milesBefore} to ${h.miles}`);
    if (c.cleared.hidden) bad.push(`after Clear filters it still says ${JSON.stringify(c.cleared.hidden)}`);
    if (c.cleared.firstCard !== AMIDON.id) bad.push(`after Clear filters the first card is ${c.cleared.firstCard}`);
    if (n === 6 && c.cleared.stateChip !== 'true') bad.push('Clear filters left the STATE chip off');
  }
  judge(n, title, bad);
}
{
  const c = r[7].park;
  const bad = [];
  const h = c.hidden;
  if (!h.hidden?.startsWith(HIDDEN_TEXT)) bad.push(`the message is ${JSON.stringify(h.hidden)}`);
  if (h.cards.includes(AMIDON.id)) bad.push('the list includes Amidon with PARK = Ozark only');
  if (c.cleared.hidden || c.cleared.firstCard !== AMIDON.id) bad.push(`after Clear filters: ${JSON.stringify({ hidden: c.cleared.hidden, first: c.cleared.firstCard })}`);
  judge('7b', 'hidden by PARK', bad);
}
{
  const { down, escaped, entered } = r[8];
  const bad = [];
  if (!down.options[0]?.selected) bad.push('ArrowDown did not mark the first row');
  if (escaped.listOpen) bad.push('Escape left the dropdown open');
  if (escaped.boxText !== 'amidon') bad.push(`Escape changed the text to ${JSON.stringify(escaped.boxText)}`);
  if (entered.firstCard !== AMIDON.id) bad.push(`Enter picked a row whose first card is ${entered.firstCard}`);
  if (entered.boxText !== AMIDON.name) bad.push(`after Enter the box reads ${JSON.stringify(entered.boxText)}`);
  judge(8, 'keyboard', bad);
}
{
  const s = r[9];
  const bad = [];
  if (!s.listOpen) bad.push('no dropdown at 390px');
  if (s.listLeft !== null && (s.listLeft < 0 || s.listRight > PHONE.width)) bad.push(`the dropdown spans ${s.listLeft}–${s.listRight} of ${PHONE.width}`);
  if (s.scrollWidth > PHONE.width) bad.push(`the page scrolls sideways (${s.scrollWidth} wide)`);
  judge(9, 'a phone', bad);
}
{
  const { typed, arrowed, blurred } = r[10];
  const bad = [];
  if (typed.options.length || typed.listOpen) bad.push(`${typed.options.length} rows were still on screen right after another character`);
  if (arrowed.options.length || arrowed.listOpen) bad.push(`ArrowDown brought back ${arrowed.options.length} old rows`);
  if (blurred.options.length || blurred.listOpen) bad.push(`a search that was on its way when the box lost focus opened the list (${blurred.options.length} rows)`);
  judge(10, 'old rows and late answers', bad);
}
{
  const real = errors.filter((e) => !/net::ERR_/.test(e));
  if (errors.length > 0 && real.length === 0) {
    console.log(`ERROR only network errors in the console: ${errors.join(' | ')}`);
    process.exit(2);
  }
  judge(11, 'no console errors', real);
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
  console.log(`NAME SEARCH CHECK FAILED: ${failed} of ${verdicts.length}.`);
  process.exit(1);
}
console.log(`NAME SEARCH CHECK PASSED: all ${verdicts.length}.`);
