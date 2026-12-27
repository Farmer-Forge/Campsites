# Approved Suggestions become Campgrounds with their own Source, and outrank later copies

When a place is missing, a signed-in user sends a Suggestion, and a Moderator approves or rejects it. **An approved Suggestion becomes a Campground with Source `user`** (id `user:<suggestion id>`). It isn't an OpenStreetMap edit, and it isn't filed under NPS, RIDB, OSM or MDC.

We considered two other ways (Shawn, 2026-12-13). Letting users add places directly would put a wrong pin or spam straight onto a public, Google-indexed map. Sending people to OpenStreetMap would take days, and `osm-sync` keeps only state-run campgrounds, so most of these places would never arrive.

**A User-added campground outranks later OSM and MDC copies of the same place,** because a Moderator approved it on purpose. `osm-sync` retires its copy as a duplicate, and `mdc-sync` skips the area. No sync touches a `user` row, and it can't be retired: until there's a screen for it, a wrong one is fixed by hand.

Its description is what a person typed, so the app shows it as plain text, unlike the HTML the public feeds send. Its link says "Visit website" whatever its agency, because it's the address the Moderator approved, not a recreation.gov listing.

Design: `~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md` on Lisa, Part C.
