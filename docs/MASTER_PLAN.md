# Aetheros Master Plan

> **Version:** 4.7.2 · **Last Updated:** 2026-04-05
> **Active task:** P82-T4 (Supply chain and SBOM). All UI recovery phases (P80, P89–P92, P99–P106, P110–P119, P120–P124), admin auth (P81), and operational doc maintenance (P125) are complete. Historical detail in `docs/PROGRESS_ARCHIVE.md`.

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

Aetheros is a **drop-in observability sidecar** that gives any HTTP service structured, production-grade logging in under five minutes — without touching application code.

Point it at your backend, open the UI, and you immediately have structured request/response/error logs flowing to stdout, Datadog, Splunk, Elastic, Loki, or any OTLP collector. The built-in operator UI lets you configure everything visually, preview exactly how your logs will look before shipping them, and manage delivery health in real time.

**Core positioning:** Aetheros competes on **Developer Experience (DX)** and **time-to-first-log**, not on raw proxy throughput. Traditional log shippers (Vector, FluentBit, OTel Collector) are powerful but have terrible DX — blind YAML configs, no preview, no visual feedback. Aetheros is the observability tool where you can see what you're doing.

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
4. **Zero-Knowledge Start:** A user who has never heard of Aetheros should understand what it does and how to use it within 60 seconds of opening the UI
5. **Escape Hatches, Not Lock-In:** Support config import/export in standard formats (OTel, FluentBit) so teams never feel trapped
6. **One-Command Deploy:** `npx aetheros`, `docker run`, or a single YAML manifest — deployment is a solved problem
7. **Enterprise-Grade UI Quality:** The operator UI must present as polished, premium software — not a college project or prototype. A senior engineer evaluating Aetheros for enterprise adoption must not find the UI a liability. Every page must meet the enterprise design standards in Section 11.3.1: readable hierarchy, minimal chrome, restrained status communication, aligned composition, and a single dominant focal point. Functional correctness is table stakes; visual maturity is a first-class product quality gate.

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
- Not competing with Nginx/Envoy/HAProxy on raw proxy throughput — Aetheros is an observability sidecar, not an edge proxy

## 4. Assumptions

- Target backends speak HTTP/1.1
- Aetheros runs as a single process in front of one upstream target (sidecar model)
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
                 |               Aetheros               |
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

1. Aetheros accepts an HTTP request.
2. A `PlugContext` is created with request, response, timing, and trace metadata.
3. Logging rules are evaluated for the request.
4. The logging plugin emits request logs if enabled by policy.
5. The request is proxied upstream.
6. The logging plugin emits response or error logs.
7. The shaped event is written to local outputs and/or queued for remote delivery.

## 7. Repo Structure

