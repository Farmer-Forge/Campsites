# Campsites Name Search Implementation Plan (Task 23)
Tier: M — new Finder UI over a data read through the search function that is already live (`20261223031558`, PR #84, hosted 2026-12-23); no step touches SQL, RLS, grants, auth, edge functions or loop scripts
> **For the loop:** `ralphloop/doloop.sh` (never `chain.sh`: merging to `main` deploys to production) works through this file one worker call per unchecked `- [ ]` step, one PR per task. Task 23 is the only task. Earlier tasks (1–22, plan "Campsite Finder V1.1") are in `ralphloop/archive/task-v1.1.md`, with their log in `ralphloop/archive/activity-v1.1.md`. Task numbers continue from there.
>
> **Spec (binding, approved by the Codex gate, round 2, 2026-12-14; amended 2026-12-20):** `docs/superpowers/specs/2026-12-13-mdc-name-search-suggestions-design.md`, Part B ("Finder: search by name"). Part A is live (Task 20); Part C (Suggestions) is not planned yet and may change after Shawn sees Part B (Shawn, 2026-12-18). The older specs listed in `ralphloop/archive/task-v1.1.md` still bind; each spec's "Changes from V1" section wins over its V1 description. Every UI step follows `docs/superpowers/style-task.md` (worker prompt rule 8).

**Goal:** Visitors find a campground by typing part of its name in a box at the top of the Finder's filter bar, and picking a result searches from that campground. It's the app half of Part B: the database half is already in production.

**Architecture:** An Angular 22 standalone SPA talking directly to Supabase (Postgres + Auth + RLS, plus six edge functions) through `@supabase/supabase-js`, with no app server. The public pages are prerendered; every other page, the Finder included, is client-only. This plan never writes SQL migrations.

**Tech Stack:** Angular 22.x (standalone, signals, `@if`/`@for`), PrimeNG 22 (Aura), Leaflet 1.9 + `@bluehalo/ngx-leaflet` 22 + markercluster, `@supabase/supabase-js` ^2.112.3, TypeScript ~6.0, `angular-eslint`, Prettier.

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
7. **Breaking Tasks 10–15, or other pages** (Tasks 16–18 and Tasks 20–23). Each Verify step reruns `header-check.mjs`, `help-check.mjs`, `saved-check.mjs`, `state-check.mjs`, `map-check.mjs` and `scroll-check.mjs`, plus `app-check.sh`.
8. **A header that says "Campsites" twice, or "Finder"** (Task 19). `seo-check` case 21 reads the header's visible words at four widths, signed out and in; `help-check` case 4 keeps Help's bold names real labels.
9. **Touching more than the task's files** (Tasks 16–23), `vercel.json` beyond Task 16's exact content, or `package.json` by hand. Each Verify step's whole-tree `git diff` must list exactly the task's files.
10. **A campground credited to the wrong source, or directions that don't direct** (Task 20). `STATE` rows come from OpenStreetMap and MDC; the credits go by row id, and an MDC row's map link must never reach a Directions button. `seo-check` case 14 requires the OpenStreetMap credit exactly where an `osm:` row is listed, case 23 the same for MDC (the seed has a User-added `STATE` row in Rhode Island that must get neither; it can't tell a hard-coded Missouri from the row rule, because MDC's data is all in Missouri), and case 24 compares every row's Directions link on all 51 state pages, plus Amidon's card in the Finder.
11. **A link nobody can find, or one that crowds the Finder** (Task 21). `seo-check` case 26 requires exactly one visible link at every second width from 320 to 1920px, on the first screen (beside "Change location" above 900px; on its own line above the map at 900px and below), with the filter bar no taller and the map at most 20px lower; case 25 requires `/campgrounds` to hold the home page's 51 links; case 27 walks to a state and back, and requires a page opened from the bottom of the last one to open at its top (`app.ts`; not for an address with a `#section`). With the map maximized above 900px the link is hidden with the rest of the results side, by design. `/campgrounds` is both a page and a folder of pages: only the Vercel preview proves how Vercel serves it (QC, by Lisa).
12. **Copy that promises the wrong thing, or a check that deletes an account** (Task 22). `seo-check` case 29 reads the confirmation's visible text exactly, and fails if anything calls `delete-account` (it presses **Cancel**); case 30 reads Help's sentence in the raw page; case 28 requires the space after both labels on all 51 state pages, raw and on screen. **And a Miles default that cuts off results it promised:** case 31 checks 250 on a first visit and after **Reset filters**, **All** after choosing it, after a reload and after a WHERE or PARK pick, and a distance kept when WHERE widens again; case 17 keeps "Open <state> in the finder" at no limit.

Task 15's review focus (Help) is in this file's history (PR #63). Task 14's review focus (saved filters) is in this file's history (PR #62). Task 11's review focus (the header) is in this file's history (PR #50).
13. **A search that fires too early, too often, or lists what it shouldn't** (Task 23). `name-search-check` case 1 requires nothing sent under 3 characters and exactly one search for "amidon" typed quickly (the 250 ms debounce); case 2 a typo still lists the place; case 3 the "no match" text, the "Suggest it →" link (to `/login` when signed out) and that a query of only generic words ("campground") lists nothing; cases 3b and 3c that the signed-out link comes back to the Finder after sign-in and the signed-in button says Suggestions aren't open yet instead of doing nothing; case 4 that a retired campground is never listed; case 10 that typing another character hides the old rows at once, so none can be picked before the new text's answer arrives. The database function already filters retired and 0,0 rows (`20261223031558`, live); the check proves the app doesn't route around it.
14. **A pick that silently loses the campground, or moves Miles** (Task 23). Picking a result searches from the campground's own location and leaves MILES FROM ME and every filter alone. If the filters leave it out of the list (its agency chip is off, WHERE leaves out its state, or PARK leaves out its park), the Finder says so and offers **Clear filters**. The test is whether the campground is in the results, not a guess from the three filters, so a campground with no state or park is covered too. `name-search-check` cases 5 to 7b: Miles unchanged, the first card, the map centred, and the message, with the list free of the campground, for an agency chip, WHERE and PARK; **Clear filters** brings it back as the first card.
15. **A dropdown that breaks the page** (Task 23). It closes on pick, Escape and blur, never stays over the list, and at 390px stays inside the screen with no sideways scroll (case 9); the rest of the Finder's checks (`seo-check` case 26 among them) keep passing with the new box in the filter bar.

---

## Task 23: Search by name in the Finder (MDC design, Part B)

> Added 2026-12-23 (Shawn, 2026-12-23: "write the Task 23 plan for the name search UI"; spec Part B, read it first). The database half is live: PR #84 (`38a8c9a`) merged and `20261223031558_campground_name_search.sql` pushed to the hosted project on 2026-12-23, so `search_campgrounds_by_name(q, max_results)` and its grant to `anon` and `authenticated` exist. Frontend only: no database or edge-function change. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production, and each merge needs Shawn's review of the preview and his go.

**Files:** Create: `src/app/features/finder/name-search.component.ts`, `src/app/features/finder/name-search.component.html`, `src/app/features/finder/name-search.component.scss`. Modify: `src/app/core/services/campgrounds.service.ts`, `src/app/features/finder/finder.component.ts`, `src/app/features/finder/finder.component.html`, `src/app/features/finder/finder.component.scss`. No other file. (`ralphloop/name-search-check.mjs` is the loop's check for this task, added by this plan's PR; never edit it.)

**Interfaces:** Consumes: `SupabaseService.session`; the RPC `search_campgrounds_by_name(q text, max_results int)`, which returns `id text, name text, agency text, state text, lat double precision, lng double precision` (at most 25 rows; nothing for a query under 3 characters after trimming or made only of generic words such as "campground"); `FinderComponent.loadNearest`, `resetFilters`, `results` and the private `requestId` (Task 6, Task 22); the shared `rt-menu`, `rt-menu-item`, `rt-input`, `rt-notice`, `rt-btn` classes. Produces: `NameMatch` and `CampgroundsService.findByName(query)` (10 rows at most); `NameSearchComponent` (`app-name-search`, outputs `picked: NameMatch` and `suggested: string`); `FinderComponent.namePicked(match)`, `hiddenPick`, `suggestRequested(name)`, `suggestNote`, and `pickLocation` now returning its promise.

**Why each piece:**
- **Nothing to extract.** The spec says "Search from here" lives only in the map's popup and the plan extracts it. Since then the popup only emits `locationPick`, and the Finder's `pickLocation` already runs `loadNearest` from that point without touching `nearMeEnabled` or `radiusMiles`. So the dropdown calls `pickLocation` too; the only change is that it returns its promise, so a pick can find out what the search returned. The popup's behavior doesn't change.
- **Hidden means "not in the results".** Whether the filters hide the pick is decided after the search, by whether its id is in `results()`. That covers the agency chip, WHERE and PARK, and also a campground with no state (a state filter drops those) or no park, without the Finder having to know each rule. The search the pick starts is the one judged: `requestId` is read right after `pickLocation` starts it, and a later search (another pick, a filter change) cancels the verdict.
- **Clear filters is the existing `resetFilters()`.** It sets every filter back, including MILES FROM ME to 250, and searches again from the same place, so the campground (0 miles away) comes back as the first card. A pick alone never changes Miles.
- **The search box lives in the filter bar** (spec), which only shows while there's a search location. Someone whose location failed with no earlier search sees the home page's manual-location panel instead and has no name box until a search has run (decision D2).
- **"Suggest it →" is there, but Suggestions aren't built** (the Codex gate ruled D1 on 2026-12-23: Part B requires the link and the sign-in round trip). Signed out, it is a link to `/login?returnUrl=/`, and the login page already returns to the Finder. Signed in, it emits `suggested` with the text that found nothing, and `FinderComponent.suggestRequested(name)` shows `Suggestions aren't open yet, so “<text>” can't be sent.` with **Dismiss**. That method is the one place Part C changes: it opens the Suggest a campground dialog, the name pre-filled, and `name-search-check` case 3c changes with it.
- **The dropdown reuses `rt-menu`.** Its own styles only open it under the box from the left edge. Rows are buttons (`mousedown` doesn't steal focus, so picking works before the box's blur closes the list); the box is a combobox with `aria-activedescendant`, ArrowUp/Down, Enter and Escape.
- **Debounce and stale answers.** 3 trimmed characters, 250 ms after the last key; every keystroke bumps a request number, so a slow answer for an older text is dropped.

- [x] **Step 1: Precondition: the stack has the search function.**
  ```bash
  psql "$DATABASE_URL" -Atc "select to_regprocedure('public.search_campgrounds_by_name(text,integer)')"
  # expect: search_campgrounds_by_name(text,integer)
  psql "$DATABASE_URL" -Atc "select count(*) from public.search_campgrounds_by_name('amidon') where id = 'mdc:8426'"
  # expect: 1 (Amidon Memorial Conservation Area, from the dev seed)
  ```
  If the first prints an empty line, or the second fails or prints 0, the stack predates `20261223031558` or the seed: write a `BLOCKED:` line (rule 6). The gate resets and reseeds; never write SQL.

- [ ] **Step 2: The data call.**
  In `src/app/core/services/campgrounds.service.ts`:

  1. Replace:

     ```ts
     const PAGE_SIZE = 1000;
     ```

     with:

     ```ts
     /** One row of the Finder's name search (`search_campgrounds_by_name`). */
     export interface NameMatch {
       id: string;
       name: string;
       agency: string;
       state: string | null;
       lat: number;
       lng: number;
     }

     const PAGE_SIZE = 1000;
     ```

  2. Replace:

     ```ts
         return data ?? [];
       }
     }
     ```

     with:

     ```ts
         return data ?? [];
       }

       /** The Finder's name search: up to 10 Searchable, non-retired campgrounds, best match first. */
       async findByName(query: string): Promise<NameMatch[]> {
         const { data, error } = await this.supabase.client.rpc('search_campgrounds_by_name', {
           q: query,
           max_results: 10,
         });
         if (error) {
           throw error;
         }
         return (data ?? []).map((row: NameMatch) => ({
           id: row.id,
           name: row.name,
           agency: row.agency,
           state: row.state ?? null,
           lat: row.lat,
           lng: row.lng,
         }));
       }
     }
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  ```

- [ ] **Step 3: The name box and its dropdown.**

  Create `src/app/features/finder/name-search.component.ts` with exactly this content:

  ```ts
  import { Component, computed, inject, OnDestroy, output, signal } from '@angular/core';
  import { FormsModule } from '@angular/forms';
  import { RouterLink } from '@angular/router';
  import { CampgroundsService, NameMatch } from '../../core/services/campgrounds.service';
  import { SupabaseService } from '../../core/services/supabase.service';

  const MIN_CHARS = 3;
  const DEBOUNCE_MS = 250;

  /** The Finder's "Find a campground by name" box and its dropdown (MDC design, Part B). */
  @Component({
    selector: 'app-name-search',
    imports: [FormsModule, RouterLink],
    templateUrl: './name-search.component.html',
    styleUrl: './name-search.component.scss',
  })
  export class NameSearchComponent implements OnDestroy {
    private readonly campgrounds = inject(CampgroundsService);
    protected readonly supabase = inject(SupabaseService);

    readonly picked = output<NameMatch>();
    /** "Suggest it" pressed by a signed-in visitor, with the text that found nothing. */
    readonly suggested = output<string>();

    protected readonly text = signal('');
    protected readonly matches = signal<NameMatch[]>([]);
    protected readonly open = signal(false);
    protected readonly searched = signal<string | null>(null);
    protected readonly failed = signal(false);
    protected readonly active = signal(-1);
    protected readonly showEmpty = computed(
      () => this.open() && !this.failed() && this.searched() !== null && this.matches().length === 0,
    );

    private timer: ReturnType<typeof setTimeout> | undefined;
    private requestId = 0;

    ngOnDestroy(): void {
      clearTimeout(this.timer);
    }

    protected onInput(value: string): void {
      this.text.set(value);
      clearTimeout(this.timer);
      const id = ++this.requestId;
      const query = value.trim();
      this.active.set(-1);
      // The rows on screen belong to the old text: drop them until this text's answer arrives.
      this.matches.set([]);
      this.searched.set(null);
      this.failed.set(false);
      this.open.set(false);
      if (query.length < MIN_CHARS) return;
      this.timer = setTimeout(() => void this.run(query, id), DEBOUNCE_MS);
    }

    private async run(query: string, id: number): Promise<void> {
      try {
        const found = await this.campgrounds.findByName(query);
        if (id !== this.requestId) return;
        this.matches.set(found);
        this.failed.set(false);
      } catch {
        if (id !== this.requestId) return;
        this.matches.set([]);
        this.failed.set(true);
      }
      this.searched.set(query);
      this.open.set(true);
    }

    protected pick(match: NameMatch): void {
      this.requestId++;
      clearTimeout(this.timer);
      this.text.set(match.name);
      this.open.set(false);
      this.active.set(-1);
      this.picked.emit(match);
    }

    protected suggest(): void {
      const name = this.searched() ?? this.text().trim();
      this.close();
      this.suggested.emit(name);
    }

    /** Closing (blur, Escape) also drops a search still on its way, so its answer can't reopen the list. */
    protected close(): void {
      clearTimeout(this.timer);
      this.requestId++;
      this.open.set(false);
      this.active.set(-1);
    }

    protected onKeydown(event: KeyboardEvent): void {
      const count = this.matches().length;
      if (event.key === 'Escape') {
        this.close();
      } else if (event.key === 'ArrowDown' && count > 0) {
        event.preventDefault();
        this.open.set(true);
        this.active.set((this.active() + 1) % count);
      } else if (event.key === 'ArrowUp' && count > 0) {
        event.preventDefault();
        this.active.set((this.active() - 1 + count) % count);
      } else if (event.key === 'Enter' && this.open() && this.active() >= 0) {
        event.preventDefault();
        this.pick(this.matches()[this.active()]);
      }
    }

    protected detail(match: NameMatch): string {
      return match.state ? `${match.agency} · ${match.state}` : match.agency;
    }
  }
  ```

  Create `src/app/features/finder/name-search.component.html` with exactly this content:

  ```html
  <div class="name-search">
    <input
      class="rt-input name-input"
      type="text"
      name="campgroundName"
      role="combobox"
      autocomplete="off"
      placeholder="Find a campground by name"
      aria-label="Find a campground by name"
      aria-autocomplete="list"
      aria-controls="name-search-list"
      [attr.aria-expanded]="open()"
      [attr.aria-activedescendant]="active() >= 0 ? 'name-search-option-' + active() : null"
      [ngModel]="text()"
      (ngModelChange)="onInput($event)"
      (keydown)="onKeydown($event)"
      (blur)="close()"
    />
    @if (open() && matches().length > 0) {
      <div id="name-search-list" class="rt-menu name-menu" role="listbox" aria-label="Campgrounds matching your search">
        @for (match of matches(); track match.id; let i = $index) {
          <button
            type="button"
            class="rt-menu-item name-option"
            role="option"
            [id]="'name-search-option-' + i"
            [attr.data-id]="match.id"
            [attr.aria-selected]="i === active()"
            [class.is-active]="i === active()"
            (mousedown)="$event.preventDefault()"
            (click)="pick(match)"
          >
            <span class="name-option-name">{{ match.name }}</span>
            <span class="name-option-detail">{{ detail(match) }}</span>
          </button>
        }
      </div>
    }
    @if (showEmpty()) {
      <div class="rt-menu name-menu name-empty" role="status">
        <p>No campgrounds match “{{ searched() }}”.</p>
        <p class="name-suggest">
          Know a place we're missing?
          @if (supabase.session()) {
            <button type="button" class="rt-text-btn rt-text-btn--teal" (mousedown)="$event.preventDefault()" (click)="suggest()">
              Suggest it →
            </button>
          } @else {
            <a
              class="rt-text-btn rt-text-btn--teal"
              routerLink="/login"
              [queryParams]="{ returnUrl: '/' }"
              (mousedown)="$event.preventDefault()"
            >
              Suggest it →
            </a>
          }
        </p>
      </div>
    }
    @if (open() && failed()) {
      <div class="rt-menu name-menu name-empty" role="alert">
        <p class="rt-error">Couldn't search right now. Try again.</p>
      </div>
    }
  </div>
  ```

  Create `src/app/features/finder/name-search.component.scss` with exactly this content:

  ```scss
  .name-search {
    position: relative;
    width: 280px;
    max-width: 100%;
  }

  .name-input {
    width: 100%;
  }

  /* The shared menu opens under the box, from its left edge. */
  .name-menu {
    left: 0;
    right: auto;
    width: 100%;
    min-width: 0;
    max-width: none;
  }

  .name-option {
    display: flex;
    flex-direction: column;
    gap: 2px;
    width: 100%;
    flex: none;

    &.is-active {
      background: color-mix(in srgb, var(--rt-cream), var(--rt-ink) 8%);
    }
  }

  .name-option-name {
    font-weight: 700;
  }

  .name-option-detail {
    font-size: 13px;
  }

  .name-empty p {
    margin: 0;
    padding: 8px 10px;
    font-size: 15px;
  }
  ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  ```

- [ ] **Step 4: The Finder uses it.**
  In `src/app/features/finder/finder.component.ts`:

  1. Replace:

     ```ts
     import { CampgroundsService, Coordinates } from
     ```

     with:

     ```ts
     import { CampgroundsService, Coordinates, NameMatch } from
     ```

  2. Replace:

     ```ts
     import { HomeIntroComponent } from './home-intro.component';
     ```

     with:

     ```ts
     import { HomeIntroComponent } from './home-intro.component';
     import { NameSearchComponent } from './name-search.component';
     ```

  3. Replace:

     ```ts
         HomeIntroComponent,
       ],
     ```

     with:

     ```ts
         HomeIntroComponent,
         NameSearchComponent,
       ],
     ```

  4. Replace:

     ```ts
       protected readonly locationBlocked = signal(false);
     ```

     with:

     ```ts
       /** The name of a campground the person picked by name that their filters leave out of the list. */
       protected readonly hiddenPick = signal<string | null>(null);
       /** The text a signed-in visitor tried to suggest; Part C opens its dialog here instead. */
       protected readonly suggestNote = signal<string | null>(null);
       protected readonly locationBlocked = signal(false);
     ```

  5. Replace:

     ```ts
         this.pageError.set(null);
         this.locationDenied.set(false);
     ```

     with:

     ```ts
         this.pageError.set(null);
         this.hiddenPick.set(null);
         this.suggestNote.set(null);
         this.locationDenied.set(false);
     ```

  6. Replace:

     ```ts
       protected pickLocation(coords: Coordinates): void {
         this.manualOpen.set(false);
         void this.loadNearest(coords);
       }
     ```

     with:

     ```ts
       protected pickLocation(coords: Coordinates): Promise<void> {
         this.manualOpen.set(false);
         return this.loadNearest(coords);
       }

       /**
        * A campground picked from the name search: "Search from here" at its location. MILES FROM ME and the
        * filters stay as they are. If the search leaves the campground out (its agency, state or park is
        * filtered out), say so, with a way to clear the filters, instead of leaving it out silently.
        */
       protected async namePicked(match: NameMatch): Promise<void> {
         const search = this.pickLocation({ lat: match.lat, lng: match.lng });
         const id = this.requestId;
         await search;
         if (id !== this.requestId || this.pageError()) return;
         if (!this.results().some((c) => c.id === match.id)) {
           this.hiddenPick.set(match.name);
         }
       }

       /**
        * "Suggest it" from the name search's no-match state, for a signed-in visitor (a signed-out one goes
        * through /login and comes back to the Finder). Suggestions (Part C) don't exist yet, so this says so;
        * Part C replaces the body with the Suggest a campground dialog, the name pre-filled.
        */
       protected suggestRequested(name: string): void {
         this.suggestNote.set(name);
       }
     ```

  In `src/app/features/finder/finder.component.html`:

  1. Replace:

     ```html
     @if (!pageError()) {
       <div class="filter-bar">
         <div class="filter-group">
           <span class="rt-label">AGENCY</span>
     ```

     with:

     ```html
     @if (!pageError()) {
       <div class="filter-bar">
         <div class="filter-group">
           <app-name-search (picked)="namePicked($event)" (suggested)="suggestRequested($event)" />
         </div>

         <div class="filter-group">
           <span class="rt-label">AGENCY</span>
     ```

  2. Replace:

     ```html
         </div>
       </div>
     }

     @if (pageError(); as error) {
     ```

     with:

     ```html
         </div>
       </div>
       @if (hiddenPick(); as name) {
         <div class="pick-hidden" role="status">
           <p class="rt-notice">“{{ name }}” is hidden by your filters.</p>
           <button type="button" class="rt-btn rt-btn--sm" (click)="resetFilters()">Clear filters</button>
         </div>
       }
       @if (suggestNote(); as name) {
         <div class="pick-hidden" role="status">
           <p class="rt-notice">Suggestions aren't open yet, so “{{ name }}” can't be sent.</p>
           <button type="button" class="rt-text-btn rt-text-btn--teal" (click)="suggestNote.set(null)">Dismiss</button>
         </div>
       }
     }

     @if (pageError(); as error) {
     ```

  In `src/app/features/finder/finder.component.scss`:

  1. Replace:

     ```scss
     .filter-group {
     ```

     with:

     ```scss
     .pick-hidden {
       flex: none;
       display: flex;
       align-items: center;
       flex-wrap: wrap;
       gap: 8px 16px;
       padding: 8px 32px;
       border-bottom: 2px dashed var(--rt-ink);

       p {
         margin: 0;
       }
     }

     .filter-group {
     ```

- [ ] **Step 5: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 55 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM" twice; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/name-search-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: 14 lines starting PASS (1, 2, 3, 3b, 3c, 4 to 6, 7, 7b, 8 to 11), then "NAME SEARCH CHECK PASSED: all 14.", then "exit 0" (on "exit 2", run it once more)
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
  # expect exactly these 7 lines:
  #   src/app/core/services/campgrounds.service.ts
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.scss
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/finder/name-search.component.html
  #   src/app/features/finder/name-search.component.scss
  #   src/app/features/finder/name-search.component.ts
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  grep -nE '#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(' src/app/features/finder/name-search.component.scss src/app/features/finder/finder.component.scss
  # expect: nothing (style-task.md self-check: colors only through var(--rt-…))
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the spec's Part B ("Finder: search by name") and run `style-task.md`'s self-check.

- [ ] **Step 6: Commit.** `git commit -m "Task 23: search the Finder by name (MDC design, Part B)"`

**QC (for Shawn, in the browser; the Vercel preview shows production's data):**
- Open the Finder. The first thing in the filter bar is a box: "Find a campground by name".
- Type "amidon": after a moment a list drops down with **Amidon Memorial Conservation Area** and "STATE · MO". Type fewer than 3 letters: nothing appears.
- Pick it: the map moves to Amidon, it is the first card in the list, and MILES FROM ME stays as it was.
- Turn the **STATE** chip off and pick Amidon again: a notice says it is hidden by your filters, with **Clear filters**. Press it: the chip comes back on and Amidon is first.
- Type something nonsense, like "zzzz": the list says `No campgrounds match “zzzz”.` and "Know a place we're missing? Suggest it →". Signed out, that goes to Sign In and comes back to the Finder. Signed in, it says Suggestions aren't open yet (Part C is the dialog), with Dismiss.
- Try the keyboard (↓, Enter, Esc) and a phone-width window: the list stays on screen.

---

## Out of Scope (this plan)

- Task 23 leaves out: everything in Part C (the Suggest a campground dialog and its database, the moderation queue, My suggestions, the map's "Suggest a campground here"); a Help page change; a name box when the first location fails (the home page's manual panel); a campground page (picking a result only searches from it); searching retired rows (the admin page's `searchByName` still does, on purpose); changing the typo threshold or the 10-row limit; and every database, edge-function and loop-script change (the migration is live, PR #84).
- Everything the archived plan leaves out stays out: V1.1's own Supabase project and Vercel site, unit and end-to-end tests, V1.2 ideas (`ralphloop/archive/task-v1.1.md`, "Out of Scope").

---

## Self-Review Notes

Task 23 (Lisa, 2026-12-23; ralph-architect, Tier M; decisions in `docs/superpowers/reviews/2026-12-23-task23-architect-decisions.md`):
- **The plan's own text was built and judged.** A script read Step 3's three files out of this file with `plan-byte-check.py --extract-to` and applied Step 2 and Step 4's 11 replacements to `main` `38a8c9a`; each old text occurred exactly once, and the result is identical to the tree tested on a throwaway stack on Ralph (`csnsscratch`, ports 5534x, torn down after). Hashes (sha256, first 12): `campgrounds.service.ts` 8023180d2229; `finder.component.ts` 9966bc6c1592; `finder.component.html` ff272fad50d1; `finder.component.scss` a66d1e415514; `name-search.component.ts` 454573d8074e; `.html` da23fb01c726; `.scss` c744f38e2fcf. `ralphloop/name-search-check.mjs` 42abc0d18bd8.
- **Green on that tree:** the Step 1 precondition; lint clean; "Prerendered 55 static routes."; `name-search-check` 14 of 14; `seo-check 22` 31 of 31 (its first run ended `exit 2` on one `net::ERR_NETWORK_CHANGED`, and the second passed, as Step 5 says); help 7, header 7, saved 7, state 8, map 6, scroll 5; `app-check.sh` passes (16 page loads). So the new box in the filter bar breaks no layout case (`seo-check` case 26 included).
- **Eleven break-tests, each change alone on the green tree, each failing only the cases named:** no hidden message → 6, 7, 7b; Miles turned to All when a name is picked → 5 and 6; no debounce → 1; two characters enough → 1; the dropdown left open after a pick → 5; the old rows kept (ArrowDown brings them back) → 10; blur not cancelling a search on its way → 10; no `returnUrl` on the sign-in link → 3b; `suggestRequested` doing nothing → 3c; the signed-in button not wired → 3c. (The first old-rows version, which only closed the list, failed 10 too, and round 2 showed ArrowDown got round it; the final code drops the rows.)
- **Not break-tested (so named):** the keyboard case (8), the 390px case (9) and the typo, no-match and retired cases (2 to 4) passed on the green tree and were not each broken.
- **Faults found in the check, not the code:** the Finder's list is empty at 250 miles from Minneapolis (the seed's campgrounds are in the Ozarks and Rhode Island), so "a card is drawn" can't be a wait condition; the waits after typing returned while the debounce was still running, so they now wait for the search request; the "hidden" message joins the notice and the button with no space; reading Leaflet's map on the login page throws (its map is gone), so the reader catches that; the no-match text and the notice are compared by their own paragraph. And in the plan: Step 1 expected 1 row for `search_campgrounds_by_name('amidon')`, but the seed returns 2 (a second name is close enough), so it now counts Amidon's own id.
- **The Codex gate on this plan** (round 1, `CHANGES REQUESTED`, one Med): it ruled D1 against the draft, so the "no match" state now offers "Suggest it →", with the signed-out visit to `/login` and back (cases 3, 3b, 3c) and a notice for the signed-in press that Suggestions aren't open yet (D10). Round 2 follows this commit.
- **Plan-adversary, Codex, 2 rounds** (Tier M's limit): round 1 (`docs/superpowers/reviews/2026-12-23-plan-adversary-r1.md`): 1 High, 1 Med. F1 (a second `*/` in the `namePicked` replacement) is wrong: the text has exactly one (`awk '/A campground picked from the name search/{f=1} f&&/\*\//{c++} /protected async namePicked/{print c; exit}' ralphloop/task.md` prints 1), and the same text built and passed on the stack. F2 (old rows pickable while a new query debounces) was real and fixed. Round 2 (`…-plan-adversary-r2.md`): 0 High, 3 Med: F1, ArrowDown reopening the old rows, and F2, a late answer opening the list after blur, were real and are fixed (old rows dropped in `onInput`; `close()` cancels the timer and bumps the request number; check case 10 covers both). F3, no "Suggest it" link, is D1 (a Must answer) for the gate.
- **No SQL in this plan,** so `adversary-sql-check.sh` wasn't needed; the function was tested with the DB PR (#84: pgTAP 22 tests, a break test, 180 ms on 10,000 rows).
