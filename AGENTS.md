# Aetheros Agent Protocol

> **Read this -> `docs/MASTER_PLAN.md` -> `docs/PROGRESS_TRACKER.md` before starting any task.**

---

## What Aetheros Is

Drop-in observability sidecar. Node.js HTTP proxy + Fastify admin API (`:9090`) + React operator UI. UI styling is product-owner controlled, so agents must not do visual redesign work.

UI stack: React 19 + Vite + shadcn/ui + Tailwind CSS v4 at `src/ui/react-app/`. Backend: `src/admin/`, `src/core/`, `src/plugins/`, `src/config/`, `src/rules/`, `src/hub/`. OpenAPI contract: `openapi/admin-api.yaml`.

---

## Picking A Task

If the user says **"continue"**, pick the highest-priority unblocked task from `docs/PROGRESS_TRACKER.md`.

**Priority (top = do first):**

1. `P136-T1` — Authenticate hub registration, inventory, and fanout routes
2. `P136-T2` — Validate registered admin URLs and block SSRF-by-registration
3. `P136-T3` — Add an explicit advertised admin URL and fleet credential model
4. `P139-T1` — Move heartbeat leases under hub control
5. `P139-T2` — Add transport timeouts to outbound admin fanout and CLI calls
6. `P139-T3` — Bound fleet fanout concurrency and stop re-probing the whole fleet on every refresh
7. `P140-T1` — Repair the React auth/shell test harness reset path
8. `P140-T2` — Fix live-updates shell regressions exposed once the harness is green
9. `P137-T1` — Surface-aware navigation and route gating
10. `P137-T2` — Hub-aware shell status and query model
11. `P137-T3` — Expose OIDC session state and logout in the UI
12. `P137-T4` — Use the per-instance hub health endpoint in Fleet UI
13. `P138-T1` — Finish startup docs for auth and fleet modes
14. `P138-T2` — Update in-product guide copy for hub mode and auth recovery

**Sequential within phases:**

- `P136`: `T1 -> T2 -> T3`
- `P137`: `T1 -> T2 -> T3`, with `T4` starting after `T1`
- `P138`: `T1 -> T2`
- `P139`: `T1 -> T2 -> T3`
- `P140`: `T1 -> T2`

Historical roadmap phases, completed work logs, retired UI redesign tasks, and the old `P128`/`P129` quality-slice programme now live in `docs/PROGRESS_ARCHIVE.md`. `docs/QUALITY_SLICE_PLAN.md` is historical reference only; do not send agents there unless the user explicitly asks for archived quality-slice context.

---

## Executing A Task

1. State the task ID plus acceptance criteria from `docs/MASTER_PLAN.md`.
2. Confirm dependencies are done.
3. Code and write tests. Tests are mandatory for every code task.
4. Validate per the criteria (`npm test`, `npm run lint`, `npm run build`, or focused suites as required).
5. **Never mark done without passing validation.**

---

## After The Task

1. Remove the completed task row from `docs/PROGRESS_TRACKER.md`.
2. Update the phase pending count in the dashboard table.
3. Update the header pending total.
4. Append the completion note to `docs/PROGRESS_ARCHIVE.md`.
5. If the phase is fully done, add a short milestone line to `docs/COMPLETED_TASKS.md`.
6. Commit with a message like: `agent[iter X]: P136-T1 - Secure fleet hub registration`

---

## Hard Rules

- **No UI styling.** Dark mode, skeletons, aesthetic polish, or design-system churn are not active agent work.
- **UI changes must match the existing design system exactly.** Use existing primitives from `src/ui/react-app/src/components/ui/` and established layout patterns from existing routes.
- **One task at a time.** Complete and validate it before moving on.
- **Security and trust-boundary bugs come before scale work; scale work comes before UX/docs polish.**
- **Validation honesty matters.** If the harness is broken or a suite is not trustworthy, fix or document that before claiming coverage.
- **Do not introduce new deps** without noting why.
