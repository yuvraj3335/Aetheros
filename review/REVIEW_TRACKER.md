# PlugCore Review Tracker

> **System:** Independent from `docs/PROGRESS_TRACKER.md`
> **Last updated:** 2026-03-30
> **Next recommended slice:** R02

## Dashboard

| Metric | Value |
|--------|-------|
| Total slices | 31 |
| Done | 1 |
| In progress | 0 |
| Pending | 30 |
| Lint errors (baseline) | 0 |
| Lint errors (current) | 0 |

## Slice Table

| Slice | Area | Phase | Status | Started | Completed | Findings | Fixes | Lint |
|-------|------|-------|--------|---------|-----------|----------|-------|------|
| R01 | core/server.ts | P1 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R02 | core/pipeline+proxy+context | P1 | pending | - | - | - | - | - |
| R03 | plugins/logging.plugin.ts | P1 | pending | - | - | - | - | - |
| R04 | plugins/logging/delivery | P1 | pending | - | - | - | - | - |
| R05 | config/loader+validator | P2 | pending | - | - | - | - | - |
| R06 | config/schema+diagnostics | P2 | pending | - | - | - | - | - |
| R07 | config/interop import | P2 | pending | - | - | - | - | - |
| R08 | config/interop export+utils | P2 | pending | - | - | - | - | - |
| R09 | modularize interop/otel | P3 | pending | - | - | - | - | - |
| R10 | modularize interop/fluentbit | P3 | pending | - | - | - | - | - |
| R11 | modularize interop/shared+barrel | P3 | pending | - | - | - | - | - |
| R12 | modularize logging/channel-runtime | P3 | pending | - | - | - | - | - |
| R13 | modularize logging/event-pipeline | P3 | pending | - | - | - | - | - |
| R14 | modularize core/policy+body | P3 | pending | - | - | - | - | - |
| R15 | admin/server+auth | P4 | pending | - | - | - | - | - |
| R16 | admin/routes | P4 | pending | - | - | - | - | - |
| R17 | admin/services core | P4 | pending | - | - | - | - | - |
| R18 | admin/services secondary | P4 | pending | - | - | - | - | - |
| R19 | admin/openapi+interfaces | P4 | pending | - | - | - | - | - |
| R20 | cli/commands | P5 | pending | - | - | - | - | - |
| R21 | cli/utils+entry | P5 | pending | - | - | - | - | - |
| R22 | ui/shell+navigation | P6 | pending | - | - | - | - | - |
| R23 | ui/dashboard+setup | P6 | pending | - | - | - | - | - |
| R24 | ui/events+simulator | P6 | pending | - | - | - | - | - |
| R25 | ui/configuration+outputs | P6 | pending | - | - | - | - | - |
| R26 | ui/delivery+metrics+spillover | P6 | pending | - | - | - | - | - |
| R27 | ui/secondary pages | P6 | pending | - | - | - | - | - |
| R28 | ui/shared components+libs | P6 | pending | - | - | - | - | - |
| R29 | rules/engine+matchers | P7 | pending | - | - | - | - | - |
| R30 | plugins/logging subsystem | P7 | pending | - | - | - | - | - |
| R31 | tests/coverage audit | P7 | pending | - | - | - | - | - |

---

## Slice Details

---

