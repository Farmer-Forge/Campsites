# Admin page and About page — Design

Status: **approved by Shawn 2026-10-25**, including its proposed changes from V1. Specs 8 and 9 of the roadmap.

Last updated: 2026-10-25

## What this is

`/admin` (`adminGuard`) and `/about` (public), as V1 has them (`features/admin/`, `features/about/`, and `core/services/admin-users.service.ts`, `admin-stats.service.ts`, `campground-attributes.service.ts` at `v1.0`). Page styles are carried over verbatim.

The data side is in spec 1:
- the admin-guarded RPCs;
- the admin edge functions;
- `campground_attributes`;
- the V1.1 fixes: a suspended admin isn't an admin, and there's always one active admin.

## Admin (`/admin`)

Layout: `rt-content admin`, with the title "Admin".

### Stats

On open, `get_admin_stats()` loads. The stats show as two stat pills: **Favorites** (the total across all users) and **Trips** (the total). If it fails, show the error's message, or "Could not load site stats."

### Tabs

**Users** (the default) and **Campground Attributes**, as `role=tab` buttons with `aria-selected`.

### Users tab

**Invite form:**
- Email (required) and "Display name (optional)", plus **"Invite User"** (cherry).
- It calls the `admin-invite-user` edge function, which has Supabase email an invite.
- A blank email does nothing. On success it clears the form and reloads the list.

**Users table** (`rt-table` in `rt-table-card`), filled from `get_users_for_admin()`, newest first. The columns are Email, Display Name, Role, Suspended, Created and the row actions:
- **Role:** a PrimeNG select, User / Moderator / Admin, styled as a pill (`role-admin` when admin). Changing it calls `admin_update_user_role`; on error, show the message and reload the list.
- **Suspended:** a teal text button, "Suspend" or "Unsuspend". It calls `admin_set_user_suspended`.
- **Created:** the `date` pipe.
- **Row actions:**
  - **Edit** makes the email and display name editable inputs, with Cancel / **Save**.
    - Save calls `admin_update_user_display_name` if the name changed, then the `admin-update-user-email` edge function if the email changed. The email changes immediately, with no confirmation email.
  - **Delete** shows Cancel / **"Yes, delete"**, which calls the `admin-delete-account` edge function. That function refuses your own account ("Use the self-service delete-account function to delete your own account").

**Errors:** every action shows its error above the table. Edge-function errors show the function's response text. V1 falls back to messages such as "Could not update role." and "Could not delete user." The table updates in place after each successful change; only invites reload it.

### Campground Attributes tab

Free-form notes that admins keep on a campground (type, name, value). **Nothing outside this tab shows them.**
- **Find a campground:** a PrimeNG autocomplete, "Search campgrounds by name". It matches names `ilike %query%` and returns at most 20; `forceSelection` is on.
- **Picking one** loads its attributes, oldest first.
- **Table:** Type, Name, Value and actions.
  - **Edit** makes the three fields editable inputs, with Cancel / **Save**. An empty value is saved as null.
  - **Delete** removes the attribute immediately.
- **Footer row:** Type, Name and Value inputs, plus **Add** (mustard). Type and name are required; an empty value is saved as null.
- **Errors:** shown above, with fallbacks such as "Could not add attribute."

## About (`/about`)

- **A hero section:** the eyebrow "Campsite Finder", the heading "About Us", and the tagline "Because it sounded fun."
- **Contact:** "Questions, bugs, or ideas? Reach the admin at admin@Farmer-Forge.com." The address is a `mailto:` link on its own line (a `<br>` before it, so it never wraps mid-address). (Shawn, 2026-10-27; V1 showed his personal address.)
- The page has its own SCSS (`about.component.scss`, 58 lines), carried over verbatim.

**Data credit (Shawn, 2026-11-26; spec 3, change #14):** a `section.credits` after `section.contact` holds one paragraph: "State campground data © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors, available under the Open Database License." (The ODbL licence condition, with the map's attribution.) **Since Task 20 (2026-12-15; the MDC design, Part A)** a second `section.contact.credits` follows, so the two stack: "Missouri conservation area data from the <a href="https://mdc.mo.gov/">Missouri Department of Conservation</a>."

**Help (`/help`) and its link from About (Shawn, 2026-11-28; design `~/plans/2026-11-29-campsites-help-page-design.md` on Lisa; spec 2 change #7 is the header "?"):**
- **About** gains a `section.contact.help-link` between the contact line and the data credit: "New to Campsites? <a routerLink="/help">How to use Campsites</a>." (no top padding, like the credit).
- **Help** is an `rt-content` page (at most 760px wide): the `rt-title` "Help" (`id="top"`), the intro "Quick how-tos for Forge Outdoors · Campsites.", a `nav` `rt-page-card` "Jump to a question" listing the ten sections (nine before Task 21), then ten `section.rt-page-card`s, each an `h2.rt-heading` with the section's id (`find`, `filters`, `states` (Task 21: "See every campground in a state"), `saved`, `map`, `favorites`, `trips`, `account`, `no-longer-listed`, `contact`; `tabindex="-1"`), an `ol.steps` of plain-language steps naming the app's own labels in bold, and a "Back to top" link. Every jump and back link is `/help#<id>`: it scrolls inside `.app-main` itself, moves focus to the heading (the router's fragment scrolling only moves the window) and puts that address in the bar; opening `/help#<id>` directly (a shared link, a new tab) shows that section. The steps name only labels a reader can see on screen (not screen-reader-only names: the map's switch is "the square button at the top right of the map", the stop order is "the up and down arrows"). "Still stuck?" gives the same address as About (`admin@Farmer-Forge.com`). Words only, no screenshots. The `account` section's last step ends: "It's your Forge Outdoors account, so deleting it deletes it for Campsites and every other Forge Outdoors app. This can't be undone." (Task 22, 2026-12-18.)

## Proposed changes from V1 (Claude's suggestions, approved by Shawn 2026-10-25)

1. **Your own row says "You".** On the signed-in admin's own row, the role select, Suspend and Delete are replaced by "You" (`rt-notice`). The database refuses those changes anyway, so V1 showed raw errors such as "cannot modify your own role". Edit stays.
2. **Plain-English errors** for the database's known refusals:
   - "cannot remove the last admin" → "There must always be at least one active admin."
   - "not authorized" → "You no longer have admin access."
   - Anything else shows as V1 does.
3. **Stats refresh after deleting a user,** since their favorites and trips go with them.
4. **Campground search treats `%` and `_` literally.** They're escaped before the `ilike`, so searching "50%" doesn't match everything.

## Questions for Shawn (not proposals)

*Approved 2026-10-25 without changes to these, so V1.1 keeps V1's behavior on both: attributes stay admin-only, and the About page keeps the address.*

- **Campground attributes are only ever visible to admins.** That's V1 as built, so V1.1 keeps it. Showing them in the Finder's detail panel would be a new feature for the V1.2 list, if you want it there.
- **The About page's address** *(answered 2026-10-27)*: it's `admin@Farmer-Forge.com`, not V1's personal address.

## Out of scope

- New admin tools: moderator powers (later), audit logs, bulk actions, editing campgrounds themselves.
- The animated About scene that V1's redesign dropped.
