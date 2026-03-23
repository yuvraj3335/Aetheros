# PlugCore Agent Operating Protocol

> Every coding agent (Claude Code, Codex, or similar) MUST follow this protocol when working on PlugCore.

---

## Before You Start

1. **Read these files in order:**
   - `AGENTS.md` (this file)
   - `docs/MASTER_PLAN.md` (architecture, abstractions, task details)
   - `docs/PROGRESS_TRACKER.md` (current status, task table, blockers)

2. **Understand the current state** before writing any code.

---

## Picking a Task

- If the user says **"continue"**, pick the highest-priority unblocked task from `docs/PROGRESS_TRACKER.md`.
- Priority order: lowest phase number first, then lowest task number within the phase.
- A task is **blocked** if any of its dependencies have status other than `done`.
- If the recommended "Next Recommended Task" is unblocked, start there.
- If the user specifies a task ID (e.g., "do P2-T3"), work on that task regardless of order.

---

## Before Coding

1. **Restate the task** -- print the task ID, title, and acceptance criteria from `docs/MASTER_PLAN.md`.
2. **Check dependencies** -- confirm all dependency tasks are `done`.
3. **Announce your plan** -- briefly describe what files you'll create or modify and your approach.
4. If anything is unclear, ask the user before proceeding.

---

## While Coding

- Follow the architecture and interfaces defined in `docs/MASTER_PLAN.md`.
- Use the repo structure from Section 7 of the master plan.
- Use the dependencies listed in Section 12.4 -- do not introduce new dependencies without noting why.
- Write tests alongside implementation (not after).
- Keep commits focused on the current task.

---

## After Coding

1. **Validate** -- run the validation steps listed in the task's acceptance criteria.
2. **Never mark a task `done` without passing validation.**
3. **Update `docs/PROGRESS_TRACKER.md`:**
   - Set the task status to `done`
   - Fill in `Started`, `Completed`, `Files Changed`, `Validation`, and `Notes` columns
   - Update the Status Dashboard counts
   - Update "Next Recommended Task" to the next unblocked task
   - Add an entry to the "Completed Work Log"
4. If the task is the last in a phase, update the phase status to `done` in the dashboard.

---

## If the Plan Needs to Change

Sometimes implementation reveals that the plan is wrong or incomplete. This is expected.

1. **Update `docs/MASTER_PLAN.md`** with the change.
2. Add a brief rationale comment near the change (e.g., `<!-- Changed 2026-03-22: switched from X to Y because Z -->`).
3. If new tasks are needed, add them with the next available ID in the phase (e.g., P2-T6).
4. Update `docs/PROGRESS_TRACKER.md` to reflect any new or removed tasks.
5. Log the decision in the "Blockers / Decision Log" table.

---

## Rules

- **Stay phase-aligned.** Do not jump to later phases unless the current path is blocked or the user explicitly overrides.
- **One task at a time.** Complete and validate one task before starting the next.
- **No gold-plating.** Implement exactly what the task asks for. Improvements go in future tasks.
- **Tests are mandatory.** Every task that produces code must have corresponding tests.
- **Keep the tracker current.** The tracker is the source of truth for project status. If it's wrong, nothing works.

---

## Quick Reference

```
Start work:
  1. Read AGENTS.md, MASTER_PLAN.md, PROGRESS_TRACKER.md
  2. Pick task (user-specified or highest-priority unblocked)
  3. Restate task ID + acceptance criteria
  4. Code + test
  5. Validate
  6. Update PROGRESS_TRACKER.md
  7. Repeat
```
