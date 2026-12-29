// TRIP CHECK — judges Task 25 (trip routes design, Part A: start point, start date, nights and the
// Google Maps links on /trips/:id) in a production build, against the local stack and the dev seed
// (Pat). The loop's own file: workers never edit it.
//
//   1. A trip nobody has touched since the change: "Add start and date", 1 night a stop, no arrival
//      dates, one Google link with no origin, and nothing written by just opening the page.
//   2. Start point and date: saved as typed, in one request, on the line under the trip's name, in the link's origin,
//      and there after a reload; changed; then "Clear start point" clears all three columns at once
//      and keeps the date.
//   3. Use my location: allowed (rounded to 5 decimals, not saved until Save) and refused (the page's
//      own sentence).
//   4. Bad input is refused in words, keeps what was typed and saves nothing: words, half a point,
//      out of range, 0,0, a name with no point, a year out of range, a half-typed date.
//      Cancel saves nothing.
//   5. Arrival dates: start plus earlier nights, also after a reorder and after changing nights, and
//      the same days in a time zone behind UTC and one ahead of it.
//   6. Nights: 0 and 60 are saved; 61, -1, 1.5 and a blank go back to the old number and save nothing.
//      Several quick changes end on the last one.
//   7. Links for 1, 4, 5 and 9 stops: how many, their words, and every stop once, in order; a later
//      link starts where the one before ended. Real links, in a new tab, with rel="noopener".
//   8. A stop with no location first, in the middle and last: in no link, not counted, and named with
//      its number. A trip where no stop has one: no link.
//   9. A save that fails (an error, or no row changed) says so: the panel stays open with what was
//      typed, and the nights go back to the old number.
//  10. At 390px nothing scrolls sideways, with the panel open and three links.
//  11. No console errors.
// Exit 0 all pass, 1 a case fails, 2 the check couldn't run (no build, a sign-in or a page failed,
// or only network errors in the console).
//
//   node ralphloop/trip-check.mjs dist/campsite-finder/browser
//
// Needs the worker image (Playwright, psql), the local stack (SUPABASE_URL, SUPABASE_ANON_KEY,
// DATABASE_URL) and the dev seed. Map tiles are stubbed, and Google is never opened. It writes only
// Pat's trips with its own "Zzcheck trip …" names (NAMES) and removes them before it starts and when it ends. It refuses a
// DATABASE_URL that isn't on this machine. The coordinates are made up: nobody's home.
// Written by Lisa, 2026-12-27.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serveSpa } from './serve-spa.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BUILD_DIR = process.argv[2];
const API = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
const DB = process.env.DATABASE_URL;
if (!BUILD_DIR || !API || !ANON || !DB) {
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… DATABASE_URL=… node trip-check.mjs <build dir>');
  process.exit(2);
}
if (!existsSync(`${BUILD_DIR}/index.html`)) {
  console.log(`ERROR no build at ${BUILD_DIR}`);
  process.exit(2);
}
if (!['127.0.0.1', 'localhost', 'host.docker.internal'].includes(new URL(DB).hostname)) {
  console.log('ERROR DATABASE_URL is not a local database: this check writes rows');
  process.exit(2);
}
const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const PAT = { email: 'pat@campsites.test', password: 'campsites-pat' };
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
const HERE = { latitude: 38.123456789, longitude: -92.987654321 };
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const REFUSED = "Your browser didn't share your location. Type the coordinates instead.";

