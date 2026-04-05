# PlugCore Progress Tracker

<!-- Changed 2026-04-04: completed P120-T1 by wiring Tailwind CSS v4 into Vite, adding the shared `cn()` utility, and documenting a coexistence-phase correction: import Tailwind theme + utilities without preflight so the legacy CSS-driven UI remains visually unchanged until P123 removes the old class system. P120 remains active with P120-T2 next. -->
<!-- Changed 2026-04-04: completed P120-T2 by initializing the repo-level shadcn/ui registry for the nested React app, adding the first owned component batch under src/ui/react-app/src/components/ui/, validating full lint/build/test without route wiring changes, closing P120, and advancing the active UI path to P121-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-04: completed P121-T1 by migrating the shared Badge/Button/Input/Select wrapper layer in ui.tsx onto owned shadcn primitives, preserving route imports and select event semantics, replacing the remaining ghost-button discovery controls with shadcn-backed wrappers, validating full lint/build/test, and advancing the active UI path to P121-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-04: completed P121-T2 by adding the owned shadcn card/table/dialog/tabs primitives, migrating the shared Card/DataTable layer plus the admin-auth and simulator consumers, wiring capability help affordances through the shadcn tooltip, removing the shared primitive CSS blocks from styles.css, validating full lint/build/test plus Playwright CLI evidence for Events/Channels/Delivery/Configuration, closing P121, and advancing the active UI path to P122-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-04: completed P122-T1 by migrating the shared shell chrome onto Tailwind utilities plus an owned shadcn sheet, preserving the 9-destination primary nav plus contextual deep-link model, removing shell CSS blocks from styles.css, validating lint/build/test plus Playwright before/after evidence under output/playwright/p122-t1-{before,after}/, and advancing the active UI path to P122-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-04: completed P122-T2 by rewriting the shared page-template/layout primitives in Tailwind, moving the support-rail cap to `max-w-[13rem]`, removing the shared page-template/page-layout CSS blocks from styles.css, validating lint/build/test plus all-route desktop/mobile Playwright evidence under output/playwright/p122-t2-{before,after}/, closing P122, and advancing the active UI path to P123-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-04: completed P123-T1 by converting the remaining route-level legacy class consumers onto shared Tailwind utility constants, refreshing the migrated guardrail/page tests around stable data-slot hooks, validating lint/build/full test plus a no-orphaned-selector audit, capturing a 15-route Playwright CLI screenshot sweep under output/playwright/p123-t1/.playwright-cli/, and advancing the active UI path to P123-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P123-T2 by stripping src/ui/react-app/src/styles.css to Tailwind theme/preflight/utilities imports plus the shared :root token layer, moving document-level chrome and preflight-sensitive list behavior into React/Tailwind, validating lint/build/full test, capturing 15-route desktop/mobile Playwright CLI evidence under output/playwright/p123-t2/, closing P123, and advancing the active UI path to P124-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P124-T1 by re-auditing the migrated operator UI against R1–R8 plus the 2026-04-04 Section 9.2 diagnosis, flattening the migrated shadcn control/background treatment, restoring an intentional outline button variant, removing the duplicate Outputs empty-state CTA cluster, capturing full 15-route desktop/mobile before/after Playwright evidence under output/playwright/p124-t1-{before,after}/, validating lint/build/full test, and advancing the active UI path to P124-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P124-T2 by finishing the post-migration aesthetic alignment pass across the shell, shared primitives, dashboard evidence framing, Learn workspace hierarchy, and mobile split-template ordering; differentiating destructive vs error button variants; capturing full 15-route desktop/mobile before/after Playwright evidence under output/playwright/p124-t2-{before,after}/; validating lint/build/full test; closing P124; and advancing the active UI path to P114-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P114-T1 by rebuilding the dashboard into distinct first-run/configured/live-evidence states with one dominant CTA when traffic is absent, one primary evidence block when traffic is present, and subordinate collapsed disclosures for shortcuts/channel posture/catalog; capturing the live Playwright baseline during implementation plus retaining final desktop/mobile dashboard-state artifacts under output/playwright/p114-t1-after/; validating lint/build/full test; closing P114; and advancing the active UI path to P115-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P115-T1 by rebuilding Events around a row-first evidence workspace plus selected-payload review surface, rebuilding Channels around one shared row-first comparison spine, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p115-t1-{before,after}/ with final R3 measurements (Events main 74.6% / rail 23.2%, Channels main 100%), validating lint/build/full test, and advancing the active UI path to P115-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P115-T2 by rebuilding Delivery, Spillover, and Metrics around denser row-first runtime workspaces plus narrower utility rails, re-ordering Simulator to summary → run facts → evidence tabs with policy context moved into the rerun rail, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p115-t2-{before,after}/ with final desktop main/rail measurements of Delivery `75.0% / 23.2%`, Spillover `76.4% / 21.7%`, Metrics `76.4% / 21.7%`, and Simulator `74.7% / 23.6%`, validating lint/build/full test, closing P115, and advancing the active UI path to P116-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P116-T1 by collapsing Setup into one dominant authoring column, integrating partner-path framing plus current-step checklist/progress into the main workspace, moving review readiness framing ahead of raw JSON/YAML evidence with collapsed disclosures, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p116-t1-{before,after}/ with final R3 measurement of Setup main `100%` / rail `0%` and R6 evidence of zero raw code blocks above the fold at both target sizes, validating lint/build/full test, and advancing the active UI path to P116-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P116-T2 by splitting Outputs into distinct empty, draft, and configured templates, removing the detached support rail so empty/configured states each keep one dominant CTA while draft stays authoring-first, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p116-t2-{before,after}/ with final R8 evidence of one dominant CTA per state and R3 measurement of Outputs main `100%` / rail `0%`, validating lint/build/full test, closing P116, and advancing the active UI path to P117-T1 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-05: completed P117-T1 by removing the duplicated configuration lead/summary stack, keeping the JSON editor and revision note above the fold, tightening apply/validate/export controls into one connected decision rail, rebuilding config-history review into a summary-first preview with raw payload hidden behind disclosure, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p117-t1-{before,after}/ with final R4 measurement of duplicated above-fold summary blocks dropping from `2` to `0` and final R6 measurement of raw code blocks visible before summary dropping from `1` to `0`, validating lint/build/full test, and advancing the active UI path to P117-T2 while leaving P82-T4 available in parallel. -->
<!-- Changed 2026-04-04: full codebase audit seeded P125 plus P85-T6, P87-T4, and P88-T4. P125 later corrected the stale dashboard totals from 266/191 to the manually recounted 264 total tasks with 197 done, 63 pending, and 4 superseded. -->
<!-- Changed 2026-04-04: completed P125-T1 and P125-T2 by archiving historical tracker detail into docs/PROGRESS_ARCHIVE.md, shrinking docs/PROGRESS_TRACKER.md below 100KB, reconciling AGENTS.md and MASTER_PLAN.md with the archival workflow, and revalidating dashboard/header counts. -->
> **Last Updated:** 2026-04-05
> **Current Phase:** P117 — Policy library and config-review recovery (Recovery II content rebuild) / P82 — Enterprise security posture and IAM foundation (security path)
> **Current Task:** P117-T2 — Reuse and Processing library-first recovery
> **Overall Status:** 264 total tasks; 209 done; 51 pending; 4 superseded. PlugCore has broad functional coverage, the 2026-04-04 UI re-audit remains the current truth, historical task detail now lives in `docs/PROGRESS_ARCHIVE.md`, `P124`, `P114`, `P115`, `P116`, and `P117-T1` are now complete, and `P117-T2` is the next recommended implementation task while `P82-T4`, `P94-T1`, and `P108-T1` remain parallel candidates.

---

## Status Dashboard

