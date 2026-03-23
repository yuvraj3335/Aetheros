# PlugCore Master Plan

> **Version:** 2.0.1
> **Last Updated:** 2026-03-23
> **Status:** Logging-only baseline hardened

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
11. [Admin API and CLI](#11-admin-api-and-cli)
12. [Dependencies](#12-dependencies)
13. [Testing Strategy](#13-testing-strategy)
14. [Deployment Notes](#14-deployment-notes)
15. [Phase-by-Phase Implementation Plan](#15-phase-by-phase-implementation-plan)

---

## 1. Project Vision

<!-- Changed 2026-03-23: PlugCore was intentionally narrowed from a general multi-plugin proxy platform to a logging-only product at the user's direction. -->
PlugCore is an HTTP reverse proxy focused on one job: producing high-quality request, response, and error logs for any upstream HTTP service without requiring application code changes.

It keeps the existing proxy/runtime foundation, but the product scope is now deliberately limited to logging. The only built-in capability exposed as product functionality is the logging plugin and the delivery/control plane that supports it.

## 2. Goals

- Zero-change integration in front of an HTTP backend
- Structured HTTP logging by default
- Runtime-configurable logging policy
- Per-route logging overrides through rules
- First-class local and remote log delivery
- Strong redaction, masking, and trace correlation
- Operator-friendly runtime visibility and controls

## 3. Non-Goals

- No legacy traffic-control, storage, or auxiliary telemetry subsystems beyond logging
- No Redis-backed dynamic config for the logging-only scope
- No generic "plugin marketplace" positioning
- No service discovery, load balancing, or API gateway expansion
- No web UI in the current scope

## 4. Assumptions

- Target backends speak HTTP/1.1
- PlugCore runs as a single process in front of one upstream target
- Logging configuration is loaded from YAML and can be updated in-process through the admin API
- Rules are used only to control logging behavior
- Logging delivery remains fail-open so request handling is not blocked by sink degradation

## 5. MVP Stack and Rationale

| Component | Choice | Why |
|-----------|--------|-----|
| Language | TypeScript (Node.js 20+) | Existing codebase, strong typing, fast iteration |
<!-- Changed 2026-03-23: corrected the proxy-core description after the logging-only audit; the current runtime uses a custom Node.js http/https proxy manager with buffered response capture rather than http-proxy. -->
| Proxy Core | Node.js `http`/`https` modules | Matches the current custom proxy manager and response-capture behavior |
| HTTP Server | Node.js `http` module | Direct control over request lifecycle |
| Admin API | `fastify` | Lightweight control plane surface |
| Config Format | YAML + JSON Schema | Human-readable config plus strict validation |
| Logging | `pino` + `pino-roll` | Fast structured logging with local file support |
| Route Matching | `path-to-regexp` + `ipaddr.js` | Existing rule matching support |
| CLI | `commander` | Simple operational CLI |
| Testing | `vitest` | Existing test runner and suite |
| Build | `tsx` + `tsc` | Existing development/build flow |

## 6. System Architecture

```
                 +--------------------------------------+
                 |               PlugCore               |
Client --------->| Ingress -> Logging Policy -> Proxy --|-----> Backend
                 |             (rules + plugin)         |
                 |                                      |
                 | Admin API (:9090)                    |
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
- test

These controls apply to HTTP destinations, OTLP destinations, and configured sinks.

## 11. Admin API and CLI

### 11.1 Admin API

Retained control-plane scope:

- health
- logging plugin inspection and config update
- runtime logging controls
- global config view/update for safe proxy settings
- rule CRUD for logging rules

### 11.2 CLI

Retained CLI scope:

- start
- status
- config show/set
- logging/plugin inspection workflows used by the admin API

## 12. Dependencies

### 12.1 Production Dependencies

- `ajv`
- `commander`
- `fastify`
- `ipaddr.js`
- `js-yaml`
- `path-to-regexp`
- `pino`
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
- admin API and CLI behavior relevant to logging
- graceful shutdown and error handling

Remove tests that only validate removed features.

## 14. Deployment Notes

- Default runtime remains a single Node.js process
- Admin API remains optional and separate from the proxy port
- Remote delivery is still fail-open
- File outputs remain optional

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