const sql = (q) => execFileSync('psql', [DB, '-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
// Only the names this check writes, so a leftover from a stopped run goes and nobody else's trip does.
const NAMES = ['basics', 'renamed', 'location', 'bad input', 'dates', 'nights', '1 stops', '4 stops', '5 stops', '9 stops', 'left out', 'nowhere', 'failures', 'phone'];
const OURS = `name in (${NAMES.map((n) => `'Zzcheck trip ${n}'`).join(', ')}) and user_id = (select id from auth.users where email = '${PAT.email}')`;
const cleanUp = () => sql(`delete from public.trips where ${OURS}`);
/** A trip of Pat's with these campgrounds, made the way the app made them before Task 25: names only the old columns. */
function makeTrip(name, places) {
  if (!NAMES.includes(name)) throw new Error(`"${name}" is not in NAMES, so it would never be removed`);
  const id = sql(`insert into public.trips (user_id, name) select id, 'Zzcheck trip ${name}' from auth.users where email = '${PAT.email}' returning id`);
  if (places.length) sql(`insert into public.trip_stops (trip_id, campground_id, position) values ${places.map((p, i) => `('${id}', '${p.id}', ${i})`).join(', ')}`);
  return id;
}
const tripRow = (id) => sql(`select coalesce(starts_on::text, '-') || '|' || coalesce(start_label, '-') || '|' || coalesce(start_lat::text, '-') || '|' || coalesce(start_lng::text, '-') from public.trips where id = '${id}'`);
const nightsRow = (id) => sql(`select string_agg(nights::text, ',' order by position) from public.trip_stops where trip_id = '${id}'`);

async function signIn({ email, password }) {
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, {
    method: 'POST',
    headers: { apikey: ANON, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!res.ok) throw new Error(`sign-in as ${email} failed: HTTP ${res.status}`);
  const s = await res.json();
  s.expires_at ??= Math.floor(Date.now() / 1000) + s.expires_in;
  // Wake the API, as seo-check does: after about 30 quiet seconds PostgREST sometimes rejects one of a
  // page's first calls with a new token (401 PGRST303, a known PostgREST bug), which case 11 would report.
  await fetch(`${API}/rest/v1/users?select=id&limit=1`, { headers: { apikey: ANON, Authorization: `Bearer ${s.access_token}` } }).then((r) => r.text());
  return s;
}

const errors = [];
let BASE = '';
let browser = null;
let failing = false; // case 9 breaks saves on purpose: the browser logs those

async function newContext(session, options = {}) {
  const ctx = await browser.newContext({ viewport: WIDE, geolocation: HERE, permissions: ['geolocation'], ...options });
  // Never the real function: a check must not reach the route provider (Task 26).
  await ctx.route(/\/functions\/v1\/trip-route/, (r) => r.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' }, contentType: 'application/json', body: '{"status":"no_route"}' }));
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: BLANK_PNG }));
  await ctx.addInitScript(
    ([k, v]) => {
      if (!localStorage.getItem(k)) localStorage.setItem(k, v);
    },
    [KEY, JSON.stringify(session)],
  );
  return ctx;
}
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(400);
}
async function openTrip(ctx, id, label) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !(failing && /\/rest\/v1\/trip/.test(m.location().url))) errors.push(`${label}: console ${m.text()}`);
  });
  await page.goto(`${BASE}/trips/${id}`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('app-trip-start button', { timeout: 20000 });
  await settle(page);
  return page;
}
const reload = async (page) => {
  await page.reload({ waitUntil: 'load' });
  await page.waitForSelector('app-trip-start button', { timeout: 20000 });
  await settle(page);
};

const read = (page) =>
  page.evaluate(() => {
    const t = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
    const v = (n) => document.querySelector(`app-trip-start [name="${n}"]`)?.value ?? null;
    const side = document.querySelector('.rt-side');
    return {
      line: t(document.querySelector('app-trip-start .summary')),
      open: !!document.querySelector('app-trip-start form'),
      form: [v('startLat'), v('startLng'), v('startLabel'), v('startsOn')].join('|'),
      alert: t(document.querySelector('app-trip-start [role="alert"]')),
      buttons: [...document.querySelectorAll('app-trip-start form button')].map(t),
      cards: [...document.querySelectorAll('.stop-card')].map((c) => ({
        name: t(c.querySelector('.campground-name-link')),
        nights: c.querySelector('input[type="number"]')?.value ?? null,
        arrive: t(c).match(/Arrive \w{3}, \w{3} \d{1,2}/)?.[0] ?? null,
        alert: t(c.querySelector('[role="alert"]')),
      })),
      links: [...document.querySelectorAll('a[href*="google.com/maps"]')].map((a) => ({ text: t(a), href: a.href, target: a.target, rel: a.rel, shown: a.getBoundingClientRect().height > 0 })),
      side: t(side) ?? '',
    };
  });
