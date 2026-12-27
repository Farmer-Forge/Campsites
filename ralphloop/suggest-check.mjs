// SUGGEST CHECK — judges Task 24 (MDC design, Part C: Suggest a campground, My suggestions and the
// moderation queue) in a production build, against the local stack and the dev seed (Pat, the admin,
// the moderator and two sample Suggestions from seed-suggestions.sql). The loop's own file: workers
// never edit it.
//
//   1. Suggest it, signed in, is offered even when similar names are listed ("Not listed? Suggest it →";
//      name-search-check has the no-match case), on the screen without scrolling, and so is Send. The dialog opens with the name filled in and no pin. Send with no pin
//      shows the database's sentence about the location and keeps the dialog and its text; a click on
//      the map fills both coordinates; a website without http(s):// is refused in words; then it's
//      sent, says thanks with a link to /account, and the database holds what was typed.
//   2. The map's right-click popup has "Search from here" and "Suggest a campground here"; the second
//      opens the dialog with that spot's coordinates. Signed out it goes to /login?returnUrl=/.
//   3. Cancel and Escape close the dialog, and it opens again afterwards.
//   4. Who gets into /moderation: signed out → /login and back to it; Pat → the Finder; a suspended
//      moderator → the Finder; the moderator and the admin stay. The server answers 200 (vercel.json).
//      The header links it for the moderator and the admin only; under 1210px the admin's is on /admin instead.
//   5. The queue: pending ones oldest first, with the sender's name and never an email; the seeded
//      Amidon one lists the real Amidon as already listed, numbered on the map beside the pin; "Not
//      added" shows the reviewed one with its note and nothing to press but View.
//   6. Reject: an empty note is refused in words; with one, the row leaves the queue.
//   7. Approve: no agency is refused in words; then the edited name, moved pin, agency and description
//      are what the new campground has (source "user"), and the row leaves the queue.
//   8. Someone else reviewed it first: it says so, and the queue loads again without it.
//   9. Pat's account: the approved one is "Added" and its link opens the Finder there (first card, map
//      centred, address back to /); the rejected one is "Not added" with the note; the pending one is
//      "Pending".
//  10. The new campground's card (a USFS one): its description is plain text (a tag in it is shown, not
//      drawn) and its link says "Visit website", not recreation.gov. The name search finds it.
//  11. At 390px the dialog and an open review fit the screen and nothing scrolls sideways.
//  12. No console errors on any page above, except the refusals the cases cause on purpose.
// Exit 0 all pass, 1 a case fails, 2 the check couldn't run.
//
//   node ralphloop/suggest-check.mjs dist/campsite-finder/browser
//
// Needs the worker image (Playwright, psql), the local stack (SUPABASE_URL, SUPABASE_ANON_KEY,
// DATABASE_URL) and the dev seed. Map tiles are stubbed. It writes only rows with its own four "Zzcheck…" names,
// and removes them before it starts and when it ends; it suspends the dev moderator for one case and
// puts them back. It refuses a DATABASE_URL that isn't on this machine.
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
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… DATABASE_URL=… node suggest-check.mjs <build dir>');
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
const MOD = { email: 'moderator@campsites.test', password: 'campsites-moderator' };
const ADMIN = { email: 'admin@campsites.test', password: 'campsites-admin' };
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
const HOME = { latitude: 38.6, longitude: -92.2 }; // the middle of Missouri
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const BOX = 'input[aria-label="Find a campground by name"]';
const SEEDED = '5a3b1e00-0000-4000-8000-000000000001';
const REJECTED = '5a3b1e00-0000-4000-8000-000000000002';
const NEW = 'Zzcheck Hollow Camp';
const FIXED = 'Zzcheck Hollow Campground';
const PRIVATE = 'Zzcheck Private Camp';
const STALE = 'Zzcheck Stale Camp';
const NOTES = 'Six sites <b>by the creek</b>.';
const NOTE = 'Zzcheck: that one is private.';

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

