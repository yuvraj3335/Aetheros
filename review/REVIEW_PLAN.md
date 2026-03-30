# PlugCore Review Plan

> Independent review/audit/improvement system.
> Does NOT modify or interact with `docs/PROGRESS_TRACKER.md`, `docs/MASTER_PLAN.md`, or `AGENTS.md`.

## Scope

This plan defines 43 review slices across 9 phases covering every source directory in PlugCore.
Each slice performs a full cycle: deep inspect, audit, dry-run reasoning, bug identification, fix, lint fix, track.

## Phase Overview

| Phase | Focus | Slices | Why This Order |
|-------|-------|--------|----------------|
| P1 | Core hot-path (highest runtime risk) | R01-R04 | Bugs here affect every request |
| P2 | Config & validation (data integrity) | R05-R08 | Config errors cascade everywhere |
| P3 | Modularization (3 large files) | R09-R14 | Must review deeply first (P1/P2), then modularize |
| P4 | Admin API & services | R15-R19 | API correctness after core is solid |
| P5 | CLI & entry points | R20-R21 | Smaller scope, fewer dependencies |
| P6 | UI quality & polish | R22-R28 | Full backend must be solid before UI polish |
| P7 | Tests & cross-cutting | R29-R31 | Final sweep after all code changes |
| P8 | Security, perf, drift, ops, docs (second wave) | R32-R41 | All P1-P7 changes settled; now audit security surfaces, capacity, doc truth |
| P9 | UI dark minimal redesign (visual overhaul) | R42-R43 | Priority: transform from warm/heavy to dark/sleek before P8 runs |

---

## Phase 1: Core Hot-Path

### R01 -- Core Server: Request Handler & Policy Resolution

**Files:** `src/core/server.ts` (872 lines, 40 functions)

**Functions to audit:**
- `handleRequest` (line 426, 130 lines, async) -- the hot path executed on every HTTP request. Trace: context creation -> plugin selection -> rule evaluation -> body buffering -> plugin pipeline -> proxy -> response
- `resolveCachedLoggingPolicy` (line 315) -- caching correctness: verify cache key uniqueness, stale cache scenarios, concurrent access
- `resolveRequestBodyBufferPlan` (line 580) -- verify body size limit enforcement, content-type exclusion logic, interaction with `RequestBodyTooLargeError` (line 91)
- `resolveProxyResponsePlan` (line 636) -- stream vs capture decision, verify all code paths set correct plan
- `readRequestBody` (line 701, 65 lines) -- async promise-based buffering, verify timeout handling, partial read cleanup, max-bytes enforcement
- `sendResponse` (line 556) -- verify header handling, body streaming, error-after-headers-sent
- `handleUnhandledRequestError` (line 674) -- verify error categorization, response status codes, no information leakage
- `refreshRequestTraceContext` (line 355) -- trace header precedence (W3C vs B3 vs Jaeger), verify correct extraction
- `seedRequestPluginConfig` (line 372) -- verify plugin config isolation between requests
- `start` (line 779, async) -- startup sequence, plugin initialization order, error recovery via `cleanupFailedStartup` (line 863)
- `stop` (line 817, async, 35 lines) -- graceful shutdown, connection tracking via `activeConnections` Set, timeout enforcement

**Audit focus:**
- Race conditions: Can `stop()` be called while `handleRequest()` is mid-flight? Does `shuttingDown` flag prevent new requests?
- Cache correctness: Does `resolveCachedLoggingPolicy` produce stale results when config changes between requests?
- Body buffering: What happens when `readRequestBody` receives exactly `maxRequestBodyBytes`? Off-by-one?
- Error swallowing: Are async errors in `handleRequest` properly caught and surfaced?
- Connection tracking: Is `activeConnections` Set properly cleaned up? Can sockets leak?

**Acceptance criteria:**
- At least 1 confirmed hot-path bug or runtime safety fix
- All policy resolution edge cases documented or fixed
- Zero lint regressions in `src/core/`
- `npm run build && npm test` pass

---

### R02 -- Core Pipeline, Proxy & Context

**Files:**
- `src/core/pipeline.ts` (106 lines, 4 functions)
- `src/core/proxy.ts` (322 lines, 11 functions)
- `src/core/context.ts` (193 lines, 4 functions)

