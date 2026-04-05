# PlugCore Master Plan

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
| Proxy Core | Node.js `http`/`https` modules | Matches the current custom proxy manager and response-capture behavior |
| HTTP Server | Node.js `http` module | Direct control over request lifecycle |
| Admin API | `fastify` | Lightweight control plane surface |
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

### 15.72 Enterprise Security Posture and IAM Foundation

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P82-T1 | Secure-by-default admin posture evaluation | P81-T4 | Evaluate and document a path toward secure-by-default admin behavior. Options: (1) auto-generate a random admin key on first startup when none is configured and print it to stdout (like Jupyter); (2) bind admin to `127.0.0.1` by default and require explicit opt-in for network exposure; (3) require explicit `admin.auth.allowUnauthenticated: true` to disable auth. Implement the chosen approach and update `docs/SECURITY_HARDENING.md`. The change must not break existing zero-config local development workflows. | `npm run lint`, `npm run build`, `npm test`. Verify local `npx plugcore` still works without config changes. |
| P82-T2 | RBAC foundation and scoped admin tokens | P82-T1 | Design and implement a basic role-based access control layer for the admin API. At minimum: (1) define `admin` and `viewer` roles where `viewer` can read all endpoints but cannot perform mutations; (2) allow API keys to be configured with a role; (3) enforce role checks in the existing `preHandler` auth hook alongside the existing mutating-operation check; (4) document role definitions and key configuration in `docs/SECURITY_HARDENING.md`. | Add focused regressions for viewer-role rejection on mutation endpoints and acceptance on read endpoints. `npm run lint`, `npm run build`, `npm test`. |
| P82-T3 | CSRF threat model for browser auth flows | P82-T2 | Document the CSRF threat model for the browser auth flow introduced in P81-T1. If the chosen auth mechanism uses cookies or any browser-stored credential that is automatically attached to requests, implement CSRF protection (double-submit cookie, origin checking, or CSRF tokens). If the mechanism uses explicit headers (Bearer token from JS), document why CSRF is mitigated by the same-origin policy and the requirement for JS-initiated requests. Update `docs/SECURITY_HARDENING.md`. | Add focused regressions if CSRF tokens are implemented. `npm run lint`, `npm run build`, `npm test`. |
| P82-T4 | Supply chain and SBOM documentation | P82-T3 | Add supply chain security documentation: (1) generate an SBOM (CycloneDX or SPDX) from the project's dependency tree and add it to the build artifacts; (2) add `npm audit` to CI or document the audit policy; (3) document the dependency pinning and update strategy; (4) add a `SECURITY.md` file with vulnerability reporting instructions. | Verify SBOM generation runs successfully. `npm run lint`, `npm run build`, `npm test`. |

---

## Documentation Consistency and Staleness Cleanup (P83)


> Multiple documentation files contain stale content that can mislead both human readers and agents. V1 problem statements in `docs/UI_BACKEND_ARCHITECTURE.md` §3 read as current issues despite being resolved by P64-P68. The reusable agent prompt in §10 still references P68/P66 as future work. Cross-reference numbering for design standards differs between docs. The progress tracker contains references to old file paths. HTML comment change logs in both docs have grown to the point where they impair readability.

