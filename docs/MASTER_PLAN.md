# PlugCore Master Plan

<!-- Changed 2026-04-03: completed P80-T4 across discovery surfaces and the shell, closing the CSS-level P80 pass and making P89 the active roadmap direction. -->
<!-- Changed 2026-04-03: completed P90-T2 across all 15 routes plus the shell, closing P90 and making P91 the active roadmap direction. -->
<!-- Changed 2026-04-03: completed P91-T2 across the operator UI by progressively disclosing secondary content, closing P91 and making P92 the active roadmap direction. -->
<!-- Changed 2026-04-03: completed P92-T1 across all 15 operator routes plus the shell by normalizing spacing onto the shared 8px scale, adding a stylesheet-level D8 guardrail, and advancing the active P92 slice to P92-T2. -->
<!-- Changed 2026-04-03: completed P92-T2 across all 15 operator routes plus the shell by consolidating calm edge-state primitives, refreshing the comprehensive Playwright CLI audit under output/playwright/p92-t2/, closing P92, and advancing the active roadmap direction to P93-T1. -->
<!-- Changed 2026-04-03: a full Playwright-based enterprise UI recovery audit (`docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`) concluded that the shipped P80–P92 work materially improved the UI but did not close the actual enterprise-quality gap. Added planning-correction phase P99 plus the broader pre-auth recovery programme P100–P106, marked P93 as superseded, and moved the P81 auth dependency to P106-T2. -->
<!-- Changed 2026-04-03: comprehensive full-codebase audit (6 parallel deep-dive agents across core/admin/logging/config/UI/tests) identified 50+ additional issues not covered by existing phases. Expanded P81 (+T5 CORS/headers/bodyLimit, +T6 audit logging), P85 (+T5 pipeline timer leak/rule limits), P86 (+T5 spillover lock/HTTP sink atomicity/inspector bounds), P87 (+T3 config path traversal/CRLF injection), P88 (+T3 destructive action confirmation/form validation/event pagination), P98 (+T4 syntax highlighting). Fixed inaccurate scope in P95-T2 (37 occurrences across 13 files, not ~5), P96-T2 (100 console.log across 4 files, not 50+ across 2), P97-T2 (directory already deleted, scope is reference cleanup). Added new phases: P107 (observability metrics), P108 (deployment/build hardening), P109 (config validation/input safety). Total task count updated to 232. -->
<!-- Changed 2026-04-04: completed P100-T1 by resetting the operator shell navigation around job-based sidebar groups, shared route labels, and a calmer mobile drawer hierarchy; P100 remains active with P100-T2 next and no architecture change beyond the shipped shell-navigation model. -->
<!-- Changed 2026-04-04: completed P100-T2 by calming the shared shell chrome, simplifying page-header copy on the acceptance routes, removing the boxed sticky header-action treatment, and advancing the active roadmap slice to P100-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P100-T3 by adding explicit cross-page handoffs and route-purpose framing across the first-run dashboard, setup success, event inspector, outputs, and the shell topbar; P100 is now complete and the active pre-auth recovery slice advances to P101-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P101-T1 by bundling Public Sans + IBM Plex Mono into the operator UI, retuning the shared page-title/section/body/metadata hierarchy across the typography acceptance routes, capturing before/after Playwright evidence under output/playwright/p101-t1/, and advancing the active pre-auth recovery slice to P101-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P101-T3 by re-establishing shared support-rail, row-action, and form-label alignment across the audited discovery/workflow/configuration routes, capturing before/after Playwright evidence under output/playwright/p101-t3/, and advancing the active pre-auth recovery slice to P102-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P102-T1 by resetting shared container and border discipline across the audited operator routes, capturing before/after Playwright evidence under output/playwright/p102-t1/, and advancing the active pre-auth recovery slice to P102-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P102-T2 by landing shared overview/operations/discovery/authoring/review page templates, capturing before/after Playwright evidence under output/playwright/p102-t2/, and advancing the active pre-auth recovery slice to P102-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P102-T3 by normalizing shared support-rail width/sticky behavior, secondary-rail disclosure density, and whitespace discipline across the audited template routes, capturing before/after Playwright evidence under output/playwright/p102-t3/, closing P102, and advancing the active pre-auth recovery slice to P103-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P103-T2 by rebuilding Channels, Event Inspector, Delivery, Spillover, and Metrics around top-level ops strips, denser row-first workspaces, and calmer support rails, capturing before/after Playwright evidence under output/playwright/p103-t2/, and advancing the active pre-auth recovery slice to P103-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P103-T3 by rebuilding the Payload Simulator around one evidence-led evaluation surface, capturing before/after Playwright evidence under output/playwright/p103-t3/, closing P103, and advancing the active pre-auth recovery slice to P104-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P104-T1 by redesigning Setup around a guided journey band, stronger per-step framing, and a calmer review-before-apply surface, capturing before/after Playwright evidence under output/playwright/p104-t1/, and advancing the active pre-auth recovery slice to P104-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P104-T2 by rebuilding Outputs, Reuse, and Processing around one dominant authoring workspace with shared lead-band framing and quieter library/preview structures, capturing before/after Playwright evidence under output/playwright/p104-t2/, and advancing the active pre-auth recovery slice to P104-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P104-T3 by rebuilding Configuration around a shared review template, dominant draft workspace, and quieter supporting history/import-export/rules evidence, capturing before/after Playwright evidence under output/playwright/p104-t3/, closing P104, and advancing the active pre-auth recovery slice to P105-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P105-T1 by rebuilding Capabilities around a stronger category navigator, grouped workflow handoffs, and denser example-led rows, capturing before/after Playwright evidence under output/playwright/p105-t1/, and advancing the active pre-auth recovery slice to P105-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P105-T2 by rebuilding Recipes around collection-led comparison, one dominant review workspace, and a subordinate guided-path companion, capturing before/after Playwright evidence under output/playwright/p105-t2/, and advancing the active pre-auth recovery slice to P105-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P105-T3 by rebuilding Learn around one question-first help desk plus one live API workspace, capturing before/after Playwright evidence under output/playwright/p105-t3/, closing P105, and advancing the active pre-auth recovery slice to P106-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P106-T1 by refining the shared control, table, code/config, inline-status, dense-metadata, and support-rail token layer across the recovered React operator UI, capturing representative before/after Playwright evidence under output/playwright/p106-t1/, and advancing the active pre-auth recovery slice to the final certification audit in P106-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P106-T2 as an audit-only certification gate by capturing comprehensive desktop/mobile evidence under output/playwright/p106-t2/, writing the per-route certification report, confirming no additional UI code changes were required, closing P106, and advancing the active roadmap slice to P81-T1. -->
<!-- Changed 2026-04-04: completed P81-T1 by adding browser-scoped React admin auth with sessionStorage-backed API-key entry, explicit X-API-Key attachment, auth-aware SSE recovery, auth-enabled browser harness coverage, and advancing the active hardening slice to P81-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P81-T2 by sanitizing uncaught admin errors to a generic 500 response, logging full server-side error context, preserving validation-error formatting, and advancing the active hardening slice to P81-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P81-T3 by adding default-enabled in-memory global admin rate limiting plus per-IP auth-failure throttling, documenting the new admin.rateLimit config surface, and advancing the active hardening slice to P81-T4 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P81-T4 by documenting the admin mTLS rejectUnauthorized=false trust model in docs/SECURITY_HARDENING.md, adding a focused unauthorized-peer rejection regression in tests/unit/admin/auth.test.ts, and advancing the active hardening slice to P81-T5 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P81-T5 by adding explicit admin HTTP hardening (restrictive @fastify/cors policy, default security headers, and a configurable admin-owned body limit), documenting the new admin.http contract, and advancing the active hardening slice to P81-T6 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P81-T6 by adding dedicated admin auth audit logging for success, failure, and rate-limit events in src/admin/auth.ts, documenting the shipped audit stream in docs/SECURITY_HARDENING.md, closing P81, and advancing the active hardening slice to P82-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P82-T1 by adding a dedicated `admin.host` contract that defaults the admin server to loopback-only (`127.0.0.1`), preserving zero-config local workflows while requiring explicit opt-in for wider admin exposure, and advancing the active enterprise-hardening slice to P82-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P82-T2 by adding admin/viewer API-key RBAC with default-admin compatibility, enforcing viewer `403` responses on mutating admin operations, documenting the shipped role model in docs/SECURITY_HARDENING.md, and advancing the active enterprise-hardening slice to P82-T3 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P82-T3 by documenting the browser-auth CSRF threat model in docs/SECURITY_HARDENING.md and docs/plugcore-threat-model.md, confirming the shipped PlugCore-owned browser flow stays on sessionStorage-backed explicit headers rather than cookies or server-side sessions, and advancing the active enterprise-hardening slice to P82-T4 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P110-T1 by reconciling the audit, architecture, roadmap, tracker, and agent docs around the 2026-04-04 re-audit, explicitly invalidating P106-T2 certification, reclassifying P100–P106 as partial success, and advancing the active UI implementation slice to P111-T1 without changing product code. -->
<!-- Changed 2026-04-04: completed P111-T1 by reducing desktop primary navigation to 9 destinations, preserving the 6 secondary shell routes as contextual delivery/configuration subnavs and deep links, capturing Playwright evidence under output/playwright/p111-t1/, and advancing the active Recovery II shell slice to P111-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P111-T2 by compressing the shared shell chrome into a single-line desktop topbar plus one-row contextual subnav, keeping contextual-route shell chrome within the 96px budget, preserving one-screen mobile drawer scanability, and advancing the active Recovery II UI slice to P112-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P112-T1 by bundling Geist Sans into the shipped operator UI, defining explicit page-title/section/body/meta/label/code roles across the shared React surfaces, capturing representative desktop/mobile Playwright evidence under output/playwright/p112-t1/, and advancing the active Recovery II UI slice to P112-T2 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P112-T2 by tightening the shared support-rail width token to `20rem`, converting Channels to the shared dominant main/support grid, capturing full desktop/mobile Playwright evidence under output/playwright/p112-t2/, closing P112 with measured R3 evidence, and advancing the active Recovery II UI slice to P113-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P113-T2 by enforcing the desktop shell chrome budget at `95px` on contextual routes and `38–46px` on non-contextual routes, trimming duplicate above-fold summary copy across the audited authoring/discovery/support surfaces, capturing desktop/mobile Playwright evidence plus R2/R4 measurements under output/playwright/p113-t2/, closing P113, and advancing the active Recovery II UI slice to P114-T1 without changing the underlying React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P120-T1 by wiring Tailwind CSS v4 into Vite, adding the shared `cn()` utility, and correcting the coexistence-phase import strategy to use Tailwind theme + utilities without preflight so the legacy UI stays visually unchanged until P123 removes the old class system. -->
<!-- Changed 2026-04-04: completed P120-T2 by initializing the repo-level shadcn/ui registry for the nested React app, adding the first component batch under src/ui/react-app/src/components/ui/, preserving the existing route tree with no wiring changes, closing P120, and advancing the active UI implementation slice to P121-T1. -->
<!-- Changed 2026-04-04: completed P121-T1 by migrating the shared primitive badge/button/input/select layer plus remaining discovery-route ghost-button controls onto owned shadcn wrappers, preserving stable route imports and select semantics, and advancing the active UI implementation slice to P121-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-04: completed P121-T2 by adding the owned shadcn card/table/dialog/tabs primitives, migrating the shared Card/DataTable wrapper layer plus the admin-auth and simulator consumers, removing the shared primitive CSS blocks from styles.css, and advancing the active UI implementation slice to P122-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-04: completed P122-T1 by migrating the shared shell chrome onto Tailwind utilities plus an owned shadcn sheet, preserving the 9-destination primary nav plus contextual deep-link model, removing shell CSS blocks from styles.css, validating lint/build/test plus Playwright before/after evidence under output/playwright/p122-t1-{before,after}/, and advancing the active UI implementation slice to P122-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-04: completed P122-T2 by rewriting the shared page-template/layout primitives in Tailwind, moving the support-rail cap to `max-w-[13rem]`, removing the shared page-template/page-layout CSS blocks from styles.css, validating lint/build/test plus all-route desktop/mobile Playwright evidence under output/playwright/p122-t2-{before,after}/, closing P122, and advancing the active UI implementation slice to P123-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P123-T2 by stripping src/ui/react-app/src/styles.css down to Tailwind theme/preflight/utilities imports plus the shared :root token layer, moving document-level chrome into React/Tailwind, capturing 15-route desktop/mobile Playwright CLI evidence under output/playwright/p123-t2/, and advancing the active UI implementation slice to P124-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P124-T1 by re-auditing the migrated operator UI against R1–R8 plus the 2026-04-04 Section 9.2 diagnosis, flattening the migrated shadcn control/background treatment, restoring an intentional outline button variant, removing the duplicate Outputs empty-state CTA cluster, capturing full 15-route desktop/mobile before/after Playwright evidence under output/playwright/p124-t1-{before,after}/, and advancing the active UI implementation slice to P124-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P124-T2 by closing the post-migration aesthetic-alignment pass across the shared shell/templates, dashboard evidence framing, Learn workspace hierarchy, and button variant semantics, capturing full 15-route desktop/mobile before/after Playwright evidence under output/playwright/p124-t2-{before,after}/, and advancing the active UI implementation slice to P114-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P114-T1 by rebuilding the dashboard into first-run/configured/live-evidence states with one dominant CTA when traffic is absent, one primary evidence block when traffic is present, and subordinate shortcut/posture/catalog disclosures; capturing the live Playwright baseline during implementation plus retaining final dashboard-state artifacts under output/playwright/p114-t1-after/; and advancing the active UI implementation slice to P115-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P115-T1 by rebuilding Events around a dense evidence-first table plus selected-payload review surface, rebuilding Channels around one shared row-first comparison spine, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p115-t1-{before,after}/ with final R3 measurements (Events main 74.6% / rail 23.2%, Channels main 100%), validating lint/build/full test, and advancing the active UI implementation slice to P115-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P115-T2 by rebuilding Delivery, Spillover, and Metrics around denser row-first runtime workspaces plus narrower utility rails, re-ordering Simulator to summary → run facts → evidence tabs with policy context moved into the rerun rail, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p115-t2-{before,after}/ with final desktop main/rail measurements of Delivery `75.0% / 23.2%`, Spillover `76.4% / 21.7%`, Metrics `76.4% / 21.7%`, and Simulator `74.7% / 23.6%`, validating lint/build/full test, and advancing the active UI implementation slice to P116-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P116-T1 by collapsing Setup into one dominant authoring column, integrating partner-path framing plus current-step checklist/progress into the main workspace, moving review readiness framing ahead of raw JSON/YAML evidence with collapsed disclosures, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p116-t1-{before,after}/ with final R3 measurement of Setup main `100%` / rail `0%` and R6 evidence of zero raw code blocks above the fold at both target sizes, validating lint/build/full test, and advancing the active UI implementation slice to P116-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P116-T2 by splitting Outputs into distinct empty, draft, and configured templates, removing the detached support rail so empty/configured states each keep one dominant CTA while draft stays authoring-first, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p116-t2-{before,after}/ with final R8 evidence of one dominant CTA per state and R3 measurement of Outputs main `100%` / rail `0%`, validating lint/build/full test, closing P116, and advancing the active UI implementation slice to P117-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P117-T1 by removing the duplicated configuration lead/summary stack, keeping the JSON editor and revision note above the fold, tightening apply/validate/export controls into one connected decision rail, rebuilding config-history review into a summary-first preview with raw payload hidden behind disclosure, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p117-t1-{before,after}/ with final R4 measurement of duplicated above-fold summary blocks dropping from `2` to `0` and final R6 measurement of raw code blocks visible before summary dropping from `1` to `0`, validating lint/build/full test, and advancing the active UI implementation slice to P117-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P117-T2 by rebuilding Reuse and Processing into library-first default states, moving draft/review/privacy panes behind explicit activation, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p117-t2-{before,after}/ with final default-state measurements of visible heavy edit/review panes dropping from Reuse `2` to `0` and Processing `3` to `0` while both routes keep main `100%` / rail `0%`, validating lint/build/full test, closing P117, and advancing the active UI implementation slice to P118-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P118-T1 by rebuilding Capabilities into one category-led navigator plus one selected-area workspace, preserving `#category-*` and `#capability-*` deep links while removing the detached rail/documentation-table composition, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p118-t1-{before,after}/ with final R5 measurement of `4` above-the-fold modules at both target sizes, validating lint/build/full test, and advancing the active UI implementation slice to P118-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P118-T2 by rebuilding Recipes into one compare/select/review/apply studio, collapsing Learn into one question desk plus a subordinate live API workspace, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p118-t2-{before,after}/ with final Recipes R8 evidence of one dominant `Apply <recipe>` CTA at both target sizes, validating lint/build/full test, closing P118, and advancing the active UI implementation slice to P119-T1 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P119-T1 by refining the shared token layer, tightening shell/page-template/mobile spacing budgets, moving noisy contextual chrome and oversized discovery/runtime lead content behind earlier mobile disclosure, capturing full 15-route desktop/mobile before-and-after Playwright evidence under output/playwright/p119-t1-{before,after}/, validating lint/build/full test, and advancing the active UI implementation slice to P119-T2 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-05: completed P119-T2 by capturing fresh desktop/mobile certification evidence plus the major multi-state route sweep under output/playwright/p119-t2/, writing the route-by-route certification report, confirming the recovered UI passes the final Recovery II gate without further product-code changes, closing P119, and advancing the active roadmap slice to P82-T4 without changing the planned architecture or task definitions. -->
<!-- Changed 2026-04-04: seeded and completed P125 (operational doc maintenance) after the tracker exceeded agent read limits and a manual dashboard recount proved the published total row was stale. Added `docs/PROGRESS_ARCHIVE.md`, corrected the tracker totals to 264 total tasks / 197 done / 63 pending / 4 superseded, and documented the archival workflow. -->
> **Version:** 4.7.1
> **Last Updated:** 2026-04-05
> **Status:** Enterprise architecture pivot complete — V1 architecture migration (P59–P63), V2 enterprise migration (P64–P69), DX-first extension (P44–P50), post-P50 operator experience refinement (P70–P75), review carry-forward (P76–P77), post-review hardening (P78–P79), UI Design Maturity and Premium Polish (P80), layout architecture and information density reset (P89), typographic/alignment-grid enforcement (P90), content composition/visual weight rebalancing (P91), and spacing/edge-state/final-audit certification (P92) are historically complete but were **not sufficient to reach the real enterprise UI bar**. `P99` is complete, `P100–P106` are historically complete as **partial success** after the 2026-04-04 re-audit invalidated `P106-T2`'s certification, `P110` is now complete as the docs-only truth reset, `P111` is now complete after shell chrome dropped to `92px` on the audited contextual routes, `P112` is now complete after shipping `Geist Sans`, explicit text-role definitions, and measured R3 left-edge alignment across the audited authoring/review and ops routes, `P113` is now complete after enforcing a `95px` contextual-route shell budget plus zero targeted duplicate-summary blocks above the fold on the audited authoring/discovery/support surfaces, `P120` is now complete after wiring Tailwind CSS v4 into Vite, initializing the repo-level shadcn/ui registry, and seeding the first owned component batch without touching live routes, `P121` is now complete after migrating the shared primitive/data-display layer plus the admin-auth and simulator consumers onto owned shadcn components while removing the old shared card/table/dialog/tab CSS blocks, `P122` is now complete after migrating both the shared shell chrome and the shared page-template/layout grid onto Tailwind utilities while preserving the measured shell budgets plus the split-template R3 baseline, `P123` is now complete after stripping `styles.css` to the certified token layer and capturing full 15-route desktop/mobile Playwright evidence under `output/playwright/p123-t2/`, `P124` is now complete after finishing the post-migration aesthetic-alignment pass, preserving the structural R1–R8 budgets, and capturing full before/after evidence under `output/playwright/p124-t2-{before,after}/`, `P114` is now complete after rebuilding the dashboard into distinct first-run/configured/live-evidence states with one dominant CTA when traffic is absent and one primary evidence block when traffic is present, `P115` is now complete after rebuilding all runtime recovery routes into denser evidence-first operations workspaces with measured desktop main/rail widths of Delivery `75.0% / 23.2%`, Spillover `76.4% / 21.7%`, Metrics `76.4% / 21.7%`, Events `74.6% / 23.2%`, and Simulator `74.7% / 23.6%` while Channels remains full-width, `P116` is now complete after collapsing Setup into a single-column authoring/review flow with measured R3 of `100%` main / `0%` rail and zero raw code blocks above the fold on review at both target sizes, then splitting Outputs into separate empty/draft/configured templates with measured R3 of `100%` main / `0%` rail across all three states and one dominant CTA in each state, `P117` is now complete after moving Configuration to an editor-above-fold layout with a connected decision rail, then rebuilding Reuse and Processing into library-first default states that drop visible heavy edit/review panes from Reuse `2` to `0` and Processing `3` to `0` while both routes keep main `100%` / rail `0%` until an operator opens a pane, `P118` is now complete after rebuilding Capabilities into one category-led navigator plus one selected-area workspace, rebuilding Recipes into one compare/select/review/apply studio, and collapsing Learn into one question desk plus a subordinate live API workspace while preserving deep-link behavior and passing Recipes R8 at both target sizes, and `P119` is now complete after capturing the final desktop/mobile route-by-route certification evidence plus report under `output/playwright/p119-t2/` and confirming the recovered UI clears the final Recovery II gate without further product-code changes. `P125` is now complete after archiving historical tracker detail into `docs/PROGRESS_ARCHIVE.md` and correcting the stale tracker totals. The narrower `P93` plan remains superseded. **`P81` is complete through browser-scoped admin auth integration, uncaught-error sanitization, in-memory admin rate limiting, the admin mTLS auditor narrative, explicit admin HTTP hardening, and structured auth audit logging; `P82-T4` is the active enterprise-hardening follow-up; and `P94` plus `P108` remain eligible to run in parallel because they have no UI coupling.**

---

## Table of Contents

