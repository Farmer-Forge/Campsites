Status: describes draft 75849cb; F1 is a false positive (one `*/`, same text built on the stack), F2 fixed in the next commit.

# Plan adversary: `ralphloop/task.md`, round 1, 2026-12-23

**Verdict:** 1 High, 1 Med, 0 Low. Architect can fix: 2. Decision for the gate: 0.

## Findings

### F1. The `namePicked` replacement contains an extra comment terminator
- **Severity:** High
- **For:** architect can fix
- **Where:** Task 23, Step 4
- **Failure:** The replacement has `*/` twice after the method’s JSDoc comment. Applied literally, the second terminator is invalid TypeScript, so lint and the production build fail.
- **Fix:** Remove the extra `*/` from the replacement and update the plan’s self-review evidence if the corrected text changes the tested tree.
- **Evidence:** reasoning only

### F2. Previous results remain pickable while a new query is debouncing
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 23, Step 3
- **Failure:** For an input of three or more characters, `onInput` leaves the previous `matches` and `open` state intact until the new request returns. After searching one name, a user can type a different query and pick a result for the old query during the 250 ms debounce or while the new request is pending.
- **Fix:** Specify that changing the query immediately hides or clears old matches until the current query returns; add a break test that attempts to pick an old result during that interval.
- **Evidence:** reasoning only

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean — no database changes in this plan; the existing public search RPC is used as specified |
| 2 Interfaces | F1 — the literal Step 4 replacement is invalid TypeScript |
| 3 Dark code | F2 — pending-query behavior leaves old results visible and actionable |
| 4 Verification | F2 — the listed break tests do not cover picking an old result while a new query is pending |
| 5 Snippets | not run: no named SQL-check output applies; the plan’s Self-Review Notes provide build and check evidence, but this review did not execute snippet checks |
| 6 Loop fit | clean — one task/PR, `doloop.sh` only, no human-only step inside the loop, and no real infrastructure mutation |
| 7 Defaults and retro | clean for supplied defaults; no retro input was provided |
| 8 Blast radius | clean — app service and Finder UI only; no shared schema or infrastructure change |
| 9 Free pass | F1, F2 |