### 15.73 Documentation Consistency and Staleness Cleanup

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P83-T1 | UI_BACKEND_ARCHITECTURE V1 banner and agent prompt update | P119-T2 | (1) Add a prominent "Historical context — resolved by V2 migration" banner at the top of `docs/UI_BACKEND_ARCHITECTURE.md` §3 so readers do not mistake V1 problems for current issues. (2) Update the reusable agent prompt in §10 to reflect current state: replace "it will be removed in P68" with "the legacy renderer was removed in P68 — do not reintroduce custom rendering"; replace "once P66 has shipped them" with "Backend services must depend on plugin-facing interfaces (shipped in P66)"; add a note that the React UI must attach admin credentials when auth is configured; clarify that `src/shared/api-types.ts` is a composition layer over generated types, not a forbidden file. | Verify no outdated future-tense references to P66/P68 remain in the agent prompt. `npm run lint`, `npm run build`. |
| P83-T2 | Cross-reference numbering and design standards deduplication | P83-T1 | Align the design standards section numbering between `docs/MASTER_PLAN.md` §11.3.1 and `docs/UI_BACKEND_ARCHITECTURE.md` §11. Choose one as the source of truth and make the other a cross-reference. Ensure `AGENTS.md` and all P80 task descriptions reference the canonical location consistently. | Grep for "11.3" and "Section 11" across all docs to verify consistency. |
| P83-T3 | Progress tracker stale path and historical cleanup | P83-T2 | (1) Audit the progress tracker task table for references to old file paths (e.g., `src/ui/operator-ui/`) and update to current paths or mark as historical context. (2) Consolidate the HTML comment change log: move the per-change `` entries into a "Document Change History" appendix at the bottom and keep the main body current-only. Apply the same consolidation to `docs/UI_BACKEND_ARCHITECTURE.md`. | Verify the doc bodies read as current-state descriptions without requiring readers to mentally filter past-tense comments. |

---

## Test Coverage Expansion for Authenticated and Enterprise Scenarios (P84)


> The Playwright harness (`tests/e2e/operator-ui.spec.ts`) covers 3 flows: dashboard first-run guidance, setup onboarding, and config-history rollback — all without admin auth. No E2E scenario verifies that the secured admin + UI integration works. UI guardrail tests assert CSS hooks but not accessibility, i18n, or visual snapshots. Enterprise buyers expect broader regression coverage before trusting a product with their production traffic.

### 15.74 Test Coverage Expansion for Enterprise Scenarios

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P84-T1 | Playwright E2E under admin auth | P81-T1 | Add Playwright E2E tests that run against a PlugCore instance with admin API keys configured. At minimum: (1) verify the browser auth flow works end-to-end (key entry, authenticated mutation, 401 recovery); (2) verify all existing E2E scenarios pass with auth enabled; (3) verify that mutation endpoints fail with 401 when the browser has no stored credentials. | Run `npm run test:e2e` with auth-enabled fixture. `npm run lint`, `npm run build`, `npm test`. |
| P84-T2 | Broader route E2E coverage | P84-T1 | Expand Playwright E2E coverage beyond the 3 existing flows. Add tests for at minimum: metrics page, delivery/channels page, event inspector search, rules CRUD, recipes apply, learn hub navigation, and capabilities page. Each test must verify the route loads, displays expected data structure, and responds to user interaction. | Run `npm run test:e2e`. `npm run lint`, `npm run build`, `npm test`. |
| P84-T3 | Accessibility (WCAG) test foundation | P84-T2 | Add a basic accessibility testing foundation. At minimum: (1) integrate `@axe-core/playwright` into the E2E harness; (2) add an accessibility audit step to at least the dashboard, setup, and configuration E2E flows; (3) document the WCAG conformance target (AA minimum) and the list of known violations to be addressed. Do not block on fixing all violations — document them and establish the testing gate for future work. | Run accessibility audit as part of `npm run test:e2e`. `npm run lint`, `npm run build`, `npm test`. |

---

## Core Proxy and Admin Concurrency/Safety Hardening (P85)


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


> The proxy and delivery systems accept URLs from configuration and plugins without validating against internal network access. A misconfigured or malicious transport destination can reach cloud metadata endpoints (`169.254.169.254`), internal services, or localhost. Additionally, `X-Forwarded-For` parsing trusts arbitrary header values without IP format validation, enabling log poisoning and rule bypass.

