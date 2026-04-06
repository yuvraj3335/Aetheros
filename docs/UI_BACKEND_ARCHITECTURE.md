# Backend + UI Architecture Direction

<!-- Changed 2026-03-29: Enterprise architecture and React pivot -->
<!-- Changed 2026-03-29: P64 shipped with the canonical OpenAPI contract, generated types, Fastify validation, and /api-docs Swagger UI -->
<!-- Changed 2026-03-29: P65 shipped with admin API authentication, optional mTLS, and authenticated audit-trail identity -->
<!-- Changed 2026-03-29: P66 shipped with admin-facing plugin interfaces, a registry adapter boundary, and mock-based service tests -->
<!-- Changed 2026-03-29: P67 shipped with the Vite/React toolchain, Fastify static asset serving, and the /ui versus /ui-legacy split -->
<!-- Changed 2026-03-29: P68 shipped with all operator routes on React, /ui-legacy as a compatibility alias, and the legacy renderer removed -->
<!-- Changed 2026-03-29: P69 shipped the enterprise-operability documentation set and completed the V2 migration -->
<!-- Changed 2026-03-30: post-V2 operator experience refinement phases P70-P75 were added as product-layer UI work on the same architecture, not as another framework migration -->
<!-- Changed 2026-03-30: refined the post-V2 UI phases after a live browser audit of every top-level route and the setup flow, splitting redesign work by shell, dashboard, runtime, workflow-authoring, discovery, polish, and guardrails -->
<!-- Changed 2026-03-30: promoted the remaining unfinished review-tracker carry-forward work into seeded P76-P77 tasks for docs/product truth, validation stability, runtime truth, and delivery/perf follow-through -->
<!-- Changed 2026-03-30: added post-review P78-P79 hardening phases after a direct code audit confirmed remaining shutdown, modularity, test-megafile, and browser-E2E gaps -->
<!-- Changed 2026-03-30: P71 shipped the operator-UI trust/state hardening pass; P72 is now the next product-layer refinement phase on the same React/OpenAPI stack -->
<!-- Changed 2026-03-30: P72 shipped the calmer shared visual-system reset; P73 is now the next product-layer refinement phase on the same React/OpenAPI stack -->
<!-- Changed 2026-03-30: P73-T1 shipped the shell/navigation/page-header density reset; P73-T2 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-30: P73-T2 shipped the dashboard/first-run flattening pass; P73-T3 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-30: P73-T3 shipped the runtime analytics redesign pass; P74-T1 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P74-T1 shipped the setup/output workflow simplification pass; P74-T2 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P74-T2 shipped the configuration authoring simplification pass; P74-T3 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P74-T3 shipped the discovery/knowledge-surface alignment pass; P75-T1 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P75-T1 shipped the interaction polish/responsive hardening pass; P75-T2 is now the next product-layer refinement task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P75-T2 shipped the visual regression guardrails/doc refresh pass; P75 is now complete and P76 is the next follow-through phase on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P76-T1 shipped the product-truth docs/review-inventory reconciliation; P76-T2 is now the next review follow-through task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P76-T2 completed after the previously failing focused suites plus full lint/build/test passed cleanly; P77 is now the next queued follow-through phase on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P77-T1 shipped the logging runtime-truth follow-through; request-scoped logging overrides now stay within the existing compiled runtime topology, runtime health/OpenAPI/CLI surfaces report bounded request-path blocking truth, and P77-T2 is now the next queued follow-through task on the same React/OpenAPI stack -->
<!-- Changed 2026-03-31: P77-T2 completed the OTLP delivery hot-path sizing follow-through; OTLP entries are now prepared once for queue sizing and batch assembly, and the shared-backpressure evaluation concluded the existing channel-level deliveryHealth summary remains the supported cross-transport pressure signal because HTTP/OTLP bounded-block waits already overlap within a channel. -->
<!-- Changed 2026-03-31: P78 completed after extracting the remaining logging-plugin lifecycle, hook orchestration, runtime-control, and helper glue into focused sibling modules; P79 is now the only queued post-review hardening phase on the same React/OpenAPI stack. -->
<!-- Changed 2026-03-31: P79-T1 completed by decomposing the admin API and logging plugin megasuites into focused helper-backed domain suites; P79 remains active on the same React/OpenAPI stack with browser E2E harness work next. -->
<!-- Changed 2026-03-31: P79-T2 completed by adding a first-class Playwright harness around the real Fastify-served React UI and in-process Aetheros/Admin stack; P79 remains active on the same React/OpenAPI stack with only P79-T3 next. -->
<!-- Changed 2026-03-31: P79-T3 completed by isolating Fastify app setup, admin bootstrap/service assembly, route composition, and shutdown orchestration out of src/admin/server.ts; P79 is now complete and all seeded roadmap work through P79 is done on the same React/OpenAPI stack. -->
<!-- Changed 2026-04-03: added Section 11 (UI Design Quality Standards and Direction) after user review confirmed functional completeness but persistent visual immaturity. P80 is now the active phase on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: completed P80-T2 across Dashboard and the runtime routes, and advanced the active P80 slice to P80-T3 without changing the shipped React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-03: completed P80-T3 across Setup, Outputs, Configuration, Reuse, and Processing, and advanced the active P80 slice to P80-T4 without changing the shipped React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-03: completed P80-T4 across Capabilities, Recipes, Learn, and the shell; P80 is now complete and P89 is the active deep-layout follow-up on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: completed P89-T3 across Capabilities, Recipes, Learn, Event Inspector, Payload Simulator, and the shell; P89 is now complete and P90 is the active deep-layout follow-up on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: seeded P93 (Information Architecture and Navigation Rationalization) after full codebase and screenshot walkthrough confirmed P89–P92 visual architecture work leaves IA problems intact: navigation labels require product knowledge, Learn page serves 4 competing tools causing cross-page tutorial duplication, and there is no clear user journey from install to first log delivery. P93 must complete before P81 (auth integration) because P93 renames routes. Added Section 11.9. -->
<!-- Changed 2026-04-03: completed P90-T2 across all 15 routes plus the shell by enforcing one shared shell/content inset grid; P90 is now complete and P91 is the active deep-layout follow-up on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: completed P91-T2 across the operator UI by progressively disclosing secondary content; P91 is now complete and P92 is the active deep-layout follow-up on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: completed P92-T1 across all 15 routes plus the shell by normalizing spacing onto the shared 8px scale, validating D8 with Playwright CLI before/after screenshots, and advancing the active P92 slice to P92-T2 on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: completed P92-T2 across all 15 routes plus the shell by consolidating calm edge-state primitives, refreshing the comprehensive Playwright CLI audit under output/playwright/p92-t2/, closing P92, and advancing the active deep-layout follow-up to P93-T1 on the same React/OpenAPI/Fastify stack. -->
<!-- Changed 2026-04-03: a full Playwright-based enterprise UI recovery audit (`docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`) concluded that the shipped P80–P92 work improved the product but did not close the real enterprise-quality gap. Persistent failures remain in shell IA, typography, container usage, page-template quality, dense-surface composition, and review/config framing. Seeded P99–P106 as the active pre-auth UI recovery programme and marked the narrower P93 plan as superseded. -->
<!-- Changed 2026-04-04: completed P100-T1 on the same React/OpenAPI/Fastify architecture by shipping a shared job-based navigation model, calmer sidebar grouping, and mobile drawer hierarchy reset; P100 remains active with P100-T2 next and no architecture-direction change beyond the shell-navigation implementation. -->
<!-- Changed 2026-04-04: completed P100-T2 on the same React/OpenAPI/Fastify architecture by calming the topbar, simplifying page-header hierarchy on the acceptance routes, and removing the boxed sticky header-action treatment; P100 remains active with P100-T3 next and no architecture-direction change beyond the shipped shell-chrome implementation. -->
<!-- Changed 2026-04-04: completed P100-T3 on the same React/OpenAPI/Fastify architecture by adding explicit cross-page handoffs and route-purpose framing across the first-run dashboard, setup success, event inspector, outputs, and the shell topbar; P100 is now complete and the active pre-auth recovery slice advances to P101-T1. -->
<!-- Changed 2026-04-04: completed P101-T1 on the same React/OpenAPI/Fastify architecture by bundling Public Sans + IBM Plex Mono, retuning the shared page-title/section/body/metadata hierarchy across Dashboard/Capabilities/Setup/Recipes/Learn/Configuration, and advancing the active pre-auth recovery slice to P101-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P101-T3 on the same React/OpenAPI/Fastify architecture by re-establishing shared support-rail, row-action, and form-label alignment across the audited routes, capturing before/after Playwright evidence under output/playwright/p101-t3/, and advancing the active pre-auth recovery slice to P102-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P102-T1 on the same React/OpenAPI/Fastify architecture by resetting shared container and border discipline across the audited operator routes, capturing before/after Playwright evidence under output/playwright/p102-t1/, and advancing the active pre-auth recovery slice to P102-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P102-T2 on the same React/OpenAPI/Fastify architecture by landing shared overview/operations/discovery/authoring/review page templates, tagging route/template parity at the shell level, capturing before/after Playwright evidence under output/playwright/p102-t2/, and advancing the active pre-auth recovery slice to P102-T3 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P102-T3 on the same React/OpenAPI/Fastify architecture by normalizing shared support-rail width/sticky behavior, secondary-rail disclosure density, and whitespace discipline across the audited template routes, capturing before/after Playwright evidence under output/playwright/p102-t3/, closing P102, and advancing the active pre-auth recovery slice to P103-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P103-T2 on the same React/OpenAPI/Fastify architecture by rebuilding Channels, Event Inspector, Delivery, Spillover, and Metrics around top-level ops strips, denser row-first workspaces, and calmer support rails, capturing before/after Playwright evidence under output/playwright/p103-t2/, and advancing the active pre-auth recovery slice to P103-T3 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P103-T3 on the same React/OpenAPI/Fastify architecture by rebuilding the Payload Simulator around one evidence-led evaluation surface, capturing before/after Playwright evidence under output/playwright/p103-t3/, closing P103, and advancing the active pre-auth recovery slice to P104-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P104-T1 on the same React/OpenAPI/Fastify architecture by redesigning Setup around a guided journey band, stronger per-step framing, and a calmer review-before-apply surface, capturing before/after Playwright evidence under output/playwright/p104-t1/, and advancing the active pre-auth recovery slice to P104-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P104-T2 on the same React/OpenAPI/Fastify architecture by rebuilding Outputs, Reuse, and Processing around one dominant authoring workspace plus calmer supporting library/preview surfaces, capturing before/after Playwright evidence under output/playwright/p104-t2/, and advancing the active pre-auth recovery slice to P104-T3 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P104-T3 on the same React/OpenAPI/Fastify architecture by rebuilding Configuration around a shared review template, dominant draft workspace, and quieter supporting history/import-export/rules evidence, capturing before/after Playwright evidence under output/playwright/p104-t3/, closing P104, and advancing the active pre-auth recovery slice to P105-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P105-T1 on the same React/OpenAPI/Fastify architecture by rebuilding Capabilities around a stronger category navigator, grouped workflow handoffs, and denser example-led rows, capturing before/after Playwright evidence under output/playwright/p105-t1/, and advancing the active pre-auth recovery slice to P105-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P105-T2 on the same React/OpenAPI/Fastify architecture by rebuilding Recipes around collection-led comparison, one dominant review workspace, and a subordinate guided-path companion, capturing before/after Playwright evidence under output/playwright/p105-t2/, and advancing the active pre-auth recovery slice to P105-T3 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P105-T3 on the same React/OpenAPI/Fastify architecture by rebuilding Learn around one question-first help desk plus one live API workspace, capturing before/after Playwright evidence under output/playwright/p105-t3/, closing P105, and advancing the active pre-auth recovery slice to P106-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P106-T1 on the same React/OpenAPI/Fastify architecture by refining the shared control, table, code/config, inline-status, dense-metadata, and support-rail token layer across the recovered UI, capturing representative before/after Playwright evidence under output/playwright/p106-t1/, and advancing the active pre-auth recovery slice to the final certification audit in P106-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P106-T2 on the same React/OpenAPI/Fastify architecture by running the final desktop/mobile certification audit across all operator routes and major states, capturing evidence plus a per-route report under output/playwright/p106-t2/, confirming no further UI code changes were required, closing P106, and advancing the active roadmap to P81-T1. -->
<!-- Changed 2026-04-04: completed P81-T1 on the same React/OpenAPI/Fastify architecture by adding browser-scoped admin auth entry/recovery flows in the React UI, explicit X-API-Key request attachment, fetch-based authenticated SSE handling when a key is present, auth-enabled browser harness coverage, and advancing the active hardening slice to P81-T2 without introducing cookies or server-side browser sessions. -->
<!-- Changed 2026-04-04: completed P81-T2 on the same React/OpenAPI/Fastify architecture by sanitizing uncaught admin errors to a generic 500 response, logging full server-side error context, preserving validation-error formatting, and advancing the active hardening slice to P81-T3 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P81-T3 on the same React/OpenAPI/Fastify architecture by adding default-enabled in-memory admin rate limiting plus configurable auth-failure throttling, documenting the new admin.rateLimit contract, and advancing the active hardening slice to P81-T4 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P81-T4 on the same React/OpenAPI/Fastify architecture by documenting the admin mTLS rejectUnauthorized=false trust model, adding focused unauthorized-peer rejection coverage, and advancing the active hardening slice to P81-T5 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P81-T5 on the same React/OpenAPI/Fastify architecture by adding explicit admin HTTP hardening (restrictive @fastify/cors handling, default security headers, and a configurable admin-owned body limit), documenting the new admin.http contract, and advancing the active hardening slice to P81-T6 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P81-T6 on the same React/OpenAPI/Fastify architecture by adding a dedicated admin auth audit logger for success, failure, and rate-limit events in src/admin/auth.ts, documenting the shipped audit stream, closing P81, and advancing the active hardening slice to P82-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P82-T1 on the same React/OpenAPI/Fastify architecture by adding a dedicated `admin.host` config contract that defaults the admin listener to `127.0.0.1`, preserving zero-config local flows while requiring explicit opt-in for remote admin exposure, and advancing the active hardening slice to P82-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P82-T2 on the same React/OpenAPI/Fastify architecture by adding admin/viewer API-key RBAC with default-admin compatibility, enforcing viewer `403` responses on mutating admin operations, and advancing the active hardening slice to P82-T3 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P82-T3 on the same React/OpenAPI/Fastify architecture by documenting the browser-auth CSRF threat model, capturing the boundary between Aetheros's explicit-header browser flow and upstream ambient browser auth, and advancing the active hardening slice to P82-T4 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P110-T1 by making the 2026-04-04 re-audit canonical in the architecture docs, reclassifying P100–P106 as partial success, invalidating P106-T2 certification, and advancing the active UI implementation slice to P111 without changing the shipped React/OpenAPI/Fastify architecture. -->
<!-- Changed 2026-04-04: completed P111-T1 on the same React/OpenAPI/Fastify architecture by reducing the desktop primary sidebar to 9 destinations, preserving the 6 secondary shell routes as contextual delivery/configuration subnavs and deep-link aliases, capturing Playwright evidence under output/playwright/p111-t1/, and advancing the active shell-recovery slice to P111-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P111-T2 on the same React/OpenAPI/Fastify architecture by compressing the shared shell into a single-line desktop topbar plus one-row contextual subnav, bringing contextual-route shell chrome within the 96px budget while preserving one-screen mobile drawer scanability, and advancing the active shell-recovery slice to P112-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P112-T1 on the same React/OpenAPI/Fastify architecture by bundling Geist Sans into the shipped operator UI, defining explicit page-title/section/body/meta/label/code roles across shared React surfaces, capturing representative desktop/mobile Playwright evidence under output/playwright/p112-t1/, and advancing the active typography/alignment slice to P112-T2 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P112-T2 on the same React/OpenAPI/Fastify architecture by tightening the shared support-rail width token to `20rem`, converting Channels to the shared dominant main/support grid, capturing full desktop/mobile Playwright evidence under output/playwright/p112-t2/, closing P112 with measured R3 evidence, and advancing the active typography/container follow-up to P113-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P113-T2 on the same React/OpenAPI/Fastify architecture by enforcing the desktop shell chrome budget at `95px` on contextual routes and `38–46px` on non-contextual routes, trimming duplicate above-fold summary copy across the audited authoring/discovery/support surfaces, capturing desktop/mobile Playwright evidence plus R2/R4 measurements under output/playwright/p113-t2/, closing P113, and advancing the active Recovery II follow-up to P114-T1 without changing route/data-flow architecture. -->
<!-- Changed 2026-04-04: completed P120-T1 on the same React/OpenAPI/Fastify architecture by wiring Tailwind CSS v4 into Vite, adding the shared `cn()` utility, and locking the coexistence-phase Tailwind imports to theme + utilities without preflight so the legacy UI stays visually unchanged until P123 removes the old class system. -->
<!-- Changed 2026-04-04: completed P120-T2 on the same React/OpenAPI/Fastify architecture by initializing the repo-level shadcn/ui registry for the nested Vite app, adding the first owned component batch under src/ui/react-app/src/components/ui/, closing P120, and advancing the active UI implementation slice to P121-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-04: completed P121-T1 on the same React/OpenAPI/Fastify architecture by migrating the shared primitive badge/button/input/select layer plus remaining discovery-route ghost-button controls onto owned shadcn wrappers, preserving stable route imports and select semantics, and advancing the active UI implementation slice to P121-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-04: completed P121-T2 on the same React/OpenAPI/Fastify architecture by adding the owned shadcn card/table/dialog/tabs primitives, migrating the shared Card/DataTable wrapper layer plus the admin-auth and simulator consumers, removing the shared primitive CSS blocks from styles.css, and advancing the active UI implementation slice to P122-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-04: completed P122-T1 on the same React/OpenAPI/Fastify architecture by migrating the shared shell topbar/sidebar onto Tailwind utilities, swapping the mobile drawer onto an owned shadcn sheet, preserving the 9-destination primary nav plus contextual deep-link model, removing shell CSS blocks from styles.css, and advancing the active UI implementation slice to P122-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-04: completed P122-T2 on the same React/OpenAPI/Fastify architecture by migrating the shared page-template/layout primitives onto Tailwind utilities, moving the support-rail cap to `max-w-[13rem]`, removing the shared page-template/page-layout CSS blocks from styles.css, and advancing the active UI implementation slice to P123-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P123-T2 on the same React/OpenAPI/Fastify architecture by stripping styles.css to Tailwind theme/preflight/utilities imports plus the shared :root token layer, moving document-level chrome into React/Tailwind, capturing 15-route desktop/mobile Playwright evidence under output/playwright/p123-t2/, and advancing the active UI implementation slice to P124-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P124-T1 on the same React/OpenAPI/Fastify architecture by re-auditing the migrated operator UI against R1–R8 plus the 2026-04-04 Section 9.2 diagnosis, flattening the migrated shadcn control/background treatment, restoring an intentional outline button variant, removing the duplicate Outputs empty-state CTA cluster, capturing full 15-route desktop/mobile before/after Playwright evidence under output/playwright/p124-t1-{before,after}/, and advancing the active UI implementation slice to P124-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P124-T2 on the same React/OpenAPI/Fastify architecture by finishing the post-migration aesthetic-alignment pass across the shared shell/templates, dashboard evidence framing, Learn workspace hierarchy, and button variant semantics, capturing full 15-route desktop/mobile before/after Playwright evidence under output/playwright/p124-t2-{before,after}/, and advancing the active UI implementation slice to P114-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P114-T1 on the same React/OpenAPI/Fastify architecture by rebuilding the dashboard into first-run/configured/live-evidence states with one dominant CTA when traffic is absent, one primary evidence block when traffic is present, and subordinate shortcut/posture/catalog disclosures; capturing the live Playwright baseline during implementation plus retaining final dashboard-state artifacts under output/playwright/p114-t1-after/; and advancing the active UI implementation slice to P115-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P115-T1 on the same React/OpenAPI/Fastify architecture by rebuilding Events around a dense evidence-first table plus selected-payload review surface, rebuilding Channels around one shared row-first comparison spine, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p115-t1-{before,after}/ with final R3 measurements (Events main 74.6% / rail 23.2%, Channels main 100%), and advancing the active UI implementation slice to P115-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P115-T2 on the same React/OpenAPI/Fastify architecture by rebuilding Delivery, Spillover, and Metrics around denser row-first runtime workspaces plus narrower utility rails, re-ordering Simulator to summary → run facts → evidence tabs with policy context moved into the rerun rail, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p115-t2-{before,after}/ with final desktop main/rail measurements of Delivery `75.0% / 23.2%`, Spillover `76.4% / 21.7%`, Metrics `76.4% / 21.7%`, and Simulator `74.7% / 23.6%`, and advancing the active UI implementation slice to P116-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P116-T1 on the same React/OpenAPI/Fastify architecture by collapsing Setup into one dominant authoring column, integrating partner-path framing plus current-step checklist/progress into the main workspace, moving review readiness framing ahead of raw JSON/YAML evidence with collapsed disclosures, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p116-t1-{before,after}/ with final R3 measurement of Setup main `100%` / rail `0%` and R6 evidence of zero raw code blocks above the fold at both target sizes, and advancing the active UI implementation slice to P116-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P116-T2 on the same React/OpenAPI/Fastify architecture by splitting Outputs into distinct empty, draft, and configured templates, removing the detached support rail so empty/configured states each keep one dominant CTA while draft stays authoring-first, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p116-t2-{before,after}/ with final R8 evidence of one dominant CTA per state and R3 measurement of Outputs main `100%` / rail `0%`, closing P116, and advancing the active UI implementation slice to P117-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P117-T1 on the same React/OpenAPI/Fastify architecture by removing the duplicated configuration lead/summary stack, keeping the JSON editor and revision note above the fold, tightening apply/validate/export controls into one connected decision rail, rebuilding config-history review into a summary-first preview with raw payload hidden behind disclosure, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p117-t1-{before,after}/ with final R4 measurement of duplicated above-fold summary blocks dropping from `2` to `0` and final R6 measurement of raw code blocks visible before summary dropping from `1` to `0`, and advancing the active UI implementation slice to P117-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P117-T2 on the same React/OpenAPI/Fastify architecture by rebuilding Reuse and Processing into library-first default states, moving draft/review/privacy panes behind explicit activation, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p117-t2-{before,after}/ with final default-state measurements of visible heavy edit/review panes dropping from Reuse `2` to `0` and Processing `3` to `0` while both routes keep main `100%` / rail `0%`, closing P117, and advancing the active UI implementation slice to P118-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P118-T1 on the same React/OpenAPI/Fastify architecture by rebuilding Capabilities into one category-led navigator plus one selected-area workspace, preserving `#category-*` and `#capability-*` deep links while removing the detached rail/documentation-table composition, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p118-t1-{before,after}/ with final R5 measurement of `4` above-the-fold modules at both target sizes, and advancing the active UI implementation slice to P118-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P118-T2 on the same React/OpenAPI/Fastify architecture by rebuilding Recipes into one compare/select/review/apply studio, collapsing Learn into one question desk plus a subordinate live API workspace, preserving `#question-index` plus `#api-*` deep links while fixing the hashed-endpoint default-selection race, capturing desktop/mobile before-and-after Playwright evidence under output/playwright/p118-t2-{before,after}/ with final Recipes R8 evidence of one dominant `Apply <recipe>` CTA at both target sizes, closing P118, and advancing the active UI implementation slice to P119-T1 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P119-T1 on the same React/OpenAPI/Fastify architecture by refining the shared token layer, tightening shell/page-template/mobile spacing budgets, moving noisy contextual chrome and oversized discovery/runtime lead content behind earlier mobile disclosure, capturing full 15-route desktop/mobile before-and-after Playwright evidence under output/playwright/p119-t1-{before,after}/, and advancing the active UI implementation slice to P119-T2 without changing route/data-flow behavior. -->
<!-- Changed 2026-04-05: completed P119-T2 on the same React/OpenAPI/Fastify architecture by capturing the final desktop/mobile route sweep plus major-state certification evidence under output/playwright/p119-t2/, writing the route-by-route certification report, confirming the recovered UI clears the final Recovery II gate without further product-code changes, and advancing the active next task to P82-T4 without changing route/data-flow behavior. -->

