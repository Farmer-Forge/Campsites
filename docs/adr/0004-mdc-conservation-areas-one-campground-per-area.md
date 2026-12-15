# One Campground per MDC Conservation area, and MDC outranks OSM

MDC's camping layer has 619 Camping points on 234 Conservation areas: Sugar Creek alone has 16. We make **one Campground per Conservation area** (Shawn, 2026-12-13), not one per Camping point, so the Finder lists "Sugar Creek Conservation Area" once rather than 16 near-identical cards. That matches how a state park is one Campground. Its pin is the area's **representative Camping point**: the one nearest the average of its points, so the pin is always a real place to camp, never the middle of a lake. Its description gives the count of marked spots, and its website is MDC's page for the area.

Because a large area's camping can sit kilometres from our pin, the usual duplicate rule (300 m and a similar name) misses OSM's copies of the same place. **An OSM row is a duplicate of a live MDC Campground within 10 km whose normalized name appears, as whole words, inside the OSM row's normalized name.** (Whole words, so "Bell Conservation Area" never claims "Campbell Conservation Area".) The real Nodaway Valley copy sits 5.13 km from MDC's pin, which is why it's 10 km and not 5. Both syncs apply the rule, so a copy stays retired whichever runs last. MDC wins because it's the agency's own list.

MDC rows are retired, never deleted, like OSM's (ADR 0003, extended in `0029`), with the same guard. A User-added campground that matches an MDC area outranks it, because a Moderator approved that place on purpose.

Design: `~/plans/2026-12-13-campsites-name-search-and-suggestions-design.md` on Lisa, Part A.
