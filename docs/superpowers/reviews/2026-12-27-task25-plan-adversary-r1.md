Status: describes draft ba5eeca. F1 is fixed in the next commit: Save is one update (`TripsService.setStart(tripId, change)`), and `trip-check` case 2 requires one request.

# Plan adversary: `ralphloop/task.md`, round 1, 2026-12-27

**Verdict:** 0 High, 1 Med, 0 Low. Architect can fix: 0. Decision for the gate: 1.

## Findings

### F1. Saving the start point and date can leave a partial save
- **Severity:** Med
- **For:** decision for the gate
- **Where:** Task 25, Steps 2–3
- **Failure:** On a trip where both fields change, `store()` saves the start point first, emits the change, then saves the date in a separate request. If the date request fails, the panel stays open and reports a failed save even though the start point was saved and the page changed. The failure check stubs every PATCH to fail, so it does not catch this sequence.
- **Fix:** Gate: decide whether Save must persist both fields together or whether partial-save behavior is acceptable; the plan’s current default is two sequential updates. If partial saves are acceptable, specify how the panel and page should represent that outcome and add a check where only the second update fails.
- **Evidence:** reasoning only

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean |
| 2 Interfaces | clean |
| 3 Dark code | F1 |
| 4 Verification | F1 |
| 5 Snippets | Not run: `node_modules/.bin/esbuild` and `node_modules/.bin/eslint` are absent. No SQL is in Task 25; SQL check output was not needed. |
| 6 Loop fit | clean |
| 7 Defaults and retro | clean; no retro input was provided |
| 8 Blast radius | clean |
| 9 Free pass | F1 |