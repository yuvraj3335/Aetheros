# Aetheros Review Protocol

> **Purpose:** Run a separate post-build audit and bug-fix workflow without replacing `AGENTS.md` or [`docs/PROGRESS_TRACKER.md`](./PROGRESS_TRACKER.md).
> **Activation:** This workflow is active only when the user prompt explicitly says `Review mode` and instructs the agent to read this file and [`docs/REVIEW_TRACKER.md`](./REVIEW_TRACKER.md) after the normal repo docs.
> **Status:** Independent from the original implementation tracker. This workflow does not reconcile the unfinished Phase 8 entries in `docs/PROGRESS_TRACKER.md`; it tracks post-build audit/fix work separately.
> **Baseline as of 2026-03-22:** `npm test` = 392 passed, 21 skipped, 3 skipped files; `npm run build` = passes; `npm run lint` = fails with 19 errors and 2 warnings.

## Canonical Prompt

Use this prompt to start each review/fix run:

```text
Review mode.

Read:
- AGENTS.md
- docs/MASTER_PLAN.md
- docs/PROGRESS_TRACKER.md
- docs/REVIEW_PROTOCOL.md
- docs/REVIEW_TRACKER.md

Follow docs/REVIEW_PROTOCOL.md exactly.
Pick the Next Recommended Slice from docs/REVIEW_TRACKER.md.

For this slice, perform a deep senior-engineer audit and bug-fix pass.
You must cover:
- dead code
- unused imports
- over-engineered abstractions
- duplicated logic
- missing or incomplete implementations
- syntax errors
- logical bugs
- backward compatibility issues
- style/convention mismatches
- broken, unreachable, or inconsistent code paths
- runtime failure risks

Do a practical reasoning pass, not just linting:
- mentally dry-run key flows
- trace real call paths
- inspect data flow across files
- verify module-boundary assumptions
- identify fragile code, hidden coupling, and unclear behavior

Report only issues grounded in the code.
Label uncertain items as likely issues, not facts.

Then fix confirmed bugs directly in code:
- prefer the smallest correct patch
- preserve public behavior unless broken
- avoid unnecessary refactors
- remove dead code or unused imports only when safe
- preserve backward compatibility where possible

This run must make material progress.
Do not spend the run on tiny doc edits, cosmetic cleanup, or trivial file churn.
Tracker updates are required, but they do not count as the main accomplishment.
Close the slice only if you ship a meaningful leap in correctness, stability, runtime safety, or real cleanup.

Run:
- npm run lint
- npm run build
- npm test

Update docs/REVIEW_TRACKER.md with:
- slice status
- findings
- confirmed bugs fixed
- safe cleanup applied
- validation
- next recommended slice

Stop after one slice.
```

## Read Order and Scope

Every review-mode run must read these files in this order:

1. `AGENTS.md`
2. `docs/MASTER_PLAN.md`
3. `docs/PROGRESS_TRACKER.md`
4. `docs/REVIEW_PROTOCOL.md`
5. `docs/REVIEW_TRACKER.md`

Rules:

- `AGENTS.md` remains the build-task protocol and is not replaced by this workflow.
- This protocol applies only because the user explicitly invoked review mode.
- Review exactly one tracker slice per run.
- Scope the audit to the current slice, but inspect adjacent modules when needed to confirm call-path or boundary bugs.
- Separate findings into `confirmed` and `likely`.
- Fix only confirmed bugs unless a likely issue becomes confirmed during validation.

## Bug Review

Review this codebase thoroughly and act like a senior software engineer performing a deep code audit.

Analyze it for:

- dead code
- unused imports
- over-engineered abstractions
- duplicated logic
- missing pieces or incomplete implementations
- syntax errors
- logical bugs
- backward compatibility issues
- places where the implementation does not match the current project style or conventions
- code paths that look broken, unreachable, or inconsistent
- areas that may fail at runtime even if they look fine statically

Do a practical reasoning pass, not just surface-level linting:

- mentally dry-run key flows
- identify what is likely to break in real usage
- point out mismatches between modules, interfaces, or assumptions
- call out fragile code, hidden coupling, and places where behavior is unclear or contradictory

For every issue found, provide:

- the file and relevant function/class
- the category of issue
- why it is a problem
- how confident you are
- the exact fix or refactor you recommend