const press = async (page, name) => {
  await page.locator('app-trip-start').getByRole('button', { name, exact: true }).click();
  await settle(page);
};
async function fillStart(page, { lat, lng, label, date }) {
  if (lat !== undefined) await page.fill('[name="startLat"]', lat);
  if (lng !== undefined) await page.fill('[name="startLng"]', lng);
  if (label !== undefined) await page.fill('[name="startLabel"]', label);
  if (date !== undefined) await page.fill('[name="startsOn"]', date);
}
async function typeNights(page, index, value) {
  const box = page.locator('.stop-card').nth(index).getByLabel('Nights', { exact: true });
  await box.fill(value);
  await box.press('Tab');
  await settle(page);
}

const at = (p) => `${p.lat},${p.lng}`;
/** What the spec says the links are, worked out here rather than by the app's own function. */
function wantLinks(start, places) {
  const placed = places.map((p, i) => ({ ...p, n: i + 1 })).filter((p) => p.lat !== 0 || p.lng !== 0);
  const out = [];
  for (let i = 0; i < placed.length; i += 4) {
    const g = placed.slice(i, i + 4);
    const from = i ? at(placed[i - 1]) : start ? at(start) : null;
    const [a, b] = [g[0].n, g.at(-1).n];
    out.push({ text: a === b ? `Stop ${a}` : `Stops ${a}–${b}`, from, stops: g.map(at) });
  }
  if (out.length === 1) out[0].text = 'Open in Google Maps';
  return out;
}
function judgeLinks(seen, start, places, what) {
  const bad = [];
  const want = wantLinks(start, places);
  if (JSON.stringify(seen.links.map((l) => l.text)) !== JSON.stringify(want.map((l) => l.text))) {
    bad.push(`${what}: links ${JSON.stringify(seen.links.map((l) => l.text))}, want ${JSON.stringify(want.map((l) => l.text))}`);
    return bad;
  }
  seen.links.forEach((l, i) => {
    const u = new URL(l.href);
    const q = u.searchParams;
    const stops = [...(q.get('waypoints')?.split('|') ?? []), q.get('destination')];
    if (u.origin + u.pathname !== 'https://www.google.com/maps/dir/' || q.get('api') !== '1' || q.get('travelmode') !== 'driving') bad.push(`${what}: address ${l.href}`);
    if (q.get('origin') !== want[i].from) bad.push(`${what}: link ${i + 1} starts at ${q.get('origin')}, want ${want[i].from}`);
    if (JSON.stringify(stops) !== JSON.stringify(want[i].stops)) bad.push(`${what}: link ${i + 1} goes to ${JSON.stringify(stops)}, want ${JSON.stringify(want[i].stops)}`);
    if (l.target !== '_blank' || !l.rel.split(' ').includes('noopener') || !l.shown) bad.push(`${what}: link ${i + 1} is ${JSON.stringify({ target: l.target, rel: l.rel, shown: l.shown })}`);
  });
  return bad;
}