1. [Project Vision](#1-project-vision)
2. [Goals](#2-goals)
3. [Non-Goals](#3-non-goals)
4. [Assumptions](#4-assumptions)
5. [MVP Stack and Rationale](#5-mvp-stack-and-rationale)
6. [System Architecture](#6-system-architecture)
7. [Repo Structure](#7-repo-structure)
8. [Core Abstractions](#8-core-abstractions)
9. [Config and Rules Model](#9-config-and-rules-model)
10. [Logging Design](#10-logging-design)
11. [Admin Surfaces](#11-admin-surfaces)
12. [Dependencies](#12-dependencies)
13. [Testing Strategy](#13-testing-strategy)
14. [Deployment Notes](#14-deployment-notes)
15. [Phase-by-Phase Implementation Plan](#15-phase-by-phase-implementation-plan)
16. [Backend + UI Architecture Direction](#16-backend--ui-architecture-direction)

---

## 1. Project Vision

<!-- Changed 2026-03-23: PlugCore was intentionally narrowed from a general multi-plugin proxy platform to a logging-only product at the user's direction. -->
<!-- Changed 2026-03-28: user directed PlugCore to add a first-class operator UI so teams can discover capabilities and configure logging without hand-editing YAML. -->
<!-- Changed 2026-03-29: strategic repositioning from "enterprise HTTP logging proxy" to "drop-in observability sidecar" after product review concluded that PlugCore's winning edge is developer experience and zero-code visibility, not competing on raw proxy throughput against Nginx/Envoy/Vector. -->
<!-- Changed 2026-03-30: user requested a post-launch operator UI refinement roadmap focused on calmer enterprise-grade design, flatter analytics-style layouts, lighter surfaces, and explicit UI bug hardening before visual redesign work begins. -->
<!-- Changed 2026-04-03: user reviewed the live UI after all P70–P79 work completed and confirmed the product has functional completeness but still presents as visually immature — boxy, equal-weight, over-badged, and inconsistently aligned. A new UI Design Maturity phase (P80) is seeded with explicit enterprise-grade design standards, prohibited pattern inventory, and four implementation tasks targeting a premium software aesthetic. -->
PlugCore is a **drop-in observability sidecar** that gives any HTTP service structured, production-grade logging in under five minutes — without touching application code.

Point it at your backend, open the UI, and you immediately have structured request/response/error logs flowing to stdout, Datadog, Splunk, Elastic, Loki, or any OTLP collector. The built-in operator UI lets you configure everything visually, preview exactly how your logs will look before shipping them, and manage delivery health in real time.

**Core positioning:** PlugCore competes on **Developer Experience (DX)** and **time-to-first-log**, not on raw proxy throughput. Traditional log shippers (Vector, FluentBit, OTel Collector) are powerful but have terrible DX — blind YAML configs, no preview, no visual feedback. PlugCore is the observability tool where you can see what you're doing.

**Target users:**
- Mid-market teams without dedicated platform engineering
- Developers who want observability without becoming infrastructure experts
- Legacy migration teams modernizing old apps without code changes
- Consultants wiring up observability for client projects quickly

## 2. Goals

### 2.1 DX-First Principles (North Star)

1. **Five-Minute Rule:** A new user must go from install to seeing their first structured log in under five minutes
2. **UI-First Configuration:** The UI is the primary config surface; YAML is the advanced escape hatch, not the starting point
3. **Show, Don't Tell:** Every capability must be visible and previewable before it touches production traffic
4. **Zero-Knowledge Start:** A user who has never heard of PlugCore should understand what it does and how to use it within 60 seconds of opening the UI
5. **Escape Hatches, Not Lock-In:** Support config import/export in standard formats (OTel, FluentBit) so teams never feel trapped
6. **One-Command Deploy:** `npx plugcore`, `docker run`, or a single YAML manifest — deployment is a solved problem
7. **Enterprise-Grade UI Quality:** The operator UI must present as polished, premium software — not a college project or prototype. A senior engineer evaluating PlugCore for enterprise adoption must not find the UI a liability. Every page must meet the enterprise design standards in Section 11.3.1: readable hierarchy, minimal chrome, restrained status communication, aligned composition, and a single dominant focal point. Functional correctness is table stakes; visual maturity is a first-class product quality gate.

### 2.2 Product Goals

- Zero-change integration in front of any HTTP backend
- Structured HTTP logging by default with smart auto-detection
- Runtime-configurable logging policy through the UI or YAML
- Per-route logging overrides through visual rule management
- First-class local and remote log delivery with one-click partner setup
- Strong redaction, masking, and trace correlation with preview-before-ship
- Operator-friendly runtime visibility and delivery controls
- Self-serve operator UI for onboarding, feature discovery, and guided configuration
- Pre-built config recipes for common scenarios (Datadog, Elastic, Loki, compliance, dev)
- Config compatibility with OTel Collector and FluentBit output formats
- Docker-first deployment with environment-variable-only config mode for basic setups

## 3. Non-Goals

- No legacy traffic-control, storage, or auxiliary telemetry subsystems beyond logging
- No Redis-backed dynamic config for the logging-only scope
- No generic "plugin marketplace" positioning
- No service discovery, load balancing, or API gateway expansion
- Not competing with Nginx/Envoy/HAProxy on raw proxy throughput — PlugCore is an observability sidecar, not an edge proxy

## 4. Assumptions

- Target backends speak HTTP/1.1
- PlugCore runs as a single process in front of one upstream target (sidecar model)
- Most users will start with the UI and only touch YAML when they need advanced features
- Logging configuration is loaded from YAML, environment variables, or the admin API — all three are first-class
- The operator UI is the primary onboarding and configuration surface for new users
- Rules are used only to control logging behavior
- Logging delivery remains fail-open so request handling is not blocked by sink degradation
- Docker/container deployment is the primary deployment model for production; `npx` is the primary model for local development

## 5. MVP Stack and Rationale

| Component | Choice | Why |
|-----------|--------|-----|
| Language | TypeScript (Node.js 20+) | Existing codebase, strong typing, fast iteration |
<!-- Changed 2026-03-23: updated the proxy-core description after the hardening patch; the runtime now uses a custom Node.js http/https proxy manager with direct response streaming by default and selective buffering when response hooks require mutation/capture. -->
| Proxy Core | Node.js `http`/`https` modules | Matches the current custom proxy manager and response-capture behavior |
| HTTP Server | Node.js `http` module | Direct control over request lifecycle |
| Admin API | `fastify` | Lightweight control plane surface |
<!-- Changed 2026-03-29: Enterprise architecture and React pivot — Operator UI updated to React/Vite SPA, added OpenAPI contract layer -->
| Operator UI | React + Vite SPA served by Fastify | Modern component-based UI with standard routing, data fetching, and testing |
| API Contract | OpenAPI 3.1 + `openapi-typescript` | Machine-readable, versionable API spec with generated TypeScript types |
| Config Format | YAML + JSON Schema | Human-readable config plus strict validation |
| Logging | `pino` + `pino-roll` | Fast structured logging with local file support |
| Route Matching | `path-to-regexp` + `ipaddr.js` | Existing rule matching support |
| CLI | `commander` | Simple operational CLI |
| Testing | `vitest` + React Testing Library | Backend tests and component-level UI tests |
| Build | `tsx` + `tsc` (backend), Vite (frontend) | Separate build pipelines optimized for each layer |

## 6. System Architecture

```
          +-----------------------------+
          |      Operator UI (web)      |
          +--------------+--------------+
                         |
                         v
                 +--------------------------------------+
                 |               PlugCore               |
Client --------->| Ingress -> Logging Policy -> Proxy --|-----> Backend
                 |             (rules + plugin)         |
                 |                                      |
                 | Admin API / UI surface (:9090)       |
                 +--------------------------------------+
                                |
                                v
                      Local / HTTP / OTLP / Sink outputs
```

### Request Flow

1. PlugCore accepts an HTTP request.
2. A `PlugContext` is created with request, response, timing, and trace metadata.
3. Logging rules are evaluated for the request.
4. The logging plugin emits request logs if enabled by policy.
5. The request is proxied upstream.
6. The logging plugin emits response or error logs.
7. The shaped event is written to local outputs and/or queued for remote delivery.

## 7. Repo Structure

```
plugcore/
  src/
    admin/         [Fastify admin API: routes, services, auth, SSE]
    cli/           [command-line interface: start, config, plugins commands]
    config/        [YAML/JSON config loading, validation, OTel/FluentBit interop]
    core/          [HTTP proxy, request/response pipeline, body handling]
    generated/     [auto-generated TypeScript types from openapi/admin-api.yaml]
    plugins/
      logging.plugin.ts
      logging/     [logging plugin: delivery, masking, routing, sampling, preflight…]
    [redis/]       [LEGACY ARTIFACT — deleted in 2026-04-03 codebase audit; grep P97-T2 for any remaining stale references]
    rules/         [rule engine: glob/path/IP/header matchers, rule registry]
    shared/        [shared types and API adapter utilities]
    types/         [project-wide TypeScript type exports]
    ui/            [Vite + React 19 operator UI (served at /ui by Fastify)]
    utils/         [utility modules shared across src/]
  config/
    default.yaml
    schema/
      config.schema.json
      plugins/
        logging.schema.json
  tests/
    unit/
    integration/
    e2e/           [Playwright browser harness against real PlugCore/Admin stack]
    fixtures/
  docs/
    MASTER_PLAN.md
    PROGRESS_TRACKER.md
    PROGRESS_ARCHIVE.md
    UI_BACKEND_ARCHITECTURE.md
  openapi/
    admin-api.yaml [canonical OpenAPI 3.1 contract — source of truth for admin API]
  deploy/
    docker-compose.sidecar.yaml
    kubernetes-sidecar.yaml
  README.md
  AGENTS.md
  Dockerfile
```

## 8. Core Abstractions

### 8.1 PlugContext

The request-scoped object that carries:

- request metadata
- response state
- trace and correlation identifiers
- timing information
- plugin/rule-derived state used for logging enrichments

### 8.2 Logging Plugin

The only product-facing plugin. It is responsible for:

- canonical event construction
- sampling decisions
- body/header capture
- redaction and masking
- schema shaping
- processor execution
- local and remote delivery
- audit channel support
- runtime state and runtime controls

### 8.3 Rule Engine

Rules exist only to override logging behavior per request. A rule targets `plugin: "logging"` and may:

- override logging config
- suppress logging for matching traffic
- enable or tune audit behavior for specific paths or request classes

## 9. Config and Rules Model

### 9.1 Bootstrap Config

The root config includes:

- `server`
- `proxy`
- `admin`
- `plugins.logging`
- `rules`

No Redis section exists in the logging-only plan.

### 9.2 Runtime Config

- YAML bootstrap config is loaded on startup
- environment variable overrides remain supported for safe top-level settings and logging config
- admin API updates mutate in-memory runtime state for the current process

### 9.3 Rules

Rules are evaluated per request and only target the logging plugin:

```yaml
rules:
  - plugin: 'logging'
    match:
      path: '/health'
    config:
      capture:
        response:
          enabled: false
```

## 10. Logging Design

### 10.1 Canonical Events

PlugCore emits:

- `http.request`
- `http.response`
- `http.error`

Canonical events include request id, correlation id, trace ids, request metadata, response metadata, durations, enrichments, and optional captured payloads.

### 10.2 Schema Profiles

- `plugcore`
- `ecs`
- `otel-flat`

### 10.3 Outputs and Delivery

Supported output paths:

- `stdout`
- rolling file outputs
- HTTP delivery destinations
- OTLP/HTTP destinations
- sink registry entries built on the delivery plane

Delivery keeps batching, buffering, retry/backoff, overflow handling, and fail-open request semantics.

### 10.4 Processors and Enrichment

Processors run before schema shaping and delivery. Built-in processor support includes:

- header enrichment
- state enrichment
- field mapping
- Datadog log correlation

Custom processor registration remains part of the logging surface.

### 10.5 Audit Channel

The audit channel remains a nested logging channel that can inherit and override:

- outputs
- capture policy
- redaction policy
- processors
- schema profile

### 10.6 Runtime Controls

Operators can inspect and control logging delivery at runtime:

- pause
- resume
- flush
- replay
- purge
- test

These controls apply to HTTP destinations, OTLP destinations, and configured sinks.

## 11. Admin Surfaces

### 11.1 Admin API

Retained control-plane scope:

- health
- logging plugin inspection and config update
- runtime logging controls
- delivery telemetry export (Prometheus text, structured JSON, health transitions, alert recommendations)
- event inspector (recent canonical events with filtering, search, and bounded aggregation)
- global config view/update for safe proxy settings
- rule CRUD for logging rules

### 11.2 CLI

Retained CLI scope:

- start (with zero-config `--target` quick-start mode)
- status
- config show/set
- logging/plugin inspection workflows used by the admin API
- `npx plugcore --target <url>` for instant zero-install usage

### 11.3 Operator UI

The operator UI is the **primary onboarding and configuration surface** for new users. YAML is the advanced escape hatch.

Shipped UI scope:

- feature discovery for outputs, partner profiles, routing, audit, enrichment, redaction, and spillover capabilities
- guided onboarding for placing PlugCore in front of an upstream service
- reusable-config authoring for shared HTTP/OTLP remote defaults plus HTTP/OTLP output templates and delivery templates
- form-driven logging configuration with safe defaults and advanced controls
- secret-safe runtime inspection and delivery actions
- operator-friendly health, queue, spillover, and alert-state visibility
- delivery telemetry dashboard with per-destination metrics, health transition timeline, and alert rule recommendations
- live event inspector for searching recent canonical events with pattern summaries, filtering, and detail expansion

Delivered UI scope (DX extension, P44–P50 — all shipped):

- first-run welcome screen with "your first log" moment and one-click partner paths (P44)
- config recipes gallery with one-click apply for common scenarios (P45)
- OTel/FluentBit config import with side-by-side preview (P46)
- contextual help tooltips and setup-progress tracking (P47)
- "What's Next" recommendation engine on the dashboard (P47)
- in-product documentation hub with interactive API explorer and tutorials (P50)

### 11.3.1 Enterprise UI Design Standards

<!-- Changed 2026-04-03: added explicit design quality standards and prohibited patterns after user review of the live UI confirmed that functional completeness has been achieved but visual maturity has not. The P70–P79 work improved the foundation; P80 must close the remaining gap. -->

**Design north star:** The PlugCore operator UI must present as serious, premium software — the kind of product a senior engineer would confidently demonstrate in a customer evaluation, a security review, or an internal architecture decision. It must not resemble a student project, a hackathon prototype, or a feature-complete-but-visually-immature internal tool.

Reference standard: products like Linear, Vercel Dashboard, Stripe Radar, Railway, and Tailscale Admin share a specific quality — calm composition, strong hierarchy, disciplined color restraint, flat surfaces with minimal chrome, and confident control styling. That is the target aesthetic for PlugCore.

#### Acceptance Criteria — All Routes

A route passes the enterprise design bar only when all of the following are true:

1. **Hierarchy is readable in 5 seconds.** The three most important facts on the page can be extracted by scanning, without reading paragraph text. If a user cannot identify the primary information and primary action within 5 seconds, the hierarchy is wrong.
2. **Box count is minimal.** Bordered containers are used only where they communicate meaningful structural separation. A page with more than two visually prominent bordered regions on initial viewport fails this criterion and requires revision.
3. **No decorative separation.** Dividers, borders, and panel chrome must communicate structure, not visual activity. Any border that exists only to fill visual space or to group content that spacing alone could separate must be removed.
4. **Status is calm.** Status indicators use typography weight, subtle color shifts, or small monochrome dot indicators. Colorful full-width pill badges on routine states (unconfigured, disabled, pending, waiting) are not acceptable.
5. **Alignment is consistent.** Text edges, input left edges, and label widths align within sections. Content must not look arbitrarily placed. A misaligned label or input within a structured form is a defect, not a style preference.
6. **A clear primary focal point exists.** Every page has one obvious center of attention. Secondary information is visually subordinate to the primary. If everything competes equally, the composition is wrong.
7. **Controls feel production-grade.** Buttons, toggles, and form inputs look like they belong in a commercial software product. Controls that feel toy-like, over-rounded, or heavily tinted fail this criterion.

#### Explicitly Prohibited Patterns

The following patterns are prohibited in the PlugCore operator UI. They must be eliminated wherever they currently exist and must not be introduced in new work:

1. **Box accumulation.** Sections grouped inside bordered containers that are themselves inside larger bordered containers. Cards inside cards. Panels within panels. This creates visual noise and structural confusion without communicating genuine hierarchy.

2. **Equal-weight composition.** Multiple content blocks — stat cards, guidance panels, content tables, action tiles — that all receive the same visual prominence. Nothing is primary, everything competes. The user cannot identify where to look first.

3. **Label-above-value card grids.** Small uppercase category labels above large values, presented in individual bordered cards arranged in a row across a section. This is the most common immature dashboard pattern. Flat label-value rows with typographic contrast are always preferred over a grid of bordered stat cards.

4. **Badge and pill inflation.** Applying full-color rounded pill badges to every status state — "unconfigured", "disabled", "pending", "waiting", "done" — treats visual ornamentation as information. Routine status must be communicated through calm typographic treatment, not prominent colorful labels.

5. **Nested section chrome.** Heavy titled bordered sections inside form pages — for example, configuration attribute groups presented as individually bordered panels within a larger bordered card — creates claustrophobic, bureaucratic layouts that look like a generated form rather than a designed product.

6. **Empty state decoration.** Empty states filled with decorative bordered containers, heavy suggestion blocks, or illustrated placeholders that compensate for absent content with visual weight. Empty states must be calm, minimal, and composed.

7. **Form section overboxing.** Multi-section forms where every section lives in its own bordered titled panel. Sections must be separated by spacing and typographic hierarchy — not by structural boxes.

8. **Crowded equal-weight panel grids.** Placing multiple panels of equal visual weight side by side when the user's attention should be directed primarily to one of them. Forces parsing rather than scanning.

#### Design Language Requirements

| Element | Required Treatment | Prohibited Treatment |
|---------|-------------------|---------------------|
| Surfaces | Flat, calm white or near-white. Minimal fill variation. | Colored section fills, prominent gradients, patterned backgrounds |
| Structural separation | Spacing and typographic hierarchy. Hairline dividers only when structural purpose is clear. | Prominent bordered boxes for every section, nested panel chrome, decorative dividers |
| Status communication | Monochrome dot indicators, muted typography weight changes, color only for critical/error states. | Colorful full-width pill badges on routine operational states |
| Typography hierarchy | Four explicit levels: page title, section heading, primary value, secondary label. Visually unambiguous at every zoom. | Flat text where all elements appear the same weight and size |
| Color application | Near-monochrome base with one accent. Color reserved for error, active, and destructive states. | Decorative multi-hue accents, colored card tints, badge rainbow systems |
| Spacing | Generous and consistent. Content must breathe. Dense packing is permitted only in genuinely data-dense contexts with clear structural intent. | Dense packing that makes pages feel cramped without data to justify it |
| Control styling | Crisp, minimal, well-proportioned. Matches the visual register of commercial software. | Over-rounded, colorful, gradient-filled, or heavily bordered controls |
| Stat presentation | Flat inline label-value rows, or minimal KPI strips with strong typographic contrast. | Grid of individually bordered cards each containing one number with an uppercase label |

### 11.4 Architecture Direction (Backend + UI)

<!-- Changed 2026-03-29: Enterprise architecture and React pivot — V1 migration (P59–P63) complete, V2 enterprise migration (P64–P69) defined with React/Vite SPA, OpenAPI contracts, admin security, and strict backend decoupling. -->

**V1 migration (P59–P63): Complete.** The initial architecture migration delivered a service layer, SSE data flow, shared TypeScript API types, and a hand-rolled reactive rendering layer. These improvements addressed the most urgent structural issues in the original codebase.

**V2 migration (P64–P69): Enterprise Architecture & React Pivot.** The V1 approach does not scale to PlugCore's enterprise ambitions. The hand-rolled reactive UI layer still mixes two rendering models and lacks standard frontend tooling. The shared TypeScript types are not machine-readable by CI/CD or external consumers. The admin API has no authentication. The backend service layer still leaks plugin internals through `PluginRegistry`.

**Key V2 changes:**
- **React/Vite SPA:** The zero-dependency self-contained HTML constraint has been lifted. The operator UI will be rebuilt as a React (or Preact) SPA built with Vite, served by Fastify from compiled static assets. The single-process sidecar deployment model is preserved.
- **OpenAPI 3.1 contract:** `src/shared/api-types.ts` is replaced by a formal OpenAPI spec (`openapi/admin-api.yaml`). TypeScript types are generated from the spec. CI/CD checks enforce spec validity and detect breaking changes.
- **Admin API security:** Authentication middleware (API key, optional mTLS) protects the admin API. Audit trails capture authenticated actor identity.
- **Strict backend decoupling:** Plugin-facing interfaces replace direct `PluginRegistry` access in the service layer. Admin services depend on abstractions, not plugin internals.
- **Modern frontend practices:** React Router for routing, TanStack Query for data fetching and SSE cache integration, React Testing Library for component tests.

**Full details:** See `docs/UI_BACKEND_ARCHITECTURE.md` for the complete V2 analysis, recommended direction, migration phases, risks, rationale, and reusable agent prompt block.

**Migration sequencing:** P64–P69 must complete before P44–P50 (DX-first extension). DX features will be built with React from the start.

### 11.5 Enterprise Readiness & Scale

<!-- Changed 2026-03-29: Enterprise architecture and React pivot -->

This section defines what it means for PlugCore to be ready for huge teams and enterprise deployments.

#### Security & Trust

- **Admin API authentication.** All mutating endpoints require authentication via API key (`Authorization: Bearer <key>` or `X-API-Key` header). Read endpoints optionally require authentication based on deployment policy.
- **Mutual TLS.** Enterprise deployments can require client certificates on the admin port using the existing transport-security infrastructure.
- **Strict secrets management.** Secret material (API keys, TLS certificates, partner credentials) is managed through environment variables or file references. The admin API never returns secret values — only safe metadata about secret health and posture.
- **Audit trail.** All configuration changes record the authenticated actor identity, timestamp, and change summary. Config-history revisions are immutable and bounded.

#### Strict API Contracts

- **OpenAPI 3.1 as the source of truth.** The admin API contract is defined in a version-controlled OpenAPI specification. TypeScript types for both backend and frontend are generated from this spec — not hand-maintained.
- **CI/CD automation.** CI checks validate the OpenAPI spec, detect breaking changes, and ensure generated types are up to date. Large teams and partner integrations can automate against the spec.
- **Versioning.** The API version is tracked in the OpenAPI spec. Breaking changes are communicated through version increments and migration guides.
- **SDK generation.** Enterprise consumers can generate clients in any language from the OpenAPI spec.

#### Decoupled Backend Architecture

- **No God Objects.** The `PluginRegistry` is no longer passed through the admin API or service layer. Services depend on narrow, well-defined interfaces.
- **Plugin-facing interfaces.** Abstract interfaces (`ILoggingPluginRuntime`, etc.) define the contract between the admin/service layer and plugin internals. A change inside the logging plugin that does not alter the interface cannot break the admin API.
- **Testable in isolation.** Service-level unit tests use mocked interface implementations without instantiating real plugins, enabling fast, focused testing at enterprise scale.

## 12. Dependencies

### 12.1 Production Dependencies

- `ajv`
- `commander`
- `fastify`
- `ipaddr.js`
- `js-yaml`
- `path-to-regexp`
- `pino`
- `pino-pretty`
- `pino-roll`
- `safe-regex2`
- `uuid`

### 12.2 Scope Reduction

The logging-only cleanup removes the legacy dependencies and subsystems that only existed for the retired non-logging product surface.

## 13. Testing Strategy

Keep coverage for:

- proxy behavior
- request context and trace extraction
- logging config validation and loading
- logging plugin event generation
- masking/redaction
- HTTP delivery and OTLP delivery
- sink and processor registries
- rule-driven logging overrides
- admin API, CLI, and operator UI behavior relevant to logging
- graceful shutdown and error handling

Remove tests that only validate removed features.

## 14. Deployment Notes

- Default runtime remains a single Node.js process (sidecar model)
- Admin API remains optional and separate from the proxy port
- Remote delivery is still fail-open
- File outputs remain optional
- `npx plugcore --target http://localhost:3000` should work with zero config files for local development
- Docker image should accept `PLUGCORE_TARGET`, `PLUGCORE_PRESET`, and partner-specific env vars (e.g., `DD_API_KEY`) for zero-YAML container deployment
- Environment-variable-only config mode: for basic setups, every essential setting should be configurable via env vars without a YAML file
- Kubernetes sidecar manifests and docker-compose templates should be provided as deployment recipes

## 15. Phase-by-Phase Implementation Plan

### 15.1 Legacy Foundation

The previous multi-plugin implementation phases built the proxy, context, logging runtime, rule engine, admin API, CLI, and delivery plane now reused by the logging-only product. Those phases are treated as historical foundation, not active scope.

### 15.2 Current Phase: Logging-Only Cleanup

<!-- Changed 2026-03-23: added P15 because the product scope was intentionally narrowed to logging-only and the repository now needs a corresponding cleanup across code, docs, tests, and dependencies. -->
This phase removes non-logging capabilities and simplifies the runtime around the logging product without rewriting the core proxy and logging delivery path that already work.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P15-T1 | Logging-only product cleanup | P13-T1 | Refactor PlugCore into a logging-only proxy product. Remove the retired non-logging feature surface, the external-store integration that supported it, and related schemas/docs/tests/dependencies. Preserve request proxying, logging config/schema/defaults, rule-driven logging overrides, logging processors/sinks/remote delivery/audit/trace correlation, and logging-focused admin/CLI controls. Update package metadata, README, master plan, and progress tracker so they no longer describe a general multi-plugin platform. | Run targeted logging/admin/config/rules regressions, `npm run lint`, `npm run build`, `npm test`, and stale-term searches for removed capabilities and product claims. |
| P15-T2 | Logging runtime correctness fixes | P15-T1 | Fix confirmed runtime correctness bugs in the logging-only baseline. Ensure local logging still emits correctly when the effective logging level is lower than the injected server logger level, and ensure effective trace header priority is honored for programmatic startup and rule-driven per-request overrides. Add regression coverage for both cases and keep the patch aligned with the current runtime architecture. | Run targeted logging/context/admin regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.3 Post-Audit Hardening

<!-- Changed 2026-03-23: added P16 after the follow-up audit confirmed real proxy streaming, request-body buffering, delivery validation, and rule-validation gaps that required a focused hardening task. -->
<!-- Changed 2026-03-24: added P16-T2 after review of the hardening patch found that per-request logging overrides requiring dedicated local outputs could drop local events when the base runtime used the shared request logger. -->
This phase ships narrowly-scoped fixes for the remaining audit-confirmed runtime gaps without reopening the broader product-scope cleanup.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P16-T1 | Proxy and delivery hardening | P15-T2 | Restore streaming proxy behavior for the default logging-only request path while preserving buffered response hooks where mutation is still required. Avoid logging-only request-body auto-buffering when headers already prove the payload will be excluded or exceed all configured capture limits. Reject malformed rule path/IP matchers and zero-valued delivery capacities before they reach the runtime. Fail explicit dedicated local-output transport misconfiguration instead of silently falling back to the shared request logger, and move `pino-pretty` into production dependencies so documented pretty stdout works in published installs. Add regression coverage for the proxy, validator, logging plugin, shutdown, and plugin-body-buffering paths. | Run focused proxy/logging/validator/shutdown regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P16-T2 | Rule-driven local logging fallback | P16-T1 | Preserve local log emission for matching per-request logging overrides that require dedicated local transports when the base runtime still uses the shared request logger. Keep the explicit startup failure path for genuinely misconfigured dedicated local transports, and add regression coverage for the per-request override path at both plugin and rule-engine levels. | Run focused logging regressions for the plugin and rule-engine paths, `npm run lint`, `npm run build`, and `npm test`. |

### 15.4 Enterprise Delivery Routing

<!-- Changed 2026-03-24: added P17 to push the hardened baseline toward a more enterprise-ready logging platform with policy-driven destination routing, stronger Datadog-class delivery ergonomics, and operator-friendly runtime workflows. -->
<!-- Changed 2026-03-24: added P17-T2 after the routing batch to keep the next enterprise logging slice focused on delivery-health telemetry and pressure semantics instead of scattering more one-off sink flags. -->
This phase expands the logging platform around the existing delivery plane so teams can adopt PlugCore as a first-class enterprise log router instead of wiring custom per-destination logic outside the product.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P17-T1 | Destination routing and operator workflows | P16-T2 | Add a clean routing selector model for remote HTTP outputs, OTLP outputs, and buffered/custom sinks so operators can fan out logs by channel, event, level, and outcome without duplicating whole logging configs. Upgrade the delivery/vendor-profile plumbing so Datadog-class HTTP shipping can derive correlation and unified-service metadata from canonical events across schema profiles without requiring extra processors. Expose runtime inspection/action workflows in the CLI for logging delivery controls, surface routing-aware runtime state, and update schema/default config/docs/examples with regression coverage for routing, Datadog delivery, and CLI/admin behavior. | Run focused logging delivery, routing, and CLI regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P17-T2 | Delivery health telemetry and pressure policies | P17-T1 | Build an operator-facing delivery health layer on top of the routed fan-out model: aggregate per-channel/per-destination queue pressure, retry/degraded state, filtered-vs-dropped-vs-sent counters, and last-success/last-error signals into a clean admin/CLI summary. Tighten the fail-open delivery semantics with explicit pressure-policy wording and examples so teams can reason about backpressure, overflow, and alerting without reading raw runtime internals. Add regression coverage and docs/examples for degraded destinations, pressure visibility, and health summarization across HTTP, OTLP, and sink-backed outputs. | Run focused delivery-health/admin/CLI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.5 Partner Delivery Profiles

<!-- Changed 2026-03-24: added P18 after the delivery-health batch to keep the next enterprise slice focused on first-class partner integrations and transport auth/TLS ergonomics instead of forcing teams to hand-roll those concerns with custom vendor profiles. -->
This phase expands PlugCore's plug-and-use partner story so enterprise teams can onboard major downstream logging platforms without building their own delivery wrappers, auth glue, or field-mapping shims.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P18-T1 | Partner profiles and delivery auth hardening | P17-T2 | Add first-class partner delivery ergonomics on top of the routed, health-aware delivery plane. Expand the HTTP delivery/profile model with reusable auth config and env-backed secret loading for common patterns such as bearer tokens, basic auth, and arbitrary header credentials, then add at least one additional built-in enterprise partner profile beyond Datadog so teams can ship to a mainstream downstream system without custom code. Keep the public config coherent, document the supported partner/auth patterns and safe failure behavior, and add regression coverage for auth resolution, partner payload shaping, and admin/CLI visibility. | Run focused partner-delivery/auth regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.6 Destination Templates And Config Reuse

<!-- Changed 2026-03-24: added P19 after shipping P18 so the next enterprise slice attacks output-config sprawl with reusable destination templates/shared defaults instead of more ad hoc per-output flags. -->
This phase reduces remote-output config duplication so teams can scale routed fan-out across partners and channels without repeating auth, profile, and delivery settings in every output block.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P19-T1 | Destination templates and shared remote defaults | P18-T1 | Introduce a clean reusable destination-template model for HTTP outputs, OTLP outputs, and buffered HTTP sinks so operators can define shared auth, headers, profile config, and delivery defaults once and reference them from per-channel outputs with explicit override precedence. Keep admin/runtime visibility clear about the fully resolved destination state without exposing secrets, preserve the existing routed fan-out and fail-open semantics, and add docs/examples/regressions for template resolution, override behavior, and operator workflows. | Run focused config/admin/logging delivery regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.7 Remote Transport Security

<!-- Changed 2026-03-24: added P20 after shipping template/default reuse so the next enterprise slice can harden outbound remote connectivity with first-class TLS/mTLS and trust controls instead of forcing teams to bolt that onto each destination manually. -->
This phase hardens PlugCore's outbound delivery plane for enterprise networks where collectors and partner endpoints require custom trust roots, client certificates, or stricter TLS behavior than the Node defaults.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P20-T1 | TLS/mTLS and trust controls for remote destinations | P19-T1 | Add a coherent outbound TLS/security model for HTTP outputs, OTLP outputs, and buffered HTTP sinks that supports shared defaults/templates, custom CA bundles, optional client certificates/keys, server-name override when required, and explicit verification behavior with safe defaults. Keep secret material env-loadable and redacted in admin/runtime views, reuse the new destination-template layer instead of adding one-off flags everywhere, document the operational semantics and partner examples, and add regression coverage for config validation, runtime visibility, and successful TLS option propagation into the remote delivery clients. | Run focused transport-security/config/admin/logging delivery regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.8 Enrichment Profiles And Transform Hooks

<!-- Changed 2026-03-24: added P21 after shipping outbound TLS so the next enterprise slice can reduce enrichment/processor config sprawl and make team-specific shaping plug-and-use instead of forcing verbose per-policy processor chains. -->
This phase improves operator ergonomics and extensibility around event enrichment so teams can layer tenant/service/environment metadata and payload transforms without hand-rolling a large processor block for every channel or destination.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P21-T1 | Enrichment profiles and transform hooks | P20-T1 | Introduce reusable enrichment-profile and processor-template support so operators can define shared service/team/tenant/environment metadata and common extraction/mapping chains once, then apply them to default/audit logging policies with explicit override precedence. Expand the built-in processor surface with first-class request/query/state extraction and value-transform hooks that stay canonical-field-safe, remain compatible with custom processor registration, and surface clear runtime/admin visibility about the effective enrichment pipeline. Document recommended enterprise patterns for multi-team metadata and field shaping, and add regression coverage for template resolution, transform behavior, runtime visibility, and fail-safe handling when transforms drop or rewrite events. | Run focused processor/config/admin/logging regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.9 Observability Partner Expansion

<!-- Changed 2026-03-24: added P22 after shipping enrichment reuse so the next enterprise slice can turn the stronger shaping pipeline into plug-and-use delivery for additional mainstream observability backends instead of forcing teams to register custom vendor profiles. -->
<!-- Changed 2026-03-24: clarified that P22-T1 also upgrades the HTTP partner-profile layer to support batch-aware serialization because Elastic bulk ingest and Loki push semantics cannot be expressed cleanly with the previous per-event-only payload builder. -->
This phase expands PlugCore's first-class downstream coverage beyond Datadog and Splunk so more teams can adopt it as their logging edge without building partner-specific payload shims.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P22-T1 | Elastic and Loki partner profiles | P21-T1 | Upgrade the HTTP partner-profile layer so profiles can shape partner-specific batches and headers instead of only per-event payloads, then add first-class delivery profiles for Elastic-compatible HTTP bulk ingest and Grafana Loki-style HTTP shipping. Ship coherent `profileConfig` models, template/auth/TLS compatibility, and field-mapping defaults that leverage the new enrichment pipeline instead of requiring hand-built processors for common labels and streams. Expose runtime/admin visibility for resolved partner-profile state, document recommended operator examples, and add regression coverage for payload shaping, partner-specific headers/labels, routed delivery, and safe failure semantics across direct HTTP outputs and buffered HTTP sinks. | Run focused partner-profile/logging/admin regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.10 Audit Hardening Follow-Up

<!-- Changed 2026-03-24: added P23 after a user-directed audit found a few cross-cutting lifecycle, fail-open, runtime-visibility, and auth-resolution gaps that needed a narrow hardening pass without displacing the next partner-profile feature slice. -->
This phase captures focused audit-confirmed fixes that keep the logging runtime correct and operator-visible without reopening the broader feature roadmap.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P23-T1 | Audit hardening follow-up | P21-T1 | Fix the confirmed cross-cutting audit issues without broad refactors: preserve fail-open logging behavior when custom sink or delivery enqueue paths fail, make runtime plugin config updates honor the documented `onDestroy -> onInit` lifecycle, keep buffered-http sink runtime visibility aligned with the actual resolved `profileConfig`, and harden env-backed transport auth resolution against whitespace-misconfigured env names. Add regression coverage and keep `P22-T1` as the next recommended feature slice. | Run focused registry/logging delivery/sink/auth regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.11 Durable Remote Delivery

<!-- Changed 2026-03-24: added P24 after shipping first-class Elastic/Loki delivery so the next enterprise slice hardens durability and recovery under downstream outages instead of only adding more integrations. -->
This phase hardens PlugCore's remote delivery plane so operators can survive partner outages and queue pressure with cleaner recovery semantics than the current in-memory fail-open buffering alone.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P24-T1 | Disk-backed spillover and replay controls | P22-T1, P23-T1 | Add an opt-in durable spillover layer for HTTP outputs, OTLP outputs, and buffered HTTP sinks that can persist queued events to disk when in-memory delivery is under sustained pressure or a destination stays degraded. Keep request handling fail-open, preserve routed multi-destination semantics, and expose runtime/admin visibility plus control actions for spool status, replay, and purge. Document the operational model, cleanup semantics, and restart behavior, and add regression coverage for spillover, replay, restart-safe recovery, and pressure visibility. | Run focused delivery/admin/logging regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.12 Delivery Telemetry Export

<!-- Changed 2026-03-24: added P25 after shipping durable spillover so the next enterprise slice turns delivery health/spool state into alert-friendly metrics instead of relying on runtime inspection alone. -->
This phase turns PlugCore's internal delivery-health and spillover state into machine-consumable telemetry so operators can alert on downstream degradation before it becomes sustained data loss.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P25-T1 | Delivery metrics and alert surfaces | P24-T1 | Export structured delivery telemetry for HTTP, OTLP, and buffered sinks, including queue depth, spillover depth, retry/failure/drop/replay counters, and destination health transitions in a format operators can scrape or ship to their monitoring stack. Keep the model consistent with the existing delivery-health/runtime summaries, document alerting patterns for queue and spillover pressure, and add regression coverage for the exported metrics surface plus health-to-telemetry consistency. | Run focused delivery/admin/CLI/metrics regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.13 Operator UI and Guided Configuration

<!-- Changed 2026-03-28: added P26 after the user asked PlugCore to prioritize a best-in-class UI for discovering features, operating the product, and configuring logging without requiring manual YAML-first workflows. -->
This phase adds a first-class operator UI on top of the existing logging/runtime/admin foundations so teams can understand what PlugCore offers, wire it into their software, and manage ongoing logging behavior without relying only on docs, raw JSON, or hand-authored config.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P26-T1 | Operator UI shell and feature discovery | P24-T1 | Add a polished operator web UI backed by the existing admin API so teams can see what PlugCore offers without reading raw docs or YAML. Surface feature discovery for channels, outputs, partner profiles, routing, audit, enrichment, redaction, spillover, and runtime controls; reuse the current secret-safe runtime/config views wherever possible; and keep the experience strong on desktop and mobile. Add docs and regression coverage for UI serving, capability discovery, and runtime visibility. | Run focused admin/UI/logging regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P26-T2 | Guided logging configuration workflows | P26-T1 | Add guided configuration flows that let operators connect their upstream service and configure local outputs, remote destinations, routing, audit policy, redaction, enrichment, and spillover without hand-authoring YAML. Support validation, preview/diff or export, safe secret entry, and runtime/admin-backed updates while preserving access to advanced controls. Add docs/examples and regression coverage for onboarding, config editing, and validation failures. | Run focused UI/admin/config/logging regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.14 Sampling Observability and UI Control

<!-- Changed 2026-03-28: added P27 after completing the operator UI — operators can configure sampling rates via presets but have zero visibility into what percentage of traffic is actually being logged, making sampling a black box in production. -->
This phase adds end-to-end sampling observability so operators can see effective sampling policy, track per-tier acceptance/rejection counters, export sampling metrics alongside delivery telemetry, and configure sampling rates through the UI setup wizard instead of requiring YAML edits.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P27-T1 | Sampling observability and UI control | P25-T1, P26-T2 | Add per-channel sampling counters (totalRequests, sampledResponses, droppedBySuccessRate, droppedByErrorRate, droppedBySlowRate) to the logging plugin, expose effective sampling policy and counters in runtime state, export `plugcore_sampling_*` metrics in Prometheus text and structured JSON formats alongside existing delivery metrics, show sampling stats in CLI runtime and metrics output, add sampling rate controls to the UI setup wizard and sampling capability to the feature catalog, display sampling policy and live counters on the UI dashboard and metrics pages, and add unit and integration test coverage for sampling counters, metrics export, and runtime state exposure. | Run focused logging/admin/CLI/UI/metrics regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.15 Live Event Inspector

<!-- Changed 2026-03-29: added P28 after completing all planned phases — operators can configure logging, see delivery metrics, and manage rules, but have zero visibility into the actual canonical events PlugCore produces, making it impossible to verify redaction, schema shaping, sampling, enrichment, or routing behavior without reading raw log files. -->
This phase adds a live event inspector so operators can see recent canonical events directly in the UI, validate that logging is working correctly, and debug redaction, enrichment, and routing behavior without leaving the product.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P28-T1 | Event ring buffer and inspector UI | P27-T1 | Add an in-memory ring buffer to the logging plugin that captures recent canonical events after processing, redaction, and schema shaping with configurable buffer size and safe defaults. Expose `GET /events/recent` with filtering by channel, event type, level, method, path, and status range, and `DELETE /events` to clear the buffer. Surface buffer stats in runtime state. Add a polished Event Inspector page to the operator UI with auto-refreshing event list, expandable event details, filter controls, clear action, and buffer stats. Update schema, default config, docs, and add regression coverage for the buffer, admin endpoints, and UI serving. | Run focused event-inspector/admin/logging regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.16 Rule Lifecycle Management

<!-- Changed 2026-03-29: added P29 after completing the event inspector — operators can add rules through the UI but cannot edit, delete, toggle, or see whether rules are matching traffic. The rule engine also tracks zero match statistics, giving operators no runtime visibility into rule effectiveness. For an enterprise logging product where rules control per-route logging policy, this is a critical operator workflow gap. -->
This phase adds per-rule match counters to the rule engine and completes the operator UI rule management lifecycle so teams can create, edit, toggle, delete, and test rules without leaving the product.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P29-T1 | Rule match counters and full CRUD UI | P28-T1 | Add per-rule match counters (totalMatches, lastMatchAt) to the rule engine that increment on every match and survive rule engine reconstruction across admin API updates. Enrich `GET /rules` with per-rule match stats. Add `POST /rules/test` endpoint that dry-runs a rule match definition against recent inspector events and returns matched events. Update the operator UI rules table with match count, last match time, inline enable/disable toggle, edit button, delete button with confirmation, and test button that shows matched inspector events. Add an edit rule form pre-populated with current values and full match condition support (path, method, clientIp, headers). Add rules metric card to the dashboard. Update capabilities catalog. Add unit tests for match counters, stat preservation across reconstruction, testMatch, and admin API tests for stats exposure, rule test endpoint, and toggle behavior. | Run focused rules/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.17 OTLP Operator Workflow Completion

<!-- Changed 2026-03-29: added P30 after inspecting the fully shipped P29 codebase — OTLP delivery is already enterprise-ready in backend/runtime/admin surfaces, but the guided operator UI still only creates HTTP destinations, leaving OTLP as a YAML/JSON-only feature. The UI config builder also emits invalid shapes for custom-header auth and masking, so guided workflows need a focused parity/correctness pass. -->
This phase closes the OTLP product-completion gap by finishing guided operator workflows for a transport that already exists in the runtime, schema, admin API, health views, and docs.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P30-T1 | OTLP destination workflow completion | P29-T1 | Complete OTLP operator workflows so OTLP is no longer a backend-only or JSON/YAML-only capability. Update the setup wizard remote-destination step to let operators choose HTTP or OTLP and configure OTLP essentials including URL, protocol/compression defaults, secret-safe auth references, resource attributes, scope name/version, and optional routing. Update the Outputs page add-destination workflow to support both HTTP and OTLP destinations with preview/apply/export flows that still rely on server-side validation. Fix the current guided-config correctness gaps where custom-header auth uses the wrong field name and masking is written outside `redaction.masking`, so the UI generates valid logging config for both new and existing flows. Refresh the operator docs/capabilities copy as needed and add regression coverage for the new UI controls and corrected config generation. | Run focused admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.18 Reusable Destination Defaults And Templates UI

<!-- Changed 2026-03-29: added P31 after completing OTLP workflows — reusable HTTP/OTLP defaults and templates already exist in backend/runtime/admin/config surfaces, but operators still cannot manage or apply them through the UI, leaving one of PlugCore's strongest config-reuse capabilities stranded behind raw JSON/YAML. -->
This phase completes the reusable destination workflow so teams can define shared HTTP/OTLP/delivery defaults once, apply them in guided UI flows, and understand where those reusable building blocks are active without leaving the product.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P31-T1 | Reusable destination defaults and templates UI | P30-T1 | Add a dedicated operator workflow for `remoteDefaults.http`, `remoteDefaults.otlp`, `templates.outputs.http`, `templates.outputs.otlp`, and `templates.delivery` so teams can create, edit, delete, preview, and apply reusable destination and delivery building blocks without hand-authoring JSON or YAML. Reuse the existing server-side validation plus preview/export/apply flow, keep auth and TLS entry secret-safe and enterprise-ready, and update the setup wizard and Outputs add-destination workflow so concrete HTTP/OTLP outputs and delivery settings can reference reusable templates while still allowing explicit overrides. Surface reusable-config provenance in the UI wherever operators inspect outputs or delivery state, refresh the capability/docs copy, and add regression coverage for the new UI controls and valid config generation. | Run focused admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.19 Recent-Event Search And Aggregation

<!-- Changed 2026-03-29: added P32 after completing reusable config workflows — PlugCore can already capture recent canonical events safely, but operators still only get a scrolling inspector with exact-match filters and no way to search payloads or summarize repeated failures, noisy routes, or latency hotspots inside the product. -->
This phase turns the live event inspector into a true troubleshooting workflow by adding bounded recent-event search and aggregation on top of the existing in-memory inspector buffer, with matching admin and UI support.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P32-T1 | Recent-event search and aggregation workflows | P31-T1 | Extend the live event inspector so operators can search recent canonical events beyond exact-match filters and quickly identify repeated failures, noisy routes, and latency hotspots without leaving PlugCore. Add case-insensitive query matching across canonical event metadata and shaped payloads on top of the existing in-memory inspector buffer, expose aggregation summaries through the admin API with safe limits and breakdowns such as channels, event types, levels, methods, status classes, and top paths including error/latency signals, and upgrade the Event Inspector UI with a search box, operator-friendly pattern summary cards/tables, and filtered recent matches. Keep the feature explicitly bounded to the existing recent-event buffer rather than long-term storage, refresh capability/docs copy, and add regression coverage for search behavior, aggregation calculations, admin query parsing, and UI serving. | Run focused event-inspector/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.20 Sink Operator Workflow Completion

<!-- Changed 2026-03-29: added P33 after completing recent-event search — sink outputs, sink defaults, and sink templates are already enterprise-ready in backend/runtime/admin/config surfaces, but the guided operator UI still only authors HTTP and OTLP destinations, leaving buffered/custom sink delivery stranded behind raw JSON/YAML despite the product already advertising sink support. -->
This phase closes the sink product-completion gap by finishing the operator workflows for sink-backed delivery and reusable sink configuration.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P33-T1 | Sink destination and reusable sink workflow completion | P32-T1 | Complete sink operator workflows so sink-backed delivery is no longer a backend-only or JSON/YAML-only capability. Extend the setup wizard remote-destination step and the Outputs add-destination workflow to support sink outputs alongside HTTP and OTLP, using the existing sink registry to surface available sink types, a first-class buffered-http workflow for URL/profile/auth/TLS/routing/profile config, and an advanced JSON fallback for custom sink config when a richer form is not possible. Extend the Reusable Config page to manage `remoteDefaults.sinks` and `templates.outputs.sinks`, including type-aware defaults, reusable sink templates, usage/provenance summaries, and template-aware concrete sink creation. Refresh capability/docs copy so sink support is accurately described, keep all config changes on the existing server-side validation path, and add regression coverage for the new UI discovery and workflow surfaces. | Run focused admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.21 Processing Operator Workflow Completion

<!-- Changed 2026-03-29: added P34 after completing sink workflows — enrichment profiles and processor templates are already implemented in backend/runtime/admin/config surfaces, but the Processing page still only shows them read-only, leaving one of PlugCore's strongest log-shaping capabilities stranded behind raw JSON/YAML. -->
This phase completes the operator workflow for reusable log shaping so teams can create, assign, and maintain enrichment profiles and processor templates without leaving PlugCore.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P34-T1 | Enrichment profile and processor template workflow completion | P33-T1 | Complete Processing operator workflows so enrichment profiles and processor templates are no longer backend-only or JSON/YAML-only capabilities. Extend the Processing page with guided create/edit/delete flows for `templates.enrichmentProfiles` and `templates.processors`, surface available built-in/custom processor types from the runtime registry, provide safe forms for common static-field and processor-chain cases plus JSON fallback for advanced processor config, and add guided assignment/usage visibility so operators can understand which default or audit policy paths rely on each reusable asset. Keep all edits on the existing server-side validation path, refresh capability/docs copy, and add regression coverage for the new UI discovery and workflow surfaces. | Run focused processing/admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.22 Payload Preview And Transformation Simulator

<!-- Changed 2026-03-29: added P35 after defining the next 10 high-ROI roadmap features — PlugCore already has event inspection, partner shaping, reusable processing, and output templates, but operators still cannot preview how a log event will be transformed and delivered before saving config changes. -->
This phase adds a safe simulation workflow so teams can verify shaping, enrichment, routing, and partner payload output inside PlugCore before shipping changes to production.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P35-T1 | Payload preview and transformation simulator | P34-T1 | Add a backend-backed simulation workflow that lets operators choose a recent inspector event or sample payload, run it through PlugCore's schema shaping, enrichment profiles, processor templates, partner profile shaping, and output-template/default resolution without performing real delivery, and inspect the resulting canonical event plus destination-specific payload. Expose the simulator through admin/runtime surfaces with safe limits and secret-safe handling, add a polished UI workflow for selecting sample input and target output/template, and include regression coverage for preview correctness across processor chains, partner profiles, and routed outputs. | Run focused processing/admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.23 Guided Rule-To-Output Routing Workflows

<!-- Changed 2026-03-29: added P36 after defining the long-form operator roadmap — rules already exist and routed outputs already exist, but the UI still does not give operators a first-class way to attach routing and destination intent to rules without falling back to raw JSON. -->
This phase completes the rule workflow so operators can safely author route-specific delivery behavior through guided product controls instead of JSON snippets.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P36-T1 | Guided rule-to-output routing workflows | P35-T1 | Extend the rule model and UI workflows so operators can assign route-specific delivery intent through guided controls, including selecting reusable destinations/templates, constraining outputs by channel/event/outcome/level, and previewing which outputs a matching request will reach. Keep the existing rule engine and server-side validation as the source of truth, surface resolved routing intent in admin/runtime state, refresh docs/capability copy, and add regression coverage for guided rule authoring, dry-run matching, and resolved output targeting. | Run focused rules/admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.24 Config History, Diff, Rollback, And Change Audit

<!-- Changed 2026-03-29: added P37 after defining the top-10 maturity backlog — PlugCore now has rich guided configuration, but enterprise operators still lack first-class config revision history, rollback, and a product-visible audit trail for changes. -->
This phase makes PlugCore safer to operate by adding revisioned configuration history, rollback, and operator-facing change visibility.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P37-T1 | Config history, diff, rollback, and change audit | P36-T1 | Add revisioned logging-config history with safe metadata capture, diff inspection, rollback/apply controls, and audit-friendly change records through admin surfaces. Surface config revision history, human-readable diffs, rollback safety messaging, and change timestamps in the UI, ensure secrets stay redacted throughout history and diff views, refresh docs/capability copy, and add regression coverage for snapshot creation, diff/rollback behavior, and UI rendering. | Run focused config/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.25 Secret Reference Health And Credential Posture

<!-- Changed 2026-03-29: added P38 after defining the long-term roadmap — PlugCore already uses secret-safe env/file references for auth and TLS, but operators still do not get a first-class health view showing which references are missing, invalid, or partially configured. -->
This phase strengthens enterprise readiness by surfacing secret-reference posture and missing-credential risk before delivery failures happen.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P38-T1 | Secret reference health and credential posture | P37-T1 | Add backend/runtime/admin checks that evaluate auth and TLS secret references without exposing secret values, reporting missing env vars/files, partial credential configuration, and degraded-but-nonfatal posture for remote destinations and reusable defaults/templates. Surface the resulting posture in operator-facing runtime/admin state and UI warnings, provide clear remediation guidance, refresh docs/capability copy, and add regression coverage for missing, partial, and healthy secret-reference states. | Run focused transport-security/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.26 Redaction And Masking Profile Library

<!-- Changed 2026-03-29: added P39 after defining the next roadmap slice — PlugCore already supports redaction and masking, but operators still manage privacy controls as low-level config instead of reusable profiles with validation and testing. -->
This phase turns privacy controls into reusable product workflows so teams can standardize and test log-safety policies before rollout.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P39-T1 | Redaction and masking profile library with test harness | P38-T1 | Add reusable redaction and masking profile definitions with safe validation, assignment, and test execution against sample or recent inspector events, keeping all sensitive output redacted in previews and admin responses. Expose profile creation/editing, profile assignment, and before/after preview workflows in the UI, surface active privacy-profile provenance in runtime/admin state, refresh docs/capability copy, and add regression coverage for profile resolution, preview correctness, and operator flows. | Run focused privacy/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

## Code-Health Fix Phases (P54–P57) — HIGHEST PRIORITY

<!-- Changed 2026-03-29: full codebase audit identified concrete bugs, dead code, missing error handling, and performance issues across shipped phases P15–P39. These phases fix real problems without adding new features. Each phase is independently testable and does not change the public API or config surface unless the fix corrects a documented-but-unimplemented behavior. Prioritized above all new feature work per user directive. -->

### 15.27 Critical Bug Fixes

This phase fixes confirmed correctness bugs that produce wrong results, silent misconfiguration, or operator-visible inconsistencies at runtime.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P54-T1 | Runtime correctness bug fixes | P39-T1 | Fix the following confirmed bugs: (1) **`blockTimeoutMs` advertised but never used** — `delivery.queue.blockTimeoutMs` is normalized from config (default 250) and appears in schema/docs/runtime state, but no code in `http-delivery.ts` or `otlp-delivery.ts` ever reads it during the `"block"` overflow path; either implement the documented timeout behavior or remove the config field and update docs/schema, (2) **query enricher case mismatch** — `query-enricher` processor in `processors.ts` uses `mapping.from` for value lookup but `mapping.from.toLowerCase()` for redaction membership; unlike `header-enricher` which lowercases both, query params preserve URL casing so a mapping `from: "token"` will miss `?Token=...`; fix to be consistent with the header enricher pattern, (3) **routing typos silently widen to allow-all** — in `routing.ts` `normalizeRoutingDimension`, if all entries in a non-empty array are invalid (typos), the function returns the full allowed set instead of erroring or returning empty; fix to at minimum log a warning or reject invalid routing values during config validation, (4) **inspector simulation snapshot uses pre-processor event** — in `logging.plugin.ts` `emitEvent`, the inspector stores `shaped` from post-processor `finalEvent` but `buildSimulationSnapshot` receives the original pre-processor `event`; fix so simulation snapshots reflect the same processed event the inspector shows, (5) **`exportStats()` duplicate rule ID overwrites** — in `engine.ts`, `exportStats()` uses `stats.set(rule.id, ...)` so duplicate rule IDs cause last-write-wins data loss; fix to handle duplicates safely and add a test for this case, (6) **`--preset` CLI flag registered but never used** — `start.ts` declares `--preset` via Commander but `opts.preset` is never read or passed to any config; either wire it into the quick-start config or remove the flag. Add regression coverage for each fix. | Run focused regressions for each fix path, `npm run lint`, `npm run build`, and `npm test`. |

### 15.28 Dead Code And Unused Export Cleanup

This phase removes confirmed dead code, unused exports, and unreachable branches across the shipped codebase.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P55-T1 | Dead code and unused export cleanup | P54-T1 | Remove or resolve the following confirmed dead code: (1) `resolveTransportAuth` in `transport-auth.ts` — exported but never imported anywhere; remove or document why it exists as public API, (2) `summarizeConfigDiff` in `config-history.ts` — exported but only called internally; make it non-exported or remove if unused, (3) `statsById` in `engine.ts` — populated in constructor but never read; remove, (4) `counterNames`/`gaugeNames` in `src/cli/commands/plugins.ts` — built in a loop but never read; remove, (5) `refreshId` in `src/ui/index.ts` — assigned but never cleared or read; either wire cleanup or remove, (6) unreachable `if (!processedEvent)` guard after processor loop in `logging.plugin.ts` — remove or add a comment explaining why it exists for type narrowing, (7) `procTypeOptions` declares `prefix` parameter but never uses it in `src/ui/index.ts` — remove the unused parameter, (8) unreachable block in `resolveRequestBodyBufferPlan` in `server.ts` — the `!plugins.some(logging)` check is always false after `shouldBufferRequestBody` returned true; remove or simplify, (9) `AdminContext.logger` — declared in context but never read by any route; remove from the interface or wire into route logging, (10) `SecretPostureStatus 'disabled'` branch — `combineSecretComponentPostures` filters `status !== 'disabled'` but no transport code ever sets that status; remove the branch or add a producer, (11) `CreateContextOptions.targetUrl` — accepted as an option but never read by `createContext`; remove from the options interface or implement the assignment. Ensure no public API surface breaks for external consumers by checking `src/index.ts` re-exports. | Run `npm run lint`, `npm run build`, and `npm test`. |

### 15.29 Error Handling And Safety Hardening

This phase adds missing error handling, input validation, and safety bounds in admin API routes, CLI, and the proxy core.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P56-T1 | Error handling and input validation hardening | P55-T1 | Fix the following confirmed gaps: (1) **NaN query params in events routes** — `GET /events/recent` and `GET /events/aggregate` pass `Number(payload.limit)` and `Number(payload.topPaths)` without validation; non-numeric values produce `NaN` forwarded to the plugin; add validation and return 400 for invalid params, (2) **missing try/catch on controlRuntime calls** — `GET /events/recent`, `GET /events/aggregate`, `DELETE /events` in `events.ts` and `POST /rules/test` in `rules.ts` call `plugin.controlRuntime!()` without error handling; wrap in try/catch with structured error responses, (3) **missing try/catch on ruleEngineUpdater** — `POST /rules`, `PUT /rules/:id`, `DELETE /rules/:id` in `rules.ts` call `ctx.ruleEngineUpdater()` without guarding; thrown errors should return structured JSON, (4) **unbounded readRequestBody** — `server.ts` `readRequestBody` accumulates all chunks with no max size; when `Content-Length` is absent or wrong, a client can exhaust memory; add a configurable max-body-size guard, (5) **empty clientIp from malformed x-forwarded-for** — `context.ts` returns `first.trim()` which can be an empty string from `x-forwarded-for: , 1.2.3.4`; fall back to `remoteAddress` when the parsed value is empty, (6) **UI handleAction response parsing** — `handleAction` in `src/ui/index.ts` calls `.json()` then accesses `res.ok` which can throw if the response body is empty; add a guard, (7) **CLI `(err as Error).message` for non-Error throws** — multiple catch blocks in `plugins.ts` routes and `config.ts` CLI assume `err` is an `Error`; add safe error message extraction. Additionally: (8) **config loader silently drops non-logging plugins** — `normalizePlugins` in `src/config/loader.ts` only preserves `logging`; any other key under `plugins` is dropped with no warning; add a warning or passthrough for unrecognized plugin keys to avoid silent data loss if configs or docs ever add more plugins, (9) **timing-dependent integration tests** — `logging-remote.test.ts` and `graceful-shutdown.test.ts` use `setTimeout(resolve, 50)` for coordination instead of deterministic conditions (e.g. queue drain); replace with condition-based waits where feasible to reduce CI flakiness. Add regression tests for each fix where feasible. | Run focused regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.30 Logic Consistency, Performance, And Duplication

This phase fixes duplicated logic, performance hotspots, stale UI state, and inconsistent behavior across the shipped codebase.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P57-T1 | Duplication, performance, and consistency fixes | P56-T1 | Fix the following confirmed issues: (1) **Per-request normalizeConfig in shouldBufferRequestBody** — `shouldBufferRequestBody` calls full `normalizeConfig` (validate + preset merge) on every incoming request via `server.ts` `resolveRequestBodyBufferPlan`; cache the normalized result or extract only the needed capture flags to avoid repeated full validation on the hot path, (2) **Duplicated Datadog trace/span helpers** — identical hex ID conversion logic exists in both `processors.ts` and `vendor-profiles.ts`; extract into a shared utility, (3) **Duplicated getLoggingBaseConfig** — `src/admin/routes/rules.ts` re-implements the same logic as `PlugCoreServer`'s private helper; extract to a shared function or have the admin context provide it, (4) **Duplicated processor loop** — `emitEvent` and `runSimulationProcessors` in `logging.plugin.ts` implement the same process-loop-with-drop-on-null pattern; extract into a shared helper, (5) **UI refresh() doesn't update capabilities or alerts** — `loadAll()` fetches `/capabilities` and `/metrics/alerts` but `refresh()` (15s interval) skips them; after long sessions `S.alerts` and `S.caps` go stale; add them to the refresh cycle or add a separate slower refresh, (6) **TLS posture undefined for non-secret configs** — `inspectTransportTlsPosture` returns `undefined` when TLS is active with only `verify`/`serverName` (no secret refs); this means the UI shows no TLS posture for configs that do have active TLS; return a minimal posture object showing TLS is enabled, (7) **Config array diff is index-based** — `config-history.ts` `buildConfigDiff` compares arrays by index; reordering elements produces spurious "changed" diffs; improve with stable identity matching where possible (e.g. by `id` field for outputs/rules), (8) **JSDoc wrong on engine.ts evaluate()** — says "Plugins with rules are included only if a rule matches" but implementation includes the plugin with `config: null` even when no rule matches; fix the JSDoc, (9) **`validateRules` edge case in validator.ts** — wraps `validateConfig` on a synthetic full config; if validation fails with errors only outside `/rules`, the filtered errors array can be empty and falls back to full `validation.errors` which may include non-rule paths; tighten the filter logic, (10) **shared metrics tracker across admin instances** — `tracker` in `src/admin/routes/metrics.ts` is a process-wide module-level singleton; multiple `AdminServer` instances in the same process share one `HealthTransitionTracker`; scope the tracker to the admin server instance, (11) **proxy streamResponse double memory** — when `streamResponse` mode is active with `captureResponseBody: true`, the handler pipes to the client while also buffering all chunks in memory; large responses use double memory; add a note or cap the capture buffer. Add regression coverage where feasible. | Run focused regressions, `npm run lint`, `npm run build`, and `npm test`. |

---

## Shipped-Code Improvement Phases (P51–P53)

<!-- Changed 2026-03-29: code audit of shipped phases (P15–P39) identified structural debt that will slow down future DX work. These phases improve the existing shipped code instead of adding new features. Prioritized after code-health fixes but before new features per user directive. -->

### 15.31 UI Architecture Refactor

<!-- Changed 2026-03-29: the operator UI at 5,300 lines in a single file with global `var` state and string-concatenated HTML has become the biggest technical risk for shipping the DX-first extension. Every new page, form, or help widget adds to a file that is already past the maintainability threshold. This refactor is a prerequisite for delivering P44-P50 at quality. -->
This phase restructures the operator UI for maintainability and DX iteration velocity without changing the zero-dependency self-contained HTML delivery model.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P51-T1 | UI modular decomposition | P57-T1 | Refactor the operator UI source from a single 5,300-line `src/ui/index.ts` into a modular structure with separate files for (1) styles, (2) shell/navigation, (3) shared components (cards, badges, forms, tables, toasts), (4) state management, (5) API client, (6) router, and (7) one file per page (dashboard, capabilities, setup, channels, outputs, events, simulator, delivery, metrics, reuse, processing, config). The final output must still be a single self-contained HTML string with zero external dependencies — the build step composes the modules into the same `buildOperatorUI()` export. Migrate from `var` to `const`/`let`, extract repeated DOM patterns into reusable render helpers, and add explicit TypeScript types for the UI state object. All existing UI functionality must remain identical — this is a pure refactor with no visible behavior changes. Add a build-time smoke test that validates the composed HTML output and existing admin/UI regression tests still pass. | Run focused admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.32 README And Quick-Start Rewrite

This phase rewrites the README for the "5-minute" developer audience instead of the current enterprise-docs format.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P52-T1 | README rewrite for drop-in sidecar positioning | P51-T1 | Rewrite the README around the "5-minute" story: (1) lead with a one-sentence description and a "Quick Start" that gets the user from install to first log in 3 commands, (2) show what PlugCore looks like (terminal output, UI screenshot placeholder, example log event), (3) follow with "Common Scenarios" — 5 short recipes (Datadog, Elastic, Loki, OTLP, local dev) with copy-paste config, (4) move the current detailed YAML reference and admin API table to a "Reference" section at the bottom, (5) update all remaining "enterprise HTTP logging proxy" copy to "drop-in observability sidecar." The README should make a developer want to try PlugCore, not feel like they're reading a compliance document. | Manual review of README structure, `npm run lint`, `npm run build`. |

### 15.33 Logging Plugin Modularization

This phase breaks the 4,500-line logging plugin orchestrator into focused lifecycle modules for better maintainability and development velocity.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P53-T1 | Logging plugin lifecycle decomposition | P51-T1 | Refactor `logging.plugin.ts` into focused submodules: (1) extract config merging/preset resolution into `logging/config-resolution.ts`, (2) extract event construction (canonical event building, schema shaping, body capture) into `logging/event-builder.ts`, (3) extract sampling logic into `logging/sampling.ts`, (4) extract runtime state assembly into `logging/runtime-state.ts`, (5) extract simulation/preview orchestration into `logging/simulation.ts`. The main plugin file should become a thin orchestrator that delegates to these modules. All public exports, behavior, and test coverage must remain identical — this is a pure refactor. | Run full `npm run lint`, `npm run build`, and `npm test`. |

---

## Enterprise Reliability Phases (P40–P43)

<!-- Changed 2026-03-29: reordered after code-health fixes and shipped-code improvements. Bug fixes and code quality come before new features. -->

### 15.34 Preflight Validation And Delivery Readiness Checks

<!-- Changed 2026-03-29: added P40 after defining the longer roadmap — PlugCore already validates config shape and supports runtime actions, but operators still cannot run explicit readiness checks for outbound delivery, disk spillover, or secret/TLS posture before applying changes. -->
This phase adds enterprise-grade preflight checks so operators can verify delivery readiness before configuration changes reach production traffic.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P40-T1 | Preflight validation and delivery readiness checks | P53-T1 | Add explicit readiness/preflight checks across auth/TLS references, HTTP/OTLP/sink destination connectivity, spillover path writeability, and reusable-config resolution, exposing structured results through admin APIs with safe limits and no secret leakage. Add a polished operator UI workflow for running preflight checks before apply, show per-destination/pass-fail guidance with remediation hints, refresh docs/capability copy, and add regression coverage for both healthy and failing readiness scenarios. | Run focused delivery/admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.35 Spillover Operations Center

<!-- Changed 2026-03-29: added P41 after defining the top-10 backlog — PlugCore already ships bounded disk spillover with replay and purge, but operators still lack a deeper product workflow for retention, backlogs, replay targeting, and operational safety around prolonged downstream outages. -->
This phase deepens the durability story with a first-class spillover operations workflow for incident response and recovery.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P41-T1 | Spillover operations center | P40-T1 | Extend spillover runtime/admin visibility with richer backlog, age, retention, replay, and purge state, including destination-level targeting and operator-safe guardrails for destructive actions. Add a dedicated UI workflow for inspecting spillover pressure and recovery progress, provide clearer queue/spool provenance and incident guidance, refresh docs/capability copy, and add regression coverage for replay targeting, purge safety, and extended spillover telemetry behavior. | Run focused spillover/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.36 Partner Onboarding Wizards

<!-- Changed 2026-03-29: added P42 after defining the long-form roadmap — PlugCore already supports multiple partner profiles and sinks, but onboarding still relies on generic transport forms rather than destination-specific guided workflows that match how operators actually configure vendors. -->
This phase improves operator onboarding with product-grade vendor setup flows while preserving the shared runtime foundations already in place.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P42-T1 | Partner onboarding wizards | P41-T1 | Add destination-specific onboarding workflows for the highest-value partners already supported by PlugCore, including Datadog, Splunk HEC, Elastic, Loki, OTLP collectors, and buffered-http sinks. These flows should preselect the right transport/profile/template settings, guide operators through required auth and endpoint inputs, show partner-specific validation hints, and still write to the existing server-side validated config model. Refresh docs/capability copy and add regression coverage for the partner onboarding paths and generated config shapes. | Run focused partner/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.37 Delivery SLOs, Threshold Policies, And Operator Alert Workflows

<!-- Changed 2026-03-29: added P43 after defining the next roadmap range — PlugCore already exports delivery metrics and alert recommendations, but operators still cannot configure product-level health thresholds, SLO-like guardrails, or UI-managed alert posture inside PlugCore itself. -->
This phase turns existing delivery telemetry into an operator-managed reliability workflow with explicit thresholds and alerting posture.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P43-T1 | Delivery SLOs, threshold policies, and operator alert workflows | P42-T1 | Build on the existing delivery metrics and alert recommendations by adding configurable health thresholds and pressure policies for queue depth, spillover depth, consecutive failures, drop rates, replay lag, and degraded destinations. Expose these threshold policies through config/schema/admin/runtime surfaces, surface active threshold posture and alert status in the UI, provide operator guidance for noisy or breached thresholds, refresh docs/capability copy, and add regression coverage for threshold evaluation, admin exposure, and UI workflows. | Run focused metrics/admin/UI/config regressions, `npm run lint`, `npm run build`, and `npm test`. |

---

## DX-First Roadmap Extension (P44–P50)

<!-- Changed 2026-03-29: Enterprise architecture and React pivot — DX-first phases re-sequenced to depend on P69 (enterprise architecture completion) instead of P43. All DX UI features will be built with React from the start. -->
<!-- Changed 2026-03-29: strategic product review concluded that PlugCore's winning edge is Developer Experience and time-to-first-log, not competing on raw proxy throughput. The following phases reposition the product as a "Drop-in Observability Sidecar" and focus on making PlugCore trivially easy to install, configure, and understand for teams that want results in 5 minutes. These phases address the key adoption barriers: first-run friction, proprietary YAML DSL complexity, missing deployment packaging, and the gap between having powerful features and making those features discoverable to newcomers. -->

> **Important:** These phases are sequenced after the Enterprise Architecture & UI Modernization phases (P64–P69). All UI features in P44–P50 will be built with React components on the Vite-based frontend, using TanStack Query for data fetching and the OpenAPI-generated types for API contracts.

### 15.38 Zero-to-First-Log Onboarding

This phase eliminates first-run friction so a new user can go from install to seeing their first structured log in under five minutes with zero prior knowledge.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P44-T1 | Zero-config CLI quick-start mode | P69-T1 | Add a `plugcore --target http://localhost:3000` one-liner mode that requires no config file, no YAML, and no setup — just a target URL. PlugCore should start with the `service` preset, stdout JSON logging enabled, admin UI auto-opening in the default browser (with a `--no-open` flag), and a clear terminal message showing "Your first log" the moment traffic flows. Support `PLUGCORE_TARGET` and `PLUGCORE_PRESET` env vars as an alternative to CLI flags. Add `npx plugcore` support so users do not even need a global install. Add regression coverage for the zero-config startup path and env-var resolution. | Run focused CLI/server/logging regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P44-T2 | First-run welcome experience in the UI | P44-T1 | Add a first-run welcome screen to the operator UI that detects when PlugCore is running with defaults (no remote destinations configured) and shows a guided "Get Started" flow: (1) confirm the upstream target is reachable, (2) show live logs appearing in real-time as a "your first log" moment, (3) offer one-click paths to "Send to Datadog", "Send to Elastic", "Send to Loki", "Send to OTLP Collector", or "Just local logs", (4) each path pre-fills the setup wizard with the right partner settings. The welcome screen should disappear once the user has configured at least one remote destination or explicitly dismisses it. Store the dismissal state in localStorage. Add regression coverage for the welcome-screen rendering and dismissal behavior. | Run focused admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.39 Config Recipes And Scenario Library

This phase replaces "read the docs and write YAML" with "pick your scenario and click apply" for the most common use cases.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P45-T1 | Config recipes backend and UI gallery | P44-T2 | Add a built-in recipe library with pre-built, complete, working config bundles for the highest-value scenarios: (1) "Local Dev" — pretty stdout, full capture, no sampling, (2) "Send to Datadog" — Datadog HTTP output with env-var API key, ECS schema, sensible sampling, (3) "Send to Elastic" — Elastic bulk output with data-stream defaults, (4) "Send to Loki" — Loki push output with label extraction, (5) "Send to OTLP Collector" — OTLP/HTTP output with resource attributes, (6) "Compliance Audit" — audit channel enabled, strict redaction, file output, (7) "High-Volume Production" — aggressive sampling, spillover enabled, multiple outputs. Each recipe should include a human-readable description of what it does and what it enables, a complete config object that passes validation, and a one-click "Apply" action in the UI. Expose `GET /recipes` and `POST /recipes/apply` admin endpoints. Add a "Recipes" page or section to the UI with visual cards for each scenario, preview-before-apply, and the option to customize before applying. Add regression coverage for recipe validation, apply behavior, and UI rendering. | Run focused recipe/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.40 OTel-Compatible Config Import And Export

<!-- Changed 2026-03-29: addresses the proprietary YAML DSL concern by letting teams import existing OTel Collector or FluentBit configs and export PlugCore config in standard formats, reducing lock-in anxiety and bridging familiarity. -->
This phase reduces the "proprietary config" adoption barrier by speaking the config languages teams already know.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P46-T1 | OTel Collector config import and PlugCore config export | P45-T1 | Add a config translator that can (1) import an OpenTelemetry Collector YAML file and extract the `exporters` section into equivalent PlugCore HTTP/OTLP output configurations with best-effort mapping for auth, headers, compression, and endpoint URLs, (2) export the current PlugCore logging config as an OTel Collector-compatible YAML fragment showing how the same outputs would be configured in an OTel pipeline, and (3) import FluentBit output config blocks into equivalent PlugCore outputs for the supported destinations (Datadog, Elastic, Loki, Splunk, generic HTTP). The import should handle partial/unsupported fields gracefully with clear warnings about what could not be mapped. Expose `POST /config/import` and `GET /config/export/:format` admin endpoints. Add an "Import / Export" section to the Configuration page in the UI with drag-and-drop file upload, format selection (OTel/FluentBit/YAML/JSON), and a side-by-side preview of the translated config. Add regression coverage for import parsing, export generation, unsupported-field warnings, and UI rendering. | Run focused config/admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.41 Interactive Onboarding And Contextual Help

This phase makes the UI self-teaching so users never need to read external docs to understand what a feature does or how to configure it.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P47-T1 | Contextual help system and setup progress tracking | P46-T1 | Add a lightweight contextual-help system to the operator UI: (1) every major section and form field gets an optional help icon that shows a tooltip or expandable help panel explaining what it does, why you might want it, and a concrete example, (2) a persistent "Setup Progress" indicator in the sidebar or topbar that tracks configuration completeness (upstream configured, local outputs, remote destinations, privacy/redaction, rules) and shows "Your setup is X% complete" with links to the incomplete sections, (3) a "What's Next" recommendation engine on the dashboard that suggests the single most impactful next step based on current config state (e.g., "You have no remote destinations — set one up to ship logs to your monitoring stack"), (4) inline "Learn more" links that open the relevant section of the capabilities page or external docs without leaving the UI. Help content should be data-driven from the existing capability catalog, not hardcoded prose in every component. Add regression coverage for help rendering, progress calculation, and recommendation logic. | Run focused UI/admin regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.42 One-Command Deployment Packaging

This phase makes deployment a solved problem across local dev, Docker, and Kubernetes environments.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P48-T1 | Docker image and environment-variable config mode | P47-T1 | Add (1) a production-ready Dockerfile that builds a minimal PlugCore image with sane defaults, health checks, and proper signal handling, (2) an environment-variable-only config mode where `PLUGCORE_TARGET`, `PLUGCORE_PRESET`, `PLUGCORE_SCHEMA_PROFILE`, `PLUGCORE_ADMIN_PORT`, and partner-specific env vars (e.g., `DD_API_KEY`, `SPLUNK_HEC_TOKEN`, `ELASTIC_URL`, `LOKI_URL`, `OTLP_URL`) are sufficient to run PlugCore without any YAML file, (3) a docker-compose template with a sample upstream service that demonstrates PlugCore as a sidecar, (4) a Kubernetes sidecar manifest template showing PlugCore as a sidecar container alongside a sample deployment. All env-var config should be documented with a `PLUGCORE_` prefix convention. The Dockerfile should expose both the proxy port and admin port, and the default entrypoint should print a clear "PlugCore is running" message with URLs for both. Add regression coverage for env-var config resolution and Docker build validation. | Run focused config/CLI/server regressions, `npm run lint`, `npm run build`, and Docker build test. |

### 15.43 Smart Config Validation And Fix Suggestions

This phase makes configuration errors impossible to miss and easy to fix, with human-friendly diagnostics instead of cryptic JSON Schema errors.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P49-T1 | Human-readable config diagnostics and fix suggestions | P48-T1 | Replace or augment the existing JSON Schema validation error output with human-readable diagnostic messages that (1) explain what is wrong in plain English instead of JSON pointer paths, (2) suggest the most likely fix for common mistakes (e.g., "Did you mean 'splunk-hec'?" when a profile name is misspelled, "This field expects a URL starting with https://" when a URL is malformed), (3) group related errors instead of listing every schema violation individually, (4) distinguish between errors (config will not work) and warnings (config will work but may not be optimal, e.g., "You have gzip compression disabled — enabling it reduces bandwidth by ~70%"), (5) surface these diagnostics in the UI config editor, the CLI validation output, and the admin API validation response. Add a `POST /config/validate` admin endpoint that returns structured diagnostics without applying changes. Add regression coverage for common error patterns, fix suggestions, and warning generation. | Run focused config/admin/UI/CLI regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.44 Developer Playground And Documentation Hub

This phase puts all learning resources inside the product so users never need to leave PlugCore to understand how it works.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P50-T1 | In-product documentation hub and interactive examples | P49-T1 | Add a "Learn" or "Docs" section to the operator UI that (1) provides step-by-step tutorials for the five most common use cases (local dev setup, Datadog shipping, Elastic shipping, OTLP collector, compliance audit), each with copy-paste YAML/env-var examples and expected-output previews, (2) includes an interactive API explorer that shows all admin API endpoints with descriptions, example requests, and a "Try It" button that executes the request against the running instance and shows the response, (3) surfaces a searchable "How do I...?" index that maps common questions to the right UI page or API endpoint, (4) links contextually from every UI page to the relevant tutorial or API reference. Content should be generated from the existing capability catalog, admin route metadata, and recipe library rather than maintained as separate prose. Add regression coverage for docs-hub rendering, API explorer execution, and search behavior. | Run focused admin/UI regressions, `npm run lint`, `npm run build`, and `npm test`. |

---

## Backend + UI Architecture Migration Phases — V1 (P58–P63)

<!-- Changed 2026-03-29: Enterprise architecture and React pivot — V1 migration (P58–P63) is complete. These phases delivered the service layer, SSE, shared TypeScript types, and hand-rolled reactive UI. The V2 migration (P64–P69) supersedes the UI rendering and API contract approaches. See docs/UI_BACKEND_ARCHITECTURE.md for the full V2 analysis and rationale. -->
<!-- Changed 2026-03-29: architecture planning pass (P58) identified structural issues in the admin API, operator UI, and their contract that will impede the DX-first extension (P44–P50). These migration phases address the issues before heavy UI feature work begins. See docs/UI_BACKEND_ARCHITECTURE.md for the full analysis and rationale. -->

### 15.45 Backend + UI Architecture Planning

This phase captures the architecture review and planning work for the admin API backend and operator UI. It produces the architecture direction document, migration phase definitions, and reusable agent prompt — no implementation.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P58-T1 | Backend + UI architecture planning and documentation | P53-T1 | Review the current admin API backend, operator UI rendering/state/data-flow model, and the contract between them. Identify structural issues that impede future development. Produce `docs/UI_BACKEND_ARCHITECTURE.md` with the recommended architecture direction, migration phases, risks, rationale, and a reusable agent prompt block. Update `docs/MASTER_PLAN.md` with the architecture direction reference and migration phase definitions (P59–P63). Update `docs/PROGRESS_TRACKER.md` with the planning phase (P58) and migration phases. Update `AGENTS.md` to reference the architecture document. No application code changes. | Review of `docs/UI_BACKEND_ARCHITECTURE.md` completeness, verify MASTER_PLAN.md and PROGRESS_TRACKER.md consistency, verify AGENTS.md reference. |

### 15.46 API Contract Formalization

This phase introduces shared TypeScript types between the admin API and operator UI to create a compile-time safety contract.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P59-T1 | Shared API types and contract enforcement | P43-T1 | Create `src/shared/api-types.ts` with TypeScript interfaces for all admin API request and response shapes across health, config, plugins, rules, events, metrics, and UI endpoints. Add type annotations to existing admin route handlers referencing the shared types. Add type annotations to the UI API client functions in `src/ui/operator-ui/script/api.ts` (or the equivalent build-time module). Verify that a field rename in the backend produces a compile-time error in the UI build. No runtime behavior changes. | `npm run lint`, `npm run build`, `npm test`. Type-error verification for intentional field rename. |

### 15.47 Service Layer Extraction

This phase extracts business logic from admin route handlers into testable service modules and decomposes the AdminContext god object.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P60-T1 | Admin service layer and context decomposition | P59-T1 | Extract business logic from route handlers in `src/admin/routes/` into focused service modules under `src/admin/services/` for plugin management, rule management, event inspection, metrics collection, config management, and config history. Decompose `AdminContext` into focused service interfaces — each route module receives only the services it needs. Move config history logic from the admin layer to a domain-adjacent service. Route handlers become thin adapters that validate input, call a service, and format the response. CLI commands that duplicate admin route logic should import services directly. Add service-level unit tests alongside the existing integration tests. All existing tests must continue to pass. | Run focused admin/CLI regressions, `npm run lint`, `npm run build`, `npm test`. Verify CLI commands import services instead of duplicating logic. |

### 15.48 Real-Time Data Flow

This phase adds Server-Sent Events for push-based updates and reduces polling overhead.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P61-T1 | SSE endpoint and push-based UI updates | P60-T1 | Add a `GET /sse` endpoint that pushes typed events for delivery health, metrics snapshots, new canonical events, rule match stats, and health transitions. Update the UI to subscribe to SSE on initial load and route pushed updates through the state store. Reduce the polling cycle to capabilities and config history only, with `ETag` support for conditional GET. Implement graceful fallback to 15-second polling if the SSE connection fails to establish or drops. Add regression coverage for SSE event emission, client reconnection, ETag-based conditional responses, and polling fallback. | Run focused admin/UI/SSE regressions, `npm run lint`, `npm run build`, `npm test`. Manual verification of SSE connection in browser. |

### 15.49 UI Rendering Modernization

This phase replaces string-concatenated HTML with a lightweight reactive rendering layer while preserving the zero-dependency self-contained HTML delivery model.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P62-T1 | Reactive rendering layer and state store | P61-T1 | Build a thin reactive rendering layer (~300–500 lines) under `src/ui/operator-ui/framework/` providing: (1) `h()` function for creating virtual DOM nodes, (2) `render(vnode, container)` that diffs and patches the real DOM with minimal mutations, (3) `component(renderFn, initialState)` factory with `setState()` for targeted re-renders, (4) tagged template helper for ergonomic HTML authoring without JSX. Implement a typed pub/sub state store replacing the global `S` object. Migrate pages incrementally starting with the most interactive ones (event inspector, delivery controls, dashboard). Each page migration is all-or-nothing — no partial migrations. Add component-level tests for each migrated page. The `buildOperatorUI()` export must continue to produce a single self-contained HTML string. | Run focused UI/admin regressions, `npm run lint`, `npm run build`, `npm test`. Component-level test coverage for migrated pages. Verify scroll/focus/form state survives re-renders. |

### 15.50 Component Library And Testing Infrastructure

This phase extracts reusable UI components and adds systematic testing infrastructure.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
<!-- Changed 2026-03-29: P62 shipped the reactive runtime/store plus the three highest-interaction page migrations first. P63 now explicitly finishes the remaining lower-interaction page migrations while extracting the reusable component layer, so the next agent run has a clear cleanup boundary instead of assuming every page was already migrated in P62. -->
| P63-T1 | Component library and UI test infrastructure | P62-T1 | Extract reusable UI components (cards, badges, forms, tables, toasts, modals, filter bars, status indicators) into a documented component library under `src/ui/operator-ui/components/`. Finish migrating the remaining lower-interaction pages onto the reactive runtime, add snapshot or structural tests for each extracted component, document the component API so future agents can build new pages without reading all existing page code, and then remove the legacy string-rendering path once every page is reactive. | Run focused UI/component regressions, `npm run lint`, `npm run build`, `npm test`. Verify no legacy string-rendering code remains. |

---

## Enterprise Architecture & UI Modernization Phases (P64–P69)

<!-- Changed 2026-03-29: Enterprise architecture and React pivot — these phases address the remaining structural gaps that block PlugCore's enterprise positioning. The V1 migration (P59–P63) delivered foundational improvements; the V2 migration replaces the hand-rolled UI with React/Vite, upgrades the API contract to OpenAPI, adds admin security, and introduces strict backend decoupling. See docs/UI_BACKEND_ARCHITECTURE.md for the full analysis and rationale. -->

> These phases prepare PlugCore for huge teams and enterprise deployments. They address the foundational architectural debt that the V1 migration (P59–P63) did not resolve: the hand-rolled UI rendering layer, the lack of a machine-readable API contract, the absence of admin API security, and the remaining plugin-internal coupling in the service layer. **These phases must complete before P44–P50 (DX-First Extension).**

### 15.51 OpenAPI Contract Formalization

This phase replaces the shared TypeScript types (`src/shared/api-types.ts`) with a formal, versioned OpenAPI 3.1 specification as the single source of truth for the admin API contract.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P64-T1 | OpenAPI spec and generated type pipeline | P63-T1 | Create `openapi/admin-api.yaml` with OpenAPI 3.1 schemas for all admin API request and response shapes across health, config, plugins, rules, events, metrics, SSE, and UI endpoints. Set up `openapi-typescript` code generation to produce TypeScript types from the spec. Add `@fastify/swagger` for runtime request/response validation against the spec and `@fastify/swagger-ui` for dev-time interactive documentation at `/api-docs`. Replace `src/shared/api-types.ts` imports across admin routes and UI bootstrap with generated types. Add CI checks for OpenAPI spec validity and breaking-change detection via `openapi-diff` or equivalent. Verify that a backend schema change in the OpenAPI spec produces a compile-time error in both backend and frontend code. No runtime behavior changes beyond validation enforcement. | `npm run lint`, `npm run build`, `npm test`. OpenAPI spec validation. Breaking-change detection CI check. Compile-time error verification for intentional schema change. |

### 15.52 Admin API Security

This phase adds authentication and authorization middleware to the Fastify admin server so the admin API is safe for enterprise network exposure.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P65-T1 | Admin API authentication and audit trail | P64-T1 | Add authentication middleware to the Fastify admin server supporting API key authentication via `Authorization: Bearer <key>` or `X-API-Key` header, with keys configured via `PLUGCORE_ADMIN_API_KEY` environment variable or `admin.auth.apiKeys` config. Support optional mutual TLS on the admin port using the existing transport-security infrastructure. Add `admin.auth` to the config schema with safe defaults (authentication disabled when no key is configured for local dev). Add authenticated actor identity (key name or certificate CN) to config-history change records and all mutating operation audit logs. Add regression coverage for authenticated and unauthenticated request paths, key rotation, mTLS enforcement, and audit trail capture. | Run focused admin/config/security regressions, `npm run lint`, `npm run build`, and `npm test`. Manual verification of authentication enforcement and audit trail. |

### 15.53 Backend Decoupling

This phase introduces strict interface boundaries between the admin service layer and plugin internals, removing all direct `PluginRegistry` references from the API layer.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P66-T1 | Plugin-facing interfaces and registry decoupling | P64-T1 | Define abstract plugin-facing interfaces (e.g., `ILoggingPluginRuntime` with methods like `getRuntimeState()`, `updateConfig()`, `controlRuntime()`, `getConfigHistory()`) in `src/admin/interfaces/`. Refactor admin services to depend on these interfaces instead of concrete plugin classes or the `PluginRegistry`. Remove all `PluginRegistry` imports from `src/admin/`. Ensure service-level unit tests use mocked interface implementations without instantiating real plugins. CLI commands that access plugin functionality should go through the same interface boundaries. All existing integration tests must continue to pass. | Run focused admin/service/CLI regressions, `npm run lint`, `npm run build`, `npm test`. Verify no `PluginRegistry` imports remain in `src/admin/`. |

### 15.54 Vite + React Toolchain Setup

This phase scaffolds the Vite + React build pipeline inside the repo and configures Fastify to serve the compiled static assets.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P67-T1 | Vite + React project scaffold and Fastify integration | P64-T1 | Scaffold a Vite project with React 18+, TypeScript, React Router v6+, and TanStack Query under the UI source directory. Configure Vite's `build.outDir` to produce static assets that Fastify can serve. Update the Fastify admin server to serve the Vite `dist/` folder via `@fastify/static` with fallthrough to `index.html` for client-side routing. Set up Vite dev server proxy to forward `/health`, `/config`, `/plugins`, `/rules`, `/events`, `/metrics`, `/sse`, `/capabilities`, and `/api-docs` to the Fastify backend. Add React Testing Library + Vitest configuration for component tests. Create a minimal shell application (navigation sidebar, layout, one placeholder Dashboard page) that validates the full build-serve-test pipeline end to end. The legacy hand-rolled UI must continue to work at a separate route (e.g., `/ui-legacy`) during migration. | Vite build produces valid `dist/` output. Fastify serves the React app at `/ui`. Dev server proxy works for all API routes. Component test infrastructure runs. `npm run lint`, `npm run build`, `npm test`. |

### 15.55 UI Framework Migration

This phase rewrites the existing operator UI pages as React components, replacing the hand-rolled reactive rendering layer with standard React patterns.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P68-T1 | React page migration and legacy UI removal | P67-T1 | Rewrite all operator UI pages (Dashboard, Capabilities, Channels, Outputs, Delivery Controls, Events Inspector, Simulator, Spillover, Metrics, Reuse, Processing, Configuration) as React components using TypeScript (TSX). Replace the hand-rolled pub/sub store with TanStack Query for server state and React context or Zustand for UI-only state. Integrate SSE with TanStack Query cache invalidation using the existing `GET /sse` endpoint. Each page migration is all-or-nothing — no partial migrations. Add React Testing Library component tests for each migrated page. Remove the legacy hand-rolled reactive rendering layer (`src/ui/operator-ui/framework/`), inline script code, `buildOperatorUI()`, and the server-side HTML string generation path once all pages are migrated. | React component tests pass for all pages. SSE integration works with TanStack Query. No legacy rendering code remains. `npm run lint`, `npm run build`, `npm test`. Manual browser verification of all pages. |

### 15.56 Enterprise Operability Documentation

This phase creates the operational documentation required for enterprise compliance and security reviews.

<!-- Changed 2026-03-29: completed P69 enterprise-operability documentation with shipped runbooks, failure modes, privacy/retention coverage, and security hardening guidance. -->

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P69-T1 | SRE runbooks, failure modes, and data privacy documentation | P65-T1 | Create SRE runbooks for common operational scenarios: delivery degradation and recovery, spillover exhaustion and purge, admin API unavailability, config rollback procedures, and certificate rotation. Document failure modes and recovery procedures for each delivery transport (HTTP, OTLP, buffered-http sinks). Create data privacy and retention documentation covering what PlugCore stores (event buffer, config history, spillover spool), where it stores it, retention policies, and how to purge. Create a security hardening guide covering admin API authentication setup, mTLS configuration, network segmentation recommendations, and secret management best practices. All documentation should be accurate against the shipped P64–P68 implementation. | Manual review of documentation completeness and accuracy. Cross-reference against shipped implementation. |

---

## Post-P50 Operator Experience Refinement & UI Stability (P70–P75)

<!-- Changed 2026-03-30: added post-P50 phases so the agent loop can continue with UI trust fixes first, then a calmer enterprise-grade redesign across the shipped React operator UI. -->
<!-- Changed 2026-03-30: refined P71-P75 after a live Playwright audit of every top-level route and the setup flow, splitting the redesign into shell, dashboard, runtime, workflow-authoring, discovery, polish, and guardrail slices. -->

> These phases keep PlugCore on the shipped React/Vite/OpenAPI/TanStack Query foundation while refining the operator UI into a sleeker, calmer, enterprise-grade analytics dashboard. They are **not** another architecture migration. Fix operator-trust bugs first, then simplify the shared visual system, then roll the new system through high-traffic pages and finish with polish/regression guardrails.

### 15.57 Roadmap Extension And Design Direction

This phase captures the post-P50 roadmap extension and design direction work. It is documentation-only and exists so future agent-loop runs have explicit slices to consume instead of inventing ad hoc UI polish work.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P70-T1 | Operator experience roadmap extension and design direction | P50-T1 | Review the shipped React operator UI (`shell`, routes, shared components, shared styles) and the latest independent review-loop findings, then confirm the roadmap through a live browser audit of the shipped pages/onboarding. Seed a post-P50 roadmap that: (1) fixes operator-trust bugs before visual work, (2) defines a calm, minimal, enterprise-grade design north star with lighter cards, subtler dividers, flatter structures, stronger typography hierarchy, calmer colors, and unobtrusive interactions, and (3) breaks the redesign into explicit implementation slices future agents can execute one at a time. Update `AGENTS.md`, `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, and `docs/UI_BACKEND_ARCHITECTURE.md`. No application code changes. | Manual review of roadmap consistency across `AGENTS.md`, `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, and `docs/UI_BACKEND_ARCHITECTURE.md`, plus a live browser audit of representative operator UI routes. |

### 15.58 Operator UI Correctness And Bug Hardening

This phase fixes the remaining React operator UI correctness issues that can undermine operator trust before any visual redesign work begins.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P71-T1 | React operator UI state correctness and trust fixes | P70-T1 | Audit the shipped React operator UI for correctness bugs that can make the UI lie about the live system or drift from persisted config. At minimum: hydrate the Setup wizard from the current live config snapshot instead of static defaults; resolve Configuration-page persisted-vs-draft drift after apply/rollback/refetch through an explicit dirty-state or deterministic rehydrate model; stop the Configuration export preview from repeatedly requesting unsupported OTel exports and spamming duplicate failure toasts when the current config has no exportable outputs; and fix any stale-query/query-invalidation, loading/unavailable-state, empty-state truthfulness, or mutation-result drift bugs uncovered in Dashboard, Setup, Outputs, Configuration, Learn, or shared UI state/helpers. Preserve existing admin API contracts and add focused regression coverage for every confirmed UI bug fixed. | Run focused React UI regressions for touched routes/components, `npm run lint`, `npm run build`, and `npm test`. |

### 15.59 Shared Visual System Simplification

This phase resets the shared visual system so every later page-level redesign lands on calmer, lighter, more consistent foundations instead of stacking new layouts on top of the current heavy styling.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P72-T1 | Calm enterprise visual system and shared primitive refactor | P71-T1 | Refactor the shared operator UI visual system across `styles.css`, shell primitives, and reusable React components so PlugCore reads like a modern analytics dashboard: fewer accents, softer contrasts, better typography hierarchy, cleaner spacing, subtle dividers, lightweight cards, flatter structures, quieter badges/pills/help affordances, calmer form/input chrome, and fast-feeling but unobtrusive interactions. Remove unnecessary nested container treatments, establish a consistent surface/divider system for dense pages and empty states, and keep the implementation on the existing React + shared CSS stack with no new UI dependencies. Add regression coverage for shared shell/component render states most likely to regress. | Run focused shell/component regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of critical routes. |

### 15.60 Shell, Dashboard, And Runtime Surface Redesign

This phase applies the lighter design system to the most frequently-seen product surfaces so the product feels enterprise-grade the moment the UI opens.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P73-T1 | Shell, navigation, and page-header density reset | P72-T1 | Apply the simplified visual system to the global shell, topbar, sidebar, page headers, and always-visible chrome. Specifically reduce the visual weight of the sidebar brand block and setup-progress rail, simplify nav emphasis, calm the topbar status pills and help links, and establish a cleaner page-header pattern that works across dense and sparse routes. Preserve desktop/mobile navigation behavior and live-status visibility. | Run focused shell/navigation regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of `/ui`, representative inner pages, and mobile navigation states. |
| P73-T2 | Dashboard and first-run flow flattening | P73-T1 | Redesign the default landing experience so Dashboard and the first-run "Get Started" surfaces feel calmer, flatter, and more scannable. Reduce nested panel stacks, preserve the first-log moment, improve hierarchy between overview metrics versus next-step guidance, and rebalance the dashboard so onboarding, live preview, and secondary status cards do not compete equally for attention. | Run focused dashboard/first-run UI regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of `/ui` and `/ui/setup`. |
| P73-T3 | Runtime analytics page redesign | P73-T2 | Refactor the high-frequency runtime pages (Channels, Event Inspector, Delivery & Controls, Spillover Ops, Metrics & Alerts) into flatter analytics-style surfaces with denser summaries, subtler status treatments, calmer tables, lighter empty/error states, and cleaner control groupings. Use the live audit findings directly: reduce repeated heavy card shells, rebalance detached action clusters, and improve sparse KPI pages so they feel intentional rather than empty. Keep all existing runtime actions, live-update semantics, and admin integrations intact while improving scanability and reducing visual noise. | Run focused runtime-page UI regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of runtime routes. |

### 15.61 Guided Workflow And Knowledge Surface Redesign

This phase extends the redesign across the configuration and discovery surfaces so the product feels coherent instead of mixing a new shell with older nested workflow pages.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P74-T1 | Setup wizard and outputs workflow simplification | P73-T3 | Redesign Setup and Outputs so the onboarding path reads as a guided, flatter enterprise workflow instead of a stack of bordered blocks. Reduce the weight of the step tiles, simplify form section chrome, improve the balance between guidance and inputs, and make sparse destination states feel composed rather than empty while keeping server-side validation/apply semantics unchanged. | Run focused onboarding/output UI regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of `/ui/setup` and `/ui/outputs`. |
| P74-T2 | Configuration authoring surface simplification | P74-T1 | Redesign Configuration, Reuse, and Processing so the authoring experience feels like one calm product family instead of several monolithic JSON-and-form pages. Break oversized editor/review/history surfaces into flatter, clearer sections; simplify preview/export/history panes; align labels, textarea/code surfaces, and action placement; and keep validation/import/export/apply semantics unchanged. | Run focused configuration-authoring UI regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of `/ui/configuration`, `/ui/reuse`, and `/ui/processing`. |
| P74-T3 | Recipes, Learn, and capabilities surface alignment | P74-T2 | Bring Recipes, Learn, and Capabilities into the same refined design language: calmer cards, clearer search/results hierarchy, less doc-page noise, tighter integration with contextual help and API explorer surfaces, and a more product-native relationship to the rest of the dashboard. Keep the content/data model unchanged while making these discovery pages feel native to the operator dashboard. | Run focused discovery-page UI regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of `/ui/recipes`, `/ui/learn`, and `/ui/capabilities`. |

### 15.62 Interaction Polish, Responsive QA, And Guardrails

This phase finishes the redesign by tightening interaction feel, responsive behavior, and regression protection so the refined UI stays stable after future product work.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P75-T1 | Interaction polish and responsive hardening | P74-T3 | Finish the redesign with a cross-cutting polish pass over hover/focus/pressed/loading states, motion timing, keyboard navigation, responsive/tablet/mobile layouts, sticky actions, and overflow handling. Use the live audit as a guide for pages most at risk of feeling noisy or broken under density changes: shell/sidebar, setup stepper, runtime action clusters, empty states, and large authoring forms. | Run focused UI shell/page regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of desktop and mobile critical routes. |
| P75-T2 | Visual regression guardrails and doc refresh | P75-T1 | Add or expand regression guardrails for critical routes/components and refresh roadmap/docs/screenshots that no longer match the refined UI so the calmer enterprise design stays stable after future changes. Cover the shell, dashboard, onboarding, runtime analytics, configuration authoring, and discovery surfaces with durable regression/documentation expectations. | Run focused UI shell/page regressions, `npm run lint`, `npm run build`, and `npm test`. Manual browser review of critical routes plus documentation consistency review. |

---

## Post-Review Carry-Forward Follow-Through (P76–P77)

<!-- Changed 2026-03-30: promoted the remaining unfinished review-tracker work into the main roadmap so docs/product-truth, validation stability, and deferred runtime/perf truth items can be consumed by the normal agent loop without modifying review/REVIEW_TRACKER.md. -->

> The independent review system is intentionally tracked outside the main roadmap, but a few items remain unfinished or intentionally deferred. These phases pull the highest-signal carry-forward work into the seeded agent pipeline without duplicating review slices that are already represented elsewhere. Review-derived UI hydration/drift issues from `R23` and `R25` are already covered by `P71-T1`; `P76–P77` capture the remaining docs, validation-stability, runtime-truth, and performance follow-through work.

### 15.63 Product Truth And Review Closure

This phase closes the remaining review-system product-truth gap and the validation instability that prevented the independent review docs slice from being marked complete.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P76-T1 | Product-truth docs alignment and review-inventory reconciliation | P75-T2 | Fold the unfinished `review/REVIEW_TRACKER.md` product-truth work into the main docs set. At minimum: keep `docs/SRE_RUNBOOKS.md` aligned with the shipped logging preflight request shape, keep `docs/SECURITY_HARDENING.md` aligned with the actual authenticated non-mutating admin operations (`POST /plugins/logging/preflight`, `POST /config/import`), and reconcile review-system inventory drift such as stale `review/REVIEW_PLAN.md` repo/file-count claims against the current repository. No review-tracker edits; update the product docs and any main-plan/tracker references needed so the normal agent loop can own the work. | Manual review of the touched docs against the shipped routes/contracts plus `npm run lint`, `npm run build`, and targeted spot-checks of the referenced commands/examples. |
| P76-T2 | Review-blocking full-suite stability hardening | P76-T1 | Resolve the repo-wide test instability that blocked closure of the review docs slice. Use the `R41` validation failures as the minimum expected scope: stabilize the timeout-heavy failures in `tests/integration/admin-api.test.ts`, `tests/integration/logging-remote.test.ts`, `tests/integration/logging-v4.test.ts`, `tests/unit/admin/admin-api.test.ts`, `tests/unit/admin/openapi.test.ts`, `tests/unit/ui-react/operator-ui-shell.test.tsx`, and `tests/unit/ui-react/operator-ui-pages.test.tsx` without weakening the behavioral contract those tests are meant to protect. | Run the previously failing focused tests, `npm run lint`, `npm run build`, and `npm test`. |

### 15.64 Runtime Truth And Performance Follow-Through

<!-- Changed 2026-03-31: P77-T2 completed by preparing OTLP export entries once for queue sizing and batch assembly instead of estimating bytes via enqueue-time full-request serialization, and by documenting that channel-level deliveryHealth remains the shared cross-transport pressure signal because HTTP/OTLP bounded-block waits already overlap within a channel. -->
This phase promotes the largest deferred runtime/performance items from the review tracker into explicit future tasks so they do not remain buried in slice notes.
The shipped `P77-T2` follow-through now prepares OTLP export entries once for queue sizing and final batch assembly, and it records that PlugCore will continue using channel-level `deliveryHealth` summaries as the shared cross-transport pressure signal for now because HTTP and OTLP bounded-block waits already overlap within a channel instead of stacking linearly.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P77-T1 | Logging runtime truth follow-through | P76-T2 | Resolve the most operator-visible deferred runtime-truth gaps called out by the review tracker. At minimum: decide and implement one coherent contract for per-request output/delivery overrides whose topology differs from the reused channel runtime (either reject unsupported overrides clearly or build the runtime support needed to honor them), and stop runtime health from claiming `requestPathBehavior: "never-block"` when bounded blocking can occur under `overflow: "block"` by extending the contract/schema as needed. Preserve existing admin/service boundaries and document any behavioral contract changes. | Run focused logging runtime/admin/OpenAPI regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P77-T2 | Delivery hot-path sizing and backpressure follow-through | P77-T1 | Address the highest-signal deferred performance follow-up items from the review tracker. At minimum: revisit OTLP hot-path sizing so byte estimation does not require serializing each event twice before delivery, and evaluate whether PlugCore needs a shared backpressure signal above individual delivery managers when HTTP and OTLP transports saturate simultaneously. If only part of the work is safe to ship now, land the safe improvement and document the remaining contract/architecture decision explicitly in the main roadmap/tracker notes. | Run focused delivery/performance regressions, `npm run lint`, `npm run build`, and `npm test`. |

---

## Post-Review Architecture And Testability Hardening (P78–P79)

<!-- Changed 2026-03-30: after a direct code audit of the current repo, seeded explicit follow-up tasks for admin/proxy lifecycle parity, CLI shutdown re-entrancy, logging.plugin.ts modularization, test megafile decomposition, and a first-class browser E2E harness. -->

> **Status: P78–P79 are complete.** A direct code audit prior to these phases identified lifecycle, modularity, testability, and browser-regression gaps. P78 addressed admin/proxy shutdown parity, CLI signal re-entrancy, and logging plugin modularization. P79 decomposed the oversized test files, added a first-class Playwright browser E2E harness wired into `package.json` scripts, and isolated admin app/bootstrap/routes/shutdown composition. All issues identified in the original audit have been resolved.

### 15.65 Lifecycle And Backend Modularity Hardening

This phase hardens the service lifecycle and backend modularity issues confirmed in the current codebase.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P78-T1 | Admin/proxy shutdown parity and CLI signal hardening | P77-T2 | Align the lifecycle story across the proxy server, admin server, and CLI startup path. At minimum: harden admin shutdown so long-lived SSE/keep-alive clients do not block shutdown indefinitely, add timeout/forced-close semantics or equivalent connection tracking to the admin path, and add a re-entrancy guard plus orderly listener cleanup to `src/cli/commands/start.ts` so repeated `SIGINT`/`SIGTERM` cannot overlap shutdown work or duplicate operator-facing output. Preserve the single-process deployment model. | Run focused graceful-shutdown/admin/CLI regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P78-T2 | Logging plugin orchestration modularization | P78-T1 | Refactor `src/plugins/logging.plugin.ts` so orchestration concerns no longer live in one 850+ line module. Split hook orchestration, runtime control handling, config/runtime lifecycle, and shared helper glue into focused sibling modules while preserving the current public plugin surface and the already-modular delivery stack. Add focused regressions for the extracted seams most likely to drift. | Run focused logging-plugin regressions, `npm run lint`, `npm run build`, and `npm test`. |

### 15.66 Testability And Browser-Level Regression Hardening

This phase addresses the maintainability and safety costs of the current oversized test modules and the lack of first-class browser E2E coverage.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P79-T1 | Test megafile decomposition | P78-T2 | Break the largest test files into focused suites without reducing behavioral coverage. At minimum: decompose `tests/unit/admin/admin-api.test.ts` and `tests/unit/plugins/logging.plugin.test.ts` into smaller domain-oriented files/helpers so failures are easier to localize and future changes do not require reviewers to hold multi-thousand-line specs in memory. Keep the current behavioral contract intact and avoid snapshot-heavy rewrites that reduce clarity. | Run the affected focused test suites, `npm run lint`, `npm run build`, and `npm test`. |
| P79-T2 | First-class browser E2E operator-flow harness | P79-T1 | Add a first-class Playwright-based browser E2E harness wired into the repository scripts/docs so operator flows are not only covered by unit/integration HTTP tests. Cover the highest-signal flows at minimum: setup onboarding, config apply/rollback or draft refresh, SSE/React Query live-update behavior, and first-run/dashboard guidance. Keep the harness deterministic and CI-friendly. | Run the new focused browser E2E command(s), `npm run lint`, `npm run build`, and `npm test`. |
| P79-T3 | Admin surface composition and lifecycle isolation | P79-T2 | Reduce the architectural concentration currently held in `src/admin/server.ts` by isolating auth, OpenAPI, static UI, SSE, and route/bootstrap concerns into clearer composition boundaries that make lifecycle blockers easier to reason about. Preserve the single Fastify process and existing admin API behavior, but make startup/shutdown responsibilities and teardown-critical concerns more explicit in code and architecture docs. | Run focused admin/bootstrap regressions, `npm run lint`, `npm run build`, and `npm test`. |

---

## Post-P79 UI Design Maturity and Premium Polish (P80)

<!-- Changed 2026-04-03: seeded P80 after user review of the live UI confirmed functional completeness but persistent visual immaturity — box-heavy layouts, equal-weight composition, badge inflation, and inconsistent alignment prevent the product from meeting an enterprise-grade quality bar. The P70–P75 redesign improved the visual foundation; P80 must close the remaining gap to a genuinely premium, minimal, confident software aesthetic. -->

> The P70–P75 redesign phases delivered real improvement: calmer colors, lighter surfaces, reduced nesting, and better typographic contrast compared to the original operator UI. However, the design still defaults to boxes-as-structure rather than space-and-type-as-structure. The product has functional completeness; it does not yet have visual maturity. P80 is the phase that closes that gap.
>
> **Quality gate:** Every task in this phase is complete only when its target routes pass all seven acceptance criteria in Section 11.3.1. Passing functional regressions is necessary but not sufficient. Routes must be reviewed in a live browser against the acceptance criteria before a task can be marked done.

### 15.67 Enterprise Design Audit and Anti-Pattern Elimination

This phase performs a systematic audit of every operator UI route against the enterprise design standards in Section 11.3.1, documents violations per route, and ships the highest-priority structural fixes across the full product surface.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P80-T1 | Enterprise design audit and anti-pattern sweep | P79-T3 | Audit every live operator UI route against the seven acceptance criteria and eight prohibited patterns in Section 11.3.1. Document violations per route. Ship structural fixes for: (1) **box accumulation** — eliminate nested panel-in-panel layouts wherever they appear without replacing with equivalent decorative alternatives; (2) **equal-weight composition** — establish clear visual hierarchy on every page so a dominant focal point is identifiable within 5 seconds; (3) **label-above-value card grids** — replace individual bordered stat-card rows with flat label-value pairs or KPI strips using typographic contrast; (4) **badge and pill inflation** — replace colored full-width pill badges used for routine status states with calm typography-weight or monochrome dot-indicator treatments. No functional behavior, admin API contracts, or test behavioral assertions may be removed. Add or update layout regression tests to guard corrected patterns. | Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. Manual browser review of every top-level route. Every reviewed route must satisfy all seven acceptance criteria in Section 11.3.1 before this task is marked done. |

### 15.68 Dashboard and Runtime Surface Premium Redesign

This phase redesigns the dashboard and highest-frequency runtime routes to fully meet the enterprise design bar on the surfaces operators see every time they open the product.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P80-T2 | Dashboard and runtime surface premium redesign | P80-T1 | Redesign Dashboard, Channels, Event Inspector, Delivery & Controls, Spillover Ops, and Metrics & Alerts to meet the enterprise design standards. The Dashboard must have one dominant focal point — the live system status or the first-run moment — not equal-weight panels competing for full-page attention. The Channels page must present channel state as structured, scannable data — not as two large bordered panels each containing further bordered subsections for every configuration attribute. Every runtime page must satisfy: box-count criterion (no more than two visually prominent bordered regions on initial view), hierarchy criterion (three key facts extractable in 5 seconds), and status-calm criterion (no prominent colorful badges on routine states). All functional behavior, live-update semantics, admin API integrations, and SSE/React Query data flows must remain unchanged. Add or update regression tests for redesigned surfaces. | Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. Manual browser review of all six routes against all seven acceptance criteria in Section 11.3.1. |

### 15.69 Guided Workflow and Form Surface Premium Redesign

This phase redesigns the configuration and workflow routes — the heaviest users of form chrome and nested-box structure — to match the enterprise design bar.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P80-T3 | Guided workflow and form surface premium redesign | P80-T2 | Redesign Setup, Outputs, Configuration, Reuse, and Processing so form-heavy workflows present as enterprise-grade authoring surfaces rather than bureaucratic nested-box layouts. Minimum required changes: remove section-level bordered containers from form pages and replace with spacing plus typographic section headings; align form labels, input left edges, and action buttons to a consistent column within each page; eliminate sub-section chrome (titled bordered boxes inside larger bordered panels) across all configuration authoring pages; make the primary action on each page (apply, save, next step) clearly dominant over secondary actions. All validation, preview, config-history, import/export, rollback, and apply semantics must be unchanged. Add or update regression tests for redesigned surfaces. | Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. Manual browser review of all five routes against all seven acceptance criteria in Section 11.3.1. |

### 15.70 Discovery, Shell, and Cross-Cutting Alignment Hardening

This phase completes the enterprise design quality pass across the discovery surfaces, the persistent shell, and the cross-cutting alignment system.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P80-T4 | Discovery surfaces, shell refinement, and alignment hardening | P80-T3 | Finalize the enterprise design pass across Capabilities, Recipes, Learn, and the persistent shell. Specifically: (1) tighten the global typographic scale so the four-level hierarchy — page title, section heading, primary value, secondary label — is visually unambiguous without context; (2) audit and correct all cross-page alignment inconsistencies where label widths, input left edges, or content margins differ between sections on the same page or between pages of the same type; (3) refine the sidebar and topbar chrome so the shell presents as a confident minimal frame for content, not a visual competitor; (4) ensure Capabilities, Recipes, and Learn feel native to the operator dashboard rather than documentation pages grafted into a product shell. No new features or data model changes. Add or update regression tests for shell and discovery route layout expectations. | Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. Manual browser review of Capabilities, Recipes, Learn, and global shell at desktop and mobile widths against all seven acceptance criteria in Section 11.3.1. |

---

## Post-P80 Layout Architecture and Information Density Reset (P89)

<!-- Changed 2026-04-03: seeded P89–P92 after live browser review of the P80-T1/T2/T3 results confirmed that the CSS-level polish work did not address the deeper information architecture, spatial composition, and alignment grid problems. The UI still has ~15 competing dashboard sections, duplicated content blocks, broken two-column layouts with redundant right panels, bordered sidebar progress cards, and inconsistent text alignment across every route. These are not CSS bugs — they are layout architecture and content composition problems that require structural JSX/component changes, not style tweaks. -->
<!-- Changed 2026-04-03: expanded scope to all 16 routes and added mandatory Playwright CLI screenshot workflow as the primary measurement and verification tool for every P89–P92 task. -->

> P80 addressed surface-level design patterns (box chrome, badge styling, stat card borders) but the product still failed the enterprise bar because the underlying **layout architecture** was wrong on all operator UI routes. P89–P92 performed that structural JSX/component rework, and the original P93 plan attempted to finish the remaining IA layer. The later enterprise recovery audit concluded that the active path forward is now the broader `P100–P106` programme.
>
> **Historical quality gate:** Same as P80 — every task required live browser review against the seven acceptance criteria in Section 11.3.1. Additionally, P89–P92 tasks had to meet the supplementary depth criteria in Section 11.7. P93 had its own IA criteria in Section 11.9.
>
> **Historical Playwright requirement:** Every P89–P93 task required before/after screenshot evidence. The active recovery programme keeps the same evidence standard, but the live guidance now lives in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` plus the `P100–P106` task definitions.
>
> **Complete UI surface coverage — no route or state left behind:**
>
> The following surfaces were the COMPLETE scope of the P89–P93 improvement programme and remain the baseline route/state coverage for the later recovery audit.
>
> | Surface | Path | Dynamic States to Screenshot |
> |---------|------|------------------------------|
> | Dashboard | `/` | First-run state (no config, deliveryHealth=unconfigured); configured state (with traffic captured) |
> | Capabilities | `/capabilities` | Default list view; `/capabilities#<capability-id>` (anchor-scrolled to a capability row) |
> | Setup | `/setup` | Fresh/empty state; `/setup?welcome=datadog`; `/setup?welcome=elastic`; `/setup?welcome=loki`; `/setup?welcome=otlp`; `/setup?welcome=local`; partially completed state |
> | Recipes | `/recipes` | Default (first recipe selected); recipe with customize mode active; recipe apply success state |
> | Learn | `/learn` | Default view; `/learn#tutorials` (scrolled to tutorial section); `/learn#api-explorer` (scrolled to API explorer); with a tutorial preview result loaded |
> | Channels | `/channels` | Default (channels loaded); empty/loading state |
> | Outputs | `/outputs` | Empty state (no destinations); with destinations configured; add-destination form open |
> | Event Inspector | `/events` | Empty state (no events captured); with events (filters applied) |
> | Payload Simulator | `/simulator` | Default (awaiting input); with simulation result |
> | Delivery & Controls | `/delivery` | Default view; paused channel state |
> | Spillover Ops | `/spillover` | Healthy/idle state; backlogged state |
> | Metrics & Alerts | `/metrics` | Default view; with active alerts |
> | Reusable Config (Templates) | `/reuse` | Empty library; with templates defined |
> | Processing (Transforms) | `/processing` | Empty library; with processors defined |
> | Configuration | `/configuration` | Default editor; with unsaved draft; with validation errors |
> | Global shell | sidebar + topbar | Sidebar open (mobile); sidebar closed; topbar on every page |
> | Legacy alias | `/ui-legacy/*` | All routes must render identically via the alias path |

### 15.71a Dashboard and Runtime-Surface Information Architecture Reduction

This phase reduces the dashboard and all runtime-monitoring surfaces from their current over-sectioned layouts to focused, dominant-workspace layouts with no duplicated content.

**Routes in scope:** Dashboard, Channels, Delivery & Controls, Spillover Ops, Metrics & Alerts.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P89-T1 | Dashboard and runtime-surface information architecture reduction | P80-T4 | **Dashboard:** Restructure to have ≤5 top-level content sections on initial viewport. Establish one dominant workspace occupying ≥60% of main content area. Screenshot BOTH the first-run state (deliveryHealth=unconfigured, no destinations) AND the configured/seeded state (with traffic captured) — both must have a clear dominant workspace. **Channels:** One comparison/status workspace dominant; no twin-panel equal-weight layout. **Delivery & Controls (`/delivery`):** Channel operations and destination rows in one structured workspace; no equal-weight panel competition. **Spillover Ops (`/spillover`):** Recovery summary and controls in one calmer workspace. **Metrics & Alerts (`/metrics`):** Per-destination telemetry as primary focal surface; scrape/transition/alert guidance subordinate. No functional behavior, data flows, SSE subscriptions, or admin API calls may change across any route. | **Playwright CLI:** Take before screenshots of all 5 routes (Dashboard both states). Implement changes. Take after screenshots. Report: section count per route (D1 ≤5), dominant workspace % (D2 ≥60%), content duplication count (D3 = 0). Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 5 routes in all states. |

### 15.71b Authoring-Surface Layout Composition Reset

This phase fixes the layout composition of all authoring and configuration routes — the heaviest users of broken two-column layouts and redundant panel content.

**Routes in scope:** Setup, Outputs, Configuration, Reusable Config, Processing.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P89-T2 | Authoring-surface layout composition reset | P89-T1 | **Setup (`/setup`):** Fix the broken two-column layout. Left/main column = dominant authoring workspace. Right panel (if retained) provides genuinely complementary context — not a repetition. Screenshot `/setup` (fresh state), `/setup?welcome=datadog`, `/setup?welcome=elastic`, `/setup?welcome=loki`, `/setup?welcome=otlp`, and `/setup?welcome=local` — ALL six states must look correct with the dominant workspace. Also screenshot a partially-completed Setup state (some steps done). **Outputs (`/outputs`):** Runtime truth as primary focal surface; stat strip and authoring rail subordinate; add-destination flow uses flat sections without nested bordered containers. Screenshot empty state (no outputs) AND with destinations configured. **Configuration (`/configuration`):** Editor as dominant surface; import/export, rules, and history as flatter authoring workspaces. Screenshot default editor AND with unsaved draft AND with validation errors showing. **Reusable Config (`/reuse`):** Live library primary; form controls align to consistent column. Screenshot empty library AND with templates defined. **Processing (`/processing`):** Library, draft authoring, and privacy preview with no equal-weight boxed competition. Screenshot empty library AND with processors defined. All form fields, labels, and action buttons across all authoring routes must align to a consistent vertical grid. All wizard functionality, step navigation, validation, apply, import/export, rollback, and config-history semantics must be unchanged. | **Playwright CLI:** Take before screenshots of all 5 routes in all states (Setup × 7 states, Outputs × 2, Configuration × 3, Reuse × 2, Processing × 2). Implement changes. Take after screenshots. Report: D2 (dominant workspace ≥60%), D3 (zero content duplication), D5 (alignment grid). Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 5 routes in all states. |

### 15.71c Discovery, Shell, and Sidebar Layout Reset

This phase resets the layout of all discovery surfaces and the persistent shell chrome so they frame content rather than competing with it.

**Routes in scope:** Capabilities, Recipes, Learn, Event Inspector, Payload Simulator, global shell (sidebar + topbar).

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P89-T3 | Discovery, shell, and sidebar layout reset | P89-T2 | **Capabilities:** Content/feature listing surface dominant; navigation, search, and metadata subordinate. No equal-weight card grids competing with the listing workspace. Screenshot `/capabilities` AND `/capabilities#<any-capability-id>` (hash-scrolled state) — anchor-linked states must look good with a highlighted capability. **Recipes:** Recipe listing dominant; filter/category controls subordinate; apply/preview flow uses flat sections. **Learn:** The Learn page currently has 5 visible sections (stat strip, how-to search panel, guide panel, tutorial grid, API explorer) — this violates D1. For P89-T3: make the API explorer the dominant focal surface (≥60% of main content area). The guide panel ("Move from question to action") must be removed or collapsed. The stat strip and how-to search remain but are visually subordinate (compact above the fold). **The tutorial grid section may remain in P89-T3 but must not compete visually with the API explorer** — the content migration to Recipes is P93-T2. Screenshot `/learn`, `/learn#tutorials`, and `/learn#api-explorer` (hash-navigated states). **Event Inspector:** Matched events dominant focal surface; filters subordinate. Screenshot empty state (no events) AND with-events state. **Payload Simulator:** Simulation result dominant; input controls subordinate. Screenshot awaiting-input AND with-result states. **Sidebar:** Remove all bordered progress cards, status widgets, stacked card elements. Replace multi-element setup progress block with a single compact text status line: `Setup: N/M → Setup wizard`. Navigation items text-only. Sidebar width ≤220px. Test sidebar in both open (mobile overlay) and closed (desktop) states. **Note:** Nav label renaming, compatibility footnote removal are P93-T1 — not in scope for P89-T3. **Topbar:** Visually minimal — status and action items subordinate to page title. **Alias:** Verify `/ui-legacy/<any-discovery-route>` renders identically after changes. No navigation behavior or route changes. | **Playwright CLI:** Take before/after screenshots of all 6 surfaces (8 routes + hash states). Report: D1 (Learn ≤4 sections), D2 (≥60% dominant workspace for each), D7 (sidebar bordered card count = 0), sidebar width ≤220px. Screenshot `/capabilities#capability-id`, `/learn#tutorials`, `/learn#api-explorer`, `/events` (empty + with events), `/simulator` (empty + with result), sidebar open/closed. Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 6 surfaces. |

---

## Post-P89 Typographic Hierarchy and Alignment Grid Enforcement (P90)

<!-- Changed 2026-04-03: seeded as part of the post-P80 UI depth work to address the pervasive alignment and typographic inconsistency that P80's CSS changes did not fix. -->
<!-- Changed 2026-04-03: expanded scope to all 16 routes and added mandatory Playwright CLI screenshot workflow. -->

> Text alignment is inconsistent across **all 16 operator UI routes** — labels, values, headings, and body text have different left edges within the same page and between pages. The four-level typographic hierarchy (page title → section heading → primary value → secondary label) is not visually distinct without reading context. These are global problems that require a systematic alignment grid, not per-route CSS patches.

### 15.71d Global Typographic Scale and Hierarchy Enforcement

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P90-T1 | Global typographic scale audit and enforcement | P89-T3 | Establish and enforce a strict four-level typographic scale across **all 16 routes** (Dashboard, Capabilities, Setup, Recipes, Learn, Channels, Outputs, Event Inspector, Payload Simulator, Delivery & Controls, Spillover Ops, Metrics & Alerts, Reusable Config, Processing, Configuration, global shell): (1) define exactly four font-size/weight combinations for page-title, section-heading, primary-value, and secondary-label — these must be visually distinguishable without color or context; (2) audit every route and replace ad-hoc font sizes with the four standard levels; (3) secondary/supporting text (help text, timestamps, version strings) must use a consistent muted style clearly subordinate to all four primary levels; (4) no two adjacent text elements should appear to be the same visual weight unless semantically equivalent. No content or functionality changes. | **Playwright CLI:** Take screenshots of Dashboard, Setup, Configuration, Channels, Metrics, Capabilities, Learn, and Recipes. Verify four visually distinct text levels are present in each. Report D4 measurement (exactly 4 typographic levels). Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 16 routes. |

### 15.71e Cross-Page Alignment Grid Enforcement

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P90-T2 | Cross-page alignment grid enforcement | P90-T1 | Establish a consistent alignment grid shared by **all 16 routes**: (1) define a standard content left-margin (distance from sidebar edge to first content element) identical across all pages; (2) within form pages (Setup, Outputs, Configuration, Reuse, Processing), all labels must share a consistent left edge and all input/value elements must share a consistent left edge across sections; (3) within data-display pages (Dashboard, Channels, Delivery, Metrics, Spillover, Events, Simulator), all section headings must share a consistent left edge and all data values start at consistent positions; (4) within discovery pages (Capabilities, Recipes, Learn), all listing items, headings, and metadata share consistent horizontal positions; (5) audit every route and fix alignment deviations — navigating between any two pages must feel spatially consistent. No content or functionality changes. | **Playwright CLI:** Take screenshots navigating Dashboard → Setup → Configuration → Channels → Outputs → Capabilities → Recipes → Learn. Overlay or compare content left edges. Report D5 (alignment grid) and D6 (cross-page consistency) measurements. Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 16 routes. |

---

## Post-P90 Content Composition and Visual Weight Rebalancing (P91)

<!-- Changed 2026-04-03: seeded as part of the post-P80 UI depth work to address pages where no single dominant workspace exists and secondary content competes equally with primary content. -->
<!-- Changed 2026-04-03: expanded scope to all 16 routes and added mandatory Playwright CLI screenshot workflow. -->

> Even after layout reduction (P89) and alignment enforcement (P90), pages may still lack a clear dominant workspace because multiple content blocks carry equal visual weight. P91 ensures **all 16 operator UI routes** each have exactly one unmistakable primary surface and that secondary content is visually subordinate through progressive disclosure, spatial positioning, or reduced visual weight.

### 15.71f Dominant Workspace Enforcement

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P91-T1 | Dominant workspace enforcement across all routes | P90-T2 | Audit **all 16 operator UI routes** and ensure each has exactly one dominant workspace occupying the majority of the viewport: (1) **data-display pages** (Dashboard, Channels, Delivery & Controls, Metrics & Alerts, Spillover Ops, Event Inspector, Payload Simulator): primary data surface visually dominant, secondary controls/filters/metadata clearly subordinate; (2) **authoring pages** (Setup, Configuration, Outputs, Reusable Config, Processing): active editing surface dominant, context panels/help/status subordinate; (3) **discovery pages** (Capabilities, Recipes, Learn): content/listing surface dominant, navigation/search/metadata subordinate; (4) no page may present two or more content blocks at equal visual weight on initial viewport. | **Playwright CLI:** Take screenshots of all 16 routes. For each, identify the dominant workspace and report D2 measurement (dominant workspace ≥60% of viewport). If any page's dominant workspace is ambiguous within 3 seconds, it fails. Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 16 routes. |

### 15.71g Progressive Disclosure for Secondary Content

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P91-T2 | Progressive disclosure for secondary content | P91-T1 | Implement progressive disclosure for non-essential content that currently occupies permanent screen real estate across **all affected routes**: (1) **Dashboard**: guidance/recommendation panels not serving as primary workspace → collapsible or on-demand; (2) **Setup, Configuration, Outputs, Reuse, Processing**: advanced options, help text, and configuration details rarely needed → expandable sections or on-hover popovers rather than permanent visible blocks; (3) **Event Inspector, Channels**: filter/aggregation controls → collapsible when not actively in use; (4) **Capabilities, Recipes, Learn**: metadata, category filters, and secondary navigation → subordinate and collapsible; (5) the initial viewport of every page must show only essential content — secondary information is one click away but not visually competing. Preserve all existing functionality — collapsed content must remain accessible. | **Playwright CLI:** Take before/after screenshots of Dashboard, Setup, Configuration, Event Inspector, and Capabilities showing collapsed vs. expanded states. Verify D2 (dominant workspace ≥60%) and D3 (zero duplication) after disclosure. Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all affected routes. |

---

## Post-P91 Spacing, Edge States, and Final Premium Audit (P92)

<!-- Changed 2026-04-03: seeded as the final UI depth phase to normalize spacing, handle edge states gracefully, and perform a comprehensive final audit before moving to security hardening. -->
<!-- Changed 2026-04-03: expanded scope to all 16 routes and added mandatory Playwright CLI full-route screenshot audit as the primary verification mechanism. -->

> After layout architecture (P89), typographic/alignment grid (P90), and content composition (P91) are correct, P92 normalizes whitespace and spacing to create a breathing, confident layout, refines edge states (empty, loading, error, first-run), and performs a final comprehensive Playwright CLI screenshot audit to certify **all 16 routes** meet the enterprise bar before the product moves on to security hardening.

### 15.71h Spacing and Whitespace Normalization

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P92-T1 | Spacing and whitespace normalization | P91-T2 | Normalize spacing across **all 16 operator UI routes**: (1) define a standard spacing scale (8/16/24/32/48px) and apply it consistently for section gaps, card padding, form field spacing, and page margins across Dashboard, Capabilities, Setup, Recipes, Learn, Channels, Outputs, Event Inspector, Payload Simulator, Delivery & Controls, Spillover Ops, Metrics & Alerts, Reusable Config, Processing, Configuration, and the global shell; (2) eliminate cramped areas where content lacks breathing room and overly sparse areas where whitespace feels accidental; (3) ensure spacing between any two adjacent elements on any page follows the standard scale — no ad-hoc pixel values; (4) the overall result must feel deliberately spaced, not auto-layout default spacing. No content or functionality changes. | **Playwright CLI:** Take screenshots of Dashboard, Setup, Channels, Configuration, Capabilities, and Learn. Verify spacing feels deliberate and consistent, no cramped or accidentally sparse areas. Report D8 measurement (all spacing values are multiples of 8px). Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. All seven Section 11.3.1 criteria must pass for all 16 routes. |

### 15.71i Edge State Refinement and Final Premium Audit

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P92-T2 | Edge state refinement and comprehensive final premium audit — no route or state left behind | P92-T1 | **(1) Edge state refinement:** Audit and refine every edge state across all 15 operator routes + shell: empty states calm and minimal (single guidance line, no decorated bordered containers); loading states subtle (skeleton or spinner, no layout shift); error states human-readable without layout disruption. **(2) Playwright CLI comprehensive screenshot audit — the definitive visual quality gate:** Use `playwright-cli` to screenshot ALL of the following at 1440px and 768px before marking this task done. No route or state is left unreviewed. **Base routes (15):** `/` (Dashboard), `/capabilities`, `/setup`, `/recipes`, `/learn`, `/channels`, `/outputs`, `/events`, `/simulator`, `/delivery`, `/spillover`, `/metrics`, `/reuse`, `/processing`, `/configuration`. **Dynamic states:** `/` first-run state; `/` configured state; `/setup?welcome=datadog`; `/setup?welcome=elastic`; `/setup?welcome=loki`; `/setup?welcome=otlp`; `/setup?welcome=local`; `/capabilities#<any-capability-id>`; `/learn#tutorials`; `/learn#api-explorer`; `/events` empty state; `/events` with events. **Alias:** `/ui-legacy/` and at least 3 deep-linked `/ui-legacy/<route>` paths to confirm the alias renders identically. **Shell states:** Sidebar open (mobile overlay); sidebar closed (desktop). **(3) Per-route pass/fail report:** For each screenshot, report measurements for all eight Section 11.7 depth criteria (D1–D8) and all seven Section 11.3.1 acceptance criteria. Any route or state that fails any criterion must be fixed before this task is marked done. This is the final visual quality gate before the later recovery-planning correction. | **Playwright CLI:** Full screenshot audit of all 15 routes in all states listed above at 1440px and 768px. Report per-route/per-state D1–D8 and criteria 1–7 measurements. Run all UI regressions, `npm run lint`, `npm run build`, `npm test`. Every route and state must pass all criteria. Document per-route/per-state pass/fail with specific measurements. |

---

## Enterprise UI Recovery Audit and Planning Correction (P99)

<!-- Changed 2026-04-03: added after a full Playwright-based audit across the shipped UI confirmed that P80–P92 improved the product but did not close the real enterprise-quality gap. The remaining issues are broader than nav labels or Learn-page ownership; the product still needs shell, typography, page-template, dense-surface, and review/config recovery. -->

> This phase is intentionally **planning-only**. It exists to correct the roadmap before more implementation work proceeds. The source-of-truth audit artifact is `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`, with screenshot evidence under `output/playwright/ui-recovery-audit-2026-04-03/`.

### 15.71j Enterprise UI Recovery Audit and Plan Correction

- **Objective:** Diagnose the full UI honestly and expand the roadmap to the true remaining scope.
- **Scope:** Full-route Playwright audit, route-by-route findings, planning-doc updates, architecture corrections, agent-protocol corrections.
- **Affected systems/files:** `AGENTS.md`, `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, `docs/UI_BACKEND_ARCHITECTURE.md`, new audit document, no product code.
- **Design principles:** Truth over optimism; planning must match the product actually visible in the browser.
- **Visual quality goal:** Establish a credible baseline and implementation-ready recovery plan before any more UI code changes.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P99-T1 | Full enterprise UI recovery audit and planning correction | P92-T2 | Perform a full Playwright audit across all reachable operator routes and major states; capture screenshots; produce a blunt route-by-route diagnosis covering shell/navigation, typography, alignment, density, container usage, workflow quality, discovery/catalog quality, and config/review quality; create `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`; update `AGENTS.md`, `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, and `docs/UI_BACKEND_ARCHITECTURE.md`; seed a broader recovery programme `P100–P106`; mark the narrower `P93` plan as superseded; do **not** change product code, CSS, components, or backend behavior. | Verify the audit doc exists and references the screenshot evidence set; verify all four planning artifacts are updated consistently; verify no application code outside docs/planning artifacts changed during the pass. |

## Enterprise UI Recovery Programme (P100–P106)

> The previous roadmap assumed the remaining pre-auth UI work was mostly label rationalization, Learn ownership, and first-run CTA cleanup. The audit proved that was wrong. The product still needs a broader recovery programme across shell IA, typography, page templates, dense operational surfaces, guided workflows, discovery/catalog routes, and final certification.
>
> **Global quality gate for every P100–P106 task:** read `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` first; capture before/after Playwright evidence for every affected route/state; report concrete route-specific improvements in navigation clarity, hierarchy, container reduction, alignment, density control, and perceived product quality. Generic "looks cleaner" claims do not count.

## Shell Navigation and Route Architecture Recovery (P100)

- **Objective:** Make the shell easier to navigate and the route model easier to understand.
- **Scope:** Sidebar grouping, nav labels, shell chrome, page headers, route handoffs, mobile drawer behavior.
- **Affected systems/files:** `src/ui/react-app/src/{shell.tsx,app.tsx}`, shared shell/header components, route-level cross-links.
- **Design principles:** Workflow clarity over taxonomy, minimal chrome, stronger mental model.
- **Visual quality goal:** The shell should feel like a premium frame for the product, not a crowded list of destinations.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P100-T1 | Navigation model and sidebar grouping reset | P99-T1 | Redesign the sidebar grouping model so it communicates clear user jobs and route ownership rather than internal taxonomy. Required outcomes: clearer grouping rhythm; self-explanatory labels; reduced nav cognitive load; improved discovery of core workflow pages; preserved route paths unless a later explicit roadmap task says otherwise. Include mobile drawer hierarchy as part of the same redesign. | Playwright before/after screenshots for desktop shell, mobile drawer, and all top-level routes affected by renamed or regrouped nav items. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P100-T2 | Shell chrome and page-header recovery | P100-T1 | Redesign the sidebar/topbar/page-header system so contextual links, counters, status indicators, and supporting actions no longer compete with the page purpose. Define a calmer topbar, stricter page-header hierarchy, and consistent shell rhythm across sparse and dense routes. | Playwright before/after screenshots for Dashboard, Setup, Capabilities, Metrics, Configuration, and mobile shell states. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P100-T3 | Cross-page handoff and route-purpose architecture | P100-T2 | Define and implement explicit cross-page handoffs for the first-run journey and the main operator flows. Every core route must have one clear primary job; key success states must point clearly to the next logical step. This task absorbs the user-journey intent from the superseded P93 plan. | Playwright before/after screenshots for Dashboard first-run, Setup success, Event Inspector with traffic, Outputs with destination, and the updated shell. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Typography, Density, and Alignment System Recovery (P101)

- **Objective:** Replace the current timid hierarchy with a stronger enterprise text and density system.
- **Scope:** Typeface choice, type ramp, metadata/helper text rules, counters, code/config typography, dense operational copy, cross-route alignment rhythm.
- **Affected systems/files:** shared typography primitives, `src/ui/react-app/src/styles.css`, layout primitives, route-level text treatments.
- **Design principles:** Fewer text weights doing clearer jobs, stronger contrast, calmer dense-data reading.
- **Visual quality goal:** Long pages become easier to scan and dense surfaces feel deliberate rather than noisy.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P101-T1 | Enterprise typeface and type-ramp correction | P100-T3 | Replace the current type stack with a more polished enterprise-grade family and define a clearer page-title / section-heading / body / metadata hierarchy. Ensure the hierarchy reads clearly on Dashboard, Capabilities, Setup, Recipes, Learn, and Configuration. | Playwright before/after screenshots for the six named routes at desktop and mobile widths. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P101-T2 | Dense operational content and code-typography rules | P101-T1 | Define stronger visual rules for labels, counters, helper text, inline metadata, status text, timestamps, and code/config blocks so operational surfaces and review surfaces stop collapsing into same-weight text. Apply the rules to runtime pages and config/review pages. | Playwright before/after screenshots for Events, Channels, Delivery, Metrics, Setup review, Outputs draft, and Configuration. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P101-T3 | Cross-route alignment grid and optical rhythm recovery | P101-T2 | Re-establish the alignment grid with stricter optical rhythm for headers, rows, form labels, rail content, counters, and inline actions. This is not just left-edge alignment; it includes optical balancing of dense operational rows and supporting rails. | Playwright before/after screenshots for shell navigation path plus Capabilities, Recipes, Learn, Outputs, and Configuration. Report route-specific alignment improvements. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Container Reduction and Canonical Page-Template Recovery (P102)

- **Objective:** Stop using generic boxes as the default composition system.
- **Scope:** Container rules, border discipline, page templates, whitespace discipline, support-rail behavior.
- **Affected systems/files:** shared page-shell/layout primitives, route wrappers, CSS tokens, section components.
- **Design principles:** Space-and-type as structure, one dominant workspace, subordinate context, disciplined whitespace.
- **Visual quality goal:** The product feels lighter, sharper, and more intentional without becoming empty.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P102-T1 | Container usage and border-discipline reset | P101-T3 | Define and apply a stricter product-wide rule set for when borders, panels, dividers, and enclosed regions are allowed. Remove unnecessary section shells and oversized framed blocks across the operator UI without hiding important structure. | Playwright before/after screenshots for all affected routes named in the implementation notes. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P102-T2 | Canonical page-template and section-architecture system | P102-T1 | Establish canonical templates for dashboard/runtime overview, dense operational surface, catalog/discovery, guided setup/authoring, and config-review pages. Refactor the route architecture to use those templates instead of route-specific stacks of generic sections. | Playwright before/after screenshots for one representative route from each template family plus shell/header parity. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P102-T3 | Whitespace, density, and support-rail normalization | P102-T2 | Normalize how secondary rails, side summaries, compact metadata, and whitespace behave across the templates so pages no longer feel simultaneously sparse and crowded. | Playwright before/after screenshots for Dashboard, Setup, Outputs, Events, Metrics, Capabilities, Recipes, Learn, and Configuration. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Dashboard and Runtime Operations Surface Recovery (P103)

- **Objective:** Make the highest-visibility operational routes scan quickly and feel premium.
- **Scope:** Dashboard, Channels, Event Inspector, Payload Simulator, Delivery, Spillover, Metrics.
- **Affected systems/files:** runtime route components and shared dense-data / evidence-surface primitives.
- **Design principles:** one story per route, stronger row architecture, operational evidence before decorative framing.
- **Visual quality goal:** Closer to modern observability/admin SaaS surfaces and further from stacked internal-tool panels.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P103-T1 | Dashboard story and first-impression recovery | P102-T3 | Redesign the Dashboard so first-run and configured states each communicate one clear story with a sharper primary/secondary hierarchy. The route must no longer feel like a collection of equally important modules. | Playwright before/after screenshots for Dashboard first-run, configured, and with-traffic states at desktop and mobile widths. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P103-T2 | Runtime operations surface redesign | P103-T1 | Redesign Channels, Event Inspector, Delivery, Spillover, and Metrics using denser, more disciplined operational patterns. Improve scanability, row hierarchy, filter placement, and summary framing without changing data flows or controls. | Playwright before/after screenshots for all five routes in their key empty/live/error states. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P103-T3 | Payload simulator and evidence-surface recovery | P103-T2 | Redesign the Payload Simulator and any comparable evidence-heavy runtime views so input, output, summary, and supporting context form one coherent evaluation surface rather than stacked framed regions. | Playwright before/after screenshots for simulator empty/result states plus any companion evidence view touched by the implementation. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Guided Workflow and Config-Review Recovery (P104)

- **Objective:** Make guided authoring and config review feel deliberate, premium, and confidence-inspiring.
- **Scope:** Setup, Outputs, Configuration, Templates, Transforms, shared authoring/review primitives.
- **Affected systems/files:** authoring route components, shared form/review components, config-preview treatments.
- **Design principles:** guided progression, strong primary action hierarchy, review-before-apply trust.
- **Visual quality goal:** The product should feel like a polished enterprise workflow tool, not a form-heavy internal admin.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P104-T1 | Setup flow premium recovery | P103-T3 | Redesign the Setup experience so the main authoring flow feels guided, intentional, and partner-aware. Reduce empty canvas, strengthen step framing, and improve the review/apply moment without changing setup functionality. | Playwright before/after screenshots for Setup empty, partner welcome, partial progress, and review states. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P104-T2 | Outputs, Templates, and Transforms authoring recovery | P104-T1 | Rebuild Outputs, Reuse/Templates, and Processing/Transforms around one dominant authoring workspace with quieter inventory and preview structures. Improve comparison, scan rhythm, and action placement. | Playwright before/after screenshots for Outputs empty/draft/populated, Reuse empty/populated, and Processing empty/populated. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P104-T3 | Configuration and review-before-apply recovery | P104-T2 | Redesign Configuration and the broader review-before-apply pattern so editing, validation, history, import/export, and config/code evidence no longer compete equally. The route must feel like a premium config-review surface. | Playwright before/after screenshots for Configuration default, unsaved draft, validation error, and review/apply states. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Discovery, Catalog, and Learning Surface Recovery (P105)

- **Objective:** Make the knowledge/discovery routes feel like product surfaces instead of documentation tables.
- **Scope:** Capabilities, Recipes, Learn.
- **Affected systems/files:** discovery/catalog route components and shared list/comparison primitives.
- **Design principles:** scanability, clear content ownership, stronger comparison, less repetitive row chrome.
- **Visual quality goal:** Product-native discovery pages with sharper hierarchy and easier choice-making.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P105-T1 | Capabilities catalog redesign | P104-T3 | Redesign Capabilities around stronger grouping, summary rhythm, and row architecture so the page stops reading like a long documentation table. Improve how users scan categories, examples, and actions. | Playwright before/after screenshots for Capabilities default and deep-link/hash states. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P105-T2 | Recipes comparison and tutorial architecture recovery | P105-T1 | Redesign Recipes so operators can compare, preview, and apply recipes more confidently. Integrate tutorials only if they support the recipe-selection journey instead of creating duplicate or competing content blocks. | Playwright before/after screenshots for Recipes default, preview/customize, and any tutorial-integrated state. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P105-T3 | Learn page single-purpose API/help surface recovery | P105-T2 | Give Learn one clear job and redesign it accordingly. Whether the page centers on API exploration, operator Q&A, or another narrow purpose, supporting content must no longer compete as parallel primary surfaces. This task absorbs the useful intent from the superseded P93 Learn plan. | Playwright before/after screenshots for Learn default and any deep-linked state preserved after the redesign. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Visual Token Refinement and Final Enterprise Certification (P106)

- **Objective:** Finish the recovery with a coherent cross-product polish pass and a hard certification gate.
- **Scope:** shared visual tokens, control polish, code/config presentation, comprehensive route-by-route audit.
- **Affected systems/files:** shared styles, shared UI primitives, route polish touches, audit artifacts.
- **Design principles:** premium restraint, confidence, consistency, and measurable proof.
- **Visual quality goal:** The product should read as a real enterprise observability/admin platform at a glance.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P106-T1 | Final visual-token, control, and code-view refinement | P105-T3 | Refine the final shared visual tokens and component treatments across the recovered UI: controls, tables, code/config blocks, inline status, dense metadata, and supporting rails. The goal is cohesion and polish, not new behavior. | Playwright before/after screenshots for representative routes from every template family. Run UI regressions, `npm run lint`, `npm run build`, `npm test`. |
| P106-T2 | Full-route enterprise certification audit | P106-T1 | Perform the final certification audit across all operator routes and major states at desktop and mobile widths. The audit must verify navigation clarity, hierarchy strength, container reduction, typography quality, alignment discipline, density control, and confidence-inspiring review/config presentation. Any route that still reads as boxy, weak, cluttered, or under-designed fails. This is the final pre-auth UI gate. | Comprehensive Playwright before/after screenshots and a written per-route certification report covering all major states. Run full UI regressions, `npm run lint`, `npm run build`, `npm test`. |

## Enterprise UI Recovery II Programme (P110–P119)

<!-- Added 2026-04-04: Re-audit found P100–P106 materially improved the UI but did not certify it as enterprise-grade. P106-T2 is invalidated. P110–P119 are the corrected active UI path. -->

> The 2026-04-04 re-audit concluded that `P100–P106` materially improved the product but it remains structurally bloated, visually passive, navigation-heavy, and over-claimed as complete. `P106-T2`'s "no further UI changes required" conclusion is explicitly invalidated. `P100–P106` are reclassified as **partial success**. `P110–P119` are the corrected active UI path.
>
> **Global quality gate for every P111–P119 task:** read `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` Section 8 first; capture before/after screenshots at `1440x1600` and `430x1200` for all affected routes; report section counts, focal ratios, and duplication counts; measure against R1–R8 criteria in `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.11.7. Generic "looks cleaner" claims do not count. Preserve all existing route URLs as deep-link aliases.

### 15.87 Truth Reset and Roadmap Correction (P110)

- **Objective:** Repair document truth before more UI work.
- **Scope:** `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`, `docs/UI_BACKEND_ARCHITECTURE.md`, `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, `AGENTS.md`.
- **Design principles:** Truth over optimism; planning must match the product actually visible in the browser.
- **Visual quality goal:** All planning artifacts accurately reflect the current state and the corrected path forward.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P110-T1 | Full truth reset and Recovery II roadmap seeding | P106-T2 | Update all five planning docs: (1) `ENTERPRISE_UI_RECOVERY_AUDIT.md` gets a 2026-04-04 re-audit section with route-by-route findings and R1–R8 criteria; (2) `UI_BACKEND_ARCHITECTURE.md` gets Section 11.11 with corrected shell model, route hierarchy, typography system, page-template rules, border budget, dense-surface patterns, and R1–R8; (3) `MASTER_PLAN.md` gets P110–P119 phases with acceptance criteria; (4) `PROGRESS_TRACKER.md` gets P110–P119 in dashboard, `partial` status for P100–P106, current phase moved to P110, re-audit log entry; (5) `AGENTS.md` gets updated priority order and stronger guardrails. `P106-T2` certification is explicitly invalidated. No product code changes. | Verify all five docs are updated consistently; verify no application code changed. |

### 15.88 Shell Navigation and Route Architecture Recovery (P111)

- **Objective:** Reduce cognitive load and make the product legible as a job-based workflow.
- **Scope:** `src/ui/react-app/src/{shell.tsx,navigation-model.ts,app.tsx,route-manifest.tsx,styles.css}` plus shell tests.
- **Design principles:** Workflow clarity, minimal chrome, one-screen mobile drawer.
- **Visual quality goal:** Desktop primary nav capped at 10 destinations; mobile drawer fits one screen.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P111-T1 | Primary nav reduction and contextual subnav | P110-T1 | Desktop primary nav capped at 10 destinations. `/channels`, `/metrics`, `/spillover`, `/reuse`, `/processing`, and `/configuration` preserved as deep-link aliases or contextual tabs rather than primary sidebar items. R1 passes. | Playwright before/after at 1440x1600 and 430x1200. R1 measurement. `npm run lint && npm run build && npm test`. |
| P111-T2 | Mobile drawer hierarchy and shell chrome budget | P111-T1 | Mobile drawer fits within one screen before scroll (R7). Shell chrome above page content stays below 96px on desktop (R2). | Playwright before/after at both resolutions. R2 and R7 measurements. `npm run lint && npm run build && npm test`. |

### 15.89 Typography and Alignment System Replacement (P112)

- **Objective:** Replace the timid current hierarchy with a stronger enterprise text system.
- **Scope:** `styles.css`, shared UI components, page headers, table rows, authoring primitives.
- **Design principles:** Fewer text weights doing clearer jobs, stronger contrast, calmer dense-data reading.
- **Visual quality goal:** Bundle `Geist Sans` as primary UI face, keep `IBM Plex Mono` for code, enforce one left-edge grid.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P112-T1 | Typeface replacement and role definition | P111-T2 | Bundle `Geist Sans` as primary UI face. Define explicit roles for page title/section/body/meta/label/code. Apply across all routes. | Playwright before/after for representative routes. `npm run lint && npm run build && npm test`. |
| P112-T2 | Left-edge grid enforcement | P112-T1 | One left-edge grid across headers, rails, forms, and dense rows on all routes. R3 passes on authoring/review and ops routes. | Playwright before/after. R3 measurements. `npm run lint && npm run build && npm test`. |

### 15.90 Shell/Page-Template/Container Reset (P113)

- **Objective:** Stop using generic open boxes and over-spread whitespace as the composition system.
- **Scope:** `components/page-templates.tsx`, `shell.tsx`, `styles.css`, route wrappers.
- **Design principles:** At most 4 above-the-fold modules, support rails ≤24%, no nested chrome.
- **Visual quality goal:** Pages feel lighter, sharper, and more intentional.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P113-T1 | Above-the-fold module budget and support-rail width | P112-T2 | Dashboard/Setup/Configuration/Capabilities/Recipes/Learn have at most 4 above-the-fold modules (R5). Support rails stay at or below 24% width. Nested chrome eliminated. | Playwright before/after. R5 measurements per route. `npm run lint && npm run build && npm test`. |
| P113-T2 | Shell chrome height budget enforcement | P113-T1 | Shell chrome above page content stays below 96px on desktop (R2). No duplicated summary blocks above the fold (R4). | Playwright before/after. R2 and R4 measurements. `npm run lint && npm run build && npm test`. |

<!-- Added 2026-04-04: User decision — adopt shadcn/ui + Tailwind CSS as the UI component layer. Custom styles.css hand-rolled approach replaced with owned Radix UI primitives and Tailwind utilities. P120–P123 are the migration programme; P114–P119 proceed after P123 using shadcn/ui components from day one. -->

## shadcn/ui + Tailwind Migration Programme (P120–P123)

> **2026-04-04 decision:** The hand-rolled 5,185-line `styles.css` and custom `ui.tsx` component library will be replaced with **shadcn/ui** (Radix UI primitives, components you own) and **Tailwind CSS v4** (utility-first, replaces all custom CSS classes). Tailwind replaces `styles.css` entirely except for CSS variable token definitions. shadcn/ui replaces the bespoke components in `ui.tsx`, `page-templates.tsx`, and the shell. P114–P119 will implement their UI changes using shadcn/ui components rather than writing more custom CSS.
>
> **Migration quality gate for every P120–P123 task:** no visual regression on any of the 15 operator routes; all Vitest and Playwright tests pass; `npm run lint && npm run build && npm test` green.
>
> **Slice discipline:** Each task migrates one well-bounded layer. Do not migrate across layers in a single task. The old CSS and new Tailwind classes may coexist during P120–P122; P123 removes the coexistence scaffolding.

### 15.90a Tailwind + shadcn/ui Infrastructure Setup (P120)

<!-- Changed 2026-04-04: direct Tailwind v4 preflight introduced measurable visual drift on the legacy CSS-driven routes, so P120-T1 uses Tailwind theme + utilities without preflight during the coexistence phase. -->
- **Objective:** Install Tailwind CSS v4 and shadcn/ui into the Vite build without breaking the current UI.
- **Scope:** `vite.config.ts`, `package.json`, `src/ui/react-app/src/styles.css`, new `src/ui/react-app/src/lib/utils.ts`, shadcn component registry.
- **Design principles:** Infrastructure only — no visual changes yet. Old CSS and new Tailwind coexist in this phase. Tailwind preflight stays disabled during coexistence so the legacy element defaults remain unchanged until the old class system is removed in `P123`.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P120-T1 | Install Tailwind CSS v4 and configure Vite | P113-T2 | Tailwind v4 installed and processed by Vite. `styles.css` imports Tailwind theme + utilities during the coexistence phase while intentionally omitting preflight so all existing custom CSS classes and variables continue to work unchanged. No visual changes to any route. `cn()` utility from `clsx`+`tailwind-merge` available. | `npm run build` succeeds. `npm test` green. No visual diff on Playwright screenshot. |
| P120-T2 | Initialize shadcn/ui CLI and add first component batch | P120-T1 | shadcn/ui CLI initialized (`components.json`). First batch added: `button`, `badge`, `input`, `select`, `separator`, `tooltip`, `label`. Components live in `src/ui/react-app/src/components/ui/` (shadcn convention). Components are importable but not yet wired into routes. | `npm run build` succeeds. `npm test` green. |

### 15.90b Atomic Component Migration (P121)

- **Objective:** Replace custom `Badge`, `Button`, `Input`, `Select`, and table primitives in `ui.tsx` with shadcn/ui equivalents.
- **Scope:** `src/ui/react-app/src/components/ui.tsx`, shadcn component wrappers, route files consuming these primitives.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P121-T1 | Migrate primitive display and form components | P120-T2 | `Badge`, `HealthBadge`, `PressureBadge`, `ThresholdBadge`, `SpillBadge` use shadcn `badge` + Tailwind variant classes. `Button`-like controls use shadcn `button`. `Input`/`Select` form controls use shadcn equivalents. No custom CSS classes remain for these primitives. Routes that import from `ui.tsx` continue to work unchanged (re-export wrappers are acceptable). | `npm run build && npm test`. Playwright visual check: all 15 routes render without layout shift or style regression. |
| P121-T2 | Migrate data display components (Table, Card, Dialog, Tabs) | P121-T1 | Add shadcn `table`, `card`, `dialog`, `tabs` via CLI. Migrate `Table` component in `ui.tsx` to shadcn `table`. Any modal/dialog usage migrated to shadcn `dialog`. Card-like surfaces migrated to shadcn `card`. Tooltip uses shadcn `tooltip`. | `npm run build && npm test`. Playwright check on Events, Channels, Delivery, and Configuration routes. |

### 15.90c Shell and Layout Migration (P122)

- **Objective:** Replace shell chrome and page-template layout primitives with shadcn/ui + Tailwind.
- **Scope:** `shell.tsx`, `page-templates.tsx`, `styles.css` (shell/layout class sections), shadcn `sheet` for mobile drawer.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P122-T1 | Migrate shell (topbar, sidebar, mobile drawer) to shadcn/ui | P121-T2 | Desktop topbar and sidebar rebuilt using Tailwind utilities; mobile drawer rebuilt using shadcn `sheet`. All existing nav destinations, deep links, and contextual subnav preserved. Shell chrome budget (≤96px contextual, ≤46px non-contextual) maintained. Custom CSS classes for shell removed from `styles.css`. | Playwright before/after at `1440x1600` and `430x1200`. R1 and R2 measurements. `npm run build && npm test`. |
| P122-T2 | Migrate page templates and layout grid to Tailwind | P122-T1 | `page-templates.tsx` layout primitives (`PageTemplate`, support rail, dominant workspace grid) rewritten using Tailwind utilities. Support-rail width token becomes a Tailwind arbitrary value (`max-w-[13rem]`). Custom layout CSS class blocks removed from `styles.css`. All 15 routes render with the same grid proportions as before. | Playwright before/after for all 15 routes. R3 measurements match P113-T2 baseline. `npm run build && npm test`. |

### 15.90d CSS Cleanup and Migration Certification (P123)

- **Objective:** Remove all custom hand-rolled CSS component classes. `styles.css` becomes a thin token-variable file only.
- **Scope:** `src/ui/react-app/src/styles.css`, remaining route-level custom class usage, documentation updates.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P123-T1 | Convert remaining route-level custom CSS to Tailwind utilities | P122-T2 | Every route file that uses custom CSS classes (`.status-dot`, `.badge-text`, `.page-*`, `.section-*`, etc.) is converted to Tailwind utility classes. No custom class names from the old `styles.css` component section remain in `.tsx` files. | `npm run build && npm test`. Playwright check on all 15 routes. No orphaned CSS selector warnings. |
| P123-T2 | Strip `styles.css` to token layer and certify migration | P123-T1 | `styles.css` contains only `:root` CSS variable definitions (design tokens) and the Tailwind imports required by the certified component system. All component-level rules deleted. `UI_BACKEND_ARCHITECTURE.md` Section 8 and Section 9 updated to reflect the shadcn/ui + Tailwind decision. `AGENTS.md` "While Coding" section updated. | `npm run build && npm test`. Playwright full-route visual audit. Written migration-complete note in progress tracker. |

### 15.90e Post-Migration Standards Re-Audit and Visual Alignment (P124)

<!-- Added 2026-04-04: After the shadcn/ui + Tailwind migration (P120–P123), verify that the structural standards established in P111–P113 (nav reduction, typography roles, container budgets, shell chrome) are preserved in the new component system. Also an explicit gate to realign the UI to the Vercel/GitHub minimal aesthetic where needed — bold improvements are encouraged. -->

- **Objective:** Verify P111–P113 structural standards survived the CSS migration, and bring the full UI to a clean Vercel/GitHub-style minimal enterprise aesthetic. This is the gate between migration completion and content rebuilds.
- **Scope:** All 15 operator routes, shell, page templates, shadcn/ui component variants.
- **Creative mandate:** PlugCore is under active development and trial — no UI decision is locked. If the migrated components look better with different spacing, colour, density, or layout than what P111–P113 established, make the improvement. R1–R8 are quality floors, not ceilings. The target aesthetic is **clean, minimal, confident** — Vercel dashboard, GitHub UI, Linear app — not the old boxy/card-heavy pattern.
- **What to check from P111:** Desktop primary nav still ≤10 destinations. Mobile drawer still one screen. Contextual subnavs still intact.
- **What to check from P112:** Geist Sans still primary face. Explicit type roles (page-title, section, body, meta, label, code) still applied. Left-edge alignment grid intact.
- **What to check from P113:** Support rails ≤24% width. Shell chrome ≤96px contextual / ≤46px non-contextual. Zero duplicate summary blocks above the fold.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P124-T1 | Post-migration R1–R8 standards re-audit and regression fix | P123-T2 | All 15 routes pass R1–R8 criteria as measured against the P113-T2 Playwright baselines. Nav ≤10 destinations (R1), shell chrome budgets (R2), support rails ≤24% (R3), zero duplicate summaries above fold (R4), module budgets (R5), summary-before-code on review (R6), typography hierarchy (R7), dominant CTA/evidence block (R8). Fix any regressions introduced during the Tailwind/shadcn migration. Read `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` **Section 9** before starting — it enumerates 8 systemic problems to audit against in addition to R1–R8. | Playwright before/after at `1440x1600` and `430x1200` for all 15 routes. Full R1–R8 measurements. Written assessment against Section 9.2 problem list. `npm run lint && npm run build && npm test`. |
| P124-T2 | Vercel/GitHub aesthetic alignment and full systemic problem resolution | P124-T1 | All 8 systemic problems in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` Section 9.2 are addressed: (1) navigation has rhythm and clear hierarchy; (2) heavy container boxes eliminated — whitespace and typography create structure; (3) type scale is strict and deliberate — every element in an explicit role; (4) alignment is grid-disciplined throughout; (5) density is appropriate per-route — no empty-plus-crowded paradox; (6) Capabilities and Recipes read as designed product surfaces, not documentation tables; (7) Setup feels premium and guided; (8) config/review surfaces present summary-before-code with strong decision framing. The UI must pass the Section 9.3 aesthetic checklist (Vercel/GitHub/Linear calibre). All features from Section 9.4 must be preserved. | Playwright full-route visual audit at `1440x1600` and `430x1200`. Written per-route assessment explicitly mapping each Section 9.2 problem to the fix applied. Confirmation that all Section 9.4 preservation requirements are met. `npm run lint && npm run build && npm test`. |

### 15.91 Dashboard First-Impression Rebuild (P114)

- **Objective:** Make the home route feel like one confident enterprise landing surface.
- **Scope:** `dashboard-page.tsx`, overview helpers, shell handoff text — **using shadcn/ui components**.
- **Design principles:** One primary story fast, compressed secondary guidance.
- **Visual quality goal:** No-traffic state has one dominant CTA; with-traffic state has one primary evidence block.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P114-T1 | Dashboard no-traffic and with-traffic rebuild | P124-T2 | No-traffic state has exactly one dominant CTA (R8). With-traffic state has one primary evidence block. Quick paths/channel posture/catalog are subordinate disclosures. No duplicated summary facts above the fold (R4). All shadcn/ui components — no custom CSS class additions. Bold layout improvements welcome. | Playwright before/after for all dashboard states. R4 and R8 measurements. `npm run lint && npm run build && npm test`. |

### 15.92 Runtime Operations Surface Recovery (P115)

- **Objective:** Rebuild runtime operations routes as dense operational tools.
- **Scope:** Events, Channels, Delivery, Spillover, Metrics, Simulator route files plus shared row/table/status helpers — **using shadcn/ui components exclusively**.
- **Design principles:** Evidence-first, denser primary workspaces, no "empty but crowded" pages.
- **Visual quality goal:** Events becomes evidence-first; channels stops using mirrored config slabs; simulator result order becomes summary → run facts → evidence tabs.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P115-T1 | Events and Channels dense-workspace rebuild | P114-T1 | Events becomes evidence-first with denser table/list workspace and subordinate slices/paths/filters. Channels uses row-first comparison and shared metrics spine instead of mirrored config slabs. R3 passes on both routes. | Playwright before/after. R3 measurements. `npm run lint && npm run build && npm test`. |
| P115-T2 | Delivery, Spillover, Metrics, and Simulator recovery | P115-T1 | Delivery/Spillover/Metrics gain denser primary workspaces and less passive support rails. Simulator result order becomes summary → run facts → evidence tabs with stronger result-first layout and tighter source/target control rail. No runtime page feels "empty but crowded." | Playwright before/after for all four routes. `npm run lint && npm run build && npm test`. |

### 15.93 Guided Workflow Recovery (P116)

- **Objective:** Make Setup and Outputs feel deliberate, premium, and guided.
- **Scope:** `setup-page.tsx`, `outputs-page.tsx`, `components/authoring.tsx`, related shared styles/tests.
- **Design principles:** One dominant authoring column, no detached summary rail, summary before raw config.
- **Visual quality goal:** Partner paths integrated into main flow; review/apply states present summary before raw config.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P116-T1 | Setup guided authoring and review recovery | P115-T2 | One dominant authoring column. No detached summary rail. Partner paths integrated into the main flow. Review/apply states present summary before raw config (R6). R3 passes. | Playwright before/after for setup default, partner welcome, and review states. R3 and R6 measurements. `npm run lint && npm run build && npm test`. |
| P116-T2 | Outputs empty/draft/configured template split | P116-T1 | Separate empty, draft, and configured templates. Empty state has one obvious CTA. Draft state prioritizes authoring. Configured state prioritizes inspection. R8 passes for Outputs. | Playwright before/after for all Outputs states. R8 measurement. `npm run lint && npm run build && npm test`. |

### 15.94 Policy Library and Config-Review Recovery (P117)

- **Objective:** Rebuild Reuse, Processing, and Configuration around stronger review and library patterns.
- **Scope:** `reuse-page.tsx`, `processing-page.tsx`, `configuration-page.tsx`, `page-templates.tsx`, shared code/review components.
- **Design principles:** Library-first row surfaces, editor above the fold, no duplicated summary blocks.
- **Visual quality goal:** Configuration shows editor above the fold; Reuse/Processing become library-first.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P117-T1 | Configuration editor-above-fold and review-rail reset | P116-T2 | Configuration shows editor above the fold. Duplicated summary blocks removed (R4). Apply/export controls inside a tight decision rail. Summary-before-code on review surfaces (R6). | Playwright before/after. R4 and R6 measurements. `npm run lint && npm run build && npm test`. |
| P117-T2 | Reuse and Processing library-first recovery | P117-T1 | Reuse/Processing become library-first row surfaces. Editor/review panes only appear when active. No large blank textareas or thin preview sections as the default view. | Playwright before/after for both routes. `npm run lint && npm run build && npm test`. |

### 15.95 Discovery, Catalog, and Help Recovery (P118)

- **Objective:** Make Capabilities, Recipes, and Learn scan like product surfaces.
- **Scope:** Capabilities, Recipes, Learn route files, help/capability content helpers, shared catalog primitives.
- **Design principles:** Category-led scan rows, compare/select/review/apply flow, single-purpose help desk.
- **Visual quality goal:** No page reads like a documentation table.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P118-T1 | Capabilities category-led navigator | P117-T2 | Capabilities uses category-led scan rows instead of documentation catalog. Denser product-style rows with grouped CTAs. R5 passes. | Playwright before/after. R5 measurement. `npm run lint && npm run build && npm test`. |
| P118-T2 | Recipes comparison flow and Learn single-purpose reset | P118-T1 | Recipes uses compare/select/review/apply flow with one dominant shortlist/review workspace. Learn becomes single-purpose question desk plus subordinate live API workspace. R8 passes for Recipes. | Playwright before/after for both routes. R8 measurement. `npm run lint && npm run build && npm test`. |

### 15.96 Final Token Polish, Responsive Hardening, and Certification (P119)

- **Objective:** Finish the visual system only after the structural work lands.
- **Scope:** `styles.css`, shared UI primitives, shell/tests, audit outputs, docs.
- **Design principles:** Complete desktop/mobile re-audit, route-by-route certification, no route marked complete without R1–R8.
- **Visual quality goal:** Every route and major state passes the corrected R1–R8 metrics.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P119-T1 | Visual token refinement and responsive hardening | P118-T2 | Shared token layer refined across the recovered UI. Mobile-specific section budgets and earlier disclosure applied. All routes render correctly at both target resolutions. | Playwright before/after for all routes at 1440x1600 and 430x1200. `npm run lint && npm run build && npm test`. |
| P119-T2 | Route-by-route certification and tracker close-out | P119-T1 | Complete desktop/mobile re-audit for every route and major state. Route-by-route certification report. Updated tracker close-out. No route marked complete without passing R1–R8. This is the final UI certification gate. | Comprehensive Playwright evidence plus written per-route certification report. `npm run lint && npm run build && npm test`. |

## Superseded Information Architecture and Navigation Rationalization (P93)

The original `P93` plan is retained for historical continuity in the tracker, but it is no longer the active path. Its intended outcomes were correct but too narrow for the actual remaining UI work.

Concern mapping:

- Original nav/sidebar clarity work is absorbed by `P100-T1` and `P100-T2`
- Original first-run handoff work is absorbed by `P100-T3` and `P103-T1`
- Original Learn/Recipes ownership work is absorbed by `P105-T2` and `P105-T3`

---

## Admin Auth + UI Integration and Enterprise Security Hardening (P81)

<!-- Changed 2026-04-03: seeded P81 after an enterprise-grade security review confirmed that the shipped React UI has no auth integration — enabling the recommended API-key model breaks the primary UI mutation flows. Also captures admin error serialization safety, rate limiting, and mTLS auditor documentation gaps. -->

> **Critical finding:** The admin API correctly requires authentication for mutating operations when API keys or mTLS are configured (`src/admin/auth.ts`). However, the React operator UI (`src/ui/react-app/src/lib/api.ts`) sends no `Authorization` or `X-API-Key` header, has no login flow, no stored admin key, and no 401 recovery path. Enabling the recommended security posture breaks the shipped UI for all mutation flows (apply, rollback, setup, rules, events delete, runtime actions). This is the highest-severity gap for enterprise positioning: you cannot recommend "enable API keys" and simultaneously sell "UI-first configuration" without a browser auth story. **This work must land on top of the stabilized post-recovery UI architecture from `P106-T2`, not on the superseded pre-recovery shell/page model.**
>
> Additionally, `P81-T2`, `P81-T3`, `P81-T4`, `P81-T5`, and `P81-T6` are now complete: the admin error handler in `src/admin/app.ts` sanitizes uncaught failures to a generic 500 response while logging full server-side context, the admin surface now uses default-enabled in-memory rate limiting plus per-IP auth-failure throttling, `docs/SECURITY_HARDENING.md` now explains why the admin HTTPS server keeps `rejectUnauthorized: false` while `extractMtlsIdentity` still requires `socket.authorized === true`, the admin Fastify app now owns explicit HTTP hardening through restrictive CORS, default security headers, and a configurable `admin.http.bodyLimitBytes` limit with focused coverage for preflight, header, and `413` behavior, and `src/admin/auth.ts` now emits structured auth audit events for authentication success, authentication failure, and admin rate-limit triggers through a dedicated audit child logger. `P81` is complete and the next queued security phase is `P82`.

### 15.71 Browser Auth Flow and Admin Security Hardening

This phase closes the critical gap between admin API authentication and the shipped React operator UI, and hardens the admin surface for enterprise deployment.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P81-T1 | React UI admin auth integration | P106-T2 | Implement a complete browser authentication flow for the React operator UI so that enabling admin API keys does not break UI mutation workflows. At minimum: (1) add a mechanism for operators to provide their admin API key to the browser (session-based key entry, environment-injected config endpoint, or proxy-header approach — choose one and document the trade-offs); (2) modify `src/ui/react-app/src/lib/api.ts` `requestJson` to attach the stored credential as `Authorization: Bearer <key>` or `X-API-Key` on every request; (3) add a 401 recovery path that prompts the operator when credentials are missing or expired; (4) ensure the auth flow works for both API-key and mTLS-proxied deployments. Do not introduce cookies or server-side sessions unless the CSRF threat model is explicitly addressed. | Run the Playwright E2E harness with admin auth enabled (API key configured). All existing E2E tests must pass with auth. Add focused regressions for: 401 on missing key, successful auth with valid key, 401 recovery UI flow. `npm run lint`, `npm run build`, `npm test`. |
| P81-T2 | Admin error serialization safety | P81-T1 | Fix the admin error handler in `src/admin/app.ts` so non-validation errors never leak stack traces, internal field names, or Fastify internals to API clients. Map all unhandled errors to a generic `{ error: "Internal server error" }` response and log the full error server-side. Preserve the existing validation-error formatting. | Add focused regressions that assert non-validation errors return generic messages and 500 status without stack traces. `npm run lint`, `npm run build`, `npm test`. |
| P81-T3 | Admin rate limiting and abuse controls | P81-T2 | Add rate limiting to the admin API surface to prevent credential stuffing and noisy-client abuse. At minimum: (1) add configurable per-IP request rate limiting for authentication failures (429 after N failures in a window); (2) add configurable global request rate limiting for the admin surface; (3) document the rate-limit configuration in `docs/SECURITY_HARDENING.md`. Use an in-memory rate limiter suitable for a single-process sidecar. | Add focused regressions for rate-limit enforcement (429 responses). `npm run lint`, `npm run build`, `npm test`. |
| P81-T4 | mTLS `rejectUnauthorized: false` auditor documentation | P81-T3 | Add explicit documentation in `docs/SECURITY_HARDENING.md` explaining why `rejectUnauthorized: false` is set on the admin HTTPS server options, what invariants guarantee that an unauthorized peer is never treated as authenticated, and how `extractMtlsIdentity` enforces `socket.authorized === true` before accepting a peer certificate. Add a focused unit test that confirms an unauthorized mTLS peer (invalid/missing client cert) is rejected with 401 even though `rejectUnauthorized` is false. | `npm run lint`, `npm run build`, `npm test`. Manual review of the documentation narrative. |
| P81-T5 | Admin API HTTP hardening: CORS, security headers, and body limits | P81-T4 | (1) Add CORS middleware (`@fastify/cors`) to the admin API with a restrictive default origin policy (same-origin only, configurable allowlist). Currently **zero** CORS configuration exists. (2) Add standard HTTP security headers: `X-Frame-Options: DENY`, `Content-Security-Policy` (frame-ancestors none, script-src self), `X-Content-Type-Options: nosniff`, `Strict-Transport-Security` when TLS is enabled. **Zero** security headers are set currently. (3) Set `bodyLimit` on the Fastify instance (default 1MB) to prevent large-payload DoS — currently **no body size limit** is enforced on the admin API. (4) Document all three settings in `docs/SECURITY_HARDENING.md`. | Add focused regressions for: CORS preflight, rejected cross-origin, security headers present, oversized body rejected with 413. `npm run lint`, `npm run build`, `npm test`. |
| P81-T6 | Admin auth event audit logging | P81-T5 | Add structured audit logging for all authentication events in `src/admin/auth.ts`: successful authentication (actor, method, key name, source IP), failed authentication (reason, source IP, attempted method), and rate-limit triggers. Log to the admin server's pino logger with a dedicated `audit` child logger. This data is critical for enterprise security monitoring and incident response. | `npm run lint`, `npm run build`, `npm test`. Verify auth success/failure events appear in structured logs. |

---

## Enterprise Security Posture and IAM Foundation (P82)

<!-- Changed 2026-04-03: seeded P82 to address the binary auth model, secure-by-default posture, CSRF threat model, and supply chain documentation gaps identified in the enterprise security review. -->

> The original admin auth model was binary: a valid key or mTLS CN granted full admin access. `P82-T2` now closes the first least-privilege gap by introducing `admin` and `viewer` API-key roles with viewer rejection on mutating admin operations, while keeping admin mTLS identities full-access for now. `P82-T1` already closed the most immediate exposure gap by binding the admin server to loopback (`127.0.0.1`) by default so zero-config local flows stay intact while wider exposure requires explicit opt-in. `P82-T3` now documents the browser-auth CSRF boundary: the shipped PlugCore-owned browser flow uses sessionStorage-backed explicit headers rather than PlugCore-issued cookies or server-side sessions, while any upstream ambient browser auth remains responsible for its own CSRF controls. The remaining enterprise-hardening work in this phase is supply-chain posture.

### 15.72 Enterprise Security Posture and IAM Foundation

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P82-T1 | Secure-by-default admin posture evaluation | P81-T4 | Evaluate and document a path toward secure-by-default admin behavior. Options: (1) auto-generate a random admin key on first startup when none is configured and print it to stdout (like Jupyter); (2) bind admin to `127.0.0.1` by default and require explicit opt-in for network exposure; (3) require explicit `admin.auth.allowUnauthenticated: true` to disable auth. Implement the chosen approach and update `docs/SECURITY_HARDENING.md`. The change must not break existing zero-config local development workflows. | `npm run lint`, `npm run build`, `npm test`. Verify local `npx plugcore` still works without config changes. |
| P82-T2 | RBAC foundation and scoped admin tokens | P82-T1 | Design and implement a basic role-based access control layer for the admin API. At minimum: (1) define `admin` and `viewer` roles where `viewer` can read all endpoints but cannot perform mutations; (2) allow API keys to be configured with a role; (3) enforce role checks in the existing `preHandler` auth hook alongside the existing mutating-operation check; (4) document role definitions and key configuration in `docs/SECURITY_HARDENING.md`. | Add focused regressions for viewer-role rejection on mutation endpoints and acceptance on read endpoints. `npm run lint`, `npm run build`, `npm test`. |
| P82-T3 | CSRF threat model for browser auth flows | P82-T2 | Document the CSRF threat model for the browser auth flow introduced in P81-T1. If the chosen auth mechanism uses cookies or any browser-stored credential that is automatically attached to requests, implement CSRF protection (double-submit cookie, origin checking, or CSRF tokens). If the mechanism uses explicit headers (Bearer token from JS), document why CSRF is mitigated by the same-origin policy and the requirement for JS-initiated requests. Update `docs/SECURITY_HARDENING.md`. | Add focused regressions if CSRF tokens are implemented. `npm run lint`, `npm run build`, `npm test`. |
| P82-T4 | Supply chain and SBOM documentation | P82-T3 | Add supply chain security documentation: (1) generate an SBOM (CycloneDX or SPDX) from the project's dependency tree and add it to the build artifacts; (2) add `npm audit` to CI or document the audit policy; (3) document the dependency pinning and update strategy; (4) add a `SECURITY.md` file with vulnerability reporting instructions. | Verify SBOM generation runs successfully. `npm run lint`, `npm run build`, `npm test`. |

---

## Documentation Consistency and Staleness Cleanup (P83)

<!-- Changed 2026-04-03: seeded P83 after enterprise review confirmed multiple documentation inconsistencies: stale V1 problem statements, obsolete agent prompt instructions, cross-reference numbering confusion, duplicated design standards, frozen historical motivation text, and noisy HTML comment logs. -->

> Multiple documentation files contain stale content that can mislead both human readers and agents. V1 problem statements in `docs/UI_BACKEND_ARCHITECTURE.md` §3 read as current issues despite being resolved by P64-P68. The reusable agent prompt in §10 still references P68/P66 as future work. Cross-reference numbering for design standards differs between docs. The progress tracker contains references to old file paths. HTML comment change logs in both docs have grown to the point where they impair readability.

### 15.73 Documentation Consistency and Staleness Cleanup

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P83-T1 | UI_BACKEND_ARCHITECTURE V1 banner and agent prompt update | P119-T2 | (1) Add a prominent "Historical context — resolved by V2 migration" banner at the top of `docs/UI_BACKEND_ARCHITECTURE.md` §3 so readers do not mistake V1 problems for current issues. (2) Update the reusable agent prompt in §10 to reflect current state: replace "it will be removed in P68" with "the legacy renderer was removed in P68 — do not reintroduce custom rendering"; replace "once P66 has shipped them" with "Backend services must depend on plugin-facing interfaces (shipped in P66)"; add a note that the React UI must attach admin credentials when auth is configured; clarify that `src/shared/api-types.ts` is a composition layer over generated types, not a forbidden file. | Verify no outdated future-tense references to P66/P68 remain in the agent prompt. `npm run lint`, `npm run build`. |
| P83-T2 | Cross-reference numbering and design standards deduplication | P83-T1 | Align the design standards section numbering between `docs/MASTER_PLAN.md` §11.3.1 and `docs/UI_BACKEND_ARCHITECTURE.md` §11. Choose one as the source of truth and make the other a cross-reference. Ensure `AGENTS.md` and all P80 task descriptions reference the canonical location consistently. | Grep for "11.3" and "Section 11" across all docs to verify consistency. |
| P83-T3 | Progress tracker stale path and historical cleanup | P83-T2 | (1) Audit the progress tracker task table for references to old file paths (e.g., `src/ui/operator-ui/`) and update to current paths or mark as historical context. (2) Consolidate the HTML comment change log: move the per-change `<!-- Changed -->` entries into a "Document Change History" appendix at the bottom and keep the main body current-only. Apply the same consolidation to `docs/UI_BACKEND_ARCHITECTURE.md`. | Verify the doc bodies read as current-state descriptions without requiring readers to mentally filter past-tense comments. |

---

## Test Coverage Expansion for Authenticated and Enterprise Scenarios (P84)

<!-- Changed 2026-04-03: seeded P84 after enterprise review confirmed that Playwright E2E covers only 3 unauthenticated flows, there are no E2E tests under admin auth, no accessibility testing, and limited route coverage. -->

> The Playwright harness (`tests/e2e/operator-ui.spec.ts`) covers 3 flows: dashboard first-run guidance, setup onboarding, and config-history rollback — all without admin auth. No E2E scenario verifies that the secured admin + UI integration works. UI guardrail tests assert CSS hooks but not accessibility, i18n, or visual snapshots. Enterprise buyers expect broader regression coverage before trusting a product with their production traffic.

### 15.74 Test Coverage Expansion for Enterprise Scenarios

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P84-T1 | Playwright E2E under admin auth | P81-T1 | Add Playwright E2E tests that run against a PlugCore instance with admin API keys configured. At minimum: (1) verify the browser auth flow works end-to-end (key entry, authenticated mutation, 401 recovery); (2) verify all existing E2E scenarios pass with auth enabled; (3) verify that mutation endpoints fail with 401 when the browser has no stored credentials. | Run `npm run test:e2e` with auth-enabled fixture. `npm run lint`, `npm run build`, `npm test`. |
| P84-T2 | Broader route E2E coverage | P84-T1 | Expand Playwright E2E coverage beyond the 3 existing flows. Add tests for at minimum: metrics page, delivery/channels page, event inspector search, rules CRUD, recipes apply, learn hub navigation, and capabilities page. Each test must verify the route loads, displays expected data structure, and responds to user interaction. | Run `npm run test:e2e`. `npm run lint`, `npm run build`, `npm test`. |
| P84-T3 | Accessibility (WCAG) test foundation | P84-T2 | Add a basic accessibility testing foundation. At minimum: (1) integrate `@axe-core/playwright` into the E2E harness; (2) add an accessibility audit step to at least the dashboard, setup, and configuration E2E flows; (3) document the WCAG conformance target (AA minimum) and the list of known violations to be addressed. Do not block on fixing all violations — document them and establish the testing gate for future work. | Run accessibility audit as part of `npm run test:e2e`. `npm run lint`, `npm run build`, `npm test`. |

---

## Core Proxy and Admin Concurrency/Safety Hardening (P85)

<!-- Changed 2026-04-03: seeded P85 after a comprehensive code audit uncovered critical concurrency bugs, memory leaks, DoS vectors, and data corruption risks in the core proxy, admin services, and SSE implementation that are not covered by any existing roadmap phase. -->

> **Critical finding:** A deep code audit identified multiple enterprise-blocking issues in the core proxy and admin layers:
>
> 1. **Mutation lock race condition** (`src/admin/services/rules.ts:83-96`, `src/admin/services/plugins.ts`): The `withMutationLock` implementation uses a non-atomic check-then-act pattern. Two concurrent requests can both read the same `mutationChain` promise before either assigns a new one, causing both operations to execute simultaneously — violating lock semantics and enabling data corruption (duplicate rule IDs, lost updates).
> 2. **SSE pump/close race condition** (`src/admin/routes/sse.ts:49-97`): The `pump()` function's `pumping` flag is not atomic. `close()` can be called while `pump()` is awaiting `session.poll()`, causing writes after stream close.
> 3. **SSE idle timeout missing** (`src/admin/routes/sse.ts:90-97`): SSE connections are held indefinitely with no idle timeout. A malicious or forgotten browser tab holds resources forever — classic resource exhaustion DoS.
> 4. **Proxy stream error after headers** (`src/core/proxy.ts:243-272`): When streaming and `proxyRes` emits an error after response headers are already sent, the client receives a truncated response with no indication of failure.
> 5. **Request body listener memory leak** (`src/core/body-handling.ts:228-231`): If a client aborts before body events fire, 4 event listeners leak because `cleanup()` is only called when the promise settles.
> 6. **Non-atomic rule/engine state update** (`src/admin/services/rules.ts:296-308`): Rule engine and local state are updated in separate steps. A read between the two sees inconsistent state.
> 7. **Missing backpressure on body buffering** (`src/core/proxy.ts:214-220`): Response body buffering has no `pause()` to apply backpressure. Large upstream responses cause unbounded memory growth.

### 15.75 Core Proxy and Admin Concurrency/Safety Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P85-T1 | Fix mutation lock to be truly serialized | P79-T3 | Replace the `withMutationLock` pattern in `src/admin/services/rules.ts` and `src/admin/services/plugins.ts` with a proper async queue (e.g., `p-limit(1)` or a manually-chained lock where the new promise is assigned before `await previous`). Under concurrent load, no two mutation operations may execute their critical section simultaneously. | Add a focused concurrency regression: fire 10 simultaneous rule-create requests and assert no duplicate IDs, no lost writes. `npm run lint`, `npm run build`, `npm test`. |
| P85-T2 | Fix SSE pump/close race and add idle timeout | P85-T1 | (1) Coordinate SSE `pump()` and `close()` so writes never occur after stream close — use a single async coordination primitive instead of the boolean `pumping`/`closed` flags. (2) Add a configurable SSE idle timeout (default 30 minutes) that closes connections with no active browser interaction. (3) Add a maximum concurrent SSE connection limit (default 50). | Add focused regressions for: pump/close ordering, idle timeout enforcement, connection limit rejection. `npm run lint`, `npm run build`, `npm test`. |
| P85-T3 | Fix proxy stream error handling and body backpressure | P85-T2 | (1) When a proxy stream error occurs after response headers are sent, write a trailing error indicator (e.g., premature close) so clients detect truncation rather than silently accepting partial data. (2) Add backpressure to response body buffering: call `proxyRes.pause()` when chunk accumulation exceeds a threshold, resume when drained. (3) Fix the request body listener leak: register a `close` handler on the request that calls `cleanup()` to remove all listeners. | Add focused regressions for: truncated stream detection, backpressure under large responses, listener cleanup on client abort. `npm run lint`, `npm run build`, `npm test`. |
| P85-T4 | Non-atomic rule/engine state update and type safety | P85-T3 | (1) Make rule engine and local state updates atomic: update both within the same synchronous section, or replace with a single state object that is swapped atomically. (2) Fix unsafe `as unknown as` double-casts in `src/admin/services/events.ts` (lines 114, 137, 146, 155, 164) with runtime type guards that return safe defaults on unexpected shapes. (3) Fix unhandled `void pump()` rejection in SSE by adding `.catch()`. | `npm run lint`, `npm run build`, `npm test`. |
| P85-T5 | Pipeline timer/promise leak and timing map cleanup | P85-T4 | (1) Fix `withTimeout` in `src/core/pipeline.ts:6-18`: when a plugin hook times out, the original promise continues running in the background, potentially holding resources, writing to closed contexts, or racing with subsequent hooks. Cancel or fence the original promise after timeout. (2) The per-request `ctx.timing.pluginDurations` Map accumulates entries but is never bounded or cleaned up in long-running contexts — verify it is garbage-collected with the request context and add a defensive `clear()` in request cleanup if not. (3) Add a configurable maximum rule count limit in `src/rules/engine.ts:55-84` (default 500) to prevent DoS via thousands of rules causing O(n) evaluation per request. (4) Fix non-atomic `hits`/`lastMatch` counter updates in `src/rules/engine.ts:109-110` — under concurrent requests these counters can produce stale reads. Use atomic increment or accept approximate counts with documentation. | Add focused regressions for: timeout not leaking the original promise, rule count limit enforcement. `npm run lint`, `npm run build`, `npm test`. |

---

## Logging Delivery Reliability and Safety Hardening (P86)

<!-- Changed 2026-04-03: seeded P86 after a comprehensive logging plugin audit uncovered critical delivery reliability gaps, data loss vectors, credential exposure risks, and resource management issues not covered by existing phases. -->

> **Critical finding:** The logging delivery pipeline has several enterprise-blocking reliability and safety issues:
>
> 1. **Silent event drops on spillover capacity exceeded** (`src/plugins/logging/delivery-spillover.ts:187`): When spillover capacity is full, events are silently dropped with only a metric increment — no alerting, no operator notification, no fallback.
> 2. **Config hot-reload race condition** (`src/plugins/logging/plugin-lifecycle.ts:76-123`): Between `resetLoggingPluginState()` (which closes sinks) and `createChannelRuntime()` (which creates new ones), incoming requests find empty runtimes and silently drop events.
> 3. **No circuit breaker** (`src/plugins/logging/http-delivery-sink.ts:451-469`): The delivery system continuously retries failed destinations regardless of consecutive failure count. Health status is purely informational.
> 4. **Error in one sink cancels cleanup of others** (`src/plugins/logging/channel-runtime.ts:154-161`): `Promise.all()` means if HTTP delivery close throws, OTLP and sink cleanup never runs.
> 5. **API keys potentially leaked in error messages** (`src/plugins/logging/transport-auth.ts:298-309`, `src/plugins/logging/plugin-hooks.ts:91-100`): Auth resolution errors could contain raw credentials that get logged.
> 6. **Builtin masking regex ReDoS** (`src/plugins/logging/masking.ts:22-31`): Built-in patterns (email, phone, creditCard) are not validated for ReDoS the way custom patterns are, and could cause catastrophic backtracking.
> 7. **OTLP array depth unlimited** (`src/plugins/logging/otlp-serialization.ts:263-270`): Recursive `toAnyValue()` with no depth limit — deeply nested enrichment data causes stack overflow.
> 8. **Sampling drops slow 5xx errors** (`src/plugins/logging/sampling.ts:22-67`): A slow request returning 500 is subject only to slow-request sampling rate. If that rate is 10%, 90% of critical slow errors are silently dropped.
> 9. **Logger flush not awaited on shutdown** (`src/plugins/logging/channel-runtime.ts:155`): `runtime.logger?.flush()` may be async but is not awaited.

### 15.76 Logging Delivery Reliability and Safety Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P86-T1 | Circuit breaker and spillover alerting | P79-T3 | (1) Implement a circuit breaker for HTTP and OTLP delivery sinks: after N consecutive failures (configurable, default 10), stop attempting delivery for a configurable backoff period and report `circuitOpen` health status. Resume on half-open probe success. (2) When spillover capacity is exceeded and events are dropped, emit an SSE operator notification and set a `droppedEvents` counter visible in the admin runtime state. (3) Document circuit breaker configuration in `docs/FAILURE_MODES.md`. | Add focused regressions for circuit breaker open/close/half-open transitions, spillover drop visibility. `npm run lint`, `npm run build`, `npm test`. |
| P86-T2 | Config hot-reload atomicity and sink cleanup safety | P86-T1 | (1) Add a read-write lock or swap-on-ready pattern to `initializeLoggingPluginState` so in-flight requests continue using the old runtime until the new one is fully initialized. (2) Change `closeChannelRuntime` to use `Promise.allSettled()` instead of `Promise.all()` so a failure in one sink does not prevent others from closing. (3) Await `logger.flush()` before proceeding with sink closure. | Add focused regression: send requests during config reload and verify no events are lost. Verify all sinks close even when one throws. `npm run lint`, `npm run build`, `npm test`. |
| P86-T3 | Credential sanitization and ReDoS hardening | P86-T2 | (1) Sanitize all error messages from transport-auth resolution to redact credential values before logging or storing in `lastError`. (2) Validate builtin masking regex patterns against `safe-regex` at module load time and replace any vulnerable patterns with safe alternatives. (3) Add a depth limit (default 32) to `toAnyValue()` in OTLP serialization — truncate deeper nesting to `"[depth limit exceeded]"`. | `npm run lint`, `npm run build`, `npm test`. |
| P86-T4 | Sampling correctness and shutdown flush | P86-T3 | (1) Fix sampling so slow requests that are also errors (status >= 400) are evaluated against BOTH slow-request rate and error rate, using the higher of the two. A slow 500 must never be silently dropped if the error rate would have captured it. (2) Ensure `closeChannelRuntime` awaits `logger.flush()`. (3) Make the shutdown flush timeout configurable (default 5s, current hardcoded 2s) so large batches have time to drain. | Add focused regression: verify slow 5xx is captured when error rate is 1.0 but slow rate is 0.0. `npm run lint`, `npm run build`, `npm test`. |
| P86-T5 | Spillover lock timeout, HTTP sink atomicity, and inspector bounds | P86-T4 | (1) Add a configurable timeout (default 30s) to the spillover operation chain lock in `src/plugins/logging/delivery-spillover.ts:437-450` — currently if a lock holder hangs, the entire spillover subsystem deadlocks indefinitely. (2) Protect concurrent state mutations in the HTTP delivery sink (`src/plugins/logging/http-delivery-sink.ts:624-872`) — `pause()`/`resume()`/`flush()` can execute concurrently and corrupt the internal `paused`/`flushing` flags. Use a state machine or mutex. (3) Fix the `flushPromise` TOCTOU race in `http-delivery-sink.ts:605-622` where two flushes can start simultaneously. (4) Guard `seq` and `totalCaptured` counters in `src/plugins/logging/event-inspector.ts:130-194` against integer overflow after extended operation (use modular arithmetic or BigInt). (5) Add a configurable max query result limit (default 1000) to the event inspector to prevent memory exhaustion from unbounded queries (`event-inspector.ts:161-170`). (6) Add retry logic with backoff to `ackBatch` in the spillover subsystem (`http-delivery-sink.ts:643-651`) — currently a failed ack causes infinite replays. | `npm run lint`, `npm run build`, `npm test`. |

---

## SSRF and Input Validation Hardening (P87)

<!-- Changed 2026-04-03: seeded P87 after code audit identified SSRF vectors and missing input validation across proxy target resolution, transport URL configuration, and X-Forwarded-For header processing. -->

> The proxy and delivery systems accept URLs from configuration and plugins without validating against internal network access. A misconfigured or malicious transport destination can reach cloud metadata endpoints (`169.254.169.254`), internal services, or localhost. Additionally, `X-Forwarded-For` parsing trusts arbitrary header values without IP format validation, enabling log poisoning and rule bypass.

### 15.77 SSRF and Input Validation Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P87-T1 | Block SSRF in proxy and delivery transport URLs | P79-T3 | (1) Add a shared URL validation utility that rejects URLs pointing to private IP ranges (RFC 1918), link-local (169.254.x.x), loopback (127.0.0.0/8, ::1), and cloud metadata endpoints. (2) Apply this validation in `src/core/proxy.ts` `parseTargetUrl()`, `src/plugins/logging/transport-security.ts` URL validation, and `src/plugins/logging/http-delivery-sink.ts` destination URL resolution. (3) Make the blocklist configurable with an explicit opt-out for legitimate internal destinations (`allowInternalTargets: true`). | Add focused regressions: verify 169.254.169.254, 127.0.0.1, 10.0.0.0/8 URLs are rejected by default. Verify opt-out works. `npm run lint`, `npm run build`, `npm test`. |
| P87-T2 | X-Forwarded-For IP validation and log poisoning prevention | P87-T1 | (1) Validate `X-Forwarded-For` candidate values against IP format (IPv4 or IPv6) before accepting them as `clientIp`. Non-IP values fall back to `remoteAddress`. (2) Document the `trustProxy` threat model in `docs/SECURITY_HARDENING.md`: what happens when an attacker controls the header, what the operator should configure. | Add focused regressions: verify non-IP XFF values are rejected, verify IPv6 XFF works. `npm run lint`, `npm run build`, `npm test`. |
| P87-T3 | Config file path traversal and proxy header injection hardening | P87-T2 | (1) Add path traversal validation to config file loading in `src/config/loader.ts:482,520`: `valueFile` references in secrets and TLS configs are passed to `fs.readFileSync` without checking for `..` or symlink-based escapes. Resolve the path and verify it stays within the expected config root. (2) Add similar validation for cert/key file paths imported via FluentBit interop (`src/config/interop/fluentbit.ts:453-456`). (3) Validate the proxy target `host` header in `src/core/proxy.ts:153` against CRLF injection — reject hosts containing `\r` or `\n` characters. (4) Add path traversal check for CLI config file path argument (`src/cli/commands/config.ts:49-77`). | `npm run lint`, `npm run build`, `npm test`. |

---

## React UI Robustness and Error Resilience (P88)

<!-- Changed 2026-04-03: seeded P88 after a thorough UI audit identified missing error boundaries, API client timeout gaps, unsafe property access, and SSE cleanup issues that would cause the operator UI to crash or hang under real-world conditions. -->

> The React operator UI has no error boundaries — a single component runtime error crashes the entire dashboard. The API client (`requestJson`) uses `fetch()` with no timeout or `AbortController`, meaning a hung backend causes the UI to freeze indefinitely. API response data is accessed without null checks, and query cache is never invalidated on auth failures.

### 15.78 React UI Robustness and Error Resilience

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P88-T1 | Error boundaries and fetch timeout/cancellation | P79-T3 | (1) Add React error boundary components at the route level in `app.tsx` so a crash in one page does not take down the entire UI — display a user-friendly error message with a retry action. (2) Add a configurable timeout (default 30s) to `requestJson` in `src/ui/react-app/src/lib/api.ts` using `AbortController`. (3) Cancel in-flight requests on component unmount for all mutation hooks. | Add focused regressions: verify error boundary catches render errors, verify timeout fires. `npm run lint`, `npm run build`, `npm test`. |
| P88-T2 | API response safety and SSE resilience | P88-T1 | (1) Add null-safe access patterns for all API response data in route pages — audit `dashboard-page.tsx`, `delivery-page.tsx`, `events-page.tsx`, `configuration-page.tsx`, and `simulator-page.tsx` for unsafe property access on potentially undefined nested fields. (2) Add query cache invalidation on 401/403 responses so stale authenticated data is not displayed after credential expiry. (3) Add a maximum SSE reconnection attempt limit (default 20) with exponential backoff before showing a "connection lost" banner. | `npm run lint`, `npm run build`, `npm test`. |
| P88-T3 | Destructive action confirmation, form validation, and event pagination | P88-T2 | (1) Add confirmation dialogs for all destructive operations: clear event inspector, rollback config, pause/resume delivery, delete rules, purge spillover. Currently only `learn-page.tsx` has `window.confirm()` — all other destructive actions execute immediately with no confirmation. (2) Add inline form validation with error display on all authoring forms (Setup, Outputs, Configuration, Rules) before submission — currently forms rely entirely on server-side validation. (3) Replace the hard-coded event limit of 120 in `events-page.tsx:426` (recentEventsQueryOptions) with a configurable limit and add a "Load more" button or infinite scroll so operators can review older traffic. | `npm run lint`, `npm run build`, `npm test`. |

---

## Dependency Security Patching (P94)

<!-- Changed 2026-04-03: seeded P94 after full codebase audit confirmed 4 active npm vulnerabilities (2 HIGH severity) that npm audit fix can resolve immediately. P82-T4 covers SBOM documentation for enterprise buyers; P94 covers actually patching the live vulnerabilities. P94 can run in parallel with any UI work since it has no code dependencies on UI tasks. -->

> `npm audit` confirms 4 active vulnerabilities: **path-to-regexp** (HIGH: ReDoS via sequential optional groups and multiple wildcards, GHSA-27v5-c462-wpq7 + GHSA-j3q9-mxjg-w52f), **lodash** (HIGH: code injection via `_.template` + prototype pollution via `_.unset`, GHSA-r5fr-rjxr-66jc + GHSA-f23m-r3pf-42rh), **fastify** (MODERATE: request.protocol/host spoofable via X-Forwarded-Proto/Host headers from untrusted connections, GHSA-444r-cwp2-x5xf), **brace-expansion** (MODERATE: zero-step sequence causes process hang and memory exhaustion, GHSA-f886-m6hf-6m8v). All 4 are fixable via `npm audit fix` without breaking changes.

### 15.79 Dependency Security Patching

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P94-T1 | Patch critical npm dependency vulnerabilities | — | Run `npm audit fix` to patch all 4 active vulnerabilities. Verify `npm audit` reports 0 high/critical findings after the fix. Confirm full test suite passes with no regressions introduced by version bumps. If any fix introduces a breaking change, resolve it before marking done. | `npm audit`, `npm run lint`, `npm run build`, `npm test`. |
| P94-T2 | Add npm audit gate to CI/build pipeline | P94-T1 | Add `npm audit --audit-level=high` as a step in the build pipeline (package.json `pretest` or `prebuild` script, or CI YAML). Document the policy in SECURITY.md with instructions for how to handle fixable vs. accepted vulnerabilities. | Verify the audit script is invoked automatically during `npm test` or `npm run build`. |

---

## Code Quality and Maintainability Hardening (P95)

<!-- Changed 2026-04-03: seeded P95 after full codebase audit identified a rules-engine ReDoS gap distinct from the masking ReDoS in P86-T3, a codebase-wide unsafe type cast pattern broader than the single location in P85-T4, and 5 files exceeding 1,000 LOC that increase maintenance risk. All three issues are absent from existing phases P81–P94. -->

> The rules engine at `src/rules/matchers.ts:44` compiles user-supplied glob patterns to `new RegExp()` without ReDoS validation — unlike masking which uses `safe-regex2`. The same `as unknown as T` double-cast pattern that P85-T4 addresses in `src/admin/services/events.ts` also exists in at least 5 other locations across the codebase. Five files exceed 1,000 LOC with high cyclomatic complexity, increasing the risk of maintenance errors and making automated testing harder.

### 15.80 Code Quality and Maintainability Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P95-T1 | Rules engine ReDoS validation and regex caching | P79-T3 | (1) Add `safe-regex2` validation at `src/rules/matchers.ts:44` before calling `new RegExp()` — throw a descriptive error if the compiled glob pattern is unsafe, matching the pattern already used in `src/plugins/logging/masking.ts:88`. (2) Cache compiled regex instances per pattern string so each unique glob pattern is compiled exactly once and reused across requests; invalidate the cache on rule configuration change. | Add focused regressions: verify unsafe glob patterns are rejected at rule compile time, verify regex cache hit/miss rates. `npm run lint`, `npm run build`, `npm test`. |
| P95-T2 | Codebase-wide unsafe `as unknown as T` type cast audit | P85-T4 | (1) Audit and replace **all 37 remaining** `as unknown as T` double casts outside of `src/admin/services/events.ts` (which P85-T4 covers). Confirmed locations: `src/ui/react-app/src/lib/runtime.ts` (3), `src/ui/react-app/src/routes/configuration-page.tsx` (3), `src/ui/react-app/src/routes/setup-page.tsx` (1), `src/plugins/logging/simulation.ts` (4), `src/plugins/logging/config-resolution.ts` (4), `src/plugins/logging/runtime-state.ts` (6), `src/plugins/logging/preflight.ts` (2), `src/plugins/logging/sinks.ts` (2), `src/plugins/logging/spillover-operations.ts` (1), `src/plugins/logging/plugin-runtime-controls.ts` (2), `src/cli/quick-start.ts` (1), `src/admin/services/rules.ts` (1). (2) Replace each with a proper type guard, discriminated union, or schema-validated assertion. No `as unknown as` casts should exist anywhere in the codebase after this task. | `npm run lint`, `npm run build`, `npm test`. |
| P95-T3 | Large file decomposition | P95-T2 | Decompose the 5 files exceeding 1,000 LOC: (1) `src/plugins/logging/preflight.ts` (1,367 LOC) — extract logical check groups into focused sub-modules. (2) `src/plugins/logging/simulation.ts` (1,317 LOC) — extract event transformation and rendering into sub-modules. (3) `src/plugins/logging/config-resolution.ts` (1,171 LOC) — extract per-transport resolution branches. (4) `src/ui/react-app/src/routes/setup-page.tsx` (1,693 LOC) — extract wizard steps into sub-components. (5) `src/ui/react-app/src/routes/configuration-page.tsx` (1,078 LOC) — extract editor and preview panels. Target: no file exceeds 600 LOC after decomposition. | `npm run lint`, `npm run build`, `npm test`. No behavioral changes — decomposition only. |

---

## Developer Tooling and Lint Hardening (P96)

<!-- Changed 2026-04-03: seeded P96 after full codebase audit found ESLint is missing React hooks rules (exhaustive-deps catches real bugs), jsx-a11y rules (accessibility linting not configured anywhere), and that the CLI uses 50+ console.log calls despite pino already being a dependency — inconsistent with the product's identity as an observability tool. Neither gap appears in P81–P95. -->

> `eslint.config.js` is bare-minimum: only `eslint.configs.recommended` + `tseslint.configs.recommended`. Critical missing rules include `react-hooks/exhaustive-deps` (catches missing useEffect dependencies, a common source of real bugs), `react-hooks/rules-of-hooks`, and `jsx-a11y/*` accessibility rules. The CLI (`src/cli/commands/`) has 50+ `console.log` calls — for an enterprise observability product, the CLI's own output should use structured logging; `pino` is already a project dependency.

### 15.81 Developer Tooling and Lint Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P96-T1 | ESLint rule expansion for React, accessibility, and hooks | P88-T2 | (1) Add `eslint-plugin-react-hooks` to `eslint.config.js` with `react-hooks/recommended` rules, including `exhaustive-deps` set to `error`. (2) Add `eslint-plugin-jsx-a11y` with `jsx-a11y/recommended` rules. (3) Fix all new lint violations surfaced by the added rules — do not suppress with `eslint-disable` unless there is a documented reason. | `npm run lint` must pass with zero errors/warnings after fixes. `npm run build`, `npm test`. |
| P96-T2 | CLI structured logging migration | P96-T1 | Replace **all 100** `console.log` / `console.error` calls across **all 4 CLI command files**: `src/cli/commands/plugins.ts` (47 calls), `src/cli/commands/start.ts` (38 calls), `src/cli/commands/config.ts` (8 calls), and `src/cli/commands/status.ts` (7 calls) with a pino logger instance configured for human-friendly terminal output (using `pino-pretty` in TTY contexts, plain JSON otherwise). The original task description only mentioned plugins.ts and config.ts — start.ts and status.ts were missed. The CLI logger must not interfere with the admin server's pino instance. Also add bounds validation on the CLI `--port` option (`src/cli/commands/start.ts:29-31`) — currently accepts any value including negatives, zero, and values above 65535. | `npm run lint`, `npm run build`, `npm test`. Manually verify CLI output is still readable in a terminal. Verify invalid port values are rejected with a descriptive error. |

---

## Performance Optimization (P97)

<!-- Changed 2026-04-03: seeded P97 after code audit found policy/config resolution runs synchronously on every proxied request with no caching (the config change invalidation signal already exists via SSE), and that src/redis/ is an empty directory from when PlugCore had Redis-backed dynamic config. Both gaps are absent from P81–P96. -->

> Config policy resolution computes rule → policy mappings on each proxied HTTP request. Since the rule set only changes when the operator saves a new config, the computed mappings can be cached with simple invalidation on config change. The `src/redis/` directory is an empty artifact from when PlugCore had Redis-backed dynamic config — it should be removed to avoid confusion.

### 15.82 Performance Optimization

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P97-T1 | Policy resolution caching with config-change invalidation | P86-T2 | Add an LRU cache for compiled rule-to-policy mappings in the policy resolution hot path. Cache key: config version hash or rule set hash. Invalidate on config change events (which already emit via SSE and trigger runtime reload). Target: repeated requests with the same rule context should hit the cache after the first evaluation. | Add a benchmark test confirming cache hit rate >95% under steady-state traffic with no config changes. `npm run lint`, `npm run build`, `npm test`. |
| P97-T2 | Remove stale src/redis/ references | — | The `src/redis/` directory was already deleted during the 2026-04-03 codebase audit. Remaining work: grep for all references to `src/redis`, `redis/`, or `RedisConfig` across `src/`, `tests/`, `docs/`, `config/`, and `AGENTS.md` and remove any beyond the P97-T2 task description itself. Update Section 7 of this document to remove the `[redis/]` legacy note. | `npm run lint`, `npm run build`, `npm test`. Confirm no stale references remain. |
| P97-T3 | Proxy, plugin, and rule engine benchmarking suite | P97-T1 | The `benchmarks/` directory contains only a diagnostic utility and runner shell — **zero actual benchmarks exist**. Add benchmarks for: (1) proxy forwarding throughput (requests/second at various body sizes), (2) plugin pipeline execution time (single plugin, multi-plugin), (3) request body buffering performance, (4) rule engine matching latency with 10/100/500 rules, (5) response time percentiles (p50/p95/p99) under sustained load. Use the existing `benchmarks/run.ts` harness. Document baseline numbers in `benchmarks/README.md`. | Run benchmarks successfully. Results must include req/s, p50/p95/p99 latency, and memory usage. |

---

## Frontend Polish for Enterprise UX (P98)

<!-- Changed 2026-04-03: seeded P98 after full codebase audit found: no dark mode CSS (enterprise teams frequently work in dark mode; absence signals immaturity), no loading skeleton placeholders (pages show blank state during fetch), and inconsistent API error shapes with no request ID propagation (operators cannot correlate UI failures to server logs). These gaps are absent from P81–P97. P81-T2 covers error serialization safety (preventing stack trace leaks); P98-T3 covers error shape standardization and request ID propagation, which are independent concerns. -->

> The operator UI only supports light mode; there is no `@media (prefers-color-scheme: dark)` CSS. During data fetches, pages show blank state instead of skeleton placeholders, causing layout shift and a perception of slowness. Admin API error responses have inconsistent shapes with no error codes or request IDs, making it hard for operators to correlate UI failures to server-side log entries.

### 15.83 Frontend Polish for Enterprise UX

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P98-T1 | Dark mode support | P119-T2 | After P123, `styles.css` contains only `:root` token variables — dark mode is implemented using Tailwind's `dark:` class-based strategy, not CSS media query overrides. (1) Configure Tailwind `darkMode: 'class'` in `components.json`/tailwind config. (2) Add `dark:` variant classes to all shadcn/ui components and page templates. (3) Add a manual theme toggle in the shell that sets the `dark` class on `<html>` and persists preference to `localStorage`. (4) Verify all 15 operator routes pass WCAG AA contrast in dark mode. | Manual dark mode browser review of all 15 routes. `npm run lint`, `npm run build`, `npm test`. |
| P98-T2 | Loading skeletons and progressive loading UX | P98-T1 | Add shadcn `skeleton` component for the 5 highest-traffic pages: Dashboard, Channels, Delivery, Metrics, and Events Inspector. Skeletons should match the layout shape of the loaded content to prevent layout shift. Use shadcn `skeleton` (Tailwind animate-pulse) — do not use `styles.css` animation primitives (those are removed by P123). | `npm run lint`, `npm run build`, `npm test`. Manually verify skeleton renders during simulated slow network. |
| P98-T3 | API error standardization and request ID propagation | P81-T2 | (1) Standardize all admin API error responses to a consistent shape: `{ error: { code: string, message: string, requestId: string } }`. (2) Include the existing `request.id` (UUID assigned at request entry in `src/core/server.ts`) in all error responses so operators can correlate UI failures to server log entries. (3) Define an enum of machine-readable error codes (e.g., `VALIDATION_ERROR`, `NOT_FOUND`, `INTERNAL_ERROR`, `RATE_LIMITED`) — P81-T2 prevents stack trace leaks; this task standardizes the positive shape. | Update OpenAPI spec in `openapi/admin-api.yaml` with the standardized error schema. `npm run lint`, `npm run build`, `npm test`. |
| P98-T4 | Code/config syntax highlighting in operator UI | P98-T3 | The `CodeBlock` component in `src/ui/react-app/src/components/ui.tsx:232-244` renders code with a `data-language` attribute but **no syntax highlighting library** — all JSON, YAML, and config blocks render as plain monospace text. Add a lightweight syntax highlighting library (e.g., `highlight.js` or `shiki` with tree-shaking) for JSON, YAML, and shell/bash blocks. Apply to CodeBlock, config preview, config history diff, event inspector detail, and payload simulator output. | `npm run lint`, `npm run build`, `npm test`. Verify JSON/YAML blocks render with colored syntax. |

---

## Observability Metrics and Monitoring Foundation (P107)

<!-- Changed 2026-04-03: seeded P107 after comprehensive codebase audit found the proxy, plugin pipeline, and error handling paths emit zero exportable metrics — all timing data stays in per-request PlugContext objects that are garbage-collected without aggregation. For an enterprise observability product, the product itself has no observability. -->

> The core proxy and plugin pipeline track per-request timing in `ctx.timing.pluginDurations` but never aggregate or export this data. There are no request/response body size histograms, no error category breakdowns, and no plugin execution metrics visible to operators. For a product that sells observability, this is a credibility gap.

### 15.84 Observability Metrics and Monitoring Foundation

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P107-T1 | Request/response metrics aggregation and export | P85-T5 | (1) Add aggregated proxy metrics: request rate, response time histogram (p50/p95/p99), request/response body size histogram, error rate by category (timeout, connection refused, upstream 5xx, client abort). (2) Expose these metrics via the existing admin API `/metrics` endpoint and SSE channel. (3) Add plugin pipeline metrics: per-plugin hook execution time, per-plugin error rate, hook timeout rate. (4) All metrics should be available to the operator UI metrics page. | `npm run lint`, `npm run build`, `npm test`. Verify metrics are populated after proxy traffic. |
| P107-T2 | Config validation and rule engine metrics | P107-T1 | (1) Add config loading metrics: load time, validation error count, interop conversion success/failure. (2) Add rule engine metrics: rules evaluated per request, evaluation latency, cache hit rate (after P97-T1 ships). (3) Add config change event metrics: changes per hour, rollback count. | `npm run lint`, `npm run build`, `npm test`. |

---

## Deployment Manifest and Build Hardening (P108)

<!-- Changed 2026-04-03: seeded P108 after codebase audit found Kubernetes manifests lack network policies, pod disruption budgets, and resource tuning guidance; the Vite build produces a single 571KB chunk with no code splitting; and the Docker build has no multi-stage optimization or non-root user. -->

> The `deploy/kubernetes-sidecar.yaml` manifest has aggressive resource limits (32Mi/64Mi for the app, 128Mi/512Mi for the sidecar) with no load-testing justification, no network policies, no pod disruption budgets, and no affinity rules. The Vite build emits a single 571KB JS chunk — far above the recommended 500KB threshold — with no dynamic imports or code splitting. The Dockerfile uses a single-stage build.

### 15.85 Deployment Manifest and Build Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P108-T1 | Kubernetes manifest hardening | — | (1) Add a NetworkPolicy to `deploy/kubernetes-sidecar.yaml` restricting ingress to the proxy port and admin port only. (2) Add a PodDisruptionBudget for the sidecar deployment. (3) Add resource tuning guidance as comments in the manifest (explain when to increase limits, what to monitor). (4) Add pod anti-affinity to spread sidecar replicas across nodes. (5) Add a `RESOURCE_TUNING.md` doc section in `docs/SRE_RUNBOOKS.md`. | `kubectl apply --dry-run=client` passes. `npm run lint`. |
| P108-T2 | Vite code splitting and Docker multi-stage build | P108-T1 | (1) Add dynamic `import()` for route-level code splitting in `src/ui/react-app/src/app.tsx` — each route page should be a lazy-loaded chunk. Target: no single chunk exceeds 200KB gzipped. The current single chunk is 571KB (161KB gzipped). (2) Update the Dockerfile to use multi-stage build: build stage (Node.js + npm), production stage (Node.js slim, non-root user, HEALTHCHECK instruction, minimal layers). (3) Add `.dockerignore` entries for `tests/`, `benchmarks/`, `docs/`, `review/`, `.playwright-cli/`, `output/`. | `npm run build` produces multiple route-level chunks. `docker build` succeeds. `npm run lint`, `npm run build`, `npm test`. |

---

## Config Validation and Input Safety Hardening (P109)

<!-- Changed 2026-04-03: seeded P109 after comprehensive config/CLI audit found missing range validation on numeric config values, missing API key format validation, env var number parsing edge cases, CLI URL validation gaps, and CLI API client TLS verification disabled. These are distinct from P87 (which covers SSRF and XFF) and P95 (which covers ReDoS and type casts). -->

> Config loading accepts port numbers outside 1-65535, negative timeouts, zero body byte limits, and API keys of any length/format without validation. Environment variable number parsing via `parseInt`/`parseFloat` can produce `NaN` or `Infinity` without detection. The CLI API client (`src/cli/api-client.ts`) makes HTTP requests with no TLS certificate verification — a MITM can intercept admin credentials. CLI arguments for URLs and file paths are not validated before use.

### 15.86 Config Validation and Input Safety Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P109-T1 | Numeric range validation and API key format checks | P79-T3 | (1) Add range validation in `src/config/loader.ts:365-378` for all numeric config values: port (1-65535), timeouts (>0, ≤300000ms), maxRequestBodyBytes (>0, ≤100MB), maxResponseCaptureBytes (>0, ≤100MB). Reject invalid values with descriptive errors. (2) Validate parsed numbers from env vars (`src/config/loader.ts:105-111`) — reject `NaN`, `Infinity`, and negative values. (3) Add minimum length validation (≥16 chars) for admin API keys to prevent trivially weak secrets. (4) Add these validations to the JSON Schema in `config/schema/config.schema.json` where possible. | `npm run lint`, `npm run build`, `npm test`. Verify invalid values produce clear error messages. |
| P109-T2 | CLI API client TLS verification and URL validation | P109-T1 | (1) Enable TLS certificate verification in `src/cli/api-client.ts:4-88` by default — add a `--insecure` flag for explicit opt-out with a warning. Currently the CLI trusts all certificates, enabling MITM interception of admin credentials. (2) Validate CLI `--target` URL format before use — reject non-HTTP(S) protocols, missing host. (3) Validate CLI `--admin-url` for the same. | `npm run lint`, `npm run build`, `npm test`. |

---

## Operational Doc Maintenance (P125)

<!-- Changed 2026-04-04: added after `docs/PROGRESS_TRACKER.md` reached 387KB and a manual dashboard recount proved the published total row had drifted from the actual phase-row totals. -->

> `docs/PROGRESS_TRACKER.md` exceeded the safe single-pass read size for coding agents, which caused a confirmed task-selection regression during the 2026-04-04 audit. The tracker also carried a stale total row (`266 total / 191 done`) that did not match the actual dashboard phase rows. This phase archives historical completed detail into `docs/PROGRESS_ARCHIVE.md`, keeps the active tracker under 100KB, and forces a manual recount of the dashboard totals so future agents can trust the roadmap again.

### 15.87 Operational Doc Maintenance

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P125-T1 | Archive completed task rows to PROGRESS_ARCHIVE.md | — | Create `docs/PROGRESS_ARCHIVE.md` and move historical completed/superseded phase detail plus older tracker history out of `docs/PROGRESS_TRACKER.md` while preserving the status dashboard, active/pending task rows, recent tracker guidance, and current next-task pointer in the main tracker. Update `AGENTS.md` so the startup read order includes `docs/PROGRESS_ARCHIVE.md` for historical context. `docs/PROGRESS_TRACKER.md` must end below 100KB. | `wc -c docs/PROGRESS_TRACKER.md` confirms the file is below 100KB. Manual diff review confirms archived phase detail now lives in `docs/PROGRESS_ARCHIVE.md` and active/pending task rows remain in the main tracker. |
| P125-T2 | Validate tracker header count totals | P125-T1 | Manually recount all phase rows in the Status Dashboard and update the tracker header/total row so the published counts match exactly. Correct the stale totals if needed. Add a maintenance note to `AGENTS.md` requiring any agent who notices a tracker count mismatch to flag it before selecting work. | Manual dashboard recount matches the tracker header and total row exactly. Review `AGENTS.md` to confirm the count-mismatch escalation note is present. |

---

## 16. Backend + UI Architecture Direction

<!-- Changed 2026-03-29: Enterprise architecture and React pivot -->
<!-- Changed 2026-03-29: P68 shipped the full React page migration, legacy renderer removal, and /ui-legacy compatibility alias -->
<!-- Changed 2026-04-03: P80 seeded — UI Design Maturity and Premium Polish phase targeting enterprise-grade visual quality on the same React/OpenAPI/Fastify stack -->
<!-- Changed 2026-04-03: P85-P88 seeded from comprehensive code audit covering concurrency bugs, delivery reliability gaps, SSRF vectors, and UI robustness issues -->
<!-- Changed 2026-04-03: P94-P98 seeded from full codebase audit covering active npm vulnerabilities, rules engine ReDoS gap, unsafe type casts, large file decomposition, ESLint gaps, CLI logging, policy resolution caching, empty artifact cleanup, dark mode, loading skeletons, and API error standardization -->
<!-- Changed 2026-04-03: P89-P92 seeded after live browser review of P80-T1/T2/T3 confirmed CSS-level polish did not fix deeper layout architecture, information density, typographic grid, and spatial composition problems -->
<!-- Changed 2026-04-03: P80-T4 completed across Capabilities, Recipes, Learn, and the shell; P80 is now complete and P89 is the active deep-layout follow-up phase. -->
<!-- Changed 2026-04-03: P90-T1 completed by enforcing the shared four-level typography scale across all routes and shell chrome; P90 remains active with alignment-grid enforcement in P90-T2 next. -->
<!-- Changed 2026-04-03: P90-T2 completed by enforcing one shared shell/content inset grid across all routes and shell chrome; P90 is now complete and P91 is the active deep-layout follow-up phase. -->
<!-- Changed 2026-04-03: P91-T2 completed by progressively disclosing secondary content across the operator UI; P91 is now complete and P92 is the active deep-layout follow-up phase. -->
<!-- Changed 2026-04-03: P92-T1 completed by normalizing spacing across the shell plus all 15 routes, validating D8 with Playwright CLI before/after screenshots and a stylesheet-level spacing guardrail; P92 remains active with P92-T2 next. -->

See `docs/UI_BACKEND_ARCHITECTURE.md` for the complete V2 architecture analysis, recommended direction, migration approach, risks, rationale, enterprise design quality standards (Section 11), and reusable agent prompt block.

This section exists as a cross-reference. The architecture document is the source of truth for all backend+UI architecture decisions. The V1 migration (P59–P63) is complete and delivered the service layer, SSE, and initial UI improvements. The V2 migration (P64–P69) is now complete: P64–P68 delivered the OpenAPI contracts, admin security, strict backend decoupling, and full React/Vite SPA pivot, and P69 added the shipped enterprise-operability docs in `docs/SRE_RUNBOOKS.md`, `docs/FAILURE_MODES.md`, `docs/DATA_PRIVACY_AND_RETENTION.md`, and `docs/SECURITY_HARDENING.md`. The post-P50 refinement phases `P70–P75` stay on that shipped architecture and focus on UI correctness, visual simplification, workflow redesign, and interaction polish. `P76–P77` carry forward the remaining review-derived docs, validation-stability, runtime-truth, and performance follow-up work. `P78–P79` address the confirmed lifecycle, modularity, testability, and browser-regression gaps. `P80` and `P89–P92` are historically complete on the same React/Vite/OpenAPI/Fastify foundation, but the `P99` enterprise UI recovery audit concluded they were not sufficient to close the real enterprise-quality gap. `P100–P106` materially improved the product but the 2026-04-04 re-audit concluded they did not certify it as enterprise-grade; `P106-T2`'s certification is invalidated and `P100–P106` are reclassified as partial success. **The active UI path is now `P110–P119`** (Recovery II): truth reset, shell/nav recovery, typography replacement, page-template/container reset, dashboard rebuild, runtime ops recovery, guided workflow recovery, policy library/config-review recovery, discovery/catalog/help recovery, and final certification with measurable R1–R8 criteria. `P94` and `P108` can run in parallel (no UI dependencies). After `P119`, `P81–P84` continue with enterprise-hardening: admin auth + UI integration (P81, complete), enterprise security posture and IAM (P82), documentation consistency (P83), and test coverage expansion (P84). `P85–P88` address critical code-level issues: concurrency bugs and memory leaks (P85), delivery reliability gaps (P86), SSRF and input validation (P87), and React UI error resilience (P88).
