# Campsites Suggestions Implementation Plan (Task 24)
Tier: M — new pages and Finder UI over database functions that are already live (`20261226231100`, PR #88, hosted 2026-12-26); no step touches SQL, RLS, grants, edge functions, loop scripts or `vercel.json`. The new route guard only picks which page opens: the database refuses non-moderators by itself.
> **For the loop:** `ralphloop/doloop.sh` (never `chain.sh`: merging to `main` deploys to production) works through this file one worker call per unchecked `- [ ]` step, one PR per task. Task 24 is the only task. Earlier tasks are in `ralphloop/archive/` (1–22: `task-v1.1.md`; 23: `task-2026-12-25.md`), with their logs beside them. Task numbers continue from there.
>
> **Spec (binding, approved by the Codex gate, 2026-12-14; amended 2026-12-20):** `docs/superpowers/specs/2026-12-13-mdc-name-search-suggestions-design.md`, Part C ("Suggestions"), and `docs/superpowers/specs/2026-10-24-app-shell-design.md`, change #10. Terms: `CONTEXT.md` (Suggestion, Moderator, User-added campground) and `docs/adr/0005-suggestions-become-their-own-source.md`. The older specs listed in `ralphloop/archive/task-v1.1.md` still bind; each spec's "Changes from V1" section wins over its V1 description. Every UI step follows `docs/superpowers/style-task.md` (worker prompt rule 8).

**Goal:** A signed-in visitor suggests a campground Campsites doesn't have and follows it on their account page. A Moderator approves it (fixing it up first if needed) or rejects it with a note, and an approved one is a campground like any other.

**Architecture:** An Angular 22 standalone SPA talking directly to Supabase (Postgres + Auth + RLS, plus edge functions) through `@supabase/supabase-js`, with no app server. The public pages are prerendered; every other page is client-only. This plan never writes SQL migrations.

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
  | `moderator@campsites.test` | `campsites-moderator` | a moderator who isn't an admin (Task 24) |
- Reach the database only with `psql "$DATABASE_URL"`, for reads. One exception: `ralphloop/suggest-check.mjs` (Task 24) writes to the local database by itself: rows named "Zzcheck…", which it removes, and the dev moderator's suspended flag, which it puts back. Run it as given; never write rows yourself.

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
7. **Breaking Tasks 10–15, or other pages** (Tasks 16–18 and Tasks 20–24). Each Verify step reruns `header-check.mjs`, `help-check.mjs`, `saved-check.mjs`, `state-check.mjs`, `map-check.mjs` and `scroll-check.mjs`, plus `app-check.sh`.
8. **A header that says "Campsites" twice, or "Finder"** (Task 19). `seo-check` case 21 reads the header's visible words at four widths, signed out and in; `help-check` case 4 keeps Help's bold names real labels.
9. **Touching more than the task's files** (Tasks 16–24), `vercel.json` beyond Task 16's exact content, or `package.json` by hand. Each Verify step's whole-tree `git diff` must list exactly the task's files.
10. **A campground credited to the wrong source, or directions that don't direct** (Task 20). `STATE` rows come from OpenStreetMap and MDC; the credits go by row id, and an MDC row's map link must never reach a Directions button. `seo-check` case 14 requires the OpenStreetMap credit exactly where an `osm:` row is listed, case 23 the same for MDC (the seed has a User-added `STATE` row in Rhode Island that must get neither; it can't tell a hard-coded Missouri from the row rule, because MDC's data is all in Missouri), and case 24 compares every row's Directions link on all 51 state pages, plus Amidon's card in the Finder.
11. **A link nobody can find, or one that crowds the Finder** (Task 21). `seo-check` case 26 requires exactly one visible link at every second width from 320 to 1920px, on the first screen (beside "Change location" above 900px; on its own line above the map at 900px and below), with the filter bar no taller and the map at most 20px lower; case 25 requires `/campgrounds` to hold the home page's 51 links; case 27 walks to a state and back, and requires a page opened from the bottom of the last one to open at its top (`app.ts`; not for an address with a `#section`). With the map maximized above 900px the link is hidden with the rest of the results side, by design. `/campgrounds` is both a page and a folder of pages: only the Vercel preview proves how Vercel serves it (QC, by Lisa).
12. **Copy that promises the wrong thing, or a check that deletes an account** (Task 22). `seo-check` case 29 reads the confirmation's visible text exactly, and fails if anything calls `delete-account` (it presses **Cancel**); case 30 reads Help's sentence in the raw page; case 28 requires the space after both labels on all 51 state pages, raw and on screen. **And a Miles default that cuts off results it promised:** case 31 checks 250 on a first visit and after **Reset filters**, **All** after choosing it, after a reload and after a WHERE or PARK pick, and a distance kept when WHERE widens again; case 17 keeps "Open <state> in the finder" at no limit.

Task 15's review focus (Help) is in this file's history (PR #63). Task 14's review focus (saved filters) is in this file's history (PR #62). Task 11's review focus (the header) is in this file's history (PR #50).
13. **A search that fires too early, too often, or lists what it shouldn't** (Task 23). `name-search-check` case 1 requires nothing sent under 3 characters and exactly one search for "amidon" typed quickly (the 250 ms debounce); case 2 a typo still lists the place; case 3 the "no match" text, the "Suggest it →" link (to `/login` when signed out) and that a query of only generic words ("campground") lists nothing; cases 3b and 3c that the signed-out link comes back to the Finder after sign-in and the signed-in button opens the Suggest a campground dialog (Task 24); case 4 that a retired campground is never listed; case 10 that typing another character hides the old rows at once, so none can be picked before the new text's answer arrives. The database function already filters retired and 0,0 rows (`20261223031558`, live); the check proves the app doesn't route around it.
14. **A pick that silently loses the campground, or moves Miles** (Task 23). Picking a result searches from the campground's own location and leaves MILES FROM ME and every filter alone. If the filters leave it out of the list (its agency chip is off, WHERE leaves out its state, or PARK leaves out its park), the Finder says so and offers **Clear filters**. The test is whether the campground is in the results, not a guess from the three filters, so a campground with no state or park is covered too. `name-search-check` cases 5 to 7b: Miles unchanged, the first card, the map centred, and the message, with the list free of the campground, for an agency chip, WHERE and PARK; **Clear filters** brings it back as the first card.
15. **A dropdown that breaks the page** (Task 23). It closes on pick, Escape and blur, never stays over the list, and at 390px stays inside the screen with no sideways scroll (case 9); the rest of the Finder's checks (`seo-check` case 26 among them) keep passing with the new box in the filter bar.
16. **Someone who isn't a Moderator in the queue** (Task 24). `/moderation` opens only when `is_moderator()` says yes, so a suspended moderator is turned away even though their profile still says "moderator". The functions refuse them anyway. `suggest-check` case 4: signed out, a camper, a suspended moderator, the moderator, the admin. Case 5: no email anywhere in the queue's page.
17. **Text a stranger typed, drawn as HTML** (Task 24). Feed descriptions are HTML; a User-added campground's is what a person typed. `suggest-check` case 10 sends notes with a tag in them and requires the card to show the tag as text. The pin map's tooltips take an element with `textContent`, never a string.
18. **A place nobody can suggest** (Task 24). The name search forgives typos, so 10 of 10 ordinary missing names tried still listed something similar. "Suggest it" is therefore offered under the results too, and must be on the screen without scrolling, as must the dialog's Send button on a 620px-tall screen (case 1).
19. **A refusal that loses what was typed, or isn't in words** (Task 24). The database's own sentences are shown as they are; a refusal keeps the dialog or the panel open with its text (cases 1, 6 and 7). Anything not written for people ("permission denied for function …", a network failure) becomes the fallback sentence.
20. **Two Moderators on one Suggestion** (Task 24). The second one is told it was already reviewed and the queue loads again (case 8).
21. **An existing page that changes** (Task 24). The header stays one row for the admin at 1100px (`header-check` case 7: its Moderation pill hides between 640px and 1210px, and the Admin page has the link); the Finder's first search, `?state` and saved tab still work (`seo-check`, `saved-check`, `state-check`).

---

## Task 24: Suggest a campground, and the moderation queue (MDC design, Part C)

> Added 2026-12-27 (Shawn: "plan the Suggestions UI task"; spec Part C, read it first). The database half is live: PR #88 (`d2852a3`), pushed to the hosted project 2026-12-26. Frontend only. **Run this task with `doloop.sh` only, never `chain.sh`:** merging to `main` deploys to production, and each merge needs Shawn's review of the preview and his go.

**Files:** Create: `src/app/core/models/suggestion.model.ts`, `src/app/core/services/suggestions.service.ts`, `src/app/core/guards/moderator.guard.ts`, `src/app/shared/ui/pin-map/pin-map.component.ts`, `src/app/features/finder/suggest-dialog.component.ts`, `src/app/features/finder/suggest-dialog.component.html`, `src/app/features/account/my-suggestions.component.ts`, `src/app/features/moderation/review-panel.component.ts`, `src/app/features/moderation/review-panel.component.html`, `src/app/features/moderation/moderation.component.ts`, `src/app/features/moderation/moderation.component.html`. Modify: `src/styles.scss`, `docs/superpowers/Design.md`, `src/app/shared/ui/campground-map/campground-map.component.ts`, `src/app/features/finder/name-search.component.ts`, `src/app/features/finder/name-search.component.html`, `src/app/features/finder/name-search.component.scss`, `src/app/features/finder/finder.component.ts`, `src/app/features/finder/finder.component.html`, `src/app/features/account/account.component.ts`, `src/app/features/account/account.component.html`, `src/app/shared/ui/campground-detail-panel/campground-detail-panel.component.ts`, `src/app/features/state/state-page.component.html`, `src/app/app.routes.ts`, `src/app/app.html`, `src/app/app.scss`, `src/app/features/admin/admin.component.ts`, `src/app/features/admin/admin.component.html`, `src/app/features/help/help.component.ts`, `src/app/features/help/help.component.html`. No other file. (This plan's PR already added what the loop may not write: `ralphloop/suggest-check.mjs`, `ralphloop/seed-suggestions.sql`, the `/moderation` route in `vercel.json`, and the changes to `help-check`, `name-search-check` and `seo-check`. Never edit them.)

**Interfaces:** Consumes: `SupabaseService.session`, `.ready` and `.client`; `UserService.profile`; `CampgroundsService.getByIds`; `FinderComponent.namePicked`, `loadNearest`, `searchLocation`; the functions `is_moderator() → boolean`, `suggest_campground(name, lat, lng, website, notes) → uuid`, `my_campground_suggestions()`, `moderation_queue(status_filter)` (null means every status; 100 rows at most), `approve_campground_suggestion(suggestion_id, name, lat, lng, agency, website, description) → text`, `reject_campground_suggestion(suggestion_id, review_note)`. Produces: `SuggestionsService`, `suggestionError`, `isStaleReview`, `moderatorGuard`, `PinMapComponent` (`app-pin-map`), `SuggestDialogComponent` (`app-suggest-dialog`), `MySuggestionsComponent`, `ModerationComponent` at `/moderation`, `CampgroundMapComponent.suggestPick`, the Finder's `?campground=<id>`, and the classes `rt-form`, `rt-field`, `rt-field-row`, `rt-help`, `rt-dialog`, `rt-dialog-actions`.

**Why each piece:**
- **The app doesn't repeat the database's checks.** `suggest_campground` and the review functions check every value and raise a sentence written for people, so the forms send what was typed and show the answer.
- **A native `<dialog>`** opened with `showModal()` gives the focus trap, Escape and the layer above the map without a new PrimeNG component. The Finder draws it inside `@defer`, because it holds a Leaflet map, and Leaflet can't load while the Finder is prerendered.
- **"See it in the finder" is `/?campground=<id>`.** It goes through `namePicked`, so filters that hide the campground say so, exactly as for a picked name.
- **An empty description means none.** `approve_campground_suggestion` reads a null description as "use the notes", so the panel starts with the notes in the box and always sends the box's text.
- **`user:` ids decide how a campground is shown** (plain-text description, "Visit website"), the same way `mdc:` ids already decide the Directions link.

- [x] **Step 1: Precondition: the stack has Suggestions and the dev seed's rows.**
  ```bash
  psql "$DATABASE_URL" -Atc "select to_regprocedure('public.moderation_queue(text)')"
  # expect: moderation_queue(text)
  psql "$DATABASE_URL" -Atc "select status from public.campground_suggestions where id::text like '5a3b1e00-%' order by status collate \"C\""
  # expect: two lines, "pending" then "rejected"
  psql "$DATABASE_URL" -Atc "select u.role from public.users u join auth.users a on a.id = u.id where a.email = 'moderator@campsites.test' and not u.suspended"
  # expect: moderator
  grep -cF 'admin|moderation|login' vercel.json
  # expect: 1
  ```
  If any of them prints something else, the stack predates `20261226231100` or the seed: write a `BLOCKED:` line (rule 6). The gate resets and reseeds; never write SQL.

- [x] **Step 2: The data: the Suggestion model, its service and the Moderators' guard.**

  Create `src/app/core/models/suggestion.model.ts` with exactly this content:

  ```ts
  export type SuggestionStatus = 'pending' | 'approved' | 'rejected';

  /** A signed-in user's request to add a Campground (CONTEXT.md, Suggestion). */
  export interface Suggestion {
    id: string;
    name: string;
    lat: number;
    lng: number;
    website: string | null;
    notes: string | null;
    status: SuggestionStatus;
    reviewNote: string | null;
    /** The Campground it became; null until it's approved, or if that Campground was removed since. */
    campgroundId: string | null;
    createdAt: string;
  }

  /** A campground already in Campsites that a Suggestion may repeat: close by, or alike by name. */
  export interface DuplicateHint {
    id: string;
    name: string;
    agency: string;
    state: string | null;
    lat: number;
    lng: number;
    distanceMeters: number;
    similarity: number;
  }

  /** A Suggestion as a Moderator sees it. */
  export interface QueuedSuggestion extends Suggestion {
    /** Null when the sender's account is gone. */
    senderName: string | null;
    hints: DuplicateHint[];
  }

  export interface SuggestionInput {
    name: string;
    lat: number | null;
    lng: number | null;
    website: string;
    notes: string;
  }

  export interface ApprovalInput {
    name: string;
    lat: number | null;
    lng: number | null;
    agency: string | null;
    website: string;
    description: string;
  }

  /** The words people see for each status. */
  export const STATUS_LABELS: Record<SuggestionStatus, string> = {
    pending: 'Pending',
    approved: 'Added',
    rejected: 'Not added',
  };
  ```

  Create `src/app/core/services/suggestions.service.ts` with exactly this content:

  ```ts
  import { inject, Injectable } from '@angular/core';
  import {
    ApprovalInput,
    DuplicateHint,
    QueuedSuggestion,
    Suggestion,
    SuggestionInput,
    SuggestionStatus,
  } from '../models/suggestion.model';
  import { SupabaseService } from './supabase.service';

  /* eslint-disable @typescript-eslint/no-explicit-any */
  function toSuggestion(row: any): Suggestion {
    return {
      id: row.id,
      name: row.name,
      lat: row.lat,
      lng: row.lng,
      website: row.website ?? null,
      notes: row.notes ?? null,
      status: row.status,
      reviewNote: row.review_note ?? null,
      campgroundId: row.campground_id ?? null,
      createdAt: row.created_at,
    };
  }

  function toHint(hint: any): DuplicateHint {
    return {
      id: hint.id,
      name: hint.name,
      agency: hint.agency,
      state: hint.state ?? null,
      lat: hint.lat,
      lng: hint.lng,
      distanceMeters: hint.distance_m,
      similarity: hint.similarity,
    };
  }
  /* eslint-enable @typescript-eslint/no-explicit-any */

  /** The codes the Suggestion functions raise with a sentence written for people. */
  const PLAIN_CODES = ['22023', '42501', 'P0001', 'P0002'];

  /** The function's own sentence when it wrote one for people; otherwise the fallback. */
  export function suggestionError(err: unknown, fallback: string): string {
    const e = (err ?? {}) as { code?: string; message?: string };
    // Postgres's own 42501 ("permission denied for function …", an expired sign-in) isn't written for people.
    const plain = PLAIN_CODES.includes(e.code ?? '') && !e.message?.startsWith('permission denied');
    return plain && e.message ? e.message : fallback;
  }

  /** True when someone else reviewed the Suggestion first, or it's gone: the queue on screen is out of date. */
  export function isStaleReview(err: unknown): boolean {
    return ['P0001', 'P0002'].includes((err as { code?: string } | null)?.code ?? '');
  }

  /** Suggest a campground, and the Moderators' queue (MDC design, Part C). Every write is a database function. */
  @Injectable({ providedIn: 'root' })
  export class SuggestionsService {
    private readonly supabase = inject(SupabaseService);

    /** Is the signed-in user a Moderator? False when it can't be found out. */
    async isModerator(): Promise<boolean> {
      const { data, error } = await this.supabase.client.rpc('is_moderator');
      return !error && data === true;
    }

    async suggest(input: SuggestionInput): Promise<void> {
      const { error } = await this.supabase.client.rpc('suggest_campground', input);
      if (error) throw error;
    }

    /** The signed-in user's own Suggestions, newest first. */
    async mine(): Promise<Suggestion[]> {
      const { data, error } = await this.supabase.client.rpc('my_campground_suggestions');
      if (error) throw error;
      return (data ?? []).map(toSuggestion);
    }

    /** Up to 100 Suggestions with one status, or with any (null). Moderators only. */
    async queue(status: SuggestionStatus | null): Promise<QueuedSuggestion[]> {
      const { data, error } = await this.supabase.client.rpc('moderation_queue', { status_filter: status });
      if (error) throw error;
      /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
      return (data ?? []).map((row: any) => ({
        ...toSuggestion(row),
        senderName: row.sender_name ?? null,
        hints: (row.duplicate_hints ?? []).map(toHint),
      }));
    }

    async approve(id: string, input: ApprovalInput): Promise<void> {
      const { error } = await this.supabase.client.rpc('approve_campground_suggestion', { suggestion_id: id, ...input });
      if (error) throw error;
    }

    async reject(id: string, note: string): Promise<void> {
      const { error } = await this.supabase.client.rpc('reject_campground_suggestion', {
        suggestion_id: id,
        review_note: note,
      });
      if (error) throw error;
    }
  }
  ```

  Create `src/app/core/guards/moderator.guard.ts` with exactly this content:

  ```ts
  import { inject } from '@angular/core';
  import { CanActivateFn, Router } from '@angular/router';
  import { SuggestionsService } from '../services/suggestions.service';
  import { SupabaseService } from '../services/supabase.service';

  /** Moderators only. The database decides (`is_moderator()`), so a suspended one is turned away too. */
  export const moderatorGuard: CanActivateFn = async (_route, state) => {
    const supabase = inject(SupabaseService);
    const suggestions = inject(SuggestionsService);
    const router = inject(Router);
    await supabase.ready;
    if (!supabase.session()) {
      return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    }
    return (await suggestions.isModerator()) ? true : router.parseUrl('/');
  };
  ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 3: Shared pieces: form and dialog styles, and the pin map.**

  In `src/styles.scss`:

  1. Replace:

     ```scss
     select.rt-input {
       font-size: 14px;
       font-weight: 600;
     }
     ```

     with:

     ```scss
     textarea.rt-input {
       resize: vertical;
     }

     select.rt-input {
       font-size: 14px;
       font-weight: 600;
     }
     ```

  2. Replace:

     ```scss
     .rt-dashed-panel {
       display: flex;
       flex-direction: column;
       gap: 10px;
       padding: 14px;
       border: 2px dashed var(--rt-ink);
       border-radius: 14px;
       background: var(--rt-cream);
     }
     ```

     with:

     ```scss
     .rt-dashed-panel {
       display: flex;
       flex-direction: column;
       gap: 10px;
       padding: 14px;
       border: 2px dashed var(--rt-ink);
       border-radius: 14px;
       background: var(--rt-cream);
     }

     /* ---------- Forms and dialogs (Suggest a campground, Moderation) ---------- */

     .rt-form {
       display: flex;
       flex-direction: column;
       gap: 12px;
     }

     /* A label with its input under it. */
     .rt-field {
       display: flex;
       flex-direction: column;
       gap: 4px;
       min-width: 0;
     }

     /* Fields side by side; they wrap when there's no room. */
     .rt-field-row {
       display: flex;
       flex-wrap: wrap;
       gap: 12px;

       .rt-field {
         flex: 1 1 140px;
       }
     }

     .rt-help {
       margin: 0;
       font-size: 14px;
     }

     /* On a native <dialog>, opened with showModal(). */
     .rt-dialog {
       width: min(560px, calc(100vw - 32px));
       max-height: calc(100dvh - 32px);
       box-sizing: border-box;
       padding: 20px 24px;
       border: 3px solid var(--rt-ink);
       border-radius: 16px;
       background: var(--rt-card);
       color: var(--rt-ink);
       box-shadow: 5px 5px 0 var(--rt-ink);
       overflow-y: auto;

       &::backdrop {
         background: color-mix(in srgb, var(--rt-ink) 60%, transparent);
       }

       > .rt-heading {
         margin-bottom: 12px;
       }

       /* On a short screen the form scrolls under its buttons (20px is the dialog's own padding). */
       .rt-dialog-actions {
         position: sticky;
         bottom: -20px;
         z-index: 1;
         margin-bottom: -20px;
         padding: 8px 0 20px;
         background: var(--rt-card);
       }
     }

     .rt-dialog-actions {
       display: flex;
       flex-wrap: wrap;
       justify-content: flex-end;
       gap: 8px;
     }
     ```

  In `docs/superpowers/Design.md`:

  1. Replace:

     ```md
     | Tag | `rt-tag` | `--teal` (agency), `--outline` (park code) |
     ```

     with:

     ```md
     | Form | `rt-form` + `rt-field` (+ `rt-field-row`) | a column of labelled inputs: each `rt-field` is a `<label>` with an `rt-label` over an `rt-input` (`textarea.rt-input` too); `rt-field-row` puts fields side by side and wraps (Suggest a campground, Moderation) |
     | Small help line | `rt-help` | 14px, no margin |
     | Dialog | `rt-dialog` + `rt-dialog-actions` | on a native `<dialog>` opened with `showModal()`: page-card shape, at most 560px wide, scrolls inside itself; the actions sit right-aligned at the end, always in view (Suggest a campground) |
     | Tag | `rt-tag` | `--teal` (agency), `--outline` (park code) |
     ```

  2. Replace:

     ```md
     **PrimeNG:** only `p-multiselect` (the Finder filters), `p-select` (the admin role) and `p-autocomplete` (the admin campground search). They're restyled globally in `styles.scss`; don't restyle them per page.
     ```

     with:

     ```md
     **PrimeNG:** only `p-multiselect` (the Finder filters), `p-select` (the admin role, Moderation's filter and agency) and `p-autocomplete` (the admin campground search). They're restyled globally in `styles.scss`; don't restyle them per page.
     ```

  3. Replace:

     ```md
     | `app-favorite-toggle` | The heart |
     ```

     with:

     ```md
     | `app-pin-map` | A small map with one pin to place, and numbered places (Suggest a campground, Moderation) |
     | `app-favorite-toggle` | The heart |
     ```

  Create `src/app/shared/ui/pin-map/pin-map.component.ts` with exactly this content:

  ```ts
  import {
    AfterViewInit,
    Component,
    effect,
    ElementRef,
    input,
    OnDestroy,
    output,
    untracked,
    viewChild,
  } from '@angular/core';
  import * as L from 'leaflet';
  import { Coordinates } from '../../../core/services/campgrounds.service';

  L.Icon.Default.imagePath = '';
  L.Icon.Default.mergeOptions({
    iconUrl: 'marker-icon.png',
    iconRetinaUrl: 'marker-icon-2x.png',
    shadowUrl: 'marker-shadow.png',
  });

  const US_CENTER: L.LatLngTuple = [39.8283, -98.5795];

  /** A place marked with a number on a pin map: a campground that's already listed. */
  export interface NumberedPlace extends Coordinates {
    name: string;
  }

  /** A small map with one pin. A click puts the pin there, and it can be dragged. */
  @Component({
    selector: 'app-pin-map',
    template: `<div #mapEl class="pin-map"></div>`,
    styles: `
      :host {
        display: block;
      }

      .pin-map {
        height: 200px;
        border: 2px solid var(--rt-ink);
        border-radius: 14px;
        /* Leaflet's own layers go up to 1000: keep them under the page's menus. */
        isolation: isolate;
      }
    `,
  })
  export class PinMapComponent implements AfterViewInit, OnDestroy {
    readonly pin = input<Coordinates | null>(null);
    /** Where the map opens when there's no pin yet. */
    readonly center = input<Coordinates | null>(null);
    /** Marked 1, 2, 3… in this order. */
    readonly places = input<NumberedPlace[]>([]);
    readonly fixed = input(false);

    readonly pinChange = output<Coordinates>();

    private readonly mapEl = viewChild.required<ElementRef<HTMLDivElement>>('mapEl');
    private map: L.Map | null = null;
    private marker: L.Marker | null = null;
    private resizeObserver: ResizeObserver | null = null;

    constructor() {
      effect(() => {
        const pin = this.pin();
        untracked(() => this.drawPin(pin));
      });
    }

    ngAfterViewInit(): void {
      const start = this.pin() ?? this.center();
      const map = L.map(this.mapEl().nativeElement).setView(
        start ? [start.lat, start.lng] : US_CENTER,
        this.pin() ? 12 : start ? 8 : 4,
      );
      this.map = map;
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      }).addTo(map);
      this.places().forEach((place, index) => {
        // Text, not HTML: a tooltip given a string would read it as HTML.
        const name = document.createElement('span');
        name.textContent = place.name;
        L.marker([place.lat, place.lng], {
          icon: L.divIcon({ className: 'trip-stop-marker', html: String(index + 1), iconSize: [28, 28] }),
          interactive: true,
          keyboard: false,
        })
          .bindTooltip(name)
          .addTo(map);
      });
      if (!this.fixed()) {
        map.on('click', (e: L.LeafletMouseEvent) => this.move(e.latlng));
      }
      this.resizeObserver = new ResizeObserver(() => map.invalidateSize());
      this.resizeObserver.observe(this.mapEl().nativeElement);
      this.drawPin(this.pin());
    }

    ngOnDestroy(): void {
      this.resizeObserver?.disconnect();
      this.map?.remove();
      this.map = null;
    }

    private move(latlng: L.LatLng): void {
      // The map repeats sideways: bring the longitude back to -180…180. Five decimals is about a metre.
      const { lat, lng } = latlng.wrap();
      this.pinChange.emit({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
    }

    private drawPin(pin: Coordinates | null): void {
      const map = this.map;
      if (!map) return;
      if (!pin) {
        this.marker?.remove();
        this.marker = null;
        return;
      }
      if (!this.marker) {
        const marker = L.marker([pin.lat, pin.lng], { draggable: !this.fixed(), alt: 'The campground' }).addTo(map);
        marker.on('dragend', () => this.move(marker.getLatLng()));
        this.marker = marker;
      } else {
        this.marker.setLatLng([pin.lat, pin.lng]);
      }
      // Typed coordinates can be anywhere: bring the pin into view.
      if (!map.getBounds().contains([pin.lat, pin.lng])) map.panTo([pin.lat, pin.lng]);
    }
  }
  ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 4: The dialog, and the Finder that opens it.**

  Create `src/app/features/finder/suggest-dialog.component.ts` with exactly this content:

  ```ts
  import {
    AfterViewInit,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    linkedSignal,
    output,
    signal,
    viewChild,
  } from '@angular/core';
  import { FormsModule } from '@angular/forms';
  import { RouterLink } from '@angular/router';
  import { Coordinates } from '../../core/services/campgrounds.service';
  import { suggestionError, SuggestionsService } from '../../core/services/suggestions.service';
  import { PinMapComponent } from '../../shared/ui/pin-map/pin-map.component';

  /** "Suggest a campground" (MDC design, Part C): opens as soon as it's drawn; the parent removes it on `closed`. */
  @Component({
    selector: 'app-suggest-dialog',
    imports: [FormsModule, RouterLink, PinMapComponent],
    templateUrl: './suggest-dialog.component.html',
  })
  export class SuggestDialogComponent implements AfterViewInit {
    private readonly suggestions = inject(SuggestionsService);

    /** The name to start with (the text the name search didn't find). */
    readonly startName = input('');
    /** The pin to start with (the spot right-clicked on the map). */
    readonly startPin = input<Coordinates | null>(null);
    /** Where the map opens when there's no pin yet. */
    readonly center = input<Coordinates | null>(null);
    readonly closed = output<void>();

    private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
    private readonly doneButton = viewChild<ElementRef<HTMLButtonElement>>('done');

    protected readonly name = linkedSignal(() => this.startName().slice(0, 120));
    protected readonly lat = linkedSignal<number | null>(() => this.startPin()?.lat ?? null);
    protected readonly lng = linkedSignal<number | null>(() => this.startPin()?.lng ?? null);
    protected readonly website = signal('');
    protected readonly notes = signal('');
    protected readonly sending = signal(false);
    protected readonly sent = signal(false);
    protected readonly error = signal<string | null>(null);

    protected readonly pin = computed<Coordinates | null>(() => {
      const lat = this.lat();
      const lng = this.lng();
      return lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
    });

    constructor() {
      // The Send button is gone once it's sent: put the focus on Close.
      effect(() => this.doneButton()?.nativeElement.focus());
    }

    ngAfterViewInit(): void {
      this.dialog().nativeElement.showModal();
    }

    protected movePin(to: Coordinates): void {
      this.lat.set(to.lat);
      this.lng.set(to.lng);
    }

    /** The database checks everything and says what to fix, so its sentences are shown as they are. */
    protected async send(): Promise<void> {
      if (this.sending()) return;
      this.sending.set(true);
      this.error.set(null);
      try {
        await this.suggestions.suggest({
          name: this.name(),
          lat: this.lat(),
          lng: this.lng(),
          website: this.website(),
          notes: this.notes(),
        });
        this.sent.set(true);
      } catch (err) {
        this.error.set(suggestionError(err, "Couldn't send your suggestion. Try again."));
      } finally {
        this.sending.set(false);
      }
    }
  }
  ```

  Create `src/app/features/finder/suggest-dialog.component.html` with exactly this content:

  ```html
  <dialog #dialog class="rt-dialog" aria-labelledby="suggest-title" (close)="closed.emit()">
    <h2 id="suggest-title" class="rt-heading">Suggest a campground</h2>
    @if (sent()) {
      <p class="rt-notice" role="status">
        Thanks: we'll review it. You can follow it on your <a routerLink="/account">account page</a>.
      </p>
      <div class="rt-dialog-actions">
        <button #done type="button" class="rt-btn" (click)="dialog.close()">Close</button>
      </div>
    } @else {
      <form class="rt-form" (ngSubmit)="send()">
        <label class="rt-field">
          <span class="rt-label">Name</span>
          <input
            class="rt-input"
            name="suggestName"
            maxlength="120"
            autocomplete="off"
            [ngModel]="name()"
            (ngModelChange)="name.set($event)"
          />
        </label>
        <div class="rt-field-row">
          <label class="rt-field">
            <span class="rt-label">Latitude</span>
            <input
              class="rt-input"
              type="number"
              step="any"
              name="suggestLat"
              placeholder="38.1234"
              [ngModel]="lat()"
              (ngModelChange)="lat.set($event)"
            />
          </label>
          <label class="rt-field">
            <span class="rt-label">Longitude</span>
            <input
              class="rt-input"
              type="number"
              step="any"
              name="suggestLng"
              placeholder="-91.5678"
              [ngModel]="lng()"
              (ngModelChange)="lng.set($event)"
            />
          </label>
        </div>
        <p class="rt-help">Click or tap the map to put the pin on the campground.</p>
        <app-pin-map [pin]="pin()" [center]="center()" (pinChange)="movePin($event)" />
        <label class="rt-field">
          <span class="rt-label">Website (optional)</span>
          <input
            class="rt-input"
            name="suggestWebsite"
            inputmode="url"
            maxlength="500"
            placeholder="https://"
            [ngModel]="website()"
            (ngModelChange)="website.set($event)"
          />
        </label>
        <label class="rt-field">
          <span class="rt-label">Notes (optional)</span>
          <textarea
            class="rt-input"
            name="suggestNotes"
            rows="2"
            maxlength="1000"
            placeholder="Primitive camping, no fee"
            [ngModel]="notes()"
            (ngModelChange)="notes.set($event)"
          ></textarea>
        </label>
        <p class="rt-help">A moderator reviews every suggestion before it appears.</p>
        @if (error(); as message) {
          <p class="rt-error" role="alert">{{ message }}</p>
        }
        <div class="rt-dialog-actions">
          <button type="button" class="rt-btn" (click)="dialog.close()">Cancel</button>
          <button type="submit" class="rt-btn rt-btn--cherry" [disabled]="sending()">Send</button>
        </div>
      </form>
    }
  </dialog>
  ```

  In `src/app/shared/ui/campground-map/campground-map.component.ts`:

  1. Replace:

     ```ts
       readonly locationPick = output<Coordinates>();
     ```

     with:

     ```ts
       readonly locationPick = output<Coordinates>();
       /** "Suggest a campground here", from the same popup as "Search from here". */
       readonly suggestPick = output<Coordinates>();
     ```

  2. Replace:

     ```ts
         L.popup().setLatLng(latlng).setContent(root).openOn(map);
     ```

     with:

     ```ts
         const suggest = document.createElement('button');
         suggest.type = 'button';
         suggest.className = 'view-details-button';
         suggest.textContent = 'Suggest a campground here';
         suggest.addEventListener('click', () => {
           map.closePopup();
           // The map repeats sideways: bring the longitude back to -180…180. Five decimals is about a metre.
           const { lat, lng } = latlng.wrap();
           this.suggestPick.emit({ lat: Number(lat.toFixed(5)), lng: Number(lng.toFixed(5)) });
         });
         root.appendChild(document.createElement('br'));
         root.appendChild(suggest);
         L.popup().setLatLng(latlng).setContent(root).openOn(map);
     ```

  In `src/app/features/finder/name-search.component.ts`:

  1. Replace:

     ```ts
     import { FormsModule } from '@angular/forms';
     ```

     with:

     ```ts
     import { NgTemplateOutlet } from '@angular/common';
     import { FormsModule } from '@angular/forms';
     ```

  2. Replace:

     ```ts
       imports: [FormsModule, RouterLink],
     ```

     with:

     ```ts
       imports: [FormsModule, NgTemplateOutlet, RouterLink],
     ```

  3. Replace:

     ```ts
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
     ```

     with:

     ```ts
         if (event.key === 'Escape') {
           this.close();
         } else if (event.key === 'ArrowDown' && count > 0) {
           event.preventDefault();
           this.open.set(true);
           this.activate((this.active() + 1) % count);
         } else if (event.key === 'ArrowUp' && count > 0) {
           event.preventDefault();
           this.activate((this.active() - 1 + count) % count);
         } else if (event.key === 'Enter' && this.open() && this.active() >= 0) {
           event.preventDefault();
           this.pick(this.matches()[this.active()]);
         }
     ```

  4. Replace:

     ```ts
         }
       }
     ```

     with:

     ```ts
         }
       }

       private activate(index: number): void {
         this.active.set(index);
         document.getElementById(`name-search-option-${index}`)?.scrollIntoView({ block: 'nearest' });
       }
     ```

  In `src/app/features/finder/name-search.component.html`:

  1. Replace:

     ```html
     <div class="name-search">
     ```

     with:

     ```html
     <ng-template #suggestLine let-lead>
       <p class="name-suggest">
         {{ lead }}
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
     </ng-template>

     <div class="name-search">
     ```

  2. Replace:

     ```html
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
     ```

     with:

     ```html
         <!-- Scrolling the list, or pressing between its rows, mustn't take the focus from the box: that closes it. -->
         <div class="rt-menu name-menu" (mousedown)="$event.preventDefault()">
           <div id="name-search-list" class="name-list" role="listbox" aria-label="Campgrounds matching your search">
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
           <ng-container [ngTemplateOutlet]="suggestLine" [ngTemplateOutletContext]="{ $implicit: 'Not listed?' }" />
     ```

  3. Replace:

     ```html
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
     ```

     with:

     ```html
           <ng-container [ngTemplateOutlet]="suggestLine" [ngTemplateOutletContext]="{ $implicit: &quot;Know a place we're missing?&quot; }" />
     ```

  In `src/app/features/finder/name-search.component.scss`:

  1. Replace:

     ```scss
     .name-menu {
       left: 0;
       right: auto;
       width: 100%;
       min-width: 0;
       max-width: none;
     }
     ```

     with:

     ```scss
     .name-menu {
       left: 0;
       right: auto;
       width: 100%;
       min-width: 0;
       max-width: none;
     }

     /* It scrolls by itself, so "Not listed? Suggest it" under it stays on the screen. */
     .name-list {
       display: flex;
       flex-direction: column;
       gap: 2px;
       max-height: 45vh;
       overflow-y: auto;
     }
     ```

  2. Replace:

     ```scss
     .name-empty p {
       margin: 0;
       padding: 8px 10px;
       font-size: 15px;
     }
     ```

     with:

     ```scss
     .name-empty p,
     .name-suggest {
       margin: 0;
       padding: 8px 10px;
       font-size: 15px;
     }
     ```

  In `src/app/features/finder/finder.component.ts`:

  1. Replace:

     ```ts
     import { Campground } from '../../core/models/campground.model';
     ```

     with:

     ```ts
     import { Campground, hasLocation } from '../../core/models/campground.model';
     ```

  2. Replace:

     ```ts
     import { STATE_BY_CODE, UsState } from '../../core/us-states';
     ```

     with:

     ```ts
     import { SuggestDialogComponent } from './suggest-dialog.component';
     import { STATE_BY_CODE, UsState } from '../../core/us-states';
     ```

  3. Replace:

     ```ts
       ],
     ```

     with:

     ```ts
         SuggestDialogComponent,
       ],
     ```

  4. Replace:

     ```ts
       /** The text a signed-in visitor tried to suggest; Part C opens its dialog here instead. */
       protected readonly suggestNote = signal<string | null>(null);
     ```

     with:

     ```ts
       /** What the Suggest a campground dialog starts with; null while it's closed. */
       protected readonly suggesting = signal<{ name: string; pin: Coordinates | null } | null>(null);
     ```

  5. Replace:

     ```ts
         // ?state (a state page's "Open <state> in the finder") leaves the address once read, valid or not,
         // so a reload or a later filter change isn't pulled back to the state.
         const stateParam = this.route.snapshot.queryParamMap.get('state');
         if (stateParam !== null) {
           void this.router.navigate([], { queryParams: { state: null }, queryParamsHandling: 'merge', replaceUrl: true });
         }
     ```

     with:

     ```ts
         // ?state (a state page's "Open <state> in the finder") and ?campground (an added Suggestion's "See it in
         // the finder") leave the address once read, valid or not, so a reload or a later filter change isn't
         // pulled back to them.
         const stateParam = this.route.snapshot.queryParamMap.get('state');
         const campgroundParam = this.route.snapshot.queryParamMap.get('campground');
         if (stateParam !== null || campgroundParam !== null) {
           void this.router.navigate([], {
             queryParams: { state: null, campground: null },
             queryParamsHandling: 'merge',
             replaceUrl: true,
           });
         }
     ```

  6. Replace:

     ```ts
           void this.loadNearest();
     ```

     with:

     ```ts
           void this.startAt(campgroundParam);
     ```

  7. Replace:

     ```ts
         void this.parksLoaded.then(() => this.loadNearest(saved.location));
     ```

     with:

     ```ts
         void this.parksLoaded.then(() => this.startAt(campgroundParam, saved.location));
       }

       /** The first search: at a linked campground, as if it were picked by name, else at the location given. */
       private async startAt(campgroundId: string | null, location?: Coordinates): Promise<void> {
         if (campgroundId) {
           const id = this.requestId;
           const [found] = await this.campgroundsService.getByIds([campgroundId]).catch((): Campground[] => []);
           if (id !== this.requestId) return;
           if (found && hasLocation(found) && !found.retired) return this.namePicked(found);
         }
         return this.loadNearest(location);
     ```

  8. Replace:

     ```ts
         this.suggestNote.set(null);
         this.locationDenied.set(false);
     ```

     with:

     ```ts
         this.locationDenied.set(false);
     ```

  9. Replace:

     ```ts
        * through /login and comes back to the Finder). Suggestions (Part C) don't exist yet, so this says so;
        * Part C replaces the body with the Suggest a campground dialog, the name pre-filled.
        */
       protected suggestRequested(name: string): void {
         this.suggestNote.set(name);
       }
     ```

     with:

     ```ts
        * through /login and comes back to the Finder): the Suggest a campground dialog, the name filled in.
        */
       protected suggestRequested(name: string): void {
         this.suggesting.set({ name, pin: null });
       }

       /** "Suggest a campground here" from the map's right-click popup: the dialog, the pin filled in. */
       protected suggestHere(pin: Coordinates): void {
         if (!this.supabase.session()) {
           void this.router.navigate(['/login'], { queryParams: { returnUrl: '/' } });
           return;
         }
         this.suggesting.set({ name: '', pin });
       }
     ```

  In `src/app/features/finder/finder.component.html`:

  1. Replace:

     ```html
       @if (suggestNote(); as name) {
         <div class="pick-hidden" role="status">
           <p class="rt-notice">Suggestions aren't open yet, so “{{ name }}” can't be sent.</p>
           <button type="button" class="rt-text-btn rt-text-btn--teal" (click)="suggestNote.set(null)">Dismiss</button>
         </div>
     ```

     with:

     ```html
     }

     @if (suggesting(); as start) {
       @defer (on immediate) {
         <app-suggest-dialog
           [startName]="start.name"
           [startPin]="start.pin"
           [center]="searchLocation()"
           (closed)="suggesting.set(null)"
         />
     ```

  2. Replace:

     ```html
               (locationPick)="pickLocation($event)"
     ```

     with:

     ```html
               (locationPick)="pickLocation($event)"
               (suggestPick)="suggestHere($event)"
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 5: My suggestions, and how a User-added campground is shown.**

  Create `src/app/features/account/my-suggestions.component.ts` with exactly this content:

  ```ts
  import { DatePipe } from '@angular/common';
  import { Component, inject, OnInit, signal } from '@angular/core';
  import { RouterLink } from '@angular/router';
  import { STATUS_LABELS, Suggestion } from '../../core/models/suggestion.model';
  import { SuggestionsService } from '../../core/services/suggestions.service';

  /** The Account page's "My suggestions": what the user sent and what happened to it (MDC design, Part C). */
  @Component({
    selector: 'app-my-suggestions',
    imports: [DatePipe, RouterLink],
    template: `
      <section class="rt-page-card" aria-labelledby="my-suggestions">
        <h2 class="rt-heading" id="my-suggestions">My suggestions</h2>
        @if (error()) {
          <p class="rt-error">Couldn't load your suggestions. Reload the page to try again.</p>
        } @else if (list(); as suggestions) {
          <ul class="suggestions">
            @for (s of suggestions; track s.id) {
              <li class="suggestion">
                <span class="suggestion-head">
                  <strong>{{ s.name }}</strong>
                  <span class="rt-tag rt-tag--outline">{{ labels[s.status] }}</span>
                  <span>{{ s.createdAt | date }}</span>
                </span>
                @if (s.campgroundId) {
                  <a routerLink="/" [queryParams]="{ campground: s.campgroundId }">See it in the finder</a>
                }
                @if (s.status === 'rejected') {
                  <span>Moderator's note: {{ s.reviewNote }}</span>
                }
              </li>
            } @empty {
              <li>You haven't suggested a campground yet.</li>
            }
          </ul>
        } @else {
          <p class="rt-help">Loading…</p>
        }
      </section>
    `,
    styles: `
      .suggestions {
        margin: 0;
        padding: 0;
        list-style: none;
        display: flex;
        flex-direction: column;
        gap: 12px;
      }
      .suggestion {
        display: flex;
        flex-direction: column;
        gap: 4px;
        overflow-wrap: anywhere;
      }
      .suggestion-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 4px 10px;
      }
    `,
  })
  export class MySuggestionsComponent implements OnInit {
    private readonly suggestions = inject(SuggestionsService);
    protected readonly labels = STATUS_LABELS;
    protected readonly list = signal<Suggestion[] | null>(null);
    protected readonly error = signal(false);

    async ngOnInit(): Promise<void> {
      try {
        this.list.set(await this.suggestions.mine());
      } catch {
        this.error.set(true);
      }
    }
  }
  ```

  In `src/app/features/account/account.component.ts`:

  1. Replace:

     ```ts
     import { UserService } from '../../core/services/user.service';

     @Component({
       selector: 'app-account',
       imports: [FormsModule],
     ```

     with:

     ```ts
     import { UserService } from '../../core/services/user.service';
     import { MySuggestionsComponent } from './my-suggestions.component';

     @Component({
       selector: 'app-account',
       imports: [FormsModule, MySuggestionsComponent],
     ```

  In `src/app/features/account/account.component.html`:

  1. Replace:

     ```html
       <div class="rt-page-card danger-zone">
     ```

     with:

     ```html
       <app-my-suggestions />

       <div class="rt-page-card danger-zone">
     ```

  In `src/app/shared/ui/campground-detail-panel/campground-detail-panel.component.ts`:

  1. Replace:

     ```ts
           <div class="description" [innerHTML]="campground().description"></div>
     ```

     with:

     ```ts
           @if (userAdded()) {
             <div class="description description--text">{{ campground().description }}</div>
           } @else {
             <div class="description" [innerHTML]="campground().description"></div>
           }
     ```

  2. Replace:

     ```ts
                 >{{ campground().agency === 'STATE' ? 'Visit website' : 'Reserve on recreation.gov' }}</a
     ```

     with:

     ```ts
                 >{{ campground().agency === 'STATE' || userAdded() ? 'Visit website' : 'Reserve on recreation.gov' }}</a
     ```

  3. Replace:

     ```ts
         .description :first-child {
           margin-top: 0;
         }
     ```

     with:

     ```ts
         .description--text {
           white-space: pre-line;
         }

         .description :first-child {
           margin-top: 0;
         }
     ```

  4. Replace:

     ```ts
       showDirections = computed(() => hasLocation(this.campground()));
     ```

     with:

     ```ts
       /** A User-added campground (Source `user`): its description is plain text and its link is the place's own site. */
       userAdded = computed(() => this.campground().id.startsWith('user:'));

       showDirections = computed(() => hasLocation(this.campground()));
     ```

  In `src/app/features/state/state-page.component.html`:

  1. Replace:

     ```html
                       c.agency === 'STATE' ? 'Visit website' : 'Reserve on recreation.gov'
     ```

     with:

     ```html
                       c.agency === 'STATE' || c.id.startsWith('user:') ? 'Visit website' : 'Reserve on recreation.gov'
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [x] **Step 6: The moderation queue.**

  Create `src/app/features/moderation/review-panel.component.ts` with exactly this content:

  ```ts
  import { Component, computed, inject, input, linkedSignal, output, signal } from '@angular/core';
  import { FormsModule } from '@angular/forms';
  import { RouterLink } from '@angular/router';
  import { Select } from 'primeng/select';
  import { DuplicateHint, QueuedSuggestion } from '../../core/models/suggestion.model';
  import { Coordinates } from '../../core/services/campgrounds.service';
  import { isStaleReview, suggestionError, SuggestionsService } from '../../core/services/suggestions.service';
  import { PinMapComponent } from '../../shared/ui/pin-map/pin-map.component';

  const METERS_PER_MILE = 1609.34;
  /** The agencies `approve_campground_suggestion` takes. */
  const AGENCIES = [
    { value: 'NPS', label: 'NPS: National Park Service' },
    { value: 'USFS', label: 'USFS: Forest Service' },
    { value: 'BLM', label: 'BLM: Bureau of Land Management' },
    { value: 'USACE', label: 'USACE: Army Corps of Engineers' },
    { value: 'FWS', label: 'FWS: Fish & Wildlife Service' },
    { value: 'STATE', label: 'STATE: a state agency' },
  ];

  export interface ReviewResult {
    text: string;
    isError: boolean;
  }

  /** One Suggestion, open for review: fix it up and approve it, or reject it with a note. */
  @Component({
    selector: 'app-review-panel',
    imports: [FormsModule, RouterLink, Select, PinMapComponent],
    templateUrl: './review-panel.component.html',
    styles: `
      :host,
      .sent {
        display: flex;
        flex-direction: column;
        gap: 12px;
        overflow-wrap: anywhere;
      }
      .sent-notes {
        white-space: pre-line;
      }
      .hints {
        margin: 0;
        padding-left: 24px;
      }
      p,
      h3 {
        margin: 0;
      }
    `,
  })
  export class ReviewPanelComponent {
    private readonly suggestions = inject(SuggestionsService);

    readonly suggestion = input.required<QueuedSuggestion>();
    /** It's been reviewed, by this Moderator or (an error) by someone else: the queue needs loading again. */
    readonly reviewed = output<ReviewResult>();

    protected readonly agencies = AGENCIES;
    protected readonly name = linkedSignal(() => this.suggestion().name);
    protected readonly lat = linkedSignal<number | null>(() => this.suggestion().lat);
    protected readonly lng = linkedSignal<number | null>(() => this.suggestion().lng);
    protected readonly website = linkedSignal(() => this.suggestion().website ?? '');
    protected readonly description = linkedSignal(() => this.suggestion().notes ?? '');
    protected readonly agency = signal<string | null>(null);
    protected readonly rejecting = signal(false);
    protected readonly note = signal('');
    protected readonly busy = signal(false);
    protected readonly error = signal<string | null>(null);

    protected readonly pin = computed<Coordinates | null>(() => {
      const lat = this.lat();
      const lng = this.lng();
      return lat === null || lng === null || Math.abs(lat) > 90 || Math.abs(lng) > 180 ? null : { lat, lng };
    });

    protected movePin(to: Coordinates): void {
      this.lat.set(to.lat);
      this.lng.set(to.lng);
    }

    /** "STATE · MO, 0.3 miles away, name 85% alike". */
    protected hintDetail(hint: DuplicateHint): string {
      const where = hint.state ? `${hint.agency} · ${hint.state}` : hint.agency;
      const miles = (hint.distanceMeters / METERS_PER_MILE).toFixed(1);
      return `${where}, ${miles} miles away, name ${Math.round(hint.similarity * 100)}% alike`;
    }

    protected approve(): Promise<void> {
      const name = this.name().trim();
      return this.review(
        () =>
          this.suggestions.approve(this.suggestion().id, {
            name: this.name(),
            lat: this.lat(),
            lng: this.lng(),
            agency: this.agency(),
            website: this.website(),
            description: this.description(),
          }),
        `“${name}” is on the map.`,
      );
    }

    protected reject(): Promise<void> {
      return this.review(
        () => this.suggestions.reject(this.suggestion().id, this.note()),
        `“${this.suggestion().name}” wasn't added. The sender can read your note.`,
      );
    }

    private async review(action: () => Promise<void>, done: string): Promise<void> {
      if (this.busy()) return;
      this.busy.set(true);
      this.error.set(null);
      try {
        await action();
        this.reviewed.emit({ text: done, isError: false });
      } catch (err) {
        const message = suggestionError(err, "Couldn't save your review. Try again.");
        if (isStaleReview(err)) this.reviewed.emit({ text: message, isError: true });
        else this.error.set(message);
      } finally {
        this.busy.set(false);
      }
    }
  }
  ```

  Create `src/app/features/moderation/review-panel.component.html` with exactly this content:

  ```html
  <div class="sent">
    @if (suggestion().notes; as notes) {
      <p class="sent-notes">{{ notes }}</p>
    }
    @if (suggestion().website; as website) {
      <a [href]="website" target="_blank" rel="noopener noreferrer nofollow">{{ website }}</a>
    }
  </div>

  <app-pin-map
    [pin]="pin()"
    [places]="suggestion().hints"
    [fixed]="suggestion().status !== 'pending'"
    (pinChange)="movePin($event)"
  />

  @if (suggestion().hints.length > 0) {
    <h3 class="rt-label">Already listed?</h3>
    <ol class="hints">
      @for (hint of suggestion().hints; track hint.id) {
        <li><strong>{{ hint.name }}</strong> ({{ hintDetail(hint) }})</li>
      }
    </ol>
  } @else {
    <p>Nothing like it is listed nearby or by name.</p>
  }

  @if (suggestion().status === 'pending') {
    <form class="rt-form" (ngSubmit)="approve()">
      <label class="rt-field">
        <span class="rt-label">Name</span>
        <input class="rt-input" name="reviewName" maxlength="120" [ngModel]="name()" (ngModelChange)="name.set($event)" />
      </label>
      <div class="rt-field-row">
        <label class="rt-field">
          <span class="rt-label">Latitude</span>
          <input
            class="rt-input"
            type="number"
            step="any"
            name="reviewLat"
            [ngModel]="lat()"
            (ngModelChange)="lat.set($event)"
          />
        </label>
        <label class="rt-field">
          <span class="rt-label">Longitude</span>
          <input
            class="rt-input"
            type="number"
            step="any"
            name="reviewLng"
            [ngModel]="lng()"
            (ngModelChange)="lng.set($event)"
          />
        </label>
      </div>
      <label class="rt-field">
        <span class="rt-label">Website</span>
        <input
          class="rt-input"
          name="reviewWebsite"
          inputmode="url"
          maxlength="500"
          [ngModel]="website()"
          (ngModelChange)="website.set($event)"
        />
      </label>
      <label class="rt-field">
        <span class="rt-label">Description</span>
        <textarea
          class="rt-input"
          name="reviewDescription"
          rows="4"
          [ngModel]="description()"
          (ngModelChange)="description.set($event)"
        ></textarea>
      </label>
      <div class="rt-field">
        <span class="rt-label">Agency</span>
        <p-select
          class="agency-picker"
          name="reviewAgency"
          [options]="agencies"
          optionLabel="label"
          optionValue="value"
          placeholder="Who runs it?"
          ariaLabel="Agency"
          appendTo="body"
          [ngModel]="agency()"
          (ngModelChange)="agency.set($event)"
        />
      </div>
      <p class="rt-help">
        Campsites doesn't list county, city or private campgrounds yet. Reject those with a note saying so.
      </p>
      @if (error(); as message) {
        <p class="rt-error" role="alert">{{ message }}</p>
      }
      @if (!rejecting()) {
        <div class="rt-dialog-actions">
          <button type="button" class="rt-btn rt-btn--danger-outline" [disabled]="busy()" (click)="rejecting.set(true)">
            Reject…
          </button>
          <button type="submit" class="rt-btn rt-btn--cherry" [disabled]="busy()">Approve</button>
        </div>
      }
    </form>
    @if (rejecting()) {
      <form class="rt-form rt-dashed-panel" (ngSubmit)="reject()">
        <label class="rt-field">
          <span class="rt-label">Why not? The sender will read this</span>
          <textarea class="rt-input" name="rejectNote" rows="3" [ngModel]="note()" (ngModelChange)="note.set($event)"></textarea>
        </label>
        <div class="rt-dialog-actions">
          <button type="button" class="rt-btn" (click)="rejecting.set(false)">Cancel</button>
          <button type="submit" class="rt-btn rt-btn--cherry" [disabled]="busy()">Reject</button>
        </div>
      </form>
    }
  } @else {
    @if (suggestion().reviewNote; as note) {
      <p>Note to the sender: {{ note }}</p>
    }
    @if (suggestion().campgroundId; as id) {
      <a routerLink="/" [queryParams]="{ campground: id }">See it in the finder</a>
    }
  }
  ```

  Create `src/app/features/moderation/moderation.component.ts` with exactly this content:

  ```ts
  import { DatePipe } from '@angular/common';
  import { Component, inject, OnInit, signal } from '@angular/core';
  import { FormsModule } from '@angular/forms';
  import { Select } from 'primeng/select';
  import { QueuedSuggestion, STATUS_LABELS, SuggestionStatus } from '../../core/models/suggestion.model';
  import { suggestionError, SuggestionsService } from '../../core/services/suggestions.service';
  import { ReviewPanelComponent, ReviewResult } from './review-panel.component';

  type Filter = SuggestionStatus | 'all';

  /** The most rows `moderation_queue` returns. */
  const QUEUE_LIMIT = 100;

  /** The Moderators' queue of Suggestions (MDC design, Part C). */
  @Component({
    selector: 'app-moderation',
    imports: [DatePipe, FormsModule, Select, ReviewPanelComponent],
    templateUrl: './moderation.component.html',
    styles: `
      .moderation {
        max-width: 860px;
      }
      .toolbar,
      .suggestion-head {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 8px 14px;
      }
      .suggestion-head .rt-heading {
        flex: 1 1 200px;
        min-width: 0;
        overflow-wrap: anywhere;
      }
      p {
        margin: 0;
      }
    `,
  })
  export class ModerationComponent implements OnInit {
    private readonly suggestions = inject(SuggestionsService);

    protected readonly labels = STATUS_LABELS;
    protected readonly limit = QUEUE_LIMIT;
    protected readonly filters: { label: string; value: Filter }[] = [
      { label: STATUS_LABELS.pending, value: 'pending' },
      { label: STATUS_LABELS.approved, value: 'approved' },
      { label: STATUS_LABELS.rejected, value: 'rejected' },
      { label: 'All', value: 'all' },
    ];

    protected readonly filter = signal<Filter>('pending');
    protected readonly list = signal<QueuedSuggestion[]>([]);
    protected readonly loading = signal(true);
    protected readonly error = signal<string | null>(null);
    protected readonly openId = signal<string | null>(null);
    /** What the last review did, above the list. */
    protected readonly result = signal<ReviewResult | null>(null);
    private requestId = 0;

    ngOnInit(): void {
      void this.load();
    }

    protected show(filter: Filter): void {
      this.filter.set(filter);
      this.result.set(null);
      void this.load();
    }

    protected toggle(id: string): void {
      this.openId.set(this.openId() === id ? null : id);
    }

    protected reviewed(result: ReviewResult): void {
      this.result.set(result);
      void this.load();
    }

    private async load(): Promise<void> {
      const id = ++this.requestId;
      this.openId.set(null);
      this.loading.set(true);
      this.error.set(null);
      try {
        const filter = this.filter();
        const list = await this.suggestions.queue(filter === 'all' ? null : filter);
        if (id !== this.requestId) return;
        this.list.set(list);
      } catch (err) {
        if (id !== this.requestId) return;
        this.list.set([]);
        this.error.set(suggestionError(err, "Couldn't load the suggestions. Reload the page to try again."));
      }
      this.loading.set(false);
    }
  }
  ```

  Create `src/app/features/moderation/moderation.component.html` with exactly this content:

  ```html
  <div class="rt-content moderation">
    <h1 class="rt-title">Moderation</h1>
    <div class="toolbar">
      <span class="rt-label">Show</span>
      <p-select
        class="status-filter"
        [options]="filters"
        optionLabel="label"
        optionValue="value"
        ariaLabel="Show suggestions that are"
        appendTo="body"
        [ngModel]="filter()"
        (ngModelChange)="show($event)"
      />
    </div>

    <div role="status">
      @if (result(); as r) {
        <p [class]="r.isError ? 'rt-error' : 'rt-notice'">{{ r.text }}</p>
      }
    </div>

    @if (error(); as message) {
      <p class="rt-error" role="alert">{{ message }}</p>
    } @else if (loading()) {
      <p>Loading…</p>
    } @else {
      @for (s of list(); track s.id) {
        <article class="rt-page-card" [attr.data-id]="s.id">
          <div class="suggestion-head">
            <h2 class="rt-heading">{{ s.name }}</h2>
            <span class="rt-tag rt-tag--outline">{{ labels[s.status] }}</span>
            <button type="button" class="rt-btn rt-btn--sm" [attr.aria-expanded]="openId() === s.id" (click)="toggle(s.id)">
              {{ openId() === s.id ? 'Close' : s.status === 'pending' ? 'Review' : 'View' }}
            </button>
          </div>
          <p>From {{ s.senderName ?? 'a deleted account' }}, {{ s.createdAt | date }}</p>
          @if (openId() === s.id) {
            <app-review-panel [suggestion]="s" (reviewed)="reviewed($event)" />
          }
        </article>
      } @empty {
        <p>No suggestions here.</p>
      }
      @if (list().length === limit) {
        <p class="rt-help">Showing the first {{ limit }}. More appear as these are reviewed.</p>
      }
    }
  </div>
  ```

  In `src/app/app.routes.ts`:

  1. Replace:

     ```ts
     import { PageSeo } from './core/seo';
     ```

     with:

     ```ts
     import { moderatorGuard } from './core/guards/moderator.guard';
     import { PageSeo } from './core/seo';
     ```

  2. Replace:

     ```ts
       {
         path: 'login',
         title: 'Sign in',
         loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
         canActivate: [guestGuard],
       },
     ```

     with:

     ```ts
       {
         path: 'moderation',
         title: 'Moderation',
         loadComponent: () => import('./features/moderation/moderation.component').then((m) => m.ModerationComponent),
         canActivate: [moderatorGuard],
       },
       {
         path: 'login',
         title: 'Sign in',
         loadComponent: () => import('./features/auth/login.component').then((m) => m.LoginComponent),
         canActivate: [guestGuard],
       },
     ```

  In `src/app/app.html`:

  1. Replace:

     ```html
           <button type="button" class="rt-btn rt-btn--mustard rt-btn--shadow sign-out-button" (click)="supabase.signOut()">
     ```

     with:

     ```html
           @if (userService.profile()?.role === 'admin' || userService.profile()?.role === 'moderator') {
             <a
               class="nav-pill"
               [class.nav-if-room]="userService.profile()?.role === 'admin'"
               routerLink="/moderation"
               routerLinkActive="active"
               >Moderation</a
             >
           }
           <button type="button" class="rt-btn rt-btn--mustard rt-btn--shadow sign-out-button" (click)="supabase.signOut()">
     ```

  In `src/app/app.scss`:

  1. Replace:

     ```scss
     /* Under 900px a maximized map sizes itself to the scrolling area (spec 3, change #13), so only
     ```

     with:

     ```scss
     /* The admin has the most pills: between 640px and 1210px Moderation would wrap the
        header, so there it's only on the Admin page. (Under 640px the header wraps anyway.) */
     @media (640px < width < 1210px) {
       .nav-if-room {
         display: none;
       }
     }

     /* Under 900px a maximized map sizes itself to the scrolling area (spec 3, change #13), so only
     ```

  In `src/app/features/admin/admin.component.ts`:

  1. Replace:

     ```ts
     import { AutoComplete, AutoCompleteCompleteEvent } from 'primeng/autocomplete';
     ```

     with:

     ```ts
     import { RouterLink } from '@angular/router';
     import { AutoComplete, AutoCompleteCompleteEvent } from 'primeng/autocomplete';
     ```

  2. Replace:

     ```ts
       imports: [FormsModule, DatePipe, Select, AutoComplete],
     ```

     with:

     ```ts
       imports: [FormsModule, DatePipe, RouterLink, Select, AutoComplete],
     ```

  3. Replace:

     ```ts
         .admin-stat-label {
           font-weight: 700;
           font-size: 15px;
           letter-spacing: 0.08em;
           text-transform: uppercase;
         }
     ```

     with:

     ```ts
         .admin-stat-label {
           font-weight: 700;
           font-size: 15px;
           letter-spacing: 0.08em;
           text-transform: uppercase;
         }
         .moderation-link {
           align-self: flex-start;
         }
     ```

  In `src/app/features/admin/admin.component.html`:

  1. Replace:

     ```html
         </div>
       </div>
     ```

     with:

     ```html
         </div>
       </div>
       <a class="rt-btn moderation-link" routerLink="/moderation">Review suggestions</a>
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [ ] **Step 7: Help.**

  In `src/app/features/help/help.component.ts`:

  1. Replace:

     ```ts
       { id: 'favorites', title: 'Keep favorites' },
     ```

     with:

     ```ts
       { id: 'suggest', title: "Can't find a campground?" },
       { id: 'favorites', title: 'Keep favorites' },
     ```

  In `src/app/features/help/help.component.html`:

  1. Replace:

     ```html
       <section class="rt-page-card" aria-labelledby="favorites">
     ```

     with:

     ```html
       <section class="rt-page-card" aria-labelledby="suggest">
         <h2 class="rt-heading" id="suggest" tabindex="-1">Can't find a campground?</h2>
         <ol class="steps">
           <li>On the <strong>Campsites</strong> page, type part of its name in the "Find a campground by name" box. Pick it from the list and the map goes there.</li>
           <li>Not listed? <strong>Sign in</strong>, search for the name again and choose <strong>Suggest it →</strong> under the box. On a computer you can also right-click the spot on the map and choose <strong>Suggest a campground here</strong>.</li>
           <li>Check the name, click or tap the map to put the pin on the campground, add a website or notes if you have them, and press <strong>Send</strong>.</li>
           <li>A moderator looks at every suggestion before it goes on the map. Campsites lists campgrounds run by federal and state agencies, so county, city and private ones aren't added yet.</li>
           <li>On <strong>Account</strong>, <strong>My suggestions</strong> shows whether yours was added. You can have 5 waiting at a time.</li>
         </ol>
         <a class="back-to-top" href="/help#top" (click)="jump($event, 'top')">Back to top</a>
       </section>

       <section class="rt-page-card" aria-labelledby="favorites">
     ```

  ```bash
  npx ng lint
  # expect: "All files pass linting."
  npx ng build --configuration production,local > /tmp/build.log 2>&1; echo "exit $?"
  # expect: "exit 0" (a lone "Inlining of fonts failed" is a network blip: run it again)
  ```

- [ ] **Step 8: Verify.**
  ```bash
  npx ng lint
  # expect: "All files pass linting."
  rm -rf dist && for i in 1 2 3; do npx ng build --configuration production,local && break; echo "build failed (try $i)"; sleep 20; done
  # expect: "Application bundle generation complete" and "Prerendered 55 static routes." within three tries, no errors (the existing warnings are fine: the initial budget, and "Module 'leaflet' … is not ESM"; "Inlining of fonts failed" is a network blip, retried)
  node ralphloop/suggest-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: 12 lines starting PASS, then "SUGGEST CHECK PASSED: all 12.", then "exit 0" (on "exit 2", run it once more; "exit 2" twice in a row is a failure, and the ERROR line says where it stopped). It writes its own rows, under four "Zzcheck…" names, and removes only those.
  node ralphloop/name-search-check.mjs dist/campsite-finder/browser; echo "exit $?"
  # expect: "NAME SEARCH CHECK PASSED: all 14.", then "exit 0" (on "exit 2", run it once more)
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
  git diff --name-only "$MB" -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md' | LC_ALL=C sort
  # expect exactly these 30 lines:
  #   docs/superpowers/Design.md
  #   src/app/app.html
  #   src/app/app.routes.ts
  #   src/app/app.scss
  #   src/app/core/guards/moderator.guard.ts
  #   src/app/core/models/suggestion.model.ts
  #   src/app/core/services/suggestions.service.ts
  #   src/app/features/account/account.component.html
  #   src/app/features/account/account.component.ts
  #   src/app/features/account/my-suggestions.component.ts
  #   src/app/features/admin/admin.component.html
  #   src/app/features/admin/admin.component.ts
  #   src/app/features/finder/finder.component.html
  #   src/app/features/finder/finder.component.ts
  #   src/app/features/finder/name-search.component.html
  #   src/app/features/finder/name-search.component.scss
  #   src/app/features/finder/name-search.component.ts
  #   src/app/features/finder/suggest-dialog.component.html
  #   src/app/features/finder/suggest-dialog.component.ts
  #   src/app/features/help/help.component.html
  #   src/app/features/help/help.component.ts
  #   src/app/features/moderation/moderation.component.html
  #   src/app/features/moderation/moderation.component.ts
  #   src/app/features/moderation/review-panel.component.html
  #   src/app/features/moderation/review-panel.component.ts
  #   src/app/features/state/state-page.component.html
  #   src/app/shared/ui/campground-detail-panel/campground-detail-panel.component.ts
  #   src/app/shared/ui/campground-map/campground-map.component.ts
  #   src/app/shared/ui/pin-map/pin-map.component.ts
  #   src/styles.scss
  git status --porcelain -- . ':(exclude)ralphloop/task.md' ':(exclude)ralphloop/activity.md'
  # expect: nothing
  grep -rnE '#[0-9a-fA-F]{3,8}\b|rgb\(|rgba\(' --include=*.ts --include=*.scss src/app/features/moderation src/app/features/account src/app/features/finder src/app/shared/ui/pin-map
  # expect: nothing (style-task.md self-check: colors only through var(--rt-…))
  bash ralphloop/app-check.sh
  # expect: ends with "CONSOLE CHECK PASSED" (on a lone net::ERR_NETWORK_CHANGED, run it once more)
  ```
  Re-read the spec's Part C from "Suggest a campground" to "Who can do what", and run `style-task.md`'s self-check.

- [ ] **Step 9: Commit.** `git commit -m "Task 24: suggest a campground, and the moderation queue (MDC design, Part C)"`

**QC (for Shawn, in the browser; the Vercel preview uses production's data, so anything you send or approve there is real):**
- Signed in, type a made-up name in the Finder's name box. Under the results it says "Not listed? Suggest it →". Press it: the Suggest a campground dialog opens with the name filled in.
- Click the map in the dialog to place the pin. Press Send with no pin first: it says what's missing and keeps what you typed.
- Right-click the Finder's map: "Suggest a campground here" opens the dialog with that spot's pin.
- Account shows **My suggestions** with Pending, Added or Not added.
- The header has **Moderation** (on a narrower window, use **Review suggestions** on the Admin page). Open a suggestion: the map shows the pin and any campgrounds already listed nearby, numbered.
- Reject one with a note, and check the note shows on the sender's Account page.
- Help has "Can't find a campground?".

---

## Out of Scope (this plan)

- Task 24 leaves out: email when a Suggestion is decided; editing or withdrawing a Suggestion after it's sent (the spec gives a Suggestion no update or delete: it's sent once and reviewed once); editing, retiring or deleting a User-added campground from the app; a `LOCAL` agency for county, city and private campgrounds; reporting a problem with an existing campground; photos, amenities and fees on a Suggestion; keeping the typed name or the pin through a sign-in; a count of pending Suggestions in the header; and every database, edge-function and loop-script change (the migration is live, PR #88).
- The Account page's Display name box is empty when the page opens. That's on `main` already and isn't this task's (`docs/open-work.md`, section 5).
- Everything the archived plans leave out stays out (`ralphloop/archive/task-v1.1.md`, "Out of Scope").

---

## Self-Review Notes

Task 24 (Lisa, 2026-12-27; ralph-architect, Tier M; decisions in `docs/superpowers/reviews/2026-12-27-task24-architect-decisions.md`):
- **The plan's own text is the tested code.** The feature was built first in a separate worktree and this file was generated from it. A replay reads only this file, applies its 10 new files and 44 replacements to `main`, requires each old text to occur exactly once, and gets a tree identical to the tested one (30 files).
- **Every step leaves the app building.** The tree as it stands after each of Steps 2 to 6 was built on Ralph: lint and the production build pass for all five (Step 7's is the full tree).
- **Green on the full tree,** on a throwaway Supabase stack on Ralph (`csp24scratch`, ports 5534x): lint; "Prerendered 55 static routes."; `suggest-check` 12 of 12; name-search 14, `seo-check 22` 31, help 7, header 7, saved 7, state 8, map 6, scroll 5. `app-check.sh` passes (lint, build, 16 page loads with no console errors). Step 1's commands, Step 8's file list and its color check were run as written.
- **16 break tests, each change alone, each stopped.** 14 fail the cases meant to catch them: the database's sentences replaced by a vague one (1); the right-clicked pin dropped (2); the guard letting everyone in (4); no numbered places on the map (5); the queue not reloading (6, 7, 8); the edited name not sent (7); a stale review not noticed (8); `?campground` ignored (9); a user's text drawn as HTML (10); a dialog wider than a phone (11); the admin's header wrapping (4); the similar names pushing "Suggest it" off the screen (1); the rejection note missing (9); Send off a short screen (1). Two end the check with "exit 2" instead (the dialog can't be opened again; no thanks after Send), so they don't pass either.
- **Faults this found.** In the code: "Suggest it" unreachable for ordinary names (now under the results too), then off the screen under 10 of them (the list now scrolls); Send cut off at 800px (the buttons now stay in view); the admin's header wrapping at 1100px; "Reserve on recreation.gov" on User-added campgrounds. In the check: its first test name matched too few campgrounds to catch the off-screen link, so it now also searches a name with 10 matches. That step then failed now and then, by measuring the previous list as it disappeared; it now waits for that list to go, and passed 5 runs of 5.
- **Not break-tested (so named):** the state pages' "Visit website" for a User-added campground, dragging the pin (clicking is tested), and scrolling the list with the arrow keys.
- **Plan-adversary, Codex, round 1** (`docs/superpowers/reviews/2026-12-27-plan-adversary-r1.md`): 2 High, 1 Med, 1 Low. Both Highs are wrong, by running them (see the report's status line); the Med is fixed; the Low was fixed after round 2. **Round 2** (`2026-12-27-plan-adversary-r2.md`): 0 High, 0 Med, the same Low: `suggest-check` now removes only its own four names; an unrelated "Zzcheck" row planted before a run was still there after it.
- **No SQL in this plan,** so `adversary-sql-check.sh` wasn't needed; the functions were tested with the DB PR (#88: 86 pgTAP tests, 19 break tests). `seed-suggestions.sql` ran twice on the scratch stack.
