Status: describes draft 37c4022; F1 and F2 are fixed in the next commit. F1: the start panel says when a save that moves the point begins (`moving`), and the old route goes then; case 7 holds the save back and fails it. F2: case 14 reads the body of every request the check makes. Found while fixing them: a save that ended after the page was left asked for a route (case 12), and leaving mid-zoom logged a Leaflet error (case 17); both fixed.

# Plan adversary: `/home/shawn/worktrees/campsites-task26-plan/ralphloop/task.md`, round 1, 2026-12-29

**Verdict:** 0 High, 2 Med, 0 Low. Architect can fix: 2. Decision for the gate: 0.

## Findings

### F1. Saving a changed start point leaves the old route visible until the save finishes
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 26, Step 4, items 3, 7 and the `applyStart` replacement
- **Failure:** `TripStartComponent.store()` emits `changed` only after `setStart()` succeeds. Until then, `applyStart()` has not called `dropRoute()`, so a slow save leaves the old route, start marker and miles on screen after the camper presses Save or Clear start point. This conflicts with the Phase 2 behavior requiring the old route to drop before the start change is saved.
- **Fix:** Add a pre-save notification so the page drops the route as soon as the start change is submitted. Specify how the page handles a failed save, and include the needed component file in the task’s file list.
- **Evidence:** confirmed (read `TripStartComponent.store()` and the planned `applyStart()` flow).

### F2. Case 14 checks request bodies from only a subset of route calls
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 26, Step 6, `trip-route-check.mjs` case 14 and Review Focus 31
- **Failure:** The checker copies `fn.calls` into `sent` only in cases 1 and 2, then case 14 checks only `sent`. A request with extra fields during a retry, reorder, failure or another case could pass even though the plan requires that every request send only `{ tripId }`.
- **Fix:** Collect and validate every recorded route request across the whole check, requiring its body to contain exactly `tripId` and the expected trip id.
- **Evidence:** confirmed (read `trip-route-check.mjs`; `sent.push(...fn.calls)` appears only in cases 1 and 2).

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | F1, F2 |
| 2 Interfaces | clean |
| 3 Dark code | F1 |
| 4 Verification | F1, F2 |
| 5 Snippets | not run: read-only review; no SQL in the plan and no SQL check output was provided |
| 6 Loop fit | clean |
| 7 Defaults and retro | clean |
| 8 Blast radius | clean |
| 9 Free pass | F1 |