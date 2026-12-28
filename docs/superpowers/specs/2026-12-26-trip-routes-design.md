# Trip routes: Google Maps link, driving route, campgrounds along the way

Status: **approved for planning by the Codex gate, 2026-12-26 (round 2, `2e0b34d`).** Drafted by desktop. The owner asked for the plan in chat. Revised by Lisa the same day: saved routes are deleted when their points change, legs name their stops, and Part C places a stop by leg.
**Part B amended 2026-12-27** (Lisa), after the owner chose to round the start point to 5 km and desktop checked the provider's terms: see "The start point is rounded", Provider, and the UI wording. Part A is live (#92, #94).
Written against Campsites `main` `f4a7330` (read from GitHub 2026-12-26). It landed here with Part A's database PR (2026-12-27).

## Goal

A camper with a trip can:

1. open it in Google Maps and drive it;
2. see the real road route on our map, with miles and drive time per leg;
3. find campgrounds near that route and add one as a stop.

Part 3 is the point of the feature: Google won't show our campgrounds along a route.

## What exists today

- `trips` (`id`, `user_id`, `name`, `created_at`) and `trip_stops` (`trip_id`, `campground_id`, `position`), own rows and active users only (`0003`, `0020`).
- `reorder_trip_stops` renumbers a trip's stops. `removeStop` leaves gaps in `position`.
- `/trips/:id` shows the shared map in `ordered` mode: numbered markers joined by **straight lines** (`CampgroundMapComponent.renderMarkers`).
- Each campground already has its own Directions link. There is no link for a whole trip.
- `campgrounds.location` is `geography` with a GiST index. Points at 0,0 mean "no location".

## Shape of the work

Three parts, each shippable alone, in this order. Each follows the usual route: database PR by hand, then a UI task through `doloop.sh`.

| Part | Database | Edge function | UI |
|---|---|---|---|
| A. Trip basics and Google link | new columns | none | start point, dates, nights, link |
| B. Driving route | route cache, usage count | `trip-route` | road line, miles, time |
| C. Campgrounds along the way | one read function | none | search, pins, add as stop |

Part A doesn't depend on the routing service.

---

## Part A: trip basics and the Google Maps link

### Database (additive)

`trips`:
- `starts_on date` null
- `start_label text` null, trimmed, 1 to 80 characters
- `start_lat`, `start_lng` `double precision` null; both set or both null; valid ranges; not 0,0

`trip_stops`:
- `nights smallint not null default 1`, 0 to 60

The existing row policies cover the new columns. Check the grants cover them too.

### UI, on `/trips/:id`

- **Start point (optional):** "Use my location" through `GeolocationService`, or typed coordinates, as the Finder offers. The camper can name it ("Home") and clear it. Address search is out of scope.
- **Start date (optional)** and **nights** per stop. With a date set, each stop shows its arrival date: start date plus the nights at earlier stops.
- **Open in Google Maps.**

### Google link rules

Format: `https://www.google.com/maps/dir/?api=1&travelmode=driving&origin=…&destination=…&waypoints=lat,lng|lat,lng`, URL-encoded. No key is needed.

- Google's documented waypoint limit is 3 in mobile browsers and 9 elsewhere. **Use 3 everywhere,** so a link sent from a computer to a phone still works. That is 4 stops per link.
- Longer trips get several links, labelled by stop ("Stops 1–4", "Stops 5–8"). Each later link starts at the previous link's last stop.
- With no start point, leave `origin` out of the first link. Google then normally uses the device's location.
- Leave out stops with no location, and say which were left out.
- No stops with a location: no button.

Build the links in one pure function, so they can be checked without a browser.

### Done when

- Trips of 1, 4, 5 and 9 stops, all with a location, give 1, 1, 2 and 3 links, with every stop once as a waypoint or destination, in order.
- Stops with no location are in no link, don't count towards the 4, and are named as left out.
- A trip made before the migration opens and works unchanged.
- Another user can't read or change the new columns (pgTAP).

---

## Part B: the driving route

### Provider

openrouteservice (HeiGIT), Standard plan, profile `driving-car`.