const sql = (q) => execFileSync('psql', [DB, '-XAtq', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
// Only the names this check writes, so a leftover from a stopped run goes and nobody else's row does.
const OURS = [NEW, FIXED, PRIVATE, STALE].map((n) => `'${n}'`).join(', ');
const cleanUp = () =>
  sql(`delete from public.campground_suggestions where name in (${OURS});
       delete from public.campgrounds where id like 'user:%' and name in (${OURS});
       update public.users set suspended = false where id = (select id from auth.users where email = '${MOD.email}');`);
const addPending = (name, lat, lng) =>
  sql(`insert into public.campground_suggestions (user_id, name, location, notes)
       select id, '${name}', st_setsrid(st_point(${lng}, ${lat}), 4326)::geography, 'Check row'
         from auth.users where email = '${PAT.email}' returning id`);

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

const errors = [];
let BASE = '';
let browser = null;

async function newContext(session = null, viewport = WIDE) {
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

// A refusal by one of the Suggestion functions is a 4xx, which the browser logs: expected here.
const REFUSAL = /\/rpc\/(suggest_campground|approve_campground_suggestion|reject_campground_suggestion)/;

async function open(ctx, path, label) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !(REFUSAL.test(m.location().url) && / 40\d /.test(m.text()))) errors.push(`${label}: console ${m.text()}`);
  });
  const res = await page.goto(BASE + path, { waitUntil: 'load', timeout: 30000 });
  page.status = res.status();
  await settle(page);
  return page;
}
async function settle(page) {
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(500);
}
async function finderReady(page) {
  await page.waitForFunction(() => !!window.__map && !!document.querySelector('.rt-list-title'), null, { timeout: 30000 });
  await page.waitForFunction(() => !document.body.innerText.includes('Updating…'), null, { timeout: 30000 });
  await settle(page);
}

const where = (page) => page.evaluate(() => location.pathname + location.search);
const text = async (loc) => ((await loc.count()) ? (await loc.first().innerText()).replace(/\s+/g, ' ').trim() : null);
const dialogState = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('dialog[open]');
    if (!d) return null;
    const v = (n) => d.querySelector(`[name="${n}"]`)?.value ?? null;
    const box = d.getBoundingClientRect();
    return {
      title: d.querySelector('h2')?.textContent.trim(),
      name: v('suggestName'), lat: v('suggestLat'), lng: v('suggestLng'), website: v('suggestWebsite'), notes: v('suggestNotes'),
      alert: d.querySelector('[role="alert"]')?.textContent.trim() ?? null,
      status: d.querySelector('[role="status"]')?.textContent.replace(/\s+/g, ' ').trim() ?? null,
      link: d.querySelector('a[href="/account"]')?.textContent.trim() ?? null,
      hasFocus: d.contains(document.activeElement),
      modal: d.matches(':modal'),
      pins: d.querySelectorAll('.leaflet-marker-icon').length,
      left: box.left, right: box.right, top: box.top, bottom: box.bottom, overflow: d.scrollWidth > d.clientWidth,
      page: document.scrollingElement.scrollWidth,
    };
  });
const queue = (page) =>
  page.evaluate(() => [...document.querySelectorAll('article[data-id]')].map((a) => ({ id: a.getAttribute('data-id'), text: a.innerText.replace(/\s+/g, ' ').trim() })));

// Wholly on the screen as it is, and not covered (Playwright's own clicks scroll first, a person may not).
const inView = (page, css) =>
  page.evaluate((c) => {
    const e = document.querySelector(c);
    if (!e) return false;
    const b = e.getBoundingClientRect();
    const top = document.elementFromPoint((b.left + b.right) / 2, (b.top + b.bottom) / 2);
    return b.top >= 0 && b.bottom <= innerHeight && (top === e || e.contains(top));
  }, css);

async function suggestFromSearch(page, name) {
  await page.locator(BOX).fill('');
  // An earlier search's list may still be drawn: its link mustn't be taken for this one's.
  await page.locator('.name-suggest').waitFor({ state: 'detached', timeout: 5000 });
  await page.locator(BOX).fill(name);
  await page.locator('.name-suggest button').waitFor({ timeout: 10000 });
  const offer = { rows: await page.locator('.name-option').count(), line: await text(page.locator('.name-suggest')), inView: await inView(page, '.name-suggest button') };
  await page.locator('.name-suggest button').click();
  await page.waitForSelector('dialog[open]', { timeout: 10000 });
  await page.waitForSelector('dialog[open] .leaflet-container', { timeout: 10000 });
  await settle(page);
  return offer;
}
async function press(page, scope, label) {
  await page.locator(scope).getByRole('button', { name: label, exact: true }).click();
  await settle(page);
}
async function review(page, id) {
  await page.locator(`article[data-id="${id}"] .suggestion-head button`).click();
  await page.waitForSelector(`article[data-id="${id}"] .leaflet-container`, { timeout: 10000 });
  await settle(page);
}

