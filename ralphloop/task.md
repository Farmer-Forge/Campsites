# Campsite Finder V1.1 Implementation Plan

> **For the loop:** `ralphloop/doloop.sh` (or `ralphloop/chain.sh`) works through this file task by task, one worker call per unchecked `- [ ]` step, one PR per task. Task 1 is manual infrastructure and stays checked. Tasks 2–9 build the app. Task 10 (added 2026-11-14) fixes bug 5 in the built app. Task 11 (added 2026-11-16) rebrands the shell as Forge Outdoors · Campsites (spec 2, change #6). Task 12 (added 2026-11-21) adds a switch to maximize or reduce the map (spec 3, change #13). Task 13 (added 2026-11-26) shows state-run and retired campgrounds (spec 3, change #14), on top of the hand-written database change `0025`–`0026`. Task 14 (added 2026-11-27) adds saved filters and the Park option "Not in a national park" (spec 3, change #15), on top of the hand-written `0028`. Task 15 (added 2026-11-29) adds a Help page and the header "?" (spec 2 change #7, spec 9 Help). Tasks 16–18 (added 2026-12-05) make the public pages findable by search engines (the SEO launch design): prerendering and search tags (16); the home intro, a calmer location prompt, About's story, `robots.txt` and `sitemap.xml` (17); and a page for each state (18). Task 19 (added 2026-12-07) makes the header say "Campsites" once (spec 2, change #8); it runs right after Task 16, so the order is 16, 19, 17, 18 (Shawn, 2026-12-08). Task 20 (added 2026-12-15) brings Missouri's conservation areas into the app's words, credits and directions (the MDC design, Part A), on top of the hand-written `0029`–`0030`. Task 21 (added 2026-12-15) links the Finder to the state pages: Browse by state, a page at `/campgrounds` and a Help section. Task 22 (added 2026-12-18) says that deleting the account deletes the Forge Outdoors account, adds the state pages' missing label spaces, and starts MILES FROM ME at 250.
>
> **Specs (binding, approved by Shawn or, since 2026-12-12, by the Codex gate):** read the one a task names before its first step.
> - `docs/superpowers/specs/2026-10-24-schema-contract-design.md` (spec 1: the database you build on, unchanged);
> - `2026-10-24-app-shell-design.md` (2);
> - `2026-10-25-finder-design.md` (3);
> - `2026-10-25-auth-design.md` (4);
> - `2026-10-25-account-design.md` (5);
> - `2026-10-25-favorites-trips-design.md` (6, 7);
> - `2026-10-25-admin-about-design.md` (8, 9);
> - `2026-11-30-seo-launch-design.md` (the SEO launch design: Tasks 16–18);
> - `2026-12-13-mdc-name-search-suggestions-design.md` (the MDC design: Part A is Task 20; Parts B and C aren't planned yet);
> - `2026-12-15-browse-by-state-design.md` (Browse by state: Task 21);
> - `2026-12-18-small-update-design.md` (the account deletion wording, state-page spaces and Miles starting at 250: Task 22).
>
> **Each spec's "Changes from V1" section wins over its V1 description.** Every UI step follows `docs/superpowers/style-task.md` (worker prompt rule 8).

**Goal:** Campsite Finder V1.1. It's V1's Angular + PrimeNG + Supabase app rebuilt from specs, with the same look and behavior, plus the security fixes and behavior changes the specs list. It runs against the local Supabase stack on Ralph and is reviewed at http://192.168.1.188:4200.

**Architecture:** An Angular 22 standalone SPA talking directly to Supabase (Postgres + Auth + RLS, plus six edge functions) through `@supabase/supabase-js`, with no app server.
- **Root-provided services** in `src/app/core/services/` hold the session and per-user state as signals.
- **Pages** live in `src/app/features/<feature>/`, and shared pieces in `src/app/shared/ui/`.
- **The database is fixed** (spec 1): this plan never writes SQL migrations.
- **Since Task 16 the production build prerenders the public pages** (`/`, `/about`, `/help`, and from Task 18 the 51 state pages) to HTML with `@angular/ssr` (`outputMode: "static"`). There's still no app server: every other page is client-only, served from the build's `index.csr.html` by `vercel.json`'s routes.

**Tech Stack:** Angular 22.x (standalone, signals, `@if`/`@for`), PrimeNG 22 (Aura), `@angular/cdk` 22 (a PrimeNG peer), Leaflet 1.9 + `@bluehalo/ngx-leaflet` 22 + markercluster, `@supabase/supabase-js` ^2.112.3, TypeScript ~6.0, `angular-eslint`, Prettier.

## Global Constraints

Every task's requirements implicitly include this section.

**Never**
- **Never edit `supabase/migrations/`, `supabase/functions/`, `supabase/tests/` or `deno.lock`,** and never run DDL against the database (worker prompt rule 4). If a step seems to need a schema or edge-function change, write a `BLOCKED:` line (rule 6).
- **Never commit `src/environments/environment.local.ts`.** Never put a URL or key in `src/environments/environment.ts`.
- **No `*.spec.ts` files, no test runner, no `ng test`.** Unit tests are dropped (Shawn, 2026-10-19).
- **Never serve the app on port 4200**; the review app owns it. Use `--port 4201`.

**Every step's checks** (run them before ticking the box, worker prompt rule 7):
- `npx ng lint`: no errors (from Task 2, Step 3 onward);
- `npx ng build --configuration production,local`: succeeds, with no budget errors (from Task 2, Step 2 onward). Since Task 16 a plain `npx ng build` fails ("supabaseUrl is required": prerendering makes a Supabase client, and the committed `environment.ts` is empty), so always pass the configuration.
- Steps that change UI also run `style-task.md`'s self-check.

**Local settings.** Before running `ng serve`, write the gitignored local environment from the worker's own variables:
```bash
mkdir -p src/environments && printf "export const environment = {\n  production: false,\n  supabaseUrl: '%s',\n  supabaseAnonKey: '%s',\n};\n" "$SUPABASE_URL" "$SUPABASE_ANON_KEY" > src/environments/environment.local.ts
```

**Data**
- Use only the tables, RPCs and edge functions in spec 1, with exactly those names.
- Local data comes from the seed. The dev logins:

  | Account | Password | Who |
  |---|---|---|
  | `admin@campsites.test` | `campsites-admin` | admin |
  | `pat@campsites.test` | `campsites-pat` | camper with favorites and a trip |
  | `sam@campsites.test` | `campsites-sam` | suspended |
- Reach the database only with `psql "$DATABASE_URL"`, for reads.

**Styles**
- **Copy each "verbatim" style block exactly as given.** That's how V1.1 matches V1's look.
- **New elements the specs add use existing `rt-*` classes.** If one truly needs a new class, add it to `src/styles.scss` and `docs/superpowers/Design.md` in the same step.

**Code shape**
- Standalone components with `inject()`, signals for state, and the new control flow.
- One root-provided service per concern.
- Component prefix `app`; files are `name.component.ts` / `.html`, with styles as each step says.

**Commits:** each task's last step is "Commit". The loop has already checkpointed the step commits, so follow worker prompt rule 11.

**QC lists:** each task ends with a **"QC (for Shawn, in the browser)"** list of plain bullets. `chain.sh` collects them into the end-of-run checklist.

## Review Focus

1. **A page that breaks in Node or draws twice in the browser** (Task 16). Prerendering runs every public page's code with no `window`; the Supabase client, the Finder's start and the map are guarded. `seo-check` case 2 requires the prerendered pages, and case 3 one header and one h1 after the browser takes over.
2. **Deep links that break on Vercel** (Task 16). `vercel.json` now serves files first, the client-only pages from `index.csr.html` with a 200, and anything else with a 404. `serve-spa.mjs` reads the same routes, so case 2 judges what Vercel will do; the Vercel preview is still checked by hand before the merge (QC).
3. **Search tags that linger or go missing** (Task 16). Leaving a public page must drop its description, canonical and share tags and add `noindex`. Case 1 reads the raw tags; case 3 moves between pages in the browser.
4. **A calm prompt that hides a real error** (Task 17). Only a denied location (`LocationDeniedError`, code 1) is drawn calmly; a timeout or an unavailable position stays an error, and so does a search that fails after a denial (`locationDenied` is cleared when each search starts). Case 5.
5. **State counts that don't match the Finder** (Task 18). Case 11 takes each state's rows from `nearest_campgrounds` itself, so 0,0 and retired rows match the app.
6. **A state page that ships empty** (Task 18). A prerender that can't load a state's rows throws, which fails the build; the browser shows a message instead. Case 10 requires all 51 pages.
7. **Breaking Tasks 10–15, or other pages** (Tasks 16–18 and Tasks 20–22). Each Verify step reruns `header-check.mjs`, `help-check.mjs`, `saved-check.mjs`, `state-check.mjs`, `map-check.mjs` and `scroll-check.mjs`, plus `app-check.sh`.
8. **A header that says "Campsites" twice, or "Finder"** (Task 19). `seo-check` case 21 reads the header's visible words at four widths, signed out and in; `help-check` case 4 keeps Help's bold names real labels.
9. **Touching more than the task's files** (Tasks 16–22), `vercel.json` beyond Task 16's exact content, or `package.json` by hand. Each Verify step's whole-tree `git diff` must list exactly the task's files.
10. **A campground credited to the wrong source, or directions that don't direct** (Task 20). `STATE` rows come from OpenStreetMap and MDC; the credits go by row id, and an MDC row's map link must never reach a Directions button. `seo-check` case 14 requires the OpenStreetMap credit exactly where an `osm:` row is listed, case 23 the same for MDC (the seed has a User-added `STATE` row in Rhode Island that must get neither; it can't tell a hard-coded Missouri from the row rule, because MDC's data is all in Missouri), and case 24 compares every row's Directions link on all 51 state pages, plus Amidon's card in the Finder.
11. **A link nobody can find, or one that crowds the Finder** (Task 21). `seo-check` case 26 requires exactly one visible link at every second width from 320 to 1920px, on the first screen (beside "Change location" above 900px; on its own line above the map at 900px and below), with the filter bar no taller and the map at most 20px lower; case 25 requires `/campgrounds` to hold the home page's 51 links; case 27 walks to a state and back, and requires a page opened from the bottom of the last one to open at its top (`app.ts`; not for an address with a `#section`). With the map maximized above 900px the link is hidden with the rest of the results side, by design. `/campgrounds` is both a page and a folder of pages: only the Vercel preview proves how Vercel serves it (QC, by Lisa).
12. **Copy that promises the wrong thing, or a check that deletes an account** (Task 22). `seo-check` case 29 reads the confirmation's visible text exactly, and fails if anything calls `delete-account` (it presses **Cancel**); case 30 reads Help's sentence in the raw page; case 28 requires the space after both labels on all 51 state pages, raw and on screen. **And a Miles default that cuts off results it promised:** case 31 checks 250 on a first visit and after **Reset filters**, **All** after choosing it, after a reload and after a WHERE or PARK pick, and a distance kept when WHERE widens again; case 17 keeps "Open <state> in the finder" at no limit.

Task 15's review focus (Help) is in this file's history (PR #63). Task 14's review focus (saved filters) is in this file's history (PR #62). Task 11's review focus (the header) is in this file's history (PR #50).

---

## Task 1: Local Supabase stack on Ralph (by hand)

Done by Shawn and Claude in interactive sessions (2026-10-23 to 2026-10-25). The loop never runs this task.

- [x] **Step 1: Start the stack.** `supabase start` in `~/projects/Campsites` on Ralph, from migrations `0001–0024` (`0022` added 2026-11-14, spec 1 **Fixes** #10; `0023`–`0024` added 2026-11-15, **Fixes** #11), on ports 54320–54329.
- [x] **Step 2: Write the secrets file.** `~/.secrets/campsites-supabase.env` (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_JWT_SECRET`, `DATABASE_URL`).
- [x] **Step 3: Seed.** `./ralphloop/seed-dev.sh`: the dev admin, 4,900 campgrounds and 117 parks from the production backup, and the sample users Pat and Sam.
- [x] **Step 4: Local auth URLs.** `supabase/config.toml` points `site_url` and the reset redirect URLs at the review app (`http://192.168.1.188:4200`) and worker steps (`http://127.0.0.1:4201`).

---

## Task 2: Scaffold and app shell (spec 2), plus the About page (spec 9)

Read spec 2 in full, including **Changes from V1**, and spec 9's About section.

**Files:**
- Create: `package.json`, `package-lock.json`, `angular.json`, `tsconfig.json`, `tsconfig.app.json`, `.editorconfig`, `eslint.config.js`, `.prettierrc`
- Modify: `.gitignore` (keep every existing line; add Angular's)
- Create: `src/index.html`, `src/main.ts`, `src/styles.scss`. Keep `public/favicon.svg`, which is already in the repo (spec 2, **Decided**).
- Create: `src/environments/environment.ts`
- Create: `src/app/app.ts`, `app.html`, `app.scss`, `app.config.ts`, `app.routes.ts`
- Create: `src/app/core/services/supabase.service.ts`, `user.service.ts`
- Create: `src/app/core/models/user.model.ts`
- Create: `src/app/core/guards/auth.guard.ts`, `admin.guard.ts`
- Create: `src/app/features/not-found/not-found.component.ts`
- Create: `src/app/features/about/about.component.ts`, `.html`, `.scss`
- Create: `src/app/features/placeholder/placeholder.component.ts` (temporary; later tasks replace each route that uses it)

**Interfaces (later tasks rely on these exact names):**
- `SupabaseService` (root):
  - `client: SupabaseClient`;
  - `session: Signal<Session | null>`;
  - `ready: Promise<void>`, resolved once the startup `getSession()` returns;
  - `isAuthenticated: boolean` (getter);
  - `onSignOut(reset: () => void): void`, which registers a per-user reset;
  - `signOut(): Promise<void>`, which calls `client.auth.signOut()` and then runs every registered reset.

  The resets also run on an `onAuthStateChange` `SIGNED_OUT` event. A reset must be safe to run twice.
- `UserService` (root):
  - `profile: Signal<UserProfile | null>`, where `UserProfile` is `{ id: string; displayName: string; role: 'user' | 'moderator' | 'admin' }`;
  - `loadProfile(): Promise<void>`, which reads the user's own `users` row (`id, display_name, role`) and sets `null` when signed out;
  - it registers `onSignOut(() => profile.set(null))`.

  It does **not** read or write `theme`. Task 4 adds the account methods.
- `authGuard`, `adminGuard`: functional `CanActivateFn`s. Both `await inject(SupabaseService).ready` first.
- `PlaceholderComponent` (`app-placeholder`): shows "Coming soon" in `rt-content`. It's only for routes whose pages aren't built yet.

- [x] **Step 1: Generate the workspace and bring it into the repo.**
  ```bash
  cd /tmp && rm -rf scaffold && mkdir scaffold && cd scaffold
  npx --yes @angular/cli@22 new campsite-finder --skip-git --skip-tests --style=scss --ssr=false --routing --defaults --interactive=false
  ```
  - **Copy into the repo root:** `angular.json`, `package.json`, `tsconfig.json`, `tsconfig.app.json`, `.editorconfig`, `public/` and `src/`, all from `/tmp/scaffold/campsite-finder/`.
  - **Don't copy:** `README.md`, `.gitignore` or `node_modules`.
  - **Then `.gitignore`:** add Angular's entries to the repo's `.gitignore`, keeping every line already in it.
  - **Then the test tooling:** remove any test target, `tsconfig.spec.json` and test dependency the generator added. There are no tests in this project.
  - **Verify:** `git status --short` shows only the files listed above plus `.gitignore`; nothing under `supabase/` or `ralphloop/` changed.
- [x] **Step 2: Install the dependencies.**
  - **Runtime:** `npm install primeng@^22.0.0 @primeuix/themes@^3.0.0 primeicons@^8.0.0 @supabase/supabase-js@^2.112.3 leaflet@^1.9.4 leaflet.markercluster@^1.5.3 @bluehalo/ngx-leaflet@^22.0.0 @bluehalo/ngx-leaflet-markercluster@^22.0.0 @angular/animations@^22 @angular/cdk@^22`
  - **Dev:** `npm install -D @types/leaflet@^1.9.22 @types/leaflet.markercluster@^1.5.6 prettier@^3.8.1`
  - **Verify:**
    - `npx ng build` succeeds;
    - every `@angular/*` package in `package.json` has the same major version (22).
- [x] **Step 3: Add lint.**
  - Run `npx ng add angular-eslint --skip-confirmation`.
  - Add a `.prettierrc` with `{ "singleQuote": true, "printWidth": 120 }`.
  - Add npm scripts: `"lint": "ng lint"` and `"build": "ng build"`. Keep `start` / `ng`.
  - **Verify:** `npx ng lint` reports no errors.
- [x] **Step 4: Configure `angular.json`** (spec 2, **Project setup**):
  - project name `campsite-finder`, prefix `app`, SCSS;
  - `assets`: `{ "glob": "**/*", "input": "public" }` and `{ "glob": "*.png", "input": "node_modules/leaflet/dist/images", "output": "/" }`;
  - `styles`, in this order: `node_modules/leaflet/dist/leaflet.css`, `node_modules/leaflet.markercluster/dist/MarkerCluster.css`, `node_modules/leaflet.markercluster/dist/MarkerCluster.Default.css`, `src/styles.scss`;
  - production budgets: `initial` 500kB warning / 1MB error; `anyComponentStyle` 4kB warning / 8kB error;
  - `development`: `fileReplacements` `src/environments/environment.ts` → `src/environments/environment.local.ts`; `optimization: false`; `sourceMap: true`;
  - `build` defaults to `production`, `serve` to `development`.
- [x] **Step 5: Write the environments.**
  - `src/environments/environment.ts`, exactly:
    ```ts
    export const environment = { production: true, supabaseUrl: '', supabaseAnonKey: '' };
    ```
  - Write `environment.local.ts` with the Global Constraints command.
  - **Verify:**
    - `git status --short` doesn't list `environment.local.ts`;
    - `git check-ignore src/environments/environment.local.ts` prints the path.
- [x] **Step 6: Write `src/index.html`.**
  - `lang="en"`, `<meta charset="utf-8">`, `<title>Campsite Finder</title>`, `<base href="/">`, the viewport meta, and `<link rel="icon" type="image/svg+xml" href="favicon.svg">` (the Farmer-Forge icon, `public/favicon.svg`, already in the repo; no `favicon.ico`);
  - preconnects to `https://fonts.googleapis.com` and `https://fonts.gstatic.com` (crossorigin);
  - the stylesheet `https://fonts.googleapis.com/css2?family=Yellowtail&family=Alfa+Slab+One&family=Work+Sans:wght@400;500;600;700&display=swap`;
  - `<body><app-root></app-root></body>`.
- [x] **Step 7: Write `src/styles.scss`, verbatim** (V1's global stylesheet; it imports `primeicons`):
  ```scss
@import "primeicons/primeicons.css";

/* '50s road-trip design tokens — see docs/design/Campsite01/README.md */
:root {
  --rt-paper: #f3e9d2;
  --rt-card: #fbf4e4;
  --rt-cream: #fff6e3;
  --rt-ink: #2b2522;
  --rt-teal: #2f8f8a;
  --rt-cherry: #c63a2f;
  --rt-cherry-dark: #9e2a21;
  --rt-mustard: #e8a93a;
  --rt-mustard-dark: #d4952a;
  --rt-sand: #e7dcc2;

  --rt-script: 'Yellowtail', cursive;
  --rt-display: 'Alfa Slab One', serif;
  --rt-body: 'Work Sans', system-ui, sans-serif;
}

html,
body {
  margin: 0;
  height: 100%;
}

body {
  background: var(--rt-paper);
  color: var(--rt-ink);
  font-family: var(--rt-body);
  font-size: 15px;
  line-height: 1.5;
}

a {
  color: var(--rt-cherry);
}

a:hover {
  color: var(--rt-cherry-dark);
}

:focus-visible {
  outline: 3px solid var(--rt-mustard);
  outline-offset: 2px;
}

.leaflet-container {
  font: inherit;
}

/* ---------- Type ---------- */

.rt-title {
  margin: 0;
  font-family: var(--rt-display);
  font-weight: 400;
  font-size: 40px;
  line-height: 1;
  color: var(--rt-cherry);
}

.rt-list-title {
  margin: 0;
  font-family: var(--rt-display);
  font-weight: 400;
  font-size: 30px;
  line-height: 1.1;
  color: var(--rt-cherry);
}

.rt-heading {
  margin: 0;
  font-family: var(--rt-display);
  font-weight: 400;
  font-size: 18px;
}

.rt-label {
  font-family: var(--rt-display);
  font-size: 14px;
  letter-spacing: 0.04em;
}

.rt-notice {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--rt-teal);
}

.rt-error {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--rt-cherry);
}

/* ---------- Buttons ---------- */

.rt-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  font: inherit;
  font-weight: 700;
  font-size: 14px;
  line-height: 1.3;
  padding: 8px 18px;
  border-radius: 999px;
  border: 2px solid var(--rt-ink);
  background: var(--rt-cream);
  color: var(--rt-ink);
  cursor: pointer;
  text-decoration: none;
  white-space: nowrap;
  transition: background-color 0.1s;

  &:hover {
    color: var(--rt-ink);
    background: #f0e5cc;
  }

  &:active:not(:disabled) {
    transform: translate(2px, 2px);
    box-shadow: none;
  }

  &:disabled {
    opacity: 0.45;
    cursor: default;
  }
}

.rt-btn--shadow {
  box-shadow: 2px 2px 0 var(--rt-ink);
}

.rt-btn--sm {
  font-size: 13px;
  padding: 6px 14px;
}

.rt-btn--cherry {
  background: var(--rt-cherry);
  color: var(--rt-cream);

  &:hover:not(:disabled) {
    background: var(--rt-cherry-dark);
    color: var(--rt-cream);
  }
}

.rt-btn--mustard {
  background: var(--rt-mustard);
  color: var(--rt-ink);

  &:hover:not(:disabled) {
    background: var(--rt-mustard-dark);
  }
}

.rt-btn--danger-outline {
  border-color: var(--rt-cherry);
  background: transparent;
  color: var(--rt-cherry);

  &:hover:not(:disabled) {
    background: rgba(198, 58, 47, 0.08);
    color: var(--rt-cherry-dark);
  }
}

/* Borderless text buttons (admin row actions, location controls) */
.rt-text-btn {
  font: inherit;
  font-weight: 700;
  font-size: 13px;
  border: none;
  background: none;
  padding: 0;
  cursor: pointer;
  color: var(--rt-ink);

  &:hover {
    text-decoration: underline;
  }
}

.rt-text-btn--teal {
  color: var(--rt-teal);
}

.rt-text-btn--cherry {
  color: var(--rt-cherry);
}

/* 40px round icon buttons (favorite heart, add-to-trip plus) */
.rt-icon-btn {
  width: 40px;
  height: 40px;
  flex: none;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 0;
  border: 2px solid var(--rt-ink);
  border-radius: 50%;
  background: var(--rt-cream);
  color: var(--rt-ink);
  cursor: pointer;

  &:hover {
    background: #f0e5cc;
  }

  &.is-active {
    background: var(--rt-ink);
    color: var(--rt-cream);
  }
}

/* ---------- Inputs ---------- */

.rt-input {
  min-width: 0;
  box-sizing: border-box;
  font: inherit;
  font-size: 15px;
  padding: 9px 14px;
  border: 2px solid var(--rt-ink);
  border-radius: 10px;
  background: var(--rt-cream);
  color: var(--rt-ink);

  &::placeholder {
    color: rgba(43, 37, 34, 0.55);
  }
}

.rt-input--sm {
  font-size: 14px;
  padding: 7px 12px;
}

select.rt-input {
  font-size: 14px;
  font-weight: 600;
}

/* ---------- Cards & panels ---------- */

.rt-page-card {
  border: 3px solid var(--rt-ink);
  border-radius: 16px;
  background: var(--rt-card);
  box-shadow: 5px 5px 0 var(--rt-ink);
  padding: 20px 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.rt-message {
  border: 2px solid var(--rt-ink);
  border-radius: 14px;
  background: var(--rt-cream);
  padding: 12px 16px;
  font-size: 15px;
}

.rt-message--error {
  border-color: var(--rt-cherry);
  color: var(--rt-cherry);
  font-weight: 600;
}

.rt-dashed-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 14px;
  border: 2px dashed var(--rt-ink);
  border-radius: 14px;
  background: var(--rt-cream);
}

.rt-tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
}

.rt-tag--teal {
  background: var(--rt-teal);
  color: var(--rt-cream);
}

.rt-tag--outline {
  border: 1.5px solid var(--rt-ink);
}

/* ---------- Page scaffolds ---------- */

/* Scrolling content page (Trips, Account, Admin) */
.rt-content {
  padding: 40px 32px;
  box-sizing: border-box;
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 24px;
}

/* Map + list page (Finder body, Favorites, Trip detail) */
.rt-map-layout {
  flex: 1;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(380px, 500px);
  gap: 24px;
  padding: 24px 32px 32px;
  box-sizing: border-box;
}

.rt-map-frame {
  border: 4px solid var(--rt-ink);
  border-radius: 18px;
  overflow: hidden;
  box-shadow: 6px 6px 0 var(--rt-ink);
  min-height: 0;
}

.rt-side {
  display: flex;
  flex-direction: column;
  min-height: 0;
  gap: 14px;
}

.rt-scroll-list {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 2px 8px 8px 2px;
}

@media (max-width: 900px) {
  .rt-map-layout {
    flex: none;
    grid-template-columns: minmax(0, 1fr);
    padding: 16px;
  }

  .rt-map-frame {
    height: 45vh;
  }

  .rt-scroll-list {
    overflow: visible;
  }

  .rt-content {
    padding: 24px 16px;
  }
}

/* ---------- Data tables (admin) ---------- */

.rt-table-card {
  border: 3px solid var(--rt-ink);
  border-radius: 16px;
  background: var(--rt-card);
  overflow: auto;
}

.rt-table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;

  th {
    background: var(--rt-ink);
    color: var(--rt-cream);
    font-size: 12px;
    font-weight: 700;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    text-align: left;
    padding: 12px 18px;
  }

  td {
    padding: 12px 18px;
    border-top: 2px dashed var(--rt-ink);
    vertical-align: middle;
  }

  tfoot td {
    border-top: 3px solid var(--rt-ink);
    background: var(--rt-cream);
  }

  .rt-input {
    width: 100%;
    font-size: 14px;
    padding: 7px 10px;
    border-radius: 8px;
    background: var(--rt-card);
  }
}

.rt-row-actions {
  display: flex;
  gap: 12px;
  align-items: center;
  white-space: nowrap;
}

/* ---------- PrimeNG restyles (multiselect, select, autocomplete) ---------- */

.p-multiselect,
.p-select,
.p-autocomplete .p-autocomplete-input {
  font-family: var(--rt-body);
  border: 2px solid var(--rt-ink) !important;
  border-radius: 10px !important;
  background: var(--rt-cream) !important;
  color: var(--rt-ink);
  box-shadow: none !important;
}

.p-multiselect-label,
.p-select-label {
  color: var(--rt-ink) !important;
  font-size: 14px;
  font-weight: 600;
  padding: 6px 4px 6px 14px !important;
}

.p-multiselect-label.p-placeholder,
.p-select-label.p-placeholder {
  color: var(--rt-ink) !important;
}

.p-multiselect-dropdown,
.p-select-dropdown {
  color: var(--rt-ink) !important;
}

.p-autocomplete .p-autocomplete-input {
  font-size: 15px;
  padding: 9px 14px;
}

.p-multiselect-overlay,
.p-select-overlay,
.p-autocomplete-overlay {
  border: 2px solid var(--rt-ink) !important;
  border-radius: 10px !important;
  background: var(--rt-cream) !important;
  box-shadow: 3px 3px 0 var(--rt-ink) !important;
  font-family: var(--rt-body);
}

.p-multiselect-option.p-multiselect-option-selected,
.p-select-option.p-select-option-selected {
  background: var(--rt-sand) !important;
  color: var(--rt-ink) !important;
}

.p-checkbox-checked .p-checkbox-box {
  background: var(--rt-teal) !important;
  border-color: var(--rt-teal) !important;
}

/* ---------- Leaflet ---------- */

.trip-stop-marker {
  background: var(--rt-cherry);
  color: var(--rt-cream);
  border: 2px solid var(--rt-ink);
  box-sizing: border-box;
  border-radius: 50%;
  width: 28px;
  height: 28px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 0.85rem;
}

.view-details-button {
  display: block;
  margin: 0.35rem 0;
  padding: 0;
  border: none;
  background: none;
  color: #2563eb;
  font-weight: 600;
  cursor: pointer;
}

.view-details-button:hover {
  text-decoration: underline;
}

.current-location-marker {
  background: #2563eb;
  border: 3px solid #fff;
  border-radius: 50%;
  width: 16px;
  height: 16px;
  box-shadow: 0 0 0 2px rgba(37, 99, 235, 0.4);
}
  ```
- [x] **Step 8: Write the core services and model** (Interfaces above; spec 2, **Session and the signed-in user** and **Changes from V1**, #1 and #4).
  - **`SupabaseService`:**
    - `createClient(environment.supabaseUrl, environment.supabaseAnonKey)`;
    - in the constructor, start `client.auth.getSession()`, set `session`, then resolve `ready`;
    - subscribe to `onAuthStateChange`, keeping `session` in step. On a `SIGNED_OUT` event, run the resets.
  - **`UserService`,** as in Interfaces.
  - **Verify:** lint and build.
- [x] **Step 9: Write the guards** (spec 2, **Routes and guards**, and **Changes from V1**, #1).
  - **`authGuard`:** `await supabase.ready`. If there's a session, allow; otherwise return `router.parseUrl('/login')`. (Task 3 adds `returnUrl`.)
  - **`adminGuard`:**
    1. `await supabase.ready`. No session → `/login`.
    2. If `userService.profile()` is null, `await userService.loadProfile()`.
    3. `role === 'admin'` → allow; otherwise → `/`.
- [x] **Step 10: Write `app.config.ts` and `main.ts`.**
  - **Providers:** `provideZoneChangeDetection({ eventCoalescing: true })`, `provideRouter(routes)`, `provideAnimationsAsync()`, and `providePrimeNG({ theme: { preset: Aura }, license: 'eyJpZCI6ImVhYWFjMzJhLWZkMDMtNDg3ZC04ZDc2LTk5NjEyMWE0YTZhZCIsInByb2R1Y3QiOiJwcmltZXVpIiwidGllciI6ImNvbW11bml0eSIsInR5cGUiOiJkZXYiLCJpYXQiOjE3ODY5MTgxMDIsImV4cCI6MTgxODQ1NDEwMn0.88HB7YEVupCudlmHZqsUboqAM8zFUvmTATmlLJcK3s637mD0fYpaSrgqXaTjzWzyLXz0gptt4nZbqi2l9FF8Bg' })`. Aura comes from `@primeuix/themes/aura`; the license string is V1's PrimeUI community license, committed by Shawn's decision (spec 2, **Decided**).
  - **`main.ts`:** `bootstrapApplication(App, appConfig)`. Keep the default `zone.js` polyfill.
- [x] **Step 11: Write the root component and the nav** (spec 2, **Nav bar**). Use these class names; `app.scss` styles them.
  - **Template:**
    - `<nav class="app-nav">`, containing:
      - `<a class="wordmark" routerLink="/">Campsite Finder</a>`;
      - `<div class="nav-main">` with four `<a class="nav-link">` links: Finder (`/`, `routerLinkActive="active"` with `{ exact: true }`), Favorites, Trips, About Us. Each has `routerLinkActive="active"`.
      - `<div class="nav-user">`:
        - **signed in:** `<a class="nav-pill">` Account; Admin, only when `profile()?.role === 'admin'`; then `<button type="button" class="rt-btn rt-btn--mustard rt-btn--shadow sign-out-button">Sign out</button>`, which calls `supabase.signOut()`;
        - **signed out:** `<a class="nav-pill" routerLink="/login">Sign in</a>`.
    - Then `<main class="app-main"><router-outlet /></main>`.
  - **Behavior:** an `effect` loads the profile whenever `session()` becomes non-null.
  - **`app.scss`, verbatim:**
    ```scss
:host {
  height: 100vh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.app-nav {
  flex: none;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 24px;
  min-width: 0;
  min-height: 76px;
  padding: 12px 32px;
  box-sizing: border-box;
  background: var(--rt-teal);
  border-bottom: 4px solid var(--rt-ink);
}

.wordmark {
  font-family: var(--rt-script);
  font-size: 40px;
  line-height: 1;
  color: var(--rt-cream);
  text-shadow: 3px 3px 0 var(--rt-cherry);
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: var(--rt-cream);
  }
}

.nav-main {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.nav-link {
  padding: 8px 16px;
  border-radius: 999px;
  color: var(--rt-cream);
  font-weight: 700;
  font-size: 14px;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: var(--rt-cream);
    background: rgba(255, 246, 227, 0.15);
  }

  &.active {
    background: var(--rt-cream);
    color: var(--rt-ink);
  }
}

.nav-user {
  margin-left: auto;
  display: flex;
  gap: 10px;
  align-items: center;
}

.nav-pill {
  padding: 6px 16px;
  border: 2px solid var(--rt-cream);
  border-radius: 999px;
  color: var(--rt-cream);
  font-weight: 700;
  font-size: 14px;
  text-decoration: none;
  white-space: nowrap;

  &:hover {
    color: var(--rt-cream);
    background: rgba(255, 246, 227, 0.15);
  }

  &.active {
    background: var(--rt-cream);
    color: var(--rt-ink);
  }
}

.app-main {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overflow-x: hidden;
  display: flex;
  flex-direction: column;
}

@media (max-width: 900px) {
  .app-nav {
    padding: 12px 16px;
  }

  .wordmark {
    font-size: 34px;
  }
}
    ```
- [x] **Step 12: Write the routes, the 404 page, the placeholder and the About page.**
  - **`app.routes.ts`:** the table in spec 2, **Routes and guards**, every route lazy (`loadComponent`).
    - The Finder, favorites, trips, trips/:id, account, admin, login, signup, forgot-password and reset-password routes point at `PlaceholderComponent` for now, with their guards already in place.
    - `about` → `AboutComponent`.
    - `**` → `NotFoundComponent`.
  - **`NotFoundComponent`:** spec 2, **Changes from V1**, #3. Inside `rt-content`, an `rt-page-card` with an `rt-title` "Page not found", the line "That page isn't on the map.", and `<a class="rt-btn rt-btn--cherry" routerLink="/">Back to the Finder</a>`.
  - **`AboutComponent`** (spec 9):
    - `<section class="about-hero">`: a `<div class="eyebrow">` "Campsite Finder", `<h1>` "About Us", and `<p class="tagline">` "Because it sounded fun.";
    - then `<section class="contact"><p>`: "Questions, bugs, or ideas? Reach the admin at", then a `<br />`, then a `mailto:` link to `admin@Farmer-Forge.com` (`adminEmail` field) + ".".
    - **`about.component.scss`, verbatim:**
      ```scss
:host {
  display: block;
}

.about-hero {
  background: var(--rt-cherry);
  border-bottom: 4px solid var(--rt-ink);
  padding: 88px 32px 96px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 16px;
  text-align: center;

  h1 {
    margin: 0;
    font-family: var(--rt-script);
    font-weight: 400;
    font-size: clamp(64px, 14vw, 120px);
    line-height: 1;
    color: var(--rt-cream);
    text-shadow: 5px 5px 0 var(--rt-ink);
  }
}

.eyebrow {
  font-size: 14px;
  font-weight: 700;
  letter-spacing: 0.3em;
  text-transform: uppercase;
  color: var(--rt-cream);
}

.tagline {
  margin: 0;
  font-family: var(--rt-display);
  font-size: clamp(20px, 4vw, 28px);
  color: var(--rt-ink);
  background: var(--rt-mustard);
  border: 3px solid var(--rt-ink);
  border-radius: 999px;
  padding: 10px 28px;
  box-shadow: 4px 4px 0 var(--rt-ink);
}

.contact {
  padding: 48px 32px;
  display: flex;
  justify-content: center;

  p {
    margin: 0;
    max-width: 640px;
    font-size: 18px;
    line-height: 1.6;
    text-align: center;
  }
}
      ```
- [x] **Step 13: Verify.**
  1. `npx ng lint` and `npx ng build` are clean; `test -f dist/campsite-finder/browser/index.html`.
  2. Write `environment.local.ts`.
  3. Run `npx ng serve --port 4201` in the background, wait for "Application bundle generation complete", then check:
     - `curl -s http://127.0.0.1:4201/ | grep -c '<app-root'` prints `1`;
     - `curl -s http://127.0.0.1:4201/about` returns the same index (it's an SPA).
  4. Stop the server.
  5. `grep -rn "supabase.co\|eyJhbGci" src/environments/environment.ts` finds nothing.
  6. Re-read spec 2: every item under **Routes and guards**, **Session**, **Nav bar** and **Changes from V1** #1, #3, #4 and #5 is done. List any gap in `activity.md`.
- [x] **Step 14: Commit.**
  ```bash
  git add package.json package-lock.json angular.json tsconfig.json tsconfig.app.json .editorconfig eslint.config.js .prettierrc .gitignore public src
  git commit -m "Task 2: Angular scaffold and app shell (nav, routes, guards, session), About and 404 pages"
  ```

**QC (for Shawn, in the browser):** open http://192.168.1.188:4200 (run `./ralphloop/review.sh` on Ralph first if the chain didn't).
- The tab says "Campsite Finder". The teal nav shows the script wordmark, the Finder / Favorites / Trips / About Us pills, and "Sign in" on the right.
- About Us matches V1's About page: the cherry hero, the mustard tagline pill, and your email link.
- `/no-such-page` shows "Page not found" with "Back to the Finder".
- Favorites, Trips and Sign in show "Coming soon" for now. Favorites and Trips go there through the sign-in redirect.

---

## Task 3: Auth pages (spec 4)

Read spec 4 in full, including **Proposed changes from V1** (approved).

**Files:**
- Create: `src/app/features/auth/auth.scss`
- Create: `login.component.ts/.html`, `signup.component.ts/.html`, `forgot-password.component.ts/.html`, `reset-password.component.ts/.html` (in `src/app/features/auth/`)
- Create: `src/app/core/guards/guest.guard.ts`
- Modify: `src/app/core/guards/auth.guard.ts`, `admin.guard.ts`, `src/app/app.routes.ts`

**Interfaces:**
- `guestGuard`: awaits `ready`; signed in → `/`.
- Login reads the `returnUrl` and `reset` query parameters.

- [x] **Step 1: Write `auth.scss`, verbatim.** Every auth page uses it with `styleUrl: './auth.scss'`.
  ```scss
.auth-page {
  display: flex;
  align-items: flex-start;
  justify-content: center;
  padding: 64px 32px;
}

.auth-card {
  width: 100%;
  max-width: 420px;
  border: 3px solid var(--rt-ink);
  border-radius: 18px;
  background: var(--rt-card);
  box-shadow: 6px 6px 0 var(--rt-ink);
  overflow: hidden;
}

.auth-header {
  background: var(--rt-teal);
  border-bottom: 3px solid var(--rt-ink);
  padding: 20px 24px;

  h1 {
    margin: 0;
    font-family: var(--rt-script);
    font-weight: 400;
    font-size: 44px;
    line-height: 1;
    color: var(--rt-cream);
    text-shadow: 3px 3px 0 var(--rt-cherry);
  }
}

.auth-body {
  padding: 24px;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.auth-submit {
  font-size: 15px;
  padding: 11px 18px;
  box-shadow: 3px 3px 0 var(--rt-ink);
}

.auth-help {
  margin: 0;
  font-size: 14px;
}

.auth-forgot {
  align-self: flex-end;
  margin-top: -4px;
  font-size: 13px;
  font-weight: 600;
}

.auth-switch {
  font-size: 14px;
  font-weight: 600;
}

@media (max-width: 900px) {
  .auth-page {
    padding: 32px 16px;
  }
}
  ```
  **Page structure** (each page):
  ```html
  <div class="auth-page"><form class="auth-card" (ngSubmit)="…"><div class="auth-header"><h1>…</h1></div><div class="auth-body">…</div></form></div>
  ```
  - inputs are `rt-input`;
  - the submit button is `rt-btn rt-btn--cherry auth-submit`;
  - messages are `rt-notice` / `rt-error`;
  - links are `auth-switch`, with `auth-forgot` for "Forgot password?";
  - help text is `auth-help`.
- [x] **Step 2: Sign in.** Spec 4, **Sign in**, plus changes #1 and #5.
  - Every sign-out goes through `SupabaseService.signOut()`.
  - After success, go to `returnUrl` only if it starts with `/` but not `//`; otherwise go to `/`.
- [x] **Step 3: Sign up.** Spec 4, **Sign up**, plus changes #3 and #4. The display name is trimmed. If `signUp` returns a session, go to `/`; otherwise show the check-your-email notice.
- [x] **Step 4: Forgot password and reset password,** exactly as spec 4 describes them, with the exact texts. Reset's sign-outs go through `SupabaseService.signOut()`.
- [x] **Step 5: Guards and routes** (change #1 and #2).
  - **`authGuard` and `adminGuard`:** send signed-out users to `router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } })`.
  - **`guestGuard`** on `login` and `signup`.
  - **Routes:** point the four auth routes at the real components.
- [x] **Step 6: Verify.**
  1. Lint and build.
  2. Check the dev logins against the local Auth API:
     - `curl -s "$SUPABASE_URL/auth/v1/token?grant_type=password" -H "apikey: $SUPABASE_ANON_KEY" -H 'Content-Type: application/json' -d '{"email":"pat@campsites.test","password":"campsites-pat"}' | grep -c access_token` prints `1`;
     - Sam's `users.suspended` is `t`: `psql "$DATABASE_URL" -Atc "select suspended from public.users join auth.users using (id) where email='sam@campsites.test'"`.
  3. Re-read spec 4 and list any gap in `activity.md`.
- [x] **Step 7: Commit.** `git commit -m "Task 3: sign in, sign up, forgot and reset password"`

**QC (for Shawn, in the browser):**
- Sign in as Pat. Favorites still says "Coming soon", but you're signed in: Account appears in the nav and Sign out works.
- Sign in as Sam: "This account has been suspended."
- Signed out, open http://192.168.1.188:4200/trips: you're sent to sign in, then back to `/trips` afterwards.
- Signed in, `/login` sends you to the Finder.
- Forgot password with your own test address: the notice appears. The email lands in Mailpit at http://192.168.1.188:54324, and its link opens the "New Password" page.

---

## Task 4: Account page (spec 5)

Read spec 5.

**Files:**
- Create: `src/app/features/account/account.component.ts`, `.html`
- Modify: `src/app/core/services/user.service.ts`, `src/app/app.routes.ts`

**Interfaces:** `UserService` gains:
- `updateDisplayName(name: string): Promise<void>`: updates the `users` row and the auth metadata, then the signal;
- `updatePassword(password: string): Promise<void>`;
- `deleteAccount(): Promise<void>`: the `delete-account` edge function, then `SupabaseService.signOut()`.

- [x] **Step 1: `UserService` account methods,** as in Interfaces (spec 2, **Session**). No theme methods.
- [x] **Step 2: The Account page.** Spec 5: the display name card, the password card and the delete card with its confirm step, with the exact texts, plus change #1 (the last-admin hint). There is **no** Theme card.
  - **Structure:**
    - `<div class="rt-content">` with `<h1 class="rt-title">Account</h1>`;
    - each card is `rt-page-card` with an `rt-heading`;
    - the buttons are `card-action`;
    - the password inputs sit in `password-row`;
    - the delete card is `rt-page-card danger-zone`, with `confirm-text` and `confirm-actions`.
  - **Inline `styles`, verbatim from V1, minus the theme toggle's rules** (`.theme-row`, `.theme-toggle`, `.track`, `.track.is-on` and `.knob`; already removed below):
    ```scss
.rt-content {
  max-width: 720px;
  gap: 20px;
}
.card-action {
  align-self: flex-start;
}
.password-row {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
  gap: 10px;
}
.danger-zone {
  border-color: var(--rt-cherry);
  box-shadow: none;
}
.danger-zone .rt-heading {
  color: var(--rt-cherry);
}
.confirm-text {
  margin: 0;
}
.confirm-actions {
  display: flex;
  gap: 8px;
}
    ```
- [x] **Step 3: Route.** Point `account` at `AccountComponent` (`authGuard`).
- [x] **Step 4: Verify.**
  - Lint and build.
  - `grep -n "theme" src/app/features/account src/app/core/services/user.service.ts -r` finds nothing.
  - Re-read spec 5.
- [x] **Step 5: Commit.** `git commit -m "Task 4: account page (display name, password, delete account)"`

**QC (for Shawn, in the browser):**
- As Pat, change the display name: "Display name updated." It survives a refresh.
- Mismatched passwords: "Passwords do not match."
- No Dark mode card.
- Delete as the admin (the only active admin): the delete fails with the "only admin" hint.

---

## Task 5: Campground data and the shared pieces (spec 3: Data, Shared pieces, Changes 1–4)

Read spec 3 in full. This task builds the services and the five shared components the Finder, Favorites and Trips use. No page uses them until Task 6.

**Files:**
- Create: `src/app/core/models/campground.model.ts`, `trip.model.ts`
- Create: `src/app/core/services/campgrounds.service.ts`, `favorites.service.ts`, `trips.service.ts`
- Create: in `src/app/shared/ui/`: `campground-map/campground-map.component.ts` + `.scss`; `campground-table/campground-table.component.ts`; `campground-detail-panel/campground-detail-panel.component.ts`; `favorite-toggle/favorite-toggle.component.ts`; `add-to-trip/add-to-trip.component.ts`
- Modify: `src/app/app.ts` (load favorites with the profile)

**Interfaces:**
- **`Campground`:** `{ id, parkCode: string | null, name, description, lat, lng, agency, state: string | null, amenities: Record<string, unknown>, fees: unknown[], reservationUrl, directionsUrl, images: unknown[], contact: unknown, distanceMeters: number }`.
- **`Coordinates`:** `{ lat: number; lng: number }`, exported from `campgrounds.service.ts`.
- **`Trip`:** `{ id, name, createdAt }`. **`TripStop`:** `{ stopId, campground: Campground }`.
- **`CampgroundsService`:**
  - `getNearest(coords, agencies: string[], maxDistanceMeters: number, states?: string[], parks?: string[]): Promise<Campground[]>`, which **does not send `result_limit`** (spec 3, Changes #8) and pages with `.range()` 1,000 at a time;
  - `getByIds(ids, agencies?)`, `getParkCodes()`, `getParkNames()`, `searchByName(query)`.
- **`FavoritesService`:**
  - `favoriteIds: Signal<Set<string>>`, `favoriteNotes: Signal<Map<string, string | null>>`;
  - `loadFavoriteIds()`, `toggleFavorite(id)`, `updateNote(id, note)`, as spec 3 describes;
  - registers an `onSignOut` reset that clears both signals.
- **`TripsService`:** the methods in spec 7's TripsService table. `reorderStops` calls `rpc('reorder_trip_stops', { p_trip_id, p_stop_ids })`. `createTrip` deletes the new trip if inserting its stops fails (spec 7, change #9). It registers an `onSignOut` reset that clears `trips`.
- **Components:** the inputs and outputs in spec 3, **Shared pieces**, with these selectors: `app-campground-map`, `app-campground-table`, `app-campground-detail-panel`, `app-favorite-toggle`, `app-add-to-trip`.

- [x] **Step 1: Models and `CampgroundsService`** (spec 3, **Data it uses**, and spec 1's RPCs). `searchByName` escapes `%` and `_` before `ilike` (spec 8, change #4).
- [x] **Step 2: `FavoritesService` and `TripsService`,** as in Interfaces. In `app.ts`, the session effect also calls `favorites.loadFavoriteIds()` (spec 3, change #1).
- [x] **Step 3: `app-campground-detail-panel`** (spec 3: the expanded detail; the description is rendered with `[innerHTML]`). Directions is hidden for a campground with no location (spec 3, change #9): add `hasLocation(c)` to `campground.model.ts`.
  - **Structure:**
    - `<div class="campground-detail-panel">` with `<div class="description" [innerHTML]>`;
    - `<div class="links">` with Reserve (`rt-btn rt-btn--cherry rt-btn--shadow`) and Directions (`rt-btn`), both `target="_blank" rel="noopener"`.
  - **Inline styles, verbatim:**
    ```scss
.campground-detail-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  cursor: default;
}

.description {
  font-size: 15px;
  line-height: 1.5;
  text-wrap: pretty;
  overflow-wrap: anywhere;
}

.description :first-child {
  margin-top: 0;
}

.description :last-child {
  margin-bottom: 0;
}

.links {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
    ```
- [x] **Step 4: `app-favorite-toggle`** (spec 3, plus change #1: the heart only reads `favoriteIds`).
  - It renders only when signed in, as `<button class="rt-icon-btn favorite-button">` with the heart SVG (24×24 viewBox, path `M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z`, `fill` set to `currentColor` when favorited, otherwise `none`, stroke-width 2).
  - Clicking calls `stopPropagation()`.
  - **Inline styles, verbatim:**
    ```scss
.favorite-button {
  color: var(--rt-cherry);
}
    ```
- [x] **Step 5: `app-add-to-trip`** (spec 3, with its exact texts).
  - **Structure:**
    - `<div class="add-to-trip-panel">` with `<div class="rt-label">ADD TO TRIP</div>`;
    - `<div class="trip-options">` of `rt-btn rt-btn--sm trip-option` buttons;
    - `<div class="add-to-trip-new">` with an `rt-input rt-input--sm` and a "Create &amp; Add" `rt-btn rt-btn--sm rt-btn--cherry`;
    - an `rt-error`.
  - **Inline styles, verbatim:**
    ```scss
.add-to-trip-panel {
  margin: 0 14px 14px;
  padding: 12px;
  border: 2px dashed var(--rt-ink);
  border-radius: 12px;
  background: var(--rt-cream);
  display: flex;
  flex-direction: column;
  gap: 8px;
  cursor: default;
}
.rt-label {
  font-size: 13px;
}
.trip-options {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.trip-option:disabled {
  background: var(--rt-sand);
  opacity: 1;
}
.add-to-trip-new {
  display: flex;
  gap: 8px;
}
.add-to-trip-new .rt-input {
  flex: 1;
  background: var(--rt-card);
}
    ```
- [x] **Step 6: `app-campground-table`** (spec 3, **Campground card list**, plus change #2).
  - **The list:** a plain `div.rt-scroll-list` with `@for` over the campgrounds (`track c.id`). **No CDK virtual scroll** (spec 3, change #2): the browser skips off-screen cards because each `.campground-card` gets `content-visibility: auto; contain-intrinsic-size: auto 80px;` (add both to the `.campground-card` rule in the scss below). The list fills the side column (`.rt-scroll-list` already scrolls).
  - **Remove the unused package:** `npm uninstall @angular/cdk-experimental`. Keep `@angular/cdk` (PrimeNG needs it).
  - **A selection from outside** expands that card, then, once it has rendered (`afterNextRender`), scrolls it into view with `element.scrollIntoView({ behavior: 'smooth', block: 'nearest' })` (**replaced by Task 10**, spec 3 change #12). Each card carries `[attr.data-id]="c.id"` so it can be found. Never `scrollToIndex`.
  - **Card structure:**
    - `<div class="campground-card" [class.is-open]>`, containing `<div class="card-main">`, which holds, in order:
      - in plan mode, `button.plan-check` (`is-checked`), with the check SVG `M20 6 9 17l-5-5`;
      - with distances on, `div.distance-badge` with `span.badge-top` and `span.badge-sub` "MI";
      - `div.card-text` with `div.campground-name-link` and `div.tags` (agency `rt-tag rt-tag--teal`, park code `rt-tag rt-tag--outline`);
      - `<app-favorite-toggle>`;
      - when signed in, `button.rt-icon-btn.add-to-trip-toggle` (`is-active`), with the plus SVG `M5 12h14` + `M12 5v14`.
    - Then, as they apply:
      - `<app-add-to-trip>`;
      - in notes mode, `div.note-row > input.note-input` ("Add a note");
      - the expanded detail, `div.detail` (`indented` when distances are on), containing `<app-campground-detail-panel>`.
  - **Inline styles, verbatim** (the `:host` block keeps the list filling its column):
    ```scss
:host {
  display: flex;
  flex-direction: column;
  flex: 1;
  min-height: 0;
}
.campground-card {
  flex: none;
  border: 2px solid var(--rt-ink);
  border-radius: 14px;
  background: var(--rt-card);
  box-shadow: 3px 3px 0 var(--rt-ink);
}
.campground-card.is-open {
  background: var(--rt-cream);
}
.card-main {
  display: flex;
  gap: 14px;
  align-items: center;
  padding: 12px 14px;
  cursor: pointer;
}
.distance-badge {
  width: 58px;
  height: 58px;
  flex: none;
  box-sizing: border-box;
  border-radius: 50%;
  background: var(--rt-mustard);
  border: 2px solid var(--rt-ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1;
  gap: 2px;
}
.badge-top {
  font-family: var(--rt-display);
  font-size: 16px;
}
.badge-sub {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
}
.card-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.campground-name-link {
  font-weight: 700;
  font-size: 17px;
  line-height: 1.3;
}
.tags {
  display: flex;
  gap: 6px;
}
.plan-check {
  width: 28px;
  height: 28px;
  flex: none;
  padding: 0;
  border: 2px solid var(--rt-ink);
  border-radius: 8px;
  background: var(--rt-cream);
  color: transparent;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.plan-check.is-checked {
  background: var(--rt-teal);
  color: var(--rt-cream);
}
.note-row {
  padding: 0 14px 12px;
}
.note-input {
  width: 100%;
  box-sizing: border-box;
  font: inherit;
  font-size: 14px;
  padding: 7px 12px;
  border: none;
  border-bottom: 2px dotted var(--rt-ink);
  background: transparent;
  color: var(--rt-ink);
}
.detail {
  padding: 2px 14px 16px;
}
.detail.indented {
  padding-left: 86px;
}
@media (max-width: 900px) {
  .detail.indented {
    padding-left: 14px;
  }
}
    ```
    The list takes the `rt-scroll-list` class. If it needs a height rule, add it under `:host` in this block, and say so in `activity.md`.
- [x] **Step 7: `app-campground-map`** (spec 3, **Campground map**, plus changes #3 and #4).
  - **Markers:** Leaflet's default icons use `imagePath = ''` with `marker-icon.png`, `marker-icon-2x.png` and `marker-shadow.png`. The marker cluster gets `{ chunkedLoading: true }`.
  - **Create the cluster through `window.L`** (hotfix #38, 2026-11-12): `(window as unknown as { L: typeof L }).L.markerClusterGroup({ chunkedLoading: true })`, never `L.markerClusterGroup` on the `import * as L` namespace. `leaflet.markercluster` attaches to the global `window.L`; in a production build the bundler's namespace copy is taken before that, so `L.markerClusterGroup is not a function` and the map shows no markers. A development build hides it.
  - **Popup buttons** are plain DOM with class `view-details-button`.
  - **The new popup action "Add to trip…"** (signed in only) emits a new output, `addToTrip(id)`. The list's parent uses it to select that card and open its add-to-trip panel. Add a matching input to `app-campground-table`: `openPickerFor: string | null`, which opens that card's panel.
  - **Map size:** a `ResizeObserver` calls `invalidateSize()`.
  - **No location** (spec 3, change #9): campgrounds failing `hasLocation` get no marker and no route point; trip markers keep their stop number from the full list; selecting one doesn't move the map.
  - **Location pick** (spec 3, **Map (Finder use)**): only when `allowLocationPick` is true, listen for the map's `contextmenu` event (right-click), **never `click`**. It opens a Leaflet popup at that point: plain DOM with the coordinates as `lat.toFixed(4), lng.toFixed(4)` and a `button.view-details-button` "Search from here". Only that button emits `locationPick({ lat, lng })`, and it closes the popup first. A plain left-click on the map does nothing.
  - **Never zooms out** (spec 3, change #10): a marker click and a newly selected campground use zoom 12 or the current zoom, whichever is closer in, and the cluster group's `zoomToShowLayer` keeps that campground's marker out of a cluster.
  - **`campground-map.component.scss`, verbatim:**
    ```scss
:host {
  display: block;
  height: 100%;
}

.campground-map {
  height: 100%;
  min-height: 300px;
  width: 100%;
}
    ```
- [x] **Step 8: Verify.**
  - Lint and build. The production build stays under the 1 MB initial-budget error; it may warn.
  - Paging check against the local RPC: `curl -s -X POST "$SUPABASE_URL/rest/v1/rpc/nearest_campgrounds" -H "apikey: $SUPABASE_ANON_KEY" -H "Authorization: Bearer $SUPABASE_ANON_KEY" -H 'Content-Type: application/json' -H 'Range: 0-999' -d '{"user_lat":39.8,"user_lng":-98.6,"max_distance_m":20038000}' | grep -o '"id"' | wc -l` prints `1000`. That proves the 1,000-row cap that paging handles.
  - `grep -rnE "cdk-virtual|scrollToIndex|cdk-experimental" src package.json` finds nothing, and `grep -n "contextmenu" src/app/shared/ui/campground-map/campground-map.component.ts` finds the location pick.
  - Re-read spec 3's **Shared pieces** and Changes #1–#4.
- [x] **Step 9: Commit.** `git commit -m "Task 5: campground, favorites and trips services; shared map, card list, detail panel, heart and add-to-trip"`

**QC (for Shawn, in the browser):** nothing new to see yet. These pieces first appear on the Finder (Task 6).

---

## Task 6: The Finder page (spec 3)

Read spec 3 in full: the page, the filter bar, how a search runs, the location messages, saved state, and Changes #5–#8 and #11.

**Files:**
- Create: `src/app/core/services/geolocation.service.ts`, `finder-state.service.ts`
- Create: `src/app/features/finder/finder.component.ts`, `.html`, `.scss`
- Modify: `src/app/app.routes.ts` (`''` → `FinderComponent`)

**Interfaces:**
- **`GeolocationService`:** `getCurrentPosition(): Promise<Coordinates>` (10s timeout, spec 3's exact messages) and `checkPermissionState(): Promise<'granted' | 'denied' | 'prompt' | 'unsupported'>`.
- **`FinderStateService`:** `snapshot(): FinderSnapshot | null` and `save(snapshot)`, with key `campsite-finder.finder` in `sessionStorage` and the validation in spec 3.
  - `FinderSnapshot` is `{ location: Coordinates; agencies: string[]; states: string[]; regions: string[]; parks: string[] | null; nearMeEnabled: boolean; radiusMiles: number }`.

- [x] **Step 1: `GeolocationService` and `FinderStateService`,** exactly as spec 3 describes, including every message text and validation rule.
- [x] **Step 2: The Finder's logic** (spec 3, **How a search runs** and **Saved state**).
  - **Constants:** 1609.34 m per mile; "Show all" is 20,038,000 m; the five agencies; radius choices `[null, 25, 50, 100, 250]`; the region→state table.
  - **Change #5:** a `loading` state for the first load only, and an `updating` signal for reloads.
  - **Change #7:** the single **Where** picker.
  - **Change #11:** Reset filters puts every filter back to its starting value and reruns the search once, from the current search location.
- [x] **Step 3: The Finder's template.** Class structure:
  - **Filter bar:** `div.filter-bar` holds `div.filter-group` blocks:
    - the agency group: `span.rt-label` "AGENCY", then `button.chip` (`is-on`, `aria-pressed`) per agency;
    - the PrimeNG multiselect group: **Where**, grouped by region, with filter and labels as in change #7; then **Park**, shown when there are park codes, with the change #6 note `rt-notice` "Park filter shows NPS campgrounds only" when not all parks are selected;
    - `div.filter-group.radius-group`: `span.rt-label` "MILES FROM ME" + `div.segmented` of buttons (`is-on`);
    - last, a `div.filter-group` with `button.rt-btn.rt-btn--sm` "Reset filters" (change #11), `[disabled]` when the filters are at their starting values. No new styles.
  - **Body:**
    - `div.rt-map-layout` holds `div.rt-map-frame` (`<app-campground-map>` with `[allowLocationPick]="true"`) and `div.rt-side`, which holds, in order:
      - `div.list-header`: `h1.rt-list-title` "{n} campground(s)", `span.nearest` "nearest first", and "Updating…" while `updating()`;
      - `div.location-controls`: two `rt-text-btn rt-text-btn--teal` buttons;
      - `div.device-location-error`;
      - the manual panel (`rt-dashed-panel` > `form.manual-location` + `p.manual-location-help`, and `.map-pick-help` for the tip);
      - `<app-campground-table>`.
    - `div.status-area` for the first load and the error state.
  - **The error state** (spec 3, **Error state**), inside `div.status-area`, in order: the error message (`rt-message rt-message--error`); the blocked help when blocked; a `button.rt-text-btn.rt-text-btn--teal.retry` "Use my device location"; and the manual panel, **always shown** (it's the only way to search here), without the map tip.
  - **The manual panel is one shared `ng-template` with no `@if` inside it.** The side column wraps its own use in `@if (manualOpen())` (toggled by "Change location"); the error state uses it unwrapped.
  - **The map's `addToTrip` output** sets the selection and the table's `openPickerFor` (spec 3, change #4).
- [x] **Step 4: `finder.component.scss`, verbatim from V1:**
  ```scss
:host {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

.filter-bar {
  flex: none;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 16px 24px;
  padding: 16px 32px;
  border-bottom: 2px dashed var(--rt-ink);
}

.filter-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.radius-group {
  margin-left: auto;
}

.chip {
  font: inherit;
  font-size: 13px;
  font-weight: 700;
  padding: 5px 12px;
  border-radius: 999px;
  border: 2px solid var(--rt-ink);
  background: var(--rt-cream);
  color: var(--rt-ink);
  cursor: pointer;

  &.is-on {
    background: var(--rt-ink);
    color: var(--rt-cream);
  }
}

.segmented {
  display: flex;
  border: 2px solid var(--rt-ink);
  border-radius: 999px;
  overflow: hidden;
  background: var(--rt-cream);

  button {
    font: inherit;
    font-size: 13px;
    font-weight: 700;
    padding: 5px 12px;
    border: none;
    background: transparent;
    color: var(--rt-ink);
    cursor: pointer;

    &.is-on {
      background: var(--rt-cherry);
      color: var(--rt-cream);
    }
  }
}

.list-header {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.nearest {
  font-size: 14px;
  font-weight: 600;
}

.location-controls {
  display: flex;
  gap: 16px;
  margin-top: -6px;
}

.device-location-error {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.status-area {
  padding: 24px 32px;
  max-width: 720px;
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}

.manual-location {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;

  .rt-input {
    flex: 1;
    min-width: 160px;
  }
}

.manual-location-help {
  margin: 0;
  font-size: 14px;
}

@media (max-width: 900px) {
  :host {
    flex: none;
  }

  .filter-bar {
    padding: 12px 16px;
  }

  .radius-group {
    margin-left: 0;
  }

  .status-area {
    padding: 16px;
  }
}
  ```
  V1 had two multiselects (region + state) in a `filter-group`; the single Where picker uses the same group. The "Updating…" text uses `span.nearest`'s style. The park note is `rt-notice`.
- [x] **Step 5: Route.** `''` → `FinderComponent`.
- [x] **Step 6: Verify.**
  - Lint and build.
  - Re-read spec 3 end to end. Check every exact text: the location messages, blocked help, manual panel help, labels, "Finding campgrounds near you...", and "Unable to load nearby campgrounds.". List any gap in `activity.md`.
- [x] **Step 7: Commit.** `git commit -m "Task 6: the Finder page (filters, map and list, location, saved search)"`

**QC (for Shawn, in the browser):** use the Finder at http://192.168.1.188:4200. Ralph's campgrounds are the full production set. Over plain `http://192.168.1.188`, Chrome won't share your location (it isn't a secure origin), so you'll start in the error state. To test device location, use an ssh tunnel (`ssh -L 4200:localhost:4200 ralph`, then http://localhost:4200) or list the address under `chrome://flags/#unsafely-treat-insecure-origin-as-secure`.
- Error state (location timed out, denied or unavailable): under the message and "Use my device location", the lat/lng panel shows, and "Search this location" works.
- Allow location: the map centers on you at about a 100-mile view, and the list shows "{n} campgrounds · nearest first" with mustard distance badges.
- Toggle agency chips, the Where picker (ticking a region ticks its states) and Park: the list updates **without blanking**, and "Updating…" shows meanwhile. Picking a few parks shows the NPS-only note.
- Miles **All**: the whole country. It appears in about a second, scrolling stays smooth (off-screen cards aren't drawn), and the map stays responsive (chunked markers).
- Change a few filters, then **Reset filters**: every filter goes back to its start in one search, with no location prompt. The button is greyed out until you change a filter again.
- Click a card: it expands with the description, Reserve (when there is a URL) and Directions.
- Right-click the map: a popup with the coordinates and "Search from here", which searches from there. A plain left-click on the map doesn't search. Change location → the manual lat/lng panel.
- Click a marker, then "View details ▸": the list scrolls to that card and opens it, even far down a "Show all" list.
- Go to About and back: your search and filters are kept, with no location prompt. Refresh: they're still kept.
- Signed in as Pat: hearts are filled on Pat's favorites; + opens the add-to-trip panel. A marker popup's "Add to trip…" opens that card's panel.
- Block location in the browser: the blocked help appears, and the manual panel works.

---

## Task 7: Favorites (spec 6)

Read the Favorites section and Proposed changes #1–#4 in `2026-10-25-favorites-trips-design.md`.

**Files:**
- Create: `src/app/features/favorites/favorites.component.ts`, `.html`
- Modify: `src/app/shared/ui/campground-map/campground-map.component.ts` (add `fitToCampgrounds: boolean` input, change #4), `src/app/app.routes.ts`

- [x] **Step 1: The Favorites page** (spec 6, with the exact texts and the plan-a-trip flow), plus changes #1–#4.
  - **Change #1:** unfavoriting removes the card.
  - **Change #2:** the "Tap the heart" empty text.
  - **Change #3:** the load error with "Try again".
  - **Change #4:** the map fits the favorites.
  - **Structure:**
    - `div.rt-map-layout` > `div.rt-map-frame` (map) + `div.rt-side`;
    - in the side: `div.favorites-header` (`h1.rt-list-title` "Favorites" + `button.rt-btn.rt-btn--shadow.plan-button`, `rt-btn--mustard` when not planning);
    - the planner, `div.rt-dashed-panel.trip-planner` (`div.planner-hint`, `div.planner-row`), then `p.empty`, then the card list with notes and plan mode.
  - **Inline styles, verbatim:**
    ```scss
:host {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.favorites-header {
  display: flex;
  align-items: center;
  gap: 12px;
}
.plan-button {
  margin-left: auto;
}
.planner-hint {
  font-size: 14px;
  font-weight: 600;
}
.planner-row {
  display: flex;
  gap: 8px;
}
.planner-row .rt-input {
  flex: 1;
  background: var(--rt-card);
}
.empty {
  margin: 0;
}
@media (max-width: 900px) {
  :host {
    flex: none;
  }
}
    ```
- [x] **Step 2: Map `fitToCampgrounds`.** When it's true and the campgrounds change, `fitBounds` them with 32px padding, the same as ordered mode.
- [x] **Step 3: Route.** `favorites` → `FavoritesComponent` (`authGuard`).
- [x] **Step 4: Verify.** Lint and build. Re-read spec 6.
- [x] **Step 5: Commit.** `git commit -m "Task 7: favorites page (notes, plan a trip)"`

**QC (for Shawn, in the browser):**
- As Pat: three favorites, one with a note. The map fits them.
- Edit a note, refresh: it's kept.
- Unheart one: it disappears.
- "Plan a trip", tick two, name it, Save: you land on the new trip.

---

## Task 8: Trips list and Trip detail (spec 7)

Read the Trips list and Trip detail sections and Proposed changes #3 and #5–#10 in `2026-10-25-favorites-trips-design.md`.

**Files:**
- Create: `src/app/features/trips/trips-list.component.ts`, `.html`; `trip-detail.component.ts`, `.html`
- Modify: `src/app/core/services/trips.service.ts` (`loadAllStops(tripIds): Promise<Map<string, TripStop[]>>` in two requests, change #5), `src/app/app.routes.ts`

- [x] **Step 1: `TripsService.loadAllStops`.** One `trip_stops` select for all the given trip ids (`order by position`), then one `getByIds` for every campground. Returns the stops per trip.
- [x] **Step 2: The Trips list** (spec 7, plus changes #3, #6 and #7).
  - **Structure:**
    - `div.rt-content` with `h1.rt-title` "Trips", then `p.empty`;
    - `div.postcards` of `article.postcard`, each holding:
      - `a.postcard-header` (`span.greetings` "Greetings from", `span.trip-name`);
      - `div.postcard-body` (`div.stop-count`, the route line);
      - `div.postcard-footer` ("Created …", `a.rt-btn.rt-btn--sm.rt-btn--mustard.open`, the Delete `rt-btn rt-btn--sm rt-btn--danger-outline`).
    - The change #6 inline confirmation replaces `confirm()`: inside the postcard footer, the text "Delete this trip? This cannot be undone." with **Cancel** / **"Yes, delete this trip"** (`rt-btn rt-btn--sm rt-btn--cherry`).
  - **Inline styles, verbatim:**
    ```scss
.rt-content {
  max-width: 1100px;
}
.empty {
  margin: 0;
  font-size: 16px;
}
.postcards {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(300px, 1fr));
  gap: 20px;
}
.postcard {
  border: 3px solid var(--rt-ink);
  border-radius: 16px;
  background: var(--rt-card);
  box-shadow: 5px 5px 0 var(--rt-ink);
  display: flex;
  flex-direction: column;
  overflow: hidden;
}
.postcard-header {
  display: flex;
  flex-direction: column;
  padding: 18px 20px;
  background: var(--rt-teal);
  color: var(--rt-cream);
  border-bottom: 3px solid var(--rt-ink);
  text-decoration: none;
}
.postcard-header:hover {
  color: var(--rt-cream);
}
.greetings {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}
.trip-name {
  font-family: var(--rt-script);
  font-size: 36px;
  line-height: 1.1;
  text-shadow: 2px 2px 0 var(--rt-cherry);
  overflow-wrap: anywhere;
}
.postcard-body {
  padding: 14px 20px;
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 14px;
}
.stop-count {
  font-weight: 600;
}
.postcard-footer {
  margin-top: auto;
  padding: 12px 20px;
  border-top: 2px dashed var(--rt-ink);
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 13px;
}
.open {
  margin-left: auto;
}
    ```
- [x] **Step 3: Trip detail** (spec 7, plus changes #3, #6, #8 and #10).
  - **Structure:**
    - not found: `div.rt-content` with `a.back-link` "‹ All trips";
    - otherwise `div.rt-map-layout` > the map (ordered) + `div.rt-side`, holding:
      - `div.trip-header` (`a.back-link`; `div.rename-row` while renaming, now with **Cancel**; `h1.rt-list-title`; `div.meta-row` with `span.meta`, `button.rt-btn.rt-btn--sm.rename`, and Delete trip);
      - `p.rt-error`;
      - `div.rt-scroll-list` of `div.stop-card` (`is-open`) > `div.card-main` (`div.stop-badge` with `span.badge-top` and `span.badge-sub` "STOP"; `div.card-text`; `div.reorder` with two buttons using SVG paths `m18 15-6-6-6 6` and `m6 9 6 6 6-6`; Remove), plus `div.detail` with the detail panel;
      - `div.add-stop` (`select.rt-input` + Add, `rt-btn rt-btn--mustard`).
    - The inline delete confirmation sits in `div.meta-row`.
  - **Inline styles, verbatim:**
    ```scss
:host {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}
.back-link {
  align-self: flex-start;
  font-size: 13px;
  font-weight: 700;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  color: var(--rt-teal);
  text-decoration: none;
}
.trip-header {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.rename-row {
  display: flex;
  gap: 8px;
}
.rename-row .rt-input {
  flex: 1;
  font-size: 18px;
  padding: 8px 14px;
}
.meta-row {
  display: flex;
  gap: 8px;
  align-items: center;
}
.meta {
  font-size: 14px;
  font-weight: 600;
  margin-right: auto;
}
.stop-card {
  flex: none;
  border: 2px solid var(--rt-ink);
  border-radius: 14px;
  background: var(--rt-card);
  box-shadow: 3px 3px 0 var(--rt-ink);
}
.stop-card.is-open {
  background: var(--rt-cream);
}
.card-main {
  display: flex;
  gap: 14px;
  align-items: center;
  padding: 12px 14px;
  cursor: pointer;
}
.stop-badge {
  width: 58px;
  height: 58px;
  flex: none;
  box-sizing: border-box;
  border-radius: 50%;
  background: var(--rt-cherry);
  color: var(--rt-cream);
  border: 2px solid var(--rt-ink);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  line-height: 1;
  gap: 2px;
}
.badge-top {
  font-family: var(--rt-display);
  font-size: 17px;
}
.badge-sub {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
}
.card-text {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.campground-name-link {
  font-weight: 700;
  font-size: 17px;
  line-height: 1.3;
}
.tags {
  display: flex;
  gap: 6px;
}
.reorder {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.reorder button {
  width: 30px;
  height: 24px;
  padding: 0;
  border: 2px solid var(--rt-ink);
  border-radius: 6px;
  background: var(--rt-cream);
  color: var(--rt-ink);
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
}
.reorder button:disabled {
  opacity: 0.3;
  cursor: default;
}
.detail {
  padding: 2px 14px 16px 86px;
}
.add-stop {
  display: flex;
  gap: 8px;
  padding-top: 14px;
  border-top: 2px dashed var(--rt-ink);
}
.add-stop .rt-input {
  flex: 1;
}
@media (max-width: 900px) {
  :host {
    flex: none;
  }
  .detail {
    padding-left: 14px;
  }
}
    ```
- [x] **Step 4: Routes.** `trips` and `trips/:id` → the real components (`authGuard`).
- [x] **Step 5: Verify.**
  - Lint and build.
  - Re-read spec 7.
  - `grep -rn "window.confirm\|confirm(" src/app` finds nothing.
- [x] **Step 6: Commit.** `git commit -m "Task 8: trips list (postcards) and trip detail (route map, reorder, add and remove stops)"`

**QC (for Shawn, in the browser):**
- As Pat: the "Sample road trip" postcard with "2 stops" and the route.
- Open it: numbered cherry markers joined by a line.
- Move a stop down: the order is kept after a refresh.
- Add a favorite as a stop; remove one.
- Rename, then Cancel; rename, then Save.
- Delete asks inline, not in a browser pop-up.

---

## Task 9: Admin page (spec 8)

Read the Admin section and Proposed changes #1–#3 in `2026-10-25-admin-about-design.md`. Remember spec 1's V1.1 fixes: a suspended admin isn't an admin, and there's always one active admin.

**Files:**
- Create: `src/app/core/models/admin-user.model.ts`, `campground-attribute.model.ts`
- Create: `src/app/core/services/admin-users.service.ts`, `admin-stats.service.ts`, `campground-attributes.service.ts`
- Create: `src/app/features/admin/admin.component.ts`, `.html`
- Modify: `src/app/app.routes.ts`

**Interfaces:**
- **`AdminUser`:** `{ id, email, displayName, role, suspended, createdAt }`.
- **`AdminUsersService`:** `users` signal; `loadUsers`, `updateRole`, `setSuspended`, `updateDisplayName`, `updateEmail`, `inviteUser`, `deleteUser`.
  - Edge functions go through one helper. On a `FunctionsHttpError`, it throws `Error(await error.context.text() || error.message)`.
- **`AdminStatsService`:** `stats` signal `{ favoritesCount, tripsCount }`; `loadStats`.
- **`CampgroundAttributesService`:** `attributes` signal; `loadForCampground`, `addAttribute`, `updateAttribute`, `deleteAttribute`.

- [x] **Step 1: The three services and models,** as above (spec 8, spec 1's RPCs and edge functions).
- [x] **Step 2: The Admin page** (spec 8, with the exact texts), plus changes #1–#3: "You" on your own row, plain-English errors, and stats refreshing after a delete.
  - **Structure:**
    - `div.rt-content.admin` with `h1.rt-title` "Admin";
    - `div.admin-stats` of `div.admin-stat` (`span.admin-stat-value.favorites` / `.trips`, `span.admin-stat-label`);
    - `div.tabs` of `button.tab` (`active`), then `div.tab-panel`, holding:
      - **Users:** `form.add-user-form`, then `div.rt-table-card > table.rt-table.users-table`. The role is a `p-select` with `class="role-pill"` and `[class.role-admin]`. Email cells are `td.email`. Actions sit in `div.rt-row-actions`.
      - **Attributes:** `p-autocomplete.campground-search`, then `table.rt-table` with `td.attr-name` and the `tfoot` add row.
  - **Inline styles, verbatim:**
    ```scss
.admin {
  max-width: 1200px;
}
.admin-stats {
  display: flex;
  gap: 20px;
  flex-wrap: wrap;
}
.admin-stat {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 14px 22px 14px 14px;
  border: 3px solid var(--rt-ink);
  border-radius: 999px;
  background: var(--rt-card);
  box-shadow: 4px 4px 0 var(--rt-ink);
}
.admin-stat-value {
  width: 64px;
  height: 64px;
  box-sizing: border-box;
  border-radius: 50%;
  border: 2px solid var(--rt-ink);
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: var(--rt-display);
  font-size: 22px;
}
.admin-stat-value.favorites {
  background: var(--rt-mustard);
}
.admin-stat-value.trips {
  background: var(--rt-teal);
  color: var(--rt-cream);
}
.admin-stat-label {
  font-weight: 700;
  font-size: 15px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}
.tabs {
  display: flex;
  gap: 6px;
  border-bottom: 3px solid var(--rt-ink);
  margin-bottom: -8px;
}
.tab {
  font: inherit;
  font-weight: 700;
  font-size: 15px;
  padding: 10px 20px;
  border: 3px solid var(--rt-ink);
  border-bottom: none;
  border-radius: 12px 12px 0 0;
  margin-bottom: -3px;
  cursor: pointer;
  background: var(--rt-sand);
  color: var(--rt-ink);
}
.tab.active {
  background: var(--rt-card);
  padding-bottom: 13px;
}
.tab-panel {
  display: flex;
  flex-direction: column;
  gap: 16px;
}
.add-user-form {
  display: flex;
  gap: 8px;
  flex-wrap: wrap;
}
.add-user-form .rt-input {
  flex: 1;
  min-width: 200px;
}
.users-table {
  min-width: 860px;
}
.email,
.attr-name {
  font-weight: 600;
}
:host ::ng-deep .role-pill {
  border-radius: 999px !important;
  border-width: 1.5px !important;
}
:host ::ng-deep .role-pill .p-select-label {
  font-size: 12px;
  font-weight: 700;
  padding: 3px 0 3px 10px !important;
}
:host ::ng-deep .role-pill.role-admin {
  background: var(--rt-mustard) !important;
}
:host ::ng-deep .campground-search {
  max-width: 480px;
  width: 100%;
}
:host ::ng-deep .campground-search .p-autocomplete-input {
  width: 100%;
}
    ```
- [x] **Step 3: Route.** `admin` → `AdminComponent` (`adminGuard`).
- [x] **Step 4: Verify.**
  - Lint and build.
  - `grep -rn "PlaceholderComponent" src/app/app.routes.ts` finds nothing. Every page is now real, so delete `src/app/features/placeholder/`.
  - Re-read spec 8.
- [x] **Step 5: Commit.** `git commit -m "Task 9: admin page (stats, users, campground attributes); remove the placeholder"`

**QC (for Shawn, in the browser):**
- As the admin: the stats pills; Users lists admin, Pat and Sam.
- Your own row shows "You", not role, Suspend or Delete.
- Unsuspend Sam: Sam can now sign in.
- Make Pat a Moderator, then a User again.
- Invite a test address: the invite email lands in Mailpit (http://192.168.1.188:54324).
- Attributes tab: search "Yellowstone", pick a campground, add, edit and delete an attribute.

## Task 10: A card selected from the map lands with its top in view (spec 3, change #12)

> Added 2026-11-14 (Shawn; `docs/next-loop-bugs.md`, bug 5). Tasks 1–9 are done and merged; this task edits one file of the built app. Read spec 3's **Campground card list** and change #12 first.

**Files:** Modify: `src/app/shared/ui/campground-table/campground-table.component.ts` (only this file).

**Interfaces:** Consumes: the existing `selected` input, `host`, `injector`, `[attr.data-id]` on each card and `.rt-scroll-list` (Task 5, unchanged). Produces: nothing new; no input, output or template change.

**Check script:** `ralphloop/scroll-check.mjs` (Lisa, 2026-11-14; like `console-check.mjs`, it's the loop's, so never edit it). It loads the production build in headless Chromium on the Finder with "Miles: All" and checks five cases: "View details ▸" for the campground ~75% down the list at 1400px and 390px, "Add to trip…" as the admin (the trip picker opens), the **last** campground, and a click on the 4th card in the list itself (which must keep today's scroll). Exit 0 all pass, 1 a case fails, 2 the check couldn't run. It needs the local stack and the dev seed, which the gate restores.

- [x] **Step 1: Prove the check fails, then scroll the selected card's top into place.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if the component still matches `main`** (on a retry or a resumed step it's already changed, so skip to "Then"):
  ```bash
  F=src/app/shared/ui/campground-table/campground-table.component.ts
  if git diff --quiet "$(git merge-base main HEAD)" -- "$F"; then
    npx ng build --configuration production,local
    node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  else
    echo "component already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1", "FAIL 2", "FAIL 3", "FAIL 4" and "PASS 5", then "SCROLL CHECK FAILED: 4 of 5.", then "exit 1"
  ```
  Anything else (`SCROLL CHECK PASSED`, an `ERROR` line, `exit 2`, a build error): stop and write a `BLOCKED:` line (rule 6). The check, the seed or the stack isn't what this plan expects.

  **Then,** in `campground-table.component.ts`, make exactly these changes and no others:
  1. First line inside `export class CampgroundTableComponent {`, before `supabase`:
     ```ts
       /** Most scroll passes scrollCardToTop makes for one selection (spec 3, change #12). */
       private static readonly MAX_SCROLL_PASSES = 10;

     ```
  2. Right after `private readonly drafts = signal<Map<string, string>>(new Map());`:
     ```ts
       /** Bumped on every selection, so a newer selection stops an older one's scroll passes. */
       private scrollRun = 0;
       /** The card just clicked in this list: its echoed selection keeps today's scroll (revealCard). */
       private clickedId: string | null = null;
     ```
  3. Replace the constructor's **second** `effect` (the one that starts `const sel = this.selected();`) with:
     ```ts
         effect(() => {
           const sel = this.selected();
           untracked(() => {
             const fromList = sel !== null && sel.id === this.clickedId;
             this.clickedId = null;
             if (!sel) {
               return;
             }
             this.expandedId.set(sel.id);
             afterNextRender(() => (fromList ? this.revealCard(sel.id) : this.scrollCardToTop(sel.id)), {
               injector: this.injector,
             });
           });
         });
     ```
  4. Replace the whole `toggleCard` method with (one new line, `this.clickedId = c.id;`):
     ```ts
       protected toggleCard(c: Campground): void {
         if (this.expandedId() === c.id) {
           this.expandedId.set(null);
           this.selectedChange.emit(null);
         } else {
           this.expandedId.set(c.id);
           this.clickedId = c.id;
           this.selectedChange.emit(c);
         }
       }
     ```
  5. Right before `protected miles(c: Campground): string {`, add:
     ```ts
       /** A card clicked in the list itself: unchanged, scroll only as far as needed to show it. */
       private revealCard(id: string): void {
         this.scrollRun += 1; // stops an earlier selection's scroll passes
         this.host.nativeElement
           .querySelector(`[data-id="${CSS.escape(id)}"]`)
           ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
       }

       /**
        * Scrolls a card selected from outside the list (the map popup) so its top sits at the top
        * of the list (spec 3, change #12).
        * Off-screen cards use content-visibility: auto, so until they are drawn they count as
        * their 80px placeholder, and one scroll lands short. So scroll instantly, let the browser
        * draw the cards it now shows (two animation frames), measure again and scroll by what is
        * left. Stop after two passes in a row that moved nothing (the card is in place, or the
        * scroller can't go further even with the newly drawn cards), or after MAX_SCROLL_PASSES.
        * Only the element that scrolls the list moves (scrollAreaOf).
        */
       private scrollCardToTop(id: string): void {
         const run = ++this.scrollRun;
         let passes = 0;
         let calm = 0;
         const pass = (): void => {
           if (run !== this.scrollRun) {
             return;
           }
           const card = this.host.nativeElement.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`);
           const list = card?.parentElement;
           if (!card || !list) {
             return;
           }
           const area = this.scrollAreaOf(list);
           if (!area) {
             return;
           }
           const { scroller, targetTop } = area;
           const offBy = card.getBoundingClientRect().top - targetTop;
           const before = scroller.scrollTop;
           if (Math.abs(offBy) >= 1) {
             scroller.scrollTop = before + offBy;
           }
           calm = scroller.scrollTop === before ? calm + 1 : 0;
           passes += 1;
           if (calm >= 2 || passes >= CampgroundTableComponent.MAX_SCROLL_PASSES) {
             return;
           }
           requestAnimationFrame(() => requestAnimationFrame(pass));
         };
         pass();
       }

       /**
        * The element that scrolls the list: the list itself on a wide screen, the nearest scrolling
        * ancestor when the list doesn't scroll on its own (under 900px it is overflow: visible), or
        * the page. targetTop is where a card's top should land: just inside that element's top
        * padding (0 for the page).
        */
       private scrollAreaOf(list: HTMLElement): { scroller: Element; targetTop: number } | null {
         for (let el: HTMLElement | null = list; el; el = el.parentElement) {
           const style = getComputedStyle(el);
           if (/(auto|scroll)/.test(style.overflowY) && el.scrollHeight > el.clientHeight) {
             return { scroller: el, targetTop: el.getBoundingClientRect().top + parseFloat(style.paddingTop) };
           }
         }
         const page = document.scrollingElement;
         return page ? { scroller: page, targetTop: 0 } : null;
       }

     ```
  `afterNextRender` is still imported and used. Nothing in the template or styles changes: `content-visibility: auto` and `contain-intrinsic-size: auto 80px` stay (spec 3, change #2).

- [x] **Step 2: Verify.**
  ```bash
  F=src/app/shared/ui/campground-table/campground-table.component.ts
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local
  # expect: "Application bundle generation complete", no errors (the existing budget and ESM warnings are fine)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: five lines starting PASS (1–5), then "SCROLL CHECK PASSED: 5 of 5.", then "exit 0"
  grep -c "scrollIntoView(" "$F"
  # expect: 1 (only revealCard, for clicks in the list)
  for s in "requestAnimationFrame(() => requestAnimationFrame(pass))" "calm >= 2" "MAX_SCROLL_PASSES = 10" "private scrollAreaOf(list: HTMLElement)" "this.clickedId = c.id;"; do grep -cF "$s" "$F"; done
  # expect: 1 on each of the five lines
  git diff --name-only "$(git merge-base main HEAD)" -- src/ ralphloop/ supabase/ ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: exactly src/app/shared/ui/campground-table/campground-table.component.ts
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED"
  ```
  Re-read spec 3 change #12.

- [x] **Step 3: Commit.** `git commit -m "Task 10: a card selected from the map lands with its top in view (spec 3, change #12)"`

**QC (for Shawn, in the browser):**
- Finder, **Miles: All**. Zoom the map to a campground far from you (say, California), click its marker, then **"View details ▸"**: the list jumps straight to that card, and its name, heart and **+** are at the top of the list.
- Signed in, the same with **"Add to trip…"**: the card opens with the trip picker, top in view.
- A narrow window (under 900px) or a phone: the same; the card's top is at the top of the screen.
- Clicking a card in the list itself still just opens it, as before (the list moves only if the opened card doesn't fit).
- "View details ▸" on the **farthest** campground: the list scrolls to its end with that card fully in view.
- Favorites: clicking cards in the list works as before.

---

## Task 11: Forge Outdoors · Campsites header (spec 2, change #6)

> Added 2026-11-16 (Shawn; spec 2, **Change #6**). Tasks 1–10 are done and merged; this task rebrands the app shell: the brand pack's colors and font, the new header, and tab titles. Branding only: no route, guard, nav item or behavior changes. Read spec 2's **Change #6** and `docs/superpowers/Design.md`'s **Nav bar** section first.

**Files:** Create: `src/app/core/services/brand-title.strategy.ts`. Modify: `src/index.html`, `src/styles.scss`, `src/app/app.html`, `src/app/app.scss`, `src/app/app.config.ts`, `src/app/app.routes.ts`, `src/app/features/about/about.component.html`. No other file. `public/forge-outdoors-badge.svg` (the brand pack's badge) came with this plan; never edit it.

**Interfaces:** Consumes: `supabase.session()`, `userService.profile()`, `routerLink` / `routerLinkActive` in `app.html` (Task 2, unchanged). Produces: the `--rt-teal-deep` token; `SITE_TITLE` and `BrandTitleStrategy` (`src/app/core/services/brand-title.strategy.ts`); a `title` on every route but the Finder. No component input, output or service changes.

**Check script:** `ralphloop/header-check.mjs` (Lisa, 2026-11-16; like `scroll-check.mjs`, it's the loop's, so never edit it). It loads the production build in headless Chromium, signed out at 1280px and 390px, as the admin on `/trips` (both widths) and `/admin`, and as Pat on their first trip, and judges seven cases: 1 tab titles (all twelve routes), 2 brand (badge, wordmark, label), 3 no "Campsite Finder", 4 contrast ≥ 4.5:1 for every nav link, user pill, nav button and the label (and each link and pill on hover), 5 tap height ≥ 44px, 6 the brand tokens (and the four unchanged ones) and Archivo, 7 fit (nothing scrolls sideways at 390px; one row at 1280px signed out and as the admin, at 1100px as the admin and at 1024px signed out). Case 4 also measures the red primary buttons on `/login`. Exit 0 all pass, 1 a case fails, 2 the check couldn't run. It needs the local stack and the dev seed, which the gate restores, and Google Fonts (which the console check already loads).

- [x] **Step 1: Prove the check fails, then switch the tokens, the font and the tab title.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/; then
    npx ng build --configuration production,local
    node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1 titles", "FAIL 2 brand", "FAIL 3 old name", "FAIL 4 contrast", "FAIL 5 tap size", "FAIL 6 tokens and font" and "PASS 7 fit", then "HEADER CHECK FAILED: 6 of 7.", then "exit 1"
  ```
  If it ends `exit 2` (an `ERROR` line: the stack, the seed or Google Fonts didn't answer), run the `node ralphloop/header-check.mjs …` line **once more**; a blip passes the second time. Anything else, or `exit 2` twice (`HEADER CHECK PASSED`, a build error, a different FAIL/PASS pattern): stop and write a `BLOCKED:` line (rule 6). The check, the seed, the stack or the network isn't what this plan expects.

  **Then:**
  1. In `src/styles.scss`, replace the comment line that starts `/* '50s road-trip design tokens` and the whole `:root { … }` block after it (through its closing `}`) with exactly:
     ```scss
     /* '50s road-trip design tokens. Colors and fonts follow the Forge Outdoors brand pack (spec 2, change #6); see docs/superpowers/Design.md */
     :root {
       --rt-paper: #f3e9d2;
       --rt-card: #fbf4e4;
       --rt-cream: #f5ead6;
       --rt-ink: #2b2420;
       --rt-teal: #2f8f89;
       --rt-teal-deep: #1f6b66;
       --rt-cherry: #b8381f;
       --rt-cherry-dark: #9a2e1d;
       --rt-mustard: #e8a93a;
       --rt-mustard-dark: #d4952a;
       --rt-sand: #e7dcc2;

       --rt-script: 'Yellowtail', cursive;
       --rt-display: 'Alfa Slab One', serif;
       --rt-body: 'Archivo', system-ui, sans-serif;
     }
     ```
     Nothing else in `styles.scss` changes.
  2. In `src/index.html`, change exactly two lines:
     - `<title>Campsite Finder</title>` → `<title>Campsites · Forge Outdoors</title>`
     - in the Google Fonts `<link>`, `family=Work+Sans:wght@400;500;600;700` → `family=Archivo:wght@400..800` (the rest of the URL stays: `family=Yellowtail&family=Alfa+Slab+One&…&display=swap`).
  3. Four colors further down `src/styles.scss` are hard-coded from the old palette. Make them follow the tokens (exactly these lines; the blue current-location marker, `#2563eb`, `#fff` and `rgba(37, 99, 235, 0.4)`, stays):
     - `    background: rgba(198, 58, 47, 0.08);` → `    background: color-mix(in srgb, var(--rt-cherry) 8%, transparent);`
     - `    color: rgba(43, 37, 34, 0.55);` → `    color: color-mix(in srgb, var(--rt-ink) 55%, transparent);`
     - both `    background: #f0e5cc;` lines (the `rt-btn` and `rt-text-btn` hovers) → `    background: color-mix(in srgb, var(--rt-cream), var(--rt-ink) 8%);`

- [x] **Step 2: The Forge Outdoors header.**
  1. Replace the whole of `src/app/app.html` with (the badge `public/forge-outdoors-badge.svg` is already in the repo, added with this plan; don't edit it):
     ```html
     <nav class="app-nav">
       <a class="brand" routerLink="/" aria-label="Forge Outdoors Campsites, home">
         <img class="brand-badge" src="forge-outdoors-badge.svg" alt="" width="60" height="60" />
         <span class="wordmark">Forge Outdoors</span>
       </a>
       <span class="section-label">Campsites</span>
       <div class="nav-main">
         <a class="nav-link" routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Finder</a>
         <a class="nav-link" routerLink="/favorites" routerLinkActive="active">Favorites</a>
         <a class="nav-link" routerLink="/trips" routerLinkActive="active">Trips</a>
         <a class="nav-link" routerLink="/about" routerLinkActive="active">About Us</a>
       </div>
       <div class="nav-user">
         @if (supabase.session()) {
           <a class="nav-pill" routerLink="/account" routerLinkActive="active">Account</a>
           @if (userService.profile()?.role === 'admin') {
             <a class="nav-pill" routerLink="/admin" routerLinkActive="active">Admin</a>
           }
           <button type="button" class="rt-btn rt-btn--mustard rt-btn--shadow sign-out-button" (click)="supabase.signOut()">
             Sign out
           </button>
         } @else {
           <a class="nav-pill" routerLink="/login">Sign in</a>
         }
       </div>
     </nav>
     <main class="app-main"><router-outlet /></main>
     ```
  2. Replace the whole of `src/app/app.scss` with:
     ```scss
     :host {
       height: 100vh;
       display: flex;
       flex-direction: column;
       overflow: hidden;
     }

     /* The Forge Outdoors header (spec 2, change #6). */
     .app-nav {
       flex: none;
       display: flex;
       flex-wrap: wrap;
       align-items: center;
       gap: 8px 12px;
       min-width: 0;
       min-height: 84px;
       padding: 12px 24px;
       box-sizing: border-box;
       background: var(--rt-teal);
       border-bottom: 4px solid var(--rt-ink);
     }

     .brand {
       display: flex;
       align-items: center;
       gap: 12px;
       text-decoration: none;
     }

     .brand-badge {
       display: block;
       width: 60px;
       height: 60px;
     }

     .wordmark {
       font-family: var(--rt-script);
       font-size: 40px;
       line-height: 1;
       color: var(--rt-cream);
       text-shadow: 3px 3px 0 var(--rt-cherry);
       white-space: nowrap;
     }

     .section-label {
       padding: 4px 12px;
       border: 3px solid var(--rt-ink);
       border-radius: 999px;
       background: var(--rt-mustard);
       color: var(--rt-ink);
       font-family: var(--rt-display);
       font-size: 15px;
       line-height: 1.2;
       letter-spacing: 2px;
       text-transform: uppercase;
       white-space: nowrap;
     }

     .nav-main {
       display: flex;
       flex-wrap: wrap;
       gap: 6px;
     }

     /* Small text on --rt-teal fails contrast, so every link sits on a deep-teal pill (cream 5.3:1). */
     .nav-link,
     .nav-pill {
       display: inline-flex;
       align-items: center;
       box-sizing: border-box;
       min-height: 44px;
       padding: 0 12px;
       border: 2px solid var(--rt-ink);
       border-radius: 999px;
       background: var(--rt-teal-deep);
       color: var(--rt-cream);
       font-size: 13px;
       font-weight: 800;
       letter-spacing: 1px;
       text-transform: uppercase;
       text-decoration: none;
       white-space: nowrap;

       &:hover {
         background: var(--rt-ink);
         color: var(--rt-cream);
       }

       &.active {
         background: var(--rt-mustard);
         color: var(--rt-ink);
       }
     }

     .nav-user {
       margin-left: auto;
       display: flex;
       flex-wrap: wrap;
       gap: 6px;
       align-items: center;
     }

     .app-main {
       flex: 1;
       min-height: 0;
       overflow-y: auto;
       overflow-x: hidden;
       display: flex;
       flex-direction: column;
     }

     /* Between phone and wide screens the static section label gives way, so the header keeps one row. */
     @media (640px < width < 1240px) {
       .section-label {
         display: none;
       }
     }

     @media (max-width: 900px) {
       .app-nav {
         padding: 12px 16px;
       }
     }

     @media (max-width: 640px) {
       .app-nav {
         gap: 8px 10px;
       }

       .brand {
         gap: 10px;
       }

       .brand-badge {
         width: 40px;
         height: 40px;
       }

       .wordmark {
         font-size: 30px;
         text-shadow: 2px 2px 0 var(--rt-cherry);
       }

       .section-label {
         padding: 3px 10px;
         border-width: 2px;
         font-size: 11px;
         letter-spacing: 2px;
       }
     }
     ```
  The spacing is tuned, and the label hides above 640px and below 1240px, so the header stays on one row at 1280px and 1100px as the admin and at 1024px signed out (case 7). Don't loosen it. Every color is a `var(--rt-…)` token (`style-task.md`).

- [x] **Step 3: Tab titles and the About page.**
  1. Create `src/app/core/services/brand-title.strategy.ts`:
     ```ts
     import { Injectable, inject } from '@angular/core';
     import { Title } from '@angular/platform-browser';
     import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

     /** The end of every tab title (spec 2, change #6). */
     export const SITE_TITLE = 'Campsites · Forge Outdoors';

     /** Tab titles: "<route title> · Campsites · Forge Outdoors", or just the suffix for a route without one. */
     @Injectable({ providedIn: 'root' })
     export class BrandTitleStrategy extends TitleStrategy {
       private readonly title = inject(Title);

       override updateTitle(snapshot: RouterStateSnapshot): void {
         const page = this.buildTitle(snapshot);
         this.title.setTitle(page ? `${page} · ${SITE_TITLE}` : SITE_TITLE);
       }
     }
     ```
  2. In `src/app/app.config.ts`, make exactly these three edits (the PrimeNG block stays as it is):
     - `import { provideRouter } from '@angular/router';` → `import { TitleStrategy, provideRouter } from '@angular/router';`
     - after `import { routes } from './app.routes';`, add the line `import { BrandTitleStrategy } from './core/services/brand-title.strategy';`
     - after `    provideRouter(routes),`, add the line `    { provide: TitleStrategy, useClass: BrandTitleStrategy },`
  3. Replace the whole of `src/app/app.routes.ts` with (each route as before, plus a `title` on every route but the Finder):
     ```ts
     import { Routes } from '@angular/router';
     import { adminGuard } from './core/guards/admin.guard';
     import { authGuard } from './core/guards/auth.guard';
     import { guestGuard } from './core/guards/guest.guard';

     export const routes: Routes = [
       {
         path: '',
         loadComponent: () => import('./features/finder/finder.component').then((m) => m.FinderComponent),
       },
       {
         path: 'favorites',
         title: 'Favorites',
         loadComponent: () => import('./features/favorites/favorites.component').then((m) => m.FavoritesComponent),
         canActivate: [authGuard],
       },
       {
         path: 'trips',
         title: 'Trips',
         loadComponent: () => import('./features/trips/trips-list.component').then((m) => m.TripsListComponent),
         canActivate: [authGuard],
       },
       {
         path: 'trips/:id',
         title: 'Trip',
         loadComponent: () => import('./features/trips/trip-detail.component').then((m) => m.TripDetailComponent),
         canActivate: [authGuard],
       },
       {
         path: 'account',
         title: 'Account',
         loadComponent: () => import('./features/account/account.component').then((m) => m.AccountComponent),
         canActivate: [authGuard],
       },
       {
         path: 'admin',
         title: 'Admin',
         loadComponent: () => import('./features/admin/admin.component').then((m) => m.AdminComponent),
         canActivate: [adminGuard],
       },
       {
         path: 'login',
         title: 'Sign in',
         loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
         canActivate: [guestGuard],
       },
       {
         path: 'signup',
         title: 'Sign up',
         loadComponent: () => import('./features/auth/signup.component').then((m) => m.SignupComponent),
         canActivate: [guestGuard],
       },
       {
         path: 'forgot-password',
         title: 'Forgot password',
         loadComponent: () => import('./features/auth/forgot-password.component').then((m) => m.ForgotPasswordComponent),
       },
       {
         path: 'reset-password',
         title: 'Reset password',
         loadComponent: () => import('./features/auth/reset-password.component').then((m) => m.ResetPasswordComponent),
       },
       {
         path: 'about',
         title: 'About Us',
         loadComponent: () => import('./features/about/about.component').then((m) => m.AboutComponent),
       },
       {
         path: '**',
         title: 'Page not found',
         loadComponent: () => import('./features/not-found/not-found.component').then((m) => m.NotFoundComponent),
       },
     ];
     ```
  4. In `src/app/features/about/about.component.html`, `<div class="eyebrow">Campsite Finder</div>` → `<div class="eyebrow">Forge Outdoors · Campsites</div>`.

- [x] **Step 4: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local
  # expect: "Application bundle generation complete", no errors (the existing initial-budget warning is fine)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: seven lines starting PASS (1–7), then "HEADER CHECK PASSED: 7 of 7.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  grep -nE '#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(' src/app/app.scss src/app/app.html src/app/core/services/brand-title.strategy.ts; echo "grep exit $?"
  # expect: no matches, then "grep exit 1"
  grep -rniE 'campsite finder|work sans|--fo-' src/; echo "grep exit $?"
  # expect: no matches, then "grep exit 1"
  grep -nE 'rgba?\(' src/styles.scss
  # expect: exactly one line, the one holding "rgba(37, 99, 235, 0.4)"
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/styles.scss | grep -vE '^[0-9]+:  --rt-'
  # expect: exactly three lines, the current-location marker's: two holding "#2563eb" and one holding "#fff"
  sha256sum public/forge-outdoors-badge.svg
  # expect: 409eb7e5ae9c39482289ac71d3b8276dae089594e3e233c4637f2f4daad6d584 (unchanged since this plan added it)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these eight lines (the whole tree, not just src/):
  #   src/app/app.config.ts
  #   src/app/app.html
  #   src/app/app.routes.ts
  #   src/app/app.scss
  #   src/app/core/services/brand-title.strategy.ts
  #   src/app/features/about/about.component.html
  #   src/index.html
  #   src/styles.scss
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing (no stray or untracked files; environment.local.ts and dist/ are gitignored)
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED"
  ```
  Re-read spec 2 change #6 and run `style-task.md`'s self-check.

- [x] **Step 5: Commit.** `git commit -m "Task 11: Forge Outdoors · Campsites header, brand tokens and tab titles (spec 2, change #6)"`

**QC (for Shawn, in the browser):**
- Finder on a wide screen (1280px or more), signed in as the admin: badge, "Forge Outdoors", the CAMPSITES pill, then FINDER / FAVORITES / TRIPS / ABOUT US and ACCOUNT / ADMIN / Sign out, all on **one row**. The map is as tall as before, give or take about 12px.
- Narrow the window to a tablet or small laptop (about 1050px up to 1240px): the CAMPSITES pill disappears and the header stays on one row. It wraps at about the same width as before as the admin (about 1050px), and a little earlier signed out (about 830px, against 775px before).
- The current page's link is mustard; the others are deep teal and turn dark brown on hover. Everything reads easily.
- A phone (or a window under 640px): smaller badge and wordmark, and the links wrap onto rows (no menu button). Nothing scrolls sideways. The header is about 26px taller than before, because the links are now 44px tall tap targets.
- The browser tab: "Campsites · Forge Outdoors" on the Finder, "Favorites · Campsites · Forge Outdoors" on Favorites, "Trip · …" on a trip. The tab icon is still the Farmer-Forge F.
- Body text is Archivo now, not Work Sans. Look over the Finder list, a trip and the Account page: the text should look a little sturdier, and nothing overflows its card or button.
- The cream (inputs, light buttons, expanded cards) is slightly warmer and darker than before. Account and Admin inputs still stand out from their cards.
- The red is a little deeper (`#b8381f`): the Sign in / Save buttons, page titles and links. Cream on the red buttons now reads at 4.9:1 (it was 4.8:1).
- About page: the eyebrow reads "Forge Outdoors · Campsites".

---

## Task 12: A switch to maximize or reduce the map (spec 3, change #13)

> Added 2026-11-21 (Shawn; spec 3, **Change #13**; `docs/next-loop-bugs.md` item 8). Tasks 1–11 are done and merged. This task adds a maximize / reduce switch to the shared map and layout (Finder, Favorites, Trip detail). Read spec 3's **Change #13** and `docs/superpowers/Design.md`'s **Map-and-list page** row and **Leaflet** line first (this plan already added `rt-map-layout--max` and `.map-size-toggle` there).

**Files:** Create: `src/app/core/services/map-size.service.ts`. Modify: `src/app/shared/ui/campground-map/campground-map.component.ts`, `src/styles.scss`, `src/app/app.scss`, `src/app/features/finder/finder.component.html`, `src/app/features/finder/finder.component.ts`, `src/app/features/favorites/favorites.component.html`, `src/app/features/favorites/favorites.component.ts`, `src/app/features/trips/trip-detail.component.html`, `src/app/features/trips/trip-detail.component.ts`. No other file.

**Interfaces:** Consumes: `app-campground-map`'s inputs and outputs, its `ResizeObserver` → `invalidateSize()` (Task 5, unchanged), `rt-map-layout` / `rt-side` / `rt-map-frame` (Task 2), the Finder's `viewDetails` / `addToTrip` handlers (Task 6, unchanged). Produces: `MapSizeService` (`maximized: Signal<boolean>`, `toggle()`, `reduce()`; `sessionStorage` key `campsite-finder.map-maximized`), the CSS modifier `rt-map-layout--max`, the Leaflet control `.map-size-toggle`, and `.app-main` as a size container.

**Check script:** `ralphloop/map-check.mjs` (Lisa, 2026-11-21; like `scroll-check.mjs`, it's the loop's, so never edit it). It loads the production build in headless Chromium against the local stack and the dev seed and judges six cases: 1 the switch on every map page (top-right, named "Enlarge map", tooltip, the maximize icon, list showing), it maximizes on each, and on Favorites a popup's "View details ▸" leaves the map big; 2 at 1280px the switch hides the list, the map takes the full width, Leaflet follows its container, zoom unchanged and center within 2px, back again, and Space on the focused switch maximizes it; 3 at 390px the map grows at least 100px taller, fits the scrolling area under the header and is scrolled fully into view, with nothing scrolling sideways (page or `.app-main`), and back again; 4 from the maximized map, "View details ▸" (signed out, 1280px and 390px) and "Add to trip…" (admin) bring the list back with that card open and in view; 5 remembered across a reload (Leaflet fits the big map; at 390px it's fully in view) and on Favorites in the same tab, not in a new tab; 6 no console errors. Exit 0 all pass, 1 a case fails, 2 the check couldn't run (including a missing build, or only network errors in the console).

- [x] **Step 1: Prove the check fails, then add the shared setting.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1 switch on every map page", "FAIL 2 maximize and reduce at 1280px", "FAIL 3 maximize and reduce at 390px", "FAIL 4 a popup action brings the list back", "FAIL 5 remembered for the tab" and "PASS 6 no console errors", then "MAP CHECK FAILED: 5 of 6.", then "exit 1"
  ```
  The build fetches Google Fonts to inline them, and a network blip fails it ("Inlining of fonts failed"); the loop retries it up to three times. If the check ends `exit 2` (an `ERROR` line: no build, the stack or the seed didn't answer, or only network errors in the console), run the `node ralphloop/map-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then** create `src/app/core/services/map-size.service.ts`:
     ```ts
     import { Injectable, signal } from '@angular/core';

     const STORAGE_KEY = 'campsite-finder.map-maximized';

     /**
      * Whether the map pages (Finder, Favorites, Trip detail) show the map at full width with the
      * list hidden (spec 3, change #13). Remembered for the browser tab, like the Finder's saved state.
      */
     @Injectable({ providedIn: 'root' })
     export class MapSizeService {
       private readonly state = signal(MapSizeService.load());
       readonly maximized = this.state.asReadonly();

       toggle(): void {
         this.set(!this.state());
       }

       reduce(): void {
         this.set(false);
       }

       private set(value: boolean): void {
         this.state.set(value);
         try {
           sessionStorage.setItem(STORAGE_KEY, value ? '1' : '0');
         } catch {
           // No storage (a private window): the choice lasts until the page reloads.
         }
       }

       private static load(): boolean {
         try {
           return sessionStorage.getItem(STORAGE_KEY) === '1';
         } catch {
           return false;
         }
       }
     }
     ```

- [x] **Step 2: The switch on the map, and the layout.**
  1. Replace the whole of `src/app/shared/ui/campground-map/campground-map.component.ts` with (as before, plus: `MapSizeService`, `host`/`injector`, the `sizeButton` field, an effect that repaints the switch, `addSizeControl` (click and Space toggle it), `bringMapIntoView` (under 900px a maximize, or a page that opens already maximized, scrolls the map's frame to the top of the scrolling area), and `paintSizeButton`; the popup buttons are unchanged, since bringing the list back is the Finder's job, Step 3):
     ```ts
     import {
       afterNextRender,
       AfterViewInit,
       Component,
       effect,
       ElementRef,
       inject,
       Injector,
       input,
       OnDestroy,
       output,
       untracked,
       viewChild,
     } from '@angular/core';
     import * as L from 'leaflet';
     import 'leaflet.markercluster';
     import { Campground, hasLocation } from '../../../core/models/campground.model';
     import { Coordinates } from '../../../core/services/campgrounds.service';
     import { MapSizeService } from '../../../core/services/map-size.service';
     import { SupabaseService } from '../../../core/services/supabase.service';

     L.Icon.Default.imagePath = '';
     L.Icon.Default.mergeOptions({
       iconUrl: 'marker-icon.png',
       iconRetinaUrl: 'marker-icon-2x.png',
       shadowUrl: 'marker-shadow.png',
     });

     const US_CENTER: L.LatLngTuple = [39.8283, -98.5795];

     @Component({
       selector: 'app-campground-map',
       template: `<div #mapEl class="campground-map"></div>`,
       styleUrl: './campground-map.component.scss',
     })
     export class CampgroundMapComponent implements AfterViewInit, OnDestroy {
       private readonly supabase = inject(SupabaseService);
       private readonly mapSize = inject(MapSizeService);
       private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
       private readonly injector = inject(Injector);

       readonly campgrounds = input.required<Campground[]>();
       readonly selectedId = input<string | null>(null);
       readonly ordered = input(false);
       readonly fitToCampgrounds = input(false);
       readonly searchLocation = input<Coordinates | null>(null);
       readonly allowLocationPick = input(false);

       readonly viewDetails = output<string>();
       readonly addToTrip = output<string>();
       readonly locationPick = output<Coordinates>();

       private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');

       private map: L.Map | null = null;
       private cluster: L.MarkerClusterGroup | null = null;
       private route: L.Polyline | null = null;
       private locationMarker: L.Marker | null = null;
       private resizeObserver: ResizeObserver | null = null;
       private sizeButton: HTMLAnchorElement | null = null;
       private markers = new Map<string, L.Marker>();
       private lookup = new Map<string, Campground>();
       private ready = false;

       constructor() {
         effect(() => {
           const list = this.campgrounds();
           const ordered = this.ordered();
           const fit = this.fitToCampgrounds();
           if (!this.ready) {
             return;
           }
           untracked(() => this.renderMarkers(list, ordered, fit));
         });

         effect(() => {
           const id = this.selectedId();
           if (!this.ready || !id) {
             return;
           }
           untracked(() => this.centreOn(id));
         });

         effect(() => {
           const loc = this.searchLocation();
           if (!this.ready) {
             return;
           }
           untracked(() => this.renderSearchLocation(loc));
         });

         effect(() => {
           this.mapSize.maximized();
           untracked(() => this.paintSizeButton());
         });
       }

       ngAfterViewInit(): void {
         const map = L.map(this.mapEl().nativeElement).setView(US_CENTER, 6);
         this.map = map;
         L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
           attribution: '&copy; OpenStreetMap contributors',
         }).addTo(map);
         // leaflet.markercluster attaches markerClusterGroup to the global Leaflet object (window.L).
         // In production builds the bundler's `import * as L` copy is taken before that, so call it there.
         this.cluster = (window as unknown as { L: typeof L }).L.markerClusterGroup({ chunkedLoading: true });
         map.addLayer(this.cluster);

         map.on('contextmenu', (e: L.LeafletMouseEvent) => {
           if (this.allowLocationPick()) {
             this.openPickPopup(e.latlng);
           }
         });

         this.addSizeControl(map);
         if (this.mapSize.maximized()) {
           // Restored big (a reload, or another map page in this tab): show it, as a click would.
           afterNextRender(() => this.bringMapIntoView(), { injector: this.injector });
         }

         this.resizeObserver = new ResizeObserver(() => map.invalidateSize());
         this.resizeObserver.observe(this.mapEl().nativeElement);

         this.ready = true;
         this.renderMarkers(this.campgrounds(), this.ordered(), this.fitToCampgrounds());
         this.renderSearchLocation(this.searchLocation());
         const id = this.selectedId();
         if (id) {
           this.centreOn(id);
         }
       }

       ngOnDestroy(): void {
         this.resizeObserver?.disconnect();
         this.map?.remove();
         this.map = null;
       }

       private renderMarkers(list: Campground[], ordered: boolean, fit: boolean): void {
         const map = this.map;
         const cluster = this.cluster;
         if (!map || !cluster) {
           return;
         }
         cluster.clearLayers();
         this.route?.remove();
         this.route = null;
         this.markers = new Map();
         this.lookup = new Map(list.map((c) => [c.id, c]));

         const batch: L.Marker[] = [];
         const points: L.LatLngTuple[] = [];
         list.forEach((c, index) => {
           if (!hasLocation(c)) {
             return;
           }
           const marker = ordered
             ? L.marker([c.lat, c.lng], {
                 icon: L.divIcon({
                   className: 'trip-stop-marker',
                   html: String(index + 1),
                   iconSize: [28, 28],
                 }),
               })
             : L.marker([c.lat, c.lng]);
           marker.bindPopup(() => this.buildPopup(c, marker));
           marker.on('click', () => {
             map.setView([c.lat, c.lng], Math.max(12, map.getZoom()));
           });
           this.markers.set(c.id, marker);
           batch.push(marker);
           points.push([c.lat, c.lng]);
         });
         cluster.addLayers(batch);

         if (ordered) {
           if (points.length >= 2) {
             this.route = L.polyline(points).addTo(map);
           }
         }
         if ((ordered || fit) && points.length > 0) {
           map.fitBounds(L.latLngBounds(points), { padding: [32, 32] });
         }
       }

       private buildPopup(c: Campground, marker: L.Marker): HTMLElement {
         const root = document.createElement('div');
         const title = document.createElement('strong');
         title.textContent = c.name;
         root.appendChild(title);

         const details = document.createElement('button');
         details.type = 'button';
         details.className = 'view-details-button';
         details.textContent = 'View details ▸';
         details.addEventListener('click', () => {
           marker.closePopup();
           this.viewDetails.emit(c.id);
         });
         root.appendChild(document.createElement('br'));
         root.appendChild(details);

         if (this.supabase.session()) {
           const add = document.createElement('button');
           add.type = 'button';
           add.className = 'view-details-button';
           add.textContent = 'Add to trip…';
           add.addEventListener('click', () => {
             marker.closePopup();
             this.addToTrip.emit(c.id);
           });
           root.appendChild(document.createElement('br'));
           root.appendChild(add);
         }
         return root;
       }

       private centreOn(id: string): void {
         const map = this.map;
         const c = this.lookup.get(id);
         const marker = this.markers.get(id);
         if (!map || !c || !marker || !hasLocation(c)) {
           return;
         }
         map.setView([c.lat, c.lng], Math.max(12, map.getZoom()));
         this.cluster?.zoomToShowLayer(marker, () => undefined);
       }

       /**
        * The maximize / reduce switch (spec 3, change #13): a Leaflet control bar, top-right, built
        * like Leaflet's own zoom buttons (an <a role="button"> in a .leaflet-bar) so it looks like them.
        */
       private addSizeControl(map: L.Map): void {
         const SizeControl = L.Control.extend({
           onAdd: () => {
             const bar = L.DomUtil.create('div', 'leaflet-bar leaflet-control');
             const button = L.DomUtil.create('a', 'map-size-toggle', bar);
             button.href = '#';
             button.setAttribute('role', 'button');
             L.DomUtil.create('span', 'pi', button).setAttribute('aria-hidden', 'true');
             L.DomEvent.disableClickPropagation(bar);
             const toggle = (e: Event): void => {
               L.DomEvent.preventDefault(e);
               this.mapSize.toggle();
               if (this.mapSize.maximized()) {
                 afterNextRender(() => this.bringMapIntoView(), { injector: this.injector });
               }
             };
             L.DomEvent.on(button, 'click', toggle);
             // An <a> answers Enter only; a button also answers Space.
             L.DomEvent.on(button, 'keydown', (e) => {
               if ((e as KeyboardEvent).key === ' ') {
                 toggle(e);
               }
             });
             this.sizeButton = button;
             this.paintSizeButton();
             return bar;
           },
         });
         new SizeControl({ position: 'topright' }).addTo(map);
       }

       /**
        * Under 900px the map stacks above the list, so the big map grows below the fold: scroll its
        * frame to the top of the scrolling area, so maximizing shows the map at once (spec 3, change #13).
        */
       private bringMapIntoView(): void {
         if (window.matchMedia('(max-width: 900px)').matches) {
           (this.host.nativeElement.closest('.rt-map-frame') ?? this.host.nativeElement).scrollIntoView({ block: 'start' });
         }
       }

       private paintSizeButton(): void {
         const button = this.sizeButton;
         if (!button) {
           return;
         }
         const max = this.mapSize.maximized();
         // A toggle keeps one name; aria-pressed says whether it's on. The tooltip says what a click does.
         button.setAttribute('aria-pressed', String(max));
         button.setAttribute('aria-label', 'Enlarge map');
         button.title = max ? 'Show list' : 'Enlarge map';
         const icon = button.querySelector('.pi');
         icon?.classList.toggle('pi-window-maximize', !max);
         icon?.classList.toggle('pi-window-minimize', max);
       }

       private renderSearchLocation(loc: Coordinates | null): void {
         const map = this.map;
         if (!map) {
           return;
         }
         this.locationMarker?.remove();
         this.locationMarker = null;
         if (!loc) {
           return;
         }
         this.locationMarker = L.marker([loc.lat, loc.lng], {
           icon: L.divIcon({ className: 'current-location-marker', iconSize: [16, 16] }),
           zIndexOffset: -1000,
         })
           .bindTooltip('Your search location')
           .addTo(map);
         map.setView([loc.lat, loc.lng], 9);
       }

       private openPickPopup(latlng: L.LatLng): void {
         const map = this.map;
         if (!map) {
           return;
         }
         const root = document.createElement('div');
         const coords = document.createElement('div');
         coords.textContent = `${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)}`;
         root.appendChild(coords);
         const button = document.createElement('button');
         button.type = 'button';
         button.className = 'view-details-button';
         button.textContent = 'Search from here';
         button.addEventListener('click', () => {
           map.closePopup();
           this.locationPick.emit({ lat: latlng.lat, lng: latlng.lng });
         });
         root.appendChild(button);
         L.popup().setLatLng(latlng).setContent(root).openOn(map);
       }
     }
     ```
  2. In `src/styles.scss`, make exactly these four edits:
     - right **before** the line `@media (max-width: 900px) {` that follows `.rt-scroll-list { … }` (the one whose first rule is `.rt-map-layout {`), insert:
       ```scss
       /* Map maximized (spec 3, change #13): the list column hides and the map takes the width. */
       .rt-map-layout--max {
         grid-template-columns: minmax(0, 1fr);
       }

       .rt-map-layout--max .rt-side {
         display: none;
       }

       ```
     - inside that same `@media (max-width: 900px)` block, in its `.rt-map-layout { … }` rule, replace the line `    padding: 16px;` with the two lines `    --rt-map-pad: 16px;` and `    padding: var(--rt-map-pad);`;
     - in the same block, right **after** its `.rt-map-frame { height: 45vh; }` rule, insert:
       ```scss

         /* Stacked: the big map takes the height of the scrolling area under the header (.app-main is
            then a size container), less the layout's padding; a maximize scrolls it into view. */
         .rt-map-layout--max .rt-map-frame {
           height: calc(100cqh - 2 * var(--rt-map-pad));
         }
       ```
     - right **before** the line `.view-details-button {`, insert:
       ```scss
       /* The map's maximize / reduce switch (spec 3, change #13): Leaflet's .leaflet-bar a gives the look. */
       .map-size-toggle .pi {
         font-size: 14px;
       }

       ```
  3. In `src/app/app.scss`, right **before** its line `@media (max-width: 900px) {`, insert:
     ```scss
     /* Under 900px a maximized map sizes itself to the scrolling area (spec 3, change #13), so only
        then is .app-main a size container. */
     @media (max-width: 900px) {
       .app-main:has(.rt-map-layout--max) {
         container-type: size;
       }
     }

     ```
  Every color stays a token; the switch takes Leaflet's own control look (`style-task.md`; Leaflet's look never changes).

- [x] **Step 3: The three map pages follow the setting.**
  In each of `src/app/features/finder/finder.component.*`, `src/app/features/favorites/favorites.component.*` and `src/app/features/trips/trip-detail.component.*`:
  1. In the `.html`, change the one `<div class="rt-map-layout">` opening tag (keep its indentation) to `<div class="rt-map-layout" [class.rt-map-layout--max]="mapSize.maximized()">`.
  2. In the `.ts`, add the line `import { MapSizeService } from '../../core/services/map-size.service';` after the last `import` statement, and add `  protected readonly mapSize = inject(MapSizeService);` as the last of the class's `private readonly … = inject(…)` lines at the top of the class (`inject` is already imported in all three).
  3. In `src/app/features/finder/finder.component.ts` only, make the first lines of `viewDetails(id: string)` (which `addToTrip` also calls) bring the list back:
     ```ts
       protected viewDetails(id: string): void {
         // From the big map, the list comes back so the card can open (spec 3, change #13).
         this.mapSize.reduce();
     ```
     The rest of the method is unchanged. Favorites and Trip detail don't act on the map's popup buttons (as before), so their big map stays big.

- [x] **Step 4: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" within three tries, no errors (the existing initial-budget warning is fine; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: six lines starting PASS (1–6), then "MAP CHECK PASSED: 6 of 6.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10's behavior is unchanged)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0" (Task 11's header is unchanged)
  grep -nE '#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(' src/app/core/services/map-size.service.ts src/app/shared/ui/campground-map/campground-map.component.ts src/app/app.scss; echo "grep exit $?"
  # expect: no matches, then "grep exit 1"
  grep -cE 'rgba?\(' src/styles.scss
  # expect: 1 (the location marker's focus ring, as before)
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/styles.scss | grep -vcE '^[0-9]+:  --rt-'
  # expect: 3 (the popup button's and the location marker's colors, as before)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these ten lines:
  #   src/app/app.scss
  #   src/app/core/services/map-size.service.ts
  #   src/app/features/favorites/favorites.component.html
  #   src/app/features/favorites/favorites.component.ts
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/trips/trip-detail.component.html
  #   src/app/features/trips/trip-detail.component.ts
  #   src/app/shared/ui/campground-map/campground-map.component.ts
  #   src/styles.scss
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED"
  ```
  Re-read spec 3 change #13 and run `style-task.md`'s self-check.

- [x] **Step 5: Commit.** `git commit -m "Task 12: a switch to maximize or reduce the map (spec 3, change #13)"`

**QC (for Shawn, in the browser):**
- Finder on a laptop: a small button at the map's top-right that looks like the zoom buttons. Click it: the list disappears and the map fills the width; the map doesn't jump. Click again: the list is back.
- With the map big, pan and zoom around a region; click a marker: the bubble opens and the map stays big. Click **"View details ▸"**: the list comes back with that campground's card open at the top. Same with **"Add to trip…"** when signed in (the trip picker opens). On Favorites and a trip, those bubble buttons do nothing, as before, and the map stays big.
- Keyboard: Tab to the switch; Enter or Space flips it.
- Reload the page: the map is still big. Open Favorites and a trip in the same tab: big there too. A new tab starts with the list.
- On a phone: tap the button and the page scrolls so the map fills the screen under the header. Swipes move the map (like a map app); "Show list" at its top-right brings everything back. Nothing scrolls sideways.
- With the map big, the list column's top row is hidden too: on the Finder the count and the location buttons, on Favorites "Plan a trip", on a trip its name and Rename/Delete. "Show list" brings them back.
- The header, the filters and everything else look as before.

---

## Task 13: State-run campgrounds and retired campgrounds (spec 3, change #14)

> Added 2026-11-26 (Shawn; spec 3, **Change #14**; design `~/plans/2026-11-26-campsites-state-parks-osm-design.md` on Lisa, §6.5). Tasks 1–12 are done and merged. The database side is already on `main`, hand-written by Lisa (`0025`–`0026`, PR #56; spec 1, **Fixes** #12): `campgrounds` can now hold state-run campgrounds from OpenStreetMap (`agency = 'STATE'`, `source = 'osm'`), and **retired** ones, which `nearest_campgrounds` leaves out and `get_campgrounds_by_ids` returns with `retired = true`. This task shows them: a sixth agency chip, saved filters that turn it on, a "No longer listed" card and popup, and the OpenStreetMap credit. Read spec 3's **Change #14**, the favorites-trips spec's **Change: retired campgrounds**, and the About section of the admin-about spec first. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production, so Shawn QCs the PR first.

**Files:** Modify: `src/app/core/models/campground.model.ts`, `src/app/core/services/campgrounds.service.ts`, `src/app/core/services/finder-state.service.ts`, `src/app/features/finder/finder.component.ts`, `src/app/shared/ui/campground-table/campground-table.component.ts`, `src/app/shared/ui/campground-map/campground-map.component.ts`, `src/app/shared/ui/campground-detail-panel/campground-detail-panel.component.ts`, `src/styles.scss`, `src/app/features/trips/trip-detail.component.ts`, `src/app/features/trips/trip-detail.component.html`, `src/app/features/about/about.component.html`, `src/app/features/about/about.component.scss`. No other file. (`docs/superpowers/Design.md` already has the disabled `rt-icon-btn` row; this plan added it.)

**Interfaces:** Consumes: `get_campgrounds_by_ids`' `retired boolean` column (`0025`); the dev seed's four sample State campgrounds (`ralphloop/seed-osm.sql`: `osm:node/900000001` "Sample Lake State Park" live and in Pat's favorites, `osm:way/900000002` live, `osm:node/900000003` "Sample Bluff State Park" retired and in Pat's favorites, `osm:node/900000004` "Sample Pines State Forest Campground" retired and the last stop of Pat's trip); `CampgroundTableComponent` (its card + and its "Plan a trip" tick), `CampgroundMapComponent`'s `buildPopup`, `CampgroundDetailPanelComponent`'s link, Trip detail's own stop cards and `addable`, `FinderStateService` (Tasks 5–8, unchanged otherwise). Produces: `Campground.retired: boolean`, `FinderSnapshot.agenciesVersion?: number` (2), `AGENCIES` with `'STATE'` last, `CampgroundTableComponent.plusTitle(c)`, `section.credits` on About, and `rt-icon-btn:disabled`.

**Check script:** `ralphloop/state-check.mjs` (Lisa, 2026-11-26; like `map-check.mjs`, it's the loop's, so never edit it). It loads the production build in headless Chromium against the local stack and the dev seed and judges eight cases: 1 the Finder's agency chips are the five federal ones then `STATE`, on by default, the live sample State campgrounds are in the list with a `STATE` tag and the retired one isn't, and clicking `STATE` removes them and leaves the rest; 2 a saved Finder snapshot with no `agenciesVersion` comes back with `STATE` on and the app then saves `agenciesVersion: 2`, and after clicking `STATE` off (the app's own save) a reload keeps it off; 3 on Favorites (Pat) the retired card shows "No longer listed", its + is disabled at opacity 0.45 and titled "No longer listed: can't be added to a trip", and in "Plan a trip" its tick is disabled, while every live card has none of that (opacity 1); a live State card's panel link reads "Visit website" and federal ones "Reserve on recreation.gov"; 4 on Favorites' map the retired campground's popup has "View details ▸" and no "Add to trip…", and a live one has both; 5 the map's attribution links to `https://www.openstreetmap.org/copyright` with the text "OpenStreetMap"; 6 About's `section.credits` links there and names the Open Database License; 7 on Pat's trip, "Choose a favorite to add..." doesn't offer "Sample Bluff State Park" and still offers a live favorite, and the "Sample Pines State Forest Campground" stop card shows "No longer listed" (and no live stop does); 8 no console errors. Exit 0 all pass, 1 a case fails, 2 the check couldn't run (no build, the stack or the seed missing, or only network errors in the console).

- [x] **Step 1: Prove the check fails, then carry `retired` into the app.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1 State chip on the Finder", "FAIL 2 saved state upgrade", "FAIL 3 retired card on Favorites", "FAIL 4 retired popup on the map", "FAIL 5 OSM attribution link", "FAIL 6 About data credit", "FAIL 7 trip: add list and retired stop" and "PASS 8 no console errors", then "STATE CHECK FAILED: 7 of 8.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line: no build, the stack or the seed didn't answer, or only network errors in the console), run the `node ralphloop/state-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6). An `ERROR … sample OSM campgrounds` line means the dev seed predates `seed-osm.sql`: that's `BLOCKED:` too (the gate reseeds; never write SQL).

  **Then:**
  1. In `src/app/core/models/campground.model.ts`, right after the line `  distanceMeters: number;` inside `interface Campground`, insert:
     ```ts
       /** No longer listed by its Source (spec 3, change #14); only get_campgrounds_by_ids returns these. */
       retired: boolean;
     ```
  2. In `src/app/core/services/campgrounds.service.ts`, inside `toCampground`, right after the line `    distanceMeters: row.distance_m ?? 0,`, insert:
     ```ts
         retired: row.retired === true,
     ```
     (`nearest_campgrounds` has no `retired` column, so Finder rows get `false`.)

- [x] **Step 2: The STATE chip and the saved filters.**
  1. In `src/app/core/services/finder-state.service.ts`, right after the line `  radiusMiles: number;` inside `interface FinderSnapshot`, insert:
     ```ts
       /** 2 since the STATE chip (spec 3, change #14); older snapshots get STATE turned on. */
       agenciesVersion?: number;
     ```
     Don't change `isValidSnapshot`: the field is optional, so snapshots saved before this task still load.
  2. In `src/app/features/finder/finder.component.ts`:
     - Replace the line `const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS'];` with these two lines:
       ```ts
       const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS', 'STATE'];
       const AGENCIES_VERSION = 2;
       ```
     - In `ngOnInit`, replace the line `    this.selectedAgencies.set(AGENCIES.filter((a) => saved.agencies.includes(a)));` with:
       ```ts
           // A snapshot from before the STATE chip has no agenciesVersion: turn STATE on for it.
           const savedAgencies =
             saved.agenciesVersion === AGENCIES_VERSION ? saved.agencies : [...saved.agencies, 'STATE'];
           this.selectedAgencies.set(AGENCIES.filter((a) => savedAgencies.includes(a)));
       ```
     - In the `this.finderState.save({ … })` call, right after its line `        radiusMiles: this.radiusMiles(),`, insert:
       ```ts
               agenciesVersion: AGENCIES_VERSION,
       ```
     Nothing else in the Finder changes: the chips are drawn from `agencies`, and Reset filters already turns every one of `AGENCIES` on.

- [x] **Step 3: Retired cards and popups, and the attribution.**
  1. In `src/app/shared/ui/campground-table/campground-table.component.ts`:
     - In the template's `div.tags`, right after the `@if (c.parkCode) { … }` block (its closing `}` line, before `</div>`), insert at the same indentation:
       ```html
                       @if (c.retired) {
                         <span class="rt-tag rt-tag--outline">No longer listed</span>
                       }
       ```
     - On the `button.add-to-trip-toggle`, replace its line `                title="Add to trip"` with these two lines:
       ```html
                       [disabled]="c.retired"
                       [attr.title]="plusTitle(c)"
       ```
       Keep `aria-label="Add to trip"` and every other attribute as they are.
     - On the `button.plan-check` ("Plan a trip" mode), right before its line `                title="Include in trip"`, insert:
       ```html
                       [disabled]="c.retired"
       ```
     - In the class, right before the line `  protected togglePicker(event: Event, id: string): void {`, insert:
       ```ts
         protected plusTitle(c: Campground): string {
           return c.retired ? "No longer listed: can't be added to a trip" : 'Add to trip';
         }

       ```
  2. In `src/app/shared/ui/campground-map/campground-map.component.ts`:
     - Replace the line `      attribution: '&copy; OpenStreetMap contributors',` with:
       ```ts
             attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
       ```
     - In `buildPopup`, replace the line `    if (this.supabase.session()) {` (the one that builds the "Add to trip…" button) with:
       ```ts
           if (this.supabase.session() && !c.retired) {
       ```
  3. In `src/app/shared/ui/campground-detail-panel/campground-detail-panel.component.ts`, replace the link text line `            >Reserve on recreation.gov</a` with:
     ```html
                 >{{ campground().agency === 'STATE' ? 'Visit website' : 'Reserve on recreation.gov' }}</a
     ```
     (A state campground's link is its own website, not recreation.gov; design D10.)
  4. In `src/styles.scss`, inside the `.rt-icon-btn { … }` block only: change its `  &:hover {` line to `  &:hover:not(:disabled) {`, and right after that hover block's closing `  }` insert:
     ```scss

       &:disabled {
         opacity: 0.45;
         cursor: default;
       }
     ```
     (The same disabled look as `rt-btn`; `Design.md`'s **Round icon button** row already says so.) No new colors.

- [x] **Step 4: Trips skip retired favorites, and the About credit.**
  1. In `src/app/features/trips/trip-detail.component.ts`, inside `addable`, replace the line `    return this.favorites().filter((c) => !inTrip.has(c.id));` with:
     ```ts
         return this.favorites().filter((c) => !inTrip.has(c.id) && !c.retired);
     ```
     A retired stop already in a trip stays (nothing else changes).
  2. In `src/app/features/trips/trip-detail.component.html` (Trip detail draws its own stop cards, not the shared list), right after the `@if (stop.campground.parkCode) { … }` block (its closing `}` line), insert at the same indentation:
     ```html
                       @if (stop.campground.retired) {
                         <span class="rt-tag rt-tag--outline">No longer listed</span>
                       }
     ```
  3. In `src/app/features/about/about.component.html`, after the closing `</section>` of `section.contact` (the file's last line), append:
     ```html
     <section class="contact credits">
       <p>
         State campground data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors,
         available under the Open Database License.
       </p>
     </section>
     ```
     It reuses `.contact`'s styles. So the two sections don't stack two 48px paddings, in `src/app/features/about/about.component.scss`, right after the line `  padding: 48px 32px;` inside `.contact { … }`, insert:
     ```scss

       &.credits {
         padding-top: 0;
       }
     ```

- [x] **Step 5: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" within three tries, no errors (the existing initial-budget warning is fine; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: eight lines starting PASS (1–8), then "STATE CHECK PASSED: all 8.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0" (Task 11 unchanged)
  grep -cE 'rgba?\(' src/styles.scss
  # expect: 1 (the location marker's focus ring, as before)
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/styles.scss | grep -vcE '^[0-9]+:  --rt-'
  # expect: 3 (the popup button's and the location marker's colors, as before)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these twelve lines:
  #   src/app/core/models/campground.model.ts
  #   src/app/core/services/campgrounds.service.ts
  #   src/app/core/services/finder-state.service.ts
  #   src/app/features/about/about.component.html
  #   src/app/features/about/about.component.scss
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/trips/trip-detail.component.html
  #   src/app/features/trips/trip-detail.component.ts
  #   src/app/shared/ui/campground-detail-panel/campground-detail-panel.component.ts
  #   src/app/shared/ui/campground-map/campground-map.component.ts
  #   src/app/shared/ui/campground-table/campground-table.component.ts
  #   src/styles.scss
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED"
  ```
  Re-read spec 3 change #14 and run `style-task.md`'s self-check.

- [x] **Step 6: Commit.** `git commit -m "Task 13: state-run and retired campgrounds (spec 3, change #14)"`

**QC (for Shawn, in the browser):**
- Finder: the agency chips end with **STATE**, on. With Miles **All**, scroll or zoom to central Minnesota: "Sample Lake State Park" and "Sample River State Forest Campground" are there, tagged STATE. Turn STATE off: they go; the others stay. Reset filters turns it back on.
- Signed in as Pat (`pat@campsites.test` / `campsites-pat`), Favorites: "Sample Bluff State Park" shows **No longer listed**, and its + is greyed out and does nothing; its heart, note and card still work. In **Plan a trip**, its tick can't be ticked. On the map, its bubble has "View details ▸" but no "Add to trip…". Open "Sample Lake State Park": its button says **Visit website**; a federal campground's still says "Reserve on recreation.gov".
- Pat's trip: the "Sample Pines State Forest Campground" stop shows **No longer listed**; "Choose a favorite to add..." doesn't list Sample Bluff.
- About: the credit sits under the contact line without a big gap.
- **After the state campgrounds are in production** (rollout), on the live site with Miles **All**: the list still appears in about a second and scrolls smoothly (design §6.5; the dev seed is too small to show this).
- The map's bottom-right credit says "© OpenStreetMap contributors", and "OpenStreetMap" links to its copyright page. About has the same credit with the Open Database License.
- Everything else (the five federal chips, other cards, the map switch, the header) looks as before.

---

## Task 14: Saved filters and "Not in a national park" (spec 3, change #15)

> Added 2026-11-27 (Shawn; spec 3, **Change #15**; design `~/plans/2026-11-27-campsites-saved-filters-design.md` on Lisa, §5). Tasks 1–13 are done and merged. The database side is already on `main`, hand-written by Lisa (`0028`, PR #61; spec 1, **Fixes** #13): `nearest_campgrounds` treats `''` in `park_filter` as "campgrounds with no park code", and `saved_filters` holds a user's named filters (own rows only, active users, at most 20, names unique ignoring case, no update). This task shows them on the Finder: a Park option **"Not in a national park"**, and a **Saved** menu that saves, applies and deletes saved filters, with the map fitting the results of an applied one. Read spec 3's **Change #15** and `docs/superpowers/Design.md`'s **Menu** row (this plan added it) first. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

> **Built by hand by Lisa (Shawn, 2026-11-28: "I need this last change into Vercel asap")**, from this plan's code exactly, so the loop skips it (every step is ticked). The checks below were run by Lisa (see Self-Review Notes).

**Files:** Create: `src/app/core/models/saved-filter.model.ts`, `src/app/core/services/saved-filters.service.ts`. Modify: `src/app/features/finder/finder.component.ts`, `src/app/features/finder/finder.component.html`, `src/app/features/finder/finder.component.scss`, `src/styles.scss`. No other file.

**Interfaces:** Consumes: `saved_filters` (`id, user_id, name, agencies, states, parks, is_near_me, radius_miles, created_at`; insert errors: `23505` for a taken name, `P0001` with hint `saved_filters_limit` for the 21st; `0028`); `nearest_campgrounds`' `''` park rule (`0028`); `SupabaseService.session()`, `.client` and `.onSignOut()`; `app-campground-map`'s `fitToCampgrounds` input (Task 5, unchanged); the Finder (Tasks 6, 12, 13) and `FinderStateService` (unchanged); the dev seed's Pat with the saved filter "NSR + MO state parks" (`agencies {NPS,STATE}, states {MO}, parks {ozar,''}`) and the Missouri State samples `osm:node/900000005` and `osm:node/900000006` (`ralphloop/seed-osm.sql`). Produces: `SavedFilter` / `SavedFilterInput`, `SavedFiltersService` (`list: Signal<SavedFilter[]>`, `load()`, `save(input)`, `remove(id)`), the Finder's Saved menu (`.saved-toggle`, `.rt-menu`, `.rt-menu-row`, `.rt-menu-item`, `.save-current`, `.rt-menu-save`, `.delete-saved`), the Park option `''` "Not in a national park", and `rt-menu*` in `styles.scss`.

**Check script:** `ralphloop/saved-check.mjs` (Lisa, 2026-11-27; like the other `*-check.mjs`, it's the loop's, so never edit it). It loads the production build in headless Chromium against the local stack and the dev seed and judges seven cases: 1 the Park filter's first option is "Not in a national park", a restored tab with Park = Ozark only shows the NPS-only notice and only Ozark campgrounds, and with Ozark + "Not in a national park" the notice is gone and the list holds Ozark's, the Missouri State samples and federal campgrounds outside parks (no other park's); 2 signed out, the Saved menu has only "Sign in to save filters" linking to `/login`; 3 Pat applies "NSR + MO state parks": the list is exactly what `nearest_campgrounds` returns for it (Ozark's NPS campgrounds + the 2 Missouri State samples), every result is on the map and the map is over the Ozarks; 4 then turning the STATE chip off searches again without moving the map; 5 saving "check-one" shows it and it survives a reload, "CHECK-ONE" gives "You already have a saved filter called", ✕ deletes it (gone after a reload), and with 20 saved a 21st gives "You can keep up to 20 saved filters."; 6 signed in, the menu ends with "Save current filters…"; 7 no console errors (case 5's expected 400/409 answers aside). It adds and removes Pat's "check-…" saved filters itself. Exit 0 all pass, 1 a case fails, 2 the check couldn't run (including the seed lacking 0028's rows, or only network errors in the console).

- [x] **Step 1: Prove the check fails, then add the saved-filter model and service.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1 Not in a national park", "FAIL 2 Saved menu signed out", "FAIL 3 apply a saved filter", "FAIL 4 no refit on later changes", "FAIL 5 save, delete and the limit", "FAIL 6 Save entry signed in" and "PASS 7 no console errors", then "SAVED CHECK FAILED: 6 of 7.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line), run the `node ralphloop/saved-check.mjs …` line **once more** (Ralph's network sometimes reports `net::ERR_NETWORK_CHANGED`). An `ERROR … saved filters named` or `… Missouri State samples` line means the stack predates `0028` or its seed: that's `BLOCKED:` (the gate resets and reseeds; never write SQL). Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then:**
  1. Create `src/app/core/models/saved-filter.model.ts`:
     ```ts
     /** A user's named set of Finder filters (spec 3, change #15; table saved_filters, 0028). */
     export interface SavedFilter {
       id: number;
       name: string;
       agencies: string[];
       /** null: all states. */
       states: string[] | null;
       /** null: all parks; '' stands for "Not in a national park". */
       parks: string[] | null;
       isNearMe: boolean;
       radiusMiles: number;
     }

     export type SavedFilterInput = Omit<SavedFilter, 'id'>;
     ```
  2. Create `src/app/core/services/saved-filters.service.ts`:
     ```ts
     import { inject, Injectable, signal } from '@angular/core';
     import { SavedFilter, SavedFilterInput } from '../models/saved-filter.model';
     import { SupabaseService } from './supabase.service';

     const COLUMNS = 'id, name, agencies, states, parks, is_near_me, radius_miles';

     /* eslint-disable @typescript-eslint/no-explicit-any */
     function toSavedFilter(row: any): SavedFilter {
       return {
         id: row.id,
         name: row.name,
         agencies: row.agencies ?? [],
         states: row.states ?? null,
         parks: row.parks ?? null,
         isNearMe: row.is_near_me === true,
         radiusMiles: row.radius_miles,
       };
     }
     /* eslint-enable @typescript-eslint/no-explicit-any */

     /** The signed-in user's saved filters (spec 3, change #15): loaded once per user, cleared on sign-out. */
     @Injectable({ providedIn: 'root' })
     export class SavedFiltersService {
       private readonly supabase = inject(SupabaseService);
       readonly list = signal<SavedFilter[]>([]);
       private loadedFor: string | null = null;
       /** Bumped by every save, delete and sign-out: a load that started before one is stale. */
       private generation = 0;

       constructor() {
         this.supabase.onSignOut(() => this.clear());
       }

       async load(): Promise<void> {
         const userId = this.supabase.session()?.user.id;
         if (!userId) {
           this.clear();
           return;
         }
         if (this.loadedFor === userId) return;
         const generation = ++this.generation;
         const { data, error } = await this.supabase.client
           .from('saved_filters')
           .select(COLUMNS)
           .order('created_at', { ascending: false })
           .order('id', { ascending: false });
         if (error) {
           throw error;
         }
         // A save, delete or sign-out happened meanwhile: this answer is stale, so ask again.
         if (generation !== this.generation) return this.load();
         this.list.set((data ?? []).map(toSavedFilter));
         this.loadedFor = userId;
       }

       async save(input: SavedFilterInput): Promise<void> {
         const userId = this.supabase.session()?.user.id;
         if (!userId) {
           throw new Error('Not signed in');
         }
         const { data, error } = await this.supabase.client
           .from('saved_filters')
           .insert({
             user_id: userId,
             name: input.name,
             agencies: input.agencies,
             states: input.states,
             parks: input.parks,
             is_near_me: input.isNearMe,
             radius_miles: input.radiusMiles,
           })
           .select(COLUMNS)
           .single();
         if (error) {
           throw error;
         }
         this.generation++;
         this.list.update((list) => [toSavedFilter(data), ...list]);
       }

       async remove(id: number): Promise<void> {
         const { error } = await this.supabase.client.from('saved_filters').delete().eq('id', id);
         if (error) {
           throw error;
         }
         this.generation++;
         this.list.update((list) => list.filter((f) => f.id !== id));
       }

       private clear(): void {
         this.generation++;
         this.list.set([]);
         this.loadedFor = null;
       }
     }
     ```

- [x] **Step 2: The Finder: the Park option, the Saved menu, and fitting an applied filter's results.**
  1. Replace the whole of `src/app/features/finder/finder.component.ts` with (as before, plus: `NO_PARK` / `NO_PARK_LABEL` and the option first in `parkOptions`; `allParksSelected` counting it; every "all parks" set (`loadParks`, `onParksChange`, `resetFilters`) including it; `saveErrorText`; `SupabaseService` / `SavedFiltersService` / `RouterLink`; the signals `savedOpen`, `savingName`, `savedError`, `saveBusy`, `fitResults`; the private `pendingFit` (set by `applySaved`, consumed by `loadNearest`, which sets `fitResults` together with the new results) and `parksLoaded`; the Park label counting only real parks; and the methods `closeSaved`, `toggleSaved`, `startSave`, `saveCurrent`, `deleteSaved`, `applySaved` (async: it waits for the park list, then searches from the current, the tab's saved or the device's location):
     ```ts
     import { Component, computed, inject, OnInit, signal } from '@angular/core';
     import { NgTemplateOutlet } from '@angular/common';
     import { FormsModule } from '@angular/forms';
     import { RouterLink } from '@angular/router';
     import { MultiSelect } from 'primeng/multiselect';
     import { Campground } from '../../core/models/campground.model';
     import { CampgroundsService, Coordinates } from '../../core/services/campgrounds.service';
     import { FinderStateService } from '../../core/services/finder-state.service';
     import { GeolocationService } from '../../core/services/geolocation.service';
     import { CampgroundMapComponent } from '../../shared/ui/campground-map/campground-map.component';
     import { CampgroundTableComponent } from '../../shared/ui/campground-table/campground-table.component';
     import { MapSizeService } from '../../core/services/map-size.service';
     import { SavedFilter } from '../../core/models/saved-filter.model';
     import { SavedFiltersService } from '../../core/services/saved-filters.service';
     import { SupabaseService } from '../../core/services/supabase.service';

     const METERS_PER_MILE = 1609.34;
     const SHOW_ALL_METERS = 20038000;
     const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS', 'STATE'];
     const AGENCIES_VERSION = 2;
     const RADIUS_CHOICES: (number | null)[] = [null, 25, 50, 100, 250];
     const DEFAULT_RADIUS = 50;
     const REGIONS: Record<string, string[]> = {
       Northeast: ['CT', 'ME', 'MA', 'NH', 'RI', 'VT', 'NJ', 'NY', 'PA'],
       Midwest: ['IL', 'IN', 'IA', 'KS', 'MI', 'MN', 'MO', 'NE', 'ND', 'OH', 'SD', 'WI'],
       South: ['AL', 'AR', 'DE', 'FL', 'GA', 'KY', 'LA', 'MD', 'MS', 'NC', 'OK', 'SC', 'TN', 'TX', 'VA', 'WV', 'DC'],
       West: ['AK', 'AZ', 'CA', 'CO', 'HI', 'ID', 'MT', 'NV', 'NM', 'OR', 'UT', 'WA', 'WY'],
     };
     const ALL_STATES = Object.values(REGIONS).flat();
     const WHERE_OPTIONS = Object.entries(REGIONS).map(([region, states]) => ({
       label: region,
       value: region,
       items: states.map((s) => ({ label: s, value: s })),
     }));
     const PARK_LABEL_MAX = 30;
     /** The Park filter's "Not in a national park": campgrounds with no park code (spec 3, change #15). */
     const NO_PARK = '';
     const NO_PARK_LABEL = 'Not in a national park';

     /** The message for a failed save (spec 3, change #15). */
     function saveErrorText(err: unknown, name: string): string {
       const e = (err ?? {}) as { code?: string; hint?: string };
       if (e.code === '23505') return `You already have a saved filter called “${name}”.`;
       if (e.hint === 'saved_filters_limit') return 'You can keep up to 20 saved filters.';
       return "Couldn't save. Try again.";
     }

     @Component({
       selector: 'app-finder',
       imports: [FormsModule, NgTemplateOutlet, RouterLink, MultiSelect, CampgroundMapComponent, CampgroundTableComponent],
       templateUrl: './finder.component.html',
       styleUrl: './finder.component.scss',
     })
     export class FinderComponent implements OnInit {
       private readonly campgroundsService = inject(CampgroundsService);
       private readonly geolocation = inject(GeolocationService);
       private readonly finderState = inject(FinderStateService);
       protected readonly mapSize = inject(MapSizeService);
       protected readonly supabase = inject(SupabaseService);
       protected readonly savedFilters = inject(SavedFiltersService);

       protected readonly agencies = AGENCIES;
       protected readonly radiusChoices = RADIUS_CHOICES;
       protected readonly whereOptions = WHERE_OPTIONS;
       protected readonly noPark = NO_PARK;

       protected readonly selectedAgencies = signal<string[]>([...AGENCIES]);
       protected readonly selectedStates = signal<string[]>([...ALL_STATES]);
       protected readonly selectedParks = signal<string[]>([]);
       protected readonly parkCodes = signal<string[]>([]);
       protected readonly parkNames = signal<Record<string, string>>({});
       protected readonly nearMeEnabled = signal(false);
       protected readonly radiusMiles = signal(DEFAULT_RADIUS);

       protected readonly results = signal<Campground[]>([]);
       protected readonly searchLocation = signal<Coordinates | null>(null);
       protected readonly selected = signal<Campground | null>(null);
       protected readonly openPickerFor = signal<string | null>(null);

       protected readonly loading = signal(true);
       protected readonly updating = signal(false);
       protected readonly pageError = signal<string | null>(null);
       protected readonly deviceError = signal<string | null>(null);
       protected readonly locationBlocked = signal(false);
       protected readonly manualOpen = signal(false);
       protected readonly manualLat = signal<number | null>(null);
       protected readonly manualLng = signal<number | null>(null);

       protected readonly savedOpen = signal(false);
       protected readonly savingName = signal<string | null>(null);
       protected readonly savedError = signal<string | null>(null);
       protected readonly saveBusy = signal(false);
       /** True only while the results of a search a saved filter started are shown: the map fits them. */
       protected readonly fitResults = signal(false);
       /** Set by applySaved; the next search consumes it when its results arrive. */
       private pendingFit = false;
       private parksLoaded: Promise<void> = Promise.resolve();

       private loaded = false;
       private requestId = 0;

       protected readonly allParksSelected = computed(
         () => this.parkCodes().length === 0 || this.selectedParks().length === this.parkCodes().length + 1,
       );
       protected readonly parkOptions = computed(() => {
         const names = this.parkNames();
         const sorted = this.parkCodes()
           .map((code) => {
             const name = names[code] ?? code;
             const label = name.length > PARK_LABEL_MAX ? `${name.slice(0, PARK_LABEL_MAX)}…` : name;
             return { label, value: code, sortKey: name };
           })
           .sort((a, b) => a.sortKey.localeCompare(b.sortKey));
         return [{ label: NO_PARK_LABEL, value: NO_PARK, sortKey: '' }, ...sorted];
       });
       protected readonly whereLabel = computed(() =>
         this.selectedStates().length === ALL_STATES.length ? 'All states' : '{0} states',
       );
       protected readonly parkLabel = computed(() => {
         if (this.allParksSelected()) return 'All parks';
         const parks = this.selectedParks().filter((c) => c !== NO_PARK).length;
         const count = `${parks} ${parks === 1 ? 'park' : 'parks'}`;
         if (!this.selectedParks().includes(NO_PARK)) return count;
         return parks === 0 ? 'Not in a park' : `${count} + not in a park`;
       });
       protected readonly atStartingFilters = computed(
         () =>
           this.selectedAgencies().length === AGENCIES.length &&
           this.selectedStates().length === ALL_STATES.length &&
           this.allParksSelected() &&
           !this.nearMeEnabled() &&
           this.radiusMiles() === DEFAULT_RADIUS,
       );

       ngOnInit(): void {
         const saved = this.finderState.snapshot();
         if (!saved) {
           this.parksLoaded = this.loadParks(null);
           void this.loadNearest();
           return;
         }
         // A snapshot from before the STATE chip has no agenciesVersion: turn STATE on for it.
         const savedAgencies =
           saved.agenciesVersion === AGENCIES_VERSION ? saved.agencies : [...saved.agencies, 'STATE'];
         this.selectedAgencies.set(AGENCIES.filter((a) => savedAgencies.includes(a)));
         this.selectedStates.set(ALL_STATES.filter((s) => saved.states.includes(s)));
         this.nearMeEnabled.set(saved.nearMeEnabled);
         if (RADIUS_CHOICES.includes(saved.radiusMiles)) {
           this.radiusMiles.set(saved.radiusMiles);
         }
         this.parksLoaded = this.loadParks(saved.parks);
         void this.parksLoaded.then(() => this.loadNearest(saved.location));
       }

       private async loadParks(saved: string[] | null): Promise<void> {
         try {
           const [codes, names] = await Promise.all([
             this.campgroundsService.getParkCodes(),
             this.campgroundsService.getParkNames().catch((): Record<string, string> => ({})),
           ]);
           this.parkNames.set(names);
           this.parkCodes.set(codes);
           const all = [NO_PARK, ...codes];
           this.selectedParks.set(saved ? all.filter((c) => saved.includes(c)) : all);
         } catch {
           // No park codes: the Park filter stays hidden.
         }
       }

       protected async loadNearest(coords?: Coordinates): Promise<void> {
         const id = ++this.requestId;
         // Only the search a saved filter started fits the map, and only once its results arrive.
         const fit = this.pendingFit;
         this.pendingFit = false;
         if (this.loaded) {
           this.updating.set(true);
         } else {
           this.loading.set(true);
         }
         this.pageError.set(null);
         this.deviceError.set(null);
         if (!coords) {
           this.locationBlocked.set(false);
         }

         let location: Coordinates;
         try {
           location = coords ?? (await this.geolocation.getCurrentPosition());
         } catch (err) {
           if (id !== this.requestId) return;
           const blocked = (await this.geolocation.checkPermissionState()) === 'denied';
           if (id !== this.requestId) return;
           this.locationBlocked.set(blocked);
           const message = err instanceof Error ? err.message : 'Unable to determine your location.';
           if (this.searchLocation()) {
             this.deviceError.set(message);
           } else {
             this.pageError.set(message);
           }
           this.loading.set(false);
           this.updating.set(false);
           return;
         }

         try {
           const campgrounds = await this.campgroundsService.getNearest(
             location,
             this.selectedAgencies(),
             this.nearMeEnabled() ? this.radiusMiles() * METERS_PER_MILE : SHOW_ALL_METERS,
             this.selectedStates().length === ALL_STATES.length ? undefined : this.selectedStates(),
             this.parkFilter(),
           );
           if (id !== this.requestId) return;
           this.results.set(campgrounds);
           this.fitResults.set(fit);
           const current = this.searchLocation();
           if (!current || current.lat !== location.lat || current.lng !== location.lng) {
             this.searchLocation.set(location);
           }
           this.loaded = true;
           this.finderState.save({
             location,
             agencies: this.selectedAgencies(),
             states: this.selectedStates(),
             regions: Object.keys(REGIONS).filter((r) =>
               REGIONS[r].every((s) => this.selectedStates().includes(s)),
             ),
             parks: this.parkFilter() ?? null,
             nearMeEnabled: this.nearMeEnabled(),
             radiusMiles: this.radiusMiles(),
             agenciesVersion: AGENCIES_VERSION,
           });
         } catch (err) {
           if (id !== this.requestId) return;
           const message = (err as { message?: string } | null)?.message;
           this.pageError.set(message || 'Unable to load nearby campgrounds.');
         }
         this.loading.set(false);
         this.updating.set(false);
       }

       private parkFilter(): string[] | undefined {
         return this.parkCodes().length === 0 || this.allParksSelected() ? undefined : this.selectedParks();
       }

       private refresh(): void {
         const location = this.searchLocation();
         if (location) {
           void this.loadNearest(location);
         }
       }

       protected toggleAgency(agency: string): void {
         const on = this.selectedAgencies();
         this.selectedAgencies.set(AGENCIES.filter((a) => (a === agency ? !on.includes(a) : on.includes(a))));
         this.refresh();
       }

       protected onStatesChange(states: string[]): void {
         this.selectedStates.set(ALL_STATES.filter((s) => states.includes(s)));
         this.refresh();
       }

       protected regionOn(region: string): boolean {
         return REGIONS[region].every((s) => this.selectedStates().includes(s));
       }

       protected toggleRegion(region: string): void {
         const states = REGIONS[region];
         const on = this.regionOn(region);
         this.onStatesChange(
           on
             ? this.selectedStates().filter((s) => !states.includes(s))
             : [...this.selectedStates(), ...states],
         );
       }

       protected onParksChange(parks: string[]): void {
         this.selectedParks.set([NO_PARK, ...this.parkCodes()].filter((c) => parks.includes(c)));
         this.refresh();
       }

       protected setRadius(miles: number | null): void {
         if (miles === null) {
           this.nearMeEnabled.set(false);
         } else {
           this.nearMeEnabled.set(true);
           this.radiusMiles.set(miles);
         }
         this.refresh();
       }

       protected resetFilters(): void {
         this.selectedAgencies.set([...AGENCIES]);
         this.selectedStates.set([...ALL_STATES]);
         this.selectedParks.set([NO_PARK, ...this.parkCodes()]);
         this.nearMeEnabled.set(false);
         this.radiusMiles.set(DEFAULT_RADIUS);
         this.refresh();
       }

       protected submitManual(): void {
         const lat = this.manualLat();
         const lng = this.manualLng();
         if (lat === null || lng === null || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
         this.manualOpen.set(false);
         void this.loadNearest({ lat, lng });
       }

       protected pickLocation(coords: Coordinates): void {
         this.manualOpen.set(false);
         void this.loadNearest(coords);
       }

       protected viewDetails(id: string): void {
         // From the big map, the list comes back so the card can open (spec 3, change #13).
         this.mapSize.reduce();
         this.selected.set(this.results().find((c) => c.id === id) ?? null);
       }

       protected addToTrip(id: string): void {
         this.viewDetails(id);
         this.openPickerFor.set(id);
       }

       protected closeSaved(toggle: HTMLElement): void {
         this.savedOpen.set(false);
         toggle.focus();
       }

       protected toggleSaved(): void {
         const open = !this.savedOpen();
         this.savedOpen.set(open);
         this.savingName.set(null);
         this.savedError.set(null);
         if (open && this.supabase.session()) {
           this.savedFilters.load().catch(() => this.savedError.set("Couldn't load your saved filters. Try again."));
         }
       }

       protected startSave(): void {
         this.savedError.set(null);
         this.savingName.set('');
       }

       protected async saveCurrent(): Promise<void> {
         const name = (this.savingName() ?? '').trim();
         if (!name || this.saveBusy()) return;
         this.savedError.set(null);
         const parks = this.parkFilter();
         if (this.selectedAgencies().length === 0) {
           this.savedError.set('Turn on at least one agency to save.');
           return;
         }
         if (this.selectedStates().length === 0 || (parks !== undefined && parks.length === 0)) {
           this.savedError.set('Choose at least one state and one park to save.');
           return;
         }
         this.saveBusy.set(true);
         try {
           await this.savedFilters.save({
             name,
             agencies: this.selectedAgencies(),
             states: this.selectedStates().length === ALL_STATES.length ? null : this.selectedStates(),
             parks: parks ?? null,
             isNearMe: this.nearMeEnabled(),
             radiusMiles: this.radiusMiles(),
           });
           this.savingName.set(null);
         } catch (err) {
           this.savedError.set(saveErrorText(err, name));
         } finally {
           this.saveBusy.set(false);
         }
       }

       protected async deleteSaved(filter: SavedFilter): Promise<void> {
         this.savedError.set(null);
         try {
           await this.savedFilters.remove(filter.id);
         } catch {
           this.savedError.set("Couldn't delete. Try again.");
         }
       }

       protected async applySaved(filter: SavedFilter): Promise<void> {
         this.savedOpen.set(false);
         // The park list may still be loading (a fresh tab): apply against the full list.
         await this.parksLoaded;
         this.selectedAgencies.set(AGENCIES.filter((a) => filter.agencies.includes(a)));
         this.selectedStates.set(filter.states ? ALL_STATES.filter((s) => filter.states!.includes(s)) : [...ALL_STATES]);
         const allParks = [NO_PARK, ...this.parkCodes()];
         this.selectedParks.set(filter.parks ? allParks.filter((c) => filter.parks!.includes(c)) : allParks);
         this.nearMeEnabled.set(filter.isNearMe);
         this.radiusMiles.set(RADIUS_CHOICES.includes(filter.radiusMiles) ? filter.radiusMiles : DEFAULT_RADIUS);
         this.pendingFit = true;
         // Before the first search has a location (a restored tab still loading, or location
         // blocked), search from the tab's saved location, else the device's.
         void this.loadNearest(this.searchLocation() ?? this.finderState.snapshot()?.location ?? undefined);
       }
     }
     ```
  2. Replace the whole of `src/app/features/finder/finder.component.html` with (as before, plus: the NPS-only notice only when "Not in a national park" isn't selected; the Saved menu after Reset filters; `[fitToCampgrounds]="fitResults()"` on the map):
     ```html
     <ng-template #manualPanel let-tip>
       <div class="rt-dashed-panel">
         <form class="manual-location" (ngSubmit)="submitManual()">
           <input
             class="rt-input"
             type="number"
             step="any"
             name="lat"
             required
             placeholder="Latitude (e.g. 44.31)"
             aria-label="Latitude"
             [ngModel]="manualLat()"
             (ngModelChange)="manualLat.set($event)"
           />
           <input
             class="rt-input"
             type="number"
             step="any"
             name="lng"
             required
             placeholder="Longitude (e.g. -68.21)"
             aria-label="Longitude"
             [ngModel]="manualLng()"
             (ngModelChange)="manualLng.set($event)"
           />
           <button type="submit" class="rt-btn rt-btn--cherry">Search this location</button>
         </form>
         <p class="manual-location-help">
           Don't know your coordinates? Search "[your city] coordinates" or right-click your location in
           <a href="https://maps.google.com" target="_blank" rel="noopener">Google Maps</a> and copy the two numbers
           shown.
         </p>
         <p class="manual-location-help map-pick-help" [hidden]="!tip">
           <strong>Tip:</strong> right-click any spot on the map and choose <strong>Search from here</strong>.
         </p>
       </div>
     </ng-template>

     @if (!pageError()) {
       <div class="filter-bar">
         <div class="filter-group">
           <span class="rt-label">AGENCY</span>
           @for (agency of agencies; track agency) {
             <button
               type="button"
               class="chip"
               [class.is-on]="selectedAgencies().includes(agency)"
               [attr.aria-pressed]="selectedAgencies().includes(agency)"
               (click)="toggleAgency(agency)"
             >
               {{ agency }}
             </button>
           }
         </div>

         <div class="filter-group">
           <span class="rt-label">WHERE</span>
           <p-multiselect
             [options]="whereOptions"
             [group]="true"
             optionLabel="label"
             optionValue="value"
             optionGroupLabel="label"
             optionGroupChildren="items"
             [filter]="true"
             [showToggleAll]="false"
             [maxSelectedLabels]="0"
             [selectedItemsLabel]="whereLabel()"
             placeholder="No states"
             ariaLabel="Where"
             [ngModel]="selectedStates()"
             (ngModelChange)="onStatesChange($event)"
           >
             <ng-template #group let-region>
               <button
                 type="button"
                 class="rt-text-btn rt-text-btn--teal"
                 [attr.aria-pressed]="regionOn(region.value)"
                 (click)="toggleRegion(region.value)"
               >
                 {{ regionOn(region.value) ? '☑' : '☐' }} {{ region.label }}
               </button>
             </ng-template>
           </p-multiselect>
         </div>

         @if (parkCodes().length > 0) {
           <div class="filter-group">
             <span class="rt-label">PARK</span>
             <p-multiselect
               [options]="parkOptions()"
               optionLabel="label"
               optionValue="value"
               [filter]="true"
               [maxSelectedLabels]="0"
               [selectedItemsLabel]="parkLabel()"
               placeholder="No parks"
               ariaLabel="Park"
               [ngModel]="selectedParks()"
               (ngModelChange)="onParksChange($event)"
             />
             @if (!allParksSelected() && !selectedParks().includes(noPark)) {
               <p class="rt-notice">Park filter shows NPS campgrounds only</p>
             }
           </div>
         }

         <div class="filter-group radius-group">
           <span class="rt-label">MILES FROM ME</span>
           <div class="segmented">
             @for (miles of radiusChoices; track miles) {
               <button
                 type="button"
                 [class.is-on]="miles === null ? !nearMeEnabled() : nearMeEnabled() && radiusMiles() === miles"
                 [attr.aria-pressed]="miles === null ? !nearMeEnabled() : nearMeEnabled() && radiusMiles() === miles"
                 (click)="setRadius(miles)"
               >
                 {{ miles ?? 'All' }}
               </button>
             }
           </div>
         </div>

         <div class="filter-group">
           <button type="button" class="rt-btn rt-btn--sm" [disabled]="atStartingFilters()" (click)="resetFilters()">
             Reset filters
           </button>
         </div>

         <div class="filter-group saved-filters">
           <button
             #savedToggle
             type="button"
             class="rt-btn rt-btn--sm saved-toggle"
             aria-controls="saved-filters-panel"
             [attr.aria-expanded]="savedOpen()"
             (click)="toggleSaved()"
             (keydown.escape)="closeSaved(savedToggle)"
           >
             Saved <span aria-hidden="true">▾</span>
           </button>
           @if (savedOpen()) {
             <div
               id="saved-filters-panel"
               class="rt-menu"
               role="group"
               aria-label="Saved filters"
               tabindex="-1"
               (keydown.escape)="closeSaved(savedToggle)"
             >
               @if (!supabase.session()) {
                 <a class="rt-menu-item" routerLink="/login">Sign in to save filters</a>
               } @else {
                 @for (filter of savedFilters.list(); track filter.id) {
                   <div class="rt-menu-row">
                     <button type="button" class="rt-menu-item" (click)="applySaved(filter)">
                       {{ filter.name }}
                     </button>
                     <button
                       type="button"
                       class="rt-text-btn rt-text-btn--cherry delete-saved"
                       title="Delete"
                       [attr.aria-label]="'Delete ' + filter.name"
                       (click)="deleteSaved(filter)"
                     >
                       ✕
                     </button>
                   </div>
                 }
                 @if (savingName() !== null) {
                   <form class="rt-menu-save" (ngSubmit)="saveCurrent()">
                     <input
                       class="rt-input rt-input--sm"
                       name="savedName"
                       aria-label="Saved filter name"
                       placeholder="Name"
                       maxlength="60"
                       [ngModel]="savingName()"
                       (ngModelChange)="savingName.set($event)"
                     />
                     <button type="submit" class="rt-btn rt-btn--sm rt-btn--cherry" [disabled]="!(savingName() ?? '').trim() || saveBusy()">
                       Save
                     </button>
                     <button type="button" class="rt-text-btn rt-text-btn--teal" (click)="savingName.set(null)">Cancel</button>
                   </form>
                 } @else {
                   <button type="button" class="rt-menu-item save-current" (click)="startSave()">
                     Save current filters…
                   </button>
                 }
                 <div role="alert">
                   @if (savedError(); as error) {
                     <p class="rt-error">{{ error }}</p>
                   }
                 </div>
               }
             </div>
           }
         </div>
       </div>
     }

     @if (pageError(); as error) {
       <div class="status-area">
         <p class="rt-message rt-message--error">{{ error }}</p>
         @if (locationBlocked()) {
           <p class="rt-notice">
             Location is blocked for this site. Click the icon left of the address bar → Site settings → Location →
             Allow, then press Use my device location again.
           </p>
         }
         <button type="button" class="rt-text-btn rt-text-btn--teal retry" (click)="loadNearest()">
           Use my device location
         </button>
         <ng-container [ngTemplateOutlet]="manualPanel" [ngTemplateOutletContext]="{ $implicit: false }" />
       </div>
     } @else if (loading()) {
       <div class="status-area">
         <p>Finding campgrounds near you...</p>
       </div>
     } @else {
       <div class="rt-map-layout" [class.rt-map-layout--max]="mapSize.maximized()">
         <div class="rt-map-frame">
           <app-campground-map
             [campgrounds]="results()"
             [selectedId]="selected()?.id ?? null"
             [searchLocation]="searchLocation()"
             [allowLocationPick]="true"
             [fitToCampgrounds]="fitResults()"
             (viewDetails)="viewDetails($event)"
             (addToTrip)="addToTrip($event)"
             (locationPick)="pickLocation($event)"
           />
         </div>
         <div class="rt-side">
           <div class="list-header">
             <h1 class="rt-list-title">{{ results().length }} {{ results().length === 1 ? 'campground' : 'campgrounds' }}</h1>
             <span class="nearest">nearest first</span>
             @if (updating()) {
               <span class="nearest">Updating…</span>
             }
           </div>
           <div class="location-controls">
             <button type="button" class="rt-text-btn rt-text-btn--teal" (click)="manualOpen.set(!manualOpen())">
               {{ manualOpen() ? 'Cancel' : 'Change location' }}
             </button>
             <button type="button" class="rt-text-btn rt-text-btn--teal" (click)="loadNearest()">
               Use my device location
             </button>
           </div>
           @if (deviceError(); as message) {
             <div class="device-location-error">
               <p class="rt-message rt-message--error">{{ message }}</p>
               @if (locationBlocked()) {
                 <p class="rt-notice">
                   Location is blocked for this site. Click the icon left of the address bar → Site settings →
                   Location → Allow, then press Use my device location again.
                 </p>
               }
             </div>
           }
           @if (manualOpen()) {
             <ng-container [ngTemplateOutlet]="manualPanel" [ngTemplateOutletContext]="{ $implicit: true }" />
           }
           <app-campground-table
             [campgrounds]="results()"
             [selected]="selected()"
             [showDistance]="true"
             [openPickerFor]="openPickerFor()"
             (selectedChange)="selected.set($event)"
           />
         </div>
       </div>
     }
     ```
  3. At the end of `src/app/features/finder/finder.component.scss`, append:
     ```scss
     .saved-filters {
       position: relative;
     }
     ```
  4. In `src/styles.scss`, right **before** its line `/* ---------- Inputs ---------- */`, insert:
     ```scss
     /* ---------- Menu (the Finder's Saved filters; spec 3, change #15) ---------- */

     .rt-menu {
       position: absolute;
       top: calc(100% + 6px);
       right: 0;
       z-index: 1100;
       min-width: 260px;
       max-width: 320px;
       display: flex;
       flex-direction: column;
       gap: 2px;
       padding: 6px;
       border: 2px solid var(--rt-ink);
       border-radius: 14px;
       background: var(--rt-cream);
       box-shadow: 3px 3px 0 var(--rt-ink);
     }

     .rt-menu-row {
       display: flex;
       align-items: center;
       gap: 4px;
     }

     .rt-menu-item {
       flex: 1;
       display: block;
       text-align: left;
       font: inherit;
       font-size: 15px;
       padding: 8px 10px;
       border: 0;
       border-radius: 10px;
       background: transparent;
       color: var(--rt-ink);
       text-decoration: none;
       cursor: pointer;

       &:hover {
         background: color-mix(in srgb, var(--rt-cream), var(--rt-ink) 8%);
       }
     }

     .rt-menu-save {
       display: flex;
       align-items: center;
       gap: 6px;
       padding: 4px;

       .rt-input {
         flex: 1;
         min-width: 0;
       }
     }

     /* Under 900px the filter bar wraps, so the menu takes its own row under the button. */
     @media (max-width: 900px) {
       .rt-menu {
         position: static;
         flex-basis: 100%;
         max-width: none;
       }
     }
     ```
  Every color stays a token (`style-task.md`); the menu takes the list-card shape (`Design.md` **Shape**: 2px border, 14px radius, 3px hard shadow; items 10px like inputs).

- [x] **Step 3: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" within three tries, no errors (the existing initial-budget warning is fine; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: seven lines starting PASS (1–7), then "SAVED CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (Task 13 unchanged; on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0" (Task 11 unchanged)
  grep -cE 'rgba?\(' src/styles.scss
  # expect: 1 (the location marker's focus ring, as before)
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/styles.scss | grep -vcE '^[0-9]+:  --rt-'
  # expect: 3 (the popup button's and the location marker's colors, as before)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these six lines:
  #   src/app/core/models/saved-filter.model.ts
  #   src/app/core/services/saved-filters.service.ts
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.scss
  #   src/app/features/finder/finder.component.ts
  #   src/styles.scss
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read spec 3 change #15 and run `style-task.md`'s self-check.

- [x] **Step 4: Commit.** `git commit -m "Task 14: saved filters and Not in a national park (spec 3, change #15)"`

**QC (for Shawn, in the browser):**
- Finder: the Park filter starts with **Not in a national park**. Pick only a park (say Ozark): the "NPS campgrounds only" note shows and only that park's campgrounds are listed. Add **Not in a national park**: the note goes, and campgrounds outside parks (state and federal) come back.
- Signed out: **Saved ▾** at the end of the filters shows "Sign in to save filters".
- Signed in as Pat (`pat@campsites.test` / `campsites-pat`): **Saved ▾** lists "NSR + MO state parks". Click it: the chips, Where and Park switch, and the map jumps to the Ozarks showing NSR's campgrounds and two Missouri state parks. Turn a chip off: the list updates and the map stays put.
- **Save current filters…** → type a name → Save: it appears at the top; reload: still there. Save the same name again: "You already have a saved filter called …". ✕ deletes it. Escape closes the menu.
- Everything else on the Finder (chips, Where, Miles, Reset filters, the map switch) works as before.

---

## Task 15: A Help page for non-technical users (spec 2 change #7, spec 9 Help)

> Added 2026-11-29 (Shawn, 2026-11-28; design `~/plans/2026-11-29-campsites-help-page-design.md` on Lisa). Tasks 1–14 are done and merged. Frontend only: no database change. This task adds a Help page (`/help`) of plain-language how-tos that name the app's own labels, a round **?** in the header to open it, and a "How to use Campsites" link on About Us. Read spec 2's **Change #7** and spec 9's **Help** section first. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Create: `src/app/features/help/help.component.ts`, `src/app/features/help/help.component.html`, `src/app/features/help/help.component.scss`. Modify: `src/app/app.routes.ts`, `src/app/app.html`, `src/app/app.scss`, `src/app/features/about/about.component.ts`, `src/app/features/about/about.component.html`, `src/app/features/about/about.component.scss`. No other file.

**Interfaces:** Consumes: `.nav-pill` (Task 11: 44px deep-teal pill, hover and active), `rt-content`, `rt-title`, `rt-page-card`, `rt-heading` (Task 2), the brand title strategy (route `title` → "<title> · Campsites · Forge Outdoors", Task 11), `.app-main` as the scrolling area (Task 2), About's `section.contact` and its `&.credits` rule (Task 13). Produces: the route `help` (title "Help", `HelpComponent`), `a.nav-pill.nav-help` (the header "?"), the Help page's ids `top`, `find`, `filters`, `saved`, `map`, `favorites`, `trips`, `account`, `no-longer-listed`, `contact`, and About's `section.contact.help-link`.

**Check script:** `ralphloop/help-check.mjs` (Lisa, 2026-11-29; the loop's, so never edit it). It loads the production build in headless Chromium against the local stack and the dev seed and judges seven cases: 1 the header's "?" (`a.nav-help`) is on every page tried (signed out at 1280px and 390px, the admin at 1280px), named "Help", links to `/help`, is at least 44×44px, clicking it opens Help, and as the admin the header stays one row at 1250px and 1290px; 2 the Help page's tab title "Help · Campsites · Forge Outdoors", its h1 "Help", the nine sections in order each with numbered steps and a "Back to top", and "Jump to a question" listing exactly those nine as `/help#<id>`; 3 the middle and the last jump links each bring their heading into view and focus it, "Back to top" brings the h1 back and focuses it, and opening `/help#saved` directly shows that section; 4 every bold name on the Help page (except Allow, heart and +) is visible text in the built app (a whole string literal, outside the Help chunk, not an aria-label/title/placeholder/alt value), so a renamed button or a screen-reader-only name fails it; 5 About Us links to `/help` ("How to use Campsites") and Help's email equals About's; 6 no sideways scroll at 390px; 7 no console errors. `console-check.mjs` now also loads `/help` (it's the 404 page until this task, which has no console errors). Exit 0 all pass, 1 a case fails, 2 the check couldn't run.

- [x] **Step 1: Prove the check fails, then add the Help page and its route.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1 header Help link", "FAIL 2 Help page structure", "FAIL 3 jump links", "FAIL 4 words match the app", "FAIL 5 About Us link and email", "PASS 6 no sideways scroll at 390px" and "PASS 7 no console errors", then "HELP CHECK FAILED: 5 of 7.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line, such as `net::ERR_NETWORK_CHANGED` on Ralph), run the `node ralphloop/help-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then:**
  1. Create `src/app/features/help/help.component.ts`:
     ```ts
     import { afterNextRender, Component, ElementRef, inject } from '@angular/core';

     /** The sections, in page order: id and question (the "Jump to a question" list). */
     const SECTIONS = [
       { id: 'find', title: 'Find campgrounds near me' },
       { id: 'filters', title: 'Narrow the list' },
       { id: 'saved', title: 'Save my filters and use them again' },
       { id: 'map', title: 'Use the map and the list' },
       { id: 'favorites', title: 'Keep favorites' },
       { id: 'trips', title: 'Plan a trip' },
       { id: 'account', title: 'My account' },
       { id: 'no-longer-listed', title: 'What does “No longer listed” mean?' },
       { id: 'contact', title: 'Still stuck?' },
     ];

     /** Plain-language how-tos for the app (spec 9, Help; spec 2, change #7). Words only: no screenshots. */
     @Component({
       selector: 'app-help',
       templateUrl: './help.component.html',
       styleUrl: './help.component.scss',
     })
     export class HelpComponent {
       private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
       protected readonly sections = SECTIONS;
       protected readonly adminEmail = 'admin@Farmer-Forge.com';

       constructor() {
         // Opened as /help#saved (a shared link, a new tab): go to that section once the page is drawn.
         afterNextRender(() => {
           const id = window.location.hash.slice(1);
           if (id === 'top' || SECTIONS.some((s) => s.id === id)) this.show(id);
         });
       }

       /**
        * The page scrolls inside .app-main, not the window, so the router's fragment scrolling can't
        * move it: bring the target heading into view, give it focus (it has tabindex="-1") and put
        * its address in the bar, so copying the link points at it.
        */
       protected jump(event: Event, id: string): void {
         event.preventDefault();
         if (this.show(id)) {
           history.replaceState(history.state, '', `/help#${id}`);
         }
       }

       private show(id: string): boolean {
         const target = this.host.nativeElement.querySelector<HTMLElement>(`#${id}`);
         if (!target) return false;
         target.scrollIntoView({ block: 'start' });
         target.focus({ preventScroll: true });
         return true;
       }
     }
     ```
  2. Create `src/app/features/help/help.component.html`:
     ```html
     <div class="rt-content help">
       <h1 class="rt-title" id="top" tabindex="-1">Help</h1>
       <p class="intro">Quick how-tos for Forge Outdoors · Campsites.</p>

       <nav class="rt-page-card" aria-label="Jump to a question">
         <h2 class="rt-heading">Jump to a question</h2>
         <ul class="jump-list">
           @for (section of sections; track section.id) {
             <li>
               <a [href]="'/help#' + section.id" (click)="jump($event, section.id)">{{ section.title }}</a>
             </li>
           }
         </ul>
       </nav>

       <section class="rt-page-card" aria-labelledby="find">
         <h2 class="rt-heading" id="find" tabindex="-1">Find campgrounds near me</h2>
         <ol class="steps">
           <li>Open the <strong>Finder</strong>. When your browser asks to use your location, choose <strong>Allow</strong>. The nearest campgrounds are listed first, with how many miles away they are.</li>
           <li>Location blocked? The Finder shows two boxes instead, for a latitude and a longitude. Type them and press <strong>Search this location</strong>. Don't know them? Search the web for "your town coordinates".</li>
           <li>Want to look somewhere else? Choose <strong>Change location</strong>, type the latitude and longitude, and press <strong>Search this location</strong>.</li>
           <li>On a computer you can also right-click any spot on the Finder's map and choose <strong>Search from here</strong>.</li>
           <li><strong>Use my device location</strong> takes you back to where you are.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="filters">
         <h2 class="rt-heading" id="filters" tabindex="-1">Narrow the list</h2>
         <ol class="steps">
           <li>The <strong>AGENCY</strong> buttons are who runs the campground: <strong>NPS</strong> (National Park Service), <strong>USFS</strong> (Forest Service), <strong>BLM</strong> (Bureau of Land Management), <strong>USACE</strong> (Army Corps of Engineers), <strong>FWS</strong> (Fish &amp; Wildlife Service) and <strong>STATE</strong> (state parks and state forests). Tap one to turn it off or back on.</li>
           <li><strong>WHERE</strong> picks the states or regions you want.</li>
           <li><strong>PARK</strong> picks national parks. Keep <strong>Not in a national park</strong> ticked to also see campgrounds outside the national parks, like state parks and national forests.</li>
           <li><strong>MILES FROM ME</strong> keeps only campgrounds within that distance.</li>
           <li><strong>Reset filters</strong> puts everything back the way it started.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="saved">
         <h2 class="rt-heading" id="saved" tabindex="-1">Save my filters and use them again</h2>
         <ol class="steps">
           <li><strong>Sign in</strong> first.</li>
           <li>Set the filters the way you like them.</li>
           <li>Open <strong>Saved</strong>, choose <strong>Save current filters…</strong>, type a name and press <strong>Save</strong>.</li>
           <li>Next time, open <strong>Saved</strong> and tap the name. Your filters come back and the map moves to show the campgrounds.</li>
           <li>The <strong>✕</strong> next to a name deletes it. You can keep up to 20.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="map">
         <h2 class="rt-heading" id="map" tabindex="-1">Use the map and the list</h2>
         <ol class="steps">
           <li>Tap a campground in the list to open its details: its description, <strong>Reserve on recreation.gov</strong> (or <strong>Visit website</strong> for state campgrounds) and <strong>Directions</strong>. Tap it again to close them.</li>
           <li>On the map, a circle with a number is a group of campgrounds close together. Tap it to zoom in.</li>
           <li>Tap a pin to see the campground's name. On the Finder's map, <strong>View details ▸</strong> then opens it in the list.</li>
           <li>The square button at the top right of the map makes the map bigger and hides the list. Press it again to bring the list back.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="favorites">
         <h2 class="rt-heading" id="favorites" tabindex="-1">Keep favorites</h2>
         <ol class="steps">
           <li><strong>Sign in</strong> first.</li>
           <li>Tap the <strong>heart</strong> on any campground. It's saved on your <strong>Favorites</strong> page.</li>
           <li>On <strong>Favorites</strong>, type in the "Add a note" box under a campground to keep a note, like "arrive before dark".</li>
           <li>Tap the heart again to take it off your favorites.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="trips">
         <h2 class="rt-heading" id="trips" tabindex="-1">Plan a trip</h2>
         <ol class="steps">
           <li><strong>Sign in</strong> first.</li>
           <li>From <strong>Favorites</strong>: choose <strong>Plan a trip</strong>, tick the campgrounds you want as stops, type a name for the trip and press <strong>Save Trip</strong>.</li>
           <li>Or tap the <strong>+</strong> next to any campground, then pick one of your trips, or type a new trip name and press <strong>Create &amp; Add</strong>.</li>
           <li>To change a trip, open <strong>Trips</strong> and press <strong>Open</strong> next to it.</li>
           <li>On the trip's page, the up and down arrows change the order of the stops, and <strong>Remove</strong> takes a stop out. To add one of your favorites, pick it in <strong>Choose a favorite to add...</strong> and press <strong>Add</strong>.</li>
           <li><strong>Rename</strong> changes the trip's name, and <strong>Delete trip</strong> deletes it.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="account">
         <h2 class="rt-heading" id="account" tabindex="-1">My account</h2>
         <ol class="steps">
           <li>Choose <strong>Sign in</strong> at the top of the page. New here? Choose <strong>Need an account? Sign up</strong>, type a display name, your email and a password, and press <strong>Sign Up</strong>. Then check your email to verify your account.</li>
           <li>Forgot your password? Choose <strong>Forgot password?</strong>, type your email and press <strong>Send reset link</strong>. We'll email you a link to pick a new one.</li>
           <li>On <strong>Account</strong> you can change your display name (then <strong>Save Name</strong>), type a new password twice (then <strong>Update Password</strong>), or <strong>Delete Account</strong>.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="no-longer-listed">
         <h2 class="rt-heading" id="no-longer-listed" tabindex="-1">What does “No longer listed” mean?</h2>
         <ol class="steps">
           <li>The place we get that campground from doesn't list it anymore. It may have closed or changed its name.</li>
           <li>It stays in your favorites and trips, but you can't add it to a trip.</li>
           <li>Check with the campground before you go.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="contact">
         <h2 class="rt-heading" id="contact" tabindex="-1">Still stuck?</h2>
         <ol class="steps">
           <li>Email us at <a class="admin-email" [href]="'mailto:' + adminEmail">{{ adminEmail }}</a> and tell us what you were trying to do.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>
     </div>
     ```
  3. Create `src/app/features/help/help.component.scss`:
     ```scss
     :host {
       display: block;
     }

     .help {
       max-width: 760px;
     }

     .intro {
       margin: 0;
       font-size: 17px;
     }

     .jump-list,
     .steps {
       margin: 0;
       padding-left: 22px;
       display: flex;
       flex-direction: column;
       gap: 6px;
     }

     .jump-list a,
     .back-to-top {
       font-weight: 700;
     }

     .back-to-top {
       align-self: flex-start;
       font-size: 14px;
     }
     ```
  4. In `src/app/app.routes.ts`, right **before** the route whose `path` is `'**'` (the last one), insert:
     ```ts
       {
         path: 'help',
         title: 'Help',
         loadComponent: () => import('./features/help/help.component').then((m) => m.HelpComponent),
       },
     ```

- [x] **Step 2: The header "?" and the About Us link.**
  1. In `src/app/app.html`, right after the line `  <div class="nav-user">`, insert (before the `@if (supabase.session())`, so everyone gets it):
     ```html
         <a class="nav-pill nav-help" routerLink="/help" routerLinkActive="active" aria-label="Help" title="Help">?</a>
     ```
  2. In `src/app/app.scss`, right **before** the line `.nav-user {`, insert:
     ```scss
     .nav-help {
       justify-content: center;
       width: 44px;
       padding: 0;
       font-size: 20px;
       letter-spacing: 0;
     }
     ```
     It takes `.nav-pill`'s colours, border, hover and active state; only the shape changes. No new colours.
     Then, in the same file, right **after** the closing `}` of the existing `@media (640px < width < 1240px) {` block (the one that hides `.section-label`), insert a new block (so the header keeps one row as the admin at 1100px, Shawn's option A, and at 1250–1290px, where the section label is back; D7):
     ```scss

     /* The pills tighten a little below 1300px (room for the Help "?", spec 2 change #7): from 1240px
        the section label is back, and the admin's header needs the room up to about 1265px. */
     @media (640px < width < 1300px) {
       .nav-link,
       .nav-pill:not(.nav-help) {
         padding: 0 9px;
         letter-spacing: 0.5px;
       }
     }
     ```
  3. In `src/app/features/about/about.component.ts`, add the line `import { RouterLink } from '@angular/router';` after the `@angular/core` import, and add `  imports: [RouterLink],` right after the line `  selector: 'app-about',`.
  4. In `src/app/features/about/about.component.html`, right **before** the line `<section class="contact credits">`, insert:
     ```html
     <section class="contact help-link">
       <p>New to Campsites? <a routerLink="/help">How to use Campsites</a>.</p>
     </section>
     ```
  5. In `src/app/features/about/about.component.scss`, inside `.contact { … }`, change the selector line `  &.credits {` to the two lines `  &.credits,` and `  &.help-link {` (both sections then have no top padding).

- [x] **Step 3: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" within three tries, no errors (the existing initial-budget warning is fine; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: seven lines starting PASS (1–7), then "HELP CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0" (the "?" is a .nav-pill, so contrast, tap size and fit judge it too)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (Task 14 unchanged; on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (Task 13 unchanged; on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged)
  grep -cE 'rgba?\(' src/styles.scss
  # expect: 1 (unchanged)
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/app/features/help/help.component.scss src/app/app.scss; echo "grep exit $?"
  # expect: no matches, then "grep exit 1" (tokens only)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these nine lines:
  #   src/app/app.html
  #   src/app/app.routes.ts
  #   src/app/app.scss
  #   src/app/features/about/about.component.html
  #   src/app/features/about/about.component.scss
  #   src/app/features/about/about.component.ts
  #   src/app/features/help/help.component.html
  #   src/app/features/help/help.component.scss
  #   src/app/features/help/help.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (it now loads /help too; on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read spec 2 change #7 and spec 9's **Help**, and run `style-task.md`'s self-check.

- [x] **Step 4: Commit.** `git commit -m "Task 15: a Help page for non-technical users (spec 2 change #7, spec 9 Help)"`

**QC (for Shawn, in the browser):**
- Every page has a round **?** next to Sign in / Account in the header. It opens **Help**. The header still fits on one row on a laptop, and nothing scrolls sideways on a phone.
- Help reads clearly to someone non-technical: nine short how-tos, each a few numbered steps, with the buttons named exactly as on screen. "Jump to a question" takes you to each one, and "Back to top" brings you back.
- About Us has "New to Campsites? How to use Campsites."
- Try two or three how-tos on the Finder, word for word: do the steps work?

---

## Task 16: Prerendered public pages with search tags (SEO design §5.2–5.4)

> Added 2026-12-05 (Shawn approved the design 2026-11-30: `docs/superpowers/specs/2026-11-30-seo-launch-design.md`, a copy of `~/plans/2026-11-30-campsites-seo-launch-design.md` on Lisa). Tasks 1–15 are done and merged. Frontend and Vercel settings only: no database change. Read the design's §5.2–5.4 and §7 first. The production build now **prerenders** `/`, `/about` and `/help` to HTML at build time, so a search engine reads real text and tags; every other page stays client-only, served from the build's `index.csr.html`. Public pages get their own title, description, canonical link and share tags; every other page gets `noindex`. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production. **This task rewrites `vercel.json`** (hard rule 2's one exception, CLAUDE.md): exactly the content in Step 2, nothing else.

**Files:** Create: `src/main.server.ts`, `src/app/app.config.server.ts`, `src/app/app.routes.server.ts`, `src/app/core/seo.ts`. Modify: `package.json` and `package-lock.json` (only through Step 1's `npm install`), `angular.json`, `vercel.json`, `src/app/app.routes.ts`, `src/app/core/services/brand-title.strategy.ts`, `src/app/core/services/supabase.service.ts`, `src/app/features/finder/finder.component.ts`, `src/app/features/finder/finder.component.html`. No other file.

**Interfaces:** Consumes: `BrandTitleStrategy` and `SITE_TITLE` (Task 11: "<route title> · Campsites · Forge Outdoors"), the routes' `title`s, `SupabaseService.ready` (Task 3), the Finder's `ngOnInit` (Task 6), `<app-campground-map>` (Task 5). Produces: `PageSeo`, `SITE_URL`, `SHARE_IMAGE`, `SITE_NAME` (`src/app/core/seo.ts`); a route's `data.seo` (a `PageSeo`) makes it a public page; `serverRoutes`; in the build, `index.html`, `about/index.html` and `help/index.html` (prerendered) and `index.csr.html` (the client shell).

**Why each piece** (so a retry doesn't "simplify" one away):
- **Prerendering runs the app in Node,** where there is no `window`, `navigator` or `localStorage`. On the server the Supabase client is made without a session (`persistSession: false`, nothing read from storage) and `ready` resolves at once; the Finder's `ngOnInit` returns at once, so the prerendered home page is the Finder's "Finding campgrounds near you..." state. The map is in `@defer`, so Leaflet (which reads `window` when it loads) is never loaded in Node.
- **No hydration:** the browser builds the page again over the prerendered HTML (`app-root` is replaced). That is why `seo-check` case 3 requires exactly one header and one h1.
- **`vercel.json`'s `routes`:** files first (the prerendered pages, `index.csr.html`, assets), then the client-only pages get the shell with a 200, then anything else gets the shell with a **404**, which the app draws as "Page not found". `ralphloop/serve-spa.mjs` (the checks' server) reads these same routes, so the checks see what Vercel serves.
- **The build must use `--configuration production,local`** from now on (Global Constraints): prerendering makes a Supabase client, and the committed `environment.ts` has no URL, so a plain `npx ng build` fails with "supabaseUrl is required". On Vercel, `scripts/write-env.mjs` fills it in first, as before.

**Check script:** `ralphloop/seo-check.mjs` (Lisa, 2026-12-04; the loop's, so never edit it). `node ralphloop/seo-check.mjs <build> <16|17|18|19>` judges the cases of that task and of the tasks run before it (the order is 16, 19, 17, 18), plus case 20 (no console errors) always. "Raw" means the HTML the server sends, read without JavaScript, as a search engine does. Task 16's cases: **1** raw tags: `/about` and `/help` carry their exact title, description, canonical link (`https://campsites.forgeoutdoors.app` + path), the six `og:` and four `twitter:` tags, no robots tag, and their h1; `/` carries its title, description and canonical; **2** served like Vercel: `/about` and `/help` are prerendered (200, their h1 in the raw HTML); `/favorites`, `/trips/1`, `/account`, `/admin`, `/login`, `/signup`, `/forgot-password` and `/reset-password` get the client shell with a 200; `/no-such-page` gets the shell with a 404; **3** tags in the browser: `/about` boots to one header and one h1; clicking the header's "?" moves the title, description and canonical to Help's; then its header "Sign in" (inside the app) leaves `/login` with `noindex` and no description, canonical, `og:title` or `twitter:title`; `/no-such-page` has `noindex` and the title "Page not found · Campsites · Forge Outdoors". `header-check.mjs` case 1 and `help-check.mjs` case 2 now expect the new public titles, and `console-check.mjs` ignores `/no-such-page`'s own 404 (all three changed by Lisa in this plan's PR; until this task merges, header case 1 and help case 2 fail on `main`, as expected). Exit 0 all pass, 1 a case fails, 2 the check couldn't run.

- [x] **Step 1: Prove the check fails, then prerender the public pages.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/ public/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/seo-check.mjs dist/campsite-finder/browser 16; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "FAIL 1 raw search tags", "FAIL 2 served like Vercel", "FAIL 3 tags in the browser" and "PASS 20 no console errors", then "SEO CHECK (task 16) FAILED: 3 of 4.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line, such as `net::ERR_NETWORK_CHANGED` on Ralph), run the `node ralphloop/seo-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then:**
  1. Add the server-rendering packages (exactly these versions; `npm` writes `package.json` and `package-lock.json`, never edit them by hand):
     ```bash
     npm install --no-audit --no-fund @angular/ssr@22.2.4 @angular/platform-server@22.2.3 @angular/router@22.2.3
     git diff package.json
     # expect: "@angular/router" changes from "^22.2.0" to "^22.2.3", and "@angular/platform-server": "^22.2.3" and "@angular/ssr": "^22.2.4" are added; nothing else
     ```
  2. In `angular.json`, replace:
     ```json
                   "src/styles.scss"
                 ]
               },
     ```
     with:
     ```json
                   "src/styles.scss"
                 ],
                 "server": "src/main.server.ts",
                 "outputMode": "static"
               },
     ```
  3. Create `src/main.server.ts`:
     ```ts
     import { BootstrapContext, bootstrapApplication } from '@angular/platform-browser';
     import { App } from './app/app';
     import { config } from './app/app.config.server';

     const bootstrap = (context: BootstrapContext) => bootstrapApplication(App, config, context);

     export default bootstrap;
     ```
  4. Create `src/app/app.config.server.ts`:
     ```ts
     import { ApplicationConfig, mergeApplicationConfig } from '@angular/core';
     import { provideServerRendering, withRoutes } from '@angular/ssr';
     import { appConfig } from './app.config';
     import { serverRoutes } from './app.routes.server';

     const serverConfig: ApplicationConfig = {
       providers: [provideServerRendering(withRoutes(serverRoutes))],
     };

     export const config = mergeApplicationConfig(appConfig, serverConfig);
     ```
  5. Create `src/app/app.routes.server.ts` (Task 18 adds the state pages here):
     ```ts
     import { RenderMode, ServerRoute } from '@angular/ssr';

     export const serverRoutes: ServerRoute[] = [
       { path: '', renderMode: RenderMode.Prerender },
       { path: 'about', renderMode: RenderMode.Prerender },
       { path: 'help', renderMode: RenderMode.Prerender },
       { path: '**', renderMode: RenderMode.Client },
     ];
     ```
  6. In `src/app/core/services/supabase.service.ts`, replace:
     ```ts
     import { Injectable, signal } from '@angular/core';
     import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
     ```
     with:
     ```ts
     import { Injectable, PLATFORM_ID, inject, signal } from '@angular/core';
     import { isPlatformBrowser } from '@angular/common';
     import { createClient, Session, SupabaseClient } from '@supabase/supabase-js';
     ```
  7. In `src/app/core/services/supabase.service.ts`, replace:
     ```ts
       readonly client: SupabaseClient = createClient(environment.supabaseUrl, environment.supabaseAnonKey);
     ```
     with:
     ```ts
       private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
       readonly client: SupabaseClient = this.isBrowser
         ? createClient(environment.supabaseUrl, environment.supabaseAnonKey)
         : createClient(environment.supabaseUrl, environment.supabaseAnonKey, {
             auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
           });
     ```
  8. In `src/app/core/services/supabase.service.ts`, replace:
     ```ts
       constructor() {
         this.ready = this.client.auth.getSession().then(({ data }) => {
     ```
     with:
     ```ts
       constructor() {
         if (!this.isBrowser) {
           this.ready = Promise.resolve();
           return;
         }
         this.ready = this.client.auth.getSession().then(({ data }) => {
     ```
  9. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
     import { Component, computed, inject, OnInit, signal } from '@angular/core';
     import { NgTemplateOutlet } from '@angular/common';
     ```
     with:
     ```ts
     import { Component, computed, inject, OnInit, PLATFORM_ID, signal } from '@angular/core';
     import { isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
     ```
  10. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
     export class FinderComponent implements OnInit {
     ```
     with:
     ```ts
     export class FinderComponent implements OnInit {
       private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
     ```
  11. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
       ngOnInit(): void {
     ```
     with:
     ```ts
       ngOnInit(): void {
         // Prerendering (no browser): no location, storage or data; the page is drawn in its loading state.
         if (!this.isBrowser) return;
     ```
  12. In `src/app/features/finder/finder.component.html`, replace:
     ```html
           <app-campground-map
             [campgrounds]="results()"
             [selectedId]="selected()?.id ?? null"
             [searchLocation]="searchLocation()"
             [allowLocationPick]="true"
             [fitToCampgrounds]="fitResults()"
             (viewDetails)="viewDetails($event)"
             (addToTrip)="addToTrip($event)"
             (locationPick)="pickLocation($event)"
           />
     ```
     with:
     ```html
           @defer {
             <app-campground-map
               [campgrounds]="results()"
               [selectedId]="selected()?.id ?? null"
               [searchLocation]="searchLocation()"
               [allowLocationPick]="true"
               [fitToCampgrounds]="fitResults()"
               (viewDetails)="viewDetails($event)"
               (addToTrip)="addToTrip($event)"
               (locationPick)="pickLocation($event)"
             />
           }
     ```

  Check: `rm -rf dist && npx ng build --configuration production,local` prints "Prerendered 3 static routes.", and `ls dist/campsite-finder/browser/index.html dist/campsite-finder/browser/index.csr.html dist/campsite-finder/browser/about/index.html dist/campsite-finder/browser/help/index.html` lists all four.

- [x] **Step 2: The search tags and the Vercel routes.**
  1. Create `src/app/core/seo.ts`:
     ```ts
     /** The site's address: canonical links and share tags point here (design 2026-11-30, §5.3). */
     export const SITE_URL = 'https://campsites.forgeoutdoors.app';

     /** The 1200×630 share image (public/og-image.png); the real one replaces the placeholder file. */
     export const SHARE_IMAGE = `${SITE_URL}/og-image.png`;

     /** The name share cards show. */
     export const SITE_NAME = 'Forge Outdoors · Campsites';

     /**
      * A public page's search tags, as a route's `data.seo` (or a resolver of that name). The title is the
      * whole tab title. A page without one gets the brand suffix and `noindex`.
      */
     export interface PageSeo {
       title: string;
       description: string;
     }
     ```
  2. Replace the whole of `src/app/core/services/brand-title.strategy.ts` (a route with `data.seo` is a public page; every other page gets `noindex` and loses the public tags, so a tag never lingers after leaving a public page) with:
     ```ts
     import { DOCUMENT, Injectable, inject } from '@angular/core';
     import { Meta, Title } from '@angular/platform-browser';
     import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
     import { PageSeo, SHARE_IMAGE, SITE_NAME, SITE_URL } from '../seo';

     /** The end of every tab title (spec 2, change #6). */
     export const SITE_TITLE = 'Campsites · Forge Outdoors';

     /** The tags a public page gets and every other page loses (design 2026-11-30, §5.3). */
     const SHARE_TAGS = ['og:type', 'og:site_name', 'og:title', 'og:description', 'og:url', 'og:image'];
     const CARD_TAGS = ['twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'];

     /**
      * Tab titles and search tags, on every navigation (and while prerendering).
      * - A route with `data.seo` (a public page): its title as the whole tab title, a meta description,
      *   a canonical link on SITE_URL (the path, no query), Open Graph and Twitter card tags, no robots tag.
      * - Any other route: "<route title> · Campsites · Forge Outdoors" (or just the suffix), `noindex`,
      *   and none of the tags above.
      */
     @Injectable({ providedIn: 'root' })
     export class BrandTitleStrategy extends TitleStrategy {
       private readonly title = inject(Title);
       private readonly meta = inject(Meta);
       private readonly document = inject(DOCUMENT);

       override updateTitle(snapshot: RouterStateSnapshot): void {
         let route = snapshot.root;
         while (route.firstChild) route = route.firstChild;
         const seo = route.data['seo'] as PageSeo | undefined;
         if (seo) {
           this.title.setTitle(seo.title);
           this.publicTags(seo, snapshot.url.split(/[?#]/)[0]);
         } else {
           const page = this.buildTitle(snapshot);
           this.title.setTitle(page ? `${page} · ${SITE_TITLE}` : SITE_TITLE);
           this.privateTags();
         }
       }

       private publicTags(seo: PageSeo, path: string): void {
         const url = SITE_URL + path;
         this.meta.removeTag('name="robots"');
         this.meta.updateTag({ name: 'description', content: seo.description });
         const share: Record<string, string> = {
           'og:type': 'website',
           'og:site_name': SITE_NAME,
           'og:title': seo.title,
           'og:description': seo.description,
           'og:url': url,
           'og:image': SHARE_IMAGE,
         };
         for (const [property, content] of Object.entries(share)) this.meta.updateTag({ property, content });
         const card: Record<string, string> = {
           'twitter:card': 'summary_large_image',
           'twitter:title': seo.title,
           'twitter:description': seo.description,
           'twitter:image': SHARE_IMAGE,
         };
         for (const [name, content] of Object.entries(card)) this.meta.updateTag({ name, content });
         this.canonical().setAttribute('href', url);
       }

       private privateTags(): void {
         this.meta.updateTag({ name: 'robots', content: 'noindex' });
         this.meta.removeTag('name="description"');
         for (const property of SHARE_TAGS) this.meta.removeTag(`property="${property}"`);
         for (const name of CARD_TAGS) this.meta.removeTag(`name="${name}"`);
         this.document.head.querySelector('link[rel="canonical"]')?.remove();
       }

       /** The page's one <link rel="canonical">, made if it isn't there yet. */
       private canonical(): HTMLLinkElement {
         const head = this.document.head;
         let link = head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
         if (!link) {
           link = this.document.createElement('link');
           link.setAttribute('rel', 'canonical');
           head.appendChild(link);
         }
         return link;
       }
     }
     ```
  3. In `src/app/app.routes.ts`, replace:
     ```ts
     import { guestGuard } from './core/guards/guest.guard';
     ```
     with:
     ```ts
     import { guestGuard } from './core/guards/guest.guard';
     import { PageSeo } from './core/seo';

     /** The public pages' search tags (design 2026-11-30, §7). */
     const HOME_SEO: PageSeo = {
       title: 'Campground Finder: Federal & State Campgrounds Near You',
       description:
         'Find public campgrounds near you on one free map: national parks, national forests, state parks, BLM and Army Corps sites in all 50 states.',
     };
     const ABOUT_SEO: PageSeo = {
       title: 'About Campsites · Forge Outdoors',
       description:
         'A free campground map built by one camper who got tired of checking five websites. Federal and state campgrounds, sorted by distance.',
     };
     const HELP_SEO: PageSeo = {
       title: 'How to Use Campsites · Forge Outdoors',
       description:
         'Find campgrounds near you, filter by agency and distance, save favorites, and plan multi-stop camping trips. Quick how-tos.',
     };
     ```
  4. In `src/app/app.routes.ts`, replace:
     ```ts
         path: '',
         loadComponent: () => import('./features/finder/finder.component').then((m) => m.FinderComponent),
     ```
     with:
     ```ts
         path: '',
         data: { seo: HOME_SEO },
         loadComponent: () => import('./features/finder/finder.component').then((m) => m.FinderComponent),
     ```
  5. In `src/app/app.routes.ts`, replace:
     ```ts
         title: 'About Us',
     ```
     with:
     ```ts
         title: 'About Us',
         data: { seo: ABOUT_SEO },
     ```
  6. In `src/app/app.routes.ts`, replace:
     ```ts
         title: 'Help',
     ```
     with:
     ```ts
         title: 'Help',
         data: { seo: HELP_SEO },
     ```
  7. Replace the whole of `vercel.json` (hard rule 2's exception for this task: exactly this, nothing else) with:
     ```json
     {
       "buildCommand": "node scripts/write-env.mjs && npm run build",
       "outputDirectory": "dist/campsite-finder/browser",
       "routes": [
         { "handle": "filesystem" },
         {
           "src": "/(favorites|trips|trips/[^/]+|account|admin|login|signup|forgot-password|reset-password)/?",
           "dest": "/index.csr.html"
         },
         { "src": "/.*", "dest": "/index.csr.html", "status": 404 }
       ]
     }
     ```

- [x] **Step 3: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 3 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, now about 825–831 kB, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 16; echo "exit $?"
  # expect: 4 lines starting PASS, then "SEO CHECK (task 16) PASSED: all 4.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (Task 15 unchanged; on "exit 2", run it once more)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (Task 14 unchanged; on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (Task 13 unchanged; on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged; case 3 at 390px failed once in 13 runs while this plan was checked (Task 16, then four passes), so on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  ls dist/campsite-finder/browser/index.csr.html dist/campsite-finder/browser/about/index.html dist/campsite-finder/browser/help/index.html
  # expect: the three paths, no "No such file"
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 13 lines:
  #   angular.json
  #   package-lock.json
  #   package.json
  #   src/app/app.config.server.ts
  #   src/app/app.routes.server.ts
  #   src/app/app.routes.ts
  #   src/app/core/seo.ts
  #   src/app/core/services/brand-title.strategy.ts
  #   src/app/core/services/supabase.service.ts
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.ts
  #   src/main.server.ts
  #   vercel.json
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the design's §5.2–5.4 and §7, and run `style-task.md`'s self-check.

- [x] **Step 4: Commit.** `git commit -m "Task 16: prerendered public pages with search tags (SEO design §5.2–5.4)"`

**QC (for Shawn, in the browser):**
- On the Vercel preview, every page looks and works as before: the Finder finds you, the map, Favorites, Trips, Account and Admin. Reload a deep link (a trip, `/account`) while signed in: it opens as before.
- Right-click → View page source on `/about`: the About text is in the source, with the title "About Campsites · Forge Outdoors". The home page's source has its title "Campground Finder: Federal & State Campgrounds Near You".
- A made-up address such as `/no-such-page` shows "Page not found". Lisa confirms the status codes on the preview before the merge: `curl -sI <preview>/no-such-page` answers `404`; `/favorites`, `/trips/x` and `/login` answer `200`; `/about` answers `200` with the About text in `curl -s <preview>/about`.

---

## Task 19: The header says "Campsites", once (spec 2, change #8)

> Added 2026-12-07 (Shawn, 2026-12-07: the header must never show both "Campsites" and "Finder", nor "Campsites" twice). Task 16 is done and merged. **This task runs right after Task 16, before Tasks 17 and 18** (Shawn, 2026-12-08: the header fix goes live first). Frontend only. Read spec 2's **Change #8** first. The header's first nav link reads "Campsites" instead of "Finder", and the separate CAMPSITES section label goes, so the word appears once at every width (the brand link's screen-reader label drops it too); the not-found page's button reads "Back to Campsites"; Help's first how-to opens "Open the Campsite Finder." **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Modify: `src/app/app.html`, `src/app/app.scss`, `src/app/features/not-found/not-found.component.html`, `src/app/features/help/help.component.html`. No other file.

**Interfaces:** Consumes: the header (Task 11: `.brand`, `.section-label`, `.nav-link`; Task 15: the pills' tightening between 640px and 1300px), the not-found page (Task 2), Help's first how-to (Task 15). Produces: a header whose only "Campsites", visible or read aloud, is its first nav link; no `.section-label` anywhere.

**Why each piece:**
- **Help's "Open the Campsite Finder." is plain text,** not bold: on the Help page bold means a label on screen, and `help-check` case 4 requires every bold name to be one. The old bold "Finder" would fail it once the link is renamed.
- **The pills' tightening (640–1300px) stays:** without the label the header has more room, so it can only fit better; `header-check` case 7 still proves one row.
- **The brand link's `aria-label` becomes "Forge Outdoors, home"** (Lisa, 2026-12-08, plan review): a screen reader would otherwise hear "Campsites" twice in the header.
- **Nothing else that says "Finder" changes:** the search title "Campground Finder: …", Help's other mentions, Favorites' empty text and the state pages' button stay (Shawn, 2026-12-07).

**Check script:** `ralphloop/seo-check.mjs … 19` (see Task 16) adds **21**: at 1440, 1280, 1024 and 390px signed out and at 1440px signed in, there's no section label, the header's words (visible, plus its `aria-label` and `title` values) hold "Campsites" exactly once and never "Finder", and its first nav link reads "Campsites" and goes to `/`; the not-found page's button reads "Back to Campsites"; Help's first how-to begins "Open the Campsite Finder." and Help has no bold "Finder". Run order is 16, 19, 17, 18, so `… 19` judges Task 16's cases 1–3, 20 and 21 (5 in all), and Tasks 17 and 18 keep judging 21. `header-check.mjs` case 2 no longer requires the label (Lisa, in this plan's PR), so it passes before and after this task.

- [x] **Step 1: Prove the check fails, then rename the header link, drop "Campsites" from the brand's label and remove the section label.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/ public/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/seo-check.mjs dist/campsite-finder/browser 19; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "PASS 1", "PASS 2", "PASS 3" and "PASS 20 no console errors", then "FAIL 21 the header says Campsites once", then "SEO CHECK (task 19) FAILED: 1 of 5.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line, such as `net::ERR_NETWORK_CHANGED` on Ralph), run the `node ralphloop/seo-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then:**
  1. In `src/app/app.html`, replace:
     ```html
       <a class="brand" routerLink="/" aria-label="Forge Outdoors Campsites, home">
     ```
     with:
     ```html
       <a class="brand" routerLink="/" aria-label="Forge Outdoors, home">
     ```
  2. In `src/app/app.html`, delete these lines:
     ```html
       <span class="section-label">Campsites</span>
     ```
  3. In `src/app/app.html`, replace:
     ```html
         <a class="nav-link" routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Finder</a>
     ```
     with:
     ```html
         <a class="nav-link" routerLink="/" routerLinkActive="active" [routerLinkActiveOptions]="{ exact: true }">Campsites</a>
     ```
  4. In `src/app/app.scss`, delete these lines:
     ```scss
     .section-label {
       padding: 4px 12px;
       border: 3px solid var(--rt-ink);
       border-radius: 999px;
       background: var(--rt-mustard);
       color: var(--rt-ink);
       font-family: var(--rt-display);
       font-size: 15px;
       line-height: 1.2;
       letter-spacing: 2px;
       text-transform: uppercase;
       white-space: nowrap;
     }

     ```
  5. In `src/app/app.scss`, delete these lines:
     ```scss
     /* Between phone and wide screens the static section label gives way, so the header keeps one row. */
     @media (640px < width < 1240px) {
       .section-label {
         display: none;
       }
     }

     ```
  6. In `src/app/app.scss`, replace:
     ```scss
     /* The pills tighten a little below 1300px (room for the Help "?", spec 2 change #7): from 1240px
        the section label is back, and the admin's header needs the room up to about 1265px. */
     ```
     with:
     ```scss
     /* The pills tighten a little below 1300px (room for the Help "?", spec 2 change #7), so the
        admin's header keeps one row. */
     ```
  7. In `src/app/app.scss`, delete these lines:
     ```scss

       .section-label {
         padding: 3px 10px;
         border-width: 2px;
         font-size: 11px;
         letter-spacing: 2px;
       }
     ```

- [x] **Step 2: The not-found button and Help's first how-to.**
  1. In `src/app/features/not-found/not-found.component.html`, replace:
     ```html
         <a class="rt-btn rt-btn--cherry" routerLink="/">Back to the Finder</a>
     ```
     with:
     ```html
         <a class="rt-btn rt-btn--cherry" routerLink="/">Back to Campsites</a>
     ```
  2. In `src/app/features/help/help.component.html`, replace:
     ```html
           <li>Open the <strong>Finder</strong>. When your browser asks to use your location, choose <strong>Allow</strong>. The nearest campgrounds are listed first, with how many miles away they are.</li>
     ```
     with:
     ```html
           <li>Open the Campsite Finder. When your browser asks to use your location, choose <strong>Allow</strong>. The nearest campgrounds are listed first, with how many miles away they are.</li>
     ```

- [x] **Step 3: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 3 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, now about 825–831 kB, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 19; echo "exit $?"
  # expect: 5 lines starting PASS, then "SEO CHECK (task 19) PASSED: all 5.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (Task 15 unchanged; on "exit 2", run it once more)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (Task 14 unchanged; on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (Task 13 unchanged; on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged; case 3 at 390px failed once in 13 runs while this plan was checked (Task 16, then four passes), so on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  grep -rn 'section-label' src/; echo "grep exit $?"
  # expect: no matches, then "grep exit 1"
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 4 lines:
  #   src/app/app.html
  #   src/app/app.scss
  #   src/app/features/help/help.component.html
  #   src/app/features/not-found/not-found.component.html
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read spec 2's **Change #8**, and run `style-task.md`'s self-check.

- [x] **Step 4: Commit.** `git commit -m "Task 19: the header says Campsites, once (spec 2, change #8)"`

**QC (for Shawn, in the browser):**
- The header reads "Forge Outdoors", then CAMPSITES · FAVORITES · TRIPS · ABOUT US, then "?" and Sign in. "Campsites" appears once and "Finder" never, on a wide screen, a laptop and a phone. Lisa sends screenshots of the header at 1440, 1280, 1024 and 390px with the preview.
- A made-up address shows "Page not found" with **Back to Campsites**.
- Help's first how-to starts "Open the Campsite Finder."

---

## Task 17: The home page's intro, a calmer location prompt, About's story, robots.txt and sitemap.xml (SEO design §5.4–5.5)

> Added 2026-12-05 (same design as Task 16). Tasks 16 and 19 are done and merged (Task 19 runs before this one; Shawn, 2026-12-08). Frontend only. Read the design's §5.4, §5.5 and §7 first. The home page gets an h1 and three paragraphs that show until the Finder has results (while it locates you, when location is blocked, and in the prerendered page); a denied location becomes a calm prompt instead of a red error; About Us gets its story; `robots.txt` and `sitemap.xml` are served. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Create: `src/app/features/finder/home-intro.component.ts`, `public/robots.txt`, `public/sitemap.xml`. Modify: `src/app/features/finder/finder.component.ts`, `src/app/features/finder/finder.component.html`, `src/app/core/services/geolocation.service.ts`, `src/app/features/about/about.component.html`, `src/app/features/about/about.component.scss`. No other file.

**Interfaces:** Consumes: the Finder's status area (`pageError()`, `loading()`, `locationBlocked()`, the manual panel; Task 6), `GeolocationService` (Task 6), `rt-title`, `rt-heading`, `rt-message`, `rt-message--error` (Task 2), About's `section.contact` (Tasks 13, 15), `SITE_URL` (Task 16). Produces: `<app-home-intro>` (`HomeIntroComponent`: the intro, then whatever it wraps), `LocationDeniedError`, the Finder's `locationDenied` signal, About's `section.contact.story`, `/robots.txt`, `/sitemap.xml` (Task 18 adds the state pages to it).

**Why each piece:**
- **The intro wraps the status area** (`<app-home-intro>` with the status as its content): the h1 and intro come first, then the prompt or "Finding campgrounds near you...", so the first text on the page is never an error (design §5.5). Once results come, the map and list have the page as before.
- **The prompt's look follows the error's type,** not the browser's permission state: headless and first-time browsers report "prompt", not "denied", for a dismissed request. A `LocationDeniedError` (code 1) is drawn as plain text; a timeout or an unavailable position stays an error.

**Check script:** `ralphloop/seo-check.mjs … 17` (see Task 16) adds: **4** raw home: the first h1 is "Every public campground near you, on one map.", then the intro's three paragraphs, all before "Finding campgrounds near you"; **5** location blocked (in the browser): the intro's h1 is the first heading of the page's main area, then "Allow location to see the campgrounds closest to you first.", not styled as an error, and the latitude box; a search from that box that then fails (a stubbed HTTP 500) is styled as an error; **6** raw About Us: the h2 "Why this exists" and the story's three paragraphs, the contact email and the OpenStreetMap credit, and "Because it sounded fun." is gone; **7** `/robots.txt`: 200, `text/plain`, exactly the expected lines; **8** `/sitemap.xml`: 200, XML, a sitemaps.org `urlset` of exactly `/`, `/about` and `/help`, each prerendered; **9** `/og-image.png`: 200, `image/png`, 1200×630 (Lisa's placeholder, already in `public/`).

- [x] **Step 1: Prove the check fails, then add the home intro and the calmer prompt.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/ public/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/seo-check.mjs dist/campsite-finder/browser 17; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "PASS 1", "PASS 2", "PASS 3", "FAIL 4 raw home intro", "FAIL 5 location blocked", "FAIL 6 raw About Us", "FAIL 7 robots.txt", "FAIL 8 sitemap.xml", "PASS 9 share image", "PASS 20 no console errors" and "PASS 21 the header says Campsites once", then "SEO CHECK (task 17) FAILED: 5 of 11.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line, such as `net::ERR_NETWORK_CHANGED` on Ralph), run the `node ralphloop/seo-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then:**
  1. Create `src/app/features/finder/home-intro.component.ts` (Task 18 adds the "Browse by state" grid after `<ng-content />`):
     ```ts
     import { Component } from '@angular/core';

     /**
      * The home page's welcome text (design 2026-11-30, §5.5 and §7). The Finder shows it until it has
      * results: while it finds the visitor's location, when location is blocked, and in the prerendered
      * page search engines read. Once results come, the map and list have the page as before. The Finder's
      * status (the location prompt or "Finding campgrounds…") is projected in right after the intro.
      */
     @Component({
       selector: 'app-home-intro',
       template: `
         <section class="home-intro">
           <h1 class="rt-title">Every public campground near you, on one map.</h1>
           <p>
             Campsites shows 7,000+ campgrounds run by the National Park Service, the Forest Service, the Bureau of
             Land Management, the Army Corps of Engineers and all 50 state park systems. Allow location and the
             closest ones come up first, with the miles to each.
           </p>
           <p>
             Narrow it down by who runs the campground, which state or national park it's in, and how far you want to
             drive. Most listings link straight to Recreation.gov or the state park's site to book, and every one has
             directions.
           </p>
           <p>Free to use. Sign up to save favorites, keep notes, and plan trips with several stops.</p>
         </section>
         <ng-content />
       `,
       styles: `
         :host {
           display: block;
         }
         .home-intro {
           padding: 24px 32px 0;
           max-width: 720px;
         }
         .rt-title {
           font-size: 32px;
           line-height: 1.1;
           margin-bottom: 12px;
         }
         p {
           margin: 0 0 10px;
           line-height: 1.5;
         }
         @media (max-width: 900px) {
           .home-intro {
             padding: 16px 16px 0;
           }
           .rt-title {
             font-size: 26px;
           }
         }
       `,
     })
     export class HomeIntroComponent {}
     ```
  2. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
     import { GeolocationService } from '../../core/services/geolocation.service';
     ```
     with:
     ```ts
     import { GeolocationService, LocationDeniedError } from '../../core/services/geolocation.service';
     import { HomeIntroComponent } from './home-intro.component';
     ```
  3. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
       imports: [FormsModule, NgTemplateOutlet, RouterLink, MultiSelect, CampgroundMapComponent, CampgroundTableComponent],
     ```
     with:
     ```ts
       imports: [
         FormsModule,
         NgTemplateOutlet,
         RouterLink,
         MultiSelect,
         CampgroundMapComponent,
         CampgroundTableComponent,
         HomeIntroComponent,
       ],
     ```
  4. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
       protected readonly locationBlocked = signal(false);
     ```
     with:
     ```ts
       protected readonly locationBlocked = signal(false);
       /** The last location request was denied: its message is a prompt, not an error (design 2026-11-30, §5.5). */
       protected readonly locationDenied = signal(false);
     ```
  5. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
           this.locationBlocked.set(blocked);
     ```
     with:
     ```ts
           this.locationBlocked.set(blocked);
           this.locationDenied.set(err instanceof LocationDeniedError);
     ```
  6. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
         this.pageError.set(null);
     ```
     with (each search starts clean, so a later failure is never drawn as the prompt):
     ```ts
         this.pageError.set(null);
         this.locationDenied.set(false);
     ```
  7. In `src/app/features/finder/finder.component.html`, replace:
     ```html
     @if (pageError(); as error) {
       <div class="status-area">
         <p class="rt-message rt-message--error">{{ error }}</p>
         @if (locationBlocked()) {
           <p class="rt-notice">
             Location is blocked for this site. Click the icon left of the address bar → Site settings → Location →
             Allow, then press Use my device location again.
           </p>
         }
         <button type="button" class="rt-text-btn rt-text-btn--teal retry" (click)="loadNearest()">
           Use my device location
         </button>
         <ng-container [ngTemplateOutlet]="manualPanel" [ngTemplateOutletContext]="{ $implicit: false }" />
       </div>
     } @else if (loading()) {
       <div class="status-area">
         <p>Finding campgrounds near you...</p>
       </div>
     ```
     with:
     ```html
     @if (pageError(); as error) {
       <app-home-intro>
         <div class="status-area">
           <p class="rt-message" [class.rt-message--error]="!locationDenied()">{{ error }}</p>
           @if (locationBlocked()) {
             <p class="rt-notice">
               Location is blocked for this site. Click the icon left of the address bar → Site settings → Location →
               Allow, then press Use my device location again.
             </p>
           }
           <button type="button" class="rt-text-btn rt-text-btn--teal retry" (click)="loadNearest()">
             Use my device location
           </button>
           <ng-container [ngTemplateOutlet]="manualPanel" [ngTemplateOutletContext]="{ $implicit: false }" />
         </div>
       </app-home-intro>
     } @else if (loading()) {
       <app-home-intro>
         <div class="status-area">
           <p>Finding campgrounds near you...</p>
         </div>
       </app-home-intro>
     ```
  8. In `src/app/core/services/geolocation.service.ts`, replace:
     ```ts
     const MANUAL_HINT = 'Enter your coordinates below to search manually.';
     ```
     with:
     ```ts
     const MANUAL_HINT = 'Enter your coordinates below to search manually.';

     /** The visitor said no to location (or hasn't said yes): the Finder asks calmly instead of showing an error. */
     export class LocationDeniedError extends Error {}
     ```
  9. In `src/app/core/services/geolocation.service.ts`, replace:
     ```ts
             (error) => reject(new Error(this.messageFor(error))),
     ```
     with:
     ```ts
             (error) =>
               reject(error.code === 1 ? new LocationDeniedError(this.messageFor(error)) : new Error(this.messageFor(error))),
     ```
  10. In `src/app/core/services/geolocation.service.ts`, replace:
     ```ts
             return `Location access was denied. ${MANUAL_HINT}`;
     ```
     with:
     ```ts
             return `Allow location to see the campgrounds closest to you first. ${MANUAL_HINT}`;
     ```

- [x] **Step 2: About's story, robots.txt and sitemap.xml.**
  1. In `src/app/features/about/about.component.html`, delete these lines:
     ```html
       <p class="tagline">Because it sounded fun.</p>
     ```
  2. In `src/app/features/about/about.component.html`, replace:
     ```html
       <h1>About Us</h1>
     </section>
     ```
     with:
     ```html
       <h1>About Us</h1>
     </section>
     <section class="contact story">
       <h2 class="rt-heading">Why this exists</h2>
       <p>
         Planning a camping trip meant one tab for Recreation.gov, another for the state parks site, a third for the
         national forest, and a map to figure out which was closest. I built Campsites to put them all on one map, because
         it sounded fun and because I wanted it.
       </p>
       <p>
         It covers federal campgrounds from the National Park Service, Forest Service, BLM, Army Corps of Engineers and
         Fish &amp; Wildlife Service, plus state parks and state forests in every state. Listings refresh regularly, and if
         a campground drops out of the source data it's marked “No longer listed” instead of disappearing from your
         trips.
       </p>
       <p>Campsites is part of Forge Outdoors, a small set of camping tools from Farmer Forge.</p>
     </section>
     ```
  3. In `src/app/features/about/about.component.scss`, delete these lines:
     ```scss
     .tagline {
       margin: 0;
       font-family: var(--rt-display);
       font-size: clamp(20px, 4vw, 28px);
       color: var(--rt-ink);
       background: var(--rt-mustard);
       border: 3px solid var(--rt-ink);
       border-radius: 999px;
       padding: 10px 28px;
       box-shadow: 4px 4px 0 var(--rt-ink);
     }

     ```
  4. In `src/app/features/about/about.component.scss`, replace:
     ```scss
       &.help-link {
         padding-top: 0;
       }
     ```
     with:
     ```scss
       &.help-link {
         padding-top: 0;
       }

       &.story {
         flex-direction: column;
         align-items: center;
         gap: 16px;
         padding-bottom: 32px;

         p {
           text-align: left;
         }
       }
     ```
  5. Create `public/robots.txt`:
     ```text
     User-agent: *
     Allow: /
     Disallow: /favorites
     Disallow: /trips
     Disallow: /account
     Disallow: /admin
     Disallow: /login
     Disallow: /signup
     Disallow: /forgot-password
     Disallow: /reset-password

     Sitemap: https://campsites.forgeoutdoors.app/sitemap.xml
     ```
  6. Create `public/sitemap.xml`:
     ```xml
     <?xml version="1.0" encoding="UTF-8"?>
     <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
       <url><loc>https://campsites.forgeoutdoors.app/</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/about</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/help</loc></url>
     </urlset>
     ```

- [x] **Step 3: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 3 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, now about 825–831 kB, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 17; echo "exit $?"
  # expect: 11 lines starting PASS, then "SEO CHECK (task 17) PASSED: all 11.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (Task 15 unchanged; on "exit 2", run it once more)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (Task 14 unchanged; on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (Task 13 unchanged; on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged; case 3 at 390px failed once in 13 runs while this plan was checked (Task 16, then four passes), so on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  grep -rn 'Location access was denied' src/; echo "grep exit $?"
  # expect: no matches, then "grep exit 1"
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/app/features/finder/home-intro.component.ts src/app/features/about/about.component.scss; echo "grep exit $?"
  # expect: no matches, then "grep exit 1" (tokens only)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 8 lines:
  #   public/robots.txt
  #   public/sitemap.xml
  #   src/app/core/services/geolocation.service.ts
  #   src/app/features/about/about.component.html
  #   src/app/features/about/about.component.scss
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/finder/home-intro.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the design's §5.4, §5.5 and §7, and run `style-task.md`'s self-check.

- [x] **Step 4: Commit.** `git commit -m "Task 17: the home intro, a calmer location prompt, About's story, robots.txt and sitemap.xml (SEO design §5.4–5.5)"`

**QC (for Shawn, in the browser):**
- Open the home page in a private window and say **Block** to location: the page starts with "Every public campground near you, on one map." and the intro, then a calm (not red) "Allow location…" with the coordinate boxes. Allow location: the map and list come up as before.
- About Us reads well: "Why this exists" and its three paragraphs, then the contact email, the Help link and the OpenStreetMap credit.
- `/robots.txt` and `/sitemap.xml` open in the browser.

---

## Task 18: A page for each state (SEO design §5.5–5.6)

> Added 2026-12-05 (same design as Task 16). Task 17 is done and merged. Frontend only: the pages read the existing `nearest_campgrounds` RPC. Read the design's §5.6 and §7 first (§5.6 as amended 2026-12-05: the rows come through a route resolver at prerender time, not a separate Node script). Adds `/campgrounds/<state>` for the 50 states and DC, prerendered with the state's whole campground list, counts by agency, links to neighbouring states, JSON-LD and a browser-only map; a "Browse by state" grid on the home page; "Open <State> in the finder" (`/?state=UT`); and the 51 pages in the sitemap. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Create: `src/app/core/us-states.ts`, `src/app/features/state/state-pages.service.ts`, `src/app/features/state/state-page.component.ts`, `src/app/features/state/state-page.component.html`, `src/app/features/state/state-page.component.scss`. Modify: `src/app/app.routes.ts`, `src/app/app.routes.server.ts`, `src/app/shared/ui/campground-map/campground-map.component.ts`, `src/app/features/finder/finder.component.ts`, `src/app/features/finder/home-intro.component.ts`, `public/sitemap.xml`. No other file.

**Interfaces:** Consumes: `CampgroundsService.getNearest` (all pages of `nearest_campgrounds`, which leaves out 0,0 and retired rows; Tasks 5, 13), `hasLocation` and `Campground` (Task 5), `<app-campground-map>` (Task 5) and its `viewDetails` output, `PageSeo`/`SITE_URL`/`data.seo` and the title strategy (Task 16), `ALL_STATES`, `selectedStates`, `pendingFit`, `loadParks`, `loadNearest(coords)` (the Finder, Tasks 6, 13–14), `<app-home-intro>` (Task 17), `rt-*` classes. Produces: `UsState` (with `center`), `US_STATES`, `STATE_BY_SLUG`, `STATE_BY_CODE`; `StatePagesService`, `buildStatePage`, `statePageResolver`, `stateSeoResolver`, `stateTitleResolver`; the route `campgrounds/:state`; the map's `tripActions` input (default `true`); the Finder's `?state=<code>`; the home page's `nav.by-state`.

**Why each piece:**
- **The rows come from the same RPC the Finder uses** (all agencies, any distance, `state_filter` = the state), so a state page's count always equals what the Finder shows for that state.
- **TransferState:** the prerender puts the rows in the page, so the browser draws the page from them without asking Supabase again (`seo-check` case 16). A prerender that can't load a state's rows **fails the build**, so an empty page never ships; in the browser a failed load shows a message instead.
- **A state with no campgrounds** keeps its page (the home grid links all 51) but gets `noindex` (no `seo`), so a thin page isn't indexed.
- **"Open <State> in the finder" (`/?state=UT`; Shawn, 2026-12-06)** shows every campground in that state at once. A visitor who already allows location searches from where they are; anyone else from the middle of the state, so no location prompt appears and the state's middle is never saved as a visitor's location (Lisa, 2026-12-08, code review). Filters remembered from an earlier visit don't apply, and `?state` leaves the address once read (an unknown code too), so a reload or the visitor's next filter isn't pulled back to the state.
- **`tripActions = false` on state pages:** the popups' "Add to trip…" needs the Finder's trip picker, which a state page doesn't have.
- **The title drops " | Campsites"** when it's over 60 characters (design §7).
- **Page weight:** a big state's page carries its list three times (the list, the JSON-LD and the hand-off), California's about 850 KB of HTML (about 100 KB gzipped). Accepted for launch (decisions file D6).

**Check script:** `ralphloop/seo-check.mjs … 18` (see Task 16) adds: **10** every state's page is prerendered, h1 "Campgrounds in <State>", the title, description start and canonical, no robots tag (or `noindex` with no campgrounds); **11** each page lists exactly the rows `nearest_campgrounds` returns for its state, "By who runs them" counts match per agency, and Utah's intro is exactly the design's sentence; **12** Utah's JSON-LD: one `ItemList` whose items match the list, each a `Campground` in `UT`; **13** nearby links (Utah: Arizona, Colorado, Idaho, Nevada, Wyoming; DC: Maryland, Virginia); **14** the OpenStreetMap credit exactly when a page lists a State campground; **15** the raw home page's "Browse by state" holds the 51 links in order; **16** in the browser, Utah's page boots without asking Supabase for its rows, with one h1, the list and a map, and signed-in popups offer no "Add to trip…"; **17** with location blocked and filters remembered from an earlier visit (NPS only, Yosemite, near me 50 miles, California), "Open Utah in the finder" (`/?state=UT`) searches at once from a point in Utah: Utah only, every agency, every park, any distance, no location prompt, and `?state` leaves the address; with location allowed, the same link searches Utah from the visitor (Minneapolis) and the tab remembers the visitor's location, not Utah's middle; `/?state=zz` loses `?state` too; **18** `/campgrounds/narnia` is a raw 404 and "Page not found" in the browser; **19** no sideways scroll at 390px on Utah's page or the home page; and case 8's sitemap now expects the 51 state pages too.

- [x] **Step 1: Prove the check fails, then add the state pages.**
  **First, the red check.** Write the local environment (Global Constraints, **Local settings**). Then, **only if `src/` still matches `main`** (on a retry or a resumed step it has already changed, so skip to "Then"):
  ```bash
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  if git diff --quiet "$MB" -- src/ public/; then
    for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
    node ralphloop/seo-check.mjs dist/campsite-finder/browser 18; echo "exit $?"
  else
    echo "app already changed: red check skipped"
  fi
  # expect (first run): lines starting "PASS 1" to "PASS 7", "FAIL 8 sitemap.xml", "PASS 9 share image", "FAIL 10 state pages prerendered", "FAIL 11" to "FAIL 17", "PASS 18 unknown state", "PASS 19 no sideways scroll at 390px" and "FAIL 20 no console errors" (until this task, every state page is the 404 page) and "PASS 21 the header says Campsites once", then "SEO CHECK (task 18) FAILED: 10 of 21.", then "exit 1"
  ```
  If the check ends `exit 2` (an `ERROR` line, such as `net::ERR_NETWORK_CHANGED` on Ralph), run the `node ralphloop/seo-check.mjs …` line **once more**. Anything else, `exit 2` twice, or three failed builds: stop and write a `BLOCKED:` line (rule 6).

  **Then:**
  1. Create `src/app/core/us-states.ts` (neighbours share a land border; Alaska, Hawaii and DC have their nearest instead; `center` is about the middle of each state):
     ```ts
     /** A state page's state (design 2026-11-30, §5.6): its code (campgrounds.state), name, URL slug and neighbors. */
     export interface UsState {
       code: string;
       name: string;
       slug: string;
       /** States it shares a border with (corners don't count); Alaska, Hawaii and DC: the nearest. Codes. */
       near: string[];
       /** About the middle of the state: where "Open <state> in the finder" measures distances from. */
       center: { lat: number; lng: number };
     }

     const STATES: [code: string, name: string, near: string, lat: number, lng: number][] = [
       ['AL', 'Alabama', 'FL GA MS TN', 32.8, -86.8],
       ['AK', 'Alaska', 'WA', 64.2, -152.5],
       ['AZ', 'Arizona', 'CA NM NV UT', 34.3, -111.7],
       ['AR', 'Arkansas', 'LA MO MS OK TN TX', 34.9, -92.4],
       ['CA', 'California', 'AZ NV OR', 37.2, -119.5],
       ['CO', 'Colorado', 'KS NE NM OK UT WY', 39.0, -105.5],
       ['CT', 'Connecticut', 'MA NY RI', 41.6, -72.7],
       ['DE', 'Delaware', 'MD NJ PA', 39.0, -75.5],
       ['DC', 'District of Columbia', 'MD VA', 38.9, -77.03],
       ['FL', 'Florida', 'AL GA', 28.6, -82.4],
       ['GA', 'Georgia', 'AL FL NC SC TN', 32.7, -83.4],
       ['HI', 'Hawaii', 'CA', 20.8, -156.3],
       ['ID', 'Idaho', 'MT NV OR UT WA WY', 44.4, -114.6],
       ['IL', 'Illinois', 'IA IN KY MO WI', 40.0, -89.2],
       ['IN', 'Indiana', 'IL KY MI OH', 39.9, -86.3],
       ['IA', 'Iowa', 'IL MN MO NE SD WI', 42.1, -93.5],
       ['KS', 'Kansas', 'CO MO NE OK', 38.5, -98.4],
       ['KY', 'Kentucky', 'IL IN MO OH TN VA WV', 37.5, -85.3],
       ['LA', 'Louisiana', 'AR MS TX', 31.1, -92.0],
       ['ME', 'Maine', 'NH', 45.4, -69.2],
       ['MD', 'Maryland', 'DC DE PA VA WV', 39.0, -76.8],
       ['MA', 'Massachusetts', 'CT NH NY RI VT', 42.3, -71.8],
       ['MI', 'Michigan', 'IN OH WI', 44.3, -85.4],
       ['MN', 'Minnesota', 'IA ND SD WI', 46.3, -94.3],
       ['MS', 'Mississippi', 'AL AR LA TN', 32.7, -89.7],
       ['MO', 'Missouri', 'AR IA IL KS KY NE OK TN', 38.4, -92.5],
       ['MT', 'Montana', 'ID ND SD WY', 47.0, -109.6],
       ['NE', 'Nebraska', 'CO IA KS MO SD WY', 41.5, -99.8],
       ['NV', 'Nevada', 'AZ CA ID OR UT', 39.3, -116.6],
       ['NH', 'New Hampshire', 'MA ME VT', 43.7, -71.6],
       ['NJ', 'New Jersey', 'DE NY PA', 40.1, -74.7],
       ['NM', 'New Mexico', 'AZ CO OK TX', 34.4, -106.1],
       ['NY', 'New York', 'CT MA NJ PA VT', 42.9, -75.5],
       ['NC', 'North Carolina', 'GA SC TN VA', 35.6, -79.4],
       ['ND', 'North Dakota', 'MN MT SD', 47.5, -100.5],
       ['OH', 'Ohio', 'IN KY MI PA WV', 40.3, -82.8],
       ['OK', 'Oklahoma', 'AR CO KS MO NM TX', 35.6, -97.5],
       ['OR', 'Oregon', 'CA ID NV WA', 43.9, -120.6],
       ['PA', 'Pennsylvania', 'DE MD NJ NY OH WV', 40.9, -77.8],
       ['RI', 'Rhode Island', 'CT MA', 41.7, -71.5],
       ['SC', 'South Carolina', 'GA NC', 33.9, -80.9],
       ['SD', 'South Dakota', 'IA MN MT ND NE WY', 44.4, -100.2],
       ['TN', 'Tennessee', 'AL AR GA KY MO MS NC VA', 35.9, -86.4],
       ['TX', 'Texas', 'AR LA NM OK', 31.5, -99.3],
       ['UT', 'Utah', 'AZ CO ID NV WY', 39.3, -111.7],
       ['VT', 'Vermont', 'MA NH NY', 44.1, -72.7],
       ['VA', 'Virginia', 'DC KY MD NC TN WV', 37.5, -78.9],
       ['WA', 'Washington', 'ID OR', 47.4, -120.5],
       ['WV', 'West Virginia', 'KY MD OH PA VA', 38.6, -80.6],
       ['WI', 'Wisconsin', 'IA IL MI MN', 44.6, -89.9],
       ['WY', 'Wyoming', 'CO ID MT NE SD UT', 43.0, -107.6],
     ];

     /** The 50 states and DC, by name; the state pages, the home page's grid and the sitemap use this list. */
     export const US_STATES: UsState[] = STATES.map(([code, name, near, lat, lng]) => ({
       code,
       name,
       slug: name.toLowerCase().replace(/ /g, '-'),
       near: near.split(' '),
       center: { lat, lng },
     }));

     export const STATE_BY_SLUG = new Map(US_STATES.map((s) => [s.slug, s]));
     export const STATE_BY_CODE = new Map(US_STATES.map((s) => [s.code, s]));
     ```
  2. Create `src/app/features/state/state-pages.service.ts`:
     ```ts
     import { inject, Injectable, makeStateKey, PLATFORM_ID, TransferState } from '@angular/core';
     import { isPlatformBrowser } from '@angular/common';
     import { ResolveFn } from '@angular/router';
     import { CampgroundsService } from '../../core/services/campgrounds.service';
     import { PageSeo } from '../../core/seo';
     import { STATE_BY_SLUG, UsState } from '../../core/us-states';

     /** The agencies, in the finder's order (it breaks ties between equal counts). */
     const AGENCIES = ['NPS', 'USFS', 'BLM', 'USACE', 'FWS', 'STATE'];

     /** Display names (design 2026-11-30, §7). */
     export const AGENCY_NAMES: Record<string, string> = {
       NPS: 'National Park Service',
       USFS: 'Forest Service',
       BLM: 'Bureau of Land Management',
       USACE: 'Army Corps of Engineers',
       FWS: 'Fish & Wildlife Service',
       STATE: 'State parks & forests',
     };

     /** The intro sentence's pieces ("217 in national forests") and the description's places. */
     const PHRASES: Record<string, (n: number) => string> = {
       USFS: (n) => `${n} in national forests`,
       BLM: (n) => `${n} on BLM land`,
       STATE: (n) => `${n} state park${n === 1 ? '' : 's'}`,
       NPS: (n) => `${n} in national parks`,
       USACE: (n) => `${n} at Army Corps lakes`,
       FWS: (n) => `${n} on wildlife refuges`,
     };
     const PLACES: Record<string, string> = {
       USFS: 'national forests',
       BLM: 'BLM land',
       STATE: 'state parks',
       NPS: 'national parks',
       USACE: 'Army Corps lakes',
       FWS: 'wildlife refuges',
     };

     /** Any point: the state filter picks the rows; the order is by name. */
     const CENTER = { lat: 39.8, lng: -98.6 };
     /** The finder's "All": half the earth's circumference. */
     const EVERYWHERE_METERS = 20038000;
     const TITLE_MAX = 60;

     /** One campground on a state page: only what the page shows, so the prerendered page stays small. */
     export interface StateCampground {
       id: string;
       name: string;
       agency: string;
       lat: number;
       lng: number;
       reservationUrl: string | null;
       directionsUrl: string | null;
     }

     export interface AgencyCount {
       agency: string;
       name: string;
       count: number;
     }

     export interface StatePage {
       state: UsState;
       /** By name. */
       campgrounds: StateCampground[];
       /** Agencies with at least one campground, most first. */
       counts: AgencyCount[];
       intro: string;
       /** Undefined when the state has no campgrounds: the page gets noindex. */
       seo: PageSeo | undefined;
       /** The browser couldn't load the rows. */
       failed: boolean;
     }

     function joinAnd(parts: string[]): string {
       return parts.length < 2 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
     }

     /** The page's words, from its rows (design 2026-11-30, §5.6 and §7). */
     export function buildStatePage(state: UsState, campgrounds: StateCampground[], failed = false): StatePage {
       const n = campgrounds.length;
       const counts = AGENCIES.map((agency) => ({
         agency,
         name: AGENCY_NAMES[agency],
         count: campgrounds.filter((c) => c.agency === agency).length,
       }))
         .filter((c) => c.count > 0)
         .sort((a, b) => b.count - a.count || AGENCIES.indexOf(a.agency) - AGENCIES.indexOf(b.agency));
       if (n === 0) {
         return {
           state,
           campgrounds,
           counts,
           intro: `Campsites doesn't list any public campgrounds in ${state.name} yet.`,
           seo: undefined,
           failed,
         };
       }
       const intro =
         `Campsites lists ${n} public campground${n === 1 ? '' : 's'} in ${state.name}: ` +
         `${joinAnd(counts.map((c) => PHRASES[c.agency](c.count)))}. ` +
         'Pick a spot on the map or start from your location to see the closest ones first.';
       const full = `Campgrounds in ${state.name}: ${n} Federal & State Sites | Campsites`;
       const title = full.length <= TITLE_MAX ? full : full.slice(0, full.lastIndexOf(' | '));
       const places = joinAnd(counts.slice(0, 3).map((c) => PLACES[c.agency]));
       const description = `Map of ${n} public campgrounds in ${state.name}: ${places}. With links to book and directions.`;
       return { state, campgrounds, counts, intro, seo: { title, description }, failed };
     }

     /**
      * Loads a state's rows once per app: while prerendering from Supabase (and hands them to the browser in
      * the page, as TransferState), in the browser from that hand-off or, after a link inside the app, from
      * Supabase. A prerender that can't load them fails the build, so an empty page never ships.
      */
     @Injectable({ providedIn: 'root' })
     export class StatePagesService {
       private readonly campgrounds = inject(CampgroundsService);
       private readonly transfer = inject(TransferState);
       private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
       private readonly pages = new Map<string, Promise<StatePage>>();

       load(state: UsState): Promise<StatePage> {
         let page = this.pages.get(state.code);
         if (!page) {
           page = this.fetch(state);
           this.pages.set(state.code, page);
         }
         return page;
       }

       private async fetch(state: UsState): Promise<StatePage> {
         const key = makeStateKey<StateCampground[]>(`state-campgrounds-${state.code}`);
         const handed = this.transfer.get(key, null);
         if (handed) return buildStatePage(state, handed);
         try {
           const rows = await this.campgrounds.getNearest(CENTER, AGENCIES, EVERYWHERE_METERS, [state.code]);
           const list: StateCampground[] = rows
             .map((c) => ({
               id: c.id,
               name: c.name,
               agency: c.agency,
               lat: c.lat,
               lng: c.lng,
               reservationUrl: c.reservationUrl || null,
               directionsUrl: c.directionsUrl || null,
             }))
             .sort((a, b) => a.name.localeCompare(b.name, 'en') || a.id.localeCompare(b.id));
           if (!this.isBrowser) this.transfer.set(key, list);
           return buildStatePage(state, list);
         } catch (err) {
           if (!this.isBrowser) throw err;
           this.pages.delete(state.code);
           return buildStatePage(state, [], true);
         }
       }
     }

     function stateOf(slug: string | null): UsState {
       const state = slug ? STATE_BY_SLUG.get(slug) : undefined;
       if (!state) throw new Error(`no state page for "${slug}"`); // the route's canMatch lets only known slugs in
       return state;
     }

     export const statePageResolver: ResolveFn<StatePage> = (route) =>
       inject(StatePagesService).load(stateOf(route.paramMap.get('state')));

     export const stateSeoResolver: ResolveFn<PageSeo | undefined> = (route) => {
       const pages = inject(StatePagesService);
       return pages.load(stateOf(route.paramMap.get('state'))).then((page) => page.seo);
     };

     export const stateTitleResolver: ResolveFn<string> = (route) =>
       `Campgrounds in ${stateOf(route.paramMap.get('state')).name}`;
     ```
  3. Create `src/app/features/state/state-page.component.ts`:
     ```ts
     import { Component, computed, DestroyRef, DOCUMENT, inject } from '@angular/core';
     import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
     import { ActivatedRoute, RouterLink } from '@angular/router';
     import { map } from 'rxjs';
     import { Campground, hasLocation } from '../../core/models/campground.model';
     import { SITE_URL } from '../../core/seo';
     import { STATE_BY_CODE } from '../../core/us-states';
     import { CampgroundMapComponent } from '../../shared/ui/campground-map/campground-map.component';
     import { AGENCY_NAMES, StateCampground, StatePage } from './state-pages.service';

     const JSON_LD_ID = 'state-page-json-ld';

     /** The shared map takes whole campgrounds; a state page has only what it shows. */
     function forMap(c: StateCampground, state: string): Campground {
       return {
         id: c.id,
         parkCode: null,
         name: c.name,
         description: '',
         lat: c.lat,
         lng: c.lng,
         agency: c.agency,
         state,
         amenities: {},
         fees: [],
         reservationUrl: c.reservationUrl ?? '',
         directionsUrl: c.directionsUrl ?? '',
         images: [],
         contact: null,
         distanceMeters: 0,
         retired: false,
       };
     }

     /**
      * A state's landing page (design 2026-11-30, §5.6): what a search for "campgrounds in <state>" lands on.
      * Prerendered for every state; the map draws only in the browser.
      */
     @Component({
       selector: 'app-state-page',
       imports: [RouterLink, CampgroundMapComponent],
       templateUrl: './state-page.component.html',
       styleUrl: './state-page.component.scss',
     })
     export class StatePageComponent {
       private readonly document = inject(DOCUMENT);
       protected readonly agencyNames = AGENCY_NAMES;
       protected readonly page = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['page'] as StatePage)), {
         requireSync: true,
       });
       protected readonly near = computed(() => this.page().state.near.map((code) => STATE_BY_CODE.get(code)!));
       protected readonly mapCampgrounds = computed(() =>
         this.page()
           .campgrounds.filter(hasLocation)
           .map((c) => forMap(c, this.page().state.code)),
       );
       protected readonly hasStateRows = computed(() => this.page().campgrounds.some((c) => c.agency === 'STATE'));

       constructor() {
         // Search engines read the list as JSON-LD too; the prerendered page carries it, and the app keeps it current.
         inject(ActivatedRoute)
           .data.pipe(takeUntilDestroyed())
           .subscribe((d) => this.writeJsonLd(d['page'] as StatePage));
         inject(DestroyRef).onDestroy(() => this.document.getElementById(JSON_LD_ID)?.remove());
       }

       protected directions(c: StateCampground): string | null {
         if (!hasLocation(c)) return null;
         return c.directionsUrl || `https://www.google.com/maps/dir/?api=1&destination=${c.lat},${c.lng}`;
       }

       /** The map's "View details": bring that campground's row into view. */
       protected show(id: string): void {
         const row = this.document.getElementById(`cg-${id}`);
         row?.scrollIntoView({ block: 'center' });
         row?.focus({ preventScroll: true });
       }

       private writeJsonLd(page: StatePage): void {
         const url = `${SITE_URL}/campgrounds/${page.state.slug}`;
         const data = {
           '@context': 'https://schema.org',
           '@type': 'ItemList',
           name: `Campgrounds in ${page.state.name}`,
           url,
           numberOfItems: page.campgrounds.length,
           itemListElement: page.campgrounds.map((c, i) => ({
             '@type': 'ListItem',
             position: i + 1,
             item: {
               '@type': 'Campground',
               name: c.name,
               url: c.reservationUrl || url,
               ...(hasLocation(c) ? { geo: { '@type': 'GeoCoordinates', latitude: c.lat, longitude: c.lng } } : {}),
               address: { '@type': 'PostalAddress', addressRegion: page.state.code, addressCountry: 'US' },
             },
           })),
         };
         let script = this.document.getElementById(JSON_LD_ID);
         if (!script) {
           script = this.document.createElement('script');
           script.id = JSON_LD_ID;
           script.setAttribute('type', 'application/ld+json');
           this.document.head.appendChild(script);
         }
         script.textContent = JSON.stringify(data).replace(/</g, '\\u003c');
       }
     }
     ```
  4. Create `src/app/features/state/state-page.component.html`:
     ```html
     <article class="rt-content state-page">
       <header class="state-head">
         <h1 class="rt-title">Campgrounds in {{ page().state.name }}</h1>
         <p class="intro">{{ page().intro }}</p>
         @if (page().failed) {
           <p class="rt-message rt-message--error">Couldn't load the campgrounds. Try again.</p>
         }
         @if (page().counts.length) {
           <p class="by-agency">
             <span class="rt-label">By who runs them:</span>
             @for (c of page().counts; track c.agency) {
               <span class="agency-count">{{ c.name }} {{ c.count }}</span>
               @if (!$last) {
                 <span aria-hidden="true"> · </span>
               }
             }
           </p>
         }
         <div class="actions">
           <a class="rt-btn rt-btn--cherry rt-btn--shadow" routerLink="/" [queryParams]="{ state: page().state.code }"
             >Open {{ page().state.name }} in the finder</a
           >
         </div>
         <p class="nearby">
           <span class="rt-label">Nearby:</span>
           @for (s of near(); track s.code) {
             <a [routerLink]="['/campgrounds', s.slug]">{{ s.name }}</a>
             @if (!$last) {
               <span>, </span>
             }
           }
         </p>
       </header>

       @if (mapCampgrounds().length) {
         <div class="rt-map-frame state-map">
           @defer {
             <app-campground-map
               [campgrounds]="mapCampgrounds()"
               [fitToCampgrounds]="true"
               [tripActions]="false"
               (viewDetails)="show($event)"
             />
           }
         </div>
       }

       @if (page().campgrounds.length) {
         <section class="state-list">
           <h2 class="rt-heading">All {{ page().campgrounds.length }} campgrounds in {{ page().state.name }}</h2>
           <ul>
             @for (c of page().campgrounds; track c.id) {
               <li [id]="'cg-' + c.id" tabindex="-1">
                 <span class="name">{{ c.name }}</span>
                 <span class="rt-tag rt-tag--outline">{{ agencyNames[c.agency] }}</span>
                 <span class="links">
                   @if (c.reservationUrl) {
                     <a [href]="c.reservationUrl" target="_blank" rel="noopener">{{
                       c.agency === 'STATE' ? 'Visit website' : 'Reserve on recreation.gov'
                     }}</a>
                   }
                   @if (directions(c); as href) {
                     <a [href]="href" target="_blank" rel="noopener">Directions</a>
                   }
                 </span>
               </li>
             }
           </ul>
         </section>
       }

       @if (hasStateRows()) {
         <p class="credits">
           State campground data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors,
           available under the Open Database License.
         </p>
       }
     </article>
     ```
  5. Create `src/app/features/state/state-page.component.scss`:
     ```scss
     :host {
       display: block;
     }

     .state-head {
       display: flex;
       flex-direction: column;
       gap: 12px;
       max-width: 760px;

       p {
         margin: 0;
         line-height: 1.5;
       }
     }

     .rt-title {
       font-size: 36px;
       line-height: 1.1;
     }

     .actions {
       display: flex;
       flex-wrap: wrap;
       gap: 12px;
     }

     .state-map {
       height: 420px;
     }

     .state-list ul {
       list-style: none;
       margin: 12px 0 0;
       padding: 0;
     }

     .state-list li {
       display: flex;
       flex-wrap: wrap;
       align-items: baseline;
       gap: 6px 12px;
       padding: 10px 0;
       border-bottom: 2px dashed var(--rt-ink);
     }

     .name {
       font-weight: 700;
     }

     .links {
       display: flex;
       gap: 12px;
       margin-left: auto;
     }

     .credits {
       margin: 0;
       font-size: 14px;
     }

     @media (max-width: 900px) {
       .rt-title {
         font-size: 28px;
       }

       .state-map {
         height: 45vh;
       }

       .links {
         margin-left: 0;
       }
     }
     ```
  6. In `src/app/shared/ui/campground-map/campground-map.component.ts`, replace:
     ```ts
       readonly allowLocationPick = input(false);
     ```
     with:
     ```ts
       readonly allowLocationPick = input(false);
       /** Offer "Add to trip…" in popups (signed in). A state page has no trip picker, so it turns this off. */
       readonly tripActions = input(true);
     ```
  7. In `src/app/shared/ui/campground-map/campground-map.component.ts`, replace:
     ```ts
         if (this.supabase.session() && !c.retired) {
     ```
     with:
     ```ts
         if (this.supabase.session() && !c.retired && this.tripActions()) {
     ```
  8. In `src/app/app.routes.ts`, replace:
     ```ts
     import { PageSeo } from './core/seo';
     ```
     with:
     ```ts
     import { PageSeo } from './core/seo';
     import { STATE_BY_SLUG } from './core/us-states';
     import {
       statePageResolver,
       stateSeoResolver,
       stateTitleResolver,
     } from './features/state/state-pages.service';
     ```
  9. In `src/app/app.routes.ts`, replace:
     ```ts
       {
         path: '**',
     ```
     with:
     ```ts
       {
         // A state's landing page (design 2026-11-30, §5.6); an unknown state falls through to "Page not found".
         path: 'campgrounds/:state',
         canMatch: [(_route: unknown, segments: { path: string }[]) => STATE_BY_SLUG.has(segments[1]?.path ?? '')],
         title: stateTitleResolver,
         resolve: { page: statePageResolver, seo: stateSeoResolver },
         loadComponent: () => import('./features/state/state-page.component').then((m) => m.StatePageComponent),
       },
       {
         path: '**',
     ```
  10. Replace the whole of `src/app/app.routes.server.ts` with:
     ```ts
     import { RenderMode, ServerRoute } from '@angular/ssr';
     import { US_STATES } from './core/us-states';

     export const serverRoutes: ServerRoute[] = [
       { path: '', renderMode: RenderMode.Prerender },
       { path: 'about', renderMode: RenderMode.Prerender },
       { path: 'help', renderMode: RenderMode.Prerender },
       {
         path: 'campgrounds/:state',
         renderMode: RenderMode.Prerender,
         getPrerenderParams: async () => US_STATES.map((s) => ({ state: s.slug })),
       },
       { path: '**', renderMode: RenderMode.Client },
     ];
     ```

  Check: `rm -rf dist && npx ng build --configuration production,local` prints "Prerendered 54 static routes." (on "Prerendered 3", the route or the server routes are missing).

- [x] **Step 2: "Open in the finder", the home page's state grid, and the sitemap.**
  1. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
     import { RouterLink } from '@angular/router';
     ```
     with:
     ```ts
     import { ActivatedRoute, Router, RouterLink } from '@angular/router';
     ```
  2. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
     import { HomeIntroComponent } from './home-intro.component';
     ```
     with:
     ```ts
     import { HomeIntroComponent } from './home-intro.component';
     import { STATE_BY_CODE, UsState } from '../../core/us-states';
     ```
  3. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
       private readonly finderState = inject(FinderStateService);
     ```
     with:
     ```ts
       private readonly finderState = inject(FinderStateService);
       private readonly route = inject(ActivatedRoute);
       private readonly router = inject(Router);
     ```
  4. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
         if (!this.isBrowser) return;
         const saved = this.finderState.snapshot();
     ```
     with:
     ```ts
         if (!this.isBrowser) return;
         // ?state (a state page's "Open <state> in the finder") leaves the address once read, valid or not,
         // so a reload or a later filter change isn't pulled back to the state.
         const stateParam = this.route.snapshot.queryParamMap.get('state');
         if (stateParam !== null) {
           void this.router.navigate([], { queryParams: { state: null }, queryParamsHandling: 'merge', replaceUrl: true });
         }
         const linked = STATE_BY_CODE.get(stateParam?.toUpperCase() ?? '');
         if (linked && ALL_STATES.includes(linked.code)) {
           this.openState(linked);
           return;
         }
         const saved = this.finderState.snapshot();
     ```
  5. In `src/app/features/finder/finder.component.ts`, replace:
     ```ts
       private async loadParks(saved: string[] | null): Promise<void> {
     ```
     with:
     ```ts
       /**
        * "Open <state> in the finder" (design 2026-11-30, §5.6; Shawn, 2026-12-06): every campground in that
        * state, at any distance, with the map fitted to them. A visitor who already allows location searches
        * from where they are; anyone else from the middle of the state, so no location prompt appears and the
        * state's middle never stands in for a known location. Filters remembered from an earlier visit don't apply.
        */
       private openState(state: UsState): void {
         this.selectedStates.set([state.code]);
         this.pendingFit = true;
         this.parksLoaded = this.loadParks(null);
         void this.geolocation
           .checkPermissionState()
           .then((permission) => this.loadNearest(permission === 'granted' ? undefined : state.center));
       }

       private async loadParks(saved: string[] | null): Promise<void> {
     ```
  6. Replace the whole of `src/app/features/finder/home-intro.component.ts` with:
     ```ts
     import { Component } from '@angular/core';
     import { RouterLink } from '@angular/router';
     import { US_STATES } from '../../core/us-states';

     /**
      * The home page's welcome text (design 2026-11-30, §5.5 and §7). The Finder shows it until it has
      * results: while it finds the visitor's location, when location is blocked, and in the prerendered
      * page search engines read. Once results come, the map and list have the page as before. The Finder's
      * status (the location prompt or "Finding campgrounds…") is projected in right after the intro.
      */
     @Component({
       selector: 'app-home-intro',
       imports: [RouterLink],
       template: `
         <section class="home-intro">
           <h1 class="rt-title">Every public campground near you, on one map.</h1>
           <p>
             Campsites shows 7,000+ campgrounds run by the National Park Service, the Forest Service, the Bureau of
             Land Management, the Army Corps of Engineers and all 50 state park systems. Allow location and the
             closest ones come up first, with the miles to each.
           </p>
           <p>
             Narrow it down by who runs the campground, which state or national park it's in, and how far you want to
             drive. Most listings link straight to Recreation.gov or the state park's site to book, and every one has
             directions.
           </p>
           <p>Free to use. Sign up to save favorites, keep notes, and plan trips with several stops.</p>
         </section>
         <ng-content />
         <nav class="by-state" aria-labelledby="by-state-heading">
           <h2 class="rt-heading" id="by-state-heading">Browse by state</h2>
           <ul>
             @for (s of states; track s.code) {
               <li><a [routerLink]="['/campgrounds', s.slug]">{{ s.name }}</a></li>
             }
           </ul>
         </nav>
       `,
       styles: `
         :host {
           display: block;
         }
         .home-intro {
           padding: 24px 32px 0;
           max-width: 720px;
         }
         .rt-title {
           font-size: 32px;
           line-height: 1.1;
           margin-bottom: 12px;
         }
         p {
           margin: 0 0 10px;
           line-height: 1.5;
         }
         .by-state {
           padding: 8px 32px 32px;
           max-width: 960px;
         }
         .by-state ul {
           list-style: none;
           margin: 12px 0 0;
           padding: 0;
           display: grid;
           grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
           gap: 6px 16px;
         }
         @media (max-width: 900px) {
           .home-intro {
             padding: 16px 16px 0;
           }
           .by-state {
             padding: 8px 16px 24px;
           }
           .rt-title {
             font-size: 26px;
           }
         }
       `,
     })
     export class HomeIntroComponent {
       protected readonly states = US_STATES;
     }
     ```
  7. Replace the whole of `public/sitemap.xml` with:
     ```xml
     <?xml version="1.0" encoding="UTF-8"?>
     <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
       <url><loc>https://campsites.forgeoutdoors.app/</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/about</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/help</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/alabama</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/alaska</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/arizona</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/arkansas</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/california</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/colorado</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/connecticut</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/delaware</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/district-of-columbia</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/florida</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/georgia</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/hawaii</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/idaho</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/illinois</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/indiana</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/iowa</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/kansas</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/kentucky</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/louisiana</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/maine</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/maryland</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/massachusetts</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/michigan</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/minnesota</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/mississippi</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/missouri</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/montana</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/nebraska</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/nevada</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/new-hampshire</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/new-jersey</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/new-mexico</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/new-york</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/north-carolina</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/north-dakota</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/ohio</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/oklahoma</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/oregon</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/pennsylvania</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/rhode-island</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/south-carolina</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/south-dakota</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/tennessee</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/texas</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/utah</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/vermont</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/virginia</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/washington</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/west-virginia</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/wisconsin</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds/wyoming</loc></url>
     </urlset>
     ```

- [x] **Step 3: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 54 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, now about 825–831 kB, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 18; echo "exit $?"
  # expect: 21 lines starting PASS, then "SEO CHECK (task 18) PASSED: all 21.", then "exit 0" (on "exit 2", run it once more, as in Step 1)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (Task 15 unchanged; on "exit 2", run it once more)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (Task 14 unchanged; on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (Task 13 unchanged; on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (Task 12 unchanged; on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (Task 10 unchanged; case 3 at 390px failed once in 13 runs while this plan was checked (Task 16, then four passes), so on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  ls dist/campsite-finder/browser/campgrounds | wc -l
  # expect: 51
  grep -nE '#[0-9a-fA-F]{3,8}\b' src/app/features/state/state-page.component.scss src/app/features/finder/home-intro.component.ts; echo "grep exit $?"
  # expect: no matches, then "grep exit 1" (tokens only)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 11 lines:
  #   public/sitemap.xml
  #   src/app/app.routes.server.ts
  #   src/app/app.routes.ts
  #   src/app/core/us-states.ts
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/finder/home-intro.component.ts
  #   src/app/features/state/state-page.component.html
  #   src/app/features/state/state-page.component.scss
  #   src/app/features/state/state-page.component.ts
  #   src/app/features/state/state-pages.service.ts
  #   src/app/shared/ui/campground-map/campground-map.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the design's §5.6 and §7, and run `style-task.md`'s self-check.

- [x] **Step 4: Commit.** `git commit -m "Task 18: a page for each state (SEO design §5.5–5.6)"`

**QC (for Shawn, in the browser):**
- The home page (location blocked) ends with "Browse by state": 51 links. Open Utah: the heading, a sentence of counts, "By who runs them", nearby states, a map, and the full list with Reserve/Website and Directions links.
- On the map, a campground's "View details" scrolls the list to it. Signed in, the popup has no "Add to trip…".
- "Open Utah in the finder" shows all of Utah's campgrounds in the Finder right away, even with location blocked and even if you'd set other filters before; the address bar then shows just the site's address.
- Try a small state (Delaware, Rhode Island) and DC: the page reads sensibly. View source on a state page: the list is in the source.

**Launch checks (design §8). Not part of this task and not for the loop or ratify: Lisa runs them after Task 18's PR is merged and live on `campsites.forgeoutdoors.app`; Lisa runs the commands, Shawn the browser tools.**
- `curl -s` of `/`, `/about`, `/help` and `/campgrounds/utah` shows each page's h1 and body text; Utah's count matches the Finder's for Utah.
- `curl -sI /robots.txt` is `text/plain`; `/sitemap.xml` passes a sitemap validator; `curl -sI /nope` answers `404`.
- Lighthouse (Chrome DevTools → Lighthouse → SEO) scores 95+ on `/`, `/about`, `/help` and `/campgrounds/utah`.
- Google's Rich Results Test reads `/campgrounds/utah`'s JSON-LD with no errors.
- LinkedIn's Post Inspector shows the home page's title and the share image.
- Then Shawn submits the sitemap in Search Console and Bing (design §5.7).

---

## Task 20: Conservation areas on About, Help and the state pages (MDC design, Part A)

> Added 2026-12-15 (spec `docs/superpowers/specs/2026-12-13-mdc-name-search-suggestions-design.md`, Part A, "State page wording" and "Part A's frontend"; spec 1 Fixes #14). Task 18 is done and merged, and the database half (`0029`, `0030`, `mdc-sync`) is live. Frontend only. Missouri's 234 conservation areas are `STATE` rows with ids starting `mdc:`, so "state parks" no longer describes what `STATE` covers. This task changes those words, credits the Missouri Department of Conservation (MDC) where its data shows, and makes an MDC row's **Directions** give directions. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Modify: `src/app/core/services/campgrounds.service.ts`, `src/app/features/about/about.component.html`, `src/app/features/help/help.component.html`, `src/app/features/state/state-page.component.html`, `src/app/features/state/state-page.component.ts`, `src/app/features/state/state-pages.service.ts`. No other file.

**Interfaces:** Consumes: `toCampground` (Task 5), `AGENCY_NAMES`, `PHRASES` and `PLACES` (Task 18), the state page's `section`s and `.credits` (Task 18), About's story and credit (Tasks 13, 17), Help's AGENCY step (Task 15), and the dev seed's `mdc:8426` Amidon row (`ralphloop/seed-mdc.sql`). Produces: no new exports.

**Why each piece:**
- **An MDC row's own link is an area map, not directions.** MDC's `Map_Link` opens a page offering a PDF. Dropping it in `toCampground` makes every screen (Finder, Favorites, Trips, state pages) fall back to Google Maps at the campground's point, as OSM and most RIDB rows already do. The area map is still one click away on MDC's own page (**Visit website**).
- **The credits follow the rows, not the agency.** `STATE` rows now come from two sources. A state page credits OpenStreetMap when it lists an `osm:` row and MDC when it lists an `mdc:` row. Missouri shows both.

- [x] **Step 1: The words, the credits and the directions.**
  1. In `src/app/core/services/campgrounds.service.ts`, replace:
     ```ts
         directionsUrl: row.directions_url,
     ```
     with:
     ```ts
         // An MDC row's link is the area's map, not directions: without it, Directions opens Google Maps.
         directionsUrl: row.id.startsWith('mdc:') ? '' : row.directions_url,
     ```
  2. In `src/app/features/state/state-pages.service.ts`, replace:
     ```ts
       STATE: 'State parks & forests',
     ```
     with:
     ```ts
       STATE: 'State parks, forests & conservation areas',
     ```
     then replace:
     ```ts
       STATE: (n) => `${n} state park${n === 1 ? '' : 's'}`,
     ```
     with:
     ```ts
       STATE: (n) => `${n} on state lands`,
     ```
     then replace:
     ```ts
       STATE: 'state parks',
     ```
     with:
     ```ts
       STATE: 'state lands',
     ```
  3. In `src/app/features/state/state-page.component.ts`, replace:
     ```ts
       protected readonly hasStateRows = computed(() => this.page().campgrounds.some((c) => c.agency === 'STATE'));
     ```
     with:
     ```ts
       /** Which sources to credit: State campgrounds come from OpenStreetMap and, in Missouri, from MDC too. */
       protected readonly hasOsmRows = computed(() => this.page().campgrounds.some((c) => c.id.startsWith('osm:')));
       protected readonly hasMdcRows = computed(() => this.page().campgrounds.some((c) => c.id.startsWith('mdc:')));
     ```
  4. In `src/app/features/state/state-page.component.html`, replace:
     ```html
       @if (hasStateRows()) {
         <p class="credits">
           State campground data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors,
           available under the Open Database License.
         </p>
       }
     ```
     with:
     ```html
       @if (hasOsmRows()) {
         <p class="credits">
           State campground data &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors,
           available under the Open Database License.
         </p>
       }
       @if (hasMdcRows()) {
         <p class="credits">
           Missouri conservation area data from the <a href="https://mdc.mo.gov/">Missouri Department of Conservation</a>.
         </p>
       }
     ```
  5. In `src/app/features/about/about.component.html`, replace:
     ```html
         Fish &amp; Wildlife Service, plus state parks and state forests in every state. Listings refresh regularly, and if
         a campground drops out of the source data it's marked “No longer listed” instead of disappearing from your
         trips.
     ```
     with:
     ```html
         Fish &amp; Wildlife Service, plus state parks and state forests in every state and Missouri's conservation areas.
         Listings refresh regularly, and if a campground drops out of the source data it's marked “No longer listed”
         instead of disappearing from your trips.
     ```
     then replace:
     ```html
         available under the Open Database License.
       </p>
     </section>
     ```
     with (a section of its own: `.contact` lays its children out in a row, so a second paragraph in the same section would sit beside the first):
     ```html
         available under the Open Database License.
       </p>
     </section>
     <section class="contact credits">
       <p>
         Missouri conservation area data from the <a href="https://mdc.mo.gov/">Missouri Department of Conservation</a>.
       </p>
     </section>
     ```
  6. In `src/app/features/help/help.component.html`, replace `<strong>STATE</strong> (state parks and state forests)` with `<strong>STATE</strong> (state parks, state forests and conservation areas)`. It's in the first step under "Narrow the list"; nothing else on that line changes.

- [x] **Step 2: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 54 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 20; echo "exit $?"
  # expect: 24 lines starting PASS, then "SEO CHECK (task 20) PASSED: all 24.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 6 lines:
  #   src/app/core/services/campgrounds.service.ts
  #   src/app/features/about/about.component.html
  #   src/app/features/help/help.component.html
  #   src/app/features/state/state-page.component.html
  #   src/app/features/state/state-page.component.ts
  #   src/app/features/state/state-pages.service.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the spec's "State page wording", and run `style-task.md`'s self-check.

- [x] **Step 3: Commit.** `git commit -m "Task 20: conservation areas on About, Help and the state pages (MDC design, Part A)"`

**QC (for Shawn, in the browser; the Vercel preview shows production's data):**
- `/campgrounds/missouri`: the intro says "… on state lands", "By who runs them" says "State parks, forests & conservation areas", the list includes Amidon Memorial Conservation Area, and the bottom credits both OpenStreetMap and the Missouri Department of Conservation.
- Another state (Utah): the same new words, and only the OpenStreetMap credit.
- Search near Amidon in the Finder and open its card: **Directions** opens Google Maps to the area, and **Visit website** opens MDC's page.
- About Us mentions Missouri's conservation areas, and its last line credits MDC, below the OpenStreetMap credit, on a phone and on a wide screen. Help's STATE button says "state parks, state forests and conservation areas".

---

## Task 21: Browse by state: the Finder's link to the state pages (design 2026-12-15)

> Added 2026-12-15 (Shawn, 2026-12-15: "from the home page how would I get to a state page?"; design `docs/superpowers/specs/2026-12-15-browse-by-state-design.md`, read it first). Task 20 is done and merged. Frontend only: no database change. The home page's "Browse by state" list shows only until the Finder has results, so most visitors never reach the state pages. This task adds a **Browse by state** link to the Finder, a page at `/campgrounds` that lists the states, a way back from each state page, and a Help section. Each page also opens at its top now, instead of as far down as the last one was scrolled. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Create: `src/app/shared/ui/state-links/state-links.component.ts`, `src/app/features/state/states-page.component.ts`. Modify: `public/sitemap.xml`, `src/app/app.routes.server.ts`, `src/app/app.routes.ts`, `src/app/app.ts`, `src/app/features/finder/finder.component.html`, `src/app/features/finder/finder.component.scss`, `src/app/features/finder/home-intro.component.ts`, `src/app/features/help/help.component.html`, `src/app/features/help/help.component.ts`, `src/app/features/state/state-page.component.html`. No other file: `docs/superpowers/Design.md` already lists `app-state-links` (this plan's PR added it).

**Interfaces:** Consumes: `US_STATES` (`src/app/core/us-states.ts`, Task 18), `PageSeo` (`src/app/core/seo.ts`, Task 16), `HomeIntroComponent`'s "Browse by state" nav (Task 18), the Finder's `.filter-bar` and Where dropdown (Task 5), `HelpComponent`'s `SECTIONS` (Task 15), and the styles `rt-content` and `rt-title`. Produces: `StateLinksComponent` (`app-state-links`, no inputs) and `StatesPageComponent` (route `campgrounds`).

**Why each piece:**
- **The link is in the template twice, and the styles show one at a time.** Above 900px it's beside **Change location**, over the results list. At 900px and below the list sits under the map, so the link has its own line above the map, on the first screen. It's never in the filter bar, because there it pushes the bar onto another row at many widths (for example 252px to 305px on a 430px phone, and 71px to 120px at 1,680px). `display: none` also hides the other one from screen readers and the Tab key. `seo-check` case 26 measures every second width from 320 to 1920px.
- **The margins.** `-2px 0` keeps the link's 24px tap height from making its row taller. `6px 16px -10px` lets the phone's line use part of the space the map keeps above it, so the map moves down only 20px; `position: relative` keeps that part tappable.
- **`/campgrounds` can't be taken for a state.** `campgrounds/:state` needs two URL segments, so neither route matches the other's addresses.
- **A page opens at its top.** Pages scroll inside `.app-main`, which outlives them, and the router's own scroll reset moves only the window. Without this, a state picked low in the list on a phone opens past its heading. An address with a `#section` is left to the page (Help goes there itself).
- **With the map maximized above 900px the link isn't on screen,** like the rest of the results side (the list, **Change location**). Restoring the map brings it back. That's intended (design §1).
- **One list of states.** The home page and the new page both draw `app-state-links`.

- [x] **Step 1: The link, the page, the way back and Help.**
  1. In `src/app/app.ts` (a page opens at its top; today it opens as far down as the last page was scrolled, so on a phone Texas would open past its heading), replace:
     ```ts
     import { Component, effect, inject } from '@angular/core';
     import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
     ```
     with:
     ```ts
     import { Component, DOCUMENT, effect, inject } from '@angular/core';
     import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
     import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
     ```
     then replace:
     ```ts
       private readonly favorites = inject(FavoritesService);
     ```
     with:
     ```ts
       private readonly favorites = inject(FavoritesService);
       private readonly document = inject(DOCUMENT);
       /** The address of the page on screen, without its query or #section. */
       private pagePath: string | null = null;
     ```
     then replace:
     ```ts
         });
     ```
     with:
     ```ts
         });
         inject(Router)
           .events.pipe(takeUntilDestroyed())
           .subscribe((e) => {
             if (e instanceof NavigationEnd) this.openAtTop(e.urlAfterRedirects);
           });
       }

       /**
        * Pages scroll inside .app-main, which outlives them, so the next page would open as far down as the
        * last one was. The router's own scroll reset moves only the window. An address with a #section is left
        * alone: the page goes to it itself (Help).
        */
       private openAtTop(url: string): void {
         const path = url.split(/[?#]/)[0];
         const moved = this.pagePath !== null && path !== this.pagePath;
         this.pagePath = path;
         const main = this.document.querySelector('.app-main');
         if (moved && main && !url.includes('#')) main.scrollTop = 0;
     ```
  2. Create `src/app/shared/ui/state-links/state-links.component.ts` (the list of state links, moved out of the home page so both pages share it):
     ```ts
     import { Component } from '@angular/core';
     import { RouterLink } from '@angular/router';
     import { US_STATES } from '../../../core/us-states';

     /** A link to every state's page, in alphabetical order: on the home page and at /campgrounds. */
     @Component({
       selector: 'app-state-links',
       imports: [RouterLink],
       template: `
         <ul>
           @for (s of states; track s.code) {
             <li><a [routerLink]="['/campgrounds', s.slug]">{{ s.name }}</a></li>
           }
         </ul>
       `,
       styles: `
         :host {
           display: block;
         }
         ul {
           list-style: none;
           margin: 0;
           padding: 0;
           display: grid;
           grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
           gap: 6px 16px;
         }
       `,
     })
     export class StateLinksComponent {
       protected readonly states = US_STATES;
     }
     ```
  3. In `src/app/features/finder/home-intro.component.ts` (the home page looks the same), replace:
     ```ts
     import { RouterLink } from '@angular/router';
     import { US_STATES } from '../../core/us-states';
     ```
     with:
     ```ts
     import { StateLinksComponent } from '../../shared/ui/state-links/state-links.component';
     ```
     then replace:
     ```ts
       imports: [RouterLink],
     ```
     with:
     ```ts
       imports: [StateLinksComponent],
     ```
     then replace:
     ```ts
           <ul>
             @for (s of states; track s.code) {
               <li><a [routerLink]="['/campgrounds', s.slug]">{{ s.name }}</a></li>
             }
           </ul>
     ```
     with:
     ```ts
           <app-state-links />
     ```
     then replace:
     ```ts
         .by-state ul {
           list-style: none;
           margin: 12px 0 0;
           padding: 0;
           display: grid;
           grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
           gap: 6px 16px;
     ```
     with:
     ```ts
         .by-state app-state-links {
           margin-top: 12px;
     ```
     then replace:
     ```ts
     export class HomeIntroComponent {
       protected readonly states = US_STATES;
     }
     ```
     with:
     ```ts
     export class HomeIntroComponent {}
     ```
  4. Create `src/app/features/state/states-page.component.ts` (the new page):
     ```ts
     import { Component } from '@angular/core';
     import { StateLinksComponent } from '../../shared/ui/state-links/state-links.component';

     /** /campgrounds: the list of states, where the Finder's "Browse by state" goes (design 2026-12-15). */
     @Component({
       selector: 'app-states-page',
       imports: [StateLinksComponent],
       template: `
         <article class="rt-content">
           <header>
             <h1 class="rt-title">Campgrounds by state</h1>
             <p>Pick a state to see every public campground in it, on a map and in a list.</p>
           </header>
           <app-state-links />
         </article>
       `,
       styles: `
         :host {
           display: block;
         }
         .rt-content {
           max-width: 1024px;
         }
         .rt-title {
           font-size: 36px;
           line-height: 1.1;
         }
         p {
           margin: 12px 0 0;
           line-height: 1.5;
         }
         @media (max-width: 900px) {
           .rt-title {
             font-size: 28px;
           }
         }
       `,
     })
     export class StatesPageComponent {}
     ```
  5. In `src/app/app.routes.ts` (the new route goes just before `campgrounds/:state`), replace:
     ```ts
         'Find campgrounds near you, filter by agency and distance, save favorites, and plan multi-stop camping trips. Quick how-tos.',
     ```
     with:
     ```ts
         'Find campgrounds near you, filter by agency and distance, save favorites, and plan multi-stop camping trips. Quick how-tos.',
     };
     const STATES_SEO: PageSeo = {
       title: 'Campgrounds by State | Campsites',
       description:
         'Pick a state to see its public campgrounds on one map: national parks, national forests, BLM land, Army Corps lakes and state lands.',
     ```
     then replace:
     ```ts
       {
         // A state's landing page (design 2026-11-30, §5.6); an unknown state falls through to "Page not found".
     ```
     with:
     ```ts
       {
         // The list of states (design 2026-12-15), where the Finder's "Browse by state" goes.
         path: 'campgrounds',
         title: 'Campgrounds by state',
         data: { seo: STATES_SEO },
         loadComponent: () => import('./features/state/states-page.component').then((m) => m.StatesPageComponent),
       },
       {
         // A state's landing page (design 2026-11-30, §5.6); an unknown state falls through to "Page not found".
     ```
  6. In `src/app/app.routes.server.ts`, replace:
     ```ts
       { path: 'help', renderMode: RenderMode.Prerender },
     ```
     with:
     ```ts
       { path: 'help', renderMode: RenderMode.Prerender },
       { path: 'campgrounds', renderMode: RenderMode.Prerender },
     ```
  7. In `public/sitemap.xml`, replace:
     ```xml
       <url><loc>https://campsites.forgeoutdoors.app/help</loc></url>
     ```
     with:
     ```xml
       <url><loc>https://campsites.forgeoutdoors.app/help</loc></url>
       <url><loc>https://campsites.forgeoutdoors.app/campgrounds</loc></url>
     ```
  8. In `src/app/features/finder/finder.component.html` (the link, twice: above the map for phones and tablets, beside **Change location** for wider screens; the styles show one at a time), replace:
     ```html
     } @else {
       <div class="rt-map-layout" [class.rt-map-layout--max]="mapSize.maximized()">
     ```
     with:
     ```html
     } @else {
       <a class="browse-states browse-states--map" routerLink="/campgrounds">Browse by state</a>
       <div class="rt-map-layout" [class.rt-map-layout--max]="mapSize.maximized()">
     ```
     then replace:
     ```html
             </button>
           </div>
     ```
     with:
     ```html
             </button>
             <a class="browse-states" routerLink="/campgrounds">Browse by state</a>
           </div>
     ```
  9. In `src/app/features/finder/finder.component.scss`, replace:
     ```scss
       flex-wrap: wrap;
       gap: 8px;
     }
     ```
     with:
     ```scss
       flex-wrap: wrap;
       gap: 8px;
     }

     /* One of the two shows: above the list or, on a small screen, where the list is below the map, above the map.
        Not in the filter bar: there it pushes the bar onto another row at many widths. */
     .browse-states {
       margin: -2px 0;
       font-size: 13px;
       font-weight: 700;
       line-height: 24px;
     }

     /* Sits partly in the space the map keeps above it; positioned, so all of it can still be tapped. */
     .browse-states--map {
       display: none;
       position: relative;
       align-self: flex-start;
       margin: 6px 16px -10px;
     }
     ```
     then replace:
     ```scss

       .radius-group {
     ```
     with:
     ```scss

       .browse-states--map {
         display: block;
       }

       .location-controls .browse-states {
         display: none;
       }

       .radius-group {
     ```
  10. In `src/app/features/state/state-page.component.html` (after the **Nearby** paragraph), replace:
     ```html
         </p>
       </header>
     ```
     with:
     ```html
         </p>
         <p><a class="all-states" routerLink="/campgrounds">All states</a></p>
       </header>
     ```
  11. In `src/app/features/help/help.component.ts`, replace:
     ```ts
       { id: 'filters', title: 'Narrow the list' },
     ```
     with:
     ```ts
       { id: 'filters', title: 'Narrow the list' },
       { id: 'states', title: 'See every campground in a state' },
     ```
  12. In `src/app/features/help/help.component.html` (the new section, between "Narrow the list" and "Save my filters and use them again"), replace:
     ```html
           <li><strong>Reset filters</strong> puts everything back the way it started.</li>
     ```
     with:
     ```html
           <li><strong>Reset filters</strong> puts everything back the way it started.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="states">
         <h2 class="rt-heading" id="states" tabindex="-1">See every campground in a state</h2>
         <ol class="steps">
           <li>On the <strong>Campsites</strong> page, choose <strong>Browse by state</strong> and pick a state. It's above the list on a computer, and above the map on a phone.</li>
           <li>The state's page shows all its campgrounds on a map and in a list, with links to book and directions.</li>
           <li>To use the filters, choose the red "Open … in the finder" button on that page. It opens the Finder showing just that state.</li>
           <li><strong>All states</strong> takes you back to the list of states.</li>
     ```

- [x] **Step 2: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 55 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 21; echo "exit $?"
  # expect: 27 lines starting PASS, then "SEO CHECK (task 21) PASSED: all 27.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 12 lines:
  #   public/sitemap.xml
  #   src/app/app.routes.server.ts
  #   src/app/app.routes.ts
  #   src/app/app.ts
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.scss
  #   src/app/features/finder/home-intro.component.ts
  #   src/app/features/help/help.component.html
  #   src/app/features/help/help.component.ts
  #   src/app/features/state/state-page.component.html
  #   src/app/features/state/states-page.component.ts
  #   src/app/shared/ui/state-links/state-links.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the design's §1–§5, and run `style-task.md`'s self-check (its `Design.md` item is already done, see **Files**).

- [x] **Step 3: Commit.** `git commit -m "Task 21: Browse by state, the Finder's link to the state pages (design 2026-12-15)"`

**QC (for Shawn, in the browser; the Vercel preview shows production's data):**
- Open the home page and allow location. **Browse by state** is above the results list on a computer and above the map on a phone, and opens "Campgrounds by state".
- Pick Missouri: its page opens. **All states**, under Nearby, goes back to the list.
- With location blocked, the home page still shows its own "Browse by state" list, looking as it did before.
- On a phone, pick Wyoming from the bottom of the list: its page opens at the top, with its heading showing.
- **Lisa, on the preview before asking for the go:** `/campgrounds` and `/campgrounds/missouri` return 200 with their own headings, and `/campgrounds/nowhere` returns 404. Nothing local can prove this, because `/campgrounds` is both a page and a folder of pages.
- Help has a new question, "See every campground in a state", and its four steps match what you see.

---

## Task 22: A small update: deleting the Forge Outdoors account, state-page label spaces, and Miles starting at 250 (design 2026-12-18)

> Added 2026-12-18 (Shawn, 2026-12-18: "start the small update"; design `docs/superpowers/specs/2026-12-18-small-update-design.md`, read it first). Task 21 is done and merged. Frontend only: no database or edge-function change. Gear's database is joining Campsites' hosted Supabase project, so one sign-in will serve every Forge Outdoors app; Account and Help now say that deleting the account deletes it for every app. The state pages also get the space that's missing after "By who runs them:" and "Nearby:". And the Finder's MILES FROM ME starts at 250 instead of All (Shawn, 2026-12-18: "lets defult miles at 250, the load time is starting to drag"): on production, All's first search is eight requests of 1000 rows, about 3.7 s. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production.

**Files:** Modify: `src/app/features/account/account.component.html`, `src/app/features/finder/finder.component.ts`, `src/app/features/help/help.component.html`, `src/app/features/state/state-page.component.html`. No other file.

**Interfaces:** Consumes: Account's Delete Account card (Task 6), the Finder's MILES FROM ME control and **Reset filters** (spec 3), Help's "Narrow the list" and "My account" sections (Task 15), the state page's labels and "Open <state> in the finder" (Task 18). Produces: nothing new.

**Why each piece:**
- **The copy names no other app.** Gear isn't on the hosted project yet, so "Campsites and every other Forge Outdoors app" is true now and after it joins (design, approaches).
- **`{{ ' ' }}`, not a typed space.** Angular drops whitespace-only text between elements, which is the bug; an interpolated space is kept, in the prerendered HTML too.
- **The delete function doesn't change,** and `seo-check` case 29 never confirms the delete: it fails if anything calls `delete-account`.
- **"Open <state> in the finder" sets near-me off itself.** It used to get All from the starting value; it promises every campground in the state, searching from the state's middle when the location isn't known, so 250 miles would cut off part of a big state. Case 17 already requires its search to have no limit.
- **Picking a place turns Miles to All** (Shawn, 2026-12-18, design §5): from Minneapolis, WHERE = Utah within 250 miles would be empty. Only a WHERE or PARK change that leaves less than everything selected does it, through `placePicked`; a distance chosen afterwards stays until the next one. Agency chips don't touch Miles.
- **What a tab remembered, and a saved filter, keep their own Miles choice.** They set the filters directly, not through the WHERE or PARK handlers. Only a first visit and **Reset filters** start at 250. Case 31 checks a first visit, **All**, a reload, **Reset filters**, WHERE's West region off and back on, and a PARK option unticked.
- **`saved-check` now chooses All after each load** (changed in this plan's PR, not by this task): its cases need the Ozarks, about 500 miles from its Minneapolis location. It waits for that search to finish before reading the page.

- [x] **Step 1: The two sentences, the two spaces, and Miles at 250.**
  1. In `src/app/features/account/account.component.html` (the confirmation sentence; the heading, the buttons and the error message stay), replace:
     ```html
           <p class="confirm-text">Delete your account? This cannot be undone.</p>
     ```
     with:
     ```html
           <p class="confirm-text">
             Delete your Forge Outdoors account? It will be deleted for Campsites and every other Forge Outdoors app. This
             can't be undone.
           </p>
     ```
  2. In `src/app/features/finder/finder.component.ts` (MILES FROM ME starts at 250: the starting value, "Reset filters" and the starting-filters test follow it; "Open <state> in the finder" turns near-me off itself, and so does picking a place in WHERE or PARK), replace:
     ```ts
     const DEFAULT_RADIUS = 50;
     ```
     with:
     ```ts
     /** MILES FROM ME starts at 250 (Shawn, 2026-12-18: "All" loaded every campground first, which got slow). */
     const DEFAULT_RADIUS = 250;
     ```
     then replace:
     ```ts
       protected readonly nearMeEnabled = signal(false);
     ```
     with:
     ```ts
       protected readonly nearMeEnabled = signal(true);
     ```
     then replace:
     ```ts
           !this.nearMeEnabled() &&
     ```
     with:
     ```ts
           this.nearMeEnabled() &&
     ```
     then replace:
     ```ts
         this.selectedStates.set([state.code]);
     ```
     with:
     ```ts
         this.selectedStates.set([state.code]);
         this.nearMeEnabled.set(false);
     ```
     then replace:
     ```ts
         this.selectedStates.set(ALL_STATES.filter((s) => states.includes(s)));
     ```
     with:
     ```ts
         this.selectedStates.set(ALL_STATES.filter((s) => states.includes(s)));
         this.placePicked(this.selectedStates().length < ALL_STATES.length);
     ```
     then replace:
     ```ts
         this.selectedParks.set([NO_PARK, ...this.parkCodes()].filter((c) => parks.includes(c)));
         this.refresh();
       }
     ```
     with:
     ```ts
         this.selectedParks.set([NO_PARK, ...this.parkCodes()].filter((c) => parks.includes(c)));
         this.placePicked(!this.allParksSelected());
         this.refresh();
       }

       /**
        * Picking a place turns MILES FROM ME to All (Shawn, 2026-12-18): from Minneapolis, Utah within 250 miles
        * would be empty. Only a change that leaves less than everything selected does it; a distance chosen
        * afterwards stays until the next one.
        */
       private placePicked(narrower: boolean): void {
         if (narrower) this.nearMeEnabled.set(false);
       }
     ```
     then replace:
     ```ts
         this.selectedParks.set([NO_PARK, ...this.parkCodes()]);
         this.nearMeEnabled.set(false);
     ```
     with:
     ```ts
         this.selectedParks.set([NO_PARK, ...this.parkCodes()]);
         this.nearMeEnabled.set(true);
     ```
  3. In `src/app/features/help/help.component.html` (two sentences added at the end of the MILES FROM ME step, and one at the end of "My account" step 3), replace:
     ```html
           <li><strong>MILES FROM ME</strong> keeps only campgrounds within that distance.</li>
     ```
     with:
     ```html
           <li><strong>MILES FROM ME</strong> keeps only campgrounds within that distance. It starts at 250 miles; choose All to see every campground, however far. Picking states or parks switches it to All.</li>
     ```
     then replace:
     ```html
           <li>On <strong>Account</strong> you can change your display name (then <strong>Save Name</strong>), type a new password twice (then <strong>Update Password</strong>), or <strong>Delete Account</strong>.</li>
     ```
     with:
     ```html
           <li>On <strong>Account</strong> you can change your display name (then <strong>Save Name</strong>), type a new password twice (then <strong>Update Password</strong>), or <strong>Delete Account</strong>. It's your Forge Outdoors account, so deleting it deletes it for Campsites and every other Forge Outdoors app. This can't be undone.</li>
     ```
  4. In `src/app/features/state/state-page.component.html` (a real space after each label: Angular drops whitespace-only text between elements, but keeps an interpolated one), replace:
     ```html
             <span class="rt-label">By who runs them:</span>
     ```
     with:
     ```html
             <span class="rt-label">By who runs them:</span>{{ ' ' }}
     ```
     then replace:
     ```html
           <span class="rt-label">Nearby:</span>
     ```
     with:
     ```html
           <span class="rt-label">Nearby:</span>{{ ' ' }}
     ```

- [x] **Step 2: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 55 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/seo-check.mjs dist/campsite-finder/browser 22; echo "exit $?"
  # expect: 31 lines starting PASS, then "SEO CHECK (task 22) PASSED: all 31.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/help-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HELP CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/header-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "HEADER CHECK PASSED: 7 of 7.", then "exit 0"
  node ralphloop/saved-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SAVED CHECK PASSED: all 7.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/state-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "STATE CHECK PASSED: all 8.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/map-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "MAP CHECK PASSED: 6 of 6.", then "exit 0" (on "exit 2", run it once more)
  node ralphloop/scroll-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "SCROLL CHECK PASSED: 5 of 5.", then "exit 0" (on a lone FAIL 3 run it once more; FAIL twice in a row is BLOCKED)
  MB=$(git merge-base main HEAD) || { echo "BLOCKED: no merge base with main"; exit 1; }
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | sort
  # expect exactly these 4 lines:
  #   src/app/features/account/account.component.html
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/help/help.component.html
  #   src/app/features/state/state-page.component.html
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the design's §1–§3 and §5, and run `style-task.md`'s self-check.

- [ ] **Step 3: Commit.** `git commit -m "Task 22: deleting the Forge Outdoors account, state-page label spaces, and Miles starting at 250 (design 2026-12-18)"`

**QC (for Shawn, in the browser; the Vercel preview shows production's data):**
- Sign in, open **Account** and press **Delete Account**: the confirmation names the Forge Outdoors account and every Forge Outdoors app. Press **Cancel**.
- Help, "My account": the last step ends with the same point.
- Missouri's page reads "By who runs them: State parks…" and "Nearby: Arkansas, …", with a space after each colon.
- Open the Finder in a new tab: MILES FROM ME shows **250** and the list appears quickly. **All** shows every campground; **Reset filters** goes back to 250. Pick a faraway state in WHERE: Miles switches to **All** and that state's campgrounds show. On Missouri's page, "Open Missouri in the finder" opens at **All**.

---

## Out of Scope (this plan)

- V1.1's own Supabase cloud project, its Vercel site, and production settings (by hand, later, when V1.1 is ready).
- Unit and end-to-end tests (dropped).
- Any change to the database, edge functions or their tests.
- V1.2 ideas: showing campground attributes to users, moderator powers, and a dark palette.
- Tasks 16–18 leave out: the domain move, Search Console, Bing and analytics (by hand, others and Shawn; design §5.1, §5.7); the real share image (others; Lisa's placeholder ships in `public/`); national park pages (February) and state + agency pages (design non-goals); hydration; rebuilding after each OpenStreetMap sync; and any database change.
- Task 22 leaves out: any change to `delete-account`, `admin-delete-account` or what deleting removes; the Admin page (its delete control has no sentence); naming Gear (it isn't on the hosted project yet); lighter rows or a faster **All** (that changes the search function); a message when nothing is within 250 miles; and every database change.
- Task 21 leaves out: campground counts, a map or a search box on `/campgrounds`, a header button, a link from About Us, the empty District of Columbia page (bug #12, PR #73), and any change to the Where filter.
- Task 20 leaves out: name search and Suggestions (the MDC design's Parts B and C, their own plans), an MDC-only filter or badge, showing the area's regulations link, county or number of spots as their own fields, the home page's words, and every database or edge-function change.
- Task 19 leaves out: the search title "Campground Finder: …", Help's other mentions of the Finder, Favorites' empty text, the state pages' "Open <State> in the finder" and the code names (Shawn, 2026-12-07).
- Task 15 leaves out: screenshots, search, videos, interactive tours, tips that pop up on other pages, and help text inside other pages (design non-goals).
- Task 14 leaves out: sharing saved filters, alerts, a default filter on open, renaming, reordering, saving a location or map position, an advanced search page with OR between filter sets (design non-goals), and every database change (hand-written, `0028`, PR #61).
- Task 13 leaves out: the sync itself and every database change (hand-written, `0025`–`0026`, PR #56), an admin screen for sync runs, a "Website" label for OSM links (they use the existing Reserve button), state-park boundaries for campgrounds with no operator tag (design phase 2), and showing amenities on the card.
- Task 12 leaves out: hiding the header, browser fullscreen, a details panel on the map, saving the choice to the account, and any other change to the list, filters or map look (spec 3, change #13).
- Task 11 leaves out: a footer, a mobile menu, a new favicon, the section switcher, the patch logo and social image, the forgeoutdoors.app domain, and restyling anything beyond the shell and the token values (spec 2, change #6). Cream on plain teal (agency tags, the postcard and auth headers) is 3.26:1 (3.61:1 before, both under 4.5:1); not fixed here.
- Filling in `state` for the campgrounds that have none (bug 6, option A): a hand-written migration, not loop work. (Bug 6's part B, `0022`, is live and in spec 1; part A is `0023`–`0024`, spec 1 **Fixes** #11.)

---

## Self-Review Notes

Task 22 (Lisa, 2026-12-18; ralph-architect; decisions in `docs/superpowers/reviews/2026-12-18-task22-architect-decisions.md`):
- **The spec's approval had to be redone.** Round 2's APPROVE was given on the unrevised file: the revision failed one `assert` and never saved, and the gate ran straight after it in the same command. Round 3 judged the real file; round 4 approved; round 5 approved the place rule (below). The edit and the gate now run separately, with a grep for each new phrase in between.
- **The plan's own text was built and judged.** A script read Step 1 out of this file and applied it to `main` `bac57ae`; each old text occurred exactly once, and the result is identical to the tree tested on a throwaway stack on Ralph (`cs-t22`, ports 55390–55399). Hashes (sha256, first 12): `account.component.html` e6630585cd44; `finder.component.ts` ac4666f30663; `help.component.html` 37c744f35c17; `state-page.component.html` 8db1435c8953.
- **Green:** lint clean; "Prerendered 55 static routes."; seo 31 of 31; saved 7, help 7, header 7, state 8, map 6, scroll 5; `app-check.sh` passes (16 loads). The version before the place rule also passed `app-check.sh` three runs of three.
- **Red on today's code:** `seo-check 22` fails cases 28, 29, 30 and 31 (4 of 31); `seo-check 21` passes all 27; `saved-check` passes all 7 (it presses **All** only when **All** isn't on), and so does the stricter case 17.
- **Fourteen break-tests, each change alone on the green tree, each failing only the case named:** the Account sentence → 29; Help's account sentence → 30; no space after "Nearby:", or after "By who runs them:" → 28; no near-me-off in "Open <state> in the finder" → 17 (blocked and located visitors both); the starting value back to All, a 100-mile start, Reset back to All, the old starting-filters test, Help's 250 sentence, Help's place sentence, no place rule for WHERE, none for PARK, and the place rule firing on every change (widening too) → 31. The five Finder breaks from before the place rule were run again on the final checks.
- **Load time, measured on production from Ralph (Columbia, MO), 2026-12-18:** All's first search is 8 requests of 1000 rows one after another (about 13.5 MB, about 3.7 s); 250 miles is one request of 665 rows (0.8 MB, about 0.27 s).
- **Plan-adversary round 1** (`docs/superpowers/reviews/2026-12-18-task22-plan-adversary-r1.md`): 0 High, 2 Med, 3 Low, with answers at its end. F1: the checks' waits didn't wait (the seed does have 141 rows within 250 miles of Minneapolis); they now wait for each search. F2: the 250 start limited WHERE and PARK picks; Shawn chose "picking a place turns Miles to All".
- **Code review** (`/code-review` medium; 1 important, 3 nits): turning a region off also counts as a pick (kept as Shawn chose, D9, and he has been told); case 17 now also checks the located visitor's distance and that only **All** is pressed; spec 3 names the place rule; `CLAUDE.md`'s status heading date.
- **Faults found in the checks, not the task:** saved-check's first helper looked for a button reading exactly "All" (its text has spaces round it); case 31's second WHERE click hit the dropdown while it animated and redrew, so it now closes the dropdown before reopening it and retries the click.
- **Loop tests on Ralph:** 548 passed, 0 failed (this PR changes none of the loop's scripts).
- **This PR's check files:** `ralphloop/seo-check.mjs` ad8963c5acd6; `ralphloop/saved-check.mjs` 674ef3751ee7.

Task 21 (Lisa, 2026-12-15 and 16; ralph-architect; decisions in `docs/superpowers/reviews/2026-12-15-task21-architect-decisions.md`):
- **The plan's own text was built and judged.** A script read Step 1 out of this file and applied it to `main` `727bcc8`; each old text occurred exactly once, and the result is identical to the tree tested on a throwaway stack on Ralph (`cs-t21`, ports 55390–55399). Hashes (sha256, first 12): `src/app/app.ts` abba3749b8b0; `src/app/shared/ui/state-links/state-links.component.ts` 84c40af37576; `src/app/features/finder/home-intro.component.ts` 5fe9c37b45d6; `src/app/features/state/states-page.component.ts` ea84cb1027c5; `src/app/app.routes.ts` 87b1b5de4d95; `src/app/app.routes.server.ts` e8995e77d4d4; `public/sitemap.xml` f39049e416ed; `src/app/features/finder/finder.component.html` e6138da223bf; `src/app/features/finder/finder.component.scss` 5a7d51ccb040; `src/app/features/state/state-page.component.html` 8e7371d62f96; `src/app/features/help/help.component.ts` b0b1ef11c068; `src/app/features/help/help.component.html` dc11e12f012b.
- **Green:** lint clean; "Prerendered 55 static routes."; seo 27 of 27; header 7, help 7, saved 7, state 8, map 6, scroll 5; `app-check.sh` passes three runs of three (16 loads). An earlier run of it failed on one `net::ERR_CONNECTION_CLOSED` and one 401 on the first profile read after signing in (`docs/next-loop-bugs.md` #11, a local-stack fault this task doesn't touch).
- **Red on today's code** (run before case 26 was rewritten to sweep the widths): `seo-check 21` fails cases 1, 8, 20, 25, 26 and 27, and `help-check` cases 2 and 3. `seo-check 20` still passes all 24.
- **Twenty-one break-tests, each change alone, each caught:** no link on small screens, none on wide ones, both at once, an extra link in the WHERE group, the small-screen link moved into that group (also caught as a filter bar 28px or 53px taller), switching at 600px, under 24px high, its bottom edge covered by the map, its line 30px tall, and either link going to a state → 26; a state missing → 15 and 25; the page without its list → 25 and 27; not prerendered → 1, 8, 20 and 25; not in the sitemap → 8; wrong title → 1; no "All states" → 25 and 27; an unknown state let through → 18, 20 and 27; no scroll to the top → 27; the Help section missing from the jump list → help 2 and 3; a Help label the app hasn't got → help 4.
- **The link moved twice during testing,** each time because sample widths had missed where the filter bar wraps: first on computers (`saved-check` case 4 failed), then on phones and around 834px (`/code-review`). Case 26 now measures 802 widths.
- **Plan-adversary round 1** (`docs/superpowers/reviews/2026-12-15-task21-plan-adversary-r1.md`): 0 High, 4 Med, 2 Low, with answers at its end. The main fix: a page now opens at its top (`app.ts`).
- **Code review** (`/code-review` medium; 2 important, 3 nits): the phone link and the sampled widths, fixed as above; the check's header comment and this plan's "approved by" line, fixed; Back opening at the top, kept (D8).
- **Reruns:** one `seo-check` run in five stopped with exit 2 on `net::ERR_NETWORK_CHANGED`, a network blip on Ralph. Hence "run it once more" on exit 2.
- **Loop tests on Ralph:** 548 passed, 0 failed (this PR changes none of the loop's scripts).
- **This PR's check files:** `ralphloop/seo-check.mjs` 651709cba3b3; `ralphloop/help-check.mjs` 754bb07412d9.

Task 20 (Lisa, 2026-12-15; ralph-architect; decisions in `docs/superpowers/reviews/2026-12-15-architect-decisions.md`):
- **The plan's own text was built and judged.** A script read Step 1's replacements out of this file and applied them to `main` `9c4c1ac` on a throwaway stack on Ralph (`cs-a20`, ports 55390–55399, migrations through `0030`, this PR's seed). Each old text occurred exactly once. Hashes (sha256, first 12): `campgrounds.service.ts` e923f94ea499; `about.component.html` bcf78a9d0557; `help.component.html` 7cea6d8c055d; `state-page.component.html` 2d6e6e4a52ce; `state-page.component.ts` 030081b8a003; `state-pages.service.ts` 72d60e58d809.
- **Green:** lint clean; "Prerendered 54 static routes."; seo 24 of 24; header 7, help 7, saved 7, state 8, map 6, scroll 5; `app-check.sh` passes (16 loads).
- **Red on today's code:** `seo-check 20` fails cases 6, 11, 14, 22, 23 and 24, and `seo-check 18` still passes all 21.
- **Thirteen break-tests, each change alone, each failing only the case named:** the old intro phrase, the old description place and the old Help words → 22; the old label → 11; the MDC credit on every state, missing from Missouri, broken on About, chosen by agency, or beside the OpenStreetMap credit on About → 23; no OpenStreetMap credit in Missouri, or that credit chosen by agency → 14; MDC's map link back in Directions, and every row's own link dropped → 24.
- **Plan-adversary round 1** (`docs/superpowers/reviews/2026-12-15-plan-adversary-r1.md`): 0 High, 1 Med, 3 Low, all fixed. About's two credits sat side by side (now two sections, measured by case 23); no seeded state separated "credit by row" from the old agency rule (now a User-added row in Rhode Island); Review Focus 7 and 9 now name Task 20; and the last task's section ran to the end of the file, so the ratifier would have read these notes (`loop-lib.sh`, `doloop.sh`). Known limit: a credit hard-coded to Missouri passes, since all of MDC's data is there.
- **Faults found in the check, not the task:** case 23 wanted a full stop right after a link, where the tag-stripping leaves a space; and no seeded state named "state lands" in its description, so `seed-osm.sql` gained a sample state park in Delaware.
- **Loop tests on Ralph:** 548 passed, 0 failed. The new section-end test fails on the old `loop-lib.sh`.
- **This PR's check and seed files:** `ralphloop/seo-check.mjs` c44c08c859bb; `ralphloop/seed-osm.sql` e7672e9b54bb.

Tasks 16–19 (Lisa, 2026-12-05; Task 19 added 2026-12-07; ralph-architect; decisions in `docs/superpowers/reviews/2026-12-05-architect-decisions.md`):
- **Every file was built and judged before it went in here.** A throwaway stack on Ralph (`cs-seo`, ports 55340–55349, from `main` `174e53e`'s migrations, dev seed) and a scratch clone held four branches: `main` plus this PR's check files, then Task 16, Task 17 and Task 18, each applied on top of the one before.
  - **Task 16:** lint clean; "Prerendered 3 static routes."; seo 4 of 4; header 7, help 7, saved 7, state 8, map 6, console (16 loads).
  - **Task 17:** lint clean; seo 10 of 10; header 7, help 7, saved 7, state 8 (on the rerun), map 6, scroll 5, console.
  - **Task 18:** lint clean; "Prerendered 54 static routes."; seo 20 of 20; header 7, help 7, saved 7, state 8, map 6, scroll 5 (four runs), console.
  - **Scroll check:** case 3 (390px) failed once on the Task 16 build's first run, then passed four times in a row; `main` passed 3 of 3. Hence decision D16 (one rerun of a lone FAIL 3).
- **The plan's own text reproduces the tested files.** A script read every Create / Replace / delete item of Tasks 16–18 out of this file, applied them in order to `main`'s files, and compared the results with the three tested trees: identical. `package.json` comes from Step 1's `npm install` of exactly the three versions. Hashes (sha256, first 12):
  - **Task 16:** `angular.json` fddbda67029b; `package.json` 03a5ec1d895d; `src/app/app.config.server.ts` 9129061403d0; `src/app/app.routes.server.ts` 9d0a5a0d85e8; `src/app/app.routes.ts` 6909842b6a97; `src/app/core/seo.ts` b4f6c5e96d84; `src/app/core/services/brand-title.strategy.ts` c7c5d45d6eb5; `src/app/core/services/supabase.service.ts` 233008f212ca; `src/app/features/finder/finder.component.html` 8ab2134cbe7c; `src/app/features/finder/finder.component.ts` 825692b9053c; `src/main.server.ts` 1cfa1f92716e; `vercel.json` d04bb074d06d.
  - **Task 17:** `public/robots.txt` 90861569e3ce; `public/sitemap.xml` 428dbe304cea; `src/app/core/services/geolocation.service.ts` 51b553e1775d; `src/app/features/about/about.component.html` 0522b6388b47; `src/app/features/about/about.component.scss` 80266f73e91f; `src/app/features/finder/finder.component.html` 2717df937bf6; `src/app/features/finder/finder.component.ts` e74de281e21e; `src/app/features/finder/home-intro.component.ts` a4985c522480.
  - **Task 18:** `public/sitemap.xml` 6fb561d2229d; `src/app/app.routes.server.ts` 35c60c3acd33; `src/app/app.routes.ts` 2610accaed40; `src/app/core/us-states.ts` ee5c66fbd45d; `src/app/features/finder/finder.component.ts` bbd8d3ccfc8d; `src/app/features/finder/home-intro.component.ts` 9eab30ca61c6; `src/app/features/state/state-page.component.html` 7e0400d80a25; `src/app/features/state/state-page.component.scss` 60a304f987d0; `src/app/features/state/state-page.component.ts` bdaf05db996c; `src/app/features/state/state-pages.service.ts` a3bae871d72f; `src/app/shared/ui/campground-map/campground-map.component.ts` 2135ff257cd6.
  - **Task 19:** `src/app/app.html` 957dfb4d2b00; `src/app/app.scss` 47c7738e90c4; `src/app/features/help/help.component.html` 904b066e570e; `src/app/features/not-found/not-found.component.html` 4aa263cbb579.
  - **This PR's check files:** `ralphloop/seo-check.mjs` 8c88104368c6; `ralphloop/serve-spa.mjs` f76b18d5015e; `ralphloop/console-check.mjs` 8dc6aecd273e; `ralphloop/header-check.mjs` 869a8e2bc10e; `ralphloop/help-check.mjs` dda5e1087c86; `public/og-image.png` c2e201bfe84f.
- **The red checks are real** (each on the build the task starts from):
  - `main` + this PR fails `seo-check 16` cases 1–3 (3 of 4, exit 1);
  - Task 16 fails `seo-check 17` cases 4–8 (5 of 10);
  - Task 17 fails `seo-check 18` cases 8, 10–17 and 20 (10 of 20; until Task 18 every state page is the 404 page).
  - The Task 18 red run first stopped with exit 2: case 17 clicked a link that doesn't exist yet. Fixed in the check, so a missing link is case 17's FAIL.
- **Break-tests on Task 18's build, each change alone:**
  - B2, the catch-all without `"status": 404` → cases 2 and 18;
  - B3, a denied location as a plain error → case 5;
  - B4, Wyoming missing from the sitemap → case 8;
  - B5, the state map without `[tripActions]="false"` → case 16;
  - B6, no TransferState hand-off → case 16 (one RPC on boot);
  - B8, Idaho missing from Utah's neighbours → case 13;
  - B9, the OpenStreetMap credit on every page → case 14.
  - **Two got through at first, and the check was strengthened:**
    - B1, share tags left behind when leaving a public page: case 3 opened `/login` fresh. It now goes there with the header's "Sign in" from Help and checks `og:title` and `twitter:title` too.
    - B7, `showOnlyState` leaving "near me" on: case 17 ran with no remembered filters. It now plants a remembered near-me, 50-mile, California filter first.
    - Rerun: B1 → case 3, B7 → case 17 (max distance 80467 m); Task 16 4 of 4, Task 18 20 of 20, `main` still 3 of 4 FAIL.
    - In that rerun, Task 16's and Task 18's first runs each stopped with exit 2 and passed on the rerun the steps allow. The error text wasn't kept. Four more runs on Task 16's build all passed on the first try.
- **Found and fixed while checking:**
  - Prerendering timed out and hit "window is not defined": the Supabase client is now inert on the server, the Finder returns early, and the map is in `@defer`.
  - `npm` refused `@angular/ssr` against the installed router: three pinned versions.
  - The location prompt was red in headless Chrome (the permission reads "prompt", not "denied"): the style now follows `LocationDeniedError` (D11).
  - A plain `ng build` fails: the Global Constraints now name the configuration.
  - `angular.json` was reformatted by the first install: the step now adds two lines only.
- **Code review (`/code-review` medium, 2026-12-06; 2 important, 4 nits, 1 pre-existing):**
  - `seo-check`'s expected rows are now paged in id order (the RPC orders by distance only).
  - `serve-spa` throws on a `vercel.json` that doesn't parse. It still reads it from the current directory, because the gate runs the loop's own copy of the script. It matches routes regardless of case, as Vercel does, and answers a bad percent-encoding with 400, not 500.
  - Case 8 counts `/` as prerendered only with a filled `<app-root>` and an `index.csr.html`.
  - The check cites the spec in the repo.
  - Task 16 says header case 1 and help case 2 fail on `main` until it merges.
  - The same tie risk in the app's own paging is decision D17.
  - Rerun after the fixes: `main` + this PR still fails seo 16 cases 1–3; Task 16 4 of 4, Task 17 10 of 10, Task 18 20 of 20 (all on the first try); Task 17 still fails seo 18 cases 8, 10–17 and 20; Task 18's console check passed on its rerun (one `net::ERR_NETWORK_CHANGED`), map 6 of 6.
- **Plan adversary round 1** (`docs/superpowers/reviews/2026-12-06-plan-adversary-r1.md`; 1 High, 2 Med, 3 Low): all fixed.
  - **F1:** `ratify-prompt.md` rejected any `vercel.json` change and "new features". It now accepts exactly the content a task's own steps write, and the features CLAUDE.md lists.
  - **F2:** with location blocked, "Open Utah in the finder" ran no search. Shawn picked A (D18): it searches at once from the middle of the state (`UsState.center`), and case 17 runs with location blocked.
  - **F3:** saved agency and park filters survived the link, and `?state` stayed in the address. Shawn picked A (D19): the link shows everything in the state, and `?state` leaves the address. Case 17 plants NPS only, Yosemite and near me 50 miles first.
  - **F4:** the dev seed has no campgrounds in DC, Delaware or Rhode Island. Shawn chose to keep them (D20, "Keep them, noindex"): they keep their `noindex` pages, in the grid and the sitemap. Production's per-state counts weren't read (Lisa's read access was refused).
  - **F5:** Task 16's QC confirms the status codes with `curl -sI`, and Task 18 ends with the design's launch checks (§8).
  - **F6:** D17 no longer claims case 11 catches the paging tie; it's a choice for Shawn.
  - Rerun after the fixes: red then green for each task; the nine first breaks plus b10 (`?state` stays) and b11 (asks for location) are all caught; loop tests 541 of 541.
- **Task 19 (Shawn, 2026-12-07), checked on Ralph:**
  - Red: `t18` fails seo 19 at case 21 only (1 of 21), and still passes seo 18 (20 of 20).
  - Green: `t19` passes lint, seo 19 (21 of 21), header 7 of 7, help 7, saved 7, state 8, map 6, scroll 5 and console (16 loads), all on the first try.
  - Header case 2, relaxed, passes on Task 16 and Task 18 builds (7 of 7).
  - Breaks caught by case 21: b12 (the label stays: "Campsites" twice) and b13 (the link reads "Finder").
  - Screenshots at 1440, 1280, 1024 and 390px, and 1440px signed in, show "Campsites" once and "Finder" nowhere; the not-found page shows **Back to Campsites**.
- **Plan adversary round 2** (`docs/superpowers/reviews/2026-12-07-plan-adversary-r2.md`; 0 High, 0 Med, 4 Low; round 1's six all fixed): all four handled.
  - **F1:** the brand link's `aria-label` said "Forge Outdoors Campsites, home", so a screen reader heard "Campsites" twice. Task 19 makes it "Forge Outdoors, home", and case 21 counts `aria-label` and `title` words too (Shawn's rule, 2026-12-07: "Campsites" once).
  - **F2:** spec 2 Change #8 now says its Help line lifts Change #6's "'Campsite Finder' no longer appears" for that one line (Shawn's wording, 2026-12-07).
  - **F3:** Task 18's launch checks are marked as not part of the task and not for the loop or ratify: Lisa runs them after the merge.
  - **F4:** D20 was Shawn's "Keep them, noindex"; the note above now says so without option letters.
- **Code review (2026-12-08, `/code-review` of the round-1 commit):**
  - A state link searched from the middle of the state even for a visitor who allows location, and saved that point as their location for the tab. Task 18's `openState` now searches from the visitor when permission is already granted, else from the state's middle (spec 2 §5.6 amended). Case 17 adds the located run (search and saved location at Minneapolis).
  - `/?state=zz` kept `?state` in the address: it now leaves for any value, and case 17 checks it.
  - Ratify's `vercel.json` exception names Task 16 only (Campsites CLAUDE.md hard rule 2).
  - Stale "section label" comments in `header-check` (case 4) and `help-check` (case 1) say "until Task 19".
  - Kept: Help's "Open the Campsite Finder." is Shawn's own wording (2026-12-07), even though Task 11 retired "Campsite Finder" from the UI.
  - Rerun after the fixes (Ralph, 2026-12-08): Task 16 4 of 4 and header 7 of 7; Task 17 10 of 10 and still fails seo 18 (10 of 20); Task 18 20 of 20, fails seo 19 at case 21 only, and passes lint, header, help, saved, state, map, scroll and console; Task 19 21 of 21 and the same eight. All on the first try.
  - Breaks caught: b10 (`?state` stays) and b16 (`?state=zz` stays) by case 17; b11 (asks for location) by case 17; b14 (middle of the state even with location allowed) by case 17's located run, search and saved location; b15 (the brand's label keeps "Campsites") by case 21 at all five sizes. Loop tests 541 of 541.
- **Run order 16, 19, 17, 18 (Shawn, 2026-12-08, after Task 16 merged as #66):** the header fix goes live before the state pages.
  - Task 19 touches only `app.html`, `app.scss`, the not-found page and Help, and Tasks 17 and 18 touch none of them, so every task's code is unchanged. Only the order of the sections and the tested trees change: Task 16 + 19, then + 17, then + 18 (= the old final tree with the header).
  - `seo-check` judges the cases of the tasks run up to the one given (`RUN_ORDER`), not by number. Task 19's red is now 1 of 5; Task 17's 5 of 11; Task 18's 10 of 21.
  - `check-task-md.sh`'s only FAIL is the task numbering (19 before 17 and 18), on purpose (D21); `doloop.sh` goes by file order.
  - Rerun on Ralph (2026-12-09): Task 16 4 of 4, then Task 19's red 1 of 5 and green 5 of 5, Task 17's red 5 of 11 and green 11 of 11, Task 18's red 10 of 21 and green 21 of 21 (on its second try; the first couldn't run). Lint, header, help, saved, state, map, scroll and console pass on all three trees. A link reading "Finder" is caught.
  - **An intermittent 401, found in that rerun:** Task 19's red sometimes failed case 20 too (6 of 12 runs). The local API (PostgREST) sometimes rejects one of a page's first calls with a new token after 30 or more quiet seconds (`PGRST303` "JWT issued at future", a known PostgREST bug). In the gateway logs it hit 0 of 799 calls after under 30 quiet seconds and 7 of 36 after longer. It's older than this plan and isn't Task 16's doing. `seo-check` now wakes the API right after it signs in: 0 of 8 runs, against 4 of 8 without, taken in turn.
- **Measured:** the initial bundle grows from 813 kB (`main`) to 825 kB (Task 16) and 831 kB (Task 18). State pages are about 390 KB of HTML for Utah and 850 KB for California (D6). The dev seed's counts differ from production's; case 11 takes them from the RPC, so it holds for either.
- **Code review of the reorder (2026-12-09):** the final checks of Tasks 19, 17 and 18 still expected the old order's counts (21, 10 and 20 cases, and 54 pages for Task 19). They now say 5, 11 and 21 cases, and 3 pages. `seo-check` signs in right before the signed-in header page. Counts in the notes dated before 2026-12-08 are the old order's.
- **Ratify rejected Task 17's first run (2026-12-10), and the plan was wrong:** `locationDenied` was set on a denied location and never cleared, so a later search that failed was drawn as the calm prompt (Review Focus 4). Case 5 checked only the first prompt.
  - **Fix:** Task 17 Step 1 item 6 clears `locationDenied` when each search starts. Case 5 now also fails a manual search after the denial.
  - **On Ralph:** the rejected tree fails case 5 alone ("a failed search after the prompt is not styled as an error"); fixed, Task 17 passes 11 of 11 and Task 18 21 of 21. Lint, saved, state, map, scroll and console pass on both, header and help on Task 17. The red runs' case numbers and counts are unchanged.
  - **Left as they are** (code review; neither is this bug): pressing "Use my device location" while it's denied, with results already showing, gives the prompt's text as an error; and the "Location is blocked for this site" notice stays under a later search's error, as on the live site today.
  - The plan's text still gives the tested files (`~/plans/tools/campsites-extract.py 17 18`: EXTRACT OK).
- **Parse:** apart from the deliberate numbering FAIL (D21), `check-task-md.sh` passes. Tasks 2–16 are fully ticked and skipped, as intended (Task 16 merged as #66). Tasks 19, 17 and 18 each have 4 open steps, 12–15 `# expect:` lines, a commit step and QC.

Task 15 (Lisa, 2026-11-29, ralph-architect; decisions in `docs/superpowers/reviews/2026-11-29-architect-decisions.md`):
- **Every file was built and judged before it went in here**, and the three new files are generated from the tested ones. Steps 1–2 were applied to `main` (`07f0ad4`) on a throwaway stack on Ralph (553xx, dev seed): lint clean; `app-check.sh` CONSOLE CHECK PASSED (16 loads, `/help` included); help 7/7, header 7/7, saved 7/7, state 8, map 6, scroll 5. Applying the snippet edits to `main`'s `app.scss`, `app.html` and `about.component.html` reproduces the tested files byte for byte. Then `src/` was put back to `main`. Hashes (sha256, first 12): `src/app/features/help/help.component.ts` 796d544b8baf; `src/app/features/help/help.component.html` 8a6036fa4d4a; `src/app/features/help/help.component.scss` 62417a2cb218; `src/app/app.html` 53bf156b821d; `src/app/app.scss` 33fd8ab7c69b; `src/app/app.routes.ts` d7d063a477bd; `src/app/features/about/about.component.ts` 46f6a49eec64; `src/app/features/about/about.component.html` da6d8054e021; `src/app/features/about/about.component.scss` f88bd629fa24; `ralphloop/help-check.mjs` c234b0ad619a; 
- **The red check is real:** `main`'s build fails `help-check` 1–5 (exit 1; on `main` `/help` is the 404 page).
- **Plan adversary round 1** (`docs/superpowers/reviews/2026-11-29-plan-adversary-r1.md`; 2 High, 2 Med, 4 Low): all fixed.
  - **F1:** only labels a reader can see are named. The map switch is "the square button…", the stop order is "the up and down arrows", and the trip button is **Delete trip**.
  - **F2:** blocked location shows the boxes directly; "View details ▸" is on the Finder only; a retired campground can't join any trip.
  - **F3:** case 4 now requires a whole, visible string literal (not an aria-label/title/placeholder/alt, in any of the build's quote styles).
  - **F4:** the tightening runs to 1300px, and case 1 proves one row at 1250 and 1290 (D7).
  - **F5:** case 3 covers the middle link, focus on "Back to top", and a direct `/help#saved`.
  - **F6:** links are `/help#<id>`, and a direct load scrolls to the section.
  - **F7:** the missing steps (Sign Up, Send reset link, Update Password, Trips → Open, the note box, tapping a list card).
  - **F8:** spec 2 change #7 is its own section; the reference is spec 9 Help; CLAUDE.md lists Help.
- **Break-tests, each alone on the reference (all caught):**
  - B1, "Save Name" renamed → case 4;
  - B2, no `width: 44px` → case 1;
  - B3, no `scrollIntoView` → case 3;
  - B4, no About link → case 5;
  - B5, no tightening → `header-check` case 7;
  - B6, the screen-reader-only "Enlarge map" in bold → case 4;
  - B7, no scrolling on a direct load → case 3;
  - B8, tightening only to 1240px → case 1 (the header wraps at 1250px as the admin).

Task 14 (Lisa, 2026-11-27, ralph-architect; decisions in `docs/superpowers/reviews/2026-11-27-architect-decisions.md`):
- **Every file was built and judged before it went in here**, generated from the tested files themselves: Steps 1–2 applied to `main` (`6f11b4f`) on a throwaway stack on Ralph (553xx, dev seed with `0028` and `seed-osm.sql`): lint clean, `app-check.sh` CONSOLE CHECK PASSED (15 loads; one earlier run hit `net::ERR_NETWORK_CHANGED` and passed on the rerun), `saved-check.mjs` 7 of 7, `state-check` 8, `map-check` 6 (after network-blip reruns), `scroll-check` 5, `header-check` 7. Then `src/` was put back to `main`.
- **The red check is real:** `main`'s build fails `saved-check` 1–6 and passes 7 ("SAVED CHECK FAILED: 6 of 7.", exit 1).
- **Break-tests, each alone on the reference:** no `[fitToCampgrounds]` → case 3; `fitResults` never reset → case 4; no "Not in a national park" option → case 1; no `23505` message → case 5.
- **Found and fixed while checking:** lint's `interactive-supports-focus` on an Escape handler placed on a plain `div` (now on the button and the `tabindex="-1"` menu); the check's expected list now comes from `nearest_campgrounds` itself (so 0,0 and retired rows match the app); expected 400/409 answers to refused saves aren't console errors.
- **Order:** Step 1 creates the model and service that Step 2's Finder imports; Step 2 changes the Finder's `.ts` and `.html` together, so no gate runs a template that names missing members.
- **Plan adversary round 1** (`docs/superpowers/reviews/2026-11-27-plan-adversary-r1.md`; 0 High, 6 Med, 5 Low): all fixed.
  - **F1:** the map fits only when the applied filter's results arrive; an empty result or a later search leaves it put. Case 4 gained an empty filter.
  - **F2:** `0028` goes to production before Task 14 merges (decision D7).
  - **F3:** only `net::ERR_…` counts as a network blip, and 400/409 are allowed only on Pat's page; `state-check.mjs` got the same fix.
  - **F4:** case 5 checks what a save stores, newest first, applying after a reload, and Escape.
  - **F5:** a disclosure panel (`role="group"`, `aria-controls`); errors in a live region; Escape returns focus to the button; the ▾ is `aria-hidden`.
  - **F6:** under 900px the panel takes its own row; case 2 opens it at 390px.
  - **F7:** "Choose at least one state and one park to save." (D8).
  - **F8:** `allParksSelected` with no park codes; applying waits for the park list.
  - **F9:** a stale load is ignored (generation counter).
  - **F10:** the hashes below.
  - **F11:** "N parks + not in a park" (D9).
- **Rerun after the fixes** (the same stack, reseeded): lint clean; saved 7/7; state 8, map 6, scroll 5, header 7, console (15). New break-tests, each alone:
  - fit set before the results → case 4;
  - no mobile rule → case 2;
  - Escape not refocusing → case 5;
  - a save storing the wrong parks → case 5.
- **Code review (medium) before the PR:** 1 important (applying a saved filter before the first search had a location did nothing, and left a pending fit), 6 nits (double submit, a stale load, "0 parks", an extra redraw, an unknown radius, this step's summary); all fixed, then every check rerun green.
- **Built by hand by Lisa** (Shawn, 2026-11-28, "asap"); the PR's files equal these (sha256, first 12): `src/app/core/models/saved-filter.model.ts` b1c4aa543b1d; `src/app/core/services/saved-filters.service.ts` 54b360bde9fd; `src/app/features/finder/finder.component.ts` 56c015d3ac86; `src/app/features/finder/finder.component.html` b6b51c59735c; `src/app/features/finder/finder.component.scss` 83e28fae7ecd; `src/styles.scss` 25ef7080bec2; `ralphloop/saved-check.mjs` adc507fd9424; 

Task 13 (Lisa, 2026-11-26, ralph-architect; decisions in `docs/superpowers/reviews/2026-11-26-architect-decisions.md`):
- **Every snippet was built and judged before it went in here.** Lisa applied Steps 1–4 (first version) to `main` (`7f0ac9c`) on a throwaway stack on Ralph (553xx ports, dev seed with `seed-osm.sql`) and ran Step 5's checks: `app-check.sh` (lint, production build, CONSOLE CHECK PASSED, 15 page loads), `state-check.mjs` 8 of 8, `map-check.mjs` 6 of 6 (one `exit 2` for `net::ERR_NETWORK_CHANGED`, passed on the rerun, as the step allows), `scroll-check.mjs` 5 of 5, `header-check.mjs` 7 of 7. Then `src/` was put back to `main`, so the loop builds it.
- **The red check is real.** `main`'s production build against the same stack: FAIL 1–7, PASS 8, "STATE CHECK FAILED: 7 of 8.", exit 1 (Step 1's expect line). Each of cases 1–7 fails on `main` because the change it guards is missing, so each is break-tested by the red run.
- **Found and fixed while checking:** a `\'` inside the template literal would have broken the + title (now `plusTitle(c)`); the sample State campgrounds near Minneapolis moved a different card into `scroll-check.mjs`'s 4th place and failed its case 5, so `seed-osm.sql` moved them 110–140 miles north (scroll-check 5 of 5 after).
- **Order:** Step 1 adds `Campground.retired` before Steps 3–4 read it; `state-check.mjs` and the seed exist before Step 1 (this plan's PR).
- **Plan adversary round 1** (`docs/superpowers/reviews/2026-11-26-plan-adversary-r1.md`; 0 High, 4 Med, 4 Low), all fixed except F3, which is decision D10 with the fix drafted: F1 the plan tick (Step 3, case 3); F2 Trip detail's own stop cards (Step 4, the seed's retired stop "Sample Pines", case 7; the seed uses a second retired campground so case 7's add list can't pass just because the retired favorite is already a stop); F3 "Visit website" (Step 3, case 3); F4 case 2 now judges the app's own saves; F5 `doloop.sh` only (Task 13's note); F6 the credits padding (Step 4, `about.component.scss`); F7 the disabled + opacity (case 3); F8 "Show all stays fast" (a QC line after the rollout).
- **Rerun after the revision:** the same throwaway stack, reset and reseeded: `app-check.sh` CONSOLE CHECK PASSED; state 8 of 8, map 6 of 6, scroll 5 of 5, header 7 of 7. `main`'s build still fails 1–7 (exit 1). The five new defences were each removed alone: B1 plan tick → case 3, B2 stop tag → case 7, B3 label → case 3, B4 no `agenciesVersion` saved → case 2, B5 no disabled look → case 3; restored → 8 of 8.

Task 10 (Lisa, 2026-11-14, ralph-architect; plan-adversary round 1 in `docs/superpowers/reviews/2026-11-14-plan-adversary-r1.md`):
- **The code in Step 1 was run, not just read.** On a throwaway stack on Ralph (`t10`, ports 553xx, torn down after): migrations `0001–0022`, the dev seed (4,900 campgrounds), `npm ci`, then `ng lint` (all files pass) and `ng build --configuration production,local` (no errors), with Step 1's code applied to the file from `main` at `8e654f9`. `console-check.mjs` passed on that build (15 page loads). The adversary applied Step 1's blocks with a script too: the anchors are unique and the result matched.
- **The check fails when the step is wrong** (`scroll-check.mjs`, five cases):
  - build from `main`: cases 1–4 FAIL (the card lands 4,497 / 7,492 / 12,733 / 5,097 px short), case 5 PASS (a list click moves the list 28px);
  - one-shot `scrollIntoView({ behavior: 'auto', block: 'start' })` for every selection: cases 1–4 PASS, case 5 FAIL (the list click snaps to the top);
  - Step 1's code: 5 of 5 PASS (cases 1–3 at 0px; case 4 with the list at its end and the card fully in view; case 5 moves 28px, the same as `main`).
- **Round 1 fixes:** the Step 2 diff now uses the merge base with `main` and excludes `task.md` and `activity.md` (F1: it listed those, and `origin/main` can be stale); list clicks keep today's scroll through `clickedId` (F2: they jumped 288px, and on a phone the map scrolled away); the red check is skipped on a retry (F3); passes stop only after two calm passes in a row (F5: the last card stopped 346px short of where the list could reach); case 4 (last card), case 5 (list click), the trip-picker and "nothing else moved" asserts, and exit 2 for a check that couldn't run (F6, F7).
- **Not covered by the check:** the adversary's synthetic probe of a busy map (the map still zooming during the passes) left the card 30–52 px short with the earlier stop rule. The two-calm-passes rule should cover it, but that probe wasn't rerun; it's a QC item.
- **Parse:** `check-task-md.sh` reports Tasks 2–9 as "no unchecked steps; the loop would skip it". They're done and merged, and skipping them is the point; Task 10 has 3 open steps, a commit step and QC.

Task 11 (Lisa, 2026-11-16, ralph-architect):
- **Run on Lisa, not Ralph.** Ralph was busy with the ForgeDB loop, so no throwaway stack. In a clone of `main` at `81c3e64`: `npm ci`, Steps 1–3 applied, `ng lint` (all files pass), `ng build --configuration production,local` (only the existing initial-budget warning), and the colour self-check `grep` (no matches). `header-check.mjs` ran against a **mock** Supabase (scratch only, never committed) that signs anyone in and makes the admin an admin, so the signed-in header rendered. The step code was then extracted from this file's text and compared with the tested files: identical.
- **The check fails when the step is wrong:**
  - `main`'s build: FAIL 1–6, PASS 7 (titles "Campsite Finder"; no brand link; nav links 3.61:1 and 37px tall; old tokens and Work Sans).
  - Task 11's build: 7 of 7 PASS.
  - One break per case on Task 11's build, all in one run: the About route's `title` removed (FAIL 1), the badge `src` pointing at a missing file (FAIL 2), the About eyebrow back to "Campsite Finder" (FAIL 3), a `transparent` hover (FAIL 4, 3.26:1 on hover only), pills `min-height: 40px` (FAIL 5), `--rt-cherry-dark` back to `#9e2a21` (FAIL 6). Each failed only its own case.
  - A phone wordmark at 80px (FAIL 7, sideways scroll at 390px); `min-height: 110px` (FAIL 7, wide); the hand-off's spacing (FAIL 7: the admin header 140px tall at 1280px).
- **Measured heights** (Chromium, Archivo and Yellowtail loaded): 1280px signed out 88px, as the admin 88px (today 76 / 76); 390px 222px (today 196). The +26px on phones comes from the 44px tap targets.
- **The Google Fonts CSS is inlined by the production build** (Angular font inlining), so case 6 reads the declared font faces, not a `<link>`. The gate's console check already loads these fonts without errors, so the worker container reaches Google Fonts.
- **Real stack (D1, 2026-11-17):** a throwaway stack on Ralph (`t11`, ports 553xx, from this branch's migrations, torn down after) with `seed-dev.sh` (4,900 campgrounds; admin, Pat with one trip, Sam). Built on Lisa against it: `main` FAIL 1–6 / PASS 7; Task 11 (applied from this file's text) 7 of 7; `console-check.mjs` 15 page loads, no errors. Playwright 1.63 on Lisa; the worker image has 1.64.1.

- **Round 1 fixes** (plan-adversary r1, `docs/superpowers/reviews/2026-11-16-plan-adversary-r1.md`; 0 High, 2 Med, 5 Low): Step 4's file check covers the whole tree plus `git status --porcelain` (F4); case 1 checks all twelve routes' titles, case 4 hovers the user pills too, case 6 pins the four unchanged tokens (F5); the two old-palette tints in `styles.scss` become `color-mix` on the tokens, with a `grep` for any other `rgba()` (F6); a missing merge base stops loudly, and an `exit 2` is rerun once before BLOCKED (F7). Retested on Lisa against the mock: `main` FAIL 1–6 / PASS 7; Task 11 7 of 7; a removed Sign up title, a transparent pill hover and a changed `--rt-sand` fail only cases 1, 4 and 6. F1–F3 (contrast elsewhere in the app, wrapping between 1005 and 1212px, phone heights) went to Shawn: see Round 2.
- **Round 2 (Shawn's answers, 2026-11-16):** F1: `--rt-cherry` is `#b8381f`, darker than the brand pack's `#c8402a`, so cream on the primary buttons is 4.86:1 and links on paper 4.8:1 (desktop is asked to update the brand pack, so GearForge matches). Case 4 now measures the `/login` primary button, case 6 pins the new value. F2: the CAMPSITES label hides above 640px and below 1240px; one row now holds down to 829px signed out, 967px as Pat and 1052px as the admin (today's header: 775px signed out, 1049px as the admin; the 775–829px band signed out now wraps, accepted with D12). Case 7 adds 1024px signed out and 1100px as the admin. F3: phone heights (222px at 390px, 253px at 360px, 297px at 320px) accepted as D3.
- **Code review (2026-11-17, `/code-review` medium; 6 findings, all fixed):** the two `#f0e5cc` hover fills (old palette) become `color-mix` of cream and 8% ink (1.16:1, as before), with a `grep` for hex outside `:root`; Step 4's merge-base guard exits like Step 1's; the label rule uses range syntax `(640px < width < 1240px)` so fractional widths (zoom) have no gap; case 4 skips disabled primary buttons and checks the token pairs cream on cherry, cherry on paper and on card; the QC line no longer says signed-out wrapping is unchanged (775px → 829px); the hover pass includes Sign out and pairs by `:hover`, not by index.
- **Parse:** `check-task-md.sh` reports Tasks 2–10 as "no unchecked steps; the loop would skip it" (and 2–9 as having no `# expect:` lines). They're done and merged, and skipping them is the point; Task 11 has 5 open steps, 7 `# expect:` lines, a commit step and QC.

Task 12 (Lisa, 2026-11-21, ralph-architect):
- **Run against a real stack.** A throwaway stack on Ralph (`t12`, ports 553xx, from `main` `0f0b1c3`'s migrations, torn down after) with `seed-dev.sh`. Built on Lisa against it (Playwright 1.63; the worker image has 1.64.1).
- **The check fails when the step is wrong:**
  - `main`: FAIL 1–5, PASS 6 (no switch: the list never hides; console clean).
  - Task 12: 6 of 6 PASS; `scroll-check.mjs` 5 of 5; `header-check.mjs` 7 of 7; `console-check.mjs` 15 page loads; `ng lint` clean; the build has only the existing budget warning; the color counts unchanged (1 / 3).
  - Breaks, each failing only its own case(s): the control top-left (FAIL 1); no `reduce()` before the popup emits, no `sessionStorage` write, and a planted `console.error` on toggle, in one run (FAIL 4, 5, 6); a `ResizeObserver` that does nothing (FAIL 2, 3, "Leaflet's size doesn't match"); no phone height rule (FAIL 3, 380 → 380).
- **Two findings while testing, fixed in the plan:** the center drifts below a pixel on resize (Leaflet rounds), so case 2 compares the center in world pixels (≤ 2px), not degrees; on a 390px phone, "fill the space below the filters" made the map smaller (308px vs 380px), so the big map takes `calc(100cqh - 32px)` of `.app-main` (spec 3 change #13 records this, and the decisions file D2).
- **Measured** (Chromium, the seed): 1280px, map 692 → 1216px wide; 390px, 380 → ~590px tall.
- **The bug list:** item 8 (added by docs PR #53, merged) now points at spec 3 change #13 and Task 12.
- **Round 1 (plan-adversary r1, `docs/superpowers/reviews/2026-11-21-plan-adversary-r1.md`; 0 High, 4 Med, 1 Low):**
  - F1 (decision): maximizing hides each page's title row, which lives in `rt-side`. Default: accepted, and spec 3 change #13 now says so (decisions D9).
  - F2 (decision): on a phone the big map grew below the fold, so the tap seemed to do nothing. Default: a maximize under 900px scrolls the map's frame into view (`bringMapIntoView`); swipes then pan the map and "Show list" returns (decisions D1).
  - F3: case 3 now requires the map to fit `.app-main` and be fully in view, and checks `.app-main`'s own sideways scroll (the document's never scrolls).
  - F4: Steps 1 and 4 retry the build up to three times ("Inlining of fonts failed" is a network blip); `serveSpa` runs inside the check's `try`, so a missing build is exit 2; a console holding only `net::ERR_…` errors is exit 2 (rerun), not a FAIL. The network-only path was reasoned, not reproduced.
  - F5: case 1 now maximizes on every page (Trip detail included) and asserts the icon; case 4 adds "View details ▸" at 390px.
  - Retested against `t12`: `main` FAIL 1–5 / PASS 6; Task 12 6 of 6. Breaks: no `container-type` (FAIL 3, 812px in 622px), no Trip detail binding (FAIL 1), no scroll into view (FAIL 3); a missing build dir exits 2.
- **Code review (`/code-review` medium, 2026-11-22; 9 findings):** bringing the list back moved from the shared map's popup handlers to the Finder's `viewDetails()` (Favorites and Trip detail don't act on popup buttons, so collapsing their big map for nothing was wrong); a page that opens already maximized scrolls the phone map into view too (case 5 now checks the reload at 390px: in view, fits, Leaflet sized); `container-type: size` only under 900px and only while a map is maximized (`.app-main:has(.rt-map-layout--max)`); the switch keeps one name ("Enlarge map") with `aria-pressed`, the tooltip says what a click does, and Space toggles it too (case 2); the phone height uses `--rt-map-pad` instead of a hard-coded 32px; the Step 4 comment now names the popup button's color. Not changed: the helpers copied across the four check scripts (the loop-template work on the TODO list). Break-tested: each change fails only its own case (4; 1; 5; 2; 3 and 5). A probe of the Finder's agency dropdown at 390px opens it in the same place with the map maximized as without.

