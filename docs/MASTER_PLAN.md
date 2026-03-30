# PlugCore Master Plan

> **Version:** 4.3.0
> **Last Updated:** 2026-03-30
> **Status:** Enterprise architecture pivot complete — V1 architecture migration (P59–P63), V2 enterprise migration (P64–P69), and DX-first extension (P44–P50) are complete. Post-P50 operator experience refinement, review carry-forward, and post-review architecture/testability hardening (P70–P79) are now seeded, with UI bug hardening first, redesign second, review-derived cleanup third, and maintainability/testability hardening after that.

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
    admin/
    cli/
    config/
    core/
    ui/
    plugins/
      logging.plugin.ts
      logging/
    rules/
  config/
    default.yaml
    schema/
      config.schema.json
      plugins/
        logging.schema.json
  tests/
    unit/
    integration/
    fixtures/
  docs/
    MASTER_PLAN.md
    PROGRESS_TRACKER.md
  README.md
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

Planned UI scope (DX extension):

- first-run welcome screen with "your first log" moment and one-click partner paths
- config recipes gallery with one-click apply for common scenarios
- OTel/FluentBit config import with side-by-side preview
- contextual help tooltips and setup-progress tracking
- "What's Next" recommendation engine on the dashboard
- in-product documentation hub with interactive API explorer and tutorials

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

> A direct code audit confirmed that some of the remaining issues are not UI-polish work and are not fully captured by `P71–P77`: `src/plugins/logging.plugin.ts` is still 853 lines and centralizes major orchestration concerns, the admin server still uses a plain `Fastify(...)` plus `await this.app.close()` path while the proxy server has explicit timeout-based teardown, `src/cli/commands/start.ts` still registers async signal handlers without a re-entrancy guard, `tests/unit/admin/admin-api.test.ts` and `tests/unit/plugins/logging.plugin.test.ts` remain 2460 and 2979 lines respectively, and the repo still has no first-class Playwright/Cypress project wired into package scripts for browser-level operator flows. These phases seed that work explicitly so it is part of the normal agent loop.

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

## 16. Backend + UI Architecture Direction

<!-- Changed 2026-03-29: Enterprise architecture and React pivot -->
<!-- Changed 2026-03-29: P68 shipped the full React page migration, legacy renderer removal, and /ui-legacy compatibility alias -->

See `docs/UI_BACKEND_ARCHITECTURE.md` for the complete V2 architecture analysis, recommended direction, migration approach, risks, rationale, and reusable agent prompt block.

This section exists as a cross-reference. The architecture document is the source of truth for all backend+UI architecture decisions. The V1 migration (P59–P63) is complete and delivered the service layer, SSE, and initial UI improvements. The V2 migration (P64–P69) is now complete: P64–P68 delivered the OpenAPI contracts, admin security, strict backend decoupling, and full React/Vite SPA pivot, and P69 added the shipped enterprise-operability docs in `docs/SRE_RUNBOOKS.md`, `docs/FAILURE_MODES.md`, `docs/DATA_PRIVACY_AND_RETENTION.md`, and `docs/SECURITY_HARDENING.md`. The post-P50 refinement phases `P70–P75` stay on that shipped architecture and focus on UI correctness, visual simplification, workflow redesign, and interaction polish, `P76–P77` carry forward the remaining review-derived docs, validation-stability, runtime-truth, and performance follow-up work, and `P78–P79` address the confirmed lifecycle, modularity, testability, and browser-regression gaps without reopening the stack.
