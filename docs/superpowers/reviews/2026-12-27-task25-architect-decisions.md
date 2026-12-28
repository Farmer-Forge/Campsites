# Campsites Task 25 (trip routes Part A, the pages): architect decisions (2026-12-27)

The part-level calls, D1 to D7 of the approved plan (`~/plans/2026-12-27-campsites-trip-routes-part-a-plan.md` on Lisa), stand: no start marker on our map until Part B; clearing a start point clears its name; "Use my location" is rounded to 5 decimals; nights are shown on every trip; links are labelled by the numbers on the page; the Trips list and Favorites don't change; the last stop's nights change nothing yet. The calls below are new, so they continue that numbering.

## Must answer before the loop runs

None. The database is live, no authorization rule changes, and the loop needs no new secret, port or seed.

## Default stands unless you object

D8: **Clear start point** saves at once, and the panel stays open with the date. It's often a home address, so closing the page after pressing it mustn't leave it saved. Other: it empties the boxes, and Save applies it.
D9: The line, the panel and the Google links sit at the top of the scrolling list of stops, not in the fixed header above it. On a laptop the header can't scroll, so an open panel there would squeeze the stops to nothing. Other: in the header.
D10: Latitude and longitude are plain text boxes, checked by the page. A number box reports "38.1N" as blank, and blank means "no start point", so Save would have erased a saved one. A phone's number keypad has no minus sign on iPhone, and every longitude here needs one. Other: number boxes, as in the Finder.
D11: Save sends the start point and the date in one update, so it can't save half. The approved plan names two service methods, `setStart` and `setStartsOn`; here `setStart(tripId, change)` does both (the adversary's round 1, F1). Other: two requests.
D12: Nights save when the box is left or its arrows are pressed, with no Save button. Changes made while a save is running are sent after it, last one wins. Other: a Save button per stop.
D13: When no stop has a location the page says "No Google link, because we don't have a location: …" instead of showing nothing. The spec only asks for no button. Other: say nothing.
D14: A start point with no name reads "From your start point"; its coordinates show only in the open panel, because the page may be on a shared screen. Other: show the coordinates.
D15: `trip-check.mjs` writes to the local database (Pat's trips named "Zzcheck trip …", removed afterwards) and refuses a `DATABASE_URL` that isn't on the same machine. It never opens Google. Other: none; saving can't be checked without writing.