```
aetheros/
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
    e2e/           [Playwright browser harness against real Aetheros/Admin stack]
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

Aetheros emits:

- `http.request`
- `http.response`
- `http.error`

Canonical events include request id, correlation id, trace ids, request metadata, response metadata, durations, enrichments, and optional captured payloads.

### 10.2 Schema Profiles

- `aetheros`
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
- `npx aetheros --target <url>` for instant zero-install usage

### 11.3 Operator UI

The operator UI is the **primary onboarding and configuration surface** for new users. YAML is the advanced escape hatch.

Shipped UI scope:

- feature discovery for outputs, partner profiles, routing, audit, enrichment, redaction, and spillover capabilities
- guided onboarding for placing Aetheros in front of an upstream service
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


**Design north star:** The Aetheros operator UI must present as serious, premium software — the kind of product a senior engineer would confidently demonstrate in a customer evaluation, a security review, or an internal architecture decision. It must not resemble a student project, a hackathon prototype, or a feature-complete-but-visually-immature internal tool.

Reference standard: products like Linear, Vercel Dashboard, Stripe Radar, Railway, and Tailscale Admin share a specific quality — calm composition, strong hierarchy, disciplined color restraint, flat surfaces with minimal chrome, and confident control styling. That is the target aesthetic for Aetheros.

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

The following patterns are prohibited in the Aetheros operator UI. They must be eliminated wherever they currently exist and must not be introduced in new work:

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

**V2 migration (P64–P69): Enterprise Architecture & React Pivot.** The V1 approach does not scale to Aetheros's enterprise ambitions. The hand-rolled reactive UI layer still mixes two rendering models and lacks standard frontend tooling. The shared TypeScript types are not machine-readable by CI/CD or external consumers. The admin API has no authentication. The backend service layer still leaks plugin internals through `PluginRegistry`.

**Key V2 changes:**
- **React/Vite SPA:** The zero-dependency self-contained HTML constraint has been lifted. The operator UI will be rebuilt as a React (or Preact) SPA built with Vite, served by Fastify from compiled static assets. The single-process sidecar deployment model is preserved.
- **OpenAPI 3.1 contract:** `src/shared/api-types.ts` is replaced by a formal OpenAPI spec (`openapi/admin-api.yaml`). TypeScript types are generated from the spec. CI/CD checks enforce spec validity and detect breaking changes.
- **Admin API security:** Authentication middleware (API key, optional mTLS) protects the admin API. Audit trails capture authenticated actor identity.
- **Strict backend decoupling:** Plugin-facing interfaces replace direct `PluginRegistry` access in the service layer. Admin services depend on abstractions, not plugin internals.
- **Modern frontend practices:** React Router for routing, TanStack Query for data fetching and SSE cache integration, React Testing Library for component tests.

**Full details:** See `docs/UI_BACKEND_ARCHITECTURE.md` for the complete V2 analysis, recommended direction, migration phases, risks, rationale, and reusable agent prompt block.

**Migration sequencing:** P64–P69 must complete before P44–P50 (DX-first extension). DX features will be built with React from the start.

### 11.5 Enterprise Readiness & Scale


This section defines what it means for Aetheros to be ready for huge teams and enterprise deployments.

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
- `npx aetheros --target http://localhost:3000` should work with zero config files for local development
- Docker image should accept `AETHEROS_TARGET`, `AETHEROS_PRESET`, and partner-specific env vars (e.g., `DD_API_KEY`) for zero-YAML container deployment
- Environment-variable-only config mode: for basic setups, every essential setting should be configurable via env vars without a YAML file
- Kubernetes sidecar manifests and docker-compose templates should be provided as deployment recipes


## 15. Phase-by-Phase Implementation Plan

> **Status dashboard and task notes:** `docs/PROGRESS_TRACKER.md`
> **Completed phase detail:** `docs/PROGRESS_ARCHIVE.md`
> **This section:** acceptance criteria for pending phases (what "done" means for each task).

---

### P82 — Enterprise Security Posture and IAM Foundation

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P82-T4 Supply chain and SBOM | Generate SBOM (CycloneDX or SPDX); add `npm audit` to CI; document dependency update strategy; add `SECURITY.md` with vuln reporting instructions. | SBOM generation succeeds. `npm run lint`, `npm run build`, `npm test`. |

### P83 — Documentation Consistency and Staleness Cleanup

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P83-T1 UI_BACKEND_ARCHITECTURE V1 banner | Add "Historical context — resolved by V2" banner to §3; update agent prompt in §10 to remove future-tense P66/P68 refs. | No outdated future-tense refs remain. `npm run lint`, `npm run build`. |
| P83-T2 Cross-reference numbering dedup | Align §11.3.1 MASTER_PLAN vs §11 architecture doc; one source of truth. | Grep confirms consistency. |
| P83-T3 Stale path and change-log cleanup | Remove old `src/ui/operator-ui/` path refs; consolidate HTML comment change logs to appendix. | Doc bodies read as current-state only. |

### P84 — Test Coverage Expansion

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P84-T1 Playwright E2E under admin auth | E2E runs against auth-enabled instance; existing tests pass with auth; mutations fail with 401 when no creds stored. | `npm run test:e2e`. |
| P84-T2 Broader route E2E coverage | Add tests for: metrics, delivery/channels, event inspector search, rules CRUD, recipes apply, learn, capabilities. | `npm run test:e2e`. |
| P84-T3 WCAG accessibility foundation | Add `@axe-core/playwright`; run audit on dashboard/setup/config flows; document WCAG AA target and known violations. | `npm run test:e2e`. |

