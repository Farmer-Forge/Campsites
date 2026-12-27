// HELP CHECK — judges Task 15 (spec 9, change #3: the Help page) in a production build, against
// the local stack and the dev seed. The loop's own file: workers never edit it.
//
//   1. The header's "?" (a.nav-pill.nav-help): exactly one, on every page tried (signed out at
//      1280px and 390px, the admin at 1280px), named "Help", linking to /help, at least 44px both
//      ways, and clicking it opens the Help page; as the admin the header stays one row (at most
//      100px) at 1250px and 1290px, just above the section label's 1240px breakpoint (the label goes
//      in Task 19).
//   2. The Help page: tab title "How to Use Campsites · Forge Outdoors" (Task 16), an h1 "Help", the eleven
//      sections (find, filters, states (Task 21), saved, map, suggest (Task 24), favorites, trips, account, no-longer-listed,
//      contact),
//      in that order, each with a numbered list of steps and a "Back to top" link; "Jump to a
//      question" lists exactly those eleven, in order, each linking to /help#<id>.
//   3. Jumping: the middle and the last jump links each bring their heading into view and give
//      it focus; "Back to top" brings the h1 back into view and focuses it; opening /help#saved
//      or /help#states directly shows that section.
//   4. The words match the app: every bold name on the Help page (except Allow, heart and +,
//      which aren't app labels) is, somewhere in the built app's code outside the Help page's own
//      chunk, a whole string literal that is not an aria-label, title, placeholder or alt value,
//      i.e. text a reader can see. A renamed button, or a name only screen readers get, fails.
//   5. About Us links to /help ("How to use Campsites"), and Help's email is About Us's.
//   6. At 390px the Help page doesn't scroll sideways (page or .app-main).
//   7. No console errors on any page above.
// Exit 0 all pass, 1 a case fails, 2 the check couldn't run (no build, a sign-in or a page
// failed, or only network errors in the console).
//
//   node ralphloop/help-check.mjs dist/campsite-finder/browser
//
// Needs the worker image (Playwright through NODE_PATH), the local stack (SUPABASE_URL,
// SUPABASE_ANON_KEY) and the dev seed's admin. Map tiles are stubbed.
// Written by Lisa, 2026-11-29.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { serveSpa } from './serve-spa.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const BUILD_DIR = process.argv[2];
const API = process.env.SUPABASE_URL;
const ANON = process.env.SUPABASE_ANON_KEY;
if (!BUILD_DIR || !API || !ANON) {
  console.error('usage: SUPABASE_URL=… SUPABASE_ANON_KEY=… node help-check.mjs <build dir>');
  process.exit(2);
}
if (!existsSync(join(BUILD_DIR, 'index.html'))) {
  console.log(`ERROR no build at ${BUILD_DIR}`);
  process.exit(2);
}
const BLANK_PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
  'base64',
);
const HOME = { latitude: 44.98, longitude: -93.27 };
const ADMIN = { email: 'admin@campsites.test', password: 'campsites-admin' };
const WIDE = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };
const SETTLE_MS = 700;
const KEY = `sb-${new URL(API).hostname.split('.')[0]}-auth-token`;
const SECTIONS = ['find', 'filters', 'states', 'saved', 'map', 'suggest', 'favorites', 'trips', 'account', 'no-longer-listed', 'contact'];
const TITLE = 'How to Use Campsites · Forge Outdoors';
const NOT_LABELS = new Set(['Allow', 'heart', '+']);
// The build quotes strings with ", ' or ` (template literals), so all three count.
const ATTR_BEFORE = /["'`](?:aria-label|title|placeholder|alt)["'`]\s*,\s*(?:[^,;)]*[?:]\s*)?$|\.(?:title|ariaLabel|placeholder)\s*=\s*(?:[^;]*[?:]\s*)?$/;
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Whether `label` is visible text somewhere in `code`: a whole string literal (spaces around it
// allowed, as Angular keeps them) not used as an attribute value.
function isVisibleLiteral(code, label) {
  const re = new RegExp(`(["'\`])\\s*${escapeRe(label)}\\s*\\1`, 'g');
  for (let m; (m = re.exec(code)); ) {
    if (!ATTR_BEFORE.test(code.slice(Math.max(0, m.index - 80), m.index))) return true;
  }
  return false;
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

const errors = []; // case 7

async function newContext(browser, viewport, session) {
  const ctx = await browser.newContext({ viewport, geolocation: HOME, permissions: ['geolocation'] });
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

async function open(ctx, base, path, label) {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${label}: uncaught ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`${label}: console ${m.text()}`);
  });
  await page.goto(base + path, { waitUntil: 'load', timeout: 30000 });
  await page.waitForSelector('nav.app-nav', { timeout: 30000 });
  await page.waitForLoadState('networkidle', { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(SETTLE_MS);
  return page;
}

// Runs in the page: the header's "?" link(s).
const HELP_LINKS = () =>
  [...document.querySelectorAll('nav.app-nav a.nav-help')].map((a) => {
    const r = a.getBoundingClientRect();
    return {
      href: a.getAttribute('href'),
      name: a.getAttribute('aria-label') ?? a.textContent.trim(),
      width: Math.round(r.width),
      height: Math.round(r.height),
    };
  });

// Runs in the page: the Help page's structure.
const STRUCTURE = () => {
  const h1 = document.querySelector('h1');
  const sections = [...document.querySelectorAll('section.rt-page-card')].map((s) => {
    const h = s.querySelector('h2[id]');
    return {
      id: h?.id ?? null,
      steps: s.querySelectorAll('ol.steps > li').length,
      back: [...s.querySelectorAll('a')].some((a) => a.textContent.trim() === 'Back to top' && a.getAttribute('href') === '/help#top'),
    };
  });
  const jump = [...document.querySelectorAll('nav[aria-label="Jump to a question"] a')].map((a) => a.getAttribute('href'));
  const strong = [...document.querySelectorAll('section strong')].map((s) => s.textContent.trim());
  const mail = document.querySelector('a[href^="mailto:"]')?.getAttribute('href') ?? null;
  return { title: document.title, h1: h1?.textContent.trim() ?? null, sections, jump, strong, mail };
};

// Runs in the page: whether an element is within the scrolling area's view.
const IN_VIEW = (sel) => {
  const el = document.querySelector(sel);
  const main = document.querySelector('.app-main');
  if (!el || !main) return null;
  const r = el.getBoundingClientRect();
  const v = main.getBoundingClientRect();
  return { inView: r.top >= v.top - 2 && r.top < v.bottom - 20, focused: document.activeElement === el };
};

const results = {};
let broken = null;
let server = null;
let browser = null;
try {
  const served = await serveSpa(BUILD_DIR);
  server = served.server;
  const base = served.url;
  browser = await chromium.launch();
  const admin = await signIn(ADMIN);

  // Case 1: the "?" on several pages, signed out (wide and phone) and as the admin.
  const seen = [];
  for (const [viewport, session, paths, who] of [
    [WIDE, null, ['/', '/about', '/login', '/help'], 'signed out 1280'],
    [PHONE, null, ['/', '/about'], 'signed out 390'],
    [WIDE, admin, ['/', '/trips', '/admin'], 'admin 1280'],
  ]) {
    const ctx = await newContext(browser, viewport, session);
    for (const path of paths) {
      const page = await open(ctx, base, path, `case1 ${who} ${path}`);
      seen.push({ who, path, links: await page.evaluate(HELP_LINKS) });
      await page.close();
    }
    await ctx.close();
  }
  {
    const ctx = await newContext(browser, WIDE, null);
    const page = await open(ctx, base, '/', 'case1 click');
    const link = page.locator('nav.app-nav a.nav-help');
    let landed = null;
    if ((await link.count()) === 1) {
      await link.click();
      await page.waitForURL(/\/help$/, { timeout: 15000 }).catch(() => {});
      await page.waitForTimeout(SETTLE_MS);
      landed = { url: new URL(page.url()).pathname, h1: await page.evaluate(() => document.querySelector('h1')?.textContent.trim() ?? null) };
    }
    results[1] = { seen, landed, rows: [] };
    await ctx.close();
    for (const width of [1250, 1290]) {
      const c = await newContext(browser, { width, height: 800 }, admin);
      const p = await open(c, base, '/', `case1 admin ${width}`);
      results[1].rows.push({ width, height: await p.evaluate(() => Math.round(document.querySelector('nav.app-nav').getBoundingClientRect().height)) });
      await c.close();
    }
  }

  // Cases 2–5: the Help page, signed out.
  {
    const ctx = await newContext(browser, WIDE, null);
    const page = await open(ctx, base, '/help', 'case2 help');
    results[2] = await page.evaluate(STRUCTURE);
    const jumpTo = async (id) => {
      const link = page.locator(`nav[aria-label="Jump to a question"] a[href="/help#${id}"]`);
      if ((await link.count()) !== 1) return null;
      await page.evaluate(() => document.querySelector('.app-main')?.scrollTo(0, 0));
      await link.click();
      await page.waitForTimeout(SETTLE_MS);
      return page.evaluate(IN_VIEW, `#${id}`);
    };
    const jumped = { middle: await jumpTo('saved'), last: await jumpTo(SECTIONS.at(-1)) };
    let back = null;
    const backLink = page.locator(`section:has(#${SECTIONS.at(-1)}) a[href="/help#top"]`);
    if ((await backLink.count()) === 1) {
      await backLink.click();
      await page.waitForTimeout(SETTLE_MS);
      back = await page.evaluate(IN_VIEW, 'h1');
    }
    const direct = await open(ctx, base, '/help#saved', 'case3 direct');
    await direct.waitForTimeout(SETTLE_MS);
    jumped.direct = await direct.evaluate(IN_VIEW, '#saved');
    const states = await open(ctx, base, '/help#states', 'case3 direct states');
    await states.waitForTimeout(SETTLE_MS);
    jumped.directStates = await states.evaluate(IN_VIEW, '#states');
    results[3] = { jumped, back };
    const about = await open(ctx, base, '/about', 'case5 about');
    results[5] = await about.evaluate(() => ({
      link: [...document.querySelectorAll('a[href="/help"]')].map((a) => a.textContent.trim()),
      mail: document.querySelector('a[href^="mailto:"]')?.getAttribute('href') ?? null,
    }));
    await ctx.close();
  }

  // Case 4: the built code, without the Help page's own chunk.
  {
    const files = readdirSync(BUILD_DIR).filter((f) => f.endsWith('.js'));
    const texts = files.map((f) => ({ f, t: readFileSync(join(BUILD_DIR, f), 'utf8') }));
    const helpChunks = texts.filter((x) => x.t.includes('Jump to a question')).map((x) => x.f);
    const app = texts.filter((x) => !helpChunks.includes(x.f)).map((x) => x.t).join('\n');
    const labels = [...new Set((results[2]?.strong ?? []).filter((s) => !NOT_LABELS.has(s)))];
    results[4] = { helpChunks, missing: labels.filter((l) => !isVisibleLiteral(app, l)), count: labels.length };
  }

  // Case 6: phone width.
  {
    const ctx = await newContext(browser, PHONE, null);
    const page = await open(ctx, base, '/help', 'case6 phone');
    results[6] = await page.evaluate(() => {
      const main = document.querySelector('.app-main');
      return {
        page: document.documentElement.scrollWidth > window.innerWidth,
        main: main ? main.scrollWidth > main.clientWidth : null,
      };
    });
    await ctx.close();
  }
} catch (err) {
  broken = err;
} finally {
  await browser?.close();
  server?.close();
}

if (broken) {
  console.log(`ERROR ${broken.message}`);
  process.exit(2);
}

const verdicts = [];
const judge = (n, title, bad) => verdicts.push({ n, title, bad });

{
  const { seen, landed } = results[1];
  const bad = [];
  for (const s of seen) {
    if (s.links.length !== 1) bad.push(`${s.who} ${s.path}: ${s.links.length} "?" links`);
    else {
      const l = s.links[0];
      if (l.href !== '/help' || l.name !== 'Help') bad.push(`${s.who} ${s.path}: ${JSON.stringify(l)}`);
      if (l.width < 44 || l.height < 44) bad.push(`${s.who} ${s.path}: "?" is ${l.width}x${l.height}`);
    }
  }
  if (!landed || landed.url !== '/help' || landed.h1 !== 'Help') bad.push(`clicking "?" gave ${JSON.stringify(landed)}`);
  for (const r of results[1].rows) if (!(r.height <= 100)) bad.push(`as the admin at ${r.width}px the header is ${r.height}px tall (wrapped)`);
  judge(1, 'header Help link', bad);
}
{
  const r = results[2];
  const bad = [];
  if (r.title !== TITLE) bad.push(`title ${JSON.stringify(r.title)}`);
  if (r.h1 !== 'Help') bad.push(`h1 ${JSON.stringify(r.h1)}`);
  const ids = r.sections.map((s) => s.id);
  if (JSON.stringify(ids) !== JSON.stringify(SECTIONS)) bad.push(`sections ${JSON.stringify(ids)}`);
  for (const s of r.sections) {
    if (s.steps < 1) bad.push(`section ${s.id} has no numbered steps`);
    if (!s.back) bad.push(`section ${s.id} has no Back to top`);
  }
  if (JSON.stringify(r.jump) !== JSON.stringify(SECTIONS.map((s) => `/help#${s}`))) bad.push(`jump list ${JSON.stringify(r.jump)}`);
  judge(2, 'Help page structure', bad);
}
{
  const { jumped, back } = results[3];
  const bad = [];
  for (const k of ['middle', 'last']) if (!jumped?.[k]?.inView || !jumped?.[k]?.focused) bad.push(`jumping to the ${k} section: ${JSON.stringify(jumped?.[k])}`);
  if (!back?.inView || !back?.focused) bad.push(`Back to top: ${JSON.stringify(back)}`);
  if (!jumped?.direct?.inView) bad.push(`opening /help#saved: ${JSON.stringify(jumped?.direct)}`);
  if (!jumped?.directStates?.inView) bad.push(`opening /help#states: ${JSON.stringify(jumped?.directStates)}`);
  judge(3, 'jump links', bad);
}
{
  const r = results[4];
  const bad = [];
  if (r.helpChunks.length === 0) bad.push('no built chunk holds the Help page ("Jump to a question")');
  if (r.count < 25) bad.push(`only ${r.count} bold names on the Help page (expected the how-tos' labels)`);
  if (r.missing.length > 0) bad.push(`bold names that aren't visible text in the app: ${JSON.stringify(r.missing)}`);
  judge(4, 'words match the app', bad);
}
{
  const r = results[5];
  const bad = [];
  if (!r.link.includes('How to use Campsites')) bad.push(`About Us links to /help: ${JSON.stringify(r.link)}`);
  if (!results[2].mail || results[2].mail !== r.mail) bad.push(`Help's email ${JSON.stringify(results[2].mail)} vs About Us's ${JSON.stringify(r.mail)}`);
  judge(5, 'About Us link and email', bad);
}
{
  const r = results[6];
  judge(6, 'no sideways scroll at 390px', !r.page && r.main === false ? [] : [`sideways scroll ${JSON.stringify(r)}`]);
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
  console.log(`HELP CHECK FAILED: ${failed} of ${verdicts.length}.`);
  process.exit(1);
}
console.log(`HELP CHECK PASSED: all ${verdicts.length}.`);