const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });
const near = (a, b, tol) => Math.abs(Number(a) - Number(b)) <= tol;
let server = null;
let dirty = false;
try {
  if (sql("select to_regprocedure('public.moderation_queue(text)') is not null") !== 't') throw new Error('the stack lacks 20261226231100 (Suggestions)');
  if (sql(`select count(*) from public.campground_suggestions where id in ('${SEEDED}', '${REJECTED}')`) !== '2') throw new Error('the dev seed lacks the sample Suggestions (seed-suggestions.sql)');
  if (sql(`select status from public.campground_suggestions where id = '${SEEDED}'`) !== 'pending') throw new Error('the seeded Amidon Suggestion was reviewed: reset and reseed the stack');
  dirty = true;
  cleanUp();
  const pending = Number(sql(`select count(*) from public.campground_suggestions s join auth.users u on u.id = s.user_id where u.email = '${PAT.email}' and s.status = 'pending'`));
  if (pending > 1) throw new Error(`Pat has ${pending} pending Suggestions, which may reach the limit of 5: reset and reseed the stack`);
  const served = await serveSpa(BUILD_DIR);
  server = served.server;
  BASE = served.url;
  browser = await chromium.launch();
  const [pat, mod, admin] = [await signIn(PAT), await signIn(MOD), await signIn(ADMIN)];

  // Case 1.
  const patCtx = await newContext(pat);
  const finder = await open(patCtx, '/', 'finder');
  await finderReady(finder);
  {
    const bad = [];
    // A name with a full list of similar ones, where the link would be pushed off the screen.
    await finder.locator(BOX).fill('hollow camp');
    await finder.locator('.name-suggest button').waitFor({ timeout: 10000 });
    const full = await finder.locator('.name-option').count();
    if (full !== 10) bad.push(`"hollow camp" lists ${full} names, want 10 for this case to mean anything`);
    if (!(await inView(finder, '.name-suggest button'))) bad.push('"Suggest it" is off the screen for "hollow camp" (10 names)');
    const offer = await suggestFromSearch(finder, NEW);
    if (offer.rows === 0 || offer.line !== 'Not listed? Suggest it →') bad.push(`under ${offer.rows} similar names it offers ${JSON.stringify(offer.line)}, want rows and "Not listed? Suggest it →"`);
    if (!offer.inView) bad.push(`"Suggest it" is off the screen under ${offer.rows} names`);
    await finder.setViewportSize({ width: 1280, height: 620 });
    await finder.waitForTimeout(300);
    if (!(await inView(finder, 'dialog[open] button[type="submit"]'))) bad.push('Send is off the screen on a short laptop (620px)');
    await finder.setViewportSize(WIDE);
    const fresh = await dialogState(finder);
    if (fresh?.title !== 'Suggest a campground' || fresh.name !== NEW) bad.push(`it opened as ${JSON.stringify(fresh)}`);
    if (fresh?.lat || fresh?.lng || fresh?.pins) bad.push('it opened with a pin nobody placed');
    if (!fresh?.hasFocus || !fresh.modal) bad.push('the dialog is not modal, or the focus is not in it');
    await finder.fill('dialog [name="suggestNotes"]', NOTES);
    await press(finder, 'dialog[open]', 'Send');
    const noPin = await dialogState(finder);
    if (!noPin?.alert?.startsWith('Set the location')) bad.push(`with no pin it says ${JSON.stringify(noPin?.alert)}`);
    if (noPin?.name !== NEW || noPin?.notes !== NOTES) bad.push('a refusal lost what was typed');
    await finder.locator('dialog[open] .leaflet-container').click({ position: { x: 200, y: 100 } });
    await finder.waitForTimeout(400);
    const pinned = await dialogState(finder);
    if (!pinned?.lat || !pinned.lng || pinned.pins !== 1) bad.push(`a click on the map gave ${JSON.stringify({ lat: pinned?.lat, lng: pinned?.lng, pins: pinned?.pins })}`);
    await finder.fill('dialog [name="suggestWebsite"]', 'example.com/hollow');
    await press(finder, 'dialog[open]', 'Send');
    const badSite = await dialogState(finder);
    if (!badSite?.alert?.startsWith('The website must start with')) bad.push(`a bad website says ${JSON.stringify(badSite?.alert)}`);
    await finder.fill('dialog [name="suggestWebsite"]', 'https://example.com/hollow');
    await press(finder, 'dialog[open]', 'Send');
    const sent = await dialogState(finder);
    if (sent?.status !== "Thanks: we'll review it. You can follow it on your account page." || sent.link !== 'account page') bad.push(`after Send it says ${JSON.stringify(sent?.status)} with the link ${JSON.stringify(sent?.link)}`);
    if (!sent?.hasFocus) bad.push('after Send the focus left the dialog');
    const row = sql(`select status || '|' || website || '|' || notes || '|' || st_y(location::geometry) || '|' || st_x(location::geometry) from public.campground_suggestions where name = '${NEW}'`).split('|');
    if (row[0] !== 'pending' || row[1] !== 'https://example.com/hollow' || row[2] !== NOTES || !near(row[3], pinned?.lat, 1e-5) || !near(row[4], pinned?.lng, 1e-5)) bad.push(`the database holds ${JSON.stringify(row)}`);
    await press(finder, 'dialog[open]', 'Close');
    if (await dialogState(finder)) bad.push('Close left the dialog open');
    judge(1, 'suggest from the name search', bad);
  }

  // Cases 2 and 3.
  {
    const bad = [];
    const rightClick = async (page) => {
      await page.locator('app-campground-map .leaflet-container').click({ button: 'right', position: { x: 120, y: 200 } });
      await page.waitForSelector('.leaflet-popup-content', { timeout: 10000 });
      await page.waitForTimeout(400);
      return page.evaluate(() => ({
        coords: document.querySelector('.leaflet-popup-content div div, .leaflet-popup-content div')?.textContent.match(/-?\d+\.\d{4}/g),
        buttons: [...document.querySelectorAll('.leaflet-popup-content button')].map((b) => b.textContent),
      }));
    };
    const popup = await rightClick(finder);
    if (JSON.stringify(popup.buttons) !== '["Search from here","Suggest a campground here"]') bad.push(`the popup offers ${JSON.stringify(popup.buttons)}`);
    await finder.locator('.leaflet-popup-content button', { hasText: 'Suggest a campground here' }).click();
    await finder.waitForSelector('dialog[open] .leaflet-container', { timeout: 10000 });
    await settle(finder);
    const d = await dialogState(finder);
    if (d?.name !== '' || d.pins !== 1 || !near(d.lat, popup.coords?.[0], 1e-4) || !near(d.lng, popup.coords?.[1], 1e-4)) bad.push(`right-clicked ${JSON.stringify(popup.coords)}, the dialog has ${JSON.stringify({ name: d?.name, lat: d?.lat, lng: d?.lng, pins: d?.pins })}`);
    const bad3 = [];
    await finder.keyboard.press('Escape');
    await settle(finder);
    if (await dialogState(finder)) bad3.push('Escape left it open');
    await suggestFromSearch(finder, NEW + ' again').catch((e) => bad3.push(`it did not open again: ${e.message.split('\n')[0]}`));
    if ((await dialogState(finder))?.name !== NEW + ' again') bad3.push('it opened again with the wrong name');
    await press(finder, 'dialog[open]', 'Cancel').catch(() => bad3.push('no Cancel button'));
    if (await dialogState(finder)) bad3.push('Cancel left it open');

    const outCtx = await newContext();
    const out = await open(outCtx, '/', 'finder signed out');
    await finderReady(out);
    await rightClick(out);
    await out.locator('.leaflet-popup-content button', { hasText: 'Suggest a campground here' }).click();
    await out.waitForURL(/\/login/, { timeout: 10000 }).catch(() => {});
    if (!/^\/login\?returnUrl=(%2F|\/)$/.test(await where(out))) bad.push(`signed out it went to ${await where(out)}`);
    await outCtx.close();
    judge(2, 'suggest from the map', bad);
    judge(3, 'closing the dialog', bad3);
  }

  // Case 4.
  {
    const bad = [];
    const outCtx = await newContext();
    const out = await open(outCtx, '/moderation', 'moderation signed out');
    if (out.status !== 200) bad.push(`the server answered ${out.status} for /moderation`);
    if (!/^\/login\?returnUrl=(%2F|\/)moderation$/.test(await where(out))) bad.push(`signed out it ended on ${await where(out)}`);
    await outCtx.close();
    const patPage = await open(patCtx, '/moderation', 'moderation as Pat');
    if ((await where(patPage)) !== '/') bad.push(`Pat ended on ${await where(patPage)}`);
    if (await patPage.locator('.app-nav a[href="/moderation"]').count()) bad.push("Pat's header links Moderation");
    await patPage.close();
    sql(`update public.users set suspended = true where id = (select id from auth.users where email = '${MOD.email}')`);
    const susCtx = await newContext(mod);
    const sus = await open(susCtx, '/moderation', 'moderation suspended');
    if ((await where(sus)) !== '/') bad.push(`a suspended moderator ended on ${await where(sus)}`);
    await susCtx.close();
    sql(`update public.users set suspended = false where id = (select id from auth.users where email = '${MOD.email}')`);
    for (const [who, s, adminLink] of [['the moderator', mod, 0], ['the admin', admin, 1]]) {
      const ctx = await newContext(s);
      const page = await open(ctx, '/moderation', `moderation as ${who}`);
      if ((await where(page)) !== '/moderation' || (await text(page.locator('h1'))) !== 'Moderation') bad.push(`${who} ended on ${await where(page)}`);
      if ((await page.locator('.app-nav a[href="/moderation"]').count()) !== 1) bad.push(`${who} has no Moderation link`);
      await page.setViewportSize({ width: 1100, height: 800 });
      if ((await page.locator('.app-nav a[href="/moderation"]').isVisible()) !== !adminLink) bad.push(`at 1100px ${who}'s Moderation link is ${adminLink ? 'still there (the header wraps)' : 'gone'}`);
      if (adminLink) {
        await page.goto(BASE + '/admin');
        await settle(page);
        await page.locator('main a[href="/moderation"]').click({ timeout: 5000 }).catch(() => bad.push('the Admin page has no Moderation link'));
        await page.waitForURL(/\/moderation$/, { timeout: 5000 }).catch(() => bad.push("the Admin page's link doesn't open Moderation"));
      }
      if ((await page.locator('.app-nav a[href="/admin"]').count()) !== adminLink) bad.push(`${who}'s Admin link is wrong`);
      await ctx.close();
    }
    judge(4, 'who gets into the queue', bad);
  }

  // Cases 5 to 8, as the moderator.
  const newId = sql(`select id from public.campground_suggestions where name = '${NEW}'`);
  const rejectId = addPending(PRIVATE, 38.7, -92.4);
  const staleId = addPending(STALE, 38.8, -92.5);
  const modCtx = await newContext(mod);
  const desk = await open(modCtx, '/moderation', 'moderation');
  {
    const bad = [];
    const rows = await queue(desk);
    if (JSON.stringify(rows.map((r) => r.id)) !== JSON.stringify([SEEDED, newId, rejectId, staleId])) bad.push(`the queue is ${JSON.stringify(rows.map((r) => r.text))}`);
    if (!rows.every((r) => r.text.includes('From Pat Camper'))) bad.push('a row lacks the sender');
    await review(desk, SEEDED);
    const panel = desk.locator(`article[data-id="${SEEDED}"]`);
    const hint = await text(panel.locator('.hints li'));
    if (!/^Amidon Memorial Conservation Area \(STATE · MO, 0\.[67] miles away, name \d+% alike\)$/.test(hint ?? '')) bad.push(`the first hint reads ${JSON.stringify(hint)}`);
    const marks = await panel.locator('.trip-stop-marker').allInnerTexts();
    if (marks[0] !== '1' || marks.length !== (await panel.locator('.hints li').count())) bad.push(`the map numbers ${JSON.stringify(marks)}`);
    if ((await panel.locator('.leaflet-marker-draggable').count()) !== 1) bad.push('the map has no pin to drag');
    if ((await desk.content()).includes('@campsites.test')) bad.push('an email is in the page');
    await desk.locator('.status-filter').click();
    await desk.getByRole('option', { name: 'Not added', exact: true }).click();
    await settle(desk);
    const done = await queue(desk);
    if (JSON.stringify(done.map((r) => r.id)) !== JSON.stringify([REJECTED])) bad.push(`"Not added" lists ${JSON.stringify(done)}`);
    await review(desk, REJECTED);
    const old = desk.locator(`article[data-id="${REJECTED}"]`);
    if (!(await text(old))?.includes("Note to the sender: City parks aren't on Campsites yet")) bad.push('the reviewed one lacks its note');
    if (await old.locator('form').count()) bad.push('a reviewed one can be reviewed again');
    await desk.locator('.status-filter').click();
    await desk.getByRole('option', { name: 'Pending', exact: true }).click();
    await settle(desk);
    judge(5, 'the queue', bad);
  }
  {
    const bad = [];
    const card = `article[data-id="${rejectId}"]`;
    await review(desk, rejectId);
    await press(desk, card, 'Reject…');
    await press(desk, card, 'Reject');
    const empty = await text(desk.locator(`${card} [role="alert"]`));
    if (!empty?.startsWith('Write a note saying why')) bad.push(`an empty note says ${JSON.stringify(empty)}`);
    await desk.fill(`${card} [name="rejectNote"]`, NOTE);
    await press(desk, card, 'Reject');
    if ((await queue(desk)).some((r) => r.id === rejectId)) bad.push('it is still in the queue');
    if (sql(`select status || '|' || review_note from public.campground_suggestions where id = '${rejectId}'`) !== `rejected|${NOTE}`) bad.push('the database has it otherwise');
    judge(6, 'reject', bad);
  }
  {
    const bad = [];
    const card = `article[data-id="${newId}"]`;
    await review(desk, newId);
    if ((await desk.inputValue(`${card} [name="reviewDescription"]`)) !== NOTES) bad.push("the description doesn't start as the notes");
    await press(desk, card, 'Approve');
    const none = await text(desk.locator(`${card} [role="alert"]`));
    if (!none?.startsWith('Pick the agency')) bad.push(`with no agency it says ${JSON.stringify(none)}`);
    const before = [await desk.inputValue(`${card} [name="reviewLat"]`), await desk.inputValue(`${card} [name="reviewLng"]`)];
    await desk.locator(`${card} .leaflet-container`).click({ position: { x: 150, y: 60 } });
    await desk.waitForTimeout(400);
    const moved = [await desk.inputValue(`${card} [name="reviewLat"]`), await desk.inputValue(`${card} [name="reviewLng"]`)];
    if (moved[0] === before[0] && moved[1] === before[1]) bad.push('a click on the map did not move the pin');
    await desk.fill(`${card} [name="reviewName"]`, FIXED);
    await desk.locator(`${card} .agency-picker`).click();
    await desk.getByRole('option', { name: 'USFS: Forest Service', exact: true }).click();
    await press(desk, card, 'Approve');
    if ((await queue(desk)).some((r) => r.id === newId)) bad.push('it is still in the queue');
    const said = await text(desk.locator('.moderation > [role="status"]'));
    if (said !== `“${FIXED}” is on the map.`) bad.push(`it says ${JSON.stringify(said)}`);
    const row = sql(`select name || '|' || agency || '|' || source || '|' || description || '|' || st_y(location::geometry) || '|' || st_x(location::geometry) from public.campgrounds where id = 'user:${newId}'`).split('|');
    if (row[0] !== FIXED || row[1] !== 'USFS' || row[2] !== 'user' || row[3] !== NOTES || !near(row[4], moved[0], 1e-5) || !near(row[5], moved[1], 1e-5)) bad.push(`the campground is ${JSON.stringify(row)}, the pin was ${JSON.stringify(moved)}`);
    judge(7, 'approve', bad);
  }
  {
    const bad = [];
    const card = `article[data-id="${staleId}"]`;
    await review(desk, staleId);
    sql(`update public.campground_suggestions set status = 'rejected', review_note = 'Zzcheck', reviewed_at = now() where id = '${staleId}'`);
    await desk.locator(`${card} .agency-picker`).click();
    await desk.getByRole('option', { name: 'STATE: a state agency', exact: true }).click();
    await press(desk, card, 'Approve');
    const said = await text(desk.locator('.moderation > [role="status"]'));
    if (said !== 'That suggestion was already reviewed.') bad.push(`it says ${JSON.stringify(said)}`);
    if ((await queue(desk)).some((r) => r.id === staleId)) bad.push('the queue still lists it');
    judge(8, 'reviewed by someone else first', bad);
  }

  // Cases 9 and 10, as Pat.
  {
    const bad = [];
    const account = await open(patCtx, '/account', 'account');
    const items = await account.locator('app-my-suggestions li').allInnerTexts();
    const item = (name) => (items.find((t) => t.includes(name)) ?? '').replace(/\s+/g, ' ');
    if (!/ Added /.test(item(NEW))) bad.push(`the approved one reads ${JSON.stringify(item(NEW))}`);
    if (!/ Not added /.test(item(PRIVATE)) || !item(PRIVATE).includes(`Moderator's note: ${NOTE}`)) bad.push(`the rejected one reads ${JSON.stringify(item(PRIVATE))}`);
    if (!/ Pending /.test(item('Amidon Conservation Area'))) bad.push(`the pending one reads ${JSON.stringify(item('Amidon Conservation Area'))}`);
    await account.locator('app-my-suggestions a').first().click();
    await finderReady(account);
    const at = await account.evaluate(() => ({ first: document.querySelector('.campground-card')?.getAttribute('data-id'), center: window.__map.getCenter(), where: location.pathname + location.search }));
    const [lat, lng] = sql(`select st_y(location::geometry) || '|' || st_x(location::geometry) from public.campgrounds where id = 'user:${newId}'`).split('|');
    if (at.first !== `user:${newId}` || !near(at.center.lat, lat, 0.05) || !near(at.center.lng, lng, 0.05)) bad.push(`its link shows ${JSON.stringify(at)}, want ${lat}, ${lng}`);
    if (at.where !== '/') bad.push(`the address stayed ${at.where}`);
    judge(9, "Pat's account", bad);

    const bad10 = [];
    await account.locator(`.campground-card[data-id="user:${newId}"]`).click();
    await account.waitForSelector('.campground-detail-panel', { timeout: 10000 }).catch(() => {});
    const panel = account.locator('.campground-detail-panel');
    if ((await text(panel.locator('.description'))) !== NOTES) bad10.push(`the description reads ${JSON.stringify(await text(panel.locator('.description')))}`);
    if ((await text(panel.locator('.links a'))) !== 'Visit website') bad10.push(`its link says ${JSON.stringify(await text(panel.locator('.links a')))}`);
    await account.locator(BOX).fill(FIXED);
    await account.waitForSelector(`.name-option[data-id="user:${newId}"]`, { timeout: 10000 }).catch(() => bad10.push("the name search doesn't find it"));
    judge(10, 'the new campground', bad10);
    await account.close();
  }

  // Case 11.
  {
    const bad = [];
    const ctx = await newContext(pat, PHONE);
    const page = await open(ctx, '/', 'finder phone');
    await finderReady(page);
    await suggestFromSearch(page, NEW + ' phone');
    const d = await dialogState(page);
    if (!d || d.left < 0 || d.right > PHONE.width || d.top < 0 || d.bottom > PHONE.height || d.overflow || d.page > PHONE.width) bad.push(`the dialog spans ${JSON.stringify(d)}`);
    await ctx.close();
    const ctx2 = await newContext(mod, PHONE);
    const page2 = await open(ctx2, '/moderation', 'moderation phone');
    await review(page2, SEEDED);
    const wide = await page2.evaluate(() => {
      const main = document.querySelector('.app-main');
      const out = [...document.querySelectorAll('app-review-panel *')].filter((e) => !e.closest('.leaflet-container') && e.getBoundingClientRect().right > window.innerWidth + 1).length;
      return { page: document.documentElement.scrollWidth, main: main.scrollWidth - main.clientWidth, out };
    });
    if (wide.page > PHONE.width || wide.main > 0 || wide.out > 0) bad.push(`the review panel is too wide: ${JSON.stringify(wide)}`);
    await ctx2.close();
    judge(11, 'a phone', bad);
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
  judge(12, 'no console errors', real);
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
  console.log(`SUGGEST CHECK FAILED: ${failed} of ${verdicts.length}.`);
  process.exit(1);
}
console.log(`SUGGEST CHECK PASSED: all ${verdicts.length}.`);