const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });
const eq = (bad, what, got, want) => {
  if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`);
};
let server = null;
let dirty = false;
try {
  if (sql("select count(*) from information_schema.columns where table_schema = 'public' and (table_name, column_name) in (('trips', 'start_lat'), ('trip_stops', 'nights'))") !== '2') throw new Error('the stack lacks 20261227203500 (trip basics)');
  const pick = (where, limit) =>
    sql(`select id || '|' || name || '|' || st_y(location::geometry) || '|' || st_x(location::geometry) from public.campgrounds where retired_at is null and name !~ '[|]' and ${where} order by id collate "C" limit ${limit}`)
      .split('\n')
      .filter(Boolean)
      .map((l) => l.split('|'))
      .map(([id, name, lat, lng]) => ({ id, name: name.replace(/\s+/g, ' ').trim(), lat: Number(lat), lng: Number(lng) }));
  const placed = pick("state = 'MO' and st_y(location::geometry) <> 0", 9);
  const lost = pick('st_x(location::geometry) = 0 and st_y(location::geometry) = 0', 3);
  if (placed.length !== 9 || lost.length !== 3) throw new Error(`the seed has ${placed.length} placed Missouri campgrounds and ${lost.length} with no location, want 9 and 3`);
  dirty = true;
  cleanUp();
  const served = await serveSpa(BUILD_DIR);
  server = served.server;
  BASE = served.url;
  browser = await chromium.launch();
  const pat = await signIn(PAT);
  const ctx = await newContext(pat);

  // Cases 1 and 2.
  {
    const bad = [];
    const places = placed.slice(0, 3);
    const id = makeTrip('basics', places);
    const page = await openTrip(ctx, id, 'basics');
    const fresh = await read(page);
    eq(bad, 'the line', fresh.line, 'Add start and date');
    eq(bad, 'the panel is open', fresh.open, false);
    eq(bad, 'stops', fresh.cards, places.map((p) => ({ name: p.name, nights: '1', arrive: null, alert: null })));
    bad.push(...judgeLinks(fresh, null, places, 'untouched'));
    eq(bad, 'after opening, the database holds', [tripRow(id), nightsRow(id)], ['-|-|-|-', '1,1,1']);
    judge(1, 'a trip nobody touched', bad);

    const bad2 = [];
    await press(page, 'Add start and date');
    const blank = await read(page);
    eq(bad2, 'the panel opens with', blank.form, '|||');
    if (!blank.side.includes('Only you can see this. To work out the driving route, we send openrouteservice a point up to about 2 miles away, not the exact one. Google Maps gets the exact point when you open the trip there.')) bad2.push('the panel does not say who sees the start point');
    eq(bad2, 'with no start point the buttons are', blank.buttons, ['Use my location', 'Cancel', 'Save']);
    await fillStart(page, { lat: ' 38.5 ', lng: '-92.25', label: '  Zz base ', date: '2027-06-04' });
    // One request, so a failure can't save the point and lose the date.
    let saves = 0;
    page.on('request', (q) => (saves += q.method() === 'PATCH' && /\/rest\/v1\/trips/.test(q.url()) ? 1 : 0));
    await press(page, 'Save');
    eq(bad2, 'requests one Save sends', saves, 1);
    const saved = await read(page);
    eq(bad2, 'after Save the panel is open', saved.open, false);
    eq(bad2, 'after Save the line', saved.line, 'From Zz base · starts Fri, Jun 4, 2027 Edit');
    eq(bad2, 'after Save the database holds', tripRow(id), '2027-06-04|Zz base|38.5|-92.25');
    bad2.push(...judgeLinks(saved, { lat: 38.5, lng: -92.25 }, places, 'with a start'));
    await reload(page);
    const again = await read(page);
    eq(bad2, 'after a reload the line', again.line, saved.line);
    bad2.push(...judgeLinks(again, { lat: 38.5, lng: -92.25 }, places, 'after a reload'));
    await press(page, 'Edit');
    eq(bad2, 'Edit opens with', (await read(page)).form, '38.5|-92.25|Zz base|2027-06-04');
    await fillStart(page, { lat: '39', label: '', date: '' });
    await press(page, 'Save');
    eq(bad2, 'changed, the line', (await read(page)).line, 'From your start point Edit');
    eq(bad2, 'changed, the database holds', tripRow(id), '-|-|39|-92.25');
    await press(page, 'Edit');
    await fillStart(page, { label: 'Zz base', date: '2027-06-04' });
    await press(page, 'Save');
    await press(page, 'Edit');
    await press(page, 'Clear start point');
    const cleared = await read(page);
    eq(bad2, 'cleared, the database holds', tripRow(id), '2027-06-04|-|-|-');
    eq(bad2, 'cleared, the panel holds', cleared.form, '|||2027-06-04');
    eq(bad2, 'cleared, the line', cleared.line, 'Starts Fri, Jun 4, 2027 Edit');
    bad2.push(...judgeLinks(cleared, null, places, 'cleared'));
    await press(page, 'Cancel');
    await page.getByRole('button', { name: 'Rename', exact: true }).click();
    await page.getByLabel('Trip name').fill('Zzcheck trip renamed');
    await page.locator('.rename-row').getByRole('button', { name: 'Save', exact: true }).click();
    await settle(page);
    eq(bad2, 'after a rename the line', (await read(page)).line, 'Starts Fri, Jun 4, 2027 Edit');
    await page.close();
    judge(2, 'start point and date', bad2);
  }

  // Case 3.
  {
    const bad = [];
    const id = makeTrip('location', placed.slice(0, 1));
    const page = await openTrip(ctx, id, 'location');
    await press(page, 'Add start and date');
    await press(page, 'Use my location');
    eq(bad, 'allowed, the panel holds', (await read(page)).form, '38.12346|-92.98765||');
    eq(bad, 'before Save the database holds', tripRow(id), '-|-|-|-');
    await press(page, 'Save');
    eq(bad, 'allowed, the database holds', tripRow(id), '-|-|38.12346|-92.98765');
    await page.close();
    const deniedCtx = await newContext(pat, { permissions: [] });
    const denied = await openTrip(deniedCtx, id, 'location refused');
    await press(denied, 'Edit');
    await press(denied, 'Use my location');
    const no = await read(denied);
    eq(bad, 'refused, it says', no.alert, REFUSED);
    eq(bad, 'refused, the panel holds', no.form, '38.12346|-92.98765||');
    await deniedCtx.close();
    judge(3, 'Use my location', bad);
  }

  // Case 4.
  {
    const bad = [];
    const id = makeTrip('bad input', placed.slice(0, 1));
    sql(`update public.trips set start_lat = 38, start_lng = -92, start_label = 'Zz base', starts_on = '2027-06-04' where id = '${id}'`);
    const page = await openTrip(ctx, id, 'bad input');
    for (const [what, typed, words] of [
      ['words', { lat: 'north', lng: '-92' }, /as numbers/],
      ['a letter after the number', { lat: '38.1N', lng: '92.2W' }, /as numbers/],
      ['half a point', { lat: '38', lng: '' }, /as numbers/],
      ['latitude 91', { lat: '91', lng: '-92' }, /-90 to 90/],
      ['longitude -181', { lat: '38', lng: '-181' }, /-180 to 180/],
      ['0,0', { lat: '0', lng: '0.0' }, /ocean/],
      ['a name with no point', { lat: '', lng: '', label: 'Zz base' }, /take out the name/],
      ['the year 1999', { date: '1999-12-31' }, /2000 to 2100/],
      ['the year 2101', { date: '2101-01-01' }, /2000 to 2100/],
    ]) {
      await press(page, 'Edit');
      await fillStart(page, typed);
      const before = (await read(page)).form;
      await press(page, 'Save');
      const r = await read(page);
      if (!r.open || !words.test(r.alert ?? '')) bad.push(`${what}: open ${r.open}, says ${JSON.stringify(r.alert)}`);
      eq(bad, `${what}: the panel holds`, r.form, before);
      if (r.open) await press(page, 'Cancel');
    }
    await press(page, 'Edit');
    await fillStart(page, { date: '' });
    await page.locator('[name="startsOn"]').pressSequentially('06');
    await press(page, 'Save');
    const half = await read(page);
    if (!half.open || !/2000 to 2100/.test(half.alert ?? '')) bad.push(`a half-typed date: open ${half.open}, says ${JSON.stringify(half.alert)}`);
    if (half.open) await press(page, 'Cancel');
    eq(bad, 'after all of them the database holds', tripRow(id), '2027-06-04|Zz base|38|-92');
    await page.close();
    judge(4, 'bad input', bad);
  }

  // Cases 5 and 6.
  {
    const bad = [];
    const id = makeTrip('dates', placed.slice(0, 3));
    sql(`update public.trips set starts_on = '2027-02-27' where id = '${id}'`);
    const arrivals = async (page) => (await read(page)).cards.map((c) => c.arrive);
    const page = await openTrip(ctx, id, 'dates');
    eq(bad, '1 night each', await arrivals(page), ['Arrive Sat, Feb 27', 'Arrive Sun, Feb 28', 'Arrive Mon, Mar 1']);
    await typeNights(page, 0, '3');
    eq(bad, '3 nights first', await arrivals(page), ['Arrive Sat, Feb 27', 'Arrive Tue, Mar 2', 'Arrive Wed, Mar 3']);
    await page.locator('.stop-card').nth(0).locator('button[aria-label="Move down"]').click();
    await settle(page);
    const moved = await read(page);
    eq(bad, 'after a reorder', moved.cards.map((c) => [c.name, c.nights, c.arrive]), [
      [placed[1].name, '1', 'Arrive Sat, Feb 27'],
      [placed[0].name, '3', 'Arrive Sun, Feb 28'],
      [placed[2].name, '1', 'Arrive Wed, Mar 3'],
    ]);
    bad.push(...judgeLinks(moved, null, [placed[1], placed[0], placed[2]], 'after a reorder'));
    await page.close();
    for (const timezoneId of ['America/Los_Angeles', 'Pacific/Kiritimati']) {
      const zone = await newContext(pat, { timezoneId });
      const p = await openTrip(zone, id, timezoneId);
      eq(bad, timezoneId, await arrivals(p), ['Arrive Sat, Feb 27', 'Arrive Sun, Feb 28', 'Arrive Wed, Mar 3']);
      eq(bad, `${timezoneId}, the line`, (await read(p)).line, 'Starts Sat, Feb 27, 2027 Edit');
      await zone.close();
    }
    judge(5, 'arrival dates', bad);

    const bad6 = [];
    const nid = makeTrip('nights', placed.slice(0, 2));
    const n = await openTrip(ctx, nid, 'nights');
    for (const [typed, want] of [['0', '0,1'], ['60', '60,1']]) {
      await typeNights(n, 0, typed);
      eq(bad6, `${typed} nights, the database holds`, nightsRow(nid), want);
      eq(bad6, `${typed} nights, it says`, (await read(n)).cards[0].alert, null);
    }
    for (const typed of ['61', '-1', '1.5', '']) {
      await typeNights(n, 0, typed);
      const c = (await read(n)).cards[0];
      eq(bad6, `${typed || 'blank'} nights, the box holds`, c.nights, '60');
      eq(bad6, `${typed || 'blank'} nights, it says`, c.alert, 'Nights can be 0 to 60.');
      eq(bad6, `${typed || 'blank'} nights, the database holds`, nightsRow(nid), '60,1');
    }
    // The first answer comes back late, as on a slow connection: the last number must still win.
    let first = true;
    await n.route(/\/rest\/v1\/trip_stops/, async (r) => {
      if (r.request().method() === 'PATCH' && first) {
        first = false;
        await new Promise((ok) => setTimeout(ok, 900));
      }
      await r.continue();
    });
    const box = n.locator('.stop-card').nth(1).getByLabel('Nights', { exact: true });
    for (const v of ['2', '3', '4']) {
      await box.fill(v);
      await box.dispatchEvent('change');
    }
    await n.waitForTimeout(1200);
    await settle(n);
    eq(bad6, 'quick changes, the database holds', nightsRow(nid), '60,4');
    eq(bad6, 'quick changes, the box holds', (await read(n)).cards[1].nights, '4');
    await n.unrouteAll();
    await reload(n);
    eq(bad6, 'after a reload the boxes hold', (await read(n)).cards.map((c) => c.nights), ['60', '4']);
    await n.close();
    judge(6, 'nights', bad6);
  }

  // Case 7.
  {
    const bad = [];
    for (const count of [1, 4, 5, 9]) {
      const id = makeTrip(`${count} stops`, placed.slice(0, count));
      const page = await openTrip(ctx, id, `${count} stops`);
      const r = await read(page);
      bad.push(...judgeLinks(r, null, placed.slice(0, count), `${count} stops`));
      if (!r.side.includes('Open in Google Maps')) bad.push(`${count} stops: the page never says "Open in Google Maps"`);
      await page.close();
    }
    judge(7, 'Google links', bad);
  }

  // Case 8.
  {
    const bad = [];
    const mixed = [lost[0], placed[0], placed[1], lost[1], placed[2], placed[3], placed[4], lost[2]];
    const page = await openTrip(ctx, makeTrip('left out', mixed), 'left out');
    const r = await read(page);
    bad.push(...judgeLinks(r, null, mixed, 'left out'));
    eq(bad, 'the link words', r.links.map((l) => l.text), ['Stops 2–6', 'Stop 7']);
    const names = `${lost[0].name} (stop 1), ${lost[1].name} (stop 4), ${lost[2].name} (stop 8)`;
    if (!r.side.includes(`Not in the Google link, because we don't have a location: ${names}.`)) bad.push('the left-out stops are not named with their numbers');
    await page.close();
    const none = await openTrip(ctx, makeTrip('nowhere', lost.slice(0, 1)), 'nowhere');
    const e = await read(none);
    eq(bad, 'no stop has a location: links', e.links.length, 0);
    if (!e.side.includes(`No Google link, because we don't have a location: ${lost[0].name} (stop 1).`)) bad.push('with no link, the page does not say why');
    await none.close();
    judge(8, 'stops with no location', bad);
  }

  // Case 9.
  {
    const bad = [];
    const id = makeTrip('failures', placed.slice(0, 2));
    const page = await openTrip(ctx, id, 'failures');
    failing = true;
    for (const [what, reply] of [
      ['an error', { status: 500, contentType: 'application/json', body: '{"message":"no"}' }],
      ['no row changed', { status: 200, contentType: 'application/json', body: '[]' }],
    ]) {
      await page.route(/\/rest\/v1\/trip/, (r) => (r.request().method() === 'PATCH' ? r.fulfill(reply) : r.continue()));
      await press(page, 'Add start and date');
      await fillStart(page, { lat: '38.5', lng: '-92.25', label: 'Zz base', date: '2027-06-04' });
      await press(page, 'Save');
      const r = await read(page);
      eq(bad, `${what}: the panel is open, with`, [r.open, r.form], [true, '38.5|-92.25|Zz base|2027-06-04']);
      eq(bad, `${what}: it says`, r.alert, "Couldn't save — try again.");
      if (r.open) await press(page, 'Cancel');
      eq(bad, `${what}: the line`, (await read(page)).line, 'Add start and date');
      await typeNights(page, 1, '5');
      const c = (await read(page)).cards[1];
      eq(bad, `${what}: nights go back to, and it says`, [c.nights, c.alert], ['1', "Couldn't save the nights — try again."]);
      await page.unrouteAll();
    }
    failing = false;
    await typeNights(page, 1, '5');
    const ok = (await read(page)).cards[1];
    eq(bad, 'then it works', [ok.nights, ok.alert, nightsRow(id)], ['5', null, '1,5']);
    await page.close();
    judge(9, 'a save that fails', bad);
  }

  // Case 10.
  {
    const bad = [];
    const id = makeTrip('phone', [...placed, lost[0]]);
    sql(`update public.trips set start_lat = 38, start_lng = -92, starts_on = '2027-06-04', start_label = repeat('W', 80) where id = '${id}'`);
    const phone = await newContext(pat, { viewport: PHONE });
    const page = await openTrip(phone, id, 'phone');
    await press(page, 'Edit');
    const wide = await page.evaluate(() => {
      const main = document.querySelector('.app-main');
      const out = [...document.querySelectorAll('.rt-side *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1).map((e) => e.className || e.tagName);
      return { page: document.documentElement.scrollWidth, main: main.scrollWidth - main.clientWidth, out };
    });
    if (wide.page > PHONE.width || wide.main > 0 || wide.out.length) bad.push(`too wide: ${JSON.stringify(wide)}`);
    await phone.close();
    judge(10, 'a phone', bad);
  }
} catch (e) {
  console.log(`ERROR ${e.message}`);
  for (const v of verdicts) if (v.bad.length) console.log(`  (before that) case ${v.n}: ${v.bad.join('; ')}`);
  await browser?.close();
  server?.close();
  if (dirty) cleanUp();
  process.exit(2);
}
await browser.close();
server.close();
cleanUp();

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
  console.log(`TRIP CHECK FAILED: ${failed} of ${verdicts.length}.`);
  process.exit(1);
}
console.log(`TRIP CHECK PASSED: all ${verdicts.length}.`);