- Endpoint: `POST https://api.heigit.org/openrouteservice/v2/directions/driving-car/geojson`. **Not** `api.openrouteservice.org`: HeiGIT announced its shut-off for 2026-09-28, and many examples still use it.
- Limits, confirmed on HeiGIT's account site 2026-12-27: 2,000 directions a day and 40 a minute. 50 waypoints and 6,000 km per route come from older published pages and aren't confirmed; a refusal for either is an ordinary provider failure.
- One account per person, and repeated overuse can get it blocked. Local, preview and production all share the one daily limit, so automated tests never call the provider (see "Applies to every part").
- Coordinates are **longitude, latitude**, the reverse of Leaflet and the Google link.
- **Owner's decision, 2026-12-26:** go ahead on the basis that Campsites fits the Standard plan's terms. The terms and plans pages, read 2026-12-27, don't mention commercial use, and say nothing about storing routes.
- **Licence:** results are CC-BY-SA 4.0. Saving a route and showing it to the trip's owner with the credit line is the only use here. Publishing or exporting routes would need the licence looked at again.
- **Personal data:** the terms list sending it as unacceptable use. Desktop put this to the owner on 2026-12-27, with two ways forward: round the start point, or ask HeiGIT support. **The owner chose rounding, to 5 km,** and that is the basis for sending a start point at all. Rounding makes the point much less revealing; this spec doesn't claim it settles how HeiGIT or the law would class it, and HeiGIT hasn't been asked. If HeiGIT ever objects, stop sending the start point: the route then begins at the first stop, and nothing else changes. The request carries only coordinates, the profile and the snap radius: no user id, trip id, stop id or name.

### The start point is rounded

**Owner's decision, 2026-12-27:** the start point is rounded to 5 km before it goes to the provider. Campground stops stay exact.

- `trip-route` rounds it before hashing and before the provider call, in one pure function. The exact point is never sent, hashed, logged or saved outside `trips`.
- **A fixed grid, never a random offset,** so the same start always gives the same point and the saved route still matches. With `step = 5 / 111.195` degrees: `lat' = round(lat / step) * step`; then `step_lng = step / cos(lat')` and `lng' = round(lng / step_lng) * step_lng`. The longitude step uses the rounded latitude, so every point in a row shares it. Keep the results in range (latitude -90 to 90, longitude -180 to 180, and a finite step near the poles), and round them to 6 decimals.
- This moves the point by at most about 3.6 km. A start beside a road therefore still has that road inside the 5 km snap radius. A start further from any road may not, and gets the ordinary failure.
- Decide "has a start point" from the exact columns, before rounding. A rounded point that lands on 0,0 is still a start point, not "no location".
- The saved line begins on a road near the rounded point, not at the camper's home. It is still treated as private: see "Deleting an old route".
- The first leg and the trip's totals are approximate, and the page says so.
- Part A's Google Maps link isn't part of this decision and keeps the exact start.

### Edge function `trip-route`

The browser sends only a trip id. The function:

1. checks the caller's token, as `delete-account` does;
2. reads the trip and stops **as the caller**, so row security decides access;
3. builds the point list (the **rounded** start point if one is set, then stops in order, without stops at 0,0), keeping the stop id with each point, and hashes the ids and coordinates with the profile and provider;
4. returns the saved route if the hash matches;
5. otherwise claims the work (below), and only with the claim calls the provider, saves the result and returns it.

**One provider call per route.** Two tabs, or a double load, can miss the cache together. The claim is one service-role-only database function that locks the trip row and, in one transaction:

- answers "out of date" if `route_rev` has changed since the function read it;
- answers "saved" if a route with this hash has been saved meanwhile, and the function returns that route;
- answers "in progress" if another request holds a live claim for the same hash;
- otherwise checks and raises the caller's daily count, deletes any saved route with another hash, records the claim (replacing one for another hash) and answers "go". Over the allowance, it answers "limit reached" and records no claim.

A claim expires a little after the provider timeout, so a crashed request can't block the trip. Success and failure both release it, and a request releases only its own claim. "In progress" costs no allowance; the UI asks again after about 2 seconds, up to the provider timeout, then falls back to straight lines.

Every answer that has a route includes its `input_hash` and its legs. A saved route never outlives its points; see "Deleting an old route" below.

Rules:
- The key is a function secret, `ORS_API_KEY`. It never reaches the browser, the repo or a log.
- Keep provider code in one file behind a small interface (points in; line, legs and totals out), so changing provider means changing that file.
- Fewer than 2 points: delete any saved route and return "no route" without calling out. Over 50 points: delete it and return a clear "too many stops".
- The provider must return exactly one leg fewer than the points sent. Anything else is a failure, and nothing is saved.
- Set a timeout. Don't retry on 403 or 429.
- The provider's address can be overridden by a function setting, `ORS_URL`, so tests can point at a local stub. It is never set on the hosted project.
- Never log coordinates, including inside a provider's error message, which can quote them. Log the status and the provider's error code only.
- Campground points can sit off the road network. Set a wider snap radius than the default (suggest 5 km) and test with real backcountry points.

