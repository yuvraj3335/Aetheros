# PlugCore Agent Operating Protocol

> Every coding agent (Claude Code, Codex, or similar) MUST follow this protocol when working on PlugCore.

---

## Product Identity

**PlugCore is a drop-in observability sidecar**, not an enterprise edge proxy. It competes on **Developer Experience (DX)** and **time-to-first-log**, not on raw proxy throughput.

**Core positioning:** The observability tool where you can see what you're doing. Traditional log shippers are blind YAML configs with no preview and no visual feedback. PlugCore shows you everything.

**Target users:**
- Mid-market teams without dedicated platform engineering
- Developers who want observability without becoming infrastructure experts
- Legacy migration teams modernizing old apps without code changes
- Consultants wiring up observability for client projects quickly

**The Five-Minute Rule:** A new user must go from install to seeing their first structured log in under five minutes. Every feature, UI flow, and config decision should be evaluated against this standard.

---

## Before You Start

1. **Read these files in order:**
   - `AGENTS.md` (this file)
   - `docs/MASTER_PLAN.md` (architecture, abstractions, task details)
   - `docs/PROGRESS_TRACKER.md` (current status, task table, blockers)
   - `docs/UI_BACKEND_ARCHITECTURE.md` (if your task touches admin API or operator UI — architecture direction, migration phases P59–P63, and reusable agent prompt)

2. **Understand the current state** before writing any code.

---

## Picking a Task

- If the user says **"continue"**, pick the highest-priority unblocked task from `docs/PROGRESS_TRACKER.md`.
- **Priority order (strictly enforced):**
  1. **Code-health fixes (P54–P57)** — bugs, dead code, error handling, duplication
  2. **Shipped-code improvements (P51–P53)** — refactoring and structural debt
  3. **Post-launch operator UI correctness and stability (P71)** — state drift, stale data, hydration, trust, and workflow bugs
  4. **Post-launch operator UI redesign and polish (P72–P75)** — design system simplification, flatter workflows, analytics-dashboard refinement, regression guardrails
  5. **Review carry-forward follow-through (P76–P77)** — product-truth docs, review-blocking validation stability, runtime truth, and delivery/perf follow-up
  6. **Post-review architecture and testability hardening (P78–P79)** — shutdown parity, admin composition, plugin modularization, test decomposition, browser E2E
  7. **Enterprise reliability features (P40–P43)** — new features
  8. **DX-first features (P44–P50)** — new features
- Within the same priority tier, use phase number order then task number order.
- A task is **blocked** if any of its dependencies have status other than `done`.
- If the recommended "Next Recommended Task" is unblocked, start there.
- If the user specifies a task ID (e.g., "do P2-T3"), work on that task regardless of order.
- **Never start a new feature task (P40+) while any code-health fix (P54–P57) or shipped-code improvement (P51–P53) task is still pending and unblocked.**
- **Never start a redesign task (P72+) while the operator-UI bug-hardening task `P71-T1` is still pending and unblocked.**
- The post-P50 redesign slices were refined from a live browser audit of every top-level route. Consume them in order: shared system (`P72-T1`) → shell/navigation (`P73-T1`) → dashboard/first-run (`P73-T2`) → runtime analytics (`P73-T3`) → setup/outputs (`P74-T1`) → configuration authoring (`P74-T2`) → discovery surfaces (`P74-T3`) → polish/responsive hardening (`P75-T1`) → guardrails/doc refresh (`P75-T2`).
- After `P75`, continue the review carry-forward tasks in order: product-truth docs (`P76-T1`) → full-suite stability (`P76-T2`) → runtime truth (`P77-T1`) → delivery/perf follow-through (`P77-T2`).
- After `P77`, continue the post-review hardening tasks in order: shutdown parity (`P78-T1`) → logging plugin modularization (`P78-T2`) → test megafile decomposition (`P79-T1`) → browser E2E harness (`P79-T2`) → admin composition/lifecycle isolation (`P79-T3`).

---

## Before Coding

1. **Restate the task** -- print the task ID, title, and acceptance criteria from `docs/MASTER_PLAN.md`.
2. **Check dependencies** -- confirm all dependency tasks are `done`.
3. **Announce your plan** -- briefly describe what files you'll create or modify and your approach.
4. If anything is unclear, ask the user before proceeding.

---

## While Coding

- Follow the architecture and interfaces defined in `docs/MASTER_PLAN.md`.
- If touching admin API or operator UI, follow `docs/UI_BACKEND_ARCHITECTURE.md` — it defines the target architecture, explicit non-goals (no React/Vue/Svelte, no GraphQL, no WebSocket, no external CSS), and the migration phase your task fits into.
- Use the repo structure from Section 7 of the master plan.
- Use the dependencies listed in Section 12 -- do not introduce new dependencies without noting why.
- Write tests alongside implementation (not after).
- Keep commits focused on the current task.

---

## DX-First Design Principles

These principles apply to every feature, UI flow, and config surface you build. They are non-negotiable.

### 1. UI-First, YAML-Second
The operator UI is the primary configuration surface. YAML is the advanced escape hatch for power users. When building operator-facing features, the UI workflow comes first. If a feature can only be configured through YAML, it is not done.

### 2. Show, Don't Tell
Every capability must be visible and previewable. If an operator cannot see the effect of a configuration change before it hits production traffic, the feature is incomplete. Use the event inspector, payload simulator, privacy preview, and dry-run patterns already established in the codebase.

### 3. Smart Defaults Over Configuration
Minimize the number of decisions a user has to make. Presets, auto-detection, and sensible defaults should handle 80% of use cases. Advanced configuration should be available but never required for basic operation.

### 4. Human-Readable Errors
Never surface raw JSON Schema validation errors, cryptic error codes, or stack traces to operators. Every error message should explain what went wrong in plain English and suggest a fix.

### 5. No Lock-In Anxiety
Support config import/export in standard formats. Make it easy to adopt PlugCore and easy to migrate away. This builds trust and accelerates adoption.

### 6. Progressive Disclosure
Show the simplest view first. Advanced options should be discoverable but not overwhelming. A first-time user seeing 50 configuration fields will close the tab. A first-time user seeing "Pick your preset" and "Where do you want your logs?" will stay.

### 7. Contextual Help Over External Docs
Put help content where the user needs it — inline tooltips, expandable panels, "Learn more" links. Users should not need to leave the product to understand it.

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
- **DX over complexity.** When choosing between a more powerful feature and a simpler one, prefer the one a new user can understand in 30 seconds.
- **Fixes before features.** Bug fixes and code-health work (P54–P57) always take priority over new features (P40–P50). Never start a new feature while a fix task is pending and unblocked.
- **Bug trust before polish.** In the post-P50 operator UI refinement work, complete `P71-T1` before starting the visual redesign and polish phases `P72–P75`.
- **Roadmap continuity.** The repo roadmap is now pre-seeded through `P79`. Consume those tasks in priority order (fixes → improvements → UI bug hardening → audited UI redesign slices → review carry-forward follow-through → post-review architecture/testability hardening → features) unless the user explicitly redirects. Do not skip ahead to invent new work while seeded tasks remain.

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