Then summarize:

- the highest-risk issues
- the most unnecessary complexity
- the easiest cleanup wins
- anything that should be fixed before shipping

Rules:

- Be critical and concrete.
- Do not give generic advice.
- Only mention issues that are grounded in the actual code.
- If something looks suspicious but you are not fully certain, label it clearly as a likely issue rather than stating it as fact.

## BUG FIX Followup

Take the audit findings as input, and actually fix the bugs, not just describe them.

Behave like a senior engineer responsible for shipping a correct patch.

Your job is to:

- inspect the codebase end-to-end within the active slice
- mentally dry-run the important execution paths
- validate the previously reported issues
- identify root causes
- make the actual code changes needed to fix them
- keep fixes consistent with the current code style and architecture
- avoid unnecessary refactors unless they are required for correctness

When fixing, take all of this into account:

- dead code
- unused imports
- over-engineered abstractions
- broken logic
- syntax issues
- runtime failure risks
- incomplete implementations
- hidden edge cases
- mismatched assumptions between modules
- backward compatibility concerns
- style inconsistencies with the existing codebase
- whether the current fix aligns with how the rest of the project is written

Do not stop at static review. Reason through how the code actually executes:

- trace real call paths
- check data flow between files
- verify assumptions at module boundaries
- inspect edge cases and failure states
- confirm whether each reported issue is a real bug before changing it
- fix confirmed bugs directly in code

Rules for fixes:

- prefer the smallest correct patch
- preserve public behavior unless that behavior is clearly broken
- do not introduce new abstractions unless necessary
- do not rewrite large sections just to make the code cleaner
- remove dead code only when you are confident it is truly unused
- remove unused imports and obvious cleanup where safe
- preserve backward compatibility wherever possible
- if a bug cannot be fixed safely without a broader change, say so clearly and isolate the minimal safe patch

## Material Progress Requirement

Every slice must produce material engineering progress, not trivial churn.

Required interpretation:

- doc-only edits, tiny cosmetic edits, or isolated lint cleanup are not enough unless they directly unblock a real correctness fix
- tracker/doc updates are mandatory, but they never count as the main accomplishment of a run
- safe cleanup is secondary work, not the primary goal
- a slice should close only when it makes a clear leap in correctness, stability, runtime safety, or removal of real brokenness
- if a run finds only tiny cleanups and no meaningful fix, keep the slice open and record the result in the tracker

## Per-Run Execution Rules

For each run:

1. Read the five required docs in order.
2. Pick the `Next Recommended Slice` from `docs/REVIEW_TRACKER.md`.
3. Restate the slice ID, title, scope, validation target, and material progress target before changing code.
4. Audit only that slice, while following real execution paths through adjacent files as needed.
5. Separate findings into `confirmed` and `likely`.
6. Fix confirmed bugs with the smallest correct patch.
7. Apply safe cleanup only when it is clearly secondary to the main fix.
8. Run full validation:
   - `npm run lint`
   - `npm run build`
   - `npm test`
9. Update `docs/REVIEW_TRACKER.md`:
   - slice status
   - dates
   - findings
   - confirmed bugs fixed
   - safe cleanup applied
   - validation
   - next recommended slice
10. Stop after one slice.

Close a slice as `done` only if:

- it shipped at least one meaningful correctness, stability, runtime-safety, or real cleanup improvement for that slice
- all confirmed findings from that run are fixed or explicitly deferred with rationale
- `npm run lint`, `npm run build`, and `npm test` pass
- the tracker has been fully updated

## Required Output Format

Every review-mode run must use this structure in the final response.

### Confirmed Bugs Fixed

For each bug:

- Location
- Failure scenario
- Root cause
- Patch
- Why this fix works
- Compatibility notes

### Likely Issues Deferred

List only slice-relevant issues that remain suspicious but unconfirmed, with a brief reason they were not fixed in the current run.

### Safe Cleanup Applied

Use only when applicable:

- unused imports removed
- dead code removed
- redundant logic simplified
- over-engineered code reduced where safe

### Validation

Include the results of:

- `npm run lint`
- `npm run build`
- `npm test`

### Tracker Updated

State what was updated in `docs/REVIEW_TRACKER.md`, including the next recommended slice.