| Phase | Name | Status | Tasks | Done |
|-------|------|--------|-------|------|
| P0-P13 | Legacy multi-plugin foundation | archived | 61 | 61 |
| P14 | Sink routing + failover policies | superseded | 1 | 0 |
| P15 | Logging-only cleanup | done | 2 | 2 |
| P16 | Post-audit hardening | done | 2 | 2 |
| P17 | Enterprise delivery routing | done | 2 | 2 |
| P18 | Partner delivery profiles | done | 1 | 1 |
| P19 | Destination templates + reuse | done | 1 | 1 |
| P20 | Remote transport security | done | 1 | 1 |
| P21 | Enrichment profiles + transform hooks | done | 1 | 1 |
| P22 | Observability partner expansion | done | 1 | 1 |
| P23 | Audit hardening follow-up | done | 1 | 1 |
| P24 | Durable remote delivery | done | 1 | 1 |
| P25 | Delivery telemetry export | done | 1 | 1 |
| P26 | Operator UI + guided configuration | done | 2 | 2 |
| P27 | Sampling observability + UI control | done | 1 | 1 |
| P28 | Live event inspector | done | 1 | 1 |
| P29 | Rule lifecycle management | done | 1 | 1 |
| P30 | OTLP operator workflow completion | done | 1 | 1 |
| P31 | Reusable destination defaults/templates UI | done | 1 | 1 |
| P32 | Recent-event search and aggregation | done | 1 | 1 |
| P33 | Sink operator workflow completion | done | 1 | 1 |
| P34 | Processing operator workflow completion | done | 1 | 1 |
| P35 | Payload preview and transformation simulator | done | 1 | 1 |
| P36 | Guided rule-to-output routing workflows | done | 1 | 1 |
| P37 | Config history, diff, rollback, and change audit | done | 1 | 1 |
| P38 | Secret reference health and credential posture | done | 1 | 1 |
| P39 | Redaction and masking profile library | done | 1 | 1 |
| | **--- Code-Health Fixes (HIGHEST PRIORITY) ---** | | | |
| P54 | Critical bug fixes | done | 1 | 1 |
| P55 | Dead code and unused export cleanup | done | 1 | 1 |
| P56 | Error handling and safety hardening | done | 1 | 1 |
| P57 | Logic consistency, performance, and duplication | done | 1 | 1 |
| | **--- Shipped-Code Improvements ---** | | | |
| P51 | UI architecture refactor | done | 1 | 1 |
| P52 | README and quick-start rewrite | done | 1 | 1 |
| P53 | Logging plugin modularization | done | 1 | 1 |
| | **--- Enterprise Reliability ---** | | | |
| P40 | Preflight validation and delivery readiness checks | done | 1 | 1 |
| P41 | Spillover operations center | done | 1 | 1 |
| P42 | Partner onboarding wizards | done | 1 | 1 |
| P43 | Delivery SLOs and operator alert workflows | done | 1 | 1 |
| | **--- Backend + UI Architecture Migration (V1) ---** | | | |
| P58 | Backend + UI architecture planning | done | 1 | 1 |
| P59 | API contract formalization (shared TS types) | done | 1 | 1 |
| P60 | Service layer extraction | done | 1 | 1 |
| P61 | Real-time data flow (SSE) | done | 1 | 1 |
| P62 | UI rendering modernization (hand-rolled reactive) | done | 1 | 1 |
| P63 | Component library and testing infrastructure | done | 1 | 1 |
| | **--- Enterprise Architecture & UI Modernization (V2) ---** | | | |
| P64 | OpenAPI contract formalization | done | 1 | 1 |
| P65 | Admin API security (auth/authz) | done | 1 | 1 |
| P66 | Backend decoupling (interface boundaries) | done | 1 | 1 |
| P67 | Vite + React toolchain setup | done | 1 | 1 |
| P68 | UI framework migration (React components) | done | 1 | 1 |
| P69 | Enterprise operability documentation | done | 1 | 1 |
| | **--- DX-First Extension (after P69) ---** | | | |
| P44 | Zero-to-first-log onboarding | done | 2 | 2 |
| P45 | Config recipes and scenario library | done | 1 | 1 |
| P46 | OTel-compatible config import/export | done | 1 | 1 |
| P47 | Interactive onboarding and contextual help | done | 1 | 1 |
| P48 | One-command deployment packaging | done | 1 | 1 |
| P49 | Smart config validation and fix suggestions | done | 1 | 1 |
| P50 | Developer playground and documentation hub | done | 1 | 1 |
| | **--- Post-P50 Operator Experience Refinement ---** | | | |
| P70 | Roadmap extension and design direction | done | 1 | 1 |
| P71 | Operator UI correctness and bug hardening | done | 1 | 1 |
| P72 | Shared visual system simplification | done | 1 | 1 |
| P73 | Shell, dashboard, and runtime surface redesign | done | 3 | 3 |
| P74 | Guided workflow and knowledge-surface redesign | done | 3 | 3 |
| P75 | Interaction polish and regression guardrails | done | 2 | 2 |
| P76 | Product truth and review closure | done | 2 | 2 |
| P77 | Runtime truth and performance follow-through | done | 2 | 2 |
| P78 | Lifecycle and backend modularity hardening | done | 2 | 2 |
| P79 | Testability and browser regression hardening | done | 3 | 3 |
| | **--- UI Design Maturity and Premium Polish ---** | | | |
| P80 | Enterprise UI design maturity and premium polish | done | 4 | 4 |
| | **--- Post-P80 UI Depth Architecture Rework ---** | | | |
| P89 | Layout architecture and information density reset | done | 3 | 3 |
| P90 | Typographic hierarchy and alignment grid enforcement | done | 2 | 2 |
| P91 | Content composition and visual weight rebalancing | done | 2 | 2 |
| P92 | Spacing, edge states, and final premium audit | done | 2 | 2 |
| P93 | Information architecture and navigation rationalization | superseded | 3 | 0 |
| P99 | Enterprise UI recovery audit and planning correction | done | 1 | 1 |
| P100 | Shell navigation and route architecture recovery | partial | 3 | 3 |
| P101 | Typography, density, and alignment system recovery | partial | 3 | 3 |
| P102 | Container reduction and canonical page-template recovery | partial | 3 | 3 |
| P103 | Dashboard and runtime operations surface recovery | partial | 3 | 3 |
| P104 | Guided workflow and config-review recovery | partial | 3 | 3 |
| P105 | Discovery, catalog, and learning surface recovery | partial | 3 | 3 |
| P106 | Visual token refinement and final enterprise certification | partial | 2 | 2 |
| | **--- Admin Auth + UI Integration and Enterprise Security Hardening ---** | | | |
| P81 | Admin auth + UI integration and security hardening | done | 6 | 6 |
| | **--- Enterprise Security Posture and IAM Foundation ---** | | | |
| P82 | Enterprise security posture and IAM foundation | pending | 4 | 3 |
| | **--- Documentation Consistency and Staleness Cleanup ---** | | | |
| P83 | Documentation consistency and staleness cleanup | pending | 3 | 0 |
| | **--- Test Coverage Expansion for Enterprise Scenarios ---** | | | |
| P84 | Test coverage expansion for enterprise scenarios | pending | 3 | 0 |
| | **--- Code-Audit: Concurrency, Reliability, and Safety Hardening ---** | | | |
| P85 | Core proxy and admin concurrency/safety hardening | pending | 6 | 0 |
| P86 | Logging delivery reliability and safety hardening | pending | 5 | 0 |
| P87 | SSRF and input validation hardening | pending | 4 | 0 |
| P88 | React UI robustness and error resilience | pending | 4 | 0 |
| | **--- Dependency Security Patching ---** | | | |
| P94 | Dependency security patching | pending | 2 | 0 |
| | **--- Code Quality and Maintainability Hardening ---** | | | |
| P95 | Code quality and maintainability hardening | pending | 3 | 0 |
| | **--- Developer Tooling and Lint Hardening ---** | | | |
| P96 | Developer tooling and lint hardening | pending | 2 | 0 |
| | **--- Performance Optimization ---** | | | |
| P97 | Performance optimization | pending | 3 | 0 |
| | **--- Frontend Polish for Enterprise UX ---** | | | |
| P98 | Frontend polish for enterprise UX | pending | 4 | 0 |
| | **--- Observability Metrics and Monitoring Foundation ---** | | | |
| P107 | Observability metrics and monitoring foundation | pending | 2 | 0 |
| | **--- Deployment Manifest and Build Hardening ---** | | | |
| P108 | Deployment manifest and build hardening | pending | 2 | 0 |
| | **--- Config Validation and Input Safety Hardening ---** | | | |
| P109 | Config validation and input safety hardening | pending | 2 | 0 |
| | **--- Operational Infrastructure Maintenance ---** | | | |
| P125 | Operational doc maintenance (tracker archival + count validation) | done | 2 | 2 |
| | **--- Enterprise UI Recovery II (Structural Recovery) ---** | | | |
| P110 | Truth reset and roadmap correction | done | 1 | 1 |
| P111 | Shell navigation and route architecture recovery | done | 2 | 2 |
| P112 | Typography and alignment system replacement | done | 2 | 2 |
| P113 | Shell/page-template/container reset | done | 2 | 2 |
| | **--- shadcn/ui + Tailwind Migration (Active UI Path) ---** | | | |
| P120 | Tailwind + shadcn/ui infrastructure setup | done | 2 | 2 |
| P121 | Atomic component migration | done | 2 | 2 |
| P122 | Shell and layout migration | done | 2 | 2 |
| P123 | CSS cleanup and migration certification | done | 2 | 2 |
| P124 | Post-migration standards re-audit and visual alignment | done | 2 | 2 |
| | **--- Enterprise UI Recovery II (Content Rebuilds, after P124) ---** | | | |
| P114 | Dashboard first-impression rebuild | done | 1 | 1 |
| P115 | Runtime operations surface recovery | done | 2 | 2 |
| P116 | Guided workflow recovery | done | 2 | 2 |
| P117 | Policy library and config-review recovery | pending | 2 | 1 |
| P118 | Discovery, catalog, and help recovery | pending | 2 | 0 |
| P119 | Final token polish, responsive hardening, and certification | pending | 2 | 0 |
| **Total** | | | **264** | **209** |

---

## Task Table

> Historical completed/superseded phase detail moved to `docs/PROGRESS_ARCHIVE.md` by `P125`. This tracker now keeps the status dashboard plus active, pending, and recently completed maintenance work only.


