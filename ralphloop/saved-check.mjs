// SAVED CHECK — judges Task 14 (spec 3, change #15: saved filters and the Park filter's
// "Not in a national park") in a production build, against the local stack and the dev seed
// (NSR's NPS campgrounds, park code ozar, from seed-app.sql; two sample Missouri State
// campgrounds and Pat's saved filter "NSR + MO state parks" from seed-osm.sql). The loop's
// own file: workers never edit it.
//
//   1. Park filter: its first option is "Not in a national park"; a restored tab with Park =
//      Ozark only shows the "Park filter shows NPS campgrounds only" notice and no State
//      campgrounds; with Ozark + "Not in a national park" the notice is gone and the list holds
//      Ozark's campgrounds, the Missouri State samples and campgrounds with no park code.
//   2. Signed out, the Saved menu offers only "Sign in to save filters", linking to /login, and at
//      390px wide the open menu fits on screen.
//   3. Pat applies "NSR + MO state parks": the list is exactly Ozark's NPS campgrounds plus the
//      two Missouri State samples, and the map moves to show every one of them.
//   4. After that, turning a chip off searches again without moving the map, and applying a saved
//      filter that finds nothing leaves the map where it is.
//   5. Saving: a new name appears first (newest first), stores exactly the current filters, is
//      still there after a reload and applies them; the same name in other letter cases is
//      refused with "You already have a saved filter called"; ✕ deletes it (gone after a
//      reload); with 20 saved, a 21st is refused with "You can keep up to 20 saved filters.";
//      Escape closes the menu and puts focus back on the Saved button.
//   6. Signed in, the menu ends with "Save current filters…".
//   7. No console errors on any page above (only the refused saves' 400/409 answers on Pat's
//      page are expected).
// Exit 0 all pass, 1 a case fails, 2 the check couldn't run (no build, the stack or the seed
// missing, or only network errors in the console).
//
//   node ralphloop/saved-check.mjs dist/campsite-finder/browser
//
// Needs the worker image (Playwright through NODE_PATH), the local stack (SUPABASE_URL,
// SUPABASE_ANON_KEY) and the dev seed with 0028. Map tiles are stubbed. Leaflet's map is
// reached by hooking window.L as the page loads, as in map-check.mjs. It adds and removes
// Pat's saved filters named "check-…" (cleaned up before and after).
// Written by Lisa, 2026-11-27. Task 22 (2026-12-18): the Finder starts at 250 miles, so the check
// chooses "All" after each load (finderReady).
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveSpa } from './serve-spa.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BUILD_DIR = process.argv[2];
const API = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
if (!BUILD_DIR || !API || !ANON) {
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… node saved-check.mjs <build dir>');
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
const HOME = { latitude: 44.98, longitude: -93.27 }; // Minneapolis, far from the Ozarks
const CAMPER = { email: 'pat@campsites.test', password: 'campsites-pat' };
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SETTLE_MS = 900;
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
const FINDER_KEY = 'campsite-finder.finder';
const MO_A = 'osm:node/900000005';
const MO_B = 'osm:node/900000006';
const MDC_AMIDON = 'mdc:8426';
/** The Missouri State campgrounds the saved filter should show: the seeded ids (set at start-up). */
let moStateIds = [];
const SAVED_NAME = 'NSR + MO state parks';
const NO_PARK_LABEL = 'Not in a national park';
const NOTICE = 'Park filter shows NPS campgrounds only';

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

async function rest(method, path, session, body) {
  const res = await fetch(`${API}/rest/v1/${path}`, {
    method,
    headers: {
      apikey: ANON,
      Authorization: `Bearer ${session?.access_token ?? ANON}`,
      'Content-Type': 'application/json',
      Prefer: 'return=representation',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!res.ok) throw new Error(`${method} ${path} failed: HTTP ${res.status} ${await res.text()}`);
  return res.status === 204 ? [] : res.json();
}

const cleanup = (s) => rest('DELETE', `saved_filters?name=ilike.check-*`, s);

const errors = []; // case 7

async function newContext(browser, session, viewport = WIDE) {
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

function watch(page, label, allowRefusals = false) {
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    // Case 5's refused saves (a duplicate name: 409; the 21st: 400) are expected, on Pat's page only.
    if (allowRefusals && /status of (400|409)\b/.test(m.text())) return;
    errors.push(`${label}: console ${m.text()}`);
  });
}

async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(SETTLE_MS);
}

const FINDER_READY = () => !!window.__map && document.querySelectorAll('.campground-card').length > 0;
// A search has finished (the list's title shows only then) and the map is up.
const FINDER_SEARCHED = () => !!window.__map && !!document.querySelector('.rt-list-title');

// Task 22 (design 2026-12-18, §5): the Finder starts at 250 miles, which leaves out the Ozarks (about 500
// miles from Minneapolis) that cases 1 and 3–5 need. So once a search has finished, the check chooses "All"
// if it isn't on already (a restored tab keeps its own choice) and waits for that search to finish: nothing
// "Updating…", and the tab's snapshot (written after a search succeeds) has near-me off. Then the list.
async function finderReady(page) {
  await page.waitForFunction(FINDER_SEARCHED, null, { timeout: 30000 });
  const miles = page.locator('.filter-group', { has: page.locator('.rt-label', { hasText: /^MILES FROM ME$/ }) });
  const all = miles.locator('button', { hasText: /^\s*All\s*$/ });
  if ((await all.getAttribute('aria-pressed')) !== 'true') {
    await all.click();
    await page.waitForFunction(
      (k) => !document.body.innerText.includes('Updating…') && JSON.parse(sessionStorage.getItem(k) ?? 'null')?.nearMeEnabled === false,
      FINDER_KEY,
      { timeout: 30000 },
    );
  }
  await page.waitForFunction(FINDER_READY, null, { timeout: 30000 });
}

async function openFinder(ctx, label, allowRefusals = false) {
  const page = await ctx.newPage();
  watch(page, label, allowRefusals);
  await page.goto(`${BASE}/`, { waitUntil: 'load', timeout: 30000 });
  await finderReady(page);
  await settle(page);
  return page;
}

async function reloadFinder(page) {
  await page.reload({ waitUntil: 'load' });
  await finderReady(page);
  await settle(page);
}

// Runs in the page: each card's id and tags, and the notice.
const LIST = (notice) => ({
  cards: [...document.querySelectorAll('.campground-card')].map((el) => ({
    id: el.getAttribute('data-id'),
    tags: [...el.querySelectorAll('.tags .rt-tag')].map((t) => t.textContent.trim()),
  })),
  notice: [...document.querySelectorAll('.rt-notice')].some((n) => n.textContent.includes(notice)),
});

// Runs in the page: the map's view and whether every campground marker is inside it.
const VIEW = () => {
  const map = window.__map;
  let cluster = null;
  map.eachLayer((l) => {
    if (l.getLayers && l.zoomToShowLayer) cluster = l;
  });
  const bounds = map.getBounds();
  const markers = cluster ? cluster.getLayers().filter((x) => x.getPopup()) : [];
  const c = map.getCenter();
  return {
    lat: c.lat,
    lng: c.lng,
    zoom: map.getZoom(),
    markers: markers.length,
    allInView: markers.length > 0 && markers.every((m) => bounds.contains(m.getLatLng())),
  };
};

async function openSaved(page) {
  const toggle = page.locator('.saved-toggle');
  if ((await toggle.count()) !== 1) return null;
  if ((await toggle.getAttribute('aria-expanded')) !== 'true') await toggle.click();
  await page.waitForTimeout(SETTLE_MS);
  return page.evaluate(() => {
    const menu = document.querySelector('.rt-menu');
    if (!menu) return { menu: false };
    return {
      menu: true,
      items: [...menu.querySelectorAll('.rt-menu-item')].map((i) => ({
        text: i.textContent.trim(),
        href: i.getAttribute('href'),
      })),
      error: menu.querySelector('.rt-error')?.textContent?.trim() ?? null,
    };
  });
}

async function saveAs(page, name) {
  await openSaved(page);
  const start = page.locator('.rt-menu .save-current');
  if ((await start.count()) !== 1) return { started: false };
  await start.click();
  await page.locator('.rt-menu-save input').fill(name);
  await page.locator('.rt-menu-save button[type="submit"]').click();
  await page.waitForTimeout(SETTLE_MS * 2);
  return { started: true, ...(await openSaved(page)) };
}

let BASE = '';
const results = {};
let broken = null;
let server = null;
let browser = null;
let camper = null;
try {
  const served = await serveSpa(BUILD_DIR);
  server = served.server;
  BASE = served.url;
  browser = await chromium.launch();

  camper = await signIn(CAMPER);
  const mine = await rest('GET', `saved_filters?select=id,name&name=eq.${encodeURIComponent(SAVED_NAME)}`, camper);
  if (mine.length !== 1) throw new Error(`the dev seed gives Pat ${mine.length} saved filters named "${SAVED_NAME}" (run seed-dev.sh on a stack with 0028)`);
  const mo = await rest('GET', `campgrounds?select=id&id=in.("${MO_A}","${MO_B}")`, null);
  if (mo.length !== 2) throw new Error('the dev seed lacks the two Missouri State samples (seed-osm.sql)');
  // What the saved filter should show, from the search function itself (so 0,0 and retired
  // rows are left out exactly as the app's search leaves them out).
  const want = await rest('POST', 'rpc/nearest_campgrounds', null, {
    user_lat: HOME.latitude, user_lng: HOME.longitude, result_limit: 50, agency_filter: ['NPS', 'STATE'],
    max_distance_m: 20038000, state_filter: ['MO'], park_filter: ['ozar', ''],
  });
  const ozar = want.filter((r) => r.park_code === 'ozar');
  if (ozar.length === 0) throw new Error('the dev seed has no Ozark (ozar) campgrounds');
  // The Missouri State campgrounds outside a national park are exactly the dev seed's: the two
  // seed-osm samples, plus seed-mdc.sql's Amidon on a stack with 0029 (2026-12-14).
  const amidon = await rest('GET', `campgrounds?select=id&id=eq.${MDC_AMIDON}`, null);
  moStateIds = [MO_A, MO_B, ...(amidon.length === 1 ? [MDC_AMIDON] : [])].sort();
  const gotState = want.filter((r) => r.agency === 'STATE').map((r) => r.id).sort();
  if (JSON.stringify(gotState) !== JSON.stringify(moStateIds) || want.length !== ozar.length + moStateIds.length) {
    throw new Error(`the search gives ${want.length} rows for the saved filter (State: ${JSON.stringify(gotState)}), expected Ozark's ${ozar.length} + ${JSON.stringify(moStateIds)} (is 0028 applied?)`);
  }
  await cleanup(camper);

  // Case 1: the Park filter, signed out.
  {
    const ctx = await newContext(browser, null);
    const page = await openFinder(ctx, 'case1 finder');
    let firstOption = null;
    const park = page.locator('.filter-group', { has: page.locator('.rt-label', { hasText: /^PARK$/ }) }).locator('p-multiselect');
    if ((await park.count()) === 1) {
      await park.click();
      await page.waitForTimeout(SETTLE_MS);
      firstOption = await page.evaluate(() => document.querySelector('[role="option"]')?.textContent?.trim() ?? null);
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
    }
    const snap = await page.evaluate((k) => JSON.parse(sessionStorage.getItem(k) ?? 'null'), FINDER_KEY);
    if (!snap) throw new Error('the Finder saved no snapshot to sessionStorage');
    await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [FINDER_KEY, JSON.stringify({ ...snap, parks: ['ozar'] })]);
    await reloadFinder(page);
    const ozarOnly = await page.evaluate(LIST, NOTICE);
    await page.evaluate(([k, v]) => sessionStorage.setItem(k, v), [FINDER_KEY, JSON.stringify({ ...snap, parks: ['ozar', ''] })]);
    await reloadFinder(page);
    const withNoPark = await page.evaluate(LIST, NOTICE);
    results[1] = { firstOption, ozarOnly, withNoPark };

    // Case 2: the Saved menu, signed out.
    await page.evaluate((k) => sessionStorage.removeItem(k), FINDER_KEY);
    await reloadFinder(page);
    results[2] = await openSaved(page);
    await ctx.close();
    // At phone width the open menu must fit on screen.
    const phone = await newContext(browser, null, PHONE);
    const small = await openFinder(phone, 'case2 phone');
    await openSaved(small);
    results['2phone'] = await small.evaluate(() => {
      const r = document.querySelector('.rt-menu')?.getBoundingClientRect();
      return r ? { left: r.left, right: r.right, width: window.innerWidth } : null;
    });
    await phone.close();
  }

  // Cases 3–6: Pat.
  {
    const ctx = await newContext(browser, camper);
    const page = await openFinder(ctx, 'case3 finder', true);
    const before = await page.evaluate(VIEW);
    const menu = await openSaved(page);
    results[6] = menu;
    let applied = null;
    let after = null;
    let chipOff = null;
    const item = page.locator('.rt-menu .rt-menu-item', { hasText: SAVED_NAME });
    if ((await item.count()) === 1) {
      await item.click();
      await page.waitForFunction((id) => !!document.querySelector(`.campground-card[data-id="${id}"]`), MO_A, { timeout: 20000 }).catch(() => {});
      await settle(page);
      applied = await page.evaluate(LIST, NOTICE);
      after = await page.evaluate(VIEW);
      // Case 4: a chip change afterwards searches again but doesn't move the map.
      await page.locator('.filter-group .chip', { hasText: /^\s*STATE\s*$/ }).click();
      await page.waitForFunction((id) => !document.querySelector(`.campground-card[data-id="${id}"]`), MO_A, { timeout: 15000 }).catch(() => {});
      await settle(page);
      chipOff = { list: await page.evaluate(LIST, NOTICE), view: await page.evaluate(VIEW) };
    }
    results[4] = { after, chipOff, empty: null };

    // Case 5: save, persist, duplicate, delete, limit. Pat's filters now: NSR + MO state parks
    // applied, then STATE turned off: NPS only, MO, Ozark + not in a park, Miles All.
    const saved = await saveAs(page, 'check-one');
    const stored = await rest('GET', 'saved_filters?select=agencies,states,parks,is_near_me,radius_miles&name=eq.check-one', camper);
    await reloadFinder(page);
    const afterReload = await openSaved(page);
    // Escape closes it and gives focus back to the Saved button.
    let escape = null;
    const firstItem = page.locator('.rt-menu .rt-menu-item').first();
    if ((await firstItem.count()) > 0) {
      await firstItem.focus();
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      escape = await page.evaluate(() => ({
        open: !!document.querySelector('.rt-menu'),
        focusOnToggle: document.activeElement?.classList.contains('saved-toggle') ?? false,
      }));
    }
    // Applying the new one sets the stored filters (STATE off, NPS on).
    await openSaved(page);
    let roundTrip = null;
    const one = page.locator('.rt-menu .rt-menu-item', { hasText: /^\s*check-one\s*$/ });
    if ((await one.count()) === 1) {
      await one.click();
      await settle(page);
      roundTrip = await page.evaluate(() =>
        Object.fromEntries([...document.querySelectorAll('.filter-group .chip')].map((b) => [b.textContent.trim(), b.getAttribute('aria-pressed') === 'true'])),
      );
    }
    const dup = await saveAs(page, 'CHECK-ONE');
    const del = page.locator('.rt-menu-row', { has: page.locator('.rt-menu-item', { hasText: /^\s*check-one\s*$/ }) }).locator('.delete-saved');
    let afterDelete = null;
    if ((await del.count()) === 1) {
      await del.click();
      await page.waitForTimeout(SETTLE_MS * 2);
      await reloadFinder(page);
      afterDelete = await openSaved(page);
    }
    const count = (await rest('GET', 'saved_filters?select=id', camper)).length;
    const fill = [];
    for (let i = count + 1; i <= 20; i++) {
      fill.push({ user_id: camper.user.id, name: `check-fill-${i}`, agencies: ['NPS'], is_near_me: false, radius_miles: 50 });
    }
    if (fill.length > 0) await rest('POST', 'saved_filters', camper, fill);
    await reloadFinder(page);
    const atLimit = await saveAs(page, 'check-21');
    results[5] = { saved, stored, afterReload, escape, roundTrip, dup, afterDelete, atLimit };
    // A saved filter that finds nothing (a park that no longer exists) leaves the map put.
    let empty = null;
    {
      await cleanup(camper);
      await rest('POST', 'saved_filters', camper, {
        user_id: camper.user.id, name: 'check-empty', agencies: ['NPS'], parks: ['zzzz'], is_near_me: false, radius_miles: 50,
      });
      await reloadFinder(page);
      const beforeEmpty = await page.evaluate(VIEW);
      await openSaved(page);
      const emptyItem = page.locator('.rt-menu .rt-menu-item', { hasText: /^\s*check-empty\s*$/ });
      if ((await emptyItem.count()) === 1) {
        await emptyItem.click();
        await page.waitForFunction(() => document.querySelectorAll('.campground-card').length === 0, null, { timeout: 15000 }).catch(() => {});
        await settle(page);
        empty = { before: beforeEmpty, after: await page.evaluate(VIEW), cards: await page.evaluate(() => document.querySelectorAll('.campground-card').length) };
      }
      await rest('DELETE', 'saved_filters?name=eq.check-empty', camper);
    }
    results[3] = { menu, applied, before, after, ozarIds: ozar.map((r) => r.id) };
    results[4].empty = empty;
    await ctx.close();
  }
} catch (err) {
  broken = err;
} finally {
  if (camper) await cleanup(camper).catch(() => {});
  await browser?.close();
  server?.close();
}

