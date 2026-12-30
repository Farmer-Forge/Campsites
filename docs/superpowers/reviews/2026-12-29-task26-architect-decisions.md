# Campsites Task 26 (trip routes Part B, the page): architect decisions (2026-12-29)

The part-level calls, B1 to B6 of the approved plan (`~/plans/2026-12-27-campsites-trip-routes-part-b-plan.md` on Lisa), stand: among them, a failed provider call counts towards the day's 50, failures aren't remembered, and B6's rounding of miles and times. The spec settles the wording, the labels and the credit.

## Must answer before the loop runs

None for the gate. One step is Shawn's, and the approved plan already has it (step 11): the live route check, `~/bin/trip-route-live-check.py` on Lisa. This PR doesn't merge and the loop doesn't start until it has passed.

## Default stands unless you object

D1: When the route arrives, the map zooms out to show all of it, unless the camper has a stop open. Draft: that (task.md: Step 3, `fitToRoute`). Other: never move the map.
D2: "Start area (approximate)" is always visible beside its marker, on phones too, where there is no hover. Draft: that (Step 3). Other: only on hover or tap.
D3: A stop with no location says "No location, not in the route" only while a route shows. With straight lines nothing on the page is about a route. Draft: that (Step 4). Other: always.
D4: An answer that doesn't fit the stops on the page counts as `out_of_date`: read the trip again and ask again, at most 3 times, then the "couldn't" message. Draft: that (Step 4, `askRoute`). Other: show the message at once.
D5: While the route is being worked out the page says nothing; the straight lines show. Draft: that. Other: "Working out the route…".
D6: Under two places to join (`no_route`), the page says nothing about routes. The approved plan says so. Draft: that. Other: a sentence.
D7: After a failed save of a stop or start change the page asks for the route again, because the database may or may not have changed. When it didn't change, the saved route comes back at no cost. Draft: that (Step 4, `changingRoute`). Other: put the old route back without asking.
D8: The browser gives up on the function after 30 seconds, twice the function's own limit on the provider. Draft: that (Step 2). Other: no limit.
D9: `trip-route-check.mjs` writes to the local database (Pat's trips named "Zzcheck route …", removed afterwards) and refuses a `DATABASE_URL` that isn't on the same machine. It never reaches the provider. Other: none; a trip's route can't be checked without a trip.
