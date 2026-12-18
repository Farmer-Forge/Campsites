# Campsites Task 21: architect decisions (2026-12-15)

Task 21 is Browse by state (`docs/superpowers/specs/2026-12-15-browse-by-state-design.md`, approved by the Codex gate in round 2). Frontend only. The Codex gate rules on these; only the deploys are Shawn's.

## Must answer before doloop.sh

None.

## Default stands unless the gate objects

D1: **The link is 13px bold with a 24px line,** the size of the buttons it sits beside, in the app's red underlined link style, because it opens another page (task.md: Step 1, item 9). Other: the teal button style, like "Change location".

D2: **The new page's content is at most 1024px wide,** like a list page, not full width (task.md: Step 1, item 4). Other: 760px, as Help.

D3: **"All states" is its own line under "Nearby"** on a state page (task.md: Step 1, item 10), so it doesn't read as one more neighbor. Other: at the end of the Nearby list.

D4: **`help-check.mjs` now expects ten sections, so it fails on `main` until Task 21 merges.** The loop's own gate doesn't run it, and Task 21's Verify step does. Other: make the number depend on a task argument, which no other task needs.

D5: **With the map maximized above 900px, the link is hidden with the rest of the results side** (adversary F1; task.md: "Why each piece"). Other: also show the phone's line while maximized, which takes 20px from the map.

D6: **Every page now opens at its top, not only the state pages** (adversary F2; task.md: Step 1, item 1). The cause is in the app shell, so the fix is one rule there. Other: reset the scroll in the state pages only, and leave the same fault elsewhere.

D7: **Help says "On the Campsites page"** (adversary F5), the name in the header. "Campsite Finder" stays only in the one line Shawn asked for (spec 2, change #8). Other: use it here too.

D8: **Going Back opens a page at its top too** (code review, nit; spec 2 change #9). Before, Back kept whatever position the last page was at, which was no better. The list of states is about one and a third phone screens, so little is lost. Other: remember each page's position and restore it on Back, which is harder where results load late (the Finder).

## To know before the merges (Shawn's go)

Merging this plan's PR rebuilds the site with the same app code. Nothing visible changes until Task 21 merges.