> **Version:** 2.5.1
> **Created:** 2026-03-29
> **Status:** V2 migration complete — P64–P69 complete; post-V2 operator experience refinement P70–P75 complete; P76, P77, P78, and P79 are complete; **P80 and P89–P92 are historically shipped but were not sufficient to reach the enterprise UI bar**; `P99` is complete; `P100–P106` are historically complete as **partial success** after the 2026-04-04 re-audit invalidated `P106-T2`'s certification; `P110` is now complete as the docs-only truth reset; `P111` is complete after contextual-route shell chrome dropped to `92px`; `P112` is now complete after shipping `Geist Sans`, explicit text-role definitions, and measured R3 left-edge alignment across the audited authoring/review and ops routes; `P113` is now complete after enforcing a `95px` contextual-route shell budget plus zero targeted duplicate-summary blocks above the fold on the audited authoring/discovery/support surfaces; `P120` is now complete after wiring Tailwind CSS v4 into the Vite pipeline, initializing the repo-level shadcn/ui registry, and seeding the first owned component batch without route wiring changes; `P121` is now complete after migrating the shared primitive/data-display layer plus the admin-auth and simulator consumers onto owned shadcn components while removing the old shared card/table/dialog/tab CSS blocks; `P122` is now complete after migrating both the shared shell chrome and the shared page-template/layout grid onto Tailwind utilities while preserving the measured shell budgets plus the split-template R3 baseline; `P123` is now complete after certifying the token-only stylesheet, enabling Tailwind preflight for the post-coexistence stack, and capturing full 15-route desktop/mobile Playwright evidence under `output/playwright/p123-t2/`; `P124` is now complete after finishing the post-migration aesthetic-alignment pass, preserving the structural R1–R8 budgets, and capturing full before/after evidence under `output/playwright/p124-t2-{before,after}/`; `P114` is now complete after rebuilding the dashboard into first-run/configured/live-evidence states with one dominant CTA when traffic is absent and one primary evidence block when traffic is present; `P115` is now complete after rebuilding all runtime recovery routes into denser evidence-first operations workspaces with measured desktop main/rail widths of Delivery `75.0% / 23.2%`, Spillover `76.4% / 21.7%`, Metrics `76.4% / 21.7%`, Events `74.6% / 23.2%`, and Simulator `74.7% / 23.6%` while Channels remains full-width; `P116` is now complete after collapsing Setup into a single-column authoring/review flow with measured R3 of `100%` main / `0%` rail and zero raw code blocks above the fold on review at both target sizes, then splitting Outputs into separate empty/draft/configured templates with measured R3 of `100%` main / `0%` rail across all three states and one dominant CTA in each state; `P117` is now complete after moving Configuration to an editor-above-fold layout with a connected decision rail, then rebuilding Reuse and Processing into library-first default states that drop visible heavy edit/review panes from Reuse `2` to `0` and Processing `3` to `0` while both routes keep main `100%` / rail `0%` until an operator opens a pane; `P118` is now complete after rebuilding Capabilities into one category-led navigator plus one selected-area workspace, rebuilding Recipes into one compare/select/review/apply studio, and collapsing Learn into one question desk plus a subordinate live API workspace while preserving deep-link behavior and passing Recipes R8 at both target sizes; and `P119` is now complete after the final route-by-route certification sweep captured fresh desktop/mobile evidence plus the major-state route audit under `output/playwright/p119-t2/` and confirmed the recovered UI clears the final Recovery II gate without further product-code changes. `P81` is complete with browser-scoped React admin auth, uncaught admin-error sanitization, in-memory admin rate limiting and abuse controls, the admin mTLS auditor narrative, explicit admin HTTP hardening, and structured auth audit logging, while `P82-T1` through `P82-T3` are complete and `P82-T4` is the active next hardening phase. The narrower `P93` plan remains superseded. See Section 11 plus `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`.
> **Scope:** Admin API backend layer, operator UI rendering/state/data-flow, API contract strategy, enterprise security posture, design quality standards, and the contract between frontend and backend
> **Supersedes:** Version 1.0.0 (zero-dependency hand-rolled reactive UI, shared TypeScript types, phases P59–P63)