if (broken) {
  console.log(`ERROR ${broken.message}`);
  process.exit(2);
}

const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });
const names = (m) => (m?.items ?? []).map((i) => i.text);

{
  const { firstOption, ozarOnly, withNoPark } = results[1];
  const bad = [];
  if (firstOption !== NO_PARK_LABEL) bad.push(`the Park filter's first option is ${JSON.stringify(firstOption)}`);
  const isOzar = (c) => c.tags.includes('ozar');
  const isState = (c) => c.tags.includes('STATE');
  if (!ozarOnly.notice) bad.push('Park = Ozark only: the NPS-only notice is missing');
  if (ozarOnly.cards.length === 0 || !ozarOnly.cards.every(isOzar)) bad.push(`Park = Ozark only: the list holds ${ozarOnly.cards.filter((c) => !isOzar(c)).length} campgrounds outside Ozark`);
  if (withNoPark.notice) bad.push('with Not in a national park selected the NPS-only notice still shows');
  const ids = new Set(withNoPark.cards.map((c) => c.id));
  if (!ids.has(MO_A) || !ids.has(MO_B)) bad.push('with Not in a national park the Missouri State samples are missing');
  if (!withNoPark.cards.some(isOzar)) bad.push('with Not in a national park the Ozark campgrounds are gone');
  if (!withNoPark.cards.some((c) => !isOzar(c) && !isState(c) && !c.tags.some((t) => /^[a-z]{4}$/.test(t)))) bad.push('with Not in a national park no federal campground outside a park is listed');
  if (withNoPark.cards.some((c) => !isOzar(c) && c.tags.some((t) => /^[a-z]{4}$/.test(t)))) bad.push('with Not in a national park, campgrounds of other parks are listed');
  judge(1, 'Not in a national park', bad);
}
{
  const m = results[2];
  const bad = [];
  if (!m?.menu) bad.push('no Saved menu (.saved-toggle opening .rt-menu)');
  else if (m.items.length !== 1 || m.items[0].text !== 'Sign in to save filters' || m.items[0].href !== '/login') bad.push(`signed-out menu items ${JSON.stringify(m.items)}`);
  const p = results['2phone'];
  if (!p) bad.push('at 390px the menu did not open');
  else if (p.left < 0 || p.right > p.width) bad.push(`at 390px the menu runs off screen: ${JSON.stringify(p)}`);
  judge(2, 'Saved menu signed out', bad);
}
{
  const { menu, applied, before, after, ozarIds } = results[3];
  const bad = [];
  if (!names(menu).includes(SAVED_NAME)) bad.push(`Pat's menu ${JSON.stringify(names(menu))} lacks "${SAVED_NAME}"`);
  else if (!applied) bad.push('applying the saved filter showed nothing');
  else {
    const ids = applied.cards.map((c) => c.id).sort();
    const want = [...ozarIds, ...moStateIds].sort();
    if (JSON.stringify(ids) !== JSON.stringify(want)) bad.push(`the list has ${ids.length} campgrounds, want ${want.length} (Ozark's ${ozarIds.length} + the ${moStateIds.length} Missouri State campgrounds)`);
    if (!after?.allInView) bad.push(`not every result is on the map after applying (${JSON.stringify(after)})`);
    if (!(after?.lat > 35.5 && after?.lat < 38.5 && after?.lng > -93 && after?.lng < -90)) bad.push(`the map isn't over the Ozarks: ${JSON.stringify({ lat: after?.lat, lng: after?.lng })}`);
    if (before && after && Math.abs(before.lat - after.lat) < 0.5) bad.push('the map did not move to the results');
  }
  judge(3, 'apply a saved filter', bad);
}
{
  const { after, chipOff, empty } = results[4];
  const bad = [];
  if (!chipOff) bad.push('could not apply the saved filter, so no later change to test');
  else {
    if (chipOff.list.cards.some((c) => c.id === MO_A || c.id === MO_B)) bad.push('turning STATE off left the State samples listed');
    if (Math.abs(chipOff.view.lat - after.lat) > 1e-6 || Math.abs(chipOff.view.lng - after.lng) > 1e-6 || chipOff.view.zoom !== after.zoom) {
      bad.push(`a later chip change moved the map: ${JSON.stringify({ from: after, to: chipOff.view })}`);
    }
    if (!empty) bad.push('could not apply the empty saved filter');
    else {
      if (empty.cards !== 0) bad.push(`the empty saved filter listed ${empty.cards} campgrounds`);
      if (Math.abs(empty.before.lat - empty.after.lat) > 1e-6 || Math.abs(empty.before.lng - empty.after.lng) > 1e-6 || empty.before.zoom !== empty.after.zoom) {
        bad.push(`a saved filter with no results moved the map: ${JSON.stringify({ from: empty.before, to: empty.after })}`);
      }
    }
  }
  judge(4, 'no refit on later changes', bad);
}
{
  const { saved, stored, afterReload, escape, roundTrip, dup, afterDelete, atLimit } = results[5];
  const bad = [];
  if (!saved?.started) bad.push('no "Save current filters…" to start a save');
  else {
    if (names(saved)[0] !== 'check-one') bad.push(`after saving, the menu is ${JSON.stringify(names(saved))} (newest first)`);
    // Lists compared as sets: the order a list is stored in doesn't matter.
    const norm = (r) => r && { ...r, agencies: [...(r.agencies ?? [])].sort(), states: r.states && [...r.states].sort(), parks: r.parks && [...r.parks].sort() };
    const want = norm({ agencies: ['NPS'], states: ['MO'], parks: ['ozar', ''], is_near_me: false, radius_miles: 50 });
    if (JSON.stringify(norm(stored?.[0])) !== JSON.stringify(want)) bad.push(`check-one stored ${JSON.stringify(stored?.[0])}, want ${JSON.stringify(want)}`);
    if (!escape || escape.open || !escape.focusOnToggle) bad.push(`Escape: ${JSON.stringify(escape)}`);
    if (!roundTrip || roundTrip.STATE !== false || roundTrip.NPS !== true || roundTrip.USFS !== false) bad.push(`applying check-one set the chips ${JSON.stringify(roundTrip)}`);
    if (!names(afterReload).includes('check-one')) bad.push('the saved filter is gone after a reload');
    if (!(dup?.error ?? '').includes('You already have a saved filter called')) bad.push(`a duplicate name gave ${JSON.stringify(dup?.error)}`);
    if (!afterDelete) bad.push('no ✕ (.delete-saved) beside check-one');
    else if (names(afterDelete).includes('check-one')) bad.push('✕ did not delete check-one (still there after a reload)');
    if (atLimit?.error !== 'You can keep up to 20 saved filters.') bad.push(`the 21st gave ${JSON.stringify(atLimit?.error)}`);
    if (names(atLimit).includes('check-21')) bad.push('a 21st saved filter appeared');
  }
  judge(5, 'save, delete and the limit', bad);
}
{
  const m = results[6];
  judge(6, 'Save entry signed in', names(m).at(-1) === 'Save current filters…' ? [] : [`signed-in menu ends with ${JSON.stringify(names(m).at(-1))}`]);
}
{
  const real = errors.filter((e) => !/net::ERR_/.test(e));
  if (errors.length > 0 && real.length === 0) {
    console.log(`ERROR only network errors in the console: ${errors.join(' | ')}`);
    process.exit(2);
  }
  judge(7, 'no console errors', real);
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
  console.log(`SAVED CHECK FAILED: ${failed} of ${verdicts.length}.`);
  process.exit(1);
}
console.log(`SAVED CHECK PASSED: all ${verdicts.length}.`);
