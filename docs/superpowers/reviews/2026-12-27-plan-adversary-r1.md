Status: describes the first draft; F3 fixed in the next commit. F1 is wrong: the two closing braces are the unchanged lines after the replaced block (the replay of this plan's text equals the tested tree, which builds), and the replacement is now brace-balanced anyway. F2 is wrong: the pattern is meant literally, and the command prints 1 with the route and 0 on `main` without it; it now uses `grep -F` to say so. F4 not changed: the prefix is reserved by the check's header, it refuses any database that isn't local, and a fixed prefix is what lets a run clean up after one that was killed. Sweep 7's lifecycle note: added to Out of Scope.

# Plan adversary: `ralphloop/task.md`, round 1, 2026-12-27

**Verdict:** 2 High, 1 Med, 1 Low. Architect can fix: 3. Decision for the gate: 1.

## Findings

### F1. Step 4 leaves the new Angular control-flow blocks unclosed
- **Severity:** High
- **For:** architect can fix
- **Where:** Task 24, Step 4, `finder.component.html` replacement
- **Failure:** The replacement opens `@if (suggesting(); as start)` and `@defer (on immediate)`, but ends after the component tag without closing either block. The template won’t compile, so the step’s build check fails.
- **Fix:** Add the closing braces for both blocks to the replacement.
- **Evidence:** confirmed (read the full replacement)

### F2. Step 1’s `grep` check always expects a match that basic grep won’t find
- **Severity:** High
- **For:** architect can fix
- **Where:** Task 24, Step 1
- **Failure:** `grep -c 'admin|moderation|login' vercel.json` uses basic regular expressions, where `|` is literal. Against the listed route pattern it prints `0`, contradicting `# expect: 1`; the step therefore blocks even when the route is present.
- **Fix:** Use extended regex, such as `grep -Ec 'admin|moderation|login' vercel.json`, or check the exact moderation route entry.
- **Evidence:** reasoning only

### F3. The plan both forbids database writes and requires a check that writes
- **Severity:** Med
- **For:** architect can fix
- **Where:** Global Constraints → Data; Task 24, Step 8
- **Failure:** The global rule says to reach the database with `psql`, “for reads,” while Step 8 requires `suggest-check.mjs`, which writes and deletes local database rows. A worker following the global constraint cannot run a required check that the plan itself calls for.
- **Fix:** State explicitly that the check may write only its local `Zzcheck` test rows and restore the moderator’s suspended flag; keep the restriction against other database writes.
- **Evidence:** confirmed (read the constraint and the check’s cleanup/write code)

### F4. The check’s cleanup can delete unrelated local rows with a matching name
- **Severity:** Low
- **For:** architect can fix
- **Where:** Task 24, Step 8; `ralphloop/suggest-check.mjs`, `cleanUp()`
- **Failure:** Cleanup deletes every suggestion named `Zzcheck%` and every `user:` campground named `Zzcheck%`, including rows that the check did not create. A pre-existing local row with that prefix is lost.
- **Fix:** Give each run a unique prefix and delete only rows recorded as created by that run, or otherwise verify that every targeted row belongs to the check.
- **Evidence:** reasoning only

## Sweeps

| Sweep | Result |
|---|---|
| 1 Security | clean |
| 2 Interfaces | clean |
| 3 Dark code | F1, F2 |
| 4 Verification | F1, F2 |
| 5 Snippets | not run: no SQL was supplied for this plan and no SQL-check output was provided; code snippets were not compiled |
| 6 Loop fit | F3, F4 |
| 7 Defaults and retro | Low finding F5 omitted: the Suggestion workflow has no delete operation, while the project default says full CRUD unless explicitly exempted. The plan should name this lifecycle model as an exception. No retro file was supplied. |
| 8 Blast radius | F3, F4 |
| 9 Free pass | F1, F2, F3, F4 |