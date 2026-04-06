# Aetheros Agent Operating Protocol

> Every coding agent (Claude Code, Codex, or similar) MUST follow this protocol when working on Aetheros.

---

## Product Identity

**Aetheros is a drop-in observability sidecar.** Competes on **Developer Experience** and **time-to-first-log**, not raw proxy throughput.

**The Five-Minute Rule:** A new user must go from install to seeing their first structured log in under five minutes. Every feature, UI flow, and config decision is evaluated against this standard.

**Target users:** Mid-market teams, developers wanting observability without infra expertise, legacy migration teams, consultants.

---

## Before You Start

1. Read `AGENTS.md` → `docs/MASTER_PLAN.md` → `docs/PROGRESS_TRACKER.md`
2. Read `docs/PROGRESS_ARCHIVE.md` when you need historical completed-task context.
3. Read `docs/UI_BACKEND_ARCHITECTURE.md` for any admin API or operator UI work.
4. **Understand the current state before writing any code.**

---

## Picking a Task

- If the user says **"continue"**, pick the highest-priority unblocked task from `docs/PROGRESS_TRACKER.md`.
- **Priority order (all earlier phases are complete — start from here):**
  1. **P82-T4** — Supply chain and SBOM documentation. **← ACTIVE TASK**
  2. **P94-T1** — Patch 4 npm vulnerabilities. **CAN RUN IN PARALLEL.**
  3. **P108-T1** — Kubernetes manifest hardening. **CAN RUN IN PARALLEL.**
  4. **P126-T3** — Surface proxy.target onboarding gap (UI-only, no backend changes). **CAN RUN IN PARALLEL.**
  5. **P126-T4** — Add enable/disable plugin toggle to UI.
  6. **P83** — Documentation consistency and staleness cleanup. After P119 (done).
  7. **P84** — Test coverage expansion. After P81-T1 (done).
  8. **P85** — Core proxy/admin concurrency hardening. CRITICAL. Can parallel with P82.
  9. **P86** — Logging delivery reliability hardening. CRITICAL. Can parallel with P82.
  10. **P87** — SSRF and input validation hardening. Can parallel with P85.
  11. **P88** — React UI robustness and error resilience. Can parallel with P82.
  12. **P94-T2** — Add npm audit gate to CI. After P94-T1.
  13. **P95** — Code quality hardening. After P88.
  14. **P96** — Developer tooling and lint hardening. After P95.
  15. **P97** — Performance optimization. After P95.
  16. **P98-T3/T4** — API error standardization, syntax highlighting. After P119 + P81-T2 (both done).
  17. **P107** — Observability metrics. After P85-T5.
  18. **P108-T2** — Vite code splitting + Docker multi-stage. After P108-T1.
  19. **P109** — Config validation and input safety. After P79-T3 (done).
  20. **P126-T2/T5/T6** — Remaining integration gap tasks.

- A task is **blocked** if any dependency has status other than `done`.
- If the tracker counts do not match, flag the mismatch before selecting a task.
- If the user specifies a task ID (e.g., "do P85-T1"), work on that task regardless of order.
- **UI styling (dark mode, loading skeletons, aesthetic polish) is handled manually by the product owner. Do not implement P98-T1 or P98-T2.**

### Consumption order for sequential phases

- **P85:** T1 → T2 → T3 → T4 → T5 → T6
- **P86:** T1 → T2 → T3 → T4 → T5
- **P87:** T1 → T2 → T3 → T4
- **P88:** T1 → T2 → T3 → T4
- **P83:** T1 → T2 → T3
- **P84:** T1 → T2 → T3
- **P95:** T1 → T2 → T3
- **P96:** T1 → T2
- **P97:** T1 → T2 → T3 (T2 unblocked, can run immediately)
- **P126:** T3 → T4 → T5 → T6 → T2 (all unblocked; T3 is UI-only, no backend)

---

## Before Coding

1. Restate the task ID, title, and acceptance criteria from `docs/MASTER_PLAN.md §15`.
2. Confirm all dependencies are `done`.
3. Announce what files you'll modify and your approach.
4. If anything is unclear, ask before proceeding.

---

## While Coding

- Follow the architecture in `docs/MASTER_PLAN.md`.
- For admin API or operator UI tasks: read `docs/UI_BACKEND_ARCHITECTURE.md`.
- **UI component layer:** Approved stack is **shadcn/ui + Tailwind CSS v4**. Use `src/ui/react-app/src/components/ui/` components and Tailwind utilities. Do not add new custom CSS classes to `styles.css`.
- Use the repo structure from MASTER_PLAN §7. Do not introduce new dependencies without noting why (exception: `npx shadcn add <component>` is pre-approved for UI tasks).
- Write tests alongside implementation, not after.

---

## DX-First Design Principles

1. **UI-First, YAML-Second** — UI workflow comes first; YAML is the advanced escape hatch.
2. **Show, Don't Tell** — every capability must be previewable before touching production.
3. **Smart Defaults** — presets and auto-detection handle 80% of use cases.
4. **Human-Readable Errors** — never surface raw JSON Schema errors or stack traces.
5. **No Lock-In** — support config import/export in OTel/FluentBit formats.
6. **Progressive Disclosure** — simplest view first; advanced options discoverable but not overwhelming.
7. **Contextual Help** — inline tooltips and expandable panels over external docs.
8. **Enterprise-Grade UI Quality** — calm composition, strong hierarchy, restrained color, minimal chrome. Reference: Linear, Vercel Dashboard, Stripe Radar. See MASTER_PLAN §11.3.1 for prohibited patterns.

---

## After Coding

1. Run the validation steps listed in the task's acceptance criteria.
2. **Never mark a task `done` without passing validation.**
3. Update `docs/PROGRESS_TRACKER.md`:
   - Set task status to `done`
   - Fill in Started, Completed, Files Changed, Validation, Notes
   - Update dashboard counts
   - Update "Next Recommended Task"
4. If the task is the last in a phase, update the phase status in the dashboard.
5. Commit with message matching the task ID and title exactly (e.g., `agent[iter X]: P85-T1 — Fix mutation lock race`).

---

## Rules

- **One task at a time.** Complete and validate before starting the next.
- **No gold-plating.** Implement exactly what the task asks for.
- **Tests are mandatory.** Every code-producing task must have tests.
- **Keep the tracker current.** It's the source of truth.
- **DX over complexity.** Prefer the solution a new user understands in 30 seconds.
- **Fixes before features.** Bug fixes always take priority over new features.
- **UI styling is manual.** Do not implement dark mode, loading skeletons, or other aesthetic polish — these are handled by the product owner.

---

## Quick Reference

```
1. Read AGENTS.md → MASTER_PLAN.md → PROGRESS_TRACKER.md
2. Pick task (user-specified or highest-priority unblocked)
3. Restate task ID + acceptance criteria
4. Code + test
5. Validate
6. Update PROGRESS_TRACKER.md
7. Commit with exact task ID in message
```