### Database (additive)

- **`trip_routes`**: one row per trip (`trip_id` primary key, cascade delete), `input_hash`, `route geography(LineString, 4326)`, `legs jsonb`, totals, `provider`, `computed_at`. Owners can read their own; only the service role writes. Policies match `trips`, including `is_active_user`.
- **`legs`** is an ordered array. Each leg holds `from_stop_id` (null when it leaves the start point), `to_stop_id`, `metres`, `seconds`, and `start_fraction` and `end_fraction`: where the leg begins and ends on the **saved** line, from 0 to 1.
- **`trips.route_rev`** `int not null default 0`: goes up each time the trip's route points change.
- **`trip_route_claims`**: one row per trip (`trip_id` primary key, cascade delete), a random `claim_id`, `input_hash`, `expires_at`. Service role only. No coordinates.
- **`trip_route_usage`**: a per-user, per-day count, raised atomically by a service-role-only function. Suggested allowance: 50 new routes a day per user. Cached routes don't count.
- Simplify the stored line (suggest about 100 m tolerance). Part C searches against it, and a cross-country line has thousands of points. Simplify **each leg separately**, keeping its end points, then join them. The leg fractions come from the lengths of those simplified legs, measured the same way `st_linelocatepoint` measures (on `geometry`), not from the provider's road miles. A leg can have no length (two points that snap to the same spot): keep it, with equal fractions. If the whole line has no length, save nothing and answer "no route".

**Deleting an old route.** The line can start at someone's home, so it mustn't stay after the camper clears or moves the start point, even if they close the page straight away.

- Triggers delete the trip's `trip_routes` row and raise `trips.route_rev`, in the same transaction, when `start_lat` or `start_lng` changes, or when a stop is added, removed, moved in the order or pointed at another campground. Names, dates and nights don't fire them. Owners can't write `trip_routes`, so the trigger function is `security definer` with a fixed `search_path`, and nobody can call it directly.
- Saving goes through a service-role-only function. `trip-route` reads `route_rev` **before** it reads the points and passes it to the claim and the save. The save locks the trip row and writes nothing if `route_rev` has changed or its `claim_id` is no longer the trip's claim, so a slow answer for old points can't bring an old route back. The browser then gets "out of date" and asks again.
- A campground moved by a sync doesn't fire the triggers. The hash catches it the next time the trip opens.

### UI