### Phase 82: Enterprise Security Posture and IAM Foundation

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P82-T1 | Secure-by-default admin posture evaluation | done | P81-T4 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `config/{default.yaml,schema/config.schema.json}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE}.md`, `openapi/admin-api.yaml`, `package.json`, `src/{admin/server,cli/commands/start,config/{loader,schema}.ts,generated/admin-api.ts}`, `tests/{integration/{admin-api,config-bootstrap},unit/{admin/openapi,cli/start-command,config/{loader,validator},packaging/npm-package}}.test.ts` | `npx vitest run tests/unit/packaging/npm-package.test.ts tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/unit/cli/start-command.test.ts tests/unit/admin/openapi.test.ts tests/integration/config-bootstrap.test.ts tests/integration/admin-api.test.ts`; `npm run lint`; `npm run build`; `npm exec -- plugcore start` (verified zero-config boot on alternate ports after confirming the packaged CLI shim executes again); `npm test` | Chose the secure-default option that keeps DX intact: added `admin.host` with a loopback default (`127.0.0.1`), preserved zero-config local `/ui` startup, restored executable packaging for the built CLI so `npx`/`npm exec` works again after build, and required explicit config/env opt-in for wider admin exposure. |
| P82-T2 | RBAC foundation and scoped admin tokens | done | P82-T1 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `config/schema/config.schema.json`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE}.md`, `openapi/admin-api.yaml`, `src/{admin/auth,config/{loader,schema}.ts,generated/admin-api.ts}`, `tests/unit/{admin/{admin-api.auth,openapi},config/{loader,validator}}.test.ts` | `npx vitest run tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/unit/admin/admin-api.auth.test.ts tests/unit/admin/openapi.test.ts`; `npm run lint`; `npm run build`; `npm test` | Added `admin` and `viewer` roles to admin API keys with default-`admin` compatibility for existing configs and `PLUGCORE_ADMIN_API_KEY`, enforced viewer `403` responses on mutating admin operations while preserving authenticated read access, documented the role contract in the security guide, and aligned the OpenAPI/config schema surfaces with the shipped RBAC behavior. |
| P82-T3 | CSRF threat model for browser auth flows | done | P82-T2 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE,plugcore-threat-model}.md` | `npm run lint`; `npm run build`; `npm test` | Documented the shipped browser-auth CSRF boundary: PlugCore's first-party flow stores the admin key in `sessionStorage`, attaches explicit JS-set headers, and does not require in-product CSRF tokens; deployments that add ambient browser auth upstream remain responsible for CSRF at that boundary. |
| P82-T4 | Supply chain and SBOM documentation | pending | P82-T3 | — | — | — | — | — | No SBOM, no `npm audit` policy, no SECURITY.md. Add supply chain artifacts for enterprise buyers. |

### Phase 83: Documentation Consistency and Staleness Cleanup

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P83-T1 | UI_BACKEND_ARCHITECTURE V1 banner and agent prompt update | pending | P119-T2 | — | — | — | — | — | §3 V1 problems read as current. Agent prompt (§10) references P66/P68 as future. This cleanup should land after the broader UI recovery so the docs reflect the stabilized post-recovery architecture. `P125` already corrected the stale AGENTS priority list and tracker archival workflow; the remaining scope here is the V1-banner/agent-prompt refresh. |
| P83-T2 | Cross-reference numbering and design standards deduplication | pending | P83-T1 | — | — | — | — | — | §11.3.1 in MASTER_PLAN vs §11 in architecture doc — same content, different numbers. Choose one source of truth. |
| P83-T3 | Progress tracker stale path and historical cleanup | pending | P83-T2 | — | — | — | — | — | Old path references (e.g., `src/ui/operator-ui/`), 32+ `<!-- Changed -->` comments in architecture doc. Consolidate change logs. |

### Phase 84: Test Coverage Expansion for Enterprise Scenarios

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P84-T1 | Playwright E2E under admin auth | pending | P81-T1 | — | — | — | — | — | Current E2E harness has no `admin.auth` config. All 3 tests run unauthenticated. Add auth-enabled E2E scenario. |
| P84-T2 | Broader route E2E coverage | pending | P84-T1 | — | — | — | — | — | Only 3 Playwright flows exist. Add: metrics, delivery/channels, event inspector, rules CRUD, recipes, learn, capabilities. |
| P84-T3 | Accessibility (WCAG) test foundation | pending | P84-T2 | — | — | — | — | — | No WCAG testing. Integrate `@axe-core/playwright`, add baseline accessibility audits, document conformance target. |

### Phase 85: Core Proxy and Admin Concurrency/Safety Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P85-T1 | Fix mutation lock to be truly serialized | pending | P79-T3 | — | — | — | — | — | `withMutationLock` in `src/admin/services/rules.ts:83-96` has non-atomic check-then-act race. Two concurrent requests can both read same `mutationChain`, bypassing serialization → data corruption under concurrent rule creates. Replace with proper async queue. |
| P85-T2 | Fix SSE pump/close race and add idle timeout | pending | P85-T1 | — | — | — | — | — | `src/admin/routes/sse.ts:49-97`: `pumping`/`closed` flags not atomic, writes after stream close possible. Add SSE idle timeout (default 30min) and max concurrent connection limit (default 50) to prevent DoS. |
| P85-T3 | Fix proxy stream error handling and body backpressure | pending | P85-T2 | — | — | — | — | — | `src/core/proxy.ts:243-272`: stream error after headers sent → client gets truncated response silently. `src/core/body-handling.ts:228-231`: 4 listeners leak if client aborts before events fire. `src/core/proxy.ts:214-220`: no backpressure on response body buffering. |
| P85-T4 | Non-atomic rule/engine state update and type safety | pending | P85-T3 | — | — | — | — | — | `src/admin/services/rules.ts:296-308`: rule engine and local state updated non-atomically. `src/admin/services/events.ts:114+`: unsafe `as unknown as` double casts. `src/admin/routes/sse.ts:91`: `void pump()` suppresses rejections. |
| P85-T5 | Pipeline timer/promise leak and timing map cleanup | pending | P85-T4 | — | — | — | — | — | `pipeline.ts:6-18`: `withTimeout` leaves the original promise running after timeout (resource leak, race with subsequent hooks). `ctx.timing.pluginDurations` Map grows per-request — verify GC or add cleanup. `rules/engine.ts:55-84`: no max rule count limit (DoS risk). `rules/engine.ts:109-110`: non-atomic stats counters under concurrent requests. |
| P85-T6 | HTTP agent keepAliveTimeout and maxFreeSockets | pending | P85-T5 | — | — | — | — | — | `src/core/proxy.ts:132-133`: `new http.Agent({ keepAlive: true, maxSockets: 256 })` and `new https.Agent({ keepAlive: true, maxSockets: 256 })` have no `keepAliveTimeout`. On silent upstream restart (e.g., rolling deploy), Node.js holds stale sockets until the OS closes them; subsequent requests on those sockets fail with ECONNRESET and under load this silently exhausts all 256 sockets. Also no `maxFreeSockets` limit means the idle pool is unconstrained. Fix: add `keepAliveTimeout: 5_000` (ms) and `maxFreeSockets: 32` to both agent constructors. This is distinct from P85-T3 which covers streaming errors — this is the agent socket lifecycle. |

### Phase 86: Logging Delivery Reliability and Safety Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P86-T1 | Circuit breaker and spillover alerting | pending | P79-T3 | — | — | — | — | — | No circuit breaker in `src/plugins/logging/http-delivery-sink.ts:451-469` — endless retries on permanently down destinations. Silent event drops on spillover overflow (`delivery-spillover.ts:187`) with no operator notification. |
| P86-T2 | Config hot-reload atomicity and sink cleanup safety | pending | P86-T1 | — | — | — | — | — | `plugin-lifecycle.ts:76-123`: race window during reload where runtimes are empty. `channel-runtime.ts:154-161`: `Promise.all()` means one sink failure cancels others' cleanup. `logger.flush()` not awaited. |
| P86-T3 | Credential sanitization and ReDoS hardening | pending | P86-T2 | — | — | — | — | — | `transport-auth.ts:298-309`: auth errors may contain raw credentials. `masking.ts:22-31`: builtin regex patterns not validated for ReDoS. `otlp-serialization.ts:263-270`: recursive `toAnyValue()` has no depth limit. |
| P86-T4 | Sampling correctness and shutdown flush | pending | P86-T3 | — | — | — | — | — | `sampling.ts:22-67`: slow 5xx errors dropped because slow-request sampling is evaluated before error-rate sampling. Shutdown flush timeout hardcoded to 2s (`http-delivery-sink.ts:245`). |
| P86-T5 | Spillover lock timeout, HTTP sink atomicity, and inspector bounds | pending | P86-T4 | — | — | — | — | — | `delivery-spillover.ts:437-450`: spillover lock has no timeout (deadlock risk). `http-delivery-sink.ts:624-872`: concurrent pause/resume/flush race. `http-delivery-sink.ts:605-622`: flushPromise TOCTOU. `event-inspector.ts:130-194`: seq/totalCaptured integer overflow. `event-inspector.ts:161-170`: unbounded query results. `http-delivery-sink.ts:643-651`: missing ackBatch retry. |

