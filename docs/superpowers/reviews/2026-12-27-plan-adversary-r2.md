Status: describes draft f074092; F4 fixed in the next commit (cleanup deletes only the check's own four names; a planted "Zzcheck Someone Else" row survived a run). Codex; last round for Tier M.

# Plan adversary: `ralphloop/task.md`, round 2, 2026-12-27

**Verdict:** 0 High, 0 Med, 1 Low. Architect can fix: 1. Decision for the gate: 0.

| Previous finding | Status |
|---|---|
| F1 | fixed |
| F2 | fixed |
| F3 | fixed |
| F4 | still open |
| F5 | fixed |

## Findings

### F4. The check cleanup can delete local rows it did not create
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 24, Step 8; `ralphloop/suggest-check.mjs`, `cleanUp()`
- **Failure:** Cleanup deletes every suggestion named `Zzcheck%` and every `user:` campground named `Zzcheck%`. If a local row uses that prefix but wasn’t created by this check, it will be deleted.
- **Fix:** Restrict cleanup to the check’s specific fixture names or identifiers, while preserving recovery from an interrupted run.
- **Evidence:** confirmed (read `cleanUp()` and the check’s fixture names)

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean |
| 2 Interfaces | clean |
| 3 Dark code | clean |
| 4 Verification | clean |
| 5 Snippets | not run: no SQL-check output was supplied; TypeScript snippets weren’t compiled from a replayed plan tree |
| 6 Loop fit | F4 |
| 7 Defaults and retro | clean: Suggestion editing and withdrawal are explicitly out of scope; no retro file was supplied |
| 8 Blast radius | F4: cleanup can affect other rows in the local database |
| 9 Free pass | clean |