- `CampgroundMapComponent` gets an optional route line input. With one, it draws that; without one, it keeps today's straight lines. Finder and Favorites don't change.
- Between stops: "142 mi · 2 h 35 min". In the header: the totals.
- Match each leg to its stops by `from_stop_id` and `to_stop_id`, never by its place in the list. Show it above its `to_stop_id` stop. A stop with no location says "No location, not in the route", and the leg that passes over it names the stop it's measured from.
- With a start point set, the first leg and the header totals say "about", for example "about 142 mi · 2 h 35 min from your start area".
- **Start marker:** drawn where the saved line begins, labelled "Start area (approximate)", with no camper-typed name beside it, because it isn't the exact place. With no route there is no start marker, as today.
- Label times as estimates: they don't include traffic, stops or towing.
- After a reorder, wait about a second before asking for a new route, and ignore an answer for an older order.
- **Any failure keeps the page working:** straight lines, no miles or times, and "Couldn't work out the driving route right now."
- Credit on the map when a route shows: "© openrouteservice by HeiGIT | Data from OpenStreetMap" (the terms' wording), beside the existing OpenStreetMap credit.
- Where the start point is entered, replace Part A's note with: "Only you can see this. To work out the driving route, we send openrouteservice a point up to about 2 miles away, not the exact one. Google Maps gets the exact point when you open the trip there."

### Done when

- Opening an unchanged trip twice makes one provider call, one after the other or at the same moment. Two claims for the same trip and hash give one "go" and one "in progress", and raise the daily count once.
- An expired claim can be taken over, and the request that lost it can't save or release the new one.
- Reordering, adding or removing a stop, or moving the start, makes a new one. Renaming, dates and nights don't.
- User B can't get a route for user A's trip, and a suspended user gets nothing.
- Provider down, 429, timeout and "no road nearby" all leave a working page.
- Clearing the start point deletes the saved route without calling `trip-route`, both when enough stops remain for a route and when they don't (pgTAP). So does each stop change listed above; a rename, date or nights change leaves the route alone.
- A save with an old `route_rev` writes nothing (pgTAP).
- With a no-location stop first, in the middle and last, every distance shows against the right pair of stops.
- Deleting a trip and deleting an account still work with the triggers in place (pgTAP).
- The built app contains no key.
- Rounding: the same start always gives the same point, and no start moves more than 3.6 km. Checked over points from Florida to Alaska, on both sides of a grid line, near 0,0, at ±180 and near the poles.
- With a start point set, the request received by the stub holds the rounded point, the exact one appears nowhere in it, and no log line from the function holds either, on success or failure.
- By hand, once `trip-route` is deployed and before its UI merges: the real provider accepts the key and returns a route for a trip with a rounded start and a real backcountry campground. Use campgrounds and a public place, never a real home.

---

## Part C: campgrounds along the way

### Database (additive)

`campgrounds_along_trip(p_trip_id uuid, p_input_hash text, p_max_distance_m double precision, p_agencies text[] default null)`, `stable`, `security invoker`, `authenticated` only:

- reads the line from `trip_routes`, so row security applies;
- returns campgrounds within the distance (`st_dwithin`, using the existing index), with straight-line distance from the route and how far along it they sit (`st_linelocatepoint`), ordered by the latter;
- returns `insert_before_stop_id` for each campground: the `to_stop_id` of the leg whose `start_fraction` to `end_fraction` holds its `st_linelocatepoint` value. On a boundary, use the earlier leg. At the very end of the line (1), return null, meaning "after the last stop";
- leaves out retired campgrounds, 0,0 points and campgrounds already in the trip;
- caps the distance at 50 miles and the rows at 200, and tells the UI when the cap was hit.

**Stale routes:** results must belong to the stops on screen. The UI searches only after `trip-route` has returned a route for the current order, and passes that route's `input_hash`. If the trip has no saved route, or its hash differs, the function reports "no current route" rather than an empty list, and the UI asks for the route again. When routing failed or there is no route, the search is off.

### UI

- "Find campgrounds along this route", with 5, 10, 20 (default) and 50 miles, and the AGENCY choices.
- Results as a list in travel order, with pins that look different from the numbered stops. The same `campground-detail-panel` opens for each.
- Say "about 6 mi from the route", not "6 mi detour". It's straight-line distance.
- **Add as stop** puts it between the right two stops: `addStop`, then `reorder_trip_stops` with the new stop directly before `insert_before_stop_id`, or last when that is null. The UI does no distance arithmetic of its own: the provider's road miles and the saved line are different scales. On routes that double back the guess can be wrong, so the arrows still work.
- If the reorder fails after the add, reload the stops and say it was added at the end.

### Done when

- A known campground near a seeded route is found at 20 miles, one outside isn't, and a stop already in the trip never is.
- The function uses the location index on a cross-country route. Record the time against the full campground data.
- Adding a mid-route result puts it in the right place, including on a seeded route where one leg's road miles are far longer than its saved line, and one with a no-location stop.
- A search with an old hash, or after the start point is cleared, returns "no current route".

---

## Applies to every part

- **Migrations:** UTC timestamp names, later than the latest hosted version. Merge in Campsites, then push through `outdoor-db` with the owner's go. The loop never writes or applies them.
- **Functions and secrets:** deployed and set by hand, with the owner's go. Function before UI.
- **Loop checks never call the provider.** Seed a trip with a saved route, and stub the function's answer in browser checks.
- **Existing checks to update:** `map-check` (it opens the trip map) and `help-check` (every bold label in Help must exist in the app).
- **Help:** extend "Plan a trip" in each part's UI task.
- **Scope record:** `CLAUDE.md` limits new features to those the owner approved, so add this to spec 1's **Fixes** and amend the Favorites and Trips spec.
- **Account deletion:** everything hangs off `trips`, so the existing cascade removes it. Prove it with a test.

## Out of scope

- **Gear packing lists on trips.** On hold (owner, 2026-12-26).
- RV or truck routing. Missing height and weight data could send someone under a low bridge.
- Address search, turn-by-turn directions, live traffic, best-order suggestions.
- Trip sharing, weather, calendar or GPX export, journal.
- Dump stations, water and other services near the route.

## Defaults that stand unless the gate or the owner objects

1. 50 new routes a day per user.
2. No site-wide daily stop: the provider's own refusal is enough, because the page falls back to straight lines.
3. Moving the start point deletes the saved route even when the rounded point stays the same. That costs one extra provider call and keeps the deletion rule simple.
4. Exact wording and placement on phones are settled in each part's plan, from measured widths.