### 15.77 SSRF and Input Validation Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P87-T1 | Block SSRF in proxy and delivery transport URLs | P79-T3 | (1) Add a shared URL validation utility that rejects URLs pointing to private IP ranges (RFC 1918), link-local (169.254.x.x), loopback (127.0.0.0/8, ::1), and cloud metadata endpoints. (2) Apply this validation in `src/core/proxy.ts` `parseTargetUrl()`, `src/plugins/logging/transport-security.ts` URL validation, and `src/plugins/logging/http-delivery-sink.ts` destination URL resolution. (3) Make the blocklist configurable with an explicit opt-out for legitimate internal destinations (`allowInternalTargets: true`). | Add focused regressions: verify 169.254.169.254, 127.0.0.1, 10.0.0.0/8 URLs are rejected by default. Verify opt-out works. `npm run lint`, `npm run build`, `npm test`. |
| P87-T2 | X-Forwarded-For IP validation and log poisoning prevention | P87-T1 | (1) Validate `X-Forwarded-For` candidate values against IP format (IPv4 or IPv6) before accepting them as `clientIp`. Non-IP values fall back to `remoteAddress`. (2) Document the `trustProxy` threat model in `docs/SECURITY_HARDENING.md`: what happens when an attacker controls the header, what the operator should configure. | Add focused regressions: verify non-IP XFF values are rejected, verify IPv6 XFF works. `npm run lint`, `npm run build`, `npm test`. |
| P87-T3 | Config file path traversal and proxy header injection hardening | P87-T2 | (1) Add path traversal validation to config file loading in `src/config/loader.ts:482,520`: `valueFile` references in secrets and TLS configs are passed to `fs.readFileSync` without checking for `..` or symlink-based escapes. Resolve the path and verify it stays within the expected config root. (2) Add similar validation for cert/key file paths imported via FluentBit interop (`src/config/interop/fluentbit.ts:453-456`). (3) Validate the proxy target `host` header in `src/core/proxy.ts:153` against CRLF injection — reject hosts containing `\r` or `\n` characters. (4) Add path traversal check for CLI config file path argument (`src/cli/commands/config.ts:49-77`). | `npm run lint`, `npm run build`, `npm test`. |

---

## React UI Robustness and Error Resilience (P88)


> The React operator UI has no error boundaries — a single component runtime error crashes the entire dashboard. The API client (`requestJson`) uses `fetch()` with no timeout or `AbortController`, meaning a hung backend causes the UI to freeze indefinitely. API response data is accessed without null checks, and query cache is never invalidated on auth failures.

### 15.78 React UI Robustness and Error Resilience

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P88-T1 | Error boundaries and fetch timeout/cancellation | P79-T3 | (1) Add React error boundary components at the route level in `app.tsx` so a crash in one page does not take down the entire UI — display a user-friendly error message with a retry action. (2) Add a configurable timeout (default 30s) to `requestJson` in `src/ui/react-app/src/lib/api.ts` using `AbortController`. (3) Cancel in-flight requests on component unmount for all mutation hooks. | Add focused regressions: verify error boundary catches render errors, verify timeout fires. `npm run lint`, `npm run build`, `npm test`. |
| P88-T2 | API response safety and SSE resilience | P88-T1 | (1) Add null-safe access patterns for all API response data in route pages — audit `dashboard-page.tsx`, `delivery-page.tsx`, `events-page.tsx`, `configuration-page.tsx`, and `simulator-page.tsx` for unsafe property access on potentially undefined nested fields. (2) Add query cache invalidation on 401/403 responses so stale authenticated data is not displayed after credential expiry. (3) Add a maximum SSE reconnection attempt limit (default 20) with exponential backoff before showing a "connection lost" banner. | `npm run lint`, `npm run build`, `npm test`. |
| P88-T3 | Destructive action confirmation, form validation, and event pagination | P88-T2 | (1) Add confirmation dialogs for all destructive operations: clear event inspector, rollback config, pause/resume delivery, delete rules, purge spillover. Currently only `learn-page.tsx` has `window.confirm()` — all other destructive actions execute immediately with no confirmation. (2) Add inline form validation with error display on all authoring forms (Setup, Outputs, Configuration, Rules) before submission — currently forms rely entirely on server-side validation. (3) Replace the hard-coded event limit of 120 in `events-page.tsx:426` (recentEventsQueryOptions) with a configurable limit and add a "Load more" button or infinite scroll so operators can review older traffic. | `npm run lint`, `npm run build`, `npm test`. |