### R01 -- Core Server: Request Handler & Policy Resolution

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/core/server.ts`
- **Function:** `resolveRequestBodyBufferPlan` (line 580)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** When `bufferRequestBody` is explicitly enabled, the planner treated an oversized declared `Content-Length` as a logging omission case instead of a hard request-body limit breach.
- **Failure scenario:** A server configured with `bufferRequestBody: true` and `maxRequestBodyBytes: 16` would still proxy a larger POST body upstream whenever the client sent `Content-Length`, and plugins would unexpectedly see `ctx.request.body === null`.
- **Recommended fix:** Fail fast with `RequestBodyTooLargeError` during plan resolution whenever explicit request buffering is enabled and the declared body already exceeds the configured buffer cap.

- **File:** `src/core/server.ts`
- **Function:** `fromConfigObject` (line 393)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** `fromConfig`/`fromConfigObject` accepted `Partial<ServerOptions>` overrides but only applied `port`, `host`, `logger`, and `registry`, silently discarding the rest.
- **Failure scenario:** Callers overriding the proxy target, trust-proxy mode, request buffering, request-body limits, or bootstrap rules would still get the config-file values at runtime, which could point traffic at the wrong upstream or leave the wrong request-handling behavior enabled.
- **Recommended fix:** Merge the supported runtime override fields into the constructed `PlugCoreServer` options before creating the instance.

#### Confirmed Bugs Fixed
- **Location:** `src/core/server.ts:580`, `resolveRequestBodyBufferPlan`
- **Failure scenario:** Oversized requests with a declared `Content-Length` bypassed the local buffering limit and were forwarded upstream instead of returning `413 Payload Too Large`.
- **Root cause:** The function checked the global limit before the explicit `bufferRequestBody` path and converted the overflow into an omission plan rather than a hard error.
- **Code change:** Moved the `bufferRequestBody` branch ahead of the omission path and now throw `RequestBodyTooLargeError` when the declared body exceeds `maxRequestBodyBytes`.
- **Why correct:** `handleRequest` already converts `RequestBodyTooLargeError` into a 413 response, so the change aligns declared-size handling with the existing streaming overflow path and keeps oversized buffered bodies from reaching the upstream.
- **Compatibility:** Logging-only capture still uses the old omission behavior; only explicit full-request buffering now enforces the configured cap eagerly.

- **Location:** `src/core/server.ts:393`, `fromConfigObject`
- **Failure scenario:** Runtime overrides passed to `fromConfig`/`fromConfigObject` were ignored for proxy and request-handling options, so callers could not redirect startup traffic or override server behavior without mutating the config object first.
- **Root cause:** The bootstrap path only threaded through `port`, `host`, `logger`, and `registry` when constructing `PlugCoreServer`.
- **Code change:** Applied `trustProxy`, `bufferRequestBody`, `maxRequestBodyBytes`, `proxy`, and `rules` overrides when building the `ServerOptions` passed to the constructor.
- **Why correct:** The public API already advertises `Partial<ServerOptions>` overrides, so honoring the supplied values restores the documented behavior without changing config validation or persisted config snapshots.
- **Compatibility:** Config-file values remain the default when an override is absent; the change only affects callers that already pass override values.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
_None_

---

### R02 -- Core Pipeline, Proxy & Context

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R03 -- Logging Plugin Orchestrator

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R04 -- Logging Delivery (HTTP & OTLP)

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R05 -- Config Loader & Validator

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R06 -- Config Schema & Diagnostics

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R07 -- Config Interop Import Path

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R08 -- Config Interop Export Path & Shared Utilities

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R09 -- Extract OTel Import/Export from interop.ts

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R10 -- Extract FluentBit Import from interop.ts

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R11 -- Extract Shared Utilities & Finalize interop/ Barrel

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R12 -- Extract Channel Runtime from logging.plugin.ts

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R13 -- Extract Event Pipeline from logging.plugin.ts

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R14 -- Extract Policy Resolution & Body Handling from server.ts

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R15 -- Admin Server & Auth

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R16 -- Admin Routes

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R17 -- Admin Services Core

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R18 -- Admin Services Secondary

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R19 -- Admin OpenAPI & Interfaces

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R20 -- CLI Commands

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R21 -- CLI Utilities & Entry

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R22 -- UI Shell & Navigation

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R23 -- UI Dashboard & Setup

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R24 -- UI Events & Simulator

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R25 -- UI Configuration & Outputs

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R26 -- UI Delivery, Metrics & Spillover

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R27 -- UI Secondary Pages

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R28 -- UI Shared Components, Hooks & Libraries

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R29 -- Rules Engine & Matchers

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R30 -- Logging Subsystem Modules

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_

---

### R31 -- Test Coverage Audit

**Status:** pending
**Started:** -
**Completed:** -

#### Findings
_None yet_

#### Confirmed Bugs Fixed
_None yet_

#### Safe Cleanup Applied
_None yet_

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: -
- build: -
- test: -

#### Follow-up Items
_None yet_
