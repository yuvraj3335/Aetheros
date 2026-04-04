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
   - `docs/PROGRESS_TRACKER.md` (current status, active task table, blockers)
   - `docs/PROGRESS_ARCHIVE.md` (historical completed/superseded task detail when you need older roadmap context)
   - `docs/UI_BACKEND_ARCHITECTURE.md` (if your task touches admin API or operator UI — architecture direction, migration phases P59–P63, and reusable agent prompt)
   - `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` (required for any operator-UI, navigation, layout, typography, workflow, or visual-quality task — **read Section 9 in full for any P124 or P114–P119 task; it contains the owner's blunt diagnosis of every systemic problem that must be fixed**)

2. **Understand the current state** before writing any code.

---

## Picking a Task

- If the user says **"continue"**, pick the highest-priority unblocked task from `docs/PROGRESS_TRACKER.md`.
- **Priority order (strictly enforced):**
  1. ~~**Code-health fixes (P54–P57)** — all done.~~
  2. ~~**Shipped-code improvements (P51–P53)** — all done.~~
  3. ~~**Post-launch operator UI correctness and stability (P71)** — done.~~
  4. ~~**Post-launch operator UI redesign and polish (P72–P75)** — done.~~
  5. ~~**Review carry-forward follow-through (P76–P77)** — done.~~
  6. ~~**Post-review architecture and testability hardening (P78–P79)** — done.~~
  7. ~~**UI design maturity and premium polish (P80)** — done.~~
  8. ~~**Layout architecture and information density reset (P89–P92)** — done.~~
  9. ~~**Enterprise UI recovery audit and planning correction (P99)** — done.~~
  10. ~~**Enterprise UI recovery programme (P100–P106)** — PARTIAL SUCCESS. P106-T2 certification invalidated by 2026-04-04 re-audit.~~
  11. ~~**Admin auth + UI integration and security hardening (P81)** — COMPLETE.~~
  12. ~~**Enterprise UI Recovery II: Truth reset and roadmap correction (P110)** — done.~~
  13. ~~**Enterprise UI Recovery II: Shell navigation and route architecture recovery (P111)** — done.~~
  14. ~~**Enterprise UI Recovery II: Typography and alignment system replacement (P112)** — done.~~
  15. ~~**Enterprise UI Recovery II: Shell/page-template/container reset (P113)** — done.~~
  16. ~~**Operational doc maintenance (P125)** — done. Historical tracker detail now lives in `docs/PROGRESS_ARCHIVE.md`; `docs/PROGRESS_TRACKER.md` is kept under the agent-readable size target.~~
  17. ~~**shadcn/ui + Tailwind migration: Infrastructure setup (P120)** — DONE (both T1 and T2 complete).~~
  18. ~~**shadcn/ui + Tailwind migration: Atomic component migration (P121)** — DONE (both T1 Badge/Button/Input/Select and T2 Card/Table/Dialog/Tabs complete).~~
  19. **shadcn/ui + Tailwind migration: Shell and layout migration (P122)** — migrate shell.tsx and page-templates.tsx to Tailwind utilities + shadcn Sheet. **← ACTIVE UI TASK (P122-T1)**
  20. **shadcn/ui + Tailwind migration: CSS cleanup and certification (P123)** — strip styles.css to token layer; all component CSS deleted; migration certified.
  21. **Post-migration standards re-audit and visual alignment (P124)** — re-verify P111–P113 standards (nav, typography, containers, shell chrome) survived the migration; bring the full UI to the Vercel/GitHub/Linear minimal enterprise aesthetic; **bold improvements beyond P111–P113 baselines are explicitly permitted** — product is in active development.
  22. **Enterprise UI Recovery II: Dashboard first-impression rebuild (P114)** — one dominant CTA (no-traffic), one primary evidence block (with-traffic). **Uses shadcn/ui; begins after P124.**
  23. **Enterprise UI Recovery II: Runtime operations surface recovery (P115)** — evidence-first events, row-first channels, denser delivery/spillover/metrics/simulator. Uses shadcn/ui.
  24. **Enterprise UI Recovery II: Guided workflow recovery (P116)** — one authoring column, summary-before-code review, separate output templates. Uses shadcn/ui.
  25. **Enterprise UI Recovery II: Policy library and config-review recovery (P117)** — editor above fold, library-first reuse/processing. Uses shadcn/ui.
  26. **Enterprise UI Recovery II: Discovery, catalog, and help recovery (P118)** — category-led capabilities, compare/select recipes, single-purpose learn. Uses shadcn/ui.
  27. **Enterprise UI Recovery II: Final certification (P119)** — route-by-route R1–R8 certification. Final UI gate.
  28. **Enterprise security posture and IAM foundation (P82)** — secure-by-default evaluation, RBAC, CSRF threat model, SBOM. Can parallel with the UI migration (P120–P124) and content rebuild (P114–P119) tracks.
  29. **Documentation consistency and staleness cleanup (P83)** — stale V1 problem statements, obsolete agent prompt references, cross-reference numbering. After P119.
  30. **Test coverage expansion for enterprise scenarios (P84)** — auth E2E, broader route coverage, WCAG accessibility foundation.
  31. **Core proxy/admin concurrency hardening (P85)** — CRITICAL: mutation lock race condition, SSE pump/close race, proxy stream truncation, memory leaks, backpressure, timer/promise leak, rule count limit, HTTP agent keepAliveTimeout. Can parallel with the UI migration and content rebuild tracks.
  32. **Logging delivery reliability hardening (P86)** — CRITICAL: no circuit breaker, silent event drops, config hot-reload race, credential leak in errors, ReDoS, sampling drops, spillover deadlock, HTTP sink state race, inspector overflow. Can parallel with the UI migration and content rebuild tracks.
  33. **SSRF and input validation hardening (P87)** — proxy/transport URLs not validated against private IPs, XFF log poisoning, config file path traversal, CRLF header injection, YAML anchor alias DoS. Can parallel with P85.
  34. **React UI robustness and error resilience (P88)** — no error boundaries, no fetch timeout, unsafe API response access, SSE reconnection limits, SSE buffer size cap, React Query retry count, no destructive action confirmation dialogs, no form validation, hard-coded event limit. Can parallel with the UI migration and content rebuild tracks.
  35. **⚠️ Dependency security patching (P94)** — 4 active npm vulnerabilities. **CAN RUN IMMEDIATELY in parallel** — no UI dependencies.
  36. **Code quality and maintainability hardening (P95)** — rules engine ReDoS gap, type cast audit, large file decomposition. After P88.
  37. **Developer tooling and lint hardening (P96)** — ESLint React hooks + jsx-a11y, CLI structured logging. After P95.
  38. **Performance optimization (P97)** — policy resolution caching, benchmarking suite. After P95 (can parallel with P96).
  39. **Frontend polish for enterprise UX (P98)** — dark mode CSS, loading skeletons, API error shape, syntax highlighting. After P119 + P81-T2.
  40. **Observability metrics and monitoring foundation (P107)** — proxy/plugin/rule metrics. After P85-T5.
  41. **Deployment manifest and build hardening (P108)** — K8s, Vite code splitting, Docker multi-stage. **CAN RUN IN PARALLEL** — no UI dependencies.
  42. **Config validation and input safety hardening (P109)** — numeric range validation, API key checks, CLI TLS verification. After P79-T3.
  42. ~~**Enterprise reliability features (P40–P43)** — all done.~~
  43. ~~**DX-first features (P44–P50)** — all done.~~
- Within the same priority tier, use phase number order then task number order.
- A task is **blocked** if any of its dependencies have status other than `done`.
- If the recommended "Next Recommended Task" is unblocked, start there.
- If the tracker header counts do not match the Status Dashboard counts, flag the mismatch before selecting a task. Do not trust the next-task pointer until the count drift is resolved.
- If the user specifies a task ID (e.g., "do P2-T3"), work on that task regardless of order.
- **Never start a new feature task (P40+) while any code-health fix (P54–P57) or shipped-code improvement (P51–P53) task is still pending and unblocked.**
- **Never start a redesign task (P72+) while the operator-UI bug-hardening task `P71-T1` is still pending and unblocked.**
- The post-P50 redesign slices were refined from a live browser audit of every top-level route. Consume them in order: shared system (`P72-T1`) → shell/navigation (`P73-T1`) → dashboard/first-run (`P73-T2`) → runtime analytics (`P73-T3`) → setup/outputs (`P74-T1`) → configuration authoring (`P74-T2`) → discovery surfaces (`P74-T3`) → polish/responsive hardening (`P75-T1`) → guardrails/doc refresh (`P75-T2`).
- After `P75`, continue the review carry-forward tasks in order: product-truth docs (`P76-T1`) → full-suite stability (`P76-T2`) → runtime truth (`P77-T1`) → delivery/perf follow-through (`P77-T2`).
- After `P77`, continue the post-review hardening tasks in order: shutdown parity (`P78-T1`) → logging plugin modularization (`P78-T2`) → test megafile decomposition (`P79-T1`) → browser E2E harness (`P79-T2`) → admin composition/lifecycle isolation (`P79-T3`).
- After `P79`, continue the UI design maturity tasks in order: enterprise design audit and anti-pattern sweep (`P80-T1`) → dashboard/runtime premium redesign (`P80-T2`) → guided workflow/form premium redesign (`P80-T3`) → discovery/shell/alignment hardening (`P80-T4`).
- **P80 quality gate:** Every P80 task requires manual browser review of its target routes against the seven acceptance criteria in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.3 before the task can be marked done. Passing functional regressions is necessary but not sufficient. The agent must explicitly state which acceptance criteria each reviewed route passes or fails.
- After `P80`, continue the deep UI architecture rework in order: dashboard info-architecture reduction (`P89-T1`) → setup two-column reset (`P89-T2`) → sidebar noise reduction (`P89-T3`) → typographic scale enforcement (`P90-T1`) → alignment grid enforcement (`P90-T2`) → dominant workspace enforcement (`P91-T1`) → progressive disclosure (`P91-T2`) → spacing normalization (`P92-T1`) → edge state refinement and final premium audit (`P92-T2`).
- **P89–P92 quality gate:** Same as P80 — every task requires live browser review against the seven acceptance criteria in Section 11.3 of `docs/UI_BACKEND_ARCHITECTURE.md`. Additionally, P89–P92 tasks must meet the supplementary depth criteria in Section 11.7: measurable section count limits, alignment grid compliance, dominant workspace percentage, and spacing scale adherence. The agent must state specific measurements (e.g., "Dashboard has 4 top-level sections, dominant workspace occupies ~65% of viewport") — generic "passed criteria 1-7" claims without measurements are insufficient. The `playwright-cli` tool is available in the Codex environment — MUST be used for before/after screenshots on every P89–P92 task. Read `/Users/yuvrajmuley/.codex/skills/playwright/SKILL.md` first.
- **P89–P92 Playwright CLI requirement (mandatory):** Every P89–P92 task MUST use the `playwright-cli` tool to take screenshots of all 15 affected routes + global shell BEFORE making changes (to document baseline violations) and AFTER changes (to verify measurements). The **15 operator routes in scope** are: / (Dashboard), /capabilities, /setup, /recipes, /learn, /channels, /outputs, /events (Event Inspector), /simulator (Payload Simulator), /delivery, /spillover, /metrics, /reuse, /processing, /configuration — plus the persistent shell (sidebar + topbar). The agent must report D1–D8 depth criterion measurements derived from those screenshots. A task MUST NOT be marked done without Playwright CLI screenshot evidence.
- `P93` is **superseded** by the broader recovery programme. Do not implement `P93` directly. Its original concerns are now absorbed by `P100`, `P104`, and `P105`.
- After `P92`, the first enterprise UI recovery programme (`P99–P106`) ran and materially improved the product. However, the **2026-04-04 re-audit invalidated `P106-T2`'s certification**. `P100–P106` are reclassified as **partial success**.
- **Recovery II structural phases (`P110–P113`)** are complete. The active UI path is now the **shadcn/ui + Tailwind migration (`P120–P123`)**, followed by the post-migration re-audit (`P124`), then the content rebuild phases (`P114–P119`) which use shadcn/ui components exclusively. Execute in order: Tailwind/shadcn infrastructure (`P120-T1` → `P120-T2`) → atomic component migration (`P121-T1` → `P121-T2`) → shell/layout migration (`P122-T1` → `P122-T2`) → CSS cleanup/certification (`P123-T1` → `P123-T2`) → **post-migration re-audit and aesthetic alignment** (`P124-T1` → `P124-T2`) → dashboard rebuild (`P114-T1`) → runtime ops recovery (`P115-T1` → `P115-T2`) → guided workflow recovery (`P116-T1` → `P116-T2`) → policy library/config-review (`P117-T1` → `P117-T2`) → discovery/catalog/help (`P118-T1` → `P118-T2`) → final certification (`P119-T1` → `P119-T2`).
- **P124 creative mandate:** PlugCore is a product under active development and trial — **no UI design decision is locked or frozen**. Agents executing `P124-T2` and all subsequent UI tasks (`P114–P119`) have explicit permission to make substantial layout, visual, density, colour, and UX improvements if the result is measurably better than the current state. The target aesthetic is **Vercel dashboard / GitHub UI / Linear app** — clean, minimal, confident, data-forward, purposeful use of space. Do not be conservative about UI changes in the name of preserving P111–P113 patterns. The R1–R8 criteria are quality floors (no long navs, no detached rails, no boxy cards, strong hierarchy) — not constraints against improvement. A complete UI revamp that passes R1–R8 and looks better is always the right call.
- **P110–P119 recovery gate:** Every task requires a fresh read of `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` **Section 8** (2026-04-04 re-audit) plus before/after Playwright screenshots at `1440x1600` and `430x1200` for all affected routes. Agents must measure against the **R1–R8 criteria** defined in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.11.7. Generic claims like "looks cleaner", "passes criteria", or "no further changes needed" are insufficient and will be invalidated.
- **Stronger guardrails for Recovery II:**
  - **No long top-level navs.** Desktop primary nav must have ≤10 destinations (R1). Secondary routes become deep-link aliases or contextual tabs.
  - **No detached right rails.** Support rails must stay ≤24% width and feel connected to the main workspace, not bolted on.
  - **No duplicate review summaries.** Zero duplicated summary blocks above the fold on any route (R4).
  - **No equal-weight hero layouts.** Every route must have one dominant focal point. Stacked modules of equal visual weight are prohibited on the initial viewport.
  - **No code blocks as the first focal point.** On review/config surfaces, summary and decision-support framing must precede raw JSON/YAML/code (R6).
  - **No premature certification.** `P119-T2` is the only task that can certify the UI as enterprise-grade. All previous tasks are structural improvements, not certification gates.
- `P82` (security), `P85–P86` (concurrency/reliability), `P94` (dependency patching), and `P108` (deployment hardening) can run in parallel with the UI migration (`P120–P124`) and content rebuild (`P114–P119`) tracks because they have no UI dependencies.
- After `P119`, continue with documentation cleanup (`P83`), test coverage (`P84`), and frontend polish (`P98`, which now depends on `P119` instead of `P106`).
- `P83` (documentation cleanup) starts after `P119` because the documentation baseline must first reflect the stabilized Recovery II architecture. Consume: V1 banner + agent prompt (`P83-T1`) → numbering dedup (`P83-T2`) → stale path cleanup (`P83-T3`).
- `P84` (test expansion) depends on `P81-T1` for auth E2E. Consume: auth E2E (`P84-T1`) → broader route coverage (`P84-T2`) → WCAG foundation (`P84-T3`).
- `P85` (core concurrency hardening) and `P86` (delivery reliability) are the highest-severity code-level fixes and can run in parallel with `P81`. They have no dependency on UI design work. Consume P85: mutation lock (`P85-T1`) → SSE race/timeout (`P85-T2`) → proxy stream/backpressure (`P85-T3`) → state atomicity/type safety (`P85-T4`) → pipeline timer leak/rule limits (`P85-T5`). Consume P86: circuit breaker + alerting (`P86-T1`) → hot-reload atomicity + sink cleanup (`P86-T2`) → credential sanitization + ReDoS (`P86-T3`) → sampling + shutdown flush (`P86-T4`) → spillover lock/HTTP sink atomicity/inspector bounds (`P86-T5`).
- `P87` (SSRF hardening) can run in parallel with P85. Consume: SSRF URL validation (`P87-T1`) → XFF IP validation (`P87-T2`) → config path traversal/CRLF injection (`P87-T3`).
- `P88` (UI robustness) can run in parallel with `P81`. Consume: error boundaries + fetch timeout (`P88-T1`) → API safety + SSE resilience (`P88-T2`) → destructive action confirmation/form validation/event pagination (`P88-T3`).
- `P94` (dependency patching) can run **immediately in parallel with P111–P119** — no UI dependencies, no code blockers. Consume: patch vulnerabilities (`P94-T1`) → add audit gate to CI (`P94-T2`).
- `P95` (code quality hardening) can start after P88 completes. Consume: rules engine ReDoS + caching (`P95-T1`) → type cast audit (`P95-T2`) → large file decomposition (`P95-T3`).
- `P96` (developer tooling) starts after P95. Consume: ESLint rule expansion (`P96-T1`) → CLI structured logging (`P96-T2`).
- `P97` (performance) can run in parallel with P96 after P95. Consume: policy resolution cache (`P97-T1`) → stale src/redis/ reference cleanup (`P97-T2`) → benchmarking suite (`P97-T3`).
- `P98` (frontend polish) starts after P119 and P81-T2. Consume: dark mode CSS (`P98-T1`) → loading skeletons (`P98-T2`) → API error standardization (`P98-T3`) → syntax highlighting (`P98-T4`).
- `P107` (observability metrics) starts after P85-T5. Consume: request/response metrics (`P107-T1`) → config/rule metrics (`P107-T2`).
- `P108` (deployment hardening) can run **immediately in parallel with P111–P119** — no UI dependencies. Consume: K8s manifest hardening (`P108-T1`) → Vite code splitting + Docker multi-stage (`P108-T2`).
- `P109` (config validation) starts after P79-T3, can run in parallel with P85–P88. Consume: numeric/API key validation (`P109-T1`) → CLI TLS/URL validation (`P109-T2`).

---

## Before Coding

1. **Restate the task** -- print the task ID, title, and acceptance criteria from `docs/MASTER_PLAN.md`.
2. **Check dependencies** -- confirm all dependency tasks are `done`.
3. **Announce your plan** -- briefly describe what files you'll create or modify and your approach.
4. If anything is unclear, ask the user before proceeding.

---

## While Coding

- Follow the architecture and interfaces defined in `docs/MASTER_PLAN.md`.
- If touching admin API or operator UI, follow `docs/UI_BACKEND_ARCHITECTURE.md` — it defines the target architecture (React/Vite SPA on Fastify), explicit non-goals (no Vue/Svelte/Angular, no GraphQL, no WebSocket), design quality standards (Section 11), and the migration phase your task fits into.
- **UI component layer (P120 onwards):** The approved UI stack is **shadcn/ui + Tailwind CSS v4**. For tasks P120–P123 and all subsequent UI tasks (`P114–P119`, `P98`, etc.), use shadcn/ui components (`src/ui/react-app/src/components/ui/`) and Tailwind utility classes. Do **not** add new custom CSS classes to `styles.css` after P120 — new styles go in Tailwind utilities or shadcn component variants. `styles.css` will contain only `:root` CSS variable token definitions once P123 is complete.
- If touching operator UI recovery work (`P124` or `P114–P119`), read `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` **Section 8** (2026-04-04 re-audit) **and Section 9** (pre-migration comprehensive diagnosis — 8 systemic problems, aesthetic target, preservation requirements) before making any changes. Measure against R1–R8 criteria in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.11.7. **Section 9 is mandatory, not optional** — it contains the owner's explicit list of what is ugly, what is wrong, and what the aesthetic target is. Do not rationalize weak design choices or skip problems because R1–R8 technically passes.
- Use the repo structure from Section 7 of the master plan.
- Use the dependencies listed in Section 12 -- do not introduce new dependencies without noting why. Exception: shadcn/ui component additions via `npx shadcn add <component>` are pre-approved for P120–P123 and all subsequent UI tasks.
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

### 8. Enterprise-Grade UI Quality
The operator UI must present as serious, premium software. A senior engineer evaluating PlugCore for enterprise adoption must not find the UI a liability. Every page must meet the seven acceptance criteria in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.3: readable hierarchy, minimal chrome, calm status communication, consistent alignment, a single dominant focal point, and production-grade controls. The prohibited patterns in Section 11.4 — box accumulation, equal-weight composition, label-above-value card grids, badge inflation, nested section chrome — must not appear anywhere in the product. Visual maturity is a first-class quality gate, not a deferred polish concern.

For the Recovery II programme (`P110–P119`), this rule is stricter: do not default to generic cards, side-by-side equal-weight panels, large JSON/config blocks as the first focal point, long top-level navs, detached right rails, duplicate review summaries, or equal-weight hero layouts. Dense operational surfaces need purpose-built row architecture. Guided flows need premium review-before-apply framing with summary-before-code ordering. Catalog pages must read like product surfaces, not documentation tables. Every implementation task must measure against R1–R8 criteria in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.11.7.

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
5. **Commit your work:**
   - **CRITICAL:** Your commit message MUST exactly match the Task ID and Title of the task you just completed (e.g., `agent[iter X]: P122-T1 — Migrate shell to shadcn/ui`).
   - NEVER use a commit message for a task you did not actually work on. Double-check the Task ID before committing.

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
- **Roadmap continuity.** The repo roadmap is now pre-seeded through `P124` and `P114–P119`. Consume those tasks in priority order (fixes → improvements → UI bug hardening → audited UI redesign slices → review carry-forward follow-through → post-review architecture/testability hardening → UI design maturity → UI visual depth architecture P89–P92 → enterprise UI recovery P99–P106 (partial success) → Recovery II structural P110–P113 → shadcn/ui migration P120–P123 → post-migration re-audit P124 → content rebuilds P114–P119 → security hardening → features) unless the user explicitly redirects. Do not skip ahead to invent new work while seeded tasks remain.
- **Design quality is a first-class quality gate.** For the Recovery II phases `P114–P119` and the post-migration audit `P124`, the enterprise design standards in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.11 and the 2026-04-04 re-audit findings in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` Section 8 are non-negotiable. Do not ship a task that passes functional tests but leaves long top-level navs, detached right rails, duplicate review summaries, equal-weight hero layouts, code blocks as the first focal point, weak navigation, generic boxed composition, timid typography, inconsistent alignment, dense-surface clutter, or under-designed review/config surfaces in place on target routes. Agents must measure against R1–R8 criteria and report specific visual evidence, not generic pass claims.
- **UI is fair game for bold improvement.** PlugCore is under active development and trial — **no UI design decision is locked**. For any UI task (`P124`, `P114–P119`, `P98`), if a complete revamp of a route's layout, composition, or visual style results in a measurably better experience (cleaner hierarchy, stronger data connection, better alignment, more confidence-inspiring aesthetics), make the change. The target is **Vercel/GitHub/Linear-style minimal professional**: clean typography, data-forward layouts, minimal chrome, purposeful whitespace, strong visual hierarchy. Do not preserve existing patterns out of caution if the result is better. R1–R8 are quality floors to pass, not ceilings to stay beneath.

---

## Quick Reference

```
Start work:
  1. Read AGENTS.md, MASTER_PLAN.md, PROGRESS_TRACKER.md, and PROGRESS_ARCHIVE.md when historical completed-task context is needed
  2. Pick task (user-specified or highest-priority unblocked)
  3. Restate task ID + acceptance criteria
  4. Code + test
  5. Validate
  6. Update PROGRESS_TRACKER.md
  7. Repeat
```