---

## Dependency Security Patching (P94)


> `npm audit` confirms 4 active vulnerabilities: **path-to-regexp** (HIGH: ReDoS via sequential optional groups and multiple wildcards, GHSA-27v5-c462-wpq7 + GHSA-j3q9-mxjg-w52f), **lodash** (HIGH: code injection via `_.template` + prototype pollution via `_.unset`, GHSA-r5fr-rjxr-66jc + GHSA-f23m-r3pf-42rh), **fastify** (MODERATE: request.protocol/host spoofable via X-Forwarded-Proto/Host headers from untrusted connections, GHSA-444r-cwp2-x5xf), **brace-expansion** (MODERATE: zero-step sequence causes process hang and memory exhaustion, GHSA-f886-m6hf-6m8v). All 4 are fixable via `npm audit fix` without breaking changes.

### 15.79 Dependency Security Patching

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P94-T1 | Patch critical npm dependency vulnerabilities | — | Run `npm audit fix` to patch all 4 active vulnerabilities. Verify `npm audit` reports 0 high/critical findings after the fix. Confirm full test suite passes with no regressions introduced by version bumps. If any fix introduces a breaking change, resolve it before marking done. | `npm audit`, `npm run lint`, `npm run build`, `npm test`. |
| P94-T2 | Add npm audit gate to CI/build pipeline | P94-T1 | Add `npm audit --audit-level=high` as a step in the build pipeline (package.json `pretest` or `prebuild` script, or CI YAML). Document the policy in SECURITY.md with instructions for how to handle fixable vs. accepted vulnerabilities. | Verify the audit script is invoked automatically during `npm test` or `npm run build`. |

---

## Code Quality and Maintainability Hardening (P95)


> The rules engine at `src/rules/matchers.ts:44` compiles user-supplied glob patterns to `new RegExp()` without ReDoS validation — unlike masking which uses `safe-regex2`. The same `as unknown as T` double-cast pattern that P85-T4 addresses in `src/admin/services/events.ts` also exists in at least 5 other locations across the codebase. Five files exceed 1,000 LOC with high cyclomatic complexity, increasing the risk of maintenance errors and making automated testing harder.

### 15.80 Code Quality and Maintainability Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P95-T1 | Rules engine ReDoS validation and regex caching | P79-T3 | (1) Add `safe-regex2` validation at `src/rules/matchers.ts:44` before calling `new RegExp()` — throw a descriptive error if the compiled glob pattern is unsafe, matching the pattern already used in `src/plugins/logging/masking.ts:88`. (2) Cache compiled regex instances per pattern string so each unique glob pattern is compiled exactly once and reused across requests; invalidate the cache on rule configuration change. | Add focused regressions: verify unsafe glob patterns are rejected at rule compile time, verify regex cache hit/miss rates. `npm run lint`, `npm run build`, `npm test`. |
| P95-T2 | Codebase-wide unsafe `as unknown as T` type cast audit | P85-T4 | (1) Audit and replace **all 37 remaining** `as unknown as T` double casts outside of `src/admin/services/events.ts` (which P85-T4 covers). Confirmed locations: `src/ui/react-app/src/lib/runtime.ts` (3), `src/ui/react-app/src/routes/configuration-page.tsx` (3), `src/ui/react-app/src/routes/setup-page.tsx` (1), `src/plugins/logging/simulation.ts` (4), `src/plugins/logging/config-resolution.ts` (4), `src/plugins/logging/runtime-state.ts` (6), `src/plugins/logging/preflight.ts` (2), `src/plugins/logging/sinks.ts` (2), `src/plugins/logging/spillover-operations.ts` (1), `src/plugins/logging/plugin-runtime-controls.ts` (2), `src/cli/quick-start.ts` (1), `src/admin/services/rules.ts` (1). (2) Replace each with a proper type guard, discriminated union, or schema-validated assertion. No `as unknown as` casts should exist anywhere in the codebase after this task. | `npm run lint`, `npm run build`, `npm test`. |
| P95-T3 | Large file decomposition | P95-T2 | Decompose the 5 files exceeding 1,000 LOC: (1) `src/plugins/logging/preflight.ts` (1,367 LOC) — extract logical check groups into focused sub-modules. (2) `src/plugins/logging/simulation.ts` (1,317 LOC) — extract event transformation and rendering into sub-modules. (3) `src/plugins/logging/config-resolution.ts` (1,171 LOC) — extract per-transport resolution branches. (4) `src/ui/react-app/src/routes/setup-page.tsx` (1,693 LOC) — extract wizard steps into sub-components. (5) `src/ui/react-app/src/routes/configuration-page.tsx` (1,078 LOC) — extract editor and preview panels. Target: no file exceeds 600 LOC after decomposition. | `npm run lint`, `npm run build`, `npm test`. No behavioral changes — decomposition only. |

