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
   - `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` (required for any operator-UI, navigation, layout, typography, workflow, or visual-quality task)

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
  7. **UI design maturity and premium polish (P80)** — enterprise-grade visual quality: eliminate prohibited patterns (box accumulation, equal-weight composition, badge inflation, nested section chrome, inconsistent alignment), meet all seven acceptance criteria in Section 11.3 of `docs/UI_BACKEND_ARCHITECTURE.md`
  8. **Layout architecture and information density reset (P89)** — structural JSX/component rework across all 16 routes (Dashboard, Capabilities, Setup, Recipes, Learn, Channels, Outputs, Event Inspector, Payload Simulator, Delivery & Controls, Spillover Ops, Metrics & Alerts, Reusable Config, Processing, Configuration, global shell): reduce dashboard to ≤5 sections, fix authoring-surface two-column duplication, reset discovery/shell/sidebar layout. P80 addressed CSS-level patterns; P89 addresses the layout architecture underneath.
  9. **Typographic hierarchy and alignment grid enforcement (P90)** — strict four-level type scale across all 16 routes, cross-page alignment grid, consistent content left-margins and form label edges across all routes
  10. **Content composition and visual weight rebalancing (P91)** — dominant workspace enforcement on all 16 routes, progressive disclosure for secondary content across Dashboard/Setup/Configuration/Outputs/Reuse/Processing/Event Inspector/Channels/Capabilities/Recipes/Learn, no equal-weight panel competition on initial viewport
  11. **Spacing, edge states, and final premium audit (P92)** — spacing scale normalization across all 16 routes, edge state refinement, comprehensive Playwright CLI screenshot audit at 1440px and 768px for every route — last visual quality gate before IA work
  12. ~~**Enterprise UI recovery audit and planning correction (P99)** — done.~~
  13. **Shell navigation and route architecture recovery (P100)** — rebuild sidebar grouping, nav labels, shell chrome, route hierarchy, and cross-page handoffs so the product is easier to navigate without product knowledge
  14. **Typography, density, and alignment system recovery (P101)** — replace the current type stack with a more polished enterprise-grade system; define stronger hierarchy rules for headings, labels, metadata, counters, helper text, and dense operational content; enforce cross-route alignment rhythm
  15. **Container reduction and canonical page-template recovery (P102)** — remove generic boxed composition patterns, define shell/page templates, normalize whitespace discipline, and stop using bordered containers as the default structure
  16. **Dashboard and runtime operations surface recovery (P103)** — rebuild Dashboard, Channels, Event Inspector, Payload Simulator, Delivery, Spillover, and Metrics so they scan like premium observability/admin surfaces instead of stacked sections
  17. **Guided workflow and config-review recovery (P104)** — redesign Setup, Outputs, Configuration, Templates, and Transforms around premium guided authoring and stronger review-before-apply surfaces
  18. **Discovery, catalog, and learning surface recovery (P105)** — redesign Capabilities, Recipes, and Learn for stronger scanability, clearer ownership, better comparison, and less documentation-table composition
  19. **Visual token refinement and final enterprise certification (P106)** — final cross-product control polish, code/config review treatment, visual-token refinement, and comprehensive route-by-route certification audit
  20. **Admin auth + UI integration and security hardening (P81)** — critical: React UI has no auth integration, admin error leaks, no rate limiting, mTLS audit gap, **zero CORS/security headers/body limits on admin API**, no auth event audit logging
  21. **Enterprise security posture and IAM foundation (P82)** — secure-by-default evaluation, RBAC, CSRF threat model, SBOM
  22. **Documentation consistency and staleness cleanup (P83)** — stale V1 problem statements, obsolete agent prompt references, cross-reference numbering, comment log consolidation
  23. **Test coverage expansion for enterprise scenarios (P84)** — auth E2E, broader route coverage, WCAG accessibility foundation
  24. **Core proxy/admin concurrency hardening (P85)** — CRITICAL: mutation lock race condition, SSE pump/close race, proxy stream truncation, request body listener memory leak, missing backpressure, pipeline timer/promise leak, rule count limit. Can parallel with P81.
  25. **Logging delivery reliability hardening (P86)** — CRITICAL: no circuit breaker, silent event drops, config hot-reload race, credential leak in errors, builtin ReDoS, sampling drops slow 5xx, spillover deadlock risk, HTTP sink state race, inspector overflow. Can parallel with P81.
  26. **SSRF and input validation hardening (P87)** — proxy/transport URLs not validated against private IPs, XFF log poisoning, config file path traversal, CRLF header injection. Can parallel with P81/P85.
  27. **React UI robustness and error resilience (P88)** — no error boundaries, no fetch timeout, unsafe API response access, SSE reconnection limits, no destructive action confirmation dialogs, no form validation, hard-coded event limit. Can parallel with P81.
  28. **⚠️ Dependency security patching (P94)** — 4 active npm vulnerabilities (path-to-regexp HIGH ReDoS, lodash HIGH code injection, fastify MODERATE, brace-expansion MODERATE). All fixable via `npm audit fix`. **CAN RUN IMMEDIATELY in parallel with P100–P106** — no UI dependencies.
  29. **Code quality and maintainability hardening (P95)** — rules engine ReDoS gap (`src/rules/matchers.ts:44`), codebase-wide `as unknown as T` cast audit (**37 occurrences across 13 files**, beyond P85-T4's scope), large file decomposition (5 files >1,000 LOC). After P88.
  30. **Developer tooling and lint hardening (P96)** — ESLint missing React hooks rules (exhaustive-deps) and jsx-a11y, CLI **100** console.log calls across **4 files** (plugins/start/config/status — not 2 as originally scoped). After P95.
  31. **Performance optimization (P97)** — policy resolution caching, stale `src/redis/` reference cleanup (directory already deleted), **proxy/plugin/rule benchmarking suite** (zero benchmarks exist). After P95 (can parallel with P96).
  32. **Frontend polish for enterprise UX (P98)** — dark mode CSS, loading skeletons, API error shape standardization, **code/config syntax highlighting**. After P106 + P81-T2.
  33. **Observability metrics and monitoring foundation (P107)** — zero exportable proxy/plugin metrics exist; add request/response histograms, error category breakdowns, plugin execution metrics. After P85-T5.
  34. **Deployment manifest and build hardening (P108)** — K8s manifests missing NetworkPolicy/PDB/affinity, Vite 571KB single chunk needs code splitting, Docker needs multi-stage build. **CAN RUN IN PARALLEL with P100–P106** — no UI dependencies.
  35. **Config validation and input safety hardening (P109)** — missing numeric range validation in config loader, NaN/Infinity from env parsing, API key format checks, CLI TLS verification disabled (MITM risk), CLI URL validation. After P79-T3.
  33. ~~**Enterprise reliability features (P40–P43)** — all done~~
  34. ~~**DX-first features (P44–P50)** — all done~~
- Within the same priority tier, use phase number order then task number order.
- A task is **blocked** if any of its dependencies have status other than `done`.
- If the recommended "Next Recommended Task" is unblocked, start there.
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
- After `P92`, execute the enterprise UI recovery programme in order: planning correction (`P99-T1`, done) → shell/navigation/route architecture (`P100-T1` → `P100-T3`) → typography/density/alignment recovery (`P101-T1` → `P101-T3`) → container/page-template recovery (`P102-T1` → `P102-T3`) → dashboard/runtime recovery (`P103-T1` → `P103-T3`) → guided workflow/config-review recovery (`P104-T1` → `P104-T3`) → discovery/catalog/learning recovery (`P105-T1` → `P105-T3`) → final visual-token refinement and enterprise certification (`P106-T1` → `P106-T2`).
- **P100–P106 recovery gate:** Every task requires a fresh read of `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` plus before/after Playwright screenshots for all affected routes and states. Agents must report concrete evidence for navigation clarity, typography hierarchy, alignment discipline, container reduction, dominant-workspace control, and route-specific scanability. Generic claims like "looks cleaner" or "passes the previous criteria" are insufficient.
- After `P106`, continue with enterprise security hardening: React UI auth integration (`P81-T1`) → error serialization safety (`P81-T2`) → rate limiting (`P81-T3`) → mTLS audit docs (`P81-T4`) → CORS/headers/bodyLimit (`P81-T5`) → auth audit logging (`P81-T6`) → secure-by-default posture (`P82-T1`) → RBAC foundation (`P82-T2`) → CSRF threat model (`P82-T3`) → SBOM (`P82-T4`).
- `P83` (documentation cleanup) can run in parallel with `P81`/`P82` once `P106` is complete because the documentation baseline must first reflect the new UI recovery architecture. Consume: V1 banner + agent prompt (`P83-T1`) → numbering dedup (`P83-T2`) → stale path cleanup (`P83-T3`).
- `P84` (test expansion) depends on `P81-T1` for auth E2E. Consume: auth E2E (`P84-T1`) → broader route coverage (`P84-T2`) → WCAG foundation (`P84-T3`).
- `P85` (core concurrency hardening) and `P86` (delivery reliability) are the highest-severity code-level fixes and can run in parallel with `P81`. They have no dependency on UI design work. Consume P85: mutation lock (`P85-T1`) → SSE race/timeout (`P85-T2`) → proxy stream/backpressure (`P85-T3`) → state atomicity/type safety (`P85-T4`) → pipeline timer leak/rule limits (`P85-T5`). Consume P86: circuit breaker + alerting (`P86-T1`) → hot-reload atomicity + sink cleanup (`P86-T2`) → credential sanitization + ReDoS (`P86-T3`) → sampling + shutdown flush (`P86-T4`) → spillover lock/HTTP sink atomicity/inspector bounds (`P86-T5`).
- `P87` (SSRF hardening) can run in parallel with P85. Consume: SSRF URL validation (`P87-T1`) → XFF IP validation (`P87-T2`) → config path traversal/CRLF injection (`P87-T3`).
- `P88` (UI robustness) can run in parallel with `P81`. Consume: error boundaries + fetch timeout (`P88-T1`) → API safety + SSE resilience (`P88-T2`) → destructive action confirmation/form validation/event pagination (`P88-T3`).
- `P94` (dependency patching) can run **immediately in parallel with P100–P106** — no UI dependencies, no code blockers. Consume: patch vulnerabilities (`P94-T1`) → add audit gate to CI (`P94-T2`).
- `P95` (code quality hardening) can start after P88 completes. Consume: rules engine ReDoS + caching (`P95-T1`) → type cast audit (`P95-T2`) → large file decomposition (`P95-T3`).
- `P96` (developer tooling) starts after P95. Consume: ESLint rule expansion (`P96-T1`) → CLI structured logging (`P96-T2`).
- `P97` (performance) can run in parallel with P96 after P95. Consume: policy resolution cache (`P97-T1`) → stale src/redis/ reference cleanup (`P97-T2`) → benchmarking suite (`P97-T3`).
- `P98` (frontend polish) starts after P106 and P81-T2. Consume: dark mode CSS (`P98-T1`) → loading skeletons (`P98-T2`) → API error standardization (`P98-T3`) → syntax highlighting (`P98-T4`).
- `P107` (observability metrics) starts after P85-T5. Consume: request/response metrics (`P107-T1`) → config/rule metrics (`P107-T2`).
- `P108` (deployment hardening) can run **immediately in parallel with P100–P106** — no UI dependencies. Consume: K8s manifest hardening (`P108-T1`) → Vite code splitting + Docker multi-stage (`P108-T2`).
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
- If touching admin API or operator UI, follow `docs/UI_BACKEND_ARCHITECTURE.md` — it defines the target architecture (React/Vite SPA on Fastify), explicit non-goals (no Vue/Svelte/Angular, no GraphQL, no WebSocket, no additional CSS frameworks), design quality standards (Section 11), and the migration phase your task fits into.
- If touching operator UI recovery work (`P100–P106`), also follow `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` and the screenshot baseline in `output/playwright/ui-recovery-audit-2026-04-03/` before making any changes.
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

### 8. Enterprise-Grade UI Quality
The operator UI must present as serious, premium software. A senior engineer evaluating PlugCore for enterprise adoption must not find the UI a liability. Every page must meet the seven acceptance criteria in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.3: readable hierarchy, minimal chrome, calm status communication, consistent alignment, a single dominant focal point, and production-grade controls. The prohibited patterns in Section 11.4 — box accumulation, equal-weight composition, label-above-value card grids, badge inflation, nested section chrome — must not appear anywhere in the product. Visual maturity is a first-class quality gate, not a deferred polish concern.

For the post-audit UI recovery programme (`P100–P106`), this rule is stricter: do not default to generic cards, side-by-side equal-weight panels, or large JSON/config blocks as the main visual device. Dense operational surfaces need purpose-built row architecture. Guided flows need premium review-before-apply framing. Catalog pages must read like product surfaces, not documentation tables.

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
- **Roadmap continuity.** The repo roadmap is now pre-seeded through `P106`. Consume those tasks in priority order (fixes → improvements → UI bug hardening → audited UI redesign slices → review carry-forward follow-through → post-review architecture/testability hardening → UI design maturity → UI visual depth architecture P89–P92 → enterprise UI recovery P99–P106 → security hardening → features) unless the user explicitly redirects. Do not skip ahead to invent new work while seeded tasks remain.
- **Design quality is a first-class quality gate.** For P80, P89–P92, and the new recovery phases `P100–P106`, the enterprise design standards in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11 and the route failures documented in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` are non-negotiable. Do not ship a task that passes functional tests but leaves weak navigation, generic boxed composition, timid typography, inconsistent alignment, dense-surface clutter, or under-designed review/config surfaces in place on target routes. Agents must report specific visual evidence and route-specific improvements, not generic pass claims.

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