### P85 — Core Proxy and Admin Concurrency/Safety

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P85-T1 Fix mutation lock race | Replace `withMutationLock` in `rules.ts`/`plugins.ts` with proper async queue. 10 concurrent creates → no duplicate IDs, no lost writes. | Concurrency regression + `npm test`. |
| P85-T2 Fix SSE pump/close race + idle timeout | Atomic pump/close coordination; configurable idle timeout (30min default); max 50 concurrent connections. | Focused SSE regressions + `npm test`. |
| P85-T3 Fix proxy stream error + backpressure | Truncation signalled to client; `proxyRes.pause()` backpressure; listener cleanup on client abort. | Stream/listener regressions + `npm test`. |
| P85-T4 Non-atomic state + type safety | Atomic rule/engine state swap; replace `as unknown as` double casts in `events.ts`; `.catch()` on `void pump()`. | `npm test`. |
| P85-T5 Pipeline timer leak + rule limits | `withTimeout` fences original promise; max 500 rules configurable; approximate stats counters documented. | Timeout + rule-limit regressions + `npm test`. |
| P85-T6 HTTP agent keepAliveTimeout | Add `keepAliveTimeout: 5_000` and `maxFreeSockets: 32` to both `http.Agent` and `https.Agent` in `proxy.ts:132-133`. | `npm test`. |

### P86 — Logging Delivery Reliability

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P86-T1 Circuit breaker + spillover alerting | Circuit breaker after N failures (default 10); spillover drops emit SSE notification + `droppedEvents` counter. | Circuit state regressions + `npm test`. |
| P86-T2 Config hot-reload atomicity + sink cleanup | Swap-on-ready; `Promise.allSettled` in sink close; `logger.flush()` awaited. | Reload-under-load regression + `npm test`. |
| P86-T3 Credential sanitization + ReDoS | Sanitize auth errors before logging; validate builtin masking patterns against `safe-regex`; depth limit 32 in `toAnyValue()`. | `npm test`. |
| P86-T4 Sampling correctness + shutdown flush | Slow 5xx captured at max(slow-rate, error-rate); flush timeout configurable (default 5s). | Sampling regression + `npm test`. |
| P86-T5 Spillover lock timeout + sink atomicity + inspector bounds | Spillover lock timeout 30s; HTTP sink state machine; `flushPromise` TOCTOU fix; integer overflow guards; max 1000 query results; `ackBatch` retry. | `npm test`. |

### P87 — SSRF and Input Validation

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P87-T1 SSRF URL blocking | Reject private/loopback/metadata IPs in `proxy.ts` and transport URLs; configurable `allowInternalTargets` opt-out. | Blocklist regressions + `npm test`. |
| P87-T2 XFF IP validation | Reject non-IP XFF values; fall back to `remoteAddress`; document `trustProxy` threat model. | XFF regressions + `npm test`. |
| P87-T3 Path traversal + CRLF injection | `valueFile` path traversal check in `loader.ts:482,520`; cert paths in `fluentbit.ts:453-456`; CRLF in host header `proxy.ts:153`; CLI config path. | `npm test`. |
| P87-T4 YAML anchor alias DoS | Pass `{ maxAliasCount: 50 }` to `yaml.load()` in `loader.ts:54` and `openapi.ts:87`; wrap in try/catch. | DoS regression + `npm test`. |

### P88 — React UI Robustness

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P88-T1 Error boundaries + fetch timeout | Route-level error boundaries in `app.tsx`; 30s `AbortController` timeout in `requestJson`; cancel in-flight on unmount. | Error boundary + timeout regressions + `npm test`. |
| P88-T2 API response safety + SSE resilience | Null-safe access on all route page API responses; 401/403 invalidates query cache; max 20 SSE reconnect attempts. | `npm test`. |
| P88-T3 Destructive confirmations + form validation + event pagination | Confirm dialogs on: clear events, rollback config, pause delivery, delete rules, purge spillover; inline form validation; "Load more" for events beyond 120. | `npm test`. |
| P88-T4 SSE buffer cap + React Query retry | `MAX_SSE_BUFFER = 1_048_576` in `sse-bridge.tsx:~233`; `retry: 3` with exponential backoff in `app.tsx:51`. | `npm test`. |

### P94 — Dependency Security Patching

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P94-T1 Patch npm vulnerabilities | `npm audit fix` clears path-to-regexp, lodash, fastify, brace-expansion findings; 0 high/critical remaining. | `npm audit`, `npm run build`, `npm test`. |
| P94-T2 Add npm audit gate to CI | `npm audit --audit-level=high` in build pipeline; policy documented in `SECURITY.md`. | Gate triggers on `npm test` or `npm run build`. |

### P95 — Code Quality

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P95-T1 Rules engine ReDoS + regex caching | `safe-regex2` at `matchers.ts:44`; LRU cache per pattern; invalidate on rule change. | ReDoS + cache-hit regressions + `npm test`. |
| P95-T2 `as unknown as T` audit | Replace all 37 occurrences across 13 files with type guards or discriminated unions. | `npm run lint`, `npm run build`, `npm test`. |
| P95-T3 Large file decomposition | 5 files >1000 LOC decomposed to <600 LOC each; no behavioral changes. | `npm run lint`, `npm run build`, `npm test`. |