### Phase 87: SSRF and Input Validation Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P87-T1 | Block SSRF in proxy and delivery transport URLs | pending | P79-T3 | — | — | — | — | — | `proxy.ts:139` and `transport-security.ts:179-184`: URLs validated for protocol only, not for private/loopback/metadata IPs. Misconfigured transport can reach `169.254.169.254`, `127.0.0.1`, internal services. |
| P87-T2 | X-Forwarded-For IP validation and log poisoning prevention | pending | P87-T1 | — | — | — | — | — | `context.ts:73-82`: XFF header value accepted as `clientIp` without IP format validation. Attacker can inject arbitrary strings into logs and rule matching via crafted XFF header. |
| P87-T3 | Config file path traversal and CRLF header injection hardening | pending | P87-T2 | — | — | — | — | — | `loader.ts:482,520`: `valueFile` refs passed to `fs.readFileSync` without path traversal check. `fluentbit.ts:453-456`: imported cert/key paths not validated. `proxy.ts:153`: proxy target host header susceptible to CRLF injection. `cli/commands/config.ts:49-77`: unsanitized config file path. |
| P87-T4 | YAML anchor alias DoS hardening | pending | P87-T3 | — | — | — | — | — | `src/config/loader.ts:54` and `src/admin/openapi.ts:87` call `yaml.load()` with no options. Confirmed vulnerable: a 4-level recursive anchor YAML (`&a [...]`, `&b [*a,*a,*a...]`, etc.) parses without error on js-yaml v4.1.1. While v4 has a default `maxAliasCount`, it applies to alias reference count not expansion size — a deeply-nested YAML with 8–10 levels still OOMs the process. Fix: pass `{ maxAliasCount: 50 }` to both call sites; wrap in try/catch and surface a descriptive ValidationError. No behavioral change for valid configs. This is distinct from P87-T3 (path traversal/CRLF) — this is the YAML parsing DoS vector. |

### Phase 88: React UI Robustness and Error Resilience

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P88-T1 | Error boundaries and fetch timeout/cancellation | pending | P79-T3 | — | — | — | — | — | No error boundaries in `app.tsx` — single component error crashes entire UI. `lib/api.ts:102-126`: `fetch()` with no timeout or AbortController — hung backend freezes UI indefinitely. |
| P88-T2 | API response safety and SSE resilience | pending | P88-T1 | — | — | — | — | — | Unsafe property access on API responses across route pages. No query cache invalidation on 401/403. SSE reconnection has no maximum attempt limit. |
| P88-T3 | Destructive action confirmation, form validation, and event pagination | pending | P88-T2 | — | — | — | — | — | Only `learn-page.tsx` uses `window.confirm()` — all other destructive actions (clear events, rollback config, pause delivery, delete rules, purge spillover) execute immediately with zero confirmation. No inline form validation on any authoring form. Hard-coded event limit of 120 in `events-page.tsx:426` with no "Load more" or pagination. |
| P88-T4 | SSE bridge buffer size cap and React Query retry hardening | pending | P88-T3 | — | — | — | — | — | (a) `src/ui/react-app/src/lib/sse-bridge.tsx` line ~233: `buffer += decoder.decode(value, { stream: true })` has no maximum size guard. A server streaming data without `\n\n` delimiters (degraded state, reverse proxy buffering, or adversarial) causes the string to grow unbounded, crashing the browser tab with OOM. This is distinct from P88-T2 "SSE reconnection attempt limit" — that is retry count; this is in-flight buffer size. Fix: add `const MAX_SSE_BUFFER = 1_048_576` (1 MB); after each `buffer +=`, if `buffer.length > MAX_SSE_BUFFER`, abort and schedule reconnect. (b) `src/ui/react-app/src/app.tsx:51`: global React Query default `retry: 1` is too low for enterprise. A single transient network blip immediately surfaces as a hard error state. Fix: change to `retry: 3` with `retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000)`. Keep mutations at `retry: 0`. |

### Phase 94: Dependency Security Patching

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P94-T1 | Patch critical npm dependency vulnerabilities | pending | — | — | — | — | — | — | `npm audit` confirms 4 active vulnerabilities: **path-to-regexp** (HIGH: ReDoS, GHSA-27v5-c462-wpq7 + GHSA-j3q9-mxjg-w52f), **lodash** (HIGH: code injection + prototype pollution, GHSA-r5fr-rjxr-66jc + GHSA-f23m-r3pf-42rh), **fastify** (MODERATE: X-Forwarded-Proto/Host spoofing, GHSA-444r-cwp2-x5xf), **brace-expansion** (MODERATE: DoS via zero-step sequence, GHSA-f886-m6hf-6m8v). All fixable via `npm audit fix`. Can run immediately in parallel with `P100–P106` — no UI-code dependency. |
| P94-T2 | Add npm audit gate to CI/build pipeline | pending | P94-T1 | — | — | — | — | — | Add `npm audit --audit-level=high` as a build step (package.json script or CI YAML). Document the policy in SECURITY.md. |

### Phase 95: Code Quality and Maintainability Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P95-T1 | Rules engine ReDoS validation and regex caching | pending | P79-T3 | — | — | — | — | — | `src/rules/matchers.ts:44` compiles user-supplied glob patterns to `new RegExp()` without `safe-regex2` validation — unlike masking at `src/plugins/logging/masking.ts:88` which does validate. No regex caching: each request recompiles. P86-T3 covers masking ReDoS only; this is a separate code path. Fix: add `safe-regex2` validation + LRU cache for compiled patterns. |
| P95-T2 | Codebase-wide unsafe `as unknown as T` type cast audit | pending | P85-T4 | — | — | — | — | — | P85-T4 covers `events.ts:114+` only. Actual scope is **37 occurrences across 13 files** (not ~5 as originally estimated): `runtime.ts` (3), `configuration-page.tsx` (3), `setup-page.tsx` (1), `simulation.ts` (4), `config-resolution.ts` (4), `runtime-state.ts` (6), `preflight.ts` (2), `sinks.ts` (2), `spillover-operations.ts` (1), `plugin-runtime-controls.ts` (2), `quick-start.ts` (1), `rules.ts` (1). Replace all with type guards or discriminated unions. |
| P95-T3 | Large file decomposition | pending | P95-T2 | — | — | — | — | — | 5 files exceed 1,000 LOC: `src/plugins/logging/preflight.ts` (1,367), `src/plugins/logging/simulation.ts` (1,317), `src/plugins/logging/config-resolution.ts` (1,171), `src/ui/react-app/src/routes/setup-page.tsx` (1,693), `src/ui/react-app/src/routes/configuration-page.tsx` (1,078). Extract logical sub-modules/sub-components. Target: no file exceeds 600 LOC. No behavioral changes. |

### Phase 96: Developer Tooling and Lint Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P96-T1 | ESLint rule expansion for React hooks and accessibility | pending | P88-T2 | — | — | — | — | — | Current `eslint.config.js` is bare-minimum. Missing: `react-hooks/exhaustive-deps` (catches real bugs — missing useEffect deps), `react-hooks/rules-of-hooks`, `jsx-a11y/recommended`. Add plugins and fix all new violations without `eslint-disable` suppressions. |
| P96-T2 | CLI structured logging migration | pending | P96-T1 | — | — | — | — | — | **100** `console.log`/`console.error` calls across **4 files** (not 50+ across 2 as originally estimated): `plugins.ts` (47), `start.ts` (38), `config.ts` (8), `status.ts` (7). Replace with pino logger. Also add `--port` bounds validation in `start.ts:29-31` (currently accepts any value). |

### Phase 97: Performance Optimization

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P97-T1 | Policy resolution caching with config-change invalidation | pending | P86-T2 | — | — | — | — | — | Config policy resolution runs synchronously on every proxied request. Add LRU cache for rule→policy mappings; invalidate on config change events (already emitted via SSE on each admin save). |
| P97-T2 | Remove stale src/redis/ references | pending | — | — | — | — | — | — | Directory already deleted during 2026-04-03 audit. Remaining work: grep for all references to `src/redis`, `redis/`, or `RedisConfig` across src/, tests/, docs/, config/, AGENTS.md and remove them. Update MASTER_PLAN Section 7 to remove the `[redis/]` legacy note. |
| P97-T3 | Proxy, plugin, and rule engine benchmarking suite | pending | P97-T1 | — | — | — | — | — | `benchmarks/` contains only a diagnostic utility — **zero actual benchmarks**. Add benchmarks for proxy throughput (req/s), plugin pipeline latency, body buffering, rule matching (10/100/500 rules), and p50/p95/p99 response times under load. |

### Phase 98: Frontend Polish for Enterprise UX

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P98-T1 | Dark mode support | pending | P119-T2 | — | — | — | — | — | After P123, styles.css is token-only. Dark mode via Tailwind `dark:` class strategy (`darkMode: 'class'`), not CSS media query overrides. Add dark: variants to shadcn/ui components and page templates, shell toggle persisting to localStorage, WCAG AA contrast verification on all 15 routes. |
| P98-T2 | Loading skeletons and progressive loading UX | pending | P98-T1 | — | — | — | — | — | Use shadcn `skeleton` component (Tailwind animate-pulse) — not styles.css animation primitives (removed in P123). Add skeletons for Dashboard, Channels, Delivery, Metrics, Events Inspector. |
| P98-T3 | API error standardization and request ID propagation | pending | P81-T2 | — | — | — | — | — | Admin API returns inconsistent error shapes. Standardize to `{ error: { code: string, message: string, requestId: string } }`. Include the existing `request.id` UUID in all error responses for log correlation. P81-T2 prevents stack trace leaks; this task standardizes the positive error shape and adds machine-readable codes. Update OpenAPI spec. |
| P98-T4 | Code/config syntax highlighting in operator UI | pending | P98-T3 | — | — | — | — | — | `CodeBlock` in `ui.tsx:232-244` has `data-language` attr but **no syntax highlighting library** — all JSON/YAML/config renders as plain monospace. Add lightweight highlighting (highlight.js or shiki) for JSON, YAML, and bash. |