---

## Developer Tooling and Lint Hardening (P96)


> `eslint.config.js` is bare-minimum: only `eslint.configs.recommended` + `tseslint.configs.recommended`. Critical missing rules include `react-hooks/exhaustive-deps` (catches missing useEffect dependencies, a common source of real bugs), `react-hooks/rules-of-hooks`, and `jsx-a11y/*` accessibility rules. The CLI (`src/cli/commands/`) has 50+ `console.log` calls — for an enterprise observability product, the CLI's own output should use structured logging; `pino` is already a project dependency.

### 15.81 Developer Tooling and Lint Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P96-T1 | ESLint rule expansion for React, accessibility, and hooks | P88-T2 | (1) Add `eslint-plugin-react-hooks` to `eslint.config.js` with `react-hooks/recommended` rules, including `exhaustive-deps` set to `error`. (2) Add `eslint-plugin-jsx-a11y` with `jsx-a11y/recommended` rules. (3) Fix all new lint violations surfaced by the added rules — do not suppress with `eslint-disable` unless there is a documented reason. | `npm run lint` must pass with zero errors/warnings after fixes. `npm run build`, `npm test`. |
| P96-T2 | CLI structured logging migration | P96-T1 | Replace **all 100** `console.log` / `console.error` calls across **all 4 CLI command files**: `src/cli/commands/plugins.ts` (47 calls), `src/cli/commands/start.ts` (38 calls), `src/cli/commands/config.ts` (8 calls), and `src/cli/commands/status.ts` (7 calls) with a pino logger instance configured for human-friendly terminal output (using `pino-pretty` in TTY contexts, plain JSON otherwise). The original task description only mentioned plugins.ts and config.ts — start.ts and status.ts were missed. The CLI logger must not interfere with the admin server's pino instance. Also add bounds validation on the CLI `--port` option (`src/cli/commands/start.ts:29-31`) — currently accepts any value including negatives, zero, and values above 65535. | `npm run lint`, `npm run build`, `npm test`. Manually verify CLI output is still readable in a terminal. Verify invalid port values are rejected with a descriptive error. |

---

## Performance Optimization (P97)


> Config policy resolution computes rule → policy mappings on each proxied HTTP request. Since the rule set only changes when the operator saves a new config, the computed mappings can be cached with simple invalidation on config change. The `src/redis/` directory is an empty artifact from when PlugCore had Redis-backed dynamic config — it should be removed to avoid confusion.

