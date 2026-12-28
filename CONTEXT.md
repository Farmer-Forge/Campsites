# Campsites

Find public campgrounds near you and plan trips around them.

## Language

### Campgrounds

**Campground**:
A place to camp, from one Source, at one Location.
_Avoid_: site, campsite (a campsite is a pitch inside a Campground), facility

**Source**:
The public feed a Campground comes from (NPS, RIDB, OSM or MDC), or `user` for a User-added campground.
_Avoid_: provider, origin, agency (an agency is who manages the land)

**State-run campground**:
A Campground run by a state agency (a state park, state forest, state recreation area or Conservation area). They come from OSM or MDC, with the agency `STATE`.
_Avoid_: state campground (ambiguous with a Campground's State), state park (not every one is a park)

**Retired campground**:
A Campground its Source no longer lists, or that turned out to be a duplicate or not state-run. Hidden from search, kept in favorites and trips. Only OSM and MDC campgrounds are retired, and none is ever deleted.
_Avoid_: deleted, removed, inactive, closed (a retired campground may still be open; OSM just no longer lists it)

**User-added campground**:
A Campground created by approving a Suggestion (Source `user`). It wins over a later OSM or MDC copy of the same place, and it isn't retired.
_Avoid_: community campground, custom campground, manual campground

**Conservation area**:
A tract of land the Missouri Department of Conservation (MDC) owns and manages for the public. One Conservation area with camping is one Campground.
_Avoid_: CA (in prose), MDC area, wildlife area

**Camping point**:
One place MDC marks for camping inside a Conservation area. A Conservation area has one or more; they're not Campgrounds.
_Avoid_: campsite, camping site, spot

**Suggestion**:
A signed-in user's request to add a Campground Campsites doesn't have. It's pending until a Moderator approves or rejects it. People see "Pending", "Added" and "Not added".
_Avoid_: add request, submission, ticket, report

**Moderator**:
A user whose role is `moderator` or `admin` and who isn't suspended.
_Avoid_: reviewer, approver

**Saved filter**:
A named set of Finder filters (agencies, Where, Park, Miles) a user keeps on their account and applies in one click. It holds no location: "near me" is wherever you are.
_Avoid_: saved search (suggests alerts), preset

**Not in a national park**:
The Park filter's choice for campgrounds with no park code (every RIDB and OSM campground).
_Avoid_: no park (state campgrounds are in state parks)

**Sync run**:
One fetch of one Source for one state, with its counts (`osm_sync_runs`).
_Avoid_: import, job (the job is the cron entry that starts runs)

**Searchable campground**:
A Campground with a known Location; ones placed at 0,0 by their Source are not searchable.
_Avoid_: valid campground, active campground

**Where filter**:
The search control that limits results to chosen States or regions.
_Avoid_: state filter (that's the RPC parameter), region picker

### Trips

**Trip**:
A named, ordered list of Stops a user plans to drive, seen only by its owner. It may have a Start point and a start date.
_Avoid_: itinerary, journey, route (a route is the road between Stops)

**Stop**:
One Campground on a Trip, at one place in its order. The same Campground can be a Stop on many Trips.
_Avoid_: destination, waypoint (a waypoint is Google's word for a point in a link), leg (a leg is the drive between two points)

**Start point**:
Where a Trip's drive begins: a location with an optional name, often someone's home, so only the Trip's owner ever sees it. It isn't a Stop.
_Avoid_: origin, home, first stop

**Start area**:
The Start point rounded to a 5 km grid. It's all the route provider is ever told about where a Trip begins, so a Route leaves from here.
_Avoid_: approximate start, fuzzy start

**Route**:
The road a Trip takes from its Start area, if it has one, through its Stops in order. A Trip has at most one, and any change to its points removes it.
_Avoid_: directions, itinerary, path

**Leg**:
The part of a Route between two places next to each other on it, with its miles and driving time. A Stop with no known Location is passed over.
_Avoid_: segment (the provider's word), hop

**Nights**:
How many nights a camper stays at a Stop, 1 unless changed. 0 means passing through without staying.
_Avoid_: days, duration, length of stay

### A Campground's state

**State**:
The US state a Campground is in, the one the Where filter uses. Decided by, in order: a State override, then the Location state (outside the Border margin), then the Source state.
_Avoid_: stored state, effective state, final state

**Source state**:
The state the Source's address gave for a Campground, which may be missing or name a mailing office elsewhere.
_Avoid_: feed state, address state, original state

**Location state**:
The state whose boundary contains a Campground's Location.
_Avoid_: geo state, computed state, GPS state

**State override**:
A state an admin chose for a Campground by hand; it outranks everything else until an admin clears it, even if the Location later changes.
_Avoid_: lock, correction, manual state

**Border margin**:
The distance (1 km) from a Source state's edge within which the Source state is kept even when the Location state differs.
_Avoid_: tolerance, buffer

**State reason**:
Why a Campground's State has its value: from the Source, filled in or overridden by Location, kept near a border, set by an admin, or left as it was because there was no Location, no boundary or no boundary data.
_Avoid_: state status, state source

**State log**:
The record of every time a Campground's State or State reason changed, kept so wrong results can be found and fixed by hand.
_Avoid_: audit log, history