### Phase 107: Observability Metrics and Monitoring Foundation

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P107-T1 | Request/response metrics aggregation and export | pending | P85-T5 | — | — | — | — | — | Zero exportable proxy metrics exist. Per-request timing stays in `ctx.timing.pluginDurations` and is GC'd. Add: request rate, response time histogram (p50/p95/p99), body size histograms, error rate by category, plugin hook execution time, hook timeout rate. Expose via admin `/metrics` and SSE. |
| P107-T2 | Config validation and rule engine metrics | pending | P107-T1 | — | — | — | — | — | Add config loading metrics (load time, validation errors), rule engine metrics (rules evaluated per request, evaluation latency, cache hit rate), and config change metrics (changes/hour, rollback count). |

### Phase 108: Deployment Manifest and Build Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P108-T1 | Kubernetes manifest hardening | pending | — | — | — | — | — | — | K8s manifests lack NetworkPolicy, PodDisruptionBudget, affinity rules, and resource tuning guidance. Resource limits (32Mi/64Mi app, 128Mi/512Mi sidecar) have no load-testing justification. |
| P108-T2 | Vite code splitting and Docker multi-stage build | pending | P108-T1 | — | — | — | — | — | Vite emits a single 571KB JS chunk (161KB gzip) — above 500KB threshold. Add route-level code splitting via dynamic `import()`. Dockerfile uses single-stage build — add multi-stage, non-root user, HEALTHCHECK. |

### Phase 109: Config Validation and Input Safety Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P109-T1 | Numeric range validation and API key format checks | pending | P79-T3 | — | — | — | — | — | Config accepts port outside 1-65535, negative timeouts, zero body limits. Env var `parseInt`/`parseFloat` can produce NaN/Infinity. API keys have no minimum length. Add range validation, NaN checks, and 16-char minimum for keys. |
| P109-T2 | CLI API client TLS verification and URL validation | pending | P109-T1 | — | — | — | — | — | CLI API client (`api-client.ts`) trusts all certificates — MITM can intercept admin credentials. Add TLS verification by default with `--insecure` opt-out. Validate CLI `--target` and `--admin-url` formats. |

### Phase 125: Operational Doc Maintenance

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P125-T1 | Archive completed task rows to PROGRESS_ARCHIVE.md | done | — | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `AGENTS.md`, `docs/{MASTER_PLAN,PROGRESS_ARCHIVE,PROGRESS_TRACKER}.md` | `wc -c docs/PROGRESS_TRACKER.md` below 100KB; manual diff review confirming completed/superseded task detail moved to `docs/PROGRESS_ARCHIVE.md`; verified active/pending task rows and recent tracker guidance remain in the main tracker. | Created `docs/PROGRESS_ARCHIVE.md`, moved historical completed/superseded phase detail plus legacy tracker history out of the main tracker, preserved the dashboard in-place, and reduced the active tracker to an agent-readable size without dropping current roadmap state. |
| P125-T2 | Validate tracker header count totals | done | P125-T1 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `AGENTS.md`, `docs/{MASTER_PLAN,PROGRESS_TRACKER}.md` | Manual dashboard recount confirmed `264 total / 197 done / 63 pending / 4 superseded`; updated the tracker header counts to match the dashboard exactly; added the AGENTS maintenance note for future count mismatches. | Recounted every dashboard phase row after archival, corrected the stale total row, confirmed the main tracker header now matches the dashboard totals exactly, and added an explicit escalation note so future agents flag tracker count drift before selecting work. |

### Phase 122: Shell and Layout Migration

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P122-T1 | Migrate shell (topbar, sidebar, mobile drawer) to shadcn/ui | done | P121-T2 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `src/ui/react-app/src/{shell.tsx,styles.css}`, `src/ui/react-app/src/components/{admin-auth.tsx,ui/sheet.tsx}`, `tests/unit/ui-react/{operator-ui-shell,shared-ui-components}.test.tsx`, `tests/unit/ui-react/shared-ui-helpers.test.ts` | Playwright before/after at `1440x1600` and `430x1200` under `output/playwright/p122-t1-{before,after}/`; R1/R2 measurements preserved (`/ui`: 9 primary nav destinations, `38px` chrome; `/ui/delivery`: 9 primary nav destinations, `87–88px` chrome across the baseline/current harnesses, still within the `≤96px` budget); `npm run lint`; `npm run build`; `npm test` | Rebuilt the desktop topbar/sidebar in Tailwind, migrated the mobile drawer onto an owned shadcn `sheet`, preserved all existing nav destinations/deep links/contextual subnavs, and removed the shell-owned CSS blocks from `styles.css` without regressing the shared shell budgets. |
| P122-T2 | Migrate page templates and layout grid to Tailwind | done | P122-T1 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `src/ui/react-app/src/{styles.css,components/{authoring,page-templates}.tsx,routes/{configuration,learn,outputs,processing,reuse}.tsx}`, `tests/unit/ui-react/{page-templates,shared-ui-components}.test.tsx` | Playwright before/after at `1440x1600` and `430x1200` under `output/playwright/p122-t2-{before,after}/`; R3 preserved against the P113-T2 baseline on the split-template routes (desktop rail capped at `13rem` / `208px`, keeping the dominant workspace above the Recovery II minimums); `npm run lint`; `npm run build`; `npm test` | Rewrote the shared page-template/layout primitives in Tailwind, moved the support-rail cap to `max-w-[13rem]`, removed the shared page-template/page-layout CSS blocks from `styles.css`, and updated the affected route/components plus guardrail tests so all 15 routes keep the prior dominant-main/support-rail proportions. |

