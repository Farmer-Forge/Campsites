# Campsites Task 24 (Suggestions UI): architect decisions (2026-12-27)

## Must answer before the loop runs
- [ ] D1: The spec offers "Suggest it" only when the name search finds nothing. The search forgives typos, so 10 of 10 ordinary missing names tried ("Cedar Creek Campground", "Riverside Park") still list something similar, and on a phone there's no right-click to fall back on. Options: also offer it under the results ("Not listed? Suggest it →") | only on no match, as written. Draft assumes the first (task.md: Step 4, `name-search.component.html`). If wrong: one extra line under the results.
- [ ] D2: The spec links `/moderation` in the header for Moderators, who include admins. An admin's header then needs 1,206px for one row, and `header-check` requires one row at 1,100px. Options: hide the admin's pill between 640px and 1,210px and always link the queue from the Admin page | let the admin's header wrap to two rows below 1,210px | never show it to admins. Draft assumes the first (task.md: Step 6, `app.scss`, `admin.component.html`). A moderator who isn't an admin always has the pill.

## Default stands unless you object
D3: `/moderation` is guarded by the database's `is_moderator()`; the header pill goes by the profile's role, so a suspended moderator still sees the pill but lands on the Finder. Other: call `is_moderator()` for the header too.
D4: `vercel.json` gains `moderation` in its list of signed-in pages, by hand in the plan PR, because the loop never edits that file. Without it, opening `/moderation` directly works but answers 404. Other: none that keeps the 200.
D5: `robots.txt` doesn't list `/moderation`: the page needs a sign-in, is linked only for Moderators and carries `noindex` like every page that isn't public. Other: add it, with `seo-check`'s list.
D6: "See it in the finder" uses a new `?campground=<id>` that starts the Finder there as if the campground were picked by name. Other: link without a place.
D7: A User-added campground's description is shown as plain text and its link says "Visit website" whatever the agency. Until now every non-STATE link said "Reserve on recreation.gov". Other: leave both (wrong label, a stranger's text drawn as sanitized HTML).
D8: Signed out, both ways in go to `/login` and back to the Finder; the typed name and the pin aren't kept. Other: carry them through the sign-in.
D9: The queue opens a Suggestion in place, in its card, which also works on a phone. Reviewed ones can be opened but not changed. Other: a separate panel beside the list.
D10: The status words are Pending, Added and Not added everywhere, the Moderators' filter included (the spec's Account wording). Other: Approved and Rejected in the queue.
D11: Approve needs no second confirmation, because picking the agency is already a deliberate step. Reject opens a note box first. Other: confirm both.
D12: One task and one PR for all of Part C's pages, so nobody can send Suggestions before there's a queue to review them in. Other: two tasks.
D13: `suggest-check.mjs` writes to the local database (its own "Zzcheck" rows, removed afterwards) and refuses a `DATABASE_URL` that isn't on the same machine. Other: none; the flow can't be checked without writing.
