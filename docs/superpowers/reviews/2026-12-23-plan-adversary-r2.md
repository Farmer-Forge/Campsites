Status: describes draft 3613e9b; F1 and F2 fixed in the next commit (old rows dropped in onInput, close() cancels pending work, check case 10); F3 is decision D1 for the gate.

# Plan adversary: `ralphloop/task.md`, round 2, 2026-12-23

**Verdict:** 0 High, 3 Med, 0 Low. Architect can fix: 2. Decision for the gate: 1.

| Previous finding | Status |
|---|---|
| F1 | fixed |
| F2 | still open |

## Findings

### F1. Old results can be reopened and picked with the keyboard during a new search
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 23, Step 3
- **Failure:** `onInput` closes the dropdown but retains the previous `matches` while a new query is pending. Pressing ArrowDown sets `open` to true whenever those matches exist, allowing a user to pick a result for the old query. Case 10’s check that the rows are hidden does not cover reopening them through the keyboard.
- **Fix:** Clear or invalidate old matches when the query changes, or prevent keyboard navigation until the current query’s results arrive. Add a break test that types a new query, presses ArrowDown before its response, and verifies that no old result can be opened or picked.
- **Evidence:** reasoning only

### F2. A pending response can reopen the dropdown after blur
- **Severity:** Med
- **For:** architect can fix
- **Where:** Task 23, Step 3
- **Failure:** `close()` closes the dropdown but does not invalidate a pending timer or request. If the input blurs before that search finishes, `run()` can later set `open` to true and show the dropdown while the input is unfocused.
- **Fix:** Invalidate pending work on blur, or track focus and only open results while focused. Add a break test that blurs during a pending search and confirms its response does not reopen the dropdown.
- **Evidence:** reasoning only

### F3. The no-match state omits the “Suggest it” link required by Part B
- **Severity:** Med
- **For:** decision for the gate
- **Where:** Task 23, “No ‘Suggest it’ link” and Out of Scope
- **Failure:** Part B says the no-match state shows “Suggest it” and specifies its signed-out login return behavior. The plan explicitly omits the link because Part C is not being built, so the implementation will not match the binding Part B behavior.
- **Fix:** Gate: decide whether Part B requires the link before Part C exists. Options are to include a working link/return path in this task or approve the omission until Part C; the architect’s default is omission, as stated in the plan.
- **Evidence:** confirmed (Part B, “No match” paragraph)

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean — no database changes; the plan uses the existing search RPC |
| 2 Interfaces | clean |
| 3 Dark code | F1, F2 |
| 4 Verification | F1, F2 — the cited tests do not cover keyboard reopening of stale results or reopening after blur |
| 5 Snippets | not run: read-only review; no SQL or named SQL-check output applies. Self-Review Notes report lint/build and check runs on the extracted tree |
| 6 Loop fit | clean — one task/PR, `doloop.sh` only, QC is for Shawn, and no production mutation is in the loop |
| 7 Defaults and retro | clean for supplied defaults; no retro input was provided |
| 8 Blast radius | clean — frontend changes only; the existing public RPC is read-only |
| 9 Free pass | F1, F2, F3 |