### Phase 123: CSS Cleanup and Migration Certification

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P123-T1 | Convert remaining route-level custom CSS to Tailwind utilities | done | P122-T2 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `output/playwright/p123-t1/.playwright-cli/*`, `src/ui/react-app/src/{components/{admin-auth,authoring,page-templates,ui.tsx,ui/{card,dialog,sheet}.tsx},lib/ui-classnames.ts,routes/{capabilities,channels,configuration,dashboard,delivery,events,learn,metrics,outputs,processing,recipes,reuse,setup,simulator,spillover}.tsx,shell.tsx}`, `tests/unit/ui-react/{operator-ui-guardrails,operator-ui-pages,operator-ui-shell,page-templates,shared-ui-components}.test.tsx` | `npm run lint`; `npm run build`; `npm test`; route selector audit script (no legacy route-level selectors found); Playwright CLI 15-route screenshot sweep under `output/playwright/p123-t1/.playwright-cli/` | Replaced the remaining route-level legacy class hooks with shared Tailwind utility constants, finished migrating the route guardrails/pages tests to stable `data-slot`/template selectors, and verified every operator route renders through the migrated shell without orphaned `styles.css` component selectors left behind in `.tsx` files. |
| P123-T2 | Strip `styles.css` to token layer and certify migration | done | P123-T1 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `AGENTS.md`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p123-t2/{desktop,mobile}/.playwright-cli/*`, `src/ui/react-app/src/{app.tsx,styles.css,lib/ui-classnames.ts,routes/{configuration-page,recipes-page,setup-page,spillover-page}.tsx}`, `tests/unit/ui-react/{operator-ui-shell,shared-ui-components}.test.tsx`, `tests/unit/ui-react/shared-ui-helpers.test.ts` | `npx vitest run tests/unit/ui-react/shared-ui-helpers.test.ts tests/unit/ui-react/shared-ui-components.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx`; `npm run lint`; `npm run build`; `npm test`; Playwright CLI 15-route screenshot sweep at `1440x1600` and `430x1200` under `output/playwright/p123-t2/{desktop,mobile}/.playwright-cli/` | Stripped the stylesheet to Tailwind theme/preflight/utilities imports plus the shared `:root` token layer, moved document-level chrome into React so portal-based shadcn surfaces inherit the correct typography/backgrounds, made preflight-sensitive list markers explicit in route utilities, and certified the migration with desktop/mobile route screenshots (only the expected `/favicon.ico` 404 appeared in the browser console logs). |

### Phase 124: Post-Migration Standards Re-Audit and Visual Alignment

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P124-T1 | Post-migration R1–R8 standards re-audit and regression fix | done | P123-T2 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p124-t1-{before,after}/{desktop,mobile}/.playwright-cli/*`, `src/ui/react-app/src/{app,shell,styles.css,components/{ui,ui/button,ui/input,ui/select,ui/tabs}.tsx,lib/ui-classnames.ts,routes/outputs-page.tsx}`, `tests/unit/ui-react/{operator-ui-pages,shadcn-components,shared-ui-components}.test.tsx` | Playwright before/after at `1440x1600` and `430x1200` under `output/playwright/p124-t1-{before,after}/{desktop,mobile}/.playwright-cli/`; R1–R8 re-audit: 9 primary destinations (R1), `38px` non-contextual plus `88px` contextual shell chrome (R2), support rail capped at `13rem` / `208px` on `1440px` layouts (R3), zero new duplicate above-fold summaries after removing the Outputs header CTA duplication (R4), module budgets preserved against the P113 baseline (R5), review/config surfaces still lead with summary before raw config (R6), typography roles preserved under Geist Sans (R7), and the Outputs empty state now has one obvious primary CTA (R8); `npm run lint`; `npm run build`; `npm test` | Re-audited all 15 routes plus the migrated primitive layer against the 2026-04-04 diagnosis, flattened the over-boxed/gradient-heavy control treatment that the Tailwind/shadcn migration reintroduced, restored intentional `default` versus `outline` button differentiation, and removed the duplicate `Add destination` action cluster from the Outputs empty state so the route returns to a single dominant CTA. Section 9.2 problems 2/3/5/8 were partially corrected here as migration regressions; the broader navigation/layout/content recovery remains the purpose of `P124-T2`. |
| P124-T2 | Vercel/GitHub aesthetic alignment and full systemic problem resolution | done | P124-T1 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p124-t2-{before,after}/{desktop,mobile}/*.png`, `src/ui/react-app/src/{styles.css,shell.tsx,components/{authoring,page-templates,ui,ui/button,ui/table}.tsx,lib/ui-classnames.ts,routes/{capabilities-page,configuration-page,dashboard-page,learn-page,outputs-page,recipes-page,setup-page}.tsx}`, `tests/unit/ui-react/{operator-ui-guardrails,operator-ui-pages,operator-ui-shell,page-templates,shadcn-components,shared-ui-components}.test.tsx` | Playwright full-route audit at `1440x1600` and `430x1200` under `output/playwright/p124-t2-{before,after}/{desktop,mobile}/`; Section 9.2 / R1–R8 re-audit: 9 primary nav destinations with tighter sidebar rhythm (R1), `40px` non-contextual plus `90px` contextual shell chrome (R2), support rails capped at `14rem` / `224px` (`~15.6%` of `1440px`) with main-first mobile split templates (R3/R7), zero duplicate above-fold summary blocks on the targeted review/config pages (R4), dashboard/setup/capabilities/recipes/learn/configuration stay within the prior module budgets while the dashboard evidence block now leads with key facts before disclosed JSON (R5/R8), and summary-before-code remains intact on setup/configuration/recipes while Learn now presents one subordinate endpoint workspace behind the question desk (R6); `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 953 tests plus 4 Playwright browser flows). | Section 9.2 mapping: shell + page templates now provide clearer nav hierarchy, lighter chrome, stronger left-edge alignment, and main-first mobile stacking (Problems 1/4/5); shared token/button/card/table treatment removes migration-era box accumulation, restores deliberate type roles, and differentiates `default`/`outline` plus `error`/`destructive` actions (Problems 2/3); Dashboard replaces the raw-event wall with evidence facts plus disclosed JSON and quieter support modules (Problems 5/8); Learn now reads as a single question-first desk with one subordinate live-endpoint workspace instead of competing primaries (Problems 5/8); Capabilities and Recipes retain the catalog/comparison product-surface improvements shipped in this pass (Problem 6); Setup/Outputs/Configuration preserve the premium guided/review-first framing while keeping every URL, mutation path, SSE update, and backend/admin API connection intact (Problems 7/8, Section 9.4 preserved). |

### Phase 114: Dashboard First-Impression Rebuild (Recovery II — using shadcn/ui)

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P114-T1 | Dashboard no-traffic and with-traffic rebuild | done | P124-T2 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p114-t1-after/*`, `src/ui/react-app/src/routes/dashboard-page.tsx`, `tests/{e2e/operator-ui.spec.ts,unit/ui-react/{operator-ui-guardrails,operator-ui-pages,test-helpers}.tsx}` | Live Playwright baseline captured during implementation; final retained desktop/mobile dashboard-state artifacts under `output/playwright/p114-t1-after/` for first-run, configured/no-traffic, and with-traffic states at `1440x1600` and `430x1200`; R8: both no-traffic states keep exactly one above-fold primary CTA (`Open Setup` on first run, `Open Live events` once configured) while quick paths, channel posture, catalog, and partner presets stay collapsed behind disclosures; R4: zero duplicated concrete summary facts above the fold after moving live facts into the evidence panel and trimming repeated target/delivery copy; `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 953 tests plus 4 Playwright browser flows). | Rebuilt the dashboard into three deliberate first-impression states: first-run/no-traffic keeps one onboarding CTA with a quiet first-log evidence placeholder, configured/no-traffic reframes the route around verification without duplicating setup facts, and with-traffic promotes one fact-first evidence block while collapsing shortcuts and surrounding posture into subordinate disclosures. No new custom CSS classes were introduced. |

### Phase 115: Runtime Operations Surface Recovery (Recovery II)

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P115-T1 | Events and Channels dense-workspace rebuild | done | P114-T1 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p115-t1-{before,after}/{desktop,mobile}/*`, `src/ui/react-app/src/routes/{channels-page,events-page}.tsx`, `tests/unit/ui-react/operator-ui-pages.test.tsx` | Playwright before/after captured under `output/playwright/p115-t1-{before,after}/` at `1440x1600` and `430x1200` for Events and Channels; final R3 desktop measurements: Events workspace main `824px / 1104px = 74.6%` with support rail `256px / 1104px = 23.2%`; Channels workspace main `1152px / 1152px = 100%`; `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 953 tests plus 4 Playwright browser flows). | Rebuilt Events into one dominant evidence surface with a row-first event table, subordinate filters/slices/paths, and a selected-payload review block; rebuilt Channels into a shared comparison table plus metric spine instead of mirrored config slabs; refreshed the route tests to assert the new surfaces and removed the stale legacy-selector assertion. |
| P115-T2 | Delivery, Spillover, Metrics, and Simulator recovery | done | P115-T1 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p115-t2-{before,after}/{desktop,mobile}/*`, `src/ui/react-app/src/routes/{delivery-page,spillover-page,metrics-page,simulator-page}.tsx` | Playwright before/after captured under `output/playwright/p115-t2-{before,after}/` at `1440x1600` and `430x1200` for Delivery, Spillover, Metrics, and Simulator (empty + result); final desktop main/rail measurements: Delivery `828px / 1104px = 75.0%` with rail `256px / 1104px = 23.2%`, Spillover `844px / 1104px = 76.4%` with rail `240px / 1104px = 21.7%`, Metrics `844px / 1104px = 76.4%` with rail `240px / 1104px = 21.7%`, Simulator `860px / 1152px = 74.7%` with rail `272px / 1152px = 23.6%`; `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 953 tests plus 4 Playwright browser flows). | Rebuilt Delivery, Spillover, and Metrics around denser row-first runtime tables with narrower connected utility rails; preserved manager-scoped delivery/spillover actions; and re-ordered Simulator around result summary → run facts → evidence tabs while moving policy context into the rerun rail so the page no longer feels empty-but-crowded before or after a run. |

### Phase 116: Guided Workflow Recovery (Recovery II)

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P116-T1 | Setup guided authoring and review recovery | done | P115-T2 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p116-t1-{before,after}/{desktop,mobile}/*`, `src/ui/react-app/src/routes/setup-page.tsx`, `tests/unit/ui-react/{operator-ui-auth,operator-ui-guardrails,operator-ui-pages,operator-ui-shell}.test.tsx` | Playwright before/after captured under `output/playwright/p116-t1-{before,after}/` at `1440x1600` and `430x1200` for the default setup flow, Datadog welcome path, and review state; final R3 measurement: Setup workspace main `100%` / support rail `0%`; final R6 measurement: summary/revision context stays above the raw config and the first code block remains hidden behind the `JSON Preview` disclosure at both target sizes; `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 954 tests plus 4 Playwright browser flows). | Rebuilt Setup into one dominant authoring column, removed the detached summary rail, kept partner-path framing inside the main workspace, and turned review evidence into a readiness-summary-first surface with raw JSON/YAML demoted to supporting disclosures. |
| P116-T2 | Outputs empty/draft/configured template split | done | P116-T1 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p116-t2-{before,after}/{desktop,mobile}/*`, `src/ui/react-app/src/routes/outputs-page.tsx`, `tests/unit/ui-react/{operator-ui-guardrails,operator-ui-pages}.test.tsx` | Playwright before/after captured under `output/playwright/p116-t2-{before,after}/` at `1440x1600` and `430x1200` for Outputs empty, draft, and configured states; final R8 measurement: empty state has one dominant CTA (`Add first destination`), draft state keeps one dominant authoring CTA (`Apply destination`), configured state has one dominant CTA (`Add destination`); final R3 measurement: Outputs workspace main `100%` / support rail `0%` across all three templates; `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 954 tests plus 4 Playwright browser flows). | Split Outputs into route-specific empty/draft/configured templates, removed the detached support rail, kept draft authoring full-width with supporting posture below the fold, and turned the configured state into an inspection-first inventory surface without changing the existing config-history apply path. |

### Phase 117: Policy Library and Config-Review Recovery (Recovery II)

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P117-T1 | Configuration editor-above-fold and review-rail reset | done | P116-T2 | Codex GPT-5 | 2026-04-05 | 2026-04-05 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md`, `output/playwright/p117-t1-{before,after}/{desktop,mobile}/*`, `src/ui/react-app/src/routes/configuration-page.tsx`, `tests/unit/ui-react/{operator-ui-pages,operator-ui-shell}.test.tsx` | Playwright before/after captured under `output/playwright/p117-t1-{before,after}/` at `1440x1600` and `430x1200` for Configuration default and history-review states; final R4 measurement: duplicated above-fold summary blocks dropped from `2` to `0` at both target sizes; final R6 measurement: review preview moved from `1` visible raw code block before any summary to `0`, with raw payload now gated behind `Show raw payload` after a summary block and fact list at both target sizes; `npm run lint`; `npm run build`; `npm test` (91 Vitest files / 954 tests plus 4 Playwright browser flows). | Removed the duplicated lead/summary stack, kept the editor and revision note above the fold, tightened validate/apply/export into one decision rail, and converted config-history review from raw-JSON-first into summary-first evidence without changing the existing config-history apply workflow. |
| P117-T2 | Reuse and Processing library-first recovery | pending | P117-T1 | — | — | — | — | — | Library-first row surfaces. Editor/review panes appear only when active. |

### Phase 118: Discovery, Catalog, and Help Recovery (Recovery II)

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P118-T1 | Capabilities category-led navigator | pending | P117-T2 | — | — | — | — | — | Category-led scan rows instead of documentation catalog. R5 must pass. |
| P118-T2 | Recipes comparison flow and Learn single-purpose reset | pending | P118-T1 | — | — | — | — | — | Recipes: compare/select/review/apply flow. Learn: single-purpose question desk + subordinate API workspace. R8 must pass for Recipes. |

### Phase 119: Final Token Polish, Responsive Hardening, and Certification (Recovery II)

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P119-T1 | Visual token refinement and responsive hardening | pending | P118-T2 | — | — | — | — | — | Shared token layer refined. Mobile-specific section budgets. All routes render at both target resolutions. |
| P119-T2 | Route-by-route certification and tracker close-out | pending | P119-T1 | — | — | — | — | — | Complete desktop/mobile re-audit. Per-route certification report. No route marked complete without R1–R8. Final UI certification gate. |

---

## Completed Work Log

| Date | Task ID | Summary | Agent |
|------|---------|---------|-------|
| 2026-04-05 | P117-T1 | Rebuilt Configuration so the editor and revision note stay above the fold, removed the duplicated lead-band/info-summary stack, tightened apply/validate/export into one connected decision rail, and converted config-history review from raw-JSON-first into summary-first evidence with raw payload hidden behind disclosure. Captured before/after desktop/mobile Playwright evidence under `output/playwright/p117-t1-{before,after}/`, measured final R4 at duplicated above-fold summary blocks dropping from `2` to `0`, measured final R6 at visible raw code blocks before summary dropping from `1` to `0`, and re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 954 tests, and 4 Playwright browser flows passing). | Codex GPT-5 |
| 2026-04-05 | P116-T2 | Split Outputs into distinct empty, draft, and configured templates so the empty state now shows one dominant `Add first destination` CTA, the draft state stays authoring-first with one dominant `Apply destination` action, and the configured state becomes an inspection-first runtime inventory with one dominant `Add destination` CTA. Captured before/after desktop/mobile Playwright evidence under `output/playwright/p116-t2-{before,after}/`, measured final R3 at Outputs main `100%` / rail `0%` across all three templates, confirmed route-specific CTA clarity for R8, and re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 954 tests, and 4 Playwright browser flows passing). | Codex GPT-5 |
| 2026-04-05 | P116-T1 | Rebuilt Setup into a single dominant authoring column by removing the detached workflow rail, integrating partner-path framing plus current-step checklist/progress into the main workspace, and moving review evidence into a readiness-summary-first surface with raw JSON/YAML hidden behind supporting disclosures. Captured before/after desktop/mobile Playwright evidence under `output/playwright/p116-t1-{before,after}/`, measured final R3 at Setup main `100%` / rail `0%`, confirmed R6 by keeping zero raw code blocks above the fold at both target sizes, and re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 954 tests, and 4 Playwright browser flows passing). | Codex GPT-5 |
| 2026-04-05 | P115-T2 | Rebuilt Delivery, Spillover, and Metrics into denser row-first runtime workspaces with narrower connected utility rails, then re-ordered Simulator around result summary → run facts → evidence tabs with policy context moved into the rerun rail. Captured before/after desktop/mobile Playwright evidence under `output/playwright/p115-t2-{before,after}/`, measured final desktop main/rail widths at Delivery `75.0% / 23.2%`, Spillover `76.4% / 21.7%`, Metrics `76.4% / 21.7%`, and Simulator `74.7% / 23.6%`, and re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 953 tests, and 4 Playwright browser flows passing). | Codex GPT-5 |
| 2026-04-05 | P115-T1 | Rebuilt the Runtime recovery slice for Events and Channels: Events now leads with one dense evidence table, a selected-payload review surface, and subordinate filters/slices/path summaries, while Channels now reads as one shared row-first comparison spine with channel metrics above it instead of mirrored config slabs. Captured before/after desktop/mobile Playwright evidence under `output/playwright/p115-t1-{before,after}/`, measured final R3 at Events main `74.6%` / rail `23.2%` and Channels main `100%`, and re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 953 tests, and 4 Playwright browser flows passing). | Codex GPT-5 |
| 2026-04-05 | P114-T1 | Rebuilt the dashboard into distinct first-run/no-traffic, configured/no-traffic, and live-evidence states using the shared shadcn/Tailwind component layer; reduced above-fold duplication so no-traffic states keep exactly one dominant CTA and the live state keeps one primary evidence block with shortcuts/catalog/channel posture behind collapsed disclosures; refreshed the dashboard unit/guardrail/browser coverage plus shared first-run fixtures; re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 953 tests, and 4 Playwright browser flows passing); captured the live Playwright baseline during implementation; and retained the final dashboard desktop/mobile artifacts under `output/playwright/p114-t1-after/`. | Codex GPT-5 |
| 2026-04-05 | P124-T2 | Completed the final post-migration aesthetic-alignment pass by tightening the shared shell/page-template/mobile hierarchy, flattening the remaining heavy component treatment, differentiating destructive actions from inline error controls, replacing the dashboard’s raw-JSON-first evidence story with fact-first disclosed evidence, and collapsing Learn into one question-first desk plus one quieter endpoint workspace. Re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 953 tests, and 4 Playwright browser flows passing), then captured full 15-route desktop/mobile before-and-after evidence under `output/playwright/p124-t2-{before,after}/{desktop,mobile}/` and advanced the active UI path to `P114-T1`. | Codex GPT-5 |
| 2026-04-05 | P124-T1 | Re-audited the post-migration UI against R1–R8 and the 2026-04-04 Section 9.2 diagnosis, confirmed the shared shell/layout budgets still hold (`9` primary nav destinations, `38px` non-contextual chrome, `88px` contextual chrome, and a `13rem` support-rail cap), flattened the migrated shadcn control/background treatment, restored a distinct `outline` button variant, removed the duplicate Outputs empty-state CTA cluster, re-ran the focused React UI suites plus `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 952 tests, and 4 Playwright browser flows passing), then captured full desktop/mobile before-and-after route evidence under `output/playwright/p124-t1-{before,after}/{desktop,mobile}/.playwright-cli/` and advanced the active UI path to `P124-T2`. | Codex GPT-5 |
| 2026-04-05 | P123-T2 | Completed the final shadcn/Tailwind migration slice by stripping `src/ui/react-app/src/styles.css` down to Tailwind theme/preflight/utilities imports plus the shared `:root` token layer, moving document-level chrome into React/Tailwind so portal-based shadcn surfaces inherit the correct typography/backgrounds, making the remaining preflight-sensitive list markers explicit in route utilities, and rewriting the CSS-era guardrail tests into token-layer certification checks. Re-ran the focused UI suites plus `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 951 tests, and 4 Playwright browser flows passing), then captured a 15-route Playwright CLI desktop/mobile screenshot sweep under `output/playwright/p123-t2/{desktop,mobile}/.playwright-cli/` and advanced the active UI path to `P124-T1`. | Codex GPT-5 |
| 2026-04-04 | P123-T1 | Converted the remaining route-level legacy class consumers onto shared Tailwind utility constants, added `src/ui/react-app/src/lib/ui-classnames.ts` as the migration contract for reused utility bundles, refreshed the migrated route guardrails/page assertions around stable `data-slot` and route-template hooks, re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 952 tests, and 4 Playwright browser flows passing), confirmed the route selector audit reports no legacy route-level selectors, and captured a 15-route Playwright CLI screenshot sweep under `output/playwright/p123-t1/.playwright-cli/`. | Codex GPT-5 |
| 2026-04-04 | P122-T2 | Migrated the shared page-template/layout primitives from legacy CSS classes to Tailwind utilities, moved the support-rail cap onto the Tailwind wrapper as `max-w-[13rem]`, deleted the shared `page-template` / `page-layout` / `page-stack` layout blocks from `styles.css`, updated the affected authoring/review/discovery consumers plus new template guardrails, re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (91 Vitest files, 958 tests, and 4 Playwright browser flows passing), and captured before/after desktop/mobile Playwright evidence for all 15 operator routes under `output/playwright/p122-t2-{before,after}/` while preserving the split-template R3 baseline. | Codex GPT-5 |
| 2026-04-04 | P122-T1 | Migrated the shared shell topbar/sidebar from legacy CSS classes to Tailwind utilities, added an owned shadcn `sheet` primitive for the mobile navigation drawer, updated the admin-auth topbar action to match the new shell treatment, removed the shell-owned CSS blocks from `styles.css`, refreshed the shell/unit guardrails, validated `npm run lint`, `npm run build`, and full `npm test` successfully (90 Vitest files, 956 tests, and 4 Playwright browser flows passing), and captured before/after Playwright evidence for desktop/mobile dashboard plus delivery under `output/playwright/p122-t1-{before,after}/` while preserving the shell chrome budgets at `38px` non-contextual and `87–88px` contextual chrome (well within the `≤96px` cap). | Codex GPT-5 |
| 2026-04-04 | P125 | Archived historical tracker detail into `docs/PROGRESS_ARCHIVE.md`, reduced `docs/PROGRESS_TRACKER.md` below the 100KB maintenance target, seeded `P125` in `docs/MASTER_PLAN.md`, updated `AGENTS.md` to include the archive in the startup read path plus a count-mismatch escalation note, and revalidated the dashboard/header totals as `264 total / 197 done / 63 pending / 4 superseded`. | Codex GPT-5 |
| 2026-04-04 | P121-T2 | Added the owned shadcn `card`, `table`, `dialog`, and `tabs` primitives under `src/ui/react-app/src/components/ui/`, migrated the shared `Card`/`DataTable` wrappers plus the admin-auth dialog and simulator evidence tabs, wired shared capability-help affordances through the shadcn tooltip, removed the old shared card/table/dialog/tab CSS blocks from `styles.css`, and hardened the UI React test reset to restore `ResizeObserver` after `vi.unstubAllGlobals()`. Re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (90 Vitest files, 955 tests, and 4 Playwright browser flows passing), then captured a Playwright CLI full-page screenshot sweep for `/events`, `/channels`, `/delivery`, and `/configuration` under `output/playwright/p121-t2-visual/` and advanced the active UI path to `P122-T1`. | Codex GPT-5 |
| 2026-04-04 | P121-T1 | Migrated the shared Badge/Button/Input/Select wrapper layer in `ui.tsx` onto the owned shadcn primitives, preserved stable route imports plus native-like select change semantics and empty-option handling, replaced the remaining discovery-route ghost-button link controls with shadcn-backed wrappers, and updated the Radix-select jsdom/guardrail/browser tests accordingly. Re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (90 Vitest files, 953 tests, and 4 Playwright browser flows passing), then captured a Playwright CLI full-page screenshot sweep for all 15 operator routes under `output/playwright/p121-t1-visual/` and advanced the active UI path to `P121-T2`. | Codex GPT-5 |
| 2026-04-04 | P120-T2 | Completed the second shadcn/Tailwind infrastructure slice by initializing the repo-level `components.json` registry for the nested React app, adding the first owned shadcn component batch (`button`, `badge`, `input`, `select`, `separator`, `tooltip`, `label`) under `src/ui/react-app/src/components/ui/`, adding the minimal Radix/CVA/Lucide runtime dependencies those primitives require, and extending the UI guardrails with registry/primitive smoke coverage. Re-ran `npm run lint`, `npm run build`, and full `npm test` successfully (90 Vitest files, 950 tests, and 4 Playwright browser flows passing), then advanced the active UI path to `P121-T1` while keeping the existing route tree on the bespoke `ui.tsx` layer for the next migration slice. | Codex GPT-5 |
| 2026-04-04 | P120-T1 | Completed the first shadcn/Tailwind migration slice by installing Tailwind CSS v4 plus the Vite plugin, adding the shared `cn()` helper from `clsx` + `tailwind-merge`, updating the Vite/config guardrails, and validating `npm run lint`, `npm run build`, and full `npm test` successfully (89 Vitest files, 947 tests, and 4 Playwright browser flows passing). A clean-`HEAD` Playwright screenshot comparison on `/ui/capabilities` showed direct Tailwind preflight changed the legacy UI during coexistence, so the task records the evidence-backed plan correction to import Tailwind theme + utilities without preflight until P123 removes the old class system. | Codex GPT-5 |
| 2026-04-04 | Planning | **UI diagnosis recorded:** Owner provided a comprehensive blunt diagnosis of 8 systemic UI problems (boxy containers, weak typography hierarchy, inconsistent alignment, empty-plus-crowded paradox, weak navigation, poor Capabilities/Recipes pages, clunky Setup flow, poor config/review surfaces). Aesthetic target defined as Vercel/GitHub/Linear minimal enterprise style. Full diagnosis recorded in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` Section 9. Mandatory reading for P124 and all P114–P119 tasks. Complete UI revamp explicitly approved — product is under active development, no design decision is frozen, all existing features must be preserved. | Claude Sonnet 4.6 |

## Blockers / Decision Log

| Date | Task ID | Blocker / Decision | Status | Resolution |
|------|---------|-------------------|--------|------------|
| 2026-04-04 | P125 | `docs/PROGRESS_TRACKER.md` had reached 387KB, which exceeded the agent read-path limit and caused a confirmed task-selection regression during the 2026-04-04 audit. The tracker needed archival without losing active-roadmap fidelity. | done | Created `docs/PROGRESS_ARCHIVE.md`, moved historical phase detail and older tracker history there, kept the dashboard plus active/pending task rows in the main tracker, and added startup/count-maintenance guidance in `AGENTS.md`. |
| 2026-04-03 | P99 / P93 | The new enterprise UI audit showed that the earlier plan overstated how much the UI recovery had actually achieved. Navigation, typography, container discipline, page-template quality, dense-surface composition, and config/review presentation are still below the enterprise bar across multiple routes. The narrower `P93` plan was too shallow to address the real remaining work. | done | Added `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`, seeded the broader recovery programme `P100–P106`, updated the architecture/master-plan/tracker/agent protocol, moved `P81`, `P83`, and `P98` dependencies to the post-`P106` recovery gate, and marked `P93` as superseded. |
| 2026-04-03 | P80-T4 | The final P80 slice needed to prove that the remaining discovery surfaces and the persistent shell could clear the enterprise-quality bar without hiding layout-architecture issues behind extra chrome or introducing any new product behavior. | done | Rebuilt Capabilities, Recipes, Learn, the sidebar, and the topbar around calmer inline status, flatter discovery workspaces, and stricter typographic/alignment hooks; validated with focused UI regressions, full lint/build/test, and desktop/mobile browser review; `P89-T1` is now the next recommended task. |
| 2026-04-03 | P80 | User reviewed the live UI after all P70–P79 work completed and confirmed functional completeness but persistent visual immaturity. The P70–P75 redesign improved the visual system but the product still relied on boxed layouts, equal-weight composition, and badge-inflated status. `P80` was seeded with explicit enterprise design standards (Section 11.3.1 of MASTER_PLAN.md), seven acceptance criteria, eight prohibited patterns, and `P80-T1` through `P80-T4`, and the phase remains active through `P80-T4` with `P80-T1` now complete. | done | Seeded `P80-T1` through `P80-T4` with explicit enterprise design standards (Section 11.3.1 of MASTER_PLAN.md), seven acceptance criteria every route must meet, eight explicitly prohibited patterns, a design language requirements table, and a phased redesign plan across dashboard/runtime, form, and discovery surfaces. Updated `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, `docs/UI_BACKEND_ARCHITECTURE.md`, and `AGENTS.md`. |

## Next Recommended Task

**P117-T2** — Reuse and Processing library-first recovery. `P117-T1` is now complete, so the Recovery II content-rebuild path advances to Reuse and Processing: make both routes library-first row surfaces, reveal editor/review panes only when the operator activates them, and remove the current blank-textarea/thin-preview default state.

**Parallel security track:** `P82-T4` (supply chain and SBOM documentation) remains active. `P94-T1` and `P108-T1` still can run in parallel with both tracks.


## Resume Here

> **For future coding agents:**
>
> 1. Read `AGENTS.md` first.
> 2. Read `docs/MASTER_PLAN.md` for task definitions and acceptance criteria.
> 3. Read this tracker for the current dashboard, next task pointer, and active/pending task rows.
> 4. Read `docs/PROGRESS_ARCHIVE.md` when you need historical completed-task detail or older tracker context.
> 5. Read `docs/UI_BACKEND_ARCHITECTURE.md` for admin/UI work and `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` Section 8 for `P110–P124`/`P114–P119` UI tasks.
>
> **Current state:** 264 total tasks; 209 done; 51 pending; 4 superseded. `P124`, `P114`, `P115`, `P116`, and `P117-T1` are complete, and the active implementation path is now `P117-T2` through `P119` followed by the remaining security/documentation/test tracks. `P82-T4`, `P94-T1`, and `P108-T1` remain valid parallel tracks. Historical completed detail that used to bloat this tracker now lives in `docs/PROGRESS_ARCHIVE.md`.
>
> **Roadmap note:** `P100–P106` remain historical partial success after the 2026-04-04 re-audit invalidated `P106-T2` certification. `P110–P113` are complete structural Recovery II phases. `P120`, `P121`, `P122`, `P123`, `P124`, `P114`, `P115`, `P116`, and `P117-T1` are complete migration/re-audit/content-rebuild phases. `P117-T2` is the next recommended task.