### 15.82 Performance Optimization

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P97-T1 | Policy resolution caching with config-change invalidation | P86-T2 | Add an LRU cache for compiled rule-to-policy mappings in the policy resolution hot path. Cache key: config version hash or rule set hash. Invalidate on config change events (which already emit via SSE and trigger runtime reload). Target: repeated requests with the same rule context should hit the cache after the first evaluation. | Add a benchmark test confirming cache hit rate >95% under steady-state traffic with no config changes. `npm run lint`, `npm run build`, `npm test`. |
| P97-T2 | Remove stale src/redis/ references | — | The `src/redis/` directory was already deleted during the 2026-04-03 codebase audit. Remaining work: grep for all references to `src/redis`, `redis/`, or `RedisConfig` across `src/`, `tests/`, `docs/`, `config/`, and `AGENTS.md` and remove any beyond the P97-T2 task description itself. Update Section 7 of this document to remove the `[redis/]` legacy note. | `npm run lint`, `npm run build`, `npm test`. Confirm no stale references remain. |
| P97-T3 | Proxy, plugin, and rule engine benchmarking suite | P97-T1 | The `benchmarks/` directory contains only a diagnostic utility and runner shell — **zero actual benchmarks exist**. Add benchmarks for: (1) proxy forwarding throughput (requests/second at various body sizes), (2) plugin pipeline execution time (single plugin, multi-plugin), (3) request body buffering performance, (4) rule engine matching latency with 10/100/500 rules, (5) response time percentiles (p50/p95/p99) under sustained load. Use the existing `benchmarks/run.ts` harness. Document baseline numbers in `benchmarks/README.md`. | Run benchmarks successfully. Results must include req/s, p50/p95/p99 latency, and memory usage. |

---

## Frontend Polish for Enterprise UX (P98)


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


> The core proxy and plugin pipeline track per-request timing in `ctx.timing.pluginDurations` but never aggregate or export this data. There are no request/response body size histograms, no error category breakdowns, and no plugin execution metrics visible to operators. For a product that sells observability, this is a credibility gap.

### 15.84 Observability Metrics and Monitoring Foundation

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P107-T1 | Request/response metrics aggregation and export | P85-T5 | (1) Add aggregated proxy metrics: request rate, response time histogram (p50/p95/p99), request/response body size histogram, error rate by category (timeout, connection refused, upstream 5xx, client abort). (2) Expose these metrics via the existing admin API `/metrics` endpoint and SSE channel. (3) Add plugin pipeline metrics: per-plugin hook execution time, per-plugin error rate, hook timeout rate. (4) All metrics should be available to the operator UI metrics page. | `npm run lint`, `npm run build`, `npm test`. Verify metrics are populated after proxy traffic. |
| P107-T2 | Config validation and rule engine metrics | P107-T1 | (1) Add config loading metrics: load time, validation error count, interop conversion success/failure. (2) Add rule engine metrics: rules evaluated per request, evaluation latency, cache hit rate (after P97-T1 ships). (3) Add config change event metrics: changes per hour, rollback count. | `npm run lint`, `npm run build`, `npm test`. |

---

## Deployment Manifest and Build Hardening (P108)


> The `deploy/kubernetes-sidecar.yaml` manifest has aggressive resource limits (32Mi/64Mi for the app, 128Mi/512Mi for the sidecar) with no load-testing justification, no network policies, no pod disruption budgets, and no affinity rules. The Vite build emits a single 571KB JS chunk — far above the recommended 500KB threshold — with no dynamic imports or code splitting. The Dockerfile uses a single-stage build.

### 15.85 Deployment Manifest and Build Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P108-T1 | Kubernetes manifest hardening | — | (1) Add a NetworkPolicy to `deploy/kubernetes-sidecar.yaml` restricting ingress to the proxy port and admin port only. (2) Add a PodDisruptionBudget for the sidecar deployment. (3) Add resource tuning guidance as comments in the manifest (explain when to increase limits, what to monitor). (4) Add pod anti-affinity to spread sidecar replicas across nodes. (5) Add a `RESOURCE_TUNING.md` doc section in `docs/SRE_RUNBOOKS.md`. | `kubectl apply --dry-run=client` passes. `npm run lint`. |
| P108-T2 | Vite code splitting and Docker multi-stage build | P108-T1 | (1) Add dynamic `import()` for route-level code splitting in `src/ui/react-app/src/app.tsx` — each route page should be a lazy-loaded chunk. Target: no single chunk exceeds 200KB gzipped. The current single chunk is 571KB (161KB gzipped). (2) Update the Dockerfile to use multi-stage build: build stage (Node.js + npm), production stage (Node.js slim, non-root user, HEALTHCHECK instruction, minimal layers). (3) Add `.dockerignore` entries for `tests/`, `benchmarks/`, `docs/`, `review/`, `.playwright-cli/`, `output/`. | `npm run build` produces multiple route-level chunks. `docker build` succeeds. `npm run lint`, `npm run build`, `npm test`. |