**Functions to audit:**
- `PluginPipeline.runOnRequest` (line 27, async) -- sequential plugin execution, verify error isolation (one plugin failure shouldn't skip others)
- `PluginPipeline.runOnResponse` (line 54, async) -- reverse order execution, verify same error isolation
- `PluginPipeline.runOnError` (line 80, async) -- error hook execution, verify original error preserved
- `withTimeout` (pipeline.ts line 6) -- generic timeout wrapper, verify cleanup on timeout, memory leak from dangling promises
- `ProxyManager.forward` (proxy.ts line 132, 165 lines) -- main proxy logic, verify: hop-by-hop header stripping, error propagation, timeout handling, connection reuse
- `stripHopByHopHeaders` (proxy.ts line 48) -- verify completeness per RFC 2616
- `parseTargetUrl` (proxy.ts line 70) -- URL validation, verify no SSRF vectors
- `buildProxyPath` (proxy.ts line 86) -- query param handling, verify encoding correctness
- `ProxyManager.close` (proxy.ts line 315) -- agent destruction, verify no leaked connections
- `extractTraceInfo` (context.ts line 91, 45 lines) -- multi-format trace extraction (W3C traceparent, B3, Jaeger, custom), verify correct priority
- `createContext` (context.ts line 138, 50 lines) -- request context factory, verify isolation (no shared state between requests)

**Audit focus:**
- `withTimeout`: Does the original promise continue running after timeout? Resource leak?
- Proxy `forward`: What happens on upstream connection refused? Timeout vs abort distinction?
- Context isolation: Is `createContext` truly creating fresh objects or sharing references?
- Header stripping: Are custom Connection header tokens handled?

**Acceptance criteria:**
- Proxy error propagation verified for all failure modes (timeout, connection refused, upstream 5xx)
- Context isolation confirmed (no shared mutable state)
- At least 1 fix or confirmed clean

---

### R03 -- Logging Plugin Orchestrator

**Files:** `src/plugins/logging.plugin.ts` (1112 lines, 47 functions)

**Functions to audit (module-level helpers):**
- `createEmptyChannelRuntime` (line 90) -- verify all fields initialized
- `normalizeLoggingRuntimeError` (line 99) -- verify handles non-Error thrown values
- `reportLoggingRuntimeFailure` (line 103, 17 lines) -- verify log level, no infinite recursion if logging fails
- `runProcessorChain` (line 122, async, 25 lines) -- verify: error in one processor doesn't break chain, event mutation safety, async completion
- `emitEvent` (line 149, async, 80 lines) -- the core data flow: sampling -> masking -> processing -> inspection -> delivery. Verify: sampling counters increment correctly, masker clones event before mutation, inspector buffer doesn't grow unbounded
- `resolveDeliveryManager` (line 311) -- verify returns correct manager for transport type
- `normalizeRuntimeControlRequest` (line 322, 55 lines) -- verify all control actions validated, no injection via action/payload
- `createChannelRuntime` (line 440, 35 lines) -- verify all subcomponents (masker, logger, processors, sinks, delivery managers) properly initialized
- `closeChannelRuntime` (line 476, async) -- verify all managers closed, no leaked resources
- `mergeRuntimeOutputs` (line 428) -- verify merge doesn't mutate base config

**Functions to audit (closure internals):**
- `resolveEffectivePolicy` (line 566) -- merges stored + request + rule policies, verify precedence is correct
- `resetRuntimeState` (line 594, async) -- closes all runtimes, verify no dangling async operations
- `emitRequestForChannel` (line 652, async, 35 lines) -- request event emission per channel
- `emitResponseForChannel` (line 689, async, 60 lines) -- response event with sampling, verify sampling decision consistency between request/response
- `emitErrorForChannel` (line 751, async, 37 lines) -- error event emission
- `onInit` (line 799, async, 25 lines) -- plugin initialization
- `onRequest` (line 826, async, 42 lines) -- request hook, verify dual-channel (default + audit) emission
- `onResponse` (line 870, async, 45 lines) -- response hook, same dual-channel verification
- `onError` (line 917, async, 49 lines) -- error hook
- `controlRuntime` (line 977, async, 130 lines) -- runtime control actions (purge, flush, pause, resume, test)

**Audit focus:**
- Async race conditions: Can `resetRuntimeState` race with `emitEvent`? What happens if config changes mid-request?
- Memory leaks: Does the event inspector buffer (EventRingBuffer) have a proper cap? What if inspection is enabled but never consumed?
- Sampling consistency: Are sampling counters thread-safe (Node.js single-threaded, but async interleaving)?
- Channel independence: Does an error in the audit channel affect the default channel?
- Resource cleanup: Does `onDestroy` (line 968) properly close ALL resources including delivery managers?

**Acceptance criteria:**
- At least 1 confirmed async safety or resource leak fix
- Channel independence verified
- Sampling correctness verified
- Zero lint regressions

---

### R04 -- Logging Delivery (HTTP & OTLP)

**Files:**
- `src/plugins/logging/http-delivery.ts` (1769 lines, 50+ functions)
- `src/plugins/logging/otlp-delivery.ts` (1408 lines, 40+ functions)

**Functions to audit (http-delivery.ts):**
- `HttpDeliverySink.enqueue` (line 385, 50 lines) -- verify queue bounds, backpressure handling
- `HttpDeliverySink.performFlush` (~line 797, 90 lines) -- verify batch construction, HTTP request, retry on failure, error classification
- `HttpDeliverySink.requestWithRetry` (~line 993, 80 lines) -- verify: retry backoff correctness, max retry enforcement, non-retryable error detection, timeout handling
- `HttpDeliverySink.close` (line 494, 28 lines) -- verify final flush, no data loss on shutdown
- `HttpDeliverySink.replay` (line 601, 48 lines) -- spillover replay, verify ordering preserved
- `HttpDeliveryManager.control` (line 1155, 37 lines) -- verify all control actions delegated correctly
- `normalizeDeliveryConfig` (line 293, 30 lines) -- verify defaults are safe, no missing fields
- `resolveHttpOutputs` (line 325) -- verify all vendor profiles resolved correctly
- Vendor resolvers: `resolveDatadogOutput` (line 1250), `resolveSplunkHecOutput` (line 1289), `resolveElasticOutput` (line 1317), `resolveLokiOutput` (line 1338)
- `cloneValue` (line 1734) -- verify handles circular references

**Functions to audit (otlp-delivery.ts):**
- `OtlpDeliverySink.enqueue` (line 226, 50 lines) -- same queue bounds verification
- `OtlpDeliverySink.performFlush` (~line 627, 90 lines) -- OTLP-specific batch serialization
- `OtlpDeliverySink.requestWithRetry` (~line 819, 80 lines) -- same retry verification
- `toOtlpExportRequest` (line 1129, 56 lines) -- verify OTLP protocol compliance
- `toOtlpLogRecord` (line 1186, 50 lines) -- canonical event to OTLP log record conversion
- `toAnyValue` (line 1269, 42 lines) -- recursive value conversion, verify handles all JS types
- `normalizeTraceId` (line 1313) / `normalizeSpanId` (line 1322) -- verify hex normalization

**Duplication flag:** `cloneValue`, `isPlainObject`, `truncate`, `readResponseBody`, `assertValidHttpUrl` appear in BOTH files -- catalog for R30 deduplication

**Audit focus:**
- Silent data loss: Can events be enqueued but never delivered? What happens when queue is full?
- Retry storms: Can retry logic create thundering herd against a recovering backend?
- Memory accumulation: Do queues grow unbounded during sustained delivery failure?
- Shutdown data loss: Is `close()` guaranteed to flush all pending events?

**Acceptance criteria:**
- Retry logic verified for correctness (backoff, max retries, non-retryable errors)
- Queue bounds and backpressure verified
- Shutdown flush path verified
- At least 1 delivery reliability fix

---

## Phase 2: Config & Validation

### R05 -- Config Loader & Validator

**Files:**
- `src/config/loader.ts` (547 lines, 24 functions)
- `src/config/validator.ts` (541 lines, 21 functions)

**Functions to audit (loader.ts):**
- `loadConfig` (line 351) -- main entry, verify env override application order, file-not-found handling
- `loadConfigFile` (line 42) -- YAML parsing, verify handles malformed YAML gracefully
- `getEnvOverrides` (line 60) -- PLUGCORE_* env collection, verify no accidental capture of unrelated vars
- `applyEnvOverrides` (line 70) -- env -> config merge, verify type coercion in `parseEnvValue` (line 101)
- `buildEnvironmentOutputs` (line 182, 120+ lines) -- builds outputs from env vars (Datadog, Splunk, Elastic, Loki, OTLP)
- `normalizeAdminAuthConfig` (line 431) -- API key normalization via `resolveAdminApiKey` (line 177)
- `normalizeAdminMtlsConfig` (line 481) -- mTLS cert loading, verify file read errors handled
- `applyPluginEnvOverrides` (line 510) -- PLUGCORE_PLUGIN_* env processing

**Functions to audit (validator.ts):**
- `validateConfig` (line 80) -- full bootstrap validation
- `validateRules` (line 158) -- rule validation with merged logging config
- `validateRulePathMatchers` (line 343) -- glob/regex compilation, verify safe-regex2 ReDoS protection
- `validateRuleClientIps` (line 368) -- CIDR validation
- `validateAdminAuthConfig` (line 393) -- API key and mTLS validation
- `validateAdminMtlsConfig` (line 491) -- cert/key material validation

**Audit focus:**
- Env override injection: Can crafted env vars break config structure?
- YAML parsing: Does malformed YAML produce helpful errors or crash?
- Validator completeness: Valid configs that pass validation but fail at runtime?
- Secret handling: Are API keys/certs validated without logging values?

**Acceptance criteria:**
- Env override path verified for all supported vars
- Validator covers all runtime-critical fields
- At least 1 validation gap or config handling fix

---

### R06 -- Config Schema & Diagnostics

**Files:**
- `src/config/schema.ts` (106 lines -- types and constants only)
- `src/config/diagnostics.ts` (1033 lines, 36+ functions)

**Functions to audit:**
- `getConfigDiagnostics` (line 106) -- main entry
- `filterValidationNoise` (line 163) -- noise removal, verify no real errors filtered
- `inferPathFromMessage` (line 388) -- regex-based path inference
- `buildDiagnosticMessage` (line 627, 85+ lines) -- user-friendly message generation
- `buildSuggestion` (line 713, 120+ lines) -- fix suggestion accuracy
- `getClosestValue` (line 945) -- fuzzy matching via `levenshteinDistance` (line 978)
- `getValueAtPointer` (line 921) -- JSON pointer traversal

**Audit focus:**
- False positives: Does `filterValidationNoise` remove legitimate errors?
- Suggestion accuracy: Do suggestions point to real valid values?
- Schema drift: Does schema.ts match actual runtime config structure?

**Acceptance criteria:**
- Diagnostic accuracy verified
- No false positive filtering confirmed
- Schema types match runtime usage

---

### R07 -- Config Interop Import Path

**Files:** `src/config/interop.ts` lines 1-700 (import functions)

**Functions to audit:**
- `importLoggingConfig` (line 40) -- dispatch
- `importNativeConfig` (line 126) -- YAML/JSON native import
- `importOtelCollectorConfig` (line 183, 60 lines) -- OTel YAML parsing
- `collectOtelLogExporterRefs` (line 247) -- exporter enumeration
- `translateOtelExporter` (line 284) -- vendor routing
- All 6 OTel vendor translators (lines 338-554)
- `importFluentBitConfig` (line 628, 55 lines) -- FluentBit config parsing
- `parseFluentBitClassicOutputs` (line 742, 40 lines) -- INI-style parsing
- All 5 FluentBit vendor translators (lines 843-1012)

**Audit focus:**
- Silent data loss during vendor translation
- Secret leakage through translation path
- FluentBit classic format edge cases (multi-line values)
- Partial parse handling (some exporters valid, some not)

**Acceptance criteria:**
- All vendor importers verified for field completeness
- Secret handling verified
- At least 1 translation correctness or robustness fix

---

### R08 -- Config Interop Export Path & Shared Utilities

**Files:** `src/config/interop.ts` lines 700-1906 (export + utilities)

**Functions to audit:**
- `exportOtelCollectorConfig` (line 1050, 60 lines) -- OTel YAML generation
- All 5 OTel export functions (lines 1127-1254)
- `validateLoggingConfigDraft` (line 1320)
- `resolveDatadogSite` (line 1409), `resolveSplunkToken` (line 1427), `stripBulkPath` (line 1435)
- `extractHeaderAndAuthConfig` (line 1526, 45 lines)
- `readSecretReference` (line 1773), `buildSecretReference` (line 1787), `renderSecretReference` (line 1799)
- `parseYamlDocument` (line 1806), `parseJsonDocument` (line 1814)

**Audit focus:**
- Round-trip fidelity: Import -> Export -> Import equivalence
- URL manipulation edge cases (`ensurePathSuffix`, `stripBulkPath`)
- Secret handling: `renderSecretReference` never renders actual value
- Utility correctness: `compactObject`, `readBooleanish`, `cloneValue`

**Acceptance criteria:**
- Round-trip fidelity verified for at least 2 vendor formats
- Secret handling verified end-to-end
- URL manipulation edge cases fixed or confirmed safe

---

## Phase 3: Modularization

### R09 -- Extract OTel Import/Export from interop.ts

**Source:** `src/config/interop.ts` lines 183-626 (OTel import) + lines 1050-1286 (OTel export)
**Target:** `src/config/interop/otel.ts` (~600 lines)

**Functions to move:**
- Import: `importOtelCollectorConfig`, `collectOtelLogExporterRefs`, `translateOtelExporter`, `normalizeOtelExporterType`, 6 vendor translators, `resolveElasticEndpoint`, `mapElasticAuthConfig`, `mapSplunkTlsConfig`
- Export: `exportOtelCollectorConfig`, `buildOtelExporterName`, 5 vendor export functions, `exportElasticAuth`, `buildOtelHeaderExport`, `buildOtelTlsExport`, `buildSplunkTlsExport`

**Constraints:** Public API unchanged via barrel re-export. All existing import paths continue working. Zero test failures.

**Acceptance criteria:**
- Original file shrinks by ~600 lines
- `npm test` passes with identical test count
- No new public exports

---

### R10 -- Extract FluentBit Import from interop.ts

**Source:** `src/config/interop.ts` lines 628-1012
**Target:** `src/config/interop/fluentbit.ts` (~500 lines)

**Functions to move:**
- `importFluentBitConfig`, `parseFluentBitOutputBlocks`, `tryParseYamlDocument`, `parseFluentBitYamlOutputs`, `parseFluentBitClassicOutputs`, `appendFluentBitValue`, `translateFluentBitOutput` + 5 vendor translators
- FluentBit helpers: `mapFluentBitElasticAuth`, `mapFluentBitBasicAuth`, `parseFluentBitHeaders`, `normalizeFluentBitHttpFormat`, `normalizeLokiLineFormat`, `parseStaticLokiLabels`, `buildFluentBitUrl`, `readFluentBitString`, `readFluentBitStrings`, `mapFluentBitTlsConfig`

**Acceptance criteria:** Same as R09

---

### R11 -- Extract Shared Utilities & Finalize interop/ Barrel

**Source:** `src/config/interop.ts` remaining ~600 lines
**Targets:**
- `src/config/interop/shared.ts` (~300 lines) -- secret refs, URL normalization, TLS mapping, parsing helpers
- `src/config/interop/native.ts` (~80 lines) -- `importNativeConfig`, `extractNativeLoggingConfig`
- `src/config/interop/validation.ts` (~100 lines) -- `validateLoggingConfigDraft`, `buildImportedLoggingConfig`, `compactOutputConfig`
- `src/config/interop/index.ts` (~80 lines) -- dispatch + type re-exports

**Acceptance criteria:**
- 6 files totaling ~1660 lines replace monolithic interop.ts
- index.ts is ~80 lines (dispatch + re-exports only)
- All import paths from other files continue working
- `npm test` and `npm run build` pass

---

### R12 -- Extract Channel Runtime from logging.plugin.ts

**Source:** `src/plugins/logging.plugin.ts` module-level helpers
**Target:** `src/plugins/logging/channel-runtime.ts` (~200 lines)

**Functions to move:**
- `createEmptyChannelRuntime` (line 90), `createChannelRuntime` (line 440), `closeChannelRuntime` (line 476), `resolveChannelMasker` (line 485), `resolveChannelLogger` (line 501), `resolveChannelProcessors` (line 513), `mergeRuntimeOutputs` (line 428), `createDedicatedLogger` (line 379), `createHttpDeliveryDiagnosticEvent` (line 403), `emptySamplingCounters` (line 526)

**Acceptance criteria:**
- logging.plugin.ts shrinks by ~200 lines
- `npm test` passes (especially `tests/unit/plugins/logging.plugin.test.ts` 2882 lines)

---

### R13 -- Extract Event Pipeline from logging.plugin.ts

**Source:** `src/plugins/logging.plugin.ts` core data-flow functions
**Target:** `src/plugins/logging/event-pipeline.ts` (~180 lines)

**Functions to move:**
- `runProcessorChain` (line 122, async), `emitEvent` (line 149, async, 80 lines), `normalizeLoggingRuntimeError` (line 99), `reportLoggingRuntimeFailure` (line 103)

**Acceptance criteria:**
- logging.plugin.ts shrinks to ~450 lines
- `npm test` passes

---

### R14 -- Extract Policy Resolution & Body Handling from server.ts

**Source:** `src/core/server.ts` private methods
**Targets:**
- `src/core/policy-resolution.ts` (~200 lines): `resolveCachedLoggingPolicy`, `resolveEffectiveTraceHeaderPriority`, `resolveMaxRequestBodyBytes`, `shouldCaptureLoggingResponseBody`, `resolveResponseBodyCaptureLimit`, `collectRequestBodyCapturePolicies`, `collectResponseBodyCapturePolicies`, `getLoggingBaseConfig`, `applyAuditEnabledOverride`
- `src/core/body-handling.ts` (~150 lines): `resolveRequestBodyBufferPlan`, `resolveProxyResponsePlan`, `readRequestBody`, `contentTypeExcluded`, `parseContentLength`

**Approach:** Convert private methods to standalone functions taking server config/state as parameters.

**Acceptance criteria:**
- server.ts shrinks to ~500 lines
- `npm test` passes
- No new public API surface

---

## Phase 4: Admin API & Services

### R15 -- Admin Server & Auth

**Files:**
- `src/admin/server.ts` (254 lines)
- `src/admin/auth.ts` (367 lines)

**Functions to audit:**
- `AdminServer.registerRoutes` (line 159) -- verify all routes registered with auth
- `registerAdminSecurity` (auth.ts line 60) -- auth hook registration
- `authenticateAdminRequest` (auth.ts line 225) -- API key + mTLS auth
- `secureEquals` (auth.ts line 282) -- timing-safe comparison
- `MUTATING_OPERATION_IDS` (auth.ts line 45) -- verify completeness
- `sanitizeAdminConfigView` (auth.ts line 119) -- no secret leakage

**Acceptance criteria:**
- MUTATING_OPERATION_IDS verified complete against registered routes
- At least 1 auth or security fix

---

### R16 -- Admin Routes

**Files:** 10 route files in `src/admin/routes/` (821 lines total)

**Audit each file for:** input validation, error handling consistency via `sendServiceError`, HTTP status codes, OpenAPI compliance. Special attention to `plugins.ts` (284 lines).

**Acceptance criteria:**
- All routes have consistent error handling
- At least 1 route correctness fix

---

### R17 -- Admin Services Core

**Files:**
- `src/admin/services/config.ts` (270 lines)
- `src/admin/services/plugins.ts` (250 lines)
- `src/admin/services/rules.ts` (330 lines)

**Audit focus:** State mutation safety, concurrent access, validation completeness, error propagation, config history recording.

**Acceptance criteria:**
- Concurrent access scenarios identified and documented or fixed
- At least 1 service correctness fix

---

### R18 -- Admin Services Secondary

**Files:**
- `src/admin/services/events.ts` (170 lines)
- `src/admin/services/metrics.ts` (191 lines)
- `src/admin/services/sse.ts` (232 lines)
- `src/admin/services/health.ts` (18 lines)
- `src/admin/services/recipes.ts` (80 lines)
- `src/admin/services/config-history.ts` (205 lines)

**Audit focus:** SSE memory leaks, metric accuracy, recipe validation safety.

**Acceptance criteria:**
- SSE session lifecycle verified
- At least 1 fix across these services

---

### R19 -- Admin OpenAPI & Interfaces

**Files:**
- `src/admin/openapi.ts` (if exists)
- `src/admin/interfaces/` directory

**Audit focus:** Schema-to-code drift, interface completeness.

**Acceptance criteria:**
- At least 3 schema/interface alignment checks documented
- Any drift fixed or cataloged

---

## Phase 5: CLI & Entry Points

### R20 -- CLI Commands

**Files:**
- `src/cli/commands/start.ts` (306 lines)
- `src/cli/commands/plugins.ts` (455 lines)
- `src/cli/commands/config.ts` (117 lines)
- `src/cli/commands/status.ts` (37 lines)

**Audit focus:** Error handling for common failures, signal handling, output formatting.

**Acceptance criteria:**
- All CLI error paths produce user-friendly messages
- At least 1 CLI robustness fix

---

### R21 -- CLI Utilities & Entry

**Files:**
- `src/cli/index.ts` (22 lines)
- `src/cli/api-client.ts` (87 lines)
- `src/cli/quick-start.ts` (147 lines)
- `src/cli/browser.ts` (36 lines)

**Audit focus:** API client error handling, quick-start config validity, browser launch correctness.

**Acceptance criteria:**
- API client error handling verified
- Quick-start generates valid config

---

## Phase 6: UI Quality & Polish

### R22 -- UI Shell & Navigation

**Files:**
- `src/ui/react-app/src/app.tsx` (119 lines)
- `src/ui/react-app/src/shell.tsx` (181 lines)
- `src/ui/react-app/src/styles.css` (global styles)

**Code audit:** Route definitions, legacy hash normalization, QueryClient config, sidebar active state, setup progress bar.

**UI quality audit:** Professional sidebar, clear active state, consistent layout, mobile responsiveness.

**Acceptance criteria:**
- All routes verified to load correct page
- Sidebar active state verified for all routes
- At least 1 navigation UX or code fix

---

### R23 -- UI Dashboard & Setup (first-impression pages)

**Files:**
- `src/ui/react-app/src/routes/dashboard-page.tsx` (428 lines)
- `src/ui/react-app/src/routes/setup-page.tsx` (875 lines -- largest route)

**Code audit:** Loading/error states for all 6 query hooks, setup wizard step progression, preflight integration.

**UI quality audit:** Information hierarchy, metric formatting, empty states, professional wizard UX.

**Acceptance criteria:**
- All loading/error states verified
- Setup wizard flow verified end-to-end
- At least 2 UI quality improvements

---

### R24 -- UI Events & Simulator

**Files:**
- `src/ui/react-app/src/routes/events-page.tsx` (385 lines)
- `src/ui/react-app/src/routes/simulator-page.tsx` (219 lines)

**Code audit:** SSE integration, filter state management, `useDeferredValue`/`useTransition` correctness, pause/resume.

**UI quality audit:** Data table professionalism, filter UX, real-time indicator, result formatting.

**Acceptance criteria:**
- SSE pause/resume verified
- Event filtering verified
- At least 1 UI quality improvement

---

### R25 -- UI Configuration & Outputs

**Files:**
- `src/ui/react-app/src/routes/configuration-page.tsx` (763 lines -- second largest)
- `src/ui/react-app/src/routes/outputs-page.tsx` (391 lines)

**Code audit:** 8 mutation hooks, optimistic updates, error rollback, rule CRUD, config history/rollback, output creation.

**UI quality audit:** Enterprise config management UX, clear save states, validation inline.

**Acceptance criteria:**
- All CRUD operations verified for correct mutation handling
- At least 2 UI quality improvements

---

### R26 -- UI Delivery, Metrics & Spillover

**Files:**
- `src/ui/react-app/src/routes/delivery-page.tsx` (170 lines)
- `src/ui/react-app/src/routes/metrics-page.tsx` (247 lines)
- `src/ui/react-app/src/routes/spillover-page.tsx` (134 lines)

**Code audit:** Delivery controls, metric display, spillover operations.

**UI quality audit:** Monitoring dashboard feel, metric formatting, health badge colors, alert hierarchy.

**Acceptance criteria:**
- All control actions verified for correct API calls
- At least 1 UI quality improvement

---

### R27 -- UI Secondary Pages

**Files:**
- `src/ui/react-app/src/routes/channels-page.tsx` (86 lines)
- `src/ui/react-app/src/routes/capabilities-page.tsx` (82 lines)
- `src/ui/react-app/src/routes/recipes-page.tsx` (236 lines)
- `src/ui/react-app/src/routes/learn-page.tsx` (468 lines)
- `src/ui/react-app/src/routes/reuse-page.tsx` (237 lines)
- `src/ui/react-app/src/routes/processing-page.tsx` (324 lines)

**Audit focus:** Consistent page structure, informative empty states, learn page accuracy, processing page config editing.

**Acceptance criteria:**
- All pages verified for consistent structure and empty states
- At least 1 fix across these pages

---

### R28 -- UI Shared Components, Hooks & Libraries

**Files:**
- `src/ui/react-app/src/components/ui.tsx` (514 lines)
- `src/ui/react-app/src/hooks/use-operator-data.ts` (236 lines)
- `src/ui/react-app/src/lib/api.ts` (533 lines)
- `src/ui/react-app/src/lib/learn.ts` (1149 lines)
- `src/ui/react-app/src/lib/format.ts` (163 lines)
- `src/ui/react-app/src/lib/setup-progress.ts` (234 lines)
- `src/ui/react-app/src/lib/sse-bridge.tsx` (182 lines)
- `src/ui/react-app/src/lib/runtime.ts` (229 lines)
- `src/ui/react-app/src/lib/ui-state.tsx` (92 lines)
- `src/ui/react-app/src/lib/toast-context.tsx` (22 lines)
- `src/ui/react-app/src/types/api.ts` (223 lines)

**Audit focus:** api.ts error handling, SSE reconnection logic, format utility edge cases, component accessibility, type alignment.

**Acceptance criteria:**
- SSE reconnection logic verified
- API error handling verified for all endpoints
- At least 2 fixes across shared code

---

## Phase 7: Tests & Cross-Cutting

### R29 -- Rules Engine & Matchers

**Files:**
- `src/rules/engine.ts` (188 lines)
- `src/rules/matchers.ts` (202 lines)

**Functions to audit:**
- `RuleEngine.evaluate` (line 94), `RuleEngine.testMatch` (line 137)
- `compileGlobPathMatcher` (line 31), `compilePathMatcher` (line 56), `compileClientIpMatcher` (line 123), `compileMatcher` (line 172)

**Audit focus:** ReDoS safety, rule precedence determinism, matcher edge cases (empty path, trailing slashes).

**Acceptance criteria:**
- All matchers verified for edge cases
- ReDoS safety confirmed
- At least 1 matcher correctness or safety fix

---

### R30 -- Logging Subsystem Modules

**Files:** 33 files in `src/plugins/logging/` (~16,945 lines total)

**Priority files:** `config-resolution.ts` (1052L), `simulation.ts` (1317L), `preflight.ts` (1366L), `processors.ts` (885L), `event-builder.ts` (571L), `vendor-profiles.ts` (750L), `delivery-spillover.ts` (521L), `spillover-operations.ts` (594L), `runtime-health.ts` (528L), `runtime-state.ts` (508L)

**Audit focus:** Cross-module type alignment, dead code, duplicated utilities, config-resolution correctness.

**Acceptance criteria:**
- Duplicated utilities consolidated where safe
- At least 2 cross-module fixes
- Dead code removed where confirmed

---

### R31 -- Test Coverage Audit

<!-- Changed 2026-03-31: refreshed the R31 test-inventory counts to match the current repository after the post-review roadmap work expanded the suite. -->
**Files:** 76 test files in `tests/` (~29,161 lines as of 2026-03-31)

**Approach:**
- Run `npm test -- --coverage` for baseline numbers
- Identify top 5 highest-risk uncovered areas from P1/P2 findings
- For each gap: describe scenario, provide skeleton test
- Check for tests that test implementation not behavior
- Check for flaky test patterns

**Acceptance criteria:**
- Coverage report documented
- Top 5 gaps identified with skeleton tests
- At least 2 new test cases for bugs found in earlier slices

---

## Phase 8: Second Wave — Security, Performance, Drift, Ops, Docs

### R32 — Security: Admin Surface AuthZ & API Key Handling

**Files:**
- `src/admin/auth.ts`
- `src/admin/server.ts`
- `src/admin/routes/config.ts`
- `src/admin/routes/plugins.ts`
- `src/admin/routes/rules.ts`

**Audit focus:**
- AuthZ completeness: Does every admin route enforce authentication? Are there any routes that bypass `verifyAdminAuth`?
- API key handling: Are key values ever written to logs, error responses, or stack traces? Is timing-safe comparison used consistently?
- Error responses: Do validation errors or 500s leak file paths, stack traces, or internal config structure?
- CORS: Is the admin server's CORS configuration present and appropriately restrictive?
- Header injection: Can malformed `Authorization` header values trigger unexpected behavior?

**Acceptance criteria:**
- All admin routes confirmed to require auth or have explicit exemption documented
- No key material in logs or error payloads confirmed
- CORS stance documented or hardened
- At least 1 confirmed security fix

---

### R33 — Security: Proxy/SSRF & Outbound Delivery Trust

**Files:**
- `src/core/proxy.ts`
- `src/plugins/logging/http-delivery.ts` (config + URL handling)
- `src/plugins/logging/otlp-delivery.ts` (config + URL handling)

**Audit focus:**
- `parseTargetUrl`: Does it allow `file://`, `ftp://`, or internal IP ranges (127.x, 169.254.x, 10.x, 172.16-31.x, 192.168.x)? DNS rebinding scenarios?
- Upstream URL rules: Are delivery endpoint URLs (from config) validated at startup or only at send time?
- Config-supplied URL trust: Can a POST `/admin/apply` inject a delivery URL pointing to internal infrastructure?
- `assertValidHttpUrl` divergence: Does validation logic differ between http-delivery and otlp-delivery?

**Acceptance criteria:**
- SSRF surface in `parseTargetUrl` documented with any needed restrictions
- Delivery URL validation confirmed or hardened
- At least 1 SSRF-related finding documented or confirmed clean

---

### R34 — Security: Path/Disk & Config Apply Smuggling

**Files:**
- `src/config/loader.ts` (`loadConfigFile`)
- `src/cli/` entry points accepting `--config` flag
- `src/admin/routes/config.ts` (POST /admin/apply)
- `src/admin/services/` (config apply service)

**Audit focus:**
- Config file paths: Is the `--config` CLI argument sanitized against path traversal?
- Symlink traversal: Does `loadConfigFile` follow symlinks into sensitive locations?
- POST apply smuggling: Can deeply nested YAML/JSON keys cause prototype pollution? Are YAML anchors/aliases bounded?
- YAML parsing safety: Is a safe parser mode used (no `js-yaml` `load()` with untrusted input — must be `safeLoad()` or schema-restricted)?

**Acceptance criteria:**
- Config file path handling audited end-to-end
- YAML parsing safety confirmed
- POST apply input validated against schema before processing
- At least 1 confirmed fix or clean confirmation with evidence

---

### R35 — Performance & Capacity

**Files:**
- `src/plugins/logging.plugin.ts` (hot path: `emitEvent`, `onRequest`, `onResponse`)
- `src/plugins/logging/http-delivery.ts` (queue and backpressure)
- `src/plugins/logging/otlp-delivery.ts` (queue and backpressure)
- `src/core/server.ts` (`handleRequest` hot path)

**Audit focus:**
- Hot-path allocations: Does `emitEvent` create unnecessary object copies or array spreads on every request?
- Backpressure: What happens when both HTTP and OTLP delivery queues are full simultaneously? Is there coordinated backpressure back to `emitEvent`?
- Spillover interaction: Does the spillover system engage before queues overflow, or only after data loss?
- Timeouts alignment: Are delivery, proxy, and request timeouts consistent and sensibly ordered (proxy < request)?
- Timer accumulation: Are `setTimeout`/`setInterval` handles consistently cleared in cleanup paths?

**Acceptance criteria:**
- Hot-path allocation profile documented
- Backpressure flow traced end-to-end (enqueue → full → spillover → drain)
- At least 1 performance or capacity fix

---

### R36 — OpenAPI / Implementation / UI Drift

**Files:**
- `openapi/` spec files (all admin routes)
- `src/admin/routes/` (all route files)
- `src/ui/react-app/src/lib/api.ts`
- `src/ui/react-app/src/types/api.ts`
- `src/admin/openapi.ts`

**Audit focus:**
- For every admin route: does the Fastify JSON schema match the OpenAPI spec? Do the TypeScript types match both? Does `api.ts` call the correct method, path, and expect the right response shape?
- Missing fields: Response fields returned by the implementation but absent from spec or React types
- Extra fields: Spec-defined fields the implementation never sends
- Error shape consistency: Do all error responses follow a consistent `{ error: string }` shape across spec, implementation, and React error handling?

**Acceptance criteria:**
- Every admin route cross-checked (spec vs Fastify schema vs React types vs api.ts call)
- Drift table produced listing any mismatches
- At least 2 drift fixes applied

---

### R37 — Second Wave Modularization: Delivery Files

**Files:**
- `src/plugins/logging/http-delivery.ts`
- `src/plugins/logging/otlp-delivery.ts`

**Extraction targets:**
- `http-delivery.ts`: Vendor resolver functions (`resolveDatadogOutput`, `resolveSplunkHecOutput`, `resolveElasticOutput`, `resolveLokiOutput`) → `http-delivery-vendors.ts`
- Shared utilities (`cloneValue`, `isPlainObject`, `truncate`, `readResponseBody`, `assertValidHttpUrl`) duplicated across both files → `delivery-utils.ts`
- `otlp-delivery.ts`: OTLP serialization functions (`toOtlpExportRequest`, `toOtlpLogRecord`, `toAnyValue`, `normalizeTraceId`, `normalizeSpanId`) → `otlp-serialization.ts`

**Modularization rules:** Same as R09-R14 — no logic changes, public API preserved, barrel re-exports, all import paths continue to work.

**Acceptance criteria:**
- `http-delivery.ts` reduced to under 900 lines
- `otlp-delivery.ts` reduced to under 750 lines
- Shared utilities deduplicated into one module
- Zero lint regressions, build passes, all tests pass

---

### R38 — Second Wave Modularization: Diagnostics & Learn

**Files:**
- `src/config/diagnostics.ts`
- `src/ui/react-app/src/lib/learn.ts`

**Extraction targets:**
- `diagnostics.ts`: Message-building group → `diagnostics-messages.ts`; fuzzy-match utilities (`getClosestValue`, `levenshteinDistance`) → `diagnostics-fuzzy.ts`; path-inference regex cluster → `diagnostics-path-inference.ts`
- `learn.ts`: Static tutorial data structures → `learn-content.ts`; builder logic separated from static content

**Acceptance criteria:**
- `diagnostics.ts` reduced to under 550 lines
- `learn.ts` reduced to under 500 lines
- Zero lint regressions, build passes, all tests pass

---

### R39 — UX / Accessibility / Resilience

**Files:**
- `src/ui/react-app/src/shell.tsx`
- `src/ui/react-app/src/components/ui.tsx`
- `src/ui/react-app/src/lib/sse-bridge.tsx`
- `src/ui/react-app/src/routes/` (setup wizard pages)

**Audit focus:**
- Focus order: Does Tab order follow visual reading order? Are modals/dialogs focus-trapped?
- Labels: Do all form inputs have associated `<label>` elements or `aria-label`? Do icon-only buttons have `aria-label`?
- Keyboard nav on wizard: Can the setup wizard be completed entirely with keyboard?
- Keyboard nav on tables: Can table row action buttons be reached without a mouse?
- Offline/admin-down: When the admin API is unreachable, does the UI show a clear actionable error state rather than blank panels?
- SSE reconnect: Does `sse-bridge.tsx` reconnect after network interruption with backoff? Can duplicate events arrive post-reconnect and are they deduplicated?

**Acceptance criteria:**
- All form fields verified for label association
- All icon-only interactive elements have `aria-label`
- SSE reconnect logic traced and verified or hardened
- Offline/error state documented for all panels
- At least 2 a11y fixes and 1 resilience fix

---

### R40 — Packaging & Ops

**Files:**
- `Dockerfile`
- `deploy/docker-compose.sidecar.yaml`
- `deploy/kubernetes-sidecar.yaml`
- `src/cli/` (env-only vs YAML config paths)

**Audit focus:**
- Dockerfile: Does the healthcheck use the correct admin port env var? Is `start-period` adequate for cold starts? No dev artifacts in runtime stage?
- Signals: Does `dumb-init` forward SIGTERM to Node.js? Does graceful shutdown complete within Docker stop timeout?
- Compose/K8s: Are liveness/readiness probes defined in K8s manifest pointing to `/health`? Resource limits and requests set?
- Env-only config: Can the server boot with zero config files using only environment variables? Is this path documented in CLI help?

**Acceptance criteria:**
- Docker healthcheck verified correct
- K8s probes confirmed present
- Env-only boot path tested or documented
- At least 1 ops fix

---

### R41 — Product Truth / Docs

**Files:**
- `README.md`
- `docs/SECURITY_HARDENING.md`
- `docs/FAILURE_MODES.md`
- `docs/SRE_RUNBOOKS.md`

**Audit focus:**
- README vs actual behavior: Does the README accurately reflect current config format, CLI flags, and feature set? References to removed/renamed features?
- `SECURITY_HARDENING.md` vs code paths: Do hardening recommendations match what the code actually does (cross-reference R32 findings)?
- `FAILURE_MODES.md` vs code: Are documented failure modes still accurate after P1-P7 fixes?
- `SRE_RUNBOOKS.md`: Do runbook commands reference current CLI flags and config keys?
- Dead doc sections: Any sections describing features that no longer exist?

**Acceptance criteria:**
- README accuracy verified for config format and CLI flags
- At least 1 doc section updated to match current code
- Security hardening claims verified against code
- At least 1 FAILURE_MODES or SRE_RUNBOOKS correction

---

## Phase 9: UI Dark Minimal Redesign (Priority — run before P8)

> **Goal:** Transform the UI from warm, heavy, college-project aesthetic to dark, sleek, minimal, professional.
> Uses `review/prompts/ui-dark-redesign-agent.md` — the agent decides implementation details.

### R42 — Dark Redesign Part 1: Global Tokens, Sidebar, Navigation, Layout Shell

**Files:**
- `src/ui/react-app/src/styles.css` (`:root` variables, `.sidebar`, `.nav-link`, `.nav-link-active`, `.topbar`, `.brand`, `.sidebar-*`, `.progress-*`, `.app-shell`, `.main-shell`, `.content`, `.page-shell`)
- `src/ui/react-app/src/shell.tsx` (check for any inline styles or hardcoded colors)

**Design problems to solve:**
- The entire color palette is warm (beige backgrounds, orange accents, cream text) — must be replaced with a cool dark system
- The sidebar has a warm orange radial glow on top of a dark navy — it looks dated
- Nav links animate with `translateX` on hover — playful, not professional
- Nav link active/hover states are inconsistent (both use the same treatment)
- The topbar floats with no visual anchor — no border, just a bottom margin
- CSS variables are defined but dozens of hardcoded hex/rgba values exist throughout the file bypassing the variable system
- There are no CSS variables for elevated surface backgrounds, hover states, or accent-subtle tints — forcing hardcoded values everywhere

**Scope:**
- Replace the entire `:root` custom property block with a dark-mode token system
- Remove all hardcoded color values in the sidebar, nav, topbar, and shell sections
- All colors must go through CSS variables — zero hardcoded hex/rgba in scope sections
- The `backdrop-filter: blur` on cards/panels should be removed (useless on dark backgrounds, adds paint cost)

**Acceptance criteria:**
- No warm colors visible anywhere in the shell, sidebar, or navigation
- No hardcoded hex/rgba color values in the `:root`, sidebar, nav, topbar, or shell CSS sections
- All colors flow through CSS variables
- Active nav link is visually distinct from hover (e.g. accent-colored left-border indicator)
- Topbar has clear visual separation from page content
- `npm run build` passes, `npm run lint` passes

---

### R43 — Dark Redesign Part 2: Components, Typography, Density

**Files:**
- `src/ui/react-app/src/styles.css` (all component classes: `.card`, `.panel`, `.button*`, `.badge*`, `.notice*`, `.wizard-step*`, `.code-block`, `.data-table`, `.help-*`, `.import-dropzone`, `.text-input`, `.select-input`, `.text-area`, `.toast*`, `.nested-card`, `.welcome-*`, `.capability-focus`, `.inline-code`, `.metric-*`, `.docs-api-item*`)
- `src/ui/react-app/src/components/ui.tsx` (read to understand component structure — do not change TypeScript logic)

**Design problems to solve:**
- Cards and panels have excessive `border-radius` (1.2rem) making them look "bubbly" and toy-like
- Heavy `box-shadow` on every card (`0 24px 64px`) creates visual clutter across all pages
- Buttons use dark navy background with cream text — looks like 2010 government website
- Ghost button has opaque white background — completely wrong for dark mode
- Warning/error buttons use light pastel backgrounds — wrong for dark mode
- Badges use warm-tinted backgrounds — inconsistent with a cool dark palette
- Form inputs have opaque white background — wrong for dark mode
- The wizard step active state uses warm orange highlight
- Code blocks use a bespoke dark navy (`#11263f`) that doesn't match the rest of the dark system
- Notices use warm-tinted backgrounds inconsistent with the redesigned semantic colors
- The `capability-focus` box uses warm cream background
- `.docs-api-item` has white frosted background — wrong for dark mode
- Component spacing/padding is too loose, making pages feel sparse and bloated simultaneously
- Font weight hierarchy is flat — insufficient visual differentiation between headings and body

**Scope:**
- All component color values → CSS variables (zero hardcoded hex/rgba remaining in scope)
- Reduce `border-radius` across all components for sharper, more precise geometry
- Remove or dramatically reduce `box-shadow` — use `border` for separation instead
- Fix all button variants for dark mode
- Fix all badge variants for dark mode
- Fix form inputs for dark mode
- Fix all remaining warm-color highlights (wizard, capability focus, dropzone hover, help button open)
- Typography: add `letter-spacing: -0.02em` to headings and metric values for modern feel
- Tighten component density: reduce padding where it's excessive

**Acceptance criteria:**
- No warm colors visible on any component across any page
- No hardcoded hex/rgba color values anywhere in the entire CSS file
- All components visually consistent — the palette feels like a single cohesive system
- Reduced visual weight: pages feel crisp and information-dense, not spacious and bloated
- `npm run build` passes, `npm run lint` passes
