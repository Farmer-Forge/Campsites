// TRIP ROUTE CHECK — judges Task 26 (trip routes design, Part B: the driving route on /trips/:id) in a
// production build, against the local stack and the dev seed (Pat). The loop's own file: workers never edit it.
// It answers `trip-route` itself, in the browser, so nothing reaches openrouteservice.
//
//   1. A route: its line, credit, totals and the miles above the right stops; no start marker without a start.
//   2. With a start: "about", "from your start area", the marker where the line begins, longitude first.
//   3. A stop with no location first, in the middle and last: miles beside the right stops, measured from the named one.
//   4. The page never waits: stops and favorites show while the answer is held back, with straight lines and no credit.
//   5. Reorders: the old route goes at once, several quick ones ask once, and a slow old answer or failure is ignored.
//   6. Nothing is asked while a reorder is still being saved, or the slower of two.
//   7. Clearing the start removes the line, marker, credit and "about" at once, before it's saved; a new route is then
//      asked for, also when the save fails.
//      Changing only the date or the name, or the nights, asks for nothing and keeps the route.
//   8. Removing and adding a stop each drop the route and ask again. So does a reorder that fails to save.
//   9. failed, HTTP 500, no connection, limit_reached, too_many_stops and no_route: the agreed words, straight lines, no miles.
//  10. in_progress: asks again after about 2 seconds, then shows the route. After about 15 seconds of that it gives up in words.
//  11. out_of_date, and an answer for other stops: the stops and start are read again; after 3 it gives up in words.
//  12. Fewer than two places still works, and leaving the page stops the asking, also when a save or the trip's own load ends later.
//  13. At 390px nothing scrolls sideways. The map shows the whole route, also when it arrives mid-zoom.
//  14. The start panel's note, and only { tripId } is ever sent, in every case above.
//  15. A stop left open stays in view when the route arrives.
//  16. The words for short and long drives (trip-route.ts itself, without the page).
//  17. No console errors.
//
// It writes trips of Pat's named in NAMES and removes them. It refuses a DATABASE_URL that isn't on this machine.
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serveSpa } from './serve-spa.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BUILD_DIR = process.argv[2];
const { SUPABASE_URL: API, SUPABASE_ANON_KEY: ANON, DATABASE_URL: DB } = process.env;
if (!BUILD_DIR || !API || !ANON || !DB || !existsSync(`${BUILD_DIR}/index.html`)) {
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… DATABASE_URL=… node trip-route-check.mjs <build dir>');
  process.exit(2);
}
if (!['127.0.0.1', 'localhost', 'host.docker.internal'].includes(new URL(DB).hostname)) {
  console.log('ERROR DATABASE_URL is not a local database: this check writes rows');
  process.exit(2);
}
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
const PAT = { email: 'pat@campsites.test', password: 'campsites-pat' };
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
const CREDIT = '© openrouteservice by HeiGIT | Data from OpenStreetMap';
const FAILED = "Couldn't work out the driving route right now.";
const START = [38.6247, -90.1848]; // Gateway Arch: a public place
const sql = (q) => execFileSync('psql', [DB, '-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const NAMES = ['plain', 'start', 'lost', 'slow', 'reorder', 'saving', 'clear', 'stops', 'answers', 'progress', 'dated', 'few', 'phone', 'open'];
const OURS = `name in (${NAMES.map((n) => `'Zzcheck route ${n}'`).join(', ')}) and user_id = (select id from auth.users where email = '${PAT.email}')`;
const cleanUp = () => sql(`delete from public.trips where ${OURS}`);
function makeTrip(name, places, start) {
  if (!NAMES.includes(name)) throw new Error(`"${name}" is not in NAMES`);
  const id = sql(`insert into public.trips (user_id, name, start_label, start_lat, start_lng) select id, 'Zzcheck route ${name}', ${start ? `'Zz base', ${start[0]}, ${start[1]}` : 'null, null, null'} from auth.users where email = '${PAT.email}' returning id`);
  if (places.length) sql(`insert into public.trip_stops (trip_id, campground_id, position) values ${places.map((p, i) => `('${id}', '${p.id}', ${i})`).join(', ')}`);
  return id;
}

// ---- the stand-in for trip-route: a right answer for the trip as the database has it ----
const fn = { calls: [], script: [], delay: 0 };
const wrongBodies = []; let asked = 0;
function answerFor(id) {
  const [lat, lng] = sql(`select coalesce(start_lat::text, '') || '|' || coalesce(start_lng::text, '') from public.trips where id = '${id}'`).split('|');
  const rows = sql(`select s.id || '|' || st_y(c.location::geometry) || '|' || st_x(c.location::geometry) from public.trip_stops s join public.campgrounds c on c.id = s.campground_id where s.trip_id = '${id}' order by s.position`);
  const stops = rows.split('\n').filter(Boolean).map((r) => r.split('|')).map(([i, a, b]) => ({ id: i, at: [Number(b), Number(a)] })).filter((s) => s.at[0] || s.at[1]);
  const points = [...(lat ? [{ id: null, at: [Number(lng) + 0.02, Number(lat) + 0.02] }] : []), ...stops];
  if (points.length < 2) return { status: 'no_route' };
  // 100, 200, 300 … miles and 1 h 02 min, 2 h 02 min …: each leg is recognisable.
  const legs = points.slice(1).map((p, i) => ({ fromStopId: points[i].id, toStopId: p.id, metres: 160934.4 * (i + 1), seconds: 3600 * (i + 1) + 120 }));
  const line = points.flatMap((p, i) => (i ? [[(p.at[0] + points[i - 1].at[0]) / 2, (p.at[1] + points[i - 1].at[1]) / 2 + 0.3], p.at] : [p.at]));
  return { status: 'ok', inputHash: 'x', line, legs, metres: legs.reduce((t, l) => t + l.metres, 0), seconds: legs.reduce((t, l) => t + l.seconds, 0), fromStartArea: !!lat };
}
const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' };
async function serveRoute(route) {
  const req = route.request();
  if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
  const body = req.postDataJSON();
  asked++;
  const want = JSON.stringify({ tripId: new URL(req.frame().url()).pathname.split('/').pop() });
  if (req.postData() !== want) wrongBodies.push(`sent ${req.postData()}, want ${want}`);
  const step = fn.script.shift();
  const answer = step?.status ? { status: step.status } : step?.other ? { ...answerFor(body.tripId), legs: [{ fromStopId: null, toStopId: 'gone', metres: 1, seconds: 1 }] } : answerFor(body.tripId);
  fn.calls.push({ body: JSON.stringify(body), at: Date.now() });
  if (step?.abort) return route.abort();
  const delay = step?.delay ?? fn.delay;
  if (delay) await new Promise((r) => setTimeout(r, delay));
  await route.fulfill(step?.http ? { status: step.http, headers: cors, body: 'no' } : { status: 200, headers: cors, contentType: 'application/json', body: JSON.stringify(answer) }).catch(() => {});
}
const reset = (script = [], delay = 0) => Object.assign(fn, { calls: [], script, delay });

const errors = [];
const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });
const eq = (bad, what, got, want) => { if (JSON.stringify(got) !== JSON.stringify(want)) bad.push(`${what}: ${JSON.stringify(got)}, want ${JSON.stringify(want)}`); };
let BASE = '';
let browser, server;
let allow500 = false;
async function context(session, viewport = { width: 1280, height: 800 }) {
  const ctx = await browser.newContext({ viewport });
  await ctx.route(/tile\.openstreetmap\.org/, (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await ctx.route(/\/functions\/v1\/trip-route/, serveRoute);
  await ctx.addInitScript(([k, v]) => { if (!localStorage.getItem(k)) localStorage.setItem(k, v); }, [KEY, JSON.stringify(session)]);
  return ctx;
}
async function open(ctx, id, label) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => { if (m.type() === 'error' && !(allow500 && /trip-route|reorder_trip_stops|\/trips\?/.test(m.location().url))) errors.push(`${label}: console ${m.text()}`); });
  await page.goto(`${BASE}/trips/${id}`, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('app-trip-start button', { timeout: 20000 });
  return page;
}
const read = (page) => page.evaluate(() => {
  const t = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
  const d = [...document.querySelectorAll('.leaflet-overlay-pane path')].map((p) => p.getAttribute('d') ?? '');
  const list = [...document.querySelectorAll('.rt-scroll-list > .drive, .rt-scroll-list > .stop-card')];
  return {
    lines: d.length,
    // Leaflet leaves out corners too close to see: straight lines have at most one a stop, the route more.
    corners: d[0] ? (d[0].match(/[ML]/g) ?? []).length : 0,
    credit: t(document.querySelector('.leaflet-control-attribution')) ?? '',
    markers: [...document.querySelectorAll('.current-location-marker')].length,
    tip: [...document.querySelectorAll('.leaflet-tooltip')].map(t),
    header: [...document.querySelectorAll('.trip-header .rt-help')].map(t),
    // The words above each card, by the card's place.
    drives: list.filter((e) => e.classList.contains('stop-card')).map((c) => (c.previousElementSibling?.classList.contains('drive') ? t(c.previousElementSibling) : null)),
    names: [...document.querySelectorAll('.stop-card .campground-name-link')].map(t),
    sideways: document.documentElement.scrollWidth - document.documentElement.clientWidth,
  };
});
const shown = (page) => page.waitForFunction(() => /of driving/.test(document.querySelector('.trip-header')?.innerText ?? ''), null, { timeout: 9000 }).catch(() => {});
const said = (page) => page.waitForSelector('.trip-header .rt-help[role="status"]', { timeout: 9000 }).catch(() => {});
const none = (bad, what, s) => { eq(bad, `${what}: miles`, s.drives.filter(Boolean), []); eq(bad, `${what}: the credit shows`, s.credit.includes('openrouteservice'), false); eq(bad, `${what}: start markers`, s.markers, 0); };
const down = (page, i) => page.locator('.stop-card').nth(i).getByRole('button', { name: 'Move down', exact: true }).click();

try {
  const pick = (where, n) => sql(`select id || '|' || name from public.campgrounds where retired_at is null and name !~ '[|]' and ${where} order by id collate "C" limit ${n}`).split('\n').filter(Boolean).map((l) => l.split('|')).map(([id, name]) => ({ id, name: name.replace(/\s+/g, ' ').trim() }));
  const [a, b, c, d] = pick("state = 'MO' and st_y(location::geometry) <> 0", 4);
  const [x] = pick('st_x(location::geometry) = 0 and st_y(location::geometry) = 0', 1);
  if (!d || !x) throw new Error('the seed lacks campgrounds');
  cleanUp();
  ({ server, url: BASE } = await serveSpa(BUILD_DIR));
  browser = await chromium.launch();
  const res = await fetch(`${API}/auth/v1/token?grant_type=password`, { method: 'POST', headers: { apikey: ANON, 'Content-Type': 'application/json' }, body: JSON.stringify(PAT) });
  if (!res.ok) throw new Error(`sign-in failed: HTTP ${res.status}`);
  const pat = await res.json();
  pat.expires_at ??= Math.floor(Date.now() / 1000) + pat.expires_in;
  await fetch(`${API}/rest/v1/users?select=id&limit=1`, { headers: { apikey: ANON, Authorization: `Bearer ${pat.access_token}` } }).then((r) => r.text());
  const ctx = await context(pat);
  const L = (n) => `${n * 100} mi · ${n} h`; // the 2 extra minutes round away

  { // 1
    const bad = []; reset();
    const page = await open(ctx, makeTrip('plain', [a, b, c]), 'plain'); await shown(page);
    const s = await read(page);
    eq(bad, 'miles', s.drives, [null, L(1), L(2)]);
    eq(bad, 'totals', s.header, ['300 mi · 3 h 5 min of driving Estimates: no traffic, stops or towing.']);
    eq(bad, 'lines and corners', [s.lines, s.corners > 3], [1, true]);
    if (!s.credit.includes(CREDIT) || !s.credit.includes('OpenStreetMap contributors')) bad.push(`credit: ${s.credit}`);
    eq(bad, 'start markers', s.markers, 0);
    eq(bad, 'calls', fn.calls.length, 1);
    await page.close(); judge(1, 'a route without a start point', bad);
  }
  { // 2, 14
    const bad = [], bad14 = []; reset();
    const id = makeTrip('start', [a, b], START);
    const page = await open(ctx, id, 'start'); await shown(page);
    await page.waitForTimeout(800); // the map's zoom
    const s = await read(page);
    eq(bad, 'miles', s.drives, [`about ${L(1)} from your start area`, L(2)]);
    eq(bad, 'totals', s.header, ['About 300 mi · 3 h 5 min of driving Estimates: no traffic, stops or towing.']);
    eq(bad, 'marker and its label', [s.markers, s.tip], [1, ['Start area (approximate)']]);
    const gap = await page.evaluate(() => {
      const m = document.querySelector('.current-location-marker').getBoundingClientRect();
      const p = document.querySelector('.leaflet-overlay-pane path'); const q = p.getPointAtLength(0).matrixTransform(p.getScreenCTM());
      return Math.hypot(m.x + m.width / 2 - q.x, m.y + m.height / 2 - q.y);
    });
    if (gap > 3) bad.push(`the marker is ${gap.toFixed(0)}px from where the line begins`);
    const inside = await page.evaluate(() => { const f = document.querySelector('.rt-map-frame').getBoundingClientRect(), m = document.querySelector('.current-location-marker').getBoundingClientRect(); return m.x >= f.x && m.right <= f.right && m.y >= f.y && m.bottom <= f.bottom; });
    eq(bad, 'the start area is on the map', inside, true);
    judge(2, 'a route from a start point', bad);
    await page.locator('app-trip-start').getByRole('button', { name: 'Edit' }).click();
    const note = (await page.locator('app-trip-start form .rt-help').first().innerText()).replace(/\s+/g, ' ').trim();
    eq(bad14, 'the note', note, 'Only you can see this. To work out the driving route, we send openrouteservice a point up to about 2 miles away, not the exact one. Google Maps gets the exact point when you open the trip there.');
    await page.close();
    globalThis.bad14 = bad14;
  }
  { // 3
    const bad = [];
    for (const [what, places, want] of [
      ['first', [x, a, b], ['No location, not in the route', null, L(1)]],
      ['middle', [a, x, b], [null, 'No location, not in the route', `${L(1)} from ${a.name}`]],
      ['last', [a, b, x], [null, L(1), 'No location, not in the route']],
    ]) {
      cleanUp(); reset();
      const page = await open(ctx, makeTrip('lost', places), 'lost'); await shown(page);
      eq(bad, what, (await read(page)).drives, want);
      await page.close();
    }
    judge(3, 'a stop with no location', bad);
  }
  { // 4
    const bad = []; reset([], 2500);
    const page = await open(ctx, makeTrip('slow', [a, b, c]), 'slow');
    await page.waitForSelector('.stop-card');
    const s = await read(page);
    eq(bad, 'stops while waiting', s.names.length, 3); eq(bad, 'straight lines while waiting', [s.lines, s.corners <= 3], [1, true]);
    eq(bad, 'words while waiting', s.header, []);
    eq(bad, 'favorites to add while waiting', await page.waitForFunction(() => document.querySelectorAll('.trip-header select option, select option').length > 1, null, { timeout: 1200 }).then(() => true, () => false), true);
    if (fn.calls.length !== 1 || (await read(page)).header.length) bad.push('the answer came before the favorites were looked at'); none(bad, 'while waiting', s);
    await shown(page); eq(bad, 'then', (await read(page)).drives, [null, L(1), L(2)]);
    await page.close(); judge(4, 'the page never waits for the route', bad);
  }
  { // 5
    const bad = []; reset();
    const page = await open(ctx, makeTrip('reorder', [a, b, c, d]), 'reorder'); await shown(page);
    reset([{ delay: 2500 }]);
    await down(page, 0); await page.waitForTimeout(60);
    none(bad, 'just after a reorder', await read(page));
    await page.waitForTimeout(1500); eq(bad, 'calls after one reorder', fn.calls.length, 1);
    // That answer is still on its way: change again, three times quickly.
    await down(page, 1); await down(page, 2); await down(page, 0);
    await page.waitForTimeout(700); none(bad, 'after three quick reorders', await read(page));
    await shown(page); await page.waitForTimeout(1800);
    const s = await read(page);
    eq(bad, 'calls in all', fn.calls.length, 2); eq(bad, 'miles', s.drives, [null, L(1), L(2), L(3)]);
    // A slow failure for an older order lands while the newer question is still open: it says nothing.
    reset([{ delay: 1500, status: 'failed' }, { delay: 1500 }]);
    await down(page, 0); await page.waitForTimeout(1300); await down(page, 1); await page.waitForTimeout(1800);
    eq(bad, 'a late failure for an older order: calls, words', [fn.calls.length, (await read(page)).header], [2, []]);
    await shown(page); eq(bad, 'then', (await read(page)).drives, [null, L(1), L(2), L(3)]);
    await page.close(); judge(5, 'reorders', bad);
  }
  { // 6
    const bad = []; reset();
    const page = await open(ctx, makeTrip('saving', [a, b, c]), 'saving'); await shown(page); reset();
    let done = 0;
    await page.route(/reorder_trip_stops/, async (r) => { await new Promise((k) => setTimeout(k, 1800)); await r.continue().catch(() => {}); done = Date.now(); });
    await down(page, 0); await page.waitForTimeout(1500);
    eq(bad, 'calls while the reorder is being saved', fn.calls.length, 0);
    await shown(page); eq(bad, 'calls', fn.calls.length, 1);
    if (!done || fn.calls[0]?.at < done + 800) bad.push(`asked ${fn.calls[0]?.at - done} ms after the save, want about 1000`);
    // Two reorders at once: the first is saved quickly, the second slowly. Nothing is asked until both are.
    reset(); let n = 0; const ends = []; await page.unroute(/reorder_trip_stops/);
    await page.route(/reorder_trip_stops/, async (r) => { await new Promise((k) => setTimeout(k, n++ ? 2600 : 200)); await r.continue().catch(() => {}); ends.push(Date.now()); });
    await down(page, 0); await down(page, 1); await page.waitForTimeout(2000);
    eq(bad, 'two reorders, the second still being saved: saved, calls', [ends.length, fn.calls.length], [1, 0]);
    await shown(page); eq(bad, 'two reorders: calls', fn.calls.length, 1);
    if (!(fn.calls[0]?.at >= ends[1] + 800)) bad.push('asked before the second reorder was saved');
    await page.close(); judge(6, 'a slow save', bad);
  }
  { // 7
    const bad = []; reset();
    const page = await open(ctx, makeTrip('clear', [a, b], START), 'clear'); await shown(page); reset();
    const start = page.locator('app-trip-start');
    await start.getByRole('button', { name: 'Edit' }).click(); await page.fill('[name="startsOn"]', '2027-06-04');
    await start.getByRole('button', { name: 'Save' }).click(); await page.waitForTimeout(400);
    const box = page.locator('.stop-card').first().getByLabel('Nights', { exact: true }); await box.fill('3'); await box.press('Tab');
    await page.waitForTimeout(1500);
    eq(bad, 'after a date and nights: calls, markers', [fn.calls.length, (await read(page)).markers], [0, 1]);
    // A save that fails: the route goes when it starts, and comes back.
    await start.getByRole('button', { name: 'Edit' }).click(); allow500 = true; let fail = true;
    await page.route(/\/rest\/v1\/trips\?/, async (r) => { if (r.request().method() !== 'PATCH') return r.continue(); const failing = fail; await new Promise((k) => setTimeout(k, 1500)); return (failing ? r.fulfill({ status: 500, headers: cors, body: '{}' }) : r.continue()).catch(() => {}); });
    await start.getByRole('button', { name: 'Clear start point' }).click(); await page.waitForTimeout(100);
    none(bad, 'while a clear that fails is being saved', await read(page)); await page.waitForTimeout(1100); eq(bad, 'calls while it is being saved', fn.calls.length, 0);
    await shown(page); eq(bad, 'after the failure', [(await read(page)).markers, (await read(page)).drives[0]], [1, `about ${L(1)} from your start area`]);
    allow500 = false; fail = false; reset();
    await start.getByRole('button', { name: 'Clear start point' }).click(); await page.waitForTimeout(100);
    const s = await read(page); none(bad, 'just after clearing', s); eq(bad, 'words just after clearing', s.header, []); eq(bad, 'calls just after clearing', fn.calls.length, 0);
    await shown(page); eq(bad, 'then', (await read(page)).drives, [null, L(1)]);
    await page.close(); judge(7, 'clearing the start, and changes that are not about the route', bad);
  }
  { // 8
    const bad = []; reset();
    const page = await open(ctx, makeTrip('stops', [a, b, c]), 'stops'); await shown(page); reset();
    await page.locator('.stop-card').nth(1).getByRole('button', { name: 'Remove', exact: true }).click(); await page.waitForTimeout(60);
    none(bad, 'just after a remove', await read(page)); await shown(page); eq(bad, 'after a remove', (await read(page)).drives, [null, L(1)]);
    const pickOne = page.getByLabel('Choose a favorite to add'); const options = await pickOne.locator('option').evaluateAll((o) => o.map((e) => e.value).filter(Boolean));
    if (!options.length) throw new Error('Pat has no favorite to add');
    await pickOne.selectOption(options[0]); await page.getByRole('button', { name: 'Add', exact: true }).click(); await page.waitForTimeout(60);
    none(bad, 'just after an add', await read(page)); await shown(page);
    eq(bad, 'after an add: stops, calls', [(await read(page)).names.length, fn.calls.length], [3, 2]);
    // A reorder that isn't saved: the old order comes back, with its route.
    reset(); allow500 = true; await page.route(/reorder_trip_stops/, (r) => r.fulfill({ status: 500, headers: cors, body: '{}' }));
    const order = (await read(page)).names; await down(page, 0); await page.waitForTimeout(60); none(bad, 'just after a reorder that fails', await read(page)); await shown(page);
    eq(bad, 'after a failed reorder: stops, miles, calls', [(await read(page)).names, (await read(page)).drives, fn.calls.length], [order, [null, L(1), L(2)], 1]); allow500 = false;
    await page.close(); judge(8, 'removing and adding a stop', bad);
  }
  { // 9
    const bad = []; const id = makeTrip('answers', [a, b, c]); allow500 = true;
    for (const [step, words] of [
      [{ status: 'failed' }, FAILED], [{ http: 500 }, FAILED], [{ abort: true }, FAILED],
      [{ status: 'limit_reached' }, "You've reached today's limit for new driving routes. Try again tomorrow."],
      [{ status: 'too_many_stops' }, 'This trip has too many stops for a driving route. The limit is 50, counting the start.'],
      [{ status: 'no_route' }, null],
    ]) {
      reset([step]); const what = step.status ?? (step.abort ? 'no connection' : `HTTP ${step.http}`);
      const page = await open(ctx, id, what); if (words) await said(page); else await page.waitForTimeout(1500);
      const s = await read(page);
      eq(bad, `${what}: words`, s.header, words ? [words] : []); eq(bad, `${what}: straight lines`, [s.lines, s.corners <= 3], [1, true]); eq(bad, `${what}: calls`, fn.calls.length, 1); none(bad, what, s);
      await page.close();
    }
    allow500 = false; judge(9, 'no route', bad);
  }
  { // 10
    const bad = []; reset([{ status: 'in_progress' }]);
    const page = await open(ctx, makeTrip('progress', [a, b]), 'progress'); await shown(page);
    eq(bad, 'calls', fn.calls.length, 2); const gap = fn.calls[1]?.at - fn.calls[0]?.at;
    if (!(gap > 1800 && gap < 3500)) bad.push(`asked again after ${gap} ms`);
    eq(bad, 'miles', (await read(page)).drives, [null, L(1)]);
    await page.close();
    reset(Array(20).fill({ status: 'in_progress' })); const from = Date.now(); const p = await open(ctx, sql(`select id from public.trips where ${OURS} and name like '%progress'`), 'progress');
    await p.waitForSelector('.trip-header .rt-help[role="status"]', { timeout: 25000 }).catch(() => {}); const took = Date.now() - from; const asked = fn.calls.length; await p.waitForTimeout(2500);
    eq(bad, 'never ready: words, calls after giving up', [(await read(p)).header, fn.calls.length - asked], [[FAILED], 0]);
    if (took < 11000 || took > 19000) bad.push(`gave up after ${took} ms, want about 15 s`);
    await p.close(); judge(10, 'another tab is working it out', bad);
  }
  { // 11
    const bad = []; const id = makeTrip('dated', [a, b, c]); reset([{ delay: 900, status: 'out_of_date' }]);
    let page = await open(ctx, id, 'dated');
    sql(`delete from public.trip_stops where trip_id = '${id}' and campground_id = '${b.id}'`);
    await shown(page); let s = await read(page);
    eq(bad, 'after another tab removed a stop', [s.names, s.drives], [[a.name, c.name], [null, L(1)]]); await page.close();
    sql(`update public.trips set start_lat = ${START[0]}, start_lng = ${START[1]} where id = '${id}'`); reset([{ delay: 900, status: 'out_of_date' }]);
    page = await open(ctx, id, 'dated'); sql(`update public.trips set start_lat = null, start_lng = null, start_label = null where id = '${id}'`);
    await shown(page); s = await read(page);
    eq(bad, 'after another tab cleared the start: miles, markers, button', [s.drives, s.markers, await page.getByRole('button', { name: 'Add start and date' }).count() > 0], [[null, L(1)], 0, true]); await page.close();
    for (const step of [{ status: 'out_of_date' }, { other: true }]) {
      reset([step, step, step, step, step]); page = await open(ctx, id, 'dated'); await said(page); await page.waitForTimeout(500); s = await read(page);
      eq(bad, `${step.status ?? 'other stops'} again and again: calls, words`, [fn.calls.length, s.header], [4, [FAILED]]); none(bad, 'given up', s); await page.close();
    }
    judge(11, 'an answer for an older trip', bad);
  }
  { // 12
    const bad = []; const id = makeTrip('few', [a]); reset();
    let page = await open(ctx, id, 'few'); await page.waitForTimeout(1200); let s = await read(page);
    eq(bad, 'one stop: words, lines', [s.header, s.lines], [[], 0]); await page.close();
    sql(`insert into public.trip_stops (trip_id, campground_id, position) values ('${id}', '${b.id}', 1)`);
    reset(Array(9).fill({ status: 'in_progress' })); page = await open(ctx, id, 'few'); await page.waitForTimeout(500);
    await page.getByRole('link', { name: '‹ All trips' }).click(); await page.waitForTimeout(3000);
    eq(bad, 'calls after leaving the page', fn.calls.length, 1); await page.close();
    reset(); page = await open(ctx, id, 'few'); await shown(page); reset(); let saved = 0;
    await page.route(/reorder_trip_stops/, async (r) => { await new Promise((k) => setTimeout(k, 800)); await r.continue().catch(() => {}); saved++; });
    await down(page, 0); await page.getByRole('link', { name: '‹ All trips' }).click(); await page.waitForTimeout(2600);
    eq(bad, 'left while a reorder is being saved: saved, calls', [saved, fn.calls.length], [1, 0]); await page.close();
    // Left while the trip itself is still loading.
    reset(); page = await ctx.newPage(); let loaded = 0;
    await page.route(/\/rest\/v1\/trip_stops\?/, async (r) => { await new Promise((k) => setTimeout(k, 1200)); await r.continue().catch(() => {}); loaded++; });
    await page.goto(`${BASE}/trips/${id}`, { waitUntil: 'load', timeout: 30000 }); await page.locator('a[href="/help"]').first().click(); await page.waitForTimeout(2200);
    eq(bad, 'left while the trip was loading: address, loaded, calls', [new URL(page.url()).pathname, loaded > 0, fn.calls.length], ['/help', true, 0]); await page.close();
    judge(12, 'too few places, and leaving', bad);
  }
  { // 13
    const bad = []; reset(); const phone = await context(pat, { width: 390, height: 844 });
    const page = await open(phone, makeTrip('phone', [a, x, b, c], START), 'phone'); await shown(page); await page.waitForTimeout(300); const s = await read(page);
    eq(bad, 'sideways', s.sideways, 0); eq(bad, 'miles', s.drives, [`about ${L(1)} from your start area`, 'No location, not in the route', `${L(2)} from ${a.name}`, L(3)]);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/phone.png`, fullPage: true });
    await phone.close();
    // The route arrives while the map is still zooming to the stops: it must zoom out again to hold it all.
    const p = await open(ctx, sql(`select id from public.trips where ${OURS} and name like '%phone'`), 'wide'); await shown(p); await p.waitForTimeout(900);
    eq(bad, 'on a wide screen, the start area is on the map', await p.evaluate(() => { const f = document.querySelector('.rt-map-frame').getBoundingClientRect(), m = document.querySelector('.current-location-marker').getBoundingClientRect(); return m.x >= f.x && m.right <= f.right && m.y >= f.y && m.bottom <= f.bottom; }), true);
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/wide.png` });
    await p.close(); judge(13, 'on a phone, and the whole route on the map', bad);
  }
  globalThis.bad14.push(...wrongBodies); if (asked < 40) globalThis.bad14.push(`only ${asked} requests were looked at`);
  judge(14, "the start panel's note, and what is sent", globalThis.bad14);
  { // 15
    const bad = []; reset([], 3000);
    const page = await open(ctx, makeTrip('open', [a, b, c], START), 'open'); await page.locator('.stop-card .campground-name-link').first().click(); await page.waitForTimeout(1200);
    const where = () => page.evaluate(() => [...document.querySelectorAll('.leaflet-marker-pane > *:not(.current-location-marker)')].map((m) => m.getBoundingClientRect()).map((r) => `${Math.round(r.x)},${Math.round(r.y)}`).sort());
    const before = await where(); if (!before.length || (await read(page)).header.length) bad.push('the route came before the stop was open');
    await shown(page); await page.waitForTimeout(1000); eq(bad, 'the markers', await where(), before); eq(bad, 'miles', (await read(page)).drives.length, 3);
    await page.close(); judge(15, 'an open stop stays in view', bad);
  }
  { // 16
    const bad = []; const { driveText } = await import(pathToFileURL(resolve('src/app/core/util/trip-route.ts'))); const mi = 1609.344;
    for (const [miles, minutes, want] of [[0, 0, '0 mi · 0 min'], [0.44, 1, '0.4 mi · 1 min'], [9.94, 59.4, '9.9 mi · 59 min'], [9.96, 59.6, '10 mi · 1 h'], [10.4, 62, '10 mi · 1 h'], [142.4, 153, '142 mi · 2 h 35 min'], [100, 118, '100 mi · 2 h'], [2300.6, 2000, '2,301 mi · 33 h 20 min']]) eq(bad, `${miles} mi, ${minutes} min`, driveText(miles * mi, minutes * 60), want);
    judge(16, 'miles and times in words', bad);
  }
  judge(17, 'no console errors', errors);
} catch (e) {
  console.log(`ERROR ${e.message.split('\n')[0]} (after case ${verdicts.at(-1)?.n ?? 0})`);
  process.exitCode = 2;
} finally {
  await browser?.close(); server?.close(); cleanUp();
}
const failed = verdicts.filter((v) => v.bad.length);
for (const v of verdicts) console.log(v.bad.length ? `FAIL ${v.n} ${v.title}: ${v.bad.join('; ')}` : `PASS ${v.n} ${v.title}`);
if (!process.exitCode) { console.log(failed.length ? `TRIP ROUTE CHECK FAILED: ${failed.length} of ${verdicts.length}.` : `TRIP ROUTE CHECK PASSED: all ${verdicts.length}.`); process.exitCode = failed.length ? 1 : 0; }