### P96 — Developer Tooling

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P96-T1 ESLint React hooks + jsx-a11y | Add `react-hooks/recommended` + `jsx-a11y/recommended`; fix all new violations without `eslint-disable`. | `npm run lint` zero errors. |
| P96-T2 CLI structured logging migration | Replace 100 `console.log/error` calls across 4 CLI files with pino; add `--port` bounds validation. | `npm run lint`, `npm run build`, `npm test`. |

### P97 — Performance

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P97-T1 Policy resolution caching | LRU cache for rule→policy mappings; invalidate on config change; >95% hit rate under steady traffic. | Benchmark regression + `npm test`. |
| P97-T2 Remove stale `src/redis/` references | Grep confirms zero refs to `src/redis`, `redis/`, `RedisConfig` outside historical comments. | `npm run lint`, `npm run build`, `npm test`. |
| P97-T3 Benchmarking suite | Benchmarks for proxy throughput, pipeline latency, body buffering, rule matching (10/100/500 rules), p50/p95/p99. | Benchmarks run; baseline documented. |

### P98 — Frontend Polish (functional tasks only)

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P98-T1/T2 | **Superseded** — dark mode and loading skeletons handled manually by owner. | — |
| P98-T3 API error standardization | All admin API errors return `{ error: { code, message, requestId } }`; machine-readable codes enum; OpenAPI spec updated. | `npm run lint`, `npm run build`, `npm test`. |
| P98-T4 Syntax highlighting in CodeBlock | Add `highlight.js` or `shiki` to `ui.tsx:232-244`; applied to config preview, history diff, event inspector, simulator. | JSON/YAML renders with syntax color. |

### P107 — Observability Metrics

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P107-T1 Request/response metrics | Request rate, response time histogram (p50/p95/p99), body size histograms, error rate by category, plugin hook timing; exposed via `/metrics` and SSE. | `npm test`; verify metrics populate after traffic. |
| P107-T2 Config + rule engine metrics | Config load time, validation error count, rule eval latency, cache hit rate, config change/rollback counts. | `npm test`. |

### P108 — Deployment Hardening

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P108-T1 Kubernetes manifest hardening | NetworkPolicy, PodDisruptionBudget, anti-affinity, resource tuning comments in `kubernetes-sidecar.yaml`. | `kubectl apply --dry-run=client`. |
| P108-T2 Vite code splitting + Docker multi-stage | Route-level dynamic imports; no chunk >200KB gzip. Multi-stage Dockerfile; non-root user; HEALTHCHECK. | `npm run build`; `docker build`. |

### P109 — Config Validation

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P109-T1 Numeric range + API key checks | Port/timeout/body-limit ranges validated; NaN/Infinity rejected from env vars; API keys ≥16 chars. | Invalid value regressions + `npm test`. |
| P109-T2 CLI TLS verification + URL validation | `api-client.ts` verifies TLS by default; `--insecure` opt-out; `--target`/`--admin-url` validated. | `npm run lint`, `npm run build`, `npm test`. |

### P126 — Actual Bugs and Integration Gaps

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P126-T1 | **Done** (P71). | — |
| P126-T2 E2E authenticated mutations | E2E covers: create rule with auth, apply config with auth, run runtime action, 401 mid-session recovery. | `npm run test:e2e`, `npm test`. |
| P126-T3 Surface proxy.target onboarding gap | Setup Basics shows read-only target value + inline warning when absent; no backend changes. | Manual review + `npm test`. |
| P126-T4 Enable/disable plugin toggle | Toggle in UI calls `POST /plugins/logging/enable\|disable`; reflects `pluginQuery.data.enabled`; requires auth; invalidates plugin query. | Focused UI regressions + `npm test`. |
| P126-T5 Wire `/metrics/transitions` endpoint | `metrics-page.tsx` calls `GET /metrics/transitions` with `since` param for the transitions section. | Focused UI regressions + `npm test`. |
| P126-T6 Add upstream reachability to HealthResponse | Add `upstreamReachable: boolean \| null` to `HealthResponse`; update OpenAPI, health service, generated types, dashboard. | `npm test`; verify dashboard state on fresh start with no traffic. |