---

## Table of Contents

1. [Purpose](#1-purpose)
2. [Historical Context: V1 Architecture (P59–P63)](#2-historical-context-v1-architecture-p59p63)
3. [Problems Identified in V1](#3-problems-identified-in-v1)
4. [Why the Zero-Dependency Constraint Was Lifted](#4-why-the-zero-dependency-constraint-was-lifted)
5. [Recommended Architecture Direction (V2)](#5-recommended-architecture-direction-v2)
6. [Migration Phases (P64–P69)](#6-migration-phases-p64p69)
7. [Risks and Mitigations](#7-risks-and-mitigations)
8. [What Not To Do](#8-what-not-to-do)
9. [Decision Rationale Summary](#9-decision-rationale-summary)
10. [Reusable Agent Prompt](#10-reusable-agent-prompt)

---

## 1. Purpose

This document captures the architecture direction for Aetheros's admin API backend, operator UI, API contract strategy, and enterprise security posture. It supersedes the V1 architecture plan (phases P59–P63, now complete) and defines the V2 migration (phases P64–P69) required to make Aetheros ready for huge teams and enterprise deployments.

The V1 migration delivered meaningful improvements — a service layer, SSE-based data flow, shared TypeScript types, and a hand-rolled reactive rendering layer. However, the V1 approach was designed for a small-team sidecar product and does not scale to the enterprise positioning Aetheros now targets. This document explains why, and what replaces it.

---

## 2. Historical Context: V1 Architecture (P59–P63)

The V1 architecture migration (completed 2026-03-29) addressed the most urgent structural issues in the original codebase:

| Phase | What It Delivered | Status |
|-------|-------------------|--------|
| P59 | Shared TypeScript API types (`src/shared/api-types.ts`) for compile-time safety between admin routes and UI | Done |
| P60 | Service layer extraction (`src/admin/services/`) — route handlers became thin adapters | Done |
| P61 | SSE endpoint (`GET /sse`) for push-based UI updates, `ETag` support for slow-changing endpoints | Done |
| P62 | Hand-rolled reactive rendering layer (`h()`, `render()`, `component()`) with pub/sub state store | Done |
| P63 | Component library extraction, remaining page migrations, legacy string-rendering path removed | Done |

**These improvements are preserved.** The service layer (P60), SSE infrastructure (P61), and the architectural separation they introduced remain valid foundations for the V2 migration. The reactive rendering layer (P62–P63) and shared TypeScript types (P59) will be replaced by more scalable alternatives.

---

## 3. Problems Identified in V1

> **Historical context — resolved by V2 migration (P64–P68).** The problems described in this section were the motivation for the V2 enterprise architecture migration. All items below have been addressed: the hand-rolled reactive layer was replaced by React/Vite (P67–P68), the shared TypeScript types were replaced by an OpenAPI 3.1 contract with generated types (P64), the PluginRegistry coupling was eliminated by a strict plugin-facing interface boundary (P66), admin API security was added (P65), and enterprise operability documentation was shipped (P69). This section is retained for architectural context only — it does not describe the current system.

Despite the V1 improvements, several structural problems remained that blocked Aetheros's enterprise ambitions.

### 3.1 UI Rendering — Hand-Rolled Reactive Layer Does Not Scale for Enterprise

The V1 reactive layer (`h()`, `render()`, `component()`, tagged template literals) eliminated the worst string-concatenation issues, but it introduced its own scaling problems:

- **No ecosystem.** Every UI pattern (routing, data fetching, form management, error boundaries, accessibility) must be hand-built. The DX-first extension (P44–P50) requires welcome screens, recipe galleries, config importers, interactive API explorers, contextual help, and progress trackers — each one demands UI primitives that mature frameworks provide out of the box.
- **Two rendering models coexist.** Some pages use typed reactive renderers directly; others mount through the reactive registry with legacy form helpers. This hybrid creates cognitive overhead for developers and agents working across the UI.
- **No component-level testing with standard tooling.** The hand-rolled virtual DOM cannot be tested with React Testing Library, Storybook, or any standard frontend testing tool. Component tests assert on custom virtual DOM node shapes instead of rendered behavior.
- **Talent and tooling friction.** Frontend engineers joining an enterprise team expect React/Vue/Svelte — not a bespoke 500-line rendering engine. IDE support (autocomplete, linting, refactoring) is weaker for custom tagged-template HTML than for JSX/TSX.

### 3.2 API Contract — Shared TypeScript Types Are Not Enough

`src/shared/api-types.ts` provides compile-time safety within the TypeScript monorepo, but it falls short of enterprise requirements:

- **No machine-readable contract.** CI/CD pipelines, external consumers, partner integrations, and SDK generators cannot consume TypeScript interfaces. Large teams need an OpenAPI/JSON Schema spec that tools can validate, diff, and generate clients from.
- **No versioning.** There is no mechanism to track breaking changes, deprecate fields, or maintain backward compatibility across API versions.
- **No documentation generation.** The shared types file is the API reference, but it produces no browsable documentation, no Swagger UI, and no Postman collection.
- **Coupled to monorepo build.** If the UI is ever built separately (e.g., in a Vite dev server), the shared import path breaks.

### 3.3 Backend Coupling — PluginRegistry Leaks Into the API Layer

The P60 service layer improved route handlers, but the underlying dependency graph still couples the admin API to plugin internals:

- **`PluginRegistry` is passed through services.** Services like `PluginService` receive the full registry and call `registry.getPlugin('logging')` to access plugin internals. A field rename or method change inside the logging plugin can break admin API behavior without any route-level type error.
- **No interface boundary.** There is no abstract interface between the admin/service layer and the plugin runtime. The admin API knows about `LoggingPlugin` internals (runtime state shape, control actions, config history) rather than consuming a stable plugin-facing API.
- **Testing requires full plugin instantiation.** Service-level unit tests must construct real plugin instances because there is no mockable interface boundary.

### 3.4 No Admin API Security

The admin API listens on port 9090 with zero authentication or authorization. Any process or network peer that can reach the port can read configuration, mutate logging policy, purge spillover, and access recent canonical events. This is acceptable for a local dev sidecar but unacceptable for enterprise deployments where:

- Multiple teams share infrastructure and the admin port may be network-accessible.
- Compliance requires audit trails for configuration changes with authenticated actor identity.
- Secret material (API keys, TLS certificates) is managed through the admin API.

### 3.5 No Enterprise Operability Documentation

Aetheros has no SRE runbooks, failure mode documentation, data retention policies, or privacy impact assessments. Enterprise adoption requires these artifacts before a security or compliance review can approve deployment.

---

## 4. Why the Zero-Dependency Constraint Was Lifted

<!-- Changed 2026-03-29: Enterprise architecture and React pivot -->

The V1 architecture was built around a hard constraint: **"Zero-dependency self-contained HTML — no external frameworks, no CDN loads, no separate static file serving."** This constraint was motivated by the sidecar deployment model (a single `docker run` or `npx` should serve the UI) and DX simplicity (read the source, understand the system).

We are lifting this constraint for the following reasons:

1. **Unmanageable string-concatenation debt.** Even with the reactive layer, the UI codebase mixes two rendering approaches, uses custom tagged-template HTML instead of standard JSX, and requires hand-built versions of routing, data fetching, form state, and accessibility patterns that React provides out of the box. Every DX feature in P44–P50 would add more custom infrastructure.

2. **Enterprise scalability requires standard tooling.** Large teams cannot onboard onto a bespoke rendering engine. Enterprise frontend work requires standard component testing (React Testing Library), standard state management (TanStack Query, Zustand), standard routing (React Router), and standard IDE support (JSX/TSX autocomplete, ESLint plugins, Storybook).

3. **Modern bundlers preserve the single-process model.** Vite produces a static `dist/` folder of HTML, CSS, and JS files. Fastify can serve these files with a single `@fastify/static` registration or even inline them into a single HTML response. The deployment model does not change — Aetheros remains a single-process sidecar. The build pipeline runs at development time, not at deployment time.

4. **The "read the source" DX goal is better served by standard code.** A React component written in TSX with React Router and TanStack Query is more readable to more developers than a tagged-template-literal component using a custom `h()`/`render()`/`component()` API. Standard patterns are documentation.

**What is preserved:** The single-process sidecar deployment model. Fastify serves the compiled frontend assets. No separate frontend server in production. No CDN dependency at runtime.

---

## 5. Recommended Architecture Direction (V2)

### 5.1 Guiding Constraints

1. **Single-process sidecar.** The admin API and UI are served from the same Fastify instance. No separate frontend server in production.
2. **OpenAPI as the contract source of truth.** The API contract is defined in an OpenAPI 3.1 specification, not in TypeScript interfaces. TypeScript types are generated from the spec, not the other way around.
3. **Standard frontend stack.** React (or Preact) with Vite, using established ecosystem libraries for routing, data fetching, and testing.
4. **Strict backend boundaries.** The admin API interacts with a clean service layer through defined interfaces. No plugin internals leak into the API surface.
5. **Security by default.** The admin API requires authentication for all mutating endpoints and optionally for read endpoints.

### 5.2 Frontend: React + Vite SPA

**Stack:**

| Concern | Choice | Why |
|---------|--------|-----|
| Framework | React 18+ (or Preact for size) | Industry standard, massive ecosystem, strong TypeScript support |
| Build tool | Vite | Fast HMR in development, optimized production builds, zero-config TypeScript/JSX |
| Routing | React Router v6+ | Standard SPA routing with nested layouts, lazy loading |
| Data fetching / cache | TanStack Query (React Query) | Automatic caching, background refetching, SSE integration, optimistic updates |
| SSE integration | TanStack Query + native `EventSource` | TanStack Query manages cache invalidation; `EventSource` provides the push channel |
| Component testing | React Testing Library + Vitest | Behavior-driven component tests, no custom virtual DOM assertions |
| Styling | CSS Modules or Tailwind CSS (evaluated during P67) | Scoped styles without runtime overhead |

**Build output:** Vite produces a `dist/` folder containing `index.html`, hashed JS/CSS bundles, and static assets. This folder is committed or built at CI time and served by Fastify via `@fastify/static` or inlined at build time.

**Development workflow:** `vite dev` runs a local dev server with HMR that proxies API calls to the Fastify backend. This gives frontend developers instant feedback without rebuilding the backend.

**Production serving:** Fastify registers a static file handler for the `dist/` folder. All non-API routes fall through to `index.html` for client-side routing. The deployment model is unchanged — `docker run` or `npx aetheros` serves both the API and the UI.

### 5.3 API Contract: OpenAPI 3.1

Replace `src/shared/api-types.ts` with a formal OpenAPI 3.1 specification as the single source of truth for the admin API contract.

**Approach:**

1. **Spec file:** `openapi/admin-api.yaml` — the canonical, version-controlled API specification.
2. **TypeScript generation:** Use `openapi-typescript` to generate TypeScript types from the spec. Both the Fastify backend and the React frontend import these generated types.
3. **Runtime validation:** Use `@fastify/swagger` and `@fastify/type-provider-typebox` (or direct AJV integration) to validate request/response shapes against the OpenAPI spec at runtime.
4. **Documentation:** `@fastify/swagger-ui` serves interactive API documentation at `/api-docs` in development. Optionally available in production behind authentication.
5. **Versioning:** The OpenAPI spec includes a version field. Breaking changes increment the major version. CI checks detect breaking changes via `openapi-diff` or similar tooling.
6. **SDK generation:** Enterprise consumers can generate clients in any language from the OpenAPI spec using `openapi-generator`.

**Migration from shared types:** The existing `src/shared/api-types.ts` is replaced by generated types from the OpenAPI spec. The transition is mechanical — for each interface in `api-types.ts`, the equivalent schema is defined in the OpenAPI spec, and the generated output replaces the manual interface.

### 5.4 Backend: Strict Service Layer with Interface Boundaries

Build on the P60 service layer to introduce strict interface boundaries between the admin API and plugin internals.

**Key changes:**

1. **Plugin-facing interfaces.** Define abstract interfaces (e.g., `ILoggingPluginRuntime`) that expose only the operations the admin API needs: `getRuntimeState()`, `updateConfig()`, `controlRuntime()`, `getConfigHistory()`. The admin services depend on these interfaces, not on concrete plugin classes.
2. **Dependency injection.** Services receive interface-typed dependencies at construction time. In tests, these can be replaced with mocks or stubs without instantiating real plugins.
3. **No `PluginRegistry` in the API layer.** The admin server receives pre-constructed services during initialization. Services do not hold references to the registry or look up plugins by name at request time.
4. **Response shaping at the service boundary.** Services return typed response objects that match the OpenAPI spec. Route handlers do not transform plugin internals into API shapes — that mapping lives inside the service, behind the interface boundary.

### 5.5 Admin API Security

Add authentication and authorization to the Fastify admin server.

**Approach:**

1. **API key authentication.** Support static API keys configured via environment variable (`AETHEROS_ADMIN_API_KEY`) or config file. Requests must include the key in an `Authorization: Bearer <key>` header or `X-API-Key` header.
2. **Optional mTLS.** For enterprise deployments, support mutual TLS on the admin port using the existing transport-security infrastructure.
3. **Role-based access (future).** The initial implementation supports a single admin role. The authentication middleware is designed to be extended with role-based access control in a future phase.
4. **Audit trail.** All mutating API calls log the authenticated actor identity (API key name or certificate CN) alongside the existing config-history change records, and the auth layer emits structured success, failure, and rate-limit events through a dedicated audit logger for enterprise monitoring.
5. **Opt-in for local development.** Authentication is disabled by default when Aetheros runs in `--target` quick-start mode or when no API key is configured. This preserves the zero-friction local dev experience.

### 5.6 State Management: TanStack Query + SSE

The existing SSE infrastructure (P61) is preserved and enhanced:

- **TanStack Query** manages all server state (caching, background refetch, optimistic updates, error/loading states).
- **SSE events** invalidate or update TanStack Query cache entries, replacing the custom pub/sub store from P62.
- **Polling fallback** remains for corporate proxy environments where SSE is blocked.
- **ETag support** (P61) continues for slow-changing endpoints like capabilities and config history.

### 5.7 UI Testing: React Testing Library + Vitest

- **Component tests** use React Testing Library to render components and assert on DOM behavior (user interactions, visible text, accessibility roles) rather than virtual DOM node shapes.
- **Integration tests** render full pages with mocked API responses via MSW (Mock Service Worker) or TanStack Query's test utilities.
- **E2E tests** (optional, future) use Playwright against the running Fastify + Vite build.
- **Visual regression** (optional, future) uses Storybook + Chromatic or similar.

---

## 6. Migration Phases (P64–P69)

The migration is sequenced to minimize risk and deliver value incrementally. Each phase is independently shippable and testable.

### Phase P64: API Contract Formalization (OpenAPI)

- **Status:** done (2026-03-29)
- Create `openapi/admin-api.yaml` with OpenAPI 3.1 schemas for all admin API request/response shapes.
- Set up `openapi-typescript` code generation pipeline.
- Add `@fastify/swagger` for runtime validation and `@fastify/swagger-ui` for dev-time documentation.
- Replace `src/shared/api-types.ts` imports with generated types across admin routes and UI bootstrap.
- Add CI checks for OpenAPI spec validity and breaking-change detection.
- **Delivered:** canonical `openapi/admin-api.yaml`, generated `src/generated/admin-api.ts`, a spec-backed `src/shared/api-types.ts` adapter with compile-time assertions, Fastify route schemas derived from the spec, `/api-docs` Swagger UI output, and validation scripts for spec health, breaking-change checks, and intentional compile-drift verification.
- **Dependencies:** P63 (V1 architecture migration complete).
- **Risk:** Low. Mechanical type replacement with no runtime behavior changes.

### Phase P65: Admin API Security

- Add authentication middleware to Fastify admin server (API key via `Authorization` header or `X-API-Key`).
- Support optional mTLS on the admin port.
- Add authenticated actor identity to config-history change records and audit logs.
- Add schema/config support for `admin.auth` settings.
- Keep authentication opt-in for local dev (disabled when no key configured).
- **Dependencies:** P64 (OpenAPI contract must be in place for security middleware to validate against).
- **Risk:** Medium. Authentication changes affect every admin API consumer. Opt-in default mitigates breaking existing workflows.

### Phase P66: Backend Decoupling

- **Status:** done (2026-03-29)
- Define plugin-facing interfaces (`ILoggingPluginRuntime`, etc.) in `src/admin/interfaces/`.
- Refactor admin services to depend on interfaces instead of concrete plugin classes.
- Remove `PluginRegistry` references from the admin API layer.
- Ensure service-level unit tests use mocked interface implementations.
- **Delivered:** `src/admin/interfaces/plugins.ts` now defines the admin-facing plugin contracts, `src/plugins/admin-plugin-catalog.ts` adapts registry-backed plugins outside `src/admin/`, admin services/context/server consume `IPluginCatalog` and `ILoggingPluginRuntime` instead of `PluginRegistry`, `aetheros start` now passes the same interface boundary into the admin server, and the service-unit suite uses mocked interface fixtures instead of live registry instances.
- **Dependencies:** P64 (services must return OpenAPI-typed responses).
- **Risk:** Medium. Interface extraction requires careful behavior preservation. Existing integration tests provide safety net.

### Phase P67: Vite + React Toolchain Setup

- **Status:** done (2026-03-29)
- Scaffold the Vite project under `src/ui/` (or `ui/`) with React, TypeScript, React Router, and TanStack Query.
- Configure Vite's `build.outDir` to produce assets that Fastify can serve.
- Update Fastify admin server to serve the Vite `dist/` folder via `@fastify/static`.
- Set up Vite dev server proxy to forward API calls to the Fastify backend.
- Add React Testing Library + Vitest configuration for component tests.
- Create a minimal "shell" app (navigation, layout, one placeholder page) to validate the full pipeline.
- **Delivered:** a Vite project now lives under `src/ui/react-app` with React, React Router, TanStack Query, and a typed placeholder Dashboard shell; Vite builds to `dist/operator-ui`; Fastify serves the built SPA at `/ui` with `/ui/*` falling back to `index.html`; the legacy hand-rolled UI remains available at `/ui-legacy`; Vite dev-server proxies are defined for admin APIs; and React Testing Library + Vitest now cover the shell plus Vite config.
- **Dependencies:** P64 (generated types from OpenAPI spec are imported by React components).
- **Risk:** Medium. Build pipeline changes require careful integration testing. The existing hand-rolled UI continues to work until pages are migrated.

### Phase P68: UI Framework Migration

- **Status:** done (2026-03-29)
- Rewrite existing operator UI pages as React components, starting with the most interactive pages (Event Inspector, Delivery Controls, Dashboard) and proceeding through the remaining pages.
- Replace the hand-rolled pub/sub store with TanStack Query for server state and React context/Zustand for UI state.
- Integrate SSE with TanStack Query cache invalidation.
- Add React Testing Library component tests for each migrated page.
- Remove the legacy hand-rolled reactive rendering layer and inline script code once all pages are migrated.
- Remove `buildOperatorUI()` and the server-side HTML string generation path.
- **Delivered:** all operator routes now render through the Vite/React SPA; `/ui-legacy` serves the same app as a compatibility alias (including deep links and old hash-route normalization); the hand-rolled `src/ui/operator-ui/` tree, `buildOperatorUI()`, and the server-side HTML string generation path were removed; and admin/browser regressions now validate the React routes plus alias behavior.
- **Dependencies:** P67 (React toolchain must be operational).
- **Risk:** Highest phase. Incremental page migration with feature-flag or route-level switchover. Both old and new UIs can coexist during transition via path-based routing.

### Phase P69: Enterprise Operability Documentation

- **Status:** done (2026-03-29)
- Create SRE runbooks for common operational scenarios (delivery degradation, spillover exhaustion, admin API unavailability, config rollback procedures).
- Document failure modes and recovery procedures for each delivery transport.
- Create data privacy and retention documentation (what Aetheros stores, where, for how long, how to purge).
- Create security hardening guide (admin API authentication, mTLS setup, network segmentation recommendations).
- **Delivered:** `docs/SRE_RUNBOOKS.md`, `docs/FAILURE_MODES.md`, `docs/DATA_PRIVACY_AND_RETENTION.md`, and `docs/SECURITY_HARDENING.md`, each cross-checked against the shipped proxy, delivery, auth, admin, and React UI implementation.
- **Dependencies:** P65 (security documentation requires the auth implementation to be complete).
- **Risk:** Low. Documentation-only phase with no code changes.

### Sequencing Relative to Existing Roadmap

```
P15-P43 (Foundation + Enterprise Reliability)    ← done
P54-P57 (Code Health)                            ← done
P51-P53 (Shipped-Code Improvements)              ← done
P58-P63 (V1 Architecture Migration)              ← done
    │
P64 (OpenAPI Contract Formalization)             ← done
P65 (Admin API Security)                         ← done
P66 (Backend Decoupling)                         ← done
P67 (Vite + React Toolchain Setup)               ← done
P68 (UI Framework Migration)                     ← done
P69 (Enterprise Operability Docs)                ← done
    │
P44-P50 (DX-First Extension)                    ← built on the enterprise foundation
```

The enterprise architecture phases (P64–P69) **must complete before** the DX-first extension (P44–P50). Building welcome screens, recipe galleries, config importers, and interactive API explorers on the hand-rolled reactive layer would create more technical debt than it removes. These features should be built with React from the start.

### Post-V2 Operator Experience Refinement, Review Carry-Forward, And Hardening (P70–P79)

The next UI, review carry-forward, and hardening work does **not** reopen architecture decisions. Phases `P70–P79` stay on the shipped React + Vite + TanStack Query + OpenAPI-generated-types + Fastify stack and focus on product-layer refinement plus explicit follow-through from the independent review system:

- A live browser audit of every top-level route confirmed the main product-layer issues are heavy shell chrome, bulky onboarding/forms, sparse runtime pages, monolithic authoring surfaces, and at least one concrete UI-trust bug on Configuration (unsupported export preview request spam with duplicate toasts). The roadmap refinement work should stay anchored to those observed surfaces.
- `P71` is complete: the shipped React UI now hydrates Setup from the live config, keeps Configuration drafts aligned with persisted apply/rollback/refetch results, suppresses unsupported OTel export-preview request/toast spam, and resyncs `/config` state more reliably after SSE reconnects.
- `P72` is complete: the shared visual system now uses calmer light surfaces, subtler dividers, quieter pills/help affordances, flatter shared cards and empty states, softer form chrome, and clearer typography/spacing while staying on the same React + shared CSS stack.
- `P73-T1` is complete: the calmer system now covers the global shell, topbar, sidebar, setup-progress rail, and shared page-header pattern without changing the underlying data-flow architecture.
- `P73-T2` is complete: the dashboard and first-run setup surfaces now use flatter onboarding hierarchy, a dedicated first-log preview, calmer partner-path navigation, and a richer live-config-aware setup context panel without changing the underlying data-flow architecture.
- `P73-T3` is complete: the calmer system now covers the runtime analytics surfaces (Channels, Event Inspector, Delivery, Spillover, and Metrics) with denser KPI strips, lighter filter/guidance panels, quieter status treatments, and calmer tables on the same React + Query + SSE stack.
- `P74-T1`, `P74-T2`, and `P74-T3` are complete: the same calmer system now covers setup/output workflows, configuration authoring surfaces across Configuration/Reuse/Processing, and the Recipes/Learn/Capabilities discovery pages without changing the underlying React + Query + SSE + Fastify stack.
- `P75` is complete: interaction polish, responsive hardening, dedicated route-layout guardrails, and refreshed live README screenshots now protect the refined shell/dashboard/setup/runtime/configuration/discovery surfaces on the same React + Query + SSE + Fastify stack.
- `P76-T1` is complete: the shipped runbook/security docs now match the real logging preflight request and protected non-mutating admin operations, and the stale review-plan test inventory count is reconciled with the current repository.
- `P76-T2` is complete: the previously failing focused suites plus the full lint/build/test stack now pass cleanly on the shipped React/OpenAPI/Fastify implementation, so the review-blocking stability follow-through is closed without changing the architecture direction.
- `P77-T1` is complete: request-scoped logging rule config and preview flows now reject runtime-managed output/delivery topology changes that would diverge from the long-lived compiled channel runtime, route-specific targeting continues to flow through `rule.delivery.outputs`, and runtime health plus the OpenAPI/CLI contract now report `bounded-block` with optional `blockTimeoutMs` when `overflow: "block"` can briefly block the request path.
- `P77-T2` is complete: OTLP queue sizing now prepares export entries once and estimates bytes without enqueue-time full-request stringification, and the shared-backpressure follow-through concluded that the existing channel-level `deliveryHealth` summary remains the supported cross-transport signal because HTTP and OTLP bounded-block waits already overlap within a channel.
- A direct code audit also confirmed several non-UI-polish gaps that deserved their own seeded work: the admin server still relied on plain `app.close()` while the proxy server had explicit timeout-based teardown, `src/cli/commands/start.ts` still registered async shutdown handlers without a re-entrancy guard, the largest unit tests still lived in multi-thousand-line files, and the repo still lacked a first-class browser E2E harness wired into package scripts. `P78` closes the shutdown and logging-plugin modularity items; `P79` carries the remaining testability and browser-regression gaps.
- `P78` is complete: the lifecycle and backend modularity follow-through now covers admin/proxy shutdown parity, CLI shutdown hardening, and logging-plugin orchestration extraction on the same React/OpenAPI/Fastify stack.
- `P79-T1` is complete: the largest admin and logging-plugin unit megafiles were decomposed into focused helper-backed domain suites so failures localize more clearly without reducing behavioral coverage.
- `P79-T2` is complete: the repo now ships a first-class Playwright harness, wired into package scripts and README guidance, that boots the real Aetheros/Admin stack in-process and covers dashboard first-run guidance, guided setup apply, config-history rollback, and SSE/React Query live updates through the Fastify-served `/ui` path.
- `P79-T3` is complete: admin app construction now isolates Fastify transport/auth/OpenAPI/static setup, runtime bootstrap/service assembly, route composition, and shutdown orchestration into focused modules while preserving one Fastify process, the same admin contracts, and the same bounded SSE/keep-alive teardown behavior.

These phases are explicitly **not** a third migration. Do not reopen the framework, routing, data-fetching, API-contract, or build-tool choices unless a new user directive changes scope. With `P79` complete, there is no remaining seeded architecture/testability hardening task on this stack until the roadmap is extended again by user direction.

---

## 7. Risks and Mitigations

| Risk | Severity | Mitigation |
|------|----------|------------|
| React/Vite adds build complexity and dependencies | Medium | Vite is zero-config for TypeScript/React. The build output is static files served by Fastify — no runtime framework dependency. |
| Two UIs coexist during P68 migration | High | Route-level switchover: migrated pages serve from React, unmigrated pages serve from the legacy path. Each page is fully legacy or fully React. |
| OpenAPI spec maintenance overhead | Medium | CI checks enforce spec validity. Generated types ensure compile-time drift detection. The spec replaces manual type maintenance, not adds to it. |
| Authentication breaks existing scripts/integrations | Medium | Auth is opt-in by default. Disabled when no API key is configured. Breaking change is documented with migration guide. |
| Bundle size increase from React | Low | Preact (3KB gzipped) is an option if React's size (~40KB gzipped) is unacceptable. TanStack Query adds ~12KB. Both are small relative to the UI's own code. |
| Agent/developer onboarding to new stack | Low | React/Vite/TanStack Query are the most widely documented frontend tools. Standard patterns reduce onboarding time compared to the custom reactive layer. |

---

## 8. What Not To Do

These are explicit architectural non-goals for the V2 migration. If a future task or agent proposes any of these, they should be rejected unless the user explicitly overrides.

| Approach | Why Not |
|----------|---------|
| **GraphQL** | The API surface is well-defined and resource-oriented. GraphQL adds schema maintenance overhead, query complexity, and a new dependency without meaningful benefit for ~30 endpoints serving a small number of clients. |
| **WebSocket for real-time data** | SSE (already shipped in P61) is simpler, HTTP-native, works with standard HTTP/2 multiplexing, and sufficient for unidirectional server-to-client push. WebSocket adds connection management complexity for no gain. |
| **Micro-frontend architecture** | Aetheros is a single product. React component boundaries are sufficient. |
| **Server-side rendering (Next.js, Remix)** | The UI is a local admin dashboard, not a public-facing website. SSR adds complexity without SEO or first-paint benefits for this use case. |
| **Separate frontend deployment** | The UI must be served from the same Fastify process. No CDN, no separate origin, no CORS complexity. |
| **Vue, Svelte, or Angular** | React has the largest ecosystem, the most hiring pool, and the best TypeScript tooling. For a product targeting enterprise teams, React is the safest choice. |
| **Hand-rolling another custom rendering layer** | The V1 experiment proved that custom rendering layers create scaling problems. Use the ecosystem. |
| **Keeping `src/shared/api-types.ts` alongside OpenAPI** | Two sources of truth for the API contract will drift. The OpenAPI spec is the single source; TypeScript types are generated from it. |
| **Writing new custom CSS component classes after P120** | The 2026-04-04 decision replaced `styles.css` hand-rolled components with shadcn/ui + Tailwind. New UI styles go in Tailwind utility classes or shadcn component variants — not in `styles.css`. The only exception is `:root` CSS variable token definitions. |

---

## 8a. Approved UI Component Layer (2026-04-04 decision)

<!-- Added 2026-04-04: User decision to replace hand-rolled styles.css + ui.tsx with shadcn/ui + Tailwind CSS v4. -->

The hand-rolled `styles.css` (5,185 lines) and custom `ui.tsx` component library are being replaced by:

| Layer | Library | Notes |
|-------|---------|-------|
| **Utility CSS** | **Tailwind CSS v4** | Replaces all custom component CSS classes. During the coexistence phase (`P120–P122`), `styles.css` imported Tailwind theme + utilities without preflight so the legacy UI stayed visually unchanged while old classes still existed. After `P123`, `styles.css` is certified down to Tailwind theme/preflight/utilities imports plus the shared `:root` token layer. |
| **UI primitives** | **shadcn/ui** | Components you own (not a runtime dependency) built on Radix UI. Accessible, unstyled-to-start, styled with Tailwind variants. Lives in `src/ui/react-app/src/components/ui/`. |
| **Class merging** | `clsx` + `tailwind-merge` via `cn()` | Utility in `src/ui/react-app/src/lib/utils.ts`. |
| **Design tokens** | CSS variables in `:root` | The only content that remains in `styles.css` after P123. |

**Migration programme:** `P120` (infrastructure) → `P121` (atomic components) → `P122` (shell/layout) → `P123` (CSS cleanup + certification). After P123, all new UI code uses shadcn/ui + Tailwind exclusively.

**Why shadcn/ui over MUI / Chakra / Ant Design:** Components are copied into the repo (you own them), built on accessible Radix primitives, styled with Tailwind (no CSS-in-JS runtime), easy to customize per-component without fighting a library's override system.

---

## 9. Decision Rationale Summary

| Decision | Rationale |
|----------|-----------|
| Lift zero-dependency constraint | String-concatenation debt, hand-rolled reactive layer scaling limits, enterprise team onboarding friction, and modern bundlers that preserve the single-process model. |
| React over Preact/htm | Larger ecosystem, better TypeScript tooling, more hiring pool. Preact remains a fallback if bundle size becomes a concern. |
| Vite over webpack/rollup | Fastest build tool, zero-config TypeScript/JSX, excellent dev server with HMR. |
| OpenAPI over shared TypeScript types | Machine-readable, versionable, language-agnostic, CI-checkable, documentation-generating. Scales to enterprise consumers and partner integrations. |
| TanStack Query over custom pub/sub store | Handles caching, background refetch, SSE integration, loading/error states, and optimistic updates out of the box. Eliminates custom state management code. |
| API key auth over OAuth/OIDC | Simplest secure option for a sidecar admin API. OAuth/OIDC can be added later if needed for SSO integration. |
| Interface boundaries over direct plugin access | Enables testing without full plugin instantiation, prevents plugin internal changes from breaking the API surface, and documents the contract between layers. |
| Enterprise docs phase (P69) | Compliance and security reviews require these artifacts. Shipping them alongside the technical changes prevents a documentation bottleneck at adoption time. |
| shadcn/ui + Tailwind CSS v4 over hand-rolled CSS (2026-04-04) | 5,185-line custom `styles.css` had scaled to a maintenance burden and required every new UI pattern to be built from scratch. shadcn/ui gives accessible Radix-based primitives you own; Tailwind eliminates bespoke CSS class proliferation. Migration programme is P120–P123. |
| V1 migration preserved, not reverted | The service layer (P60) and SSE infrastructure (P61) remain valid. Only the UI rendering layer (P62–P63) and shared types (P59) are replaced. |

---

## 10. Reusable Agent Prompt

The following prompt block can be given to any coding agent working on Aetheros's backend or UI. Copy it as-is or adapt for the specific task.

```
## Architecture Context for Backend + UI Work

Before starting any task that touches the admin API backend (src/admin/), operator UI
(src/ui/), or the contract between them, read docs/UI_BACKEND_ARCHITECTURE.md first.
It defines the V2 target architecture, migration phases (P64–P69), and explicit non-goals.

Key rules:
1. The operator UI is a React + Vite SPA (migration completed in P68). New UI work must
   use React components with TypeScript (TSX). Do not reintroduce a custom rendering
   layer — the legacy hand-rolled reactive renderer was removed in P68.
2. The API contract source of truth is the OpenAPI spec at openapi/admin-api.yaml.
   TypeScript types are generated from the spec. `src/shared/api-types.ts` is a
   composition layer over the generated types — extend OpenAPI first, do not invent
   new HTTP shapes in the composition file.
3. New admin API endpoints should be defined in the OpenAPI spec first, then implemented
   in route handlers with runtime validation via @fastify/swagger.
4. Backend services must depend on plugin-facing interfaces (shipped in P66),
   not on concrete plugin classes or PluginRegistry.
5. Do not add GraphQL, WebSocket, Vue, Svelte, Angular, SSR frameworks, or micro-frontend
   patterns. See Section 8 of the architecture doc for the full non-goals list.
6. Real-time data uses the existing SSE endpoint (P61). In React, integrate SSE with
   TanStack Query cache invalidation.
7. Authentication is required for mutating admin API endpoints.
   Include authentication in new endpoint implementations. The browser UI must attach
   admin credentials when auth is configured (see P81 for the browser auth integration).

Migration phase status (check PROGRESS_TRACKER.md for current state):
- P64: OpenAPI Contract Formalization (done)
- P65: Admin API Security (done)
- P66: Backend Decoupling (done)
- P67: Vite + React Toolchain Setup (done)
- P68: UI Framework Migration (done)
- P69: Enterprise Operability Documentation (done)
- P70–P79: Post-V2 operator experience refinement, review carry-forward, and hardening (all done)
- P80: UI Design Maturity and Premium Polish (historically shipped but not sufficient on its own — see Section 11)
- P89–P92: Deep UI architecture rework (historically shipped but not sufficient on their own — see Sections 11.7–11.8)
- P93: Original information-architecture pass (superseded by the broader recovery programme)
- P99: Enterprise UI recovery audit and planning correction (done)
- P100–P106: Enterprise UI recovery programme (complete)

The enterprise architecture phases (P64–P69) must complete before P44–P50 (DX-First
Extension) begins. P44–P50 features will be built with React from the start.

For all design-quality work in P80, P89–P92, and the recovery programme P100–P106:
every implementation task requires live browser review against the seven acceptance
criteria in Section 11.3 of this document before it can be marked done. For the recovery
programme, the route failures and evidence in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`
are additional mandatory inputs. Passing functional regressions is necessary but not
sufficient.
```

---

## 11. UI Design Quality Standards and Direction

<!-- Changed 2026-04-03: added after user review of the live UI confirmed that functional completeness has been achieved (P70–P79 complete) but visual maturity has not. The P70–P75 redesign work improved the visual foundation; this section defines the quality bar P80 must meet. -->

This section is the source of truth for Aetheros's operator UI design quality standards. It defines what "enterprise-grade" means for every route, what patterns are explicitly prohibited, and what the acceptance criteria are for all P80 work.

### 11.1 Design North Star

The Aetheros operator UI must present as serious, premium software. A senior engineer evaluating Aetheros for enterprise adoption must not find the UI a liability. The product must not feel like a student project, a hackathon prototype, or a feature-complete-but-visually-immature internal tool.

Reference standard: Linear, Vercel Dashboard, Stripe Radar, Railway, Tailscale Admin. These products share a quality: calm composition, strong typographic hierarchy, disciplined color restraint, flat surfaces with minimal chrome, and confident control styling. That is the target.

### 11.2 Current State and Gap (as of the P99 audit)

The P70–P75 redesign and the later P80/P89–P92 work delivered real improvement over the original operator UI: calmer colors, lighter surfaces, reduced nesting, fewer badges, and better baseline spacing. However, the full-route Playwright audit captured in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` confirmed that the product still does **not** read as premium enterprise software. The product still exhibits:

- **Box accumulation:** Sections grouped in bordered containers that are themselves inside larger bordered containers. The Channels page, for example, presents two large bordered channel panels each containing further bordered subsections for every configuration attribute ("LEVEL", "LOCAL MODE", "DESTINATIONS" each in their own bordered box). The Dashboard presents multiple equal-weight bordered panels that compete rather than compose.
- **Equal-weight composition:** Dashboard stat cards, operator guidance panels, and content surfaces all receive the same visual prominence. Nothing is clearly primary.
- **Badge and pill inflation:** Routine status states — "unconfigured", "disabled", "pending", "waiting" — are displayed as colorful full-width pill badges on every element that has a status, creating visual noise rather than information.
- **Label-above-value card grids:** Stat cards use small uppercase labels above large values, each in their own bordered box, arranged in a row — the most common immature dashboard pattern.
- **Inconsistent alignment:** Form labels, input edges, and content margins vary within and between pages.
- **Weak navigation model:** Sidebar groupings and route labels still require product knowledge, feel overlong, and do not create a crisp workflow mental model.
- **Timid typography:** Headings, labels, metadata, helper text, counters, and dense operational copy still cluster too closely in visual weight.
- **Poor density control:** Several routes feel simultaneously sparse and crowded because whitespace, disclosure, and page-template rules are still too generic.
- **Under-designed review surfaces:** Setup review, Outputs draft, Simulator results, and Configuration still rely too heavily on raw config/code blocks without enough decision-support framing.

These are not minor polish issues. They combine to give the product a visual register that still reads as amateur relative to modern observability/admin SaaS. The recovery programme P100–P106 exists because the narrower post-P92 plan was too shallow.

### 11.3 Acceptance Criteria — All Routes

A route passes the enterprise design bar when all of the following are true:

1. **Hierarchy is readable in 5 seconds.** The three most important facts on the page can be extracted by scanning, without reading paragraph text.
2. **Box count is minimal.** No more than two visually prominent bordered regions on initial viewport. A page that requires more than this must justify the exception explicitly.
3. **No decorative separation.** Every border, divider, and panel chrome element communicates structural purpose. Decorative separation must be removed.
4. **Status is calm.** Routine status states use typography weight changes, subtle muted color, or small monochrome dot indicators — not prominent colored pill badges.
5. **Alignment is consistent.** Text edges, input left edges, and label widths align within sections. Content does not look arbitrarily placed.
6. **A clear primary focal point exists.** Every page has one obvious center of attention. Secondary information is visually subordinate.
7. **Controls feel production-grade.** Buttons, toggles, and form inputs match the visual register of commercial software — not rounded, colorful, or heavily tinted like a prototype.

### 11.4 Explicitly Prohibited Patterns

These patterns must be eliminated wherever they exist and must not appear in new work:

| Pattern | Description | Why Prohibited |
|---------|-------------|----------------|
| Box accumulation | Bordered containers inside bordered containers. Cards inside cards. | Creates visual noise, communicates false hierarchy, reads as immature. |
| Equal-weight composition | Multiple content blocks that all receive the same visual prominence. | Prevents scanning. The user cannot identify where to look. |
| Label-above-value card grids | Individual bordered cards, each containing one uppercase label and one large value, arranged in a row. | The most common immature dashboard pattern. Flat label-value rows are always preferred. |
| Badge and pill inflation | Full-color pill badges on every routine status state. | Treats visual ornamentation as information. Status must be quieter. |
| Nested section chrome | Titled bordered sections inside form pages, inside larger bordered panels. | Creates claustrophobic, bureaucratic layouts. Use spacing and typographic headings instead. |
| Empty state decoration | Decorative bordered containers or heavy suggestion blocks compensating for absent content. | Empty states must be calm and minimal. |
| Form section overboxing | Every form section in its own titled bordered panel. | Sections belong to a coherent authoring surface, not to individual containers. |
| Crowded equal-weight panel grids | Multiple panels of equal visual weight side by side when one should be primary. | Forces parsing rather than scanning. |

### 11.5 Design Language Requirements

| Element | Required | Prohibited |
|---------|---------|-----------|
| Surfaces | Flat white or near-white. Minimal fill variation. | Colored section fills, prominent gradients |
| Structural separation | Spacing and typographic hierarchy. Hairline dividers only with structural purpose. | Prominent bordered boxes for every section, nested panel chrome |
| Status communication | Monochrome dot indicators, muted typography weight. Color for critical/error states only. | Colorful full-width pill badges on routine states |
| Typography hierarchy | Four unambiguous levels: page title → section heading → primary value → secondary label. | Flat text where all elements appear the same weight |
| Color | Near-monochrome base, one accent. Color reserved for error, active, destructive states. | Decorative multi-hue accents, colored card tints, badge rainbow systems |
| Spacing | Generous and consistent. Content breathes. | Dense packing without data to justify it |
| Controls | Crisp, minimal, well-proportioned. Production software register. | Over-rounded, colorful, gradient-filled, or heavily bordered |
| Stats | Flat label-value rows or minimal KPI strips with typographic contrast. | Grid of individually bordered cards per metric |

### 11.6 P80 Implementation Phases (CSS-Level Polish)

P80 consists of four tasks focused on CSS-level pattern elimination (box chrome, badge styling, stat card borders). Each task requires live browser review of target routes against the seven acceptance criteria in Section 11.3 before it can be marked done.

`P80-T1` through `P80-T4` are historically complete as of 2026-04-03. They are retained as a record of the first enterprise-quality pass, but the `P99` audit confirmed they were not sufficient to close the actual UI gap.

| Task | Routes | Focus |
|------|--------|-------|
| P80-T1 | All routes | Full audit, document violations, eliminate box accumulation, equal-weight composition, stat-card grids, badge inflation across the full product surface |
| P80-T2 | Dashboard, Channels, Event Inspector, Delivery & Controls, Spillover Ops, Metrics & Alerts | Premium redesign of highest-frequency runtime surfaces |
| P80-T3 | Setup, Outputs, Configuration, Reuse, Processing | Premium redesign of form-heavy workflow surfaces — eliminate nested section chrome and form overboxing |
| P80-T4 | Capabilities, Recipes, Learn, global shell | Discovery surfaces, shell refinement, global typographic scale, cross-page alignment hardening — final enterprise quality pass |

### 11.7 Supplementary Depth Criteria (P89–P92)

<!-- Changed 2026-04-03: added after P80-T1/T2/T3 proved that the CSS-level acceptance criteria in Section 11.3 are necessary but not sufficient. Agents claimed "passed criteria 1-7" while the UI still had ~15 competing dashboard sections, duplicated content blocks, broken two-column layouts, and pervasive alignment inconsistency. These supplementary criteria require specific measurements to prevent pass-by-assertion. -->
<!-- Changed 2026-04-03: expanded scope to all 16 routes and added mandatory Playwright CLI screenshot workflow as the primary measurement tool. -->

P80's CSS-level work addressed surface patterns but not the underlying layout architecture, information density, typographic grid, or spatial composition. P89–P92 were intended to perform the structural JSX/component rework needed to meet the enterprise bar across **all 16 operator UI routes**. The `P99` audit later confirmed they improved the product but still left significant failures in shell IA, page-template quality, dense-surface composition, and review/config framing.

In addition to the seven acceptance criteria in Section 11.3, all P89–P92 tasks must satisfy these measurable depth criteria:

| # | Criterion | Measurement | Pass Threshold |
|---|-----------|-------------|----------------|
| D1 | **Section count** | Count of top-level content sections visible on initial viewport (1440px, no scroll) | ≤5 per page. Dashboard ≤5. No page may exceed 7 under any state. |
| D2 | **Dominant workspace proportion** | Percentage of main-content viewport area occupied by the primary workspace | ≥60% on every page. If a second panel exists, it must be ≤30%. |
| D3 | **Content duplication** | Number of content blocks that present the same information in different locations on the same page | Zero. No information may appear in two places on the same viewport. |
| D4 | **Typographic level count** | Number of visually distinct font-size/weight combinations used for content text (excluding navigation and footer) | Exactly 4 primary levels across all routes. A 5th muted level for supporting text is acceptable. |
| D5 | **Alignment grid compliance** | For each page: do all section headings share the same left edge? Do all form labels share the same left edge? Do all input/value elements share the same left edge? | Yes to all three questions on every page. |
| D6 | **Cross-page spatial consistency** | When navigating between any two pages, does the content left-margin, section heading position, and primary content area start at the same horizontal position? | Yes for all page transitions. |
| D7 | **Sidebar chrome** | Number of bordered card/panel elements in the sidebar | Zero. Sidebar navigation uses text items only, no bordered containers. |
| D8 | **Spacing scale adherence** | All spacing values (margin, padding, gap) between content elements follow a defined scale | All spacing values are multiples of the base unit (8px). No ad-hoc values. |

**Reporting requirement:** When marking a P89–P92 task done, the agent must report specific measurements for each relevant depth criterion — not generic "passed criteria 1-7" statements. Example: "Dashboard has 4 top-level sections (D1 pass), dominant workspace occupies ~65% of viewport (D2 pass), zero duplicated content blocks (D3 pass)."

**Playwright requirement (mandatory):** Every recovery task must use Playwright-based screenshots of all affected routes and states BEFORE making changes (baseline documentation) and AFTER changes (measurement verification). The agent must derive concrete measurements and route-specific observations from those screenshots. A task MUST NOT be marked done without screenshot evidence. Read the skill at `/Users/yuvrajmuley/.codex/skills/playwright/SKILL.md` before starting any recovery task.

**Complete UI surface coverage — no route or state left behind:**

The following table defines the COMPLETE scope of the historical P89–P93 improvement programme. It remains the baseline route/state coverage for the later enterprise recovery audit and for the broader `P100–P106` recovery work.

| Surface | Route Path | Dynamic States Required |
|---------|-----------|------------------------|
| Dashboard | `/` | First-run state (unconfigured); configured state (with traffic) |
| Capabilities | `/capabilities` | Default list; `/capabilities#<capability-id>` (anchor scroll) |
| Setup | `/setup` | Fresh/empty; `/setup?welcome=datadog`; `?welcome=elastic`; `?welcome=loki`; `?welcome=otlp`; `?welcome=local`; partially completed |
| Recipes | `/recipes` | Default (first recipe selected); customize mode active; apply success |
| Learn | `/learn` | Default; `/learn#tutorials`; `/learn#api-explorer`; tutorial preview loaded |
| Channels | `/channels` | Default (loaded); empty/loading |
| Outputs | `/outputs` | Empty (no destinations); with destinations; add-destination form open |
| Event Inspector | `/events` | Empty (no events); with events captured; filter applied |
| Payload Simulator | `/simulator` | Awaiting input; with simulation result |
| Delivery & Controls | `/delivery` | Default; paused channel state |
| Spillover Ops | `/spillover` | Healthy/idle; backlogged/recovering |
| Metrics & Alerts | `/metrics` | Default; with active alerts |
| Reusable Config | `/reuse` | Empty library; with templates defined |
| Processing | `/processing` | Empty library; with processors defined |
| Configuration | `/configuration` | Default editor; unsaved draft; validation errors |
| Global shell | sidebar + topbar | Sidebar open (mobile overlay); sidebar closed (desktop) |
| Legacy alias | `/ui-legacy/*` | `/ui-legacy/`, `/ui-legacy/setup`, `/ui-legacy/channels`, `/ui-legacy/learn` |

### 11.9 P93 Information Architecture Standards

<!-- Changed 2026-04-03: added after full codebase walkthrough and screenshot analysis confirmed that P89–P92 visual architecture work leaves a class of UX problems that visual criteria cannot detect or fix. -->

P93 addressed the information architecture (IA) dimension of enterprise-grade UI quality in the original post-P92 plan. It remains useful as historical context, but it is now **superseded** by the broader recovery programme because the audit found that navigation, page purpose, and user-journey issues are tightly coupled to shell architecture, typography, page templates, and dense-surface composition.

#### 11.9.1 IA Quality Criteria (P93)

All P93 tasks must satisfy these criteria in addition to the P89–P92 visual criteria:

| # | Criterion | Measurement | Pass Threshold |
|---|-----------|-------------|----------------|
| IA1 | **Nav label legibility** | Can a first-time user predict what a page does before clicking its nav label? | Yes for every nav item. No label may require product knowledge to decode. |
| IA2 | **Page single purpose** | Does each page have exactly one primary job that can be stated in one sentence? | Yes for every page. A page that serves multiple distinct user jobs fails. |
| IA3 | **Cross-page content duplication** | Does the same content (tutorials, recipes, capability listings) appear on more than one page? | Zero cross-page content duplication. If content is needed on two pages, one is canonical and the other links to it. |
| IA4 | **User journey legibility** | Can a new user determine what to do next after completing the primary action on each key page? | Yes for Setup, Event Inspector, and Outputs — each must have an explicit in-page CTA pointing to the logical next step. |
| IA5 | **First-run CTA clarity** | On the Dashboard first-run state, is there exactly one visually dominant primary action? | Yes. Exactly one primary CTA (Setup wizard). Partner paths are secondary. |

#### 11.9.2 Navigation Constraints (P93-T1)

- **URL paths do not change.** The 15 operator route paths (/reuse, /processing, /delivery, /spillover, etc.) remain unchanged for backward compatibility. Only display labels change: `NAV_ITEMS` label text, `<PageHeader>` title/eyebrow, and cross-page link display text.
- Maximum 14 nav items in the sidebar after any merges
- All nav labels must be self-explanatory without product context
- Sidebar must not contain bordered card/panel elements after P89-T3 (confirmed by D7)
- Sidebar's setup progress must be expressed as a single compact text indicator, not a multi-element dashboard widget
- No compatibility footnotes or internal migration notes in the sidebar

#### 11.9.3 Page Purpose Constraints (P93-T2)

- The Learn page's sole purpose after P93-T2: answer "How do I...?" questions and expose the live API explorer
- The Recipes page's sole purpose after P93-T2: let operators apply a scenario-backed config; tutorials are a subordinate secondary path, not a competing primary surface
- No tutorial cards on the Learn page after P93-T2
- API explorer occupies ≥60% of Learn page main content area (D2 pass)

#### 11.9.4 User Journey Handoff Constraints (P93-T3)

- Each of the following page states requires an explicit in-page CTA to the next logical step:
  - Dashboard first-run state → Setup wizard (primary CTA, visually dominant)
  - Setup final step success → send a test request (inline instruction with sample command)
  - Event Inspector with captured traffic → add an output destination → Outputs
  - Outputs with first destination configured → verify delivery posture → Channels
- These CTAs must be in-page success-state elements, not hidden behind nav, sidebar, or topbar links

### 11.10 Enterprise UI Recovery Architecture (P100–P106) — Historical Partial Success

The `P99` audit established that Aetheros still needs a more opinionated architecture for shell/navigation, typography, page templates, dense operational surfaces, and review/config screens. `P100–P106` materially improved the product but the 2026-04-04 re-audit (Section 8 of `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`) concluded they did not certify it as enterprise-grade. **The `P106-T2` "no further UI changes required" conclusion is invalidated.** The active path forward is Section 11.11.

#### 11.10.1 Shell and Navigation Model

- The sidebar must communicate user jobs, not internal product taxonomy.
- Groupings must read as a workflow model with clearer emphasis on the install → verify → deliver journey.
- The shell must visually frame content, not compete with it through utility chrome or overloaded contextual blocks.
- Route names must be legible without product knowledge.

#### 11.10.2 Typography System Standards

- Replace the current type stack with a more polished enterprise-grade family that carries authority in dense operational UIs.
- Use a strict hierarchy for: page title, section heading, body copy, metadata/helper text, counters, inline status, and code/config text.
- Long-form content routes must rely on typographic hierarchy to reduce fatigue, not on extra containers.
- Dense operational pages must treat metadata and counters as part of a deliberate system, not as ad-hoc small text.

#### 11.10.3 Grid, Alignment, and Density Rules

- Every route must share one cross-page alignment grid that governs headers, section starts, rows, form labels, and supporting rails.
- Density should be intentional: no page should feel simultaneously empty in the main workspace and crowded in its supporting regions.
- Secondary content belongs behind disclosure, in subordinate rails, or in compressed inline patterns when it is not the primary task.

#### 11.10.4 Container Usage Rules

- Borders and cards are not the default structure.
- Use typographic grouping, spacing, and row architecture first.
- Large bordered surfaces are reserved for high-value evidence or editing workspaces, not for every section.
- Nested bordered sections inside larger bordered panels are prohibited on all recovery routes.

#### 11.10.5 Dense Operational Surface Patterns

- Dashboard, Channels, Event Inspector, Delivery, Spillover, Metrics, and Simulator must use purpose-built operational patterns rather than stacked content sections.
- Data rows, filters, counters, and supporting summaries must work together as one designed system.
- The first scan should reveal the route's primary operational story within seconds.

#### 11.10.6 Guided Workflow and Review Patterns

- Setup, Outputs, Configuration, Templates, and Transforms must feel like premium authoring workflows.
- Review-before-apply states must combine summary, evidence, code/config treatment, and action hierarchy.
- Raw JSON/YAML blocks are supporting evidence, not the whole composition.

#### 11.10.7 Canonical Page Templates

The recovery programme standardizes these route templates:

- **Dashboard / runtime overview:** one dominant operational story plus compressed secondary modules
- **Dense operations surface:** scannable primary evidence table/list with subordinate filters and summaries
- **Catalog / discovery surface:** high-scan listing with strong grouping and comparison rhythm
- **Guided setup / authoring surface:** dominant authoring column with compressed contextual support
- **Config review surface:** summary + evidence + code/config review + action confirmation

#### 11.10.8 Recovery Evidence Requirements

Every `P100–P106` task must:

- start from `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`
- use the audit screenshots in `output/playwright/ui-recovery-audit-2026-04-03/` as the baseline
- capture new before/after screenshots for all affected routes and states
- report route-specific improvements in navigation clarity, hierarchy, alignment, density control, and container reduction
- avoid generic pass claims without concrete evidence

### 11.8 Historical P89–P93 Implementation Phases

P89–P92 addressed structural layout architecture and composition problems that P80's CSS-level work could not fix, and the original P93 plan attempted to finish the remaining IA work. `P100–P106` materially improved the product but did not close the enterprise-quality gap (see Section 11.11). All of these sections are retained as historical roadmap context only. The active path forward is now the **Recovery II programme (`P110–P119`)** described in Section 11.11.

| Phase | Tasks | Routes in Scope | Focus |
|-------|-------|-----------------|-------|
| P89 | 3 tasks | **T1:** Dashboard, Channels, Delivery & Controls, Spillover Ops, Metrics & Alerts. **T2:** Setup, Outputs, Configuration, Reusable Config, Processing. **T3:** Capabilities, Recipes, Learn, Event Inspector, Payload Simulator, global shell. | **Layout architecture reset** — reduce runtime surfaces to ≤5 sections, fix authoring two-column duplication, reset discovery/shell/sidebar layout. **Learn note:** API explorer becomes dominant workspace; tutorial grid stays on Learn but visually subordinate (full migration to Recipes is P93-T2). |
| P90 | 2 tasks | All 16 routes | **Typographic/alignment grid** — strict four-level type scale, cross-page alignment grid enforcement across all routes |
| P91 | 2 tasks | **T1:** All 16 routes. **T2:** Dashboard, Setup, Configuration, Outputs, Reuse, Processing, Event Inspector, Channels, Capabilities, Recipes, Learn. | **Content composition** — dominant workspace enforcement on every route, progressive disclosure for secondary content |
| P92 | 2 tasks | All 16 routes | **Spacing + final audit** — spacing scale normalization, edge state refinement, comprehensive Playwright CLI screenshot audit at 1440px and 768px for every route |
| P93 | 3 tasks | Historical only | **Superseded.** The audit found that the original IA slice was too narrow. Its concerns are now absorbed by `P100`, `P104`, and `P105` inside the broader recovery programme. |

### 11.11 Enterprise UI Recovery II Architecture (P110–P119)

<!-- Added 2026-04-04: Re-audit found P100–P106 materially improved the UI but did not certify it. P106-T2 is invalidated. P110–P119 are the corrected active path. -->

The 2026-04-04 re-audit (`docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`, Section 8) found that the product remains structurally bloated, visually passive, navigation-heavy, and over-claimed as complete. `P110–P119` correct these problems with a stronger structural programme and measurable acceptance criteria.

#### 11.11.1 Corrected Shell Model

- Desktop primary nav capped at **10 destinations**.
- `/channels`, `/metrics`, `/spillover`, `/reuse`, `/processing`, and `/configuration` preserved as deep-link aliases or contextual tabs rather than primary sidebar items.
- Mobile drawer fits within **one screen** before scroll.
- Shell chrome above page content stays below **96px** on desktop.

#### 11.11.2 Route Hierarchy

- **Primary routes** (visible in sidebar): Dashboard, Setup, Outputs, Events, Capabilities, Recipes, Learn, Simulator, Delivery, Channels (max 10).
- **Secondary routes** (deep-link aliases, contextual tabs, or subnav): Metrics, Spillover, Reuse, Processing, Configuration.
- All existing URLs remain functional as deep-link aliases.

#### 11.11.3 Typography System

- **Primary UI face:** `Geist Sans` (bundled).
- **Code/config face:** `IBM Plex Mono` (already bundled).
- **Explicit roles:** page title, section heading, body copy, metadata/helper text, label, counter, inline status, code/config.
- **One left-edge grid** enforced across headers, rails, forms, and dense rows.

#### 11.11.4 Page-Template Rules

- Dashboard/Setup/Configuration/Capabilities/Recipes/Learn have **at most 4 above-the-fold modules**.
- Support rails stay at or below **24% width**.
- Nested chrome is eliminated.
- **Summary-before-code** ordering on all review surfaces.

#### 11.11.5 Border Budget

- Borders and cards are not the default structure.
- Large bordered surfaces reserved for high-value evidence or editing workspaces only.
- Nested bordered sections inside larger bordered panels are prohibited.

#### 11.11.6 Dense-Surface Patterns

- Event Inspector, Channels, Delivery, Spillover, Metrics, and Simulator use **purpose-built operational patterns** (not stacked content sections).
- Data rows, filters, counters, and supporting summaries work together as one designed system.
- The first scan reveals the route's primary operational story within seconds.

#### 11.11.7 Measurable Criteria (R1–R8)

These replace the earlier D1–D8 depth criteria and the invalidated P106-T2 certification:

| ID | Criterion | Target |
|---|---|---|
| R1 | Primary nav destination count | ≤10 |
| R2 | Shell chrome height budget (desktop) | ≤96px above page content |
| R3 | Dominant workspace width | ≥70% on authoring/review routes, ≥65% on ops routes |
| R4 | Duplicated summary blocks above the fold | Zero |
| R5 | Above-the-fold module count on key routes | ≤4 |
| R6 | Summary-before-code ordering on review surfaces | 100% compliance |
| R7 | Mobile drawer scanability | One-screen before scroll |
| R8 | Route-specific CTA clarity | Dashboard/Setup/Outputs/Recipes each have one dominant CTA |

#### 11.11.8 Recovery II Evidence Requirements

Every `P111–P119` implementation task must:

- Start from the 2026-04-04 re-audit evidence in `output/playwright/ui-recovery-audit-2026-04-04/`
- Capture both full-page and viewport screenshots at `1440x1600` and `430x1200` for affected routes
- Report before/after notes with section counts, focal ratios, and duplication counts
- Measure against R1–R8 criteria where applicable
- Preserve backend/API behavior and existing route URLs
- When the sidebar is simplified, old paths become deep-link aliases or contextual tabs rather than breaking links

#### 11.11.9 Recovery II Programme Overview

| Phase | Objective | Scope |
|---|---|---|
| `P110` | Truth reset and roadmap correction | Docs only — this pass |
| `P111` | Shell navigation and route architecture recovery | `shell.tsx`, `navigation-model.ts`, `app.tsx`, `route-manifest.tsx`, `styles.css`, shell tests |
| `P112` | Typography and alignment system replacement | `styles.css`, shared UI components, page headers, table rows, authoring primitives |
| `P113` | Shell/page-template/container reset | `components/page-templates.tsx`, `shell.tsx`, `styles.css`, route wrappers |
| `P114` | Dashboard first-impression rebuild | `dashboard-page.tsx`, overview helpers, shell handoff text |
| `P115` | Runtime operations surface recovery | Events, Channels, Delivery, Spillover, Metrics, Simulator route files plus shared row/table/status helpers |
| `P116` | Guided workflow recovery | `setup-page.tsx`, `outputs-page.tsx`, `components/authoring.tsx`, related shared styles/tests |
| `P117` | Policy library and config-review recovery | `reuse-page.tsx`, `processing-page.tsx`, `configuration-page.tsx`, `page-templates.tsx`, shared code/review components |
| `P118` | Discovery, catalog, and help recovery | Capabilities, Recipes, Learn route files, help/capability content helpers, shared catalog primitives |
| `P119` | Final token polish, responsive hardening, and certification | `styles.css`, shared UI primitives, shell/tests, audit outputs, docs |