---

## Config Validation and Input Safety Hardening (P109)


> Config loading accepts port numbers outside 1-65535, negative timeouts, zero body byte limits, and API keys of any length/format without validation. Environment variable number parsing via `parseInt`/`parseFloat` can produce `NaN` or `Infinity` without detection. The CLI API client (`src/cli/api-client.ts`) makes HTTP requests with no TLS certificate verification — a MITM can intercept admin credentials. CLI arguments for URLs and file paths are not validated before use.

### 15.86 Config Validation and Input Safety Hardening

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P109-T1 | Numeric range validation and API key format checks | P79-T3 | (1) Add range validation in `src/config/loader.ts:365-378` for all numeric config values: port (1-65535), timeouts (>0, ≤300000ms), maxRequestBodyBytes (>0, ≤100MB), maxResponseCaptureBytes (>0, ≤100MB). Reject invalid values with descriptive errors. (2) Validate parsed numbers from env vars (`src/config/loader.ts:105-111`) — reject `NaN`, `Infinity`, and negative values. (3) Add minimum length validation (≥16 chars) for admin API keys to prevent trivially weak secrets. (4) Add these validations to the JSON Schema in `config/schema/config.schema.json` where possible. | `npm run lint`, `npm run build`, `npm test`. Verify invalid values produce clear error messages. |
| P109-T2 | CLI API client TLS verification and URL validation | P109-T1 | (1) Enable TLS certificate verification in `src/cli/api-client.ts:4-88` by default — add a `--insecure` flag for explicit opt-out with a warning. Currently the CLI trusts all certificates, enabling MITM interception of admin credentials. (2) Validate CLI `--target` URL format before use — reject non-HTTP(S) protocols, missing host. (3) Validate CLI `--admin-url` for the same. | `npm run lint`, `npm run build`, `npm test`. |

---

## Operational Doc Maintenance (P125)


> `docs/PROGRESS_TRACKER.md` exceeded the safe single-pass read size for coding agents, which caused a confirmed task-selection regression during the 2026-04-04 audit. The tracker also carried a stale total row (`266 total / 191 done`) that did not match the actual dashboard phase rows. This phase archives historical completed detail into `docs/PROGRESS_ARCHIVE.md`, keeps the active tracker under 100KB, and forces a manual recount of the dashboard totals so future agents can trust the roadmap again.

### 15.99 Codebase actual bugs & integration gaps (P126)

This phase addresses the actual integration gaps between UI and backend and resolves bugs identified in the codebase.

| Task ID | Title | Dependencies | Acceptance Criteria | Validation |
|---------|-------|-------------|---------------------|------------|
| P126-T1 | Fix Configuration page export preview request spam | — | Fix the known issue where unsupported export preview requests spam the backend, leading to duplicate toasts (as noted in docs/UI_BACKEND_ARCHITECTURE.md). | Run focused UI regressions, `npm run lint`, `npm run build`, and `npm test`. |
| P126-T2 | Implement E2E tests for authenticated UI-Backend communication | — | Add comprehensive E2E tests (tests/e2e/operator-ui.spec.ts) verifying the secured admin + UI integration (Auth). This closes a critical gap for enterprise readiness. | `npm run test:e2e`, `npm run lint`, `npm run build`, `npm test`. |
| P126-T3 | Polish Setup 'Review' stage and onboarding reachability signals | — | Redesign the Setup 'Review' stage to use a structured summary instead of a raw JSON dump. Ensure onboarding status correctly and securely reflects real-time backend reachability signals. Polish partner-specific onboarding heroes for a better 'first-log' experience. | Manual browser review of the Setup flow, `npm run lint`, `npm run build`, `npm test`. |
