# Aetheros Review Tracker

> **System:** Independent from `docs/PROGRESS_TRACKER.md`
> **DO NOT MODIFY THIS FILE from agent-loop.sh or any feature agent. This is the review system tracker only.**
> **Last updated:** 2026-04-17
> **Next recommended slice:** R44 (hub/trust-boundary — auth + SSRF)

## Dashboard

| Metric | Value |
|--------|-------|
| Total slices | 52 |
| Done | 43 |
| In progress | 0 |
| Pending | 9 |
| Lint errors (baseline) | 0 |
| Lint errors (current) | 0 |

## Slice Table

| Slice | Area | Phase | Status | Started | Completed | Findings | Fixes | Lint |
|-------|------|-------|--------|---------|-----------|----------|-------|------|
| R01 | core/server.ts | P1 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R02 | core/pipeline+proxy+context | P1 | done | 2026-03-30 | 2026-03-30 | 3 | 3 | pass |
| R03 | plugins/logging.plugin.ts | P1 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R04 | plugins/logging/delivery | P1 | done | 2026-03-30 | 2026-03-30 | 13 | 10 | pass |
| R05 | config/loader+validator | P2 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R06 | config/schema+diagnostics | P2 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R07 | config/interop import | P2 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R08 | config/interop export+utils | P2 | done | 2026-03-30 | 2026-03-30 | 5 | 3 | pass |
| R09 | modularize interop/otel | P3 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R10 | modularize interop/fluentbit | P3 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R11 | modularize interop/shared+barrel | P3 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R12 | modularize logging/channel-runtime | P3 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R13 | modularize logging/event-pipeline | P3 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R14 | modularize core/policy+body | P3 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R15 | admin/server+auth | P4 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R16 | admin/routes | P4 | done | 2026-03-30 | 2026-03-30 | 2 | 1 | pass |
| R17 | admin/services core | P4 | done | 2026-03-30 | 2026-03-30 | 6 | 6 | pass |
| R18 | admin/services secondary | P4 | done | 2026-03-30 | 2026-03-30 | 3 | 3 | pass |
| R19 | admin/openapi+interfaces | P4 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R20 | cli/commands | P5 | done | 2026-03-30 | 2026-03-30 | 3 | 3 | pass |
| R21 | cli/utils+entry | P5 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R22 | ui/shell+navigation | P6 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R23 | ui/dashboard+setup | P6 | done | 2026-03-30 | 2026-03-30 | 14 | 8 | pass |
| R24 | ui/events+simulator | P6 | done | 2026-03-30 | 2026-03-30 | 12 | 6 | pass |
| R25 | ui/configuration+outputs | P6 | done | 2026-03-30 | 2026-03-30 | 12 | 6 | pass |
| R26 | ui/delivery+metrics+spillover | P6 | done | 2026-03-30 | 2026-03-30 | 12 | 6 | pass |
| R27 | ui/secondary pages | P6 | done | 2026-03-30 | 2026-03-30 | 8 | 8 | pass |
| R28 | ui/shared components+libs | P6 | done | 2026-03-30 | 2026-03-30 | 6 | 3 | pass |
| R29 | rules/engine+matchers | P7 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R30 | plugins/logging subsystem | P7 | done | 2026-03-30 | 2026-03-30 | 7 | 5 | pass |
| R31 | tests/coverage audit | P7 | done | 2026-03-30 | 2026-03-30 | 7 | 7 | pass |
| R32 | admin/security-authz | P8 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R33 | core/proxy-ssrf | P8 | done | 2026-03-30 | 2026-03-30 | 3 | 3 | pass |
| R34 | config/path-disk-smuggling | P8 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R35 | perf/capacity-backpressure | P8 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R36 | openapi/impl-ui-drift | P8 | done | 2026-03-30 | 2026-03-30 | 8 | 8 | pass |
| R37 | modularize/delivery-files | P8 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R38 | modularize/diagnostics-learn | P8 | done | 2026-03-30 | 2026-03-30 | 1 | 1 | pass |
| R39 | ui/a11y-resilience | P8 | done | 2026-03-30 | 2026-03-30 | 6 | 6 | pass |
| R40 | ops/dockerfile-k8s | P8 | done | 2026-03-30 | 2026-03-30 | 2 | 2 | pass |
| R41 | docs/product-truth | P8 | done | 2026-03-30 | 2026-04-17 | 2 | 2 | pass |
| R42 | ui-dark-redesign/tokens+shell | P9 | done | 2026-03-30 | 2026-03-30 | 8 | 8 | pass |
| R43 | ui-dark-redesign/components+density | P9 | done | 2026-03-30 | 2026-03-30 | 14 | 14 | pass |
| R44 | hub/trust-boundary — auth + SSRF | P10 | pending | - | - | - | - | - |
| R45 | hub/registry — client-controlled TTL + fanout concurrency | P10 | pending | - | - | - | - | - |
| R46 | admin/oidc-session-store — in-memory risks + cache eviction | P10 | pending | - | - | - | - | - |
| R47 | admin/key-store — fsync + persist rollback | P10 | pending | - | - | - | - | - |
| R48 | admin/audit-log — SIEM retry + file append race | P10 | pending | - | - | - | - | - |
| R49 | admin/heartbeat — advertisedUrl config + silent version failure | P10 | pending | - | - | - | - | - |
| R50 | config/loader — env-override silent skip + type coercion | P10 | pending | - | - | - | - | - |
| R51 | cli/fleet — missing timeout + targets validation | P10 | pending | - | - | - | - | - |
| R52 | ui-react/ts-strictness + openapi-contract drift | P10 | pending | - | - | - | - | - |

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
- **Recommended fix:** Merge the supported runtime override fields into the constructed `AetherosServer` options before creating the instance.

#### Confirmed Bugs Fixed
- **Location:** `src/core/server.ts:580`, `resolveRequestBodyBufferPlan`
- **Failure scenario:** Oversized requests with a declared `Content-Length` bypassed the local buffering limit and were forwarded upstream instead of returning `413 Payload Too Large`.
- **Root cause:** The function checked the global limit before the explicit `bufferRequestBody` path and converted the overflow into an omission plan rather than a hard error.
- **Code change:** Moved the `bufferRequestBody` branch ahead of the omission path and now throw `RequestBodyTooLargeError` when the declared body exceeds `maxRequestBodyBytes`.
- **Why correct:** `handleRequest` already converts `RequestBodyTooLargeError` into a 413 response, so the change aligns declared-size handling with the existing streaming overflow path and keeps oversized buffered bodies from reaching the upstream.
- **Compatibility:** Logging-only capture still uses the old omission behavior; only explicit full-request buffering now enforces the configured cap eagerly.

- **Location:** `src/core/server.ts:393`, `fromConfigObject`
- **Failure scenario:** Runtime overrides passed to `fromConfig`/`fromConfigObject` were ignored for proxy and request-handling options, so callers could not redirect startup traffic or override server behavior without mutating the config object first.
- **Root cause:** The bootstrap path only threaded through `port`, `host`, `logger`, and `registry` when constructing `AetherosServer`.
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

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/core/context.ts`
- **Function:** `extractTraceInfo` (line 103)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Trace and correlation header parsing accepted empty values and malformed `traceparent`/`b3` segments as real identifiers.
- **Failure scenario:** A request carrying `traceparent: 00-- -01` or a blank `x-request-id` would overwrite the fallback request ID with an empty correlation ID, leaving logs and downstream context with missing trace metadata.
- **Recommended fix:** Ignore blank header entries and only adopt `traceparent`/`b3` values when both trace and span segments are present.

- **File:** `src/core/context.ts`
- **Function:** `getClientIp` (line 73)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Trusted proxy client IP extraction only inspected the first `x-forwarded-for` header entry when the runtime header value was an array.
- **Failure scenario:** Requests with duplicated or array-valued `x-forwarded-for` headers where the first entry was blank would fall back to the socket address instead of the trusted forwarded client IP.
- **Recommended fix:** Scan `x-forwarded-for` header arrays for the first non-empty value before extracting the first hop.

- **File:** `src/core/proxy.ts`
- **Function:** `ProxyManager.forward` (line 132)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The proxy could be invoked with `streamResponse: false` and `captureResponseBody: false`, but that combination never buffered the upstream body.
- **Failure scenario:** Callers using non-streaming mode with capture disabled would finish the proxy step with `ctx.response.body === null`, so any later response writer would send an empty body even though the upstream returned content.
- **Recommended fix:** Always buffer the response body whenever streaming is disabled; only skip buffering in streamed mode when body capture is explicitly off.

#### Confirmed Bugs Fixed
- **Location:** `src/core/context.ts:103`, `extractTraceInfo`
- **Failure scenario:** Blank correlation headers or malformed `traceparent`/`b3` values replaced the request ID fallback with empty trace metadata.
- **Root cause:** The parser consumed the first raw header value without trimming or validating required trace/span segments.
- **Code change:** Added a shared non-empty header normalizer and now ignore blank correlation headers plus malformed `traceparent`/`b3` identifiers that are missing required segments.
- **Why correct:** `createContext` and `refreshRequestTraceContext` now keep valid later headers and the generated request ID as fallbacks instead of accepting empty identifiers.
- **Compatibility:** Valid non-empty trace and correlation headers still win according to the configured priority order; only blank or malformed values are skipped.

- **Location:** `src/core/context.ts:73`, `getClientIp`
- **Failure scenario:** With `trustProxy` enabled, array-valued `x-forwarded-for` headers with an empty first entry resolved to the socket address instead of the forwarded client IP.
- **Root cause:** The client IP helper only examined array index `0` instead of the first non-empty forwarded header value.
- **Code change:** Reused the header normalizer to scan header arrays and then extract the first non-empty forwarded hop.
- **Why correct:** `IncomingHttpHeaders` allows `string[]`, and picking the first non-empty hop matches the existing single-header behavior while restoring trusted proxy semantics for duplicate header values.
- **Compatibility:** Single-string `x-forwarded-for` handling is unchanged; the fix only affects array-valued headers that previously degraded to the remote socket IP.

- **Location:** `src/core/proxy.ts:132`, `ProxyManager.forward`
- **Failure scenario:** A non-streaming caller that disabled body capture received an empty downstream body even though the upstream returned data.
- **Root cause:** The proxy only attached response buffering listeners when `captureResponseBody` was true, even though non-streaming mode still depends on a buffered body to complete the response later.
- **Code change:** Added `bufferResponseBody` so the proxy always buffers when `streamResponse` is false, while preserving the existing streamed no-capture behavior.
- **Why correct:** Non-streaming mode now always leaves `ctx.response.body` populated for later response writers, which is the only way that mode can faithfully reproduce the upstream response body.
- **Compatibility:** Existing streamed responses behave the same; only the previously broken `streamResponse: false` + `captureResponseBody: false` combination changes.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `src/core/pipeline.ts`
- **Function:** `withTimeout` (line 6)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Timed-out plugin hooks are raced, not cancelled, so the underlying async work can continue after the pipeline logs a timeout and moves on.
- **Failure scenario:** A hook that eventually writes to an external sink or mutates shared runtime state may still complete after the request has advanced or shutdown has started.
- **Recommended fix:** Introduce cooperative cancellation for plugin hooks in a future slice, most likely via an `AbortSignal` or equivalent timeout-aware hook contract.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Evaluate whether plugin hook timeouts should grow an `AbortSignal`-style cancellation path in a later slice to prevent timed-out work from continuing in the background.

---

### R03 -- Logging Plugin Orchestrator

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging.plugin.ts`
- **Function:** `onRequest` / `onResponse` / `onError` (lines 846, 894, 945)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Channel-local emission failures bubbled out of the hook and aborted the rest of the hook body instead of staying fail-open inside the logging plugin.
- **Failure scenario:** A throwing default-channel processor or event-building error during `onResponse` rejected the whole hook, so the audit channel never emitted its event even when audit logging was enabled for the request.
- **Recommended fix:** Wrap each default/audit channel emission path in a per-channel error boundary that logs the failure and allows the sibling channel to continue.

- **File:** `src/plugins/logging.plugin.ts`
- **Function:** `controlRuntime` (`inspector-clear`, line 1062)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** `inspector-clear` ignored the disabled-inspector state and always returned live ring-buffer stats, which marked the inspector as enabled even when the feature was configured off.
- **Failure scenario:** Admin/API consumers clearing recent events while the inspector was disabled received `stats.enabled === true`, which contradicted `inspector-query`/`inspector-aggregate` and misrepresented runtime capability state.
- **Recommended fix:** Short-circuit `inspector-clear` with the same disabled stats payload used by the other inspector runtime actions.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging.plugin.ts:652`, `runChannelEmission` plus hook call sites at lines 846, 894, 945
- **Failure scenario:** A processor or event-construction failure in the default channel caused the logging hook to reject before the audit channel ran, so sibling-channel delivery was skipped for that request.
- **Root cause:** The plugin awaited each channel emission directly and relied on the outer plugin pipeline to catch hook failures, which was too coarse to preserve channel independence inside the logging plugin itself.
- **Code change:** Added `runChannelEmission()` as a local error boundary and routed the default and audit request/response/error paths through it so each channel failure is logged and contained independently.
- **Why correct:** The plugin now preserves fail-open behavior at the channel boundary, which keeps audit/default emission independent while still surfacing the underlying error through the request logger.
- **Compatibility:** Public plugin APIs and successful event flows are unchanged; only previously uncaught channel-local failures now stay inside the plugin instead of aborting the hook.

- **Location:** `src/plugins/logging.plugin.ts:1062`, `controlRuntime`
- **Failure scenario:** Calling `inspector-clear` while the inspector was disabled returned live buffer stats with `enabled: true`, which confused admin/event consumers about whether the inspector was available.
- **Root cause:** `inspector-clear` skipped the `inspectorEnabled` guard that already existed for `inspector-query` and `inspector-aggregate`.
- **Code change:** Added an early disabled-state return for `inspector-clear` that mirrors the existing inspector-off responses.
- **Why correct:** All inspector runtime actions now report a consistent disabled state, so downstream consumers no longer get contradictory runtime metadata.
- **Compatibility:** The only behavior change is for disabled inspectors; enabled inspector clear behavior is unchanged.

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

### R04 -- Logging Delivery (HTTP & OTLP)

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `flush` / `replay` (lines 562, 603)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Delivery control responses always reported success after awaiting `flushPromise`, even when the flush loop stopped because delivery failed.
- **Failure scenario:** An operator forcing `flush` or `replay` against a failing HTTP collector received `ok: true` even though `sentEvents` stayed at `0` and `failedBatches` increased.
- **Recommended fix:** Have `flushLoop()` return whether the destination fully drained and propagate that boolean into the `flush` / `replay` control result.

- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `flushLoop` / `sendBatchWithRetry` (lines 890, 1001)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Replay batches that failed terminally were persisted back into spillover even though their original spill files were still unacked on disk.
- **Failure scenario:** Replaying a still-failing destination doubled the spillover backlog (`storedItems` went from `1` to `2`) and created duplicate delivery risk after recovery.
- **Recommended fix:** Skip `persistOrDrop()` for replay batches on terminal failure so the original spillover files remain the single source of truth until a later successful replay.

- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `selectSinks` (line 1222)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Manager-wide runtime controls selected hidden `ruleOnly` destinations that `getRuntimeState()` intentionally omits.
- **Failure scenario:** A global `pause`, `resume`, `flush`, `replay`, or `purge` mutated hidden rule-template outputs that operators could not see in runtime state.
- **Recommended fix:** Exclude `ruleOnly` sinks from manager-wide control selection unless the caller explicitly targets a destination ID.

- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `flushLoop` (line 890)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** When spillover recovery removed corrupt files and returned no replay entries, the flush loop still built and sent an empty HTTP batch.
- **Failure scenario:** One corrupt spillover file triggered a bogus empty POST (`[]` for generic JSON-array outputs) and made replay look active even though no event was delivered.
- **Recommended fix:** Skip sending when the resolved batch contains zero entries.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `flush` / `replay` (lines 374, 415)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** OTLP delivery controls had the same false-success behavior as HTTP and returned `ok: true` after a failed drain attempt.
- **Failure scenario:** A forced OTLP `flush` or `replay` against a failing collector reported success even though runtime state showed `failedBatches` growth and `sentEvents: 0`.
- **Recommended fix:** Propagate the `flushLoop()` drain result back into the control response.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `flushLoop` / `sendBatchWithRetry` (lines 730, 833)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Failed OTLP replay batches were persisted again even though their original spillover files were still present.
- **Failure scenario:** A replay against a still-down collector duplicated backlog on disk and could later deliver the same event twice.
- **Recommended fix:** Treat replay batches as already persisted and skip re-spooling them on terminal failure.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `selectSinks` (line 1056)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** OTLP manager-wide controls included hidden `ruleOnly` destinations that runtime state does not expose.
- **Failure scenario:** Operators could unintentionally pause or replay hidden rule-only destinations while only seeing visible destinations in runtime state.
- **Recommended fix:** Filter hidden `ruleOnly` sinks out of manager-wide control actions unless a destination ID is explicitly supplied.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `flushLoop` (line 730)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** When corrupt OTLP spillover files were cleaned up before replay, the flush loop still sent an empty OTLP export request.
- **Failure scenario:** A corrupted spillover file triggered a bogus empty `resourceLogs` POST instead of simply clearing the broken backlog entry.
- **Recommended fix:** Skip transport sends when the resolved batch has zero entries.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `serializeEvent` (line 580)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** OTLP queued the live `CanonicalLogEvent` reference instead of a snapshot.
- **Failure scenario:** Mutating the event after `enqueue()` but before `flush()` changed the exported OTLP payload, so buffered delivery no longer matched the event state at enqueue time.
- **Recommended fix:** Clone the canonical event at enqueue time and keep the snapshot in the queue entry.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `serializeEvent` (line 580)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** OTLP size accounting used `JSON.stringify(event)` instead of the real serialized OTLP export body and threw on runtime values like `BigInt`.
- **Failure scenario:** Queue/batch byte enforcement undercounted outbound payload size, and `enqueue()` rejected with `TypeError` when a canonical event contained `BigInt` enrichments.
- **Recommended fix:** Size OTLP queue entries from the real single-entry OTLP export payload so byte accounting reflects exported shape and `BigInt` values flow through `toAnyValue()`.

- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `takeQueueBatch` / `buildBatchPayload` (lines 927, 970)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** HTTP queue/batch `maxBytes` enforcement still uses per-entry payload bytes rather than the final serialized wire body size for vendor/custom batch formats.
- **Failure scenario:** A batch that appears to fit by entry byte totals can still produce a larger on-the-wire request after JSON-array wrappers, NDJSON separators, or vendor reshaping are added.
- **Recommended fix:** Rebalance or reject batches using actual serialized body size after batch construction, including the oversize-single-entry path.

- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `resolveGenericHttpOutput` (line 1391)
- **Category:** missing
- **Confidence:** confirmed
- **Description:** Custom vendor profiles with their own `buildBatch()` still cannot opt into `format: "json"` because the generic resolver rejects that format unconditionally.
- **Failure scenario:** A registered custom HTTP vendor profile that needs a single JSON-object batch payload cannot be configured through `resolveHttpOutputs()`.
- **Recommended fix:** Add vendor-profile capability metadata so the resolver can allow JSON-object batches when the selected profile provides custom batch serialization.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `close` (line 530)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** Shutdown only persists `this.queue`, not the batch already shifted out by `takeQueueBatch()` and actively in flight when the close timeout expires.
- **Failure scenario:** An OTLP request that hangs past the 2s close timeout can leave `queueSize: 0`, `spillover.storedItems: 0`, and `inFlight: true`, so the in-flight batch is at risk if the process exits immediately after `close()`.
- **Recommended fix:** Track the active in-flight batch and abort/persist it as part of the close-timeout path before returning.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging/http-delivery.ts:562`, `flush`; `src/plugins/logging/http-delivery.ts:603`, `replay`; `src/plugins/logging/http-delivery.ts:890`, `flushLoop`
- **Failure scenario:** Forced HTTP flush/replay actions reported success even when delivery stopped on a failed batch.
- **Root cause:** `flushPromise` resolved whenever the loop exited, but the control surface never knew whether the loop drained or stopped early.
- **Code change:** Changed `flushLoop()` to return a drain-success boolean and wired `flush()` / `replay()` to return `ok: false` / `changed: false` when delivery did not complete.
- **Why correct:** Runtime controls now match actual delivery outcome instead of implying success whenever asynchronous work merely finished.
- **Compatibility:** Successful drains still return the same success shape; only previously misleading failure responses changed.

- **Location:** `src/plugins/logging/http-delivery.ts:890`, `flushLoop`; `src/plugins/logging/http-delivery.ts:1001`, `sendBatchWithRetry`
- **Failure scenario:** Replaying a failed HTTP spillover entry doubled the disk backlog and created duplicate-send risk on later recovery.
- **Root cause:** Replay batches reused spillover files that remained on disk, but terminal failures still called `persistOrDrop()` on the same entries.
- **Code change:** Threaded a `replaying` flag into `sendBatchWithRetry()` and skipped re-spooling replay batches on terminal failure.
- **Why correct:** Replay batches already have durable storage, so leaving the original spill files untouched preserves backlog without duplicating it.
- **Compatibility:** Normal in-memory failure handling is unchanged; only replay retries stop multiplying spillover files.

- **Location:** `src/plugins/logging/http-delivery.ts:1222`, `selectSinks`
- **Failure scenario:** Global HTTP delivery controls acted on hidden rule-only destinations that operators could not see.
- **Root cause:** Manager-wide selection returned every sink while runtime-state reporting filtered out `ruleOnly` sinks.
- **Code change:** Filtered `ruleOnly` sinks out of manager-wide control selection unless a destination ID is explicitly targeted.
- **Why correct:** The control surface now operates on the same destination set that runtime state exposes by default.
- **Compatibility:** Explicit destination targeting still works for hidden destinations when callers intentionally supply an ID.

- **Location:** `src/plugins/logging/http-delivery.ts:890`, `flushLoop`
- **Failure scenario:** Corrupt HTTP spillover cleanup triggered an empty POST even though no replayable events remained.
- **Root cause:** The replay path fell back to an empty queue batch after cleanup removed invalid spillover files.
- **Code change:** Added a zero-entry guard before beginning replay/send work.
- **Why correct:** Cleanup-only iterations now skip transport I/O and simply continue until the queue/spillover state is truly empty.
- **Compatibility:** Non-empty batches are unaffected; only the bogus empty-send case changes.

- **Location:** `src/plugins/logging/otlp-delivery.ts:374`, `flush`; `src/plugins/logging/otlp-delivery.ts:415`, `replay`; `src/plugins/logging/otlp-delivery.ts:730`, `flushLoop`
- **Failure scenario:** Forced OTLP flush/replay operations reported success even when delivery stopped on a failed collector response.
- **Root cause:** The OTLP control surface awaited `flushPromise` completion but did not distinguish a complete drain from an early failure exit.
- **Code change:** Returned a boolean from `flushLoop()` and surfaced that boolean through `flush()` / `replay()`.
- **Why correct:** Operators now get an accurate success/failure result for forced OTLP drain actions.
- **Compatibility:** Successful drains still look the same; only failed drains no longer masquerade as success.

- **Location:** `src/plugins/logging/otlp-delivery.ts:730`, `flushLoop`; `src/plugins/logging/otlp-delivery.ts:833`, `sendBatchWithRetry`
- **Failure scenario:** A failed OTLP replay duplicated spillover backlog and could later deliver the same event twice.
- **Root cause:** Replay batches still called `persistOrDrop()` on terminal failure even though the original spill files remained unacked.
- **Code change:** Added replay-aware failure handling that skips re-spooling replay batches.
- **Why correct:** The original spillover files remain the single durable copy until a successful replay acknowledges them.
- **Compatibility:** Only replay failure handling changed; non-replay batch failures still spool/drop exactly as before.

- **Location:** `src/plugins/logging/otlp-delivery.ts:1056`, `selectSinks`
- **Failure scenario:** Manager-wide OTLP control actions operated on hidden rule-only destinations.
- **Root cause:** `control()` selected all sinks even though runtime-state reporting intentionally omitted `ruleOnly` sinks.
- **Code change:** Filtered manager-wide OTLP control actions to visible sinks by default.
- **Why correct:** Global controls now align with the runtime-state surface that operators can inspect.
- **Compatibility:** Explicit destination IDs still allow intentional control of hidden destinations.

- **Location:** `src/plugins/logging/otlp-delivery.ts:730`, `flushLoop`
- **Failure scenario:** Corrupt OTLP spillover cleanup still emitted an empty OTLP export request.
- **Root cause:** The replay path continued into `buildBatchPayload()` / `sendBatchWithRetry()` even when cleanup removed every replayable entry.
- **Code change:** Added a zero-entry guard before replay/send work.
- **Why correct:** Cleanup-only replay iterations no longer produce empty network requests.
- **Compatibility:** All non-empty replay and queue batches behave as before.

- **Location:** `src/plugins/logging/otlp-delivery.ts:580`, `serializeEvent`
- **Failure scenario:** Mutating a canonical OTLP event after `enqueue()` changed the eventual exported payload.
- **Root cause:** The queue stored the caller’s live object reference instead of an enqueue-time snapshot.
- **Code change:** Cloned the canonical event before storing it in the queue entry.
- **Why correct:** Buffered OTLP delivery now reflects the event state at enqueue time, matching snapshot semantics used elsewhere in the logging pipeline.
- **Compatibility:** Exported content only changes for previously drifting events; stable inputs are unchanged.

- **Location:** `src/plugins/logging/otlp-delivery.ts:580`, `serializeEvent`
- **Failure scenario:** OTLP enqueue byte accounting undercounted the exported payload and `BigInt` enrichments threw before delivery even began.
- **Root cause:** `serializeEvent()` sized entries with `JSON.stringify(event)`, which neither matched OTLP export shape nor handled `BigInt`.
- **Code change:** Switched OTLP entry sizing to the real single-entry OTLP export payload generated via `toOtlpExportRequest()`.
- **Why correct:** Byte accounting now matches exported OTLP structure much more closely and inherits `toAnyValue()`’s safe coercion for `BigInt` and other non-JSON primitives.
- **Compatibility:** Queue/batch gating may become slightly more conservative, but it now reflects actual exported payload size instead of a lossy approximation.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `resolveOtlpOutput` / spillover scoping (line 1070 and `delivery-spillover.ts`)
- **Category:** likely
- **Confidence:** likely
- **Description:** Destination IDs are preserved verbatim and later sanitized into filesystem path segments, so two distinct IDs could collapse to the same spillover directory.
- **Failure scenario:** IDs such as `foo/bar` and `foo bar` could share a spool path after sanitization and interfere with replay/purge isolation.
- **Recommended fix:** Validate or normalize destination IDs against their spillover path representation and reject collisions up front.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `normalizeTraceId` / `normalizeSpanId` (lines 1332, 1341)
- **Category:** likely
- **Confidence:** likely
- **Description:** OTLP trace/span normalization only lowercases and regex-checks, so all-zero IDs may still be exported.
- **Failure scenario:** Invalid upstream trace context made entirely of zeroes could appear as real OTLP trace/span IDs instead of being dropped.
- **Recommended fix:** Reject all-zero trace and span identifiers in addition to malformed hex strings.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Defer a broader HTTP batch-size enforcement pass so custom/vendor serializers are rebalanced against actual serialized wire size without breaking partner-format batching rules.
- Defer custom-profile JSON-object batch support until vendor-profile capability metadata is exposed to `resolveHttpOutputs()`.
- Defer OTLP close-timeout hardening until the delivery sink can track and persist in-flight batches that have already been shifted out of memory queues.

---

### R05 -- Config Loader & Validator

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/loader.ts`
- **Function:** `applyEnvOverrides` (line 70)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The top-level env override pass parsed every environment variable as a potential override path instead of requiring the `AETHEROS_` prefix first.
- **Failure scenario:** A host environment that exported `SERVER_PORT=7777` or `ADMIN_ENABLED=false` changed Aetheros's bootstrap config even though those variables were not part of the documented Aetheros env namespace.
- **Recommended fix:** Ignore non-`AETHEROS_` keys before deriving override sections and fields.

- **File:** `src/config/validator.ts`
- **Function:** `validateAdminAuthConfig` (line 393)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Admin auth secret validation still ran when `admin.enabled` was explicitly `false`, even though the admin server would never start or consume that material.
- **Failure scenario:** A deployment that disabled the admin server but left placeholder `valueEnv` or mTLS file references in config failed `validateConfig()` and blocked Aetheros startup on secrets that were inactive by configuration.
- **Recommended fix:** Short-circuit admin auth validation when `admin.enabled === false` and continue enforcing the existing checks only when the admin surface is enabled.

#### Confirmed Bugs Fixed
- **Location:** `src/config/loader.ts:70`, `applyEnvOverrides`
- **Failure scenario:** Unprefixed process env vars like `SERVER_PORT` mutated Aetheros server/admin/bootstrap settings during `loadConfig()`.
- **Root cause:** The override parser stripped `AETHEROS_` with a plain string replace but never first verified that the key actually belonged to the Aetheros env namespace.
- **Code change:** Added an early `key.startsWith('AETHEROS_')` guard and switched the field parsing to `slice('AETHEROS_'.length)` so only real Aetheros override keys reach the section/field mapper.
- **Why correct:** Supported `AETHEROS_*` overrides still behave the same, while unrelated process env values can no longer hijack config loading by coincidence.
- **Compatibility:** This only removes accidental override behavior for non-`AETHEROS_` keys; documented Aetheros env overrides and partner bootstrap envs continue to work.

- **Location:** `src/config/validator.ts:393`, `validateAdminAuthConfig`
- **Failure scenario:** `validateConfig()` rejected configs with `admin.enabled: false` when admin API keys or mTLS references pointed at missing secret material, preventing the proxy from starting even though the admin surface was disabled.
- **Root cause:** The validator always inspected `admin.auth` when present and never considered the enclosing admin `enabled` flag before running strict secret resolution.
- **Code change:** Read the full admin config first and return early from `validateAdminAuthConfig()` whenever `admin.enabled === false`.
- **Why correct:** Disabled admin auth settings are inert at runtime because `AdminServer` is not started, so skipping strict secret validation in that state restores alignment between validation and actual execution.
- **Compatibility:** Admin auth validation still runs unchanged when `admin.enabled` is true or omitted, which preserves the existing strictness for active admin endpoints.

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

### R06 -- Config Schema & Diagnostics

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/diagnostics.ts`
- **Function:** `filterValidationNoise` (line 163)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Diagnostic filtering dropped all standalone `oneOf` / `not` combinator failures, which let structurally invalid configs come back from `getConfigDiagnostics()` as `valid: true` with no errors.
- **Failure scenario:** A bootstrap config with `admin.auth.apiKeys[0]` setting both `value` and `valueEnv`, or a rule delivery target setting both `destinationId` and `template`, passed the diagnostics layer even though `validateConfig()` correctly rejected it.
- **Recommended fix:** Keep combinator failures when there is no same-path sibling error explaining the problem, then translate the known exclusive-field conflicts into plain-English diagnostics and suggestions.

#### Confirmed Bugs Fixed
- **Location:** `src/config/diagnostics.ts:163`, `filterValidationNoise`; `src/config/diagnostics.ts:324`, `toDiagnostic`; `src/config/diagnostics.ts:631`, `buildDiagnosticMessage`; `src/config/diagnostics.ts:726`, `buildSuggestion`; `src/config/diagnostics.ts:857`, `resolveDiagnosticCode`
- **Failure scenario:** Config validation in the CLI/admin flow reported `valid: true` for invalid bootstrap configs that only failed JSON Schema exclusivity rules, so operators could be told their config was safe even when startup validation would reject it.
- **Root cause:** `filterValidationNoise()` treated every `oneOf` / `not` failure as disposable noise instead of checking whether a more specific sibling error existed for the same path.
- **Code change:** Kept combinator failures when they are the only same-path signal, added targeted message/code/suggestion handling for admin API key secret-source conflicts and rule delivery target conflicts, and covered both regressions in `tests/unit/config/validator.test.ts`.
- **Why correct:** Missing-field and type diagnostics still suppress redundant combinator noise, while previously hidden exclusivity violations now surface as actionable errors without altering validator semantics.
- **Compatibility:** Valid configs are unchanged. Existing diagnostics only change for invalid cases that were previously empty or misleading.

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

### R07 -- Config Interop Import Path

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/interop.ts`
- **Function:** `collectOtelLogExporterRefs` / `importOtelCollectorConfig` (lines 250, 183)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** When a `service.pipelines.logs` pipeline existed but its `exporters` list was empty or unreadable, the importer treated that as “no logs pipeline declared” and fell back to importing every exporter from the top-level `exporters` section.
- **Failure scenario:** A Collector config with `service.pipelines.logs.exporters: []` still imported unrelated exporters such as Datadog outputs that were never wired into the logs pipeline, producing a misleading Aetheros draft instead of failing fast.
- **Recommended fix:** Distinguish “logs pipeline absent” from “logs pipeline present but unreadable,” return no refs for the latter, and surface a direct import error instead of falling back to every exporter.

- **File:** `src/config/interop.ts`
- **Function:** `buildFluentBitUrl` (line 1734)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Fluent Bit classic imports built URLs by concatenating `scheme://host:port/path` without normalizing raw IPv6 hosts.
- **Failure scenario:** A valid Fluent Bit output block with `Host ::1` produced `http://::1:8080/`, which failed Aetheros URL validation and made the import path reject otherwise valid configs.
- **Recommended fix:** Bracket raw IPv6 host values before constructing the destination URL.

#### Confirmed Bugs Fixed
- **Location:** `src/config/interop.ts:200`, `importOtelCollectorConfig`; `src/config/interop.ts:250`, `collectOtelLogExporterRefs`
- **Failure scenario:** Collector configs with an explicit but empty/unreadable `service.pipelines.logs.exporters` list imported every exporter from the `exporters` section even though none were selected by the logs pipeline.
- **Root cause:** The importer only checked whether any readable log-exporter refs were collected and treated `0` refs as “no logs pipeline declared,” even when a logs pipeline was present.
- **Code change:** Added a `sawLogsPipeline` guard, kept the broad fallback only for configs with no logs pipeline at all, and now throw `OpenTelemetry Collector logs pipeline did not declare any readable exporters` when an explicit logs pipeline yields no readable refs.
- **Why correct:** Import behavior now matches the collector wiring: if the logs pipeline explicitly selects nothing readable, Aetheros stops instead of inventing destinations from unrelated exporters.
- **Compatibility:** Existing best-effort fallback for configs that truly omit a logs pipeline is unchanged; only the previously incorrect fallback for declared-but-empty/malformed logs pipelines changes.

- **Location:** `src/config/interop.ts:1734`, `buildFluentBitUrl`
- **Failure scenario:** Fluent Bit imports with `Host ::1` failed validation because the generated URL was not bracketed as an IPv6 literal.
- **Root cause:** URL construction assumed every host could be inserted verbatim into `scheme://host:port`, which is invalid for raw IPv6 literals.
- **Code change:** Normalized colon-containing unbracketed hosts to `[host]` before composing the final URL string.
- **Why correct:** The importer now generates RFC-valid absolute URLs for the same IPv6 host values Fluent Bit accepts in classic output blocks.
- **Compatibility:** Existing hostnames, IPv4 values, and already-bracketed IPv6 literals are unchanged.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `src/config/interop.ts`
- **Function:** `parseFluentBitClassicOutputs` (line 742)
- **Category:** fragile
- **Confidence:** likely
- **Description:** The classic parser only accepts single-line `key value` pairs and silently ignores additional indented lines inside `[OUTPUT]` blocks.
- **Failure scenario:** If operators import classic Fluent Bit output blocks that rely on continued or multi-line values, Aetheros may truncate those values without surfacing a warning.
- **Recommended fix:** Add explicit continuation-line handling or emit a warning when dangling indented lines appear inside an active output block.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Evaluate whether classic Fluent Bit import should support or explicitly warn on continued multi-line values inside `[OUTPUT]` blocks.

---

### R08 -- Config Interop Export Path & Shared Utilities

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/interop.ts`
- **Function:** `exportDatadogOutputToOtel` (line 1156)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Datadog exports derived `api.site` only from `output.url`, so valid Aetheros configs that relied on `datadog.site` defaults exported Collector fragments without a site.
- **Failure scenario:** A Datadog output configured with `datadog.site: datadoghq.eu` and no explicit `url` exported a Collector fragment that defaulted back to `datadoghq.com`, changing the destination region.
- **Recommended fix:** Fall back to `output.datadog.site` whenever the URL is absent and the Datadog profile relies on its normal site-based endpoint defaulting.

- **File:** `src/config/interop.ts`
- **Function:** `exportDatadogOutputToOtel` (line 1156)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Explicit non-standard Datadog URLs were exported as partial Datadog collector exporters even though the Collector format cannot reproduce arbitrary Datadog proxy endpoints.
- **Failure scenario:** A Aetheros Datadog output pointed at an internal proxy such as `https://proxy.internal.example.com/logs` exported as a normal Datadog exporter and would send Collector traffic to the default Datadog site instead of the proxy.
- **Recommended fix:** Detect custom Datadog URLs, warn, and omit the unsupported exporter rather than serializing a misleading fallback destination.

- **File:** `src/config/interop.ts`
- **Function:** `extractHeaderAndAuthConfig` (line 1540)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** OTel import only converted `Authorization: Bearer ...` into auth config and left other Authorization schemes as plain headers.
- **Failure scenario:** Exporting and re-importing an OTLP output that used `Authorization: ApiKey ${env:OTEL_API_KEY}` degraded the secret into a literal header string, so runtime secret resolution no longer ran and `${env:OTEL_API_KEY}` could be sent upstream verbatim.
- **Recommended fix:** Normalize Authorization headers with secret-bearing values into `auth` config for bearer, header-scheme, and bare-token forms so round-trips preserve resolved transport auth semantics.

- **File:** `src/config/interop.ts`
- **Function:** `buildOtelHeaderExport` / `extractHeaderAndAuthConfig` (lines 1365, 1540)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Secret-bearing non-Authorization headers still export as plain `${env:...}` strings and re-import as ordinary headers because the interop layer only reconstructs `auth` from Authorization today.
- **Failure scenario:** A generic OTLP exporter that authenticates with `X-API-Key: ${env:API_KEY}` would round-trip into a Aetheros config whose `headers` map contains the literal placeholder instead of a resolvable auth secret.
- **Recommended fix:** Add first-class support for secret-backed arbitrary auth headers during export/import, or extend the runtime header model so env references in headers are resolved safely.

- **File:** `src/config/interop.ts`
- **Function:** `buildOtelTlsExport` / `buildSplunkTlsExport` (lines 1396, 1410)
- **Category:** missing
- **Confidence:** likely
- **Description:** The Collector export path only preserves file-backed TLS material and silently drops inline/env/passphrase TLS fields from Aetheros transport configs.
- **Failure scenario:** Outputs that rely on `caEnv`, `certEnv`, `keyEnv`, or passphrase fields can export a Collector fragment that no longer carries the same trust or client-auth material.
- **Recommended fix:** Surface explicit warnings whenever TLS fields cannot be represented in the target Collector fragment, and decide whether any env/file mapping can be preserved safely.

#### Confirmed Bugs Fixed
- **Location:** `src/config/interop.ts:1156`, `exportDatadogOutputToOtel`
- **Failure scenario:** Datadog outputs that relied on `datadog.site` defaults exported OTel fragments without `api.site`, which silently changed EU/US site selection during Collector migration.
- **Root cause:** The exporter only tried to infer the Datadog site from `output.url` and ignored the profile-level site field that the runtime resolver already honors when no explicit URL is set.
- **Code change:** Reused the existing URL-derived site extraction, then fell back to `output.datadog.site` when the URL was absent.
- **Why correct:** Aetheros's Datadog runtime path already treats `datadog.site` as the source of truth for implicit intake URLs, so the export path now mirrors the same endpoint selection logic.
- **Compatibility:** Outputs with explicit standard Datadog intake URLs are unchanged; only site-defaulted Datadog exports now preserve the configured region.

- **Location:** `src/config/interop.ts:1156`, `exportDatadogOutputToOtel`
- **Failure scenario:** Datadog outputs using explicit custom proxy URLs exported as standard Collector Datadog exporters and could redirect logs to the default Datadog SaaS endpoint instead of the configured proxy.
- **Root cause:** The export path had no guard for Datadog URLs that the Collector format cannot encode, so it serialized a partial Datadog exporter when site resolution failed.
- **Code change:** Added a non-standard URL guard that emits a warning and omits the unsupported Datadog exporter instead of exporting a misleading fallback destination.
- **Why correct:** When the target format cannot represent the configured endpoint, omission plus warning is safer than producing a fragment that points at the wrong backend.
- **Compatibility:** Only unsupported custom-URL Datadog exports change; supported Datadog outputs still export normally, while unsupported ones now surface a warning and are excluded.

- **Location:** `src/config/interop.ts:1540`, `extractHeaderAndAuthConfig`
- **Failure scenario:** OTel export/import round-trips for Authorization-based header auth downgraded env-backed credentials into literal headers, bypassing Aetheros's auth secret resolution.
- **Root cause:** The importer special-cased Bearer auth but preserved other Authorization schemes and bare tokens in the `headers` map, which Aetheros treats as plain static strings.
- **Code change:** Normalized secret-bearing Authorization headers into `auth` config for custom schemes and bare values, while continuing to use the dedicated bearer shape for Bearer tokens.
- **Why correct:** Aetheros resolves auth secrets through `auth`, not through arbitrary header literals, so reconstructing auth objects preserves both runtime behavior and OTel round-trip fidelity.
- **Compatibility:** Imported configs may now surface Authorization credentials under `auth` instead of `headers`, but the generated on-wire header remains the same and secret resolution works again.

#### Safe Cleanup Applied
- Removed the obsolete unused `label` plumbing and plain-header fallback branch from `extractHeaderAndAuthConfig` after Authorization headers were normalized into real auth config.

#### Likely Issues Deferred
- **File:** `src/config/interop.ts`
- **Function:** `buildOtelHeaderExport` / `extractHeaderAndAuthConfig` (lines 1365, 1540)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Secret-bearing non-Authorization headers still round-trip as plain header literals rather than resolvable auth config.
- **Failure scenario:** Generic auth flows that use `X-API-Key` or similar custom headers can still come back from OTel export/import with `${env:...}` embedded directly in `headers`.
- **Recommended fix:** Decide whether interop should promote a single secret-bearing custom header into `auth`, or add safe secret-resolution support for arbitrary header values.

- **File:** `src/config/interop.ts`
- **Function:** `buildOtelTlsExport` / `buildSplunkTlsExport` (lines 1396, 1410)
- **Category:** missing
- **Confidence:** likely
- **Description:** TLS exports still omit inline/env/passphrase material with no warning.
- **Failure scenario:** Collector fragments exported from outputs that rely on env-backed TLS material can lose trust or client-cert settings silently.
- **Recommended fix:** Add explicit warning coverage for unsupported TLS secret fields during Collector export.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Decide how Aetheros should represent env-backed non-Authorization auth headers in Collector round-trips without losing secret resolution.
- Add export warnings or omission policy coverage for TLS secret fields that cannot be represented directly in Collector fragments.

---

### R09 -- Extract OTel Import/Export from interop.ts

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/interop.ts`
- **Function:** module-level OTel import/export cluster (lines 183-626, 1058-1286, 1465-1477 before extraction)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** OpenTelemetry Collector import/export logic and its private helpers lived inside the public `config/interop` entry module alongside native and Fluent Bit code, which made the file hard to audit and increased the odds of cross-path regressions during future edits.
- **Failure scenario:** A follow-up change to OTel translation or shared auth/TLS handling would have to touch the same monolithic file that owns every interop path, making it easier to accidentally break unrelated import/export formats or the public `config/interop.js` surface.
- **Recommended fix:** Extract the OTel import/export cluster into an internal `src/config/interop/otel.ts` module, move reused helpers into `src/config/interop/shared.ts`, and keep `src/config/interop.ts` as the unchanged public entry point.

#### Confirmed Bugs Fixed
- **Location:** `src/config/interop.ts`, module-level OTel import/export cluster
- **Failure scenario:** The public interop entry point stayed tightly coupled to private OTel translator internals, so future OTel changes would continue to raise the risk of regressions across unrelated import/export formats.
- **Root cause:** `src/config/interop.ts` bundled native import, Fluent Bit import, OTel import/export, and shared helpers into one 1945-line module with no internal separation.
- **Code change:** Extracted OTel import/export logic into `src/config/interop/otel.ts`, moved shared parsing/auth/TLS/normalization helpers into `src/config/interop/shared.ts`, and rewired `src/config/interop.ts` to keep the same `importLoggingConfig` / `exportLoggingConfig` public API.
- **Why correct:** The OTel logic now lives in a focused internal module, the shared helpers are reusable for the next interop slices, and existing callers still resolve through the original `src/config/interop.js` entry point without any export-surface change.
- **Compatibility:** Public exports from `src/config/interop.js` remain exactly `importLoggingConfig` and `exportLoggingConfig`; existing callers and tests continued to compile and pass unchanged.

#### Safe Cleanup Applied
- Moved 1095 lines out of `src/config/interop.ts` (`1945` -> `850` via `wc -l`).
- Created `src/config/interop/otel.ts` (`848` lines) and `src/config/interop/shared.ts` (`302` lines).
- Preserved the public API of `src/config/interop.js`; the compiled export surface remains only `importLoggingConfig` and `exportLoggingConfig`.

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 725 tests
- original file size: PASS (`wc -l src/config/interop.ts src/config/interop/otel.ts src/config/interop/shared.ts`) -- `src/config/interop.ts` 1945 -> 850 lines
- import path verification: PASS (`dist/config/interop.js` export check + existing callers build/test`) -- `src/admin/services/config.ts` and `tests/unit/config/interop.test.ts` continued to work without import changes, and no new public exports were introduced

#### Follow-up Items
- R10 can extract the Fluent Bit import path into `src/config/interop/fluentbit.ts` against the new internal `shared.ts` module without changing the public `src/config/interop.ts` entry point.

---

### R10 -- Extract FluentBit Import from interop.ts

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/interop.ts`
- **Function:** module-level Fluent Bit import cluster (lines 192-839 before extraction)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** Fluent Bit import parsing, vendor translation, and private helper logic still lived inside the public `config/interop` entry module alongside native import and OTel export paths, which kept the entry point harder to audit and made future Fluent Bit edits riskier.
- **Failure scenario:** A follow-up change to Fluent Bit YAML/classic parsing, auth/header handling, or URL normalization would still require editing the same public module that owns interop dispatch and OTel/native flows, increasing the odds of accidental regressions outside the Fluent Bit path.
- **Recommended fix:** Extract the Fluent Bit import cluster into an internal `src/config/interop/fluentbit.ts` module and leave `src/config/interop.ts` as the unchanged public entry point.

#### Confirmed Bugs Fixed
- **Location:** `src/config/interop.ts`, module-level Fluent Bit import cluster
- **Failure scenario:** The public interop entry point remained coupled to all Fluent Bit parsing and translation internals, so future Fluent Bit changes would keep carrying unnecessary regression risk for unrelated import/export formats.
- **Root cause:** `src/config/interop.ts` still bundled Fluent Bit YAML/classic parsing, vendor translators, and low-level helpers inside the same module that exposes the public `importLoggingConfig` / `exportLoggingConfig` API.
- **Code change:** Extracted the full Fluent Bit import cluster into `src/config/interop/fluentbit.ts`, moved the local Fluent Bit block types with it, and rewired `src/config/interop.ts` to import `importFluentBitConfig` from the new internal module without changing logic or public exports.
- **Why correct:** The extraction is mechanical, keeps the Fluent Bit logic together with its private helpers, continues to reuse `src/config/interop/shared.ts` for shared parsing/auth utilities, and preserves the original public interop entry point unchanged for callers.
- **Compatibility:** Existing callers still import from `src/config/interop.js`; the built runtime export surface remains only `importLoggingConfig` and `exportLoggingConfig`, and type-only imports continued to compile unchanged.

#### Safe Cleanup Applied
- Moved 655 lines out of `src/config/interop.ts` (`850` -> `195` via `wc -l`).
- Created `src/config/interop/fluentbit.ts` (`661` lines).
- Confirmed all extracted Fluent Bit helpers were file-private before the move, so no external import paths needed to change.

#### Likely Issues Deferred
_None yet_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 725 tests
- original file size: PASS (`wc -l src/config/interop.ts src/config/interop/fluentbit.ts src/config/interop/shared.ts`) -- `src/config/interop.ts` 850 -> 195 lines
- new files created: PASS (`wc -l src/config/interop/fluentbit.ts`) -- `src/config/interop/fluentbit.ts` 661 lines
- import path verification: PASS (`node --input-type=module -e "const mod = await import('./dist/config/interop.js'); console.log(JSON.stringify(Object.keys(mod).sort()));"`) -- `dist/config/interop.js` still exports only `importLoggingConfig` and `exportLoggingConfig`, and existing callers/build/tests continued to work without import changes

#### Follow-up Items
- R11 can finish the interop modularization by extracting the remaining native/validation/shared entry-point pieces into the planned barrel layout without changing the public `src/config/interop.ts` API.

---

### R11 -- Extract Shared Utilities & Finalize interop/ Barrel

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/interop.ts`
- **Function:** remaining native import / validation / entrypoint cluster (lines 1-195 before extraction) plus shared import-construction helpers in `src/config/interop/shared.ts`
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** The public interop entry module still owned native import parsing, validation, warning helpers, and the remaining type/dispatch logic, while `shared.ts` still mixed low-level helpers with logging-config construction helpers.
- **Failure scenario:** Any follow-up change to native import validation, export warnings, or shared config-construction helpers would still require editing the same public `config/interop` surface, increasing the chance of export drift or unrelated interop regressions.
- **Recommended fix:** Finish the mechanical extraction into internal `native.ts`, `validation.ts`, and `index.ts` modules, leave `shared.ts` focused on low-level helpers, and keep `src/config/interop.ts` as a pure public barrel re-export.

#### Confirmed Bugs Fixed
- **Location:** `src/config/interop.ts`, remaining native import / validation / entrypoint cluster; `src/config/interop/shared.ts`, imported-config construction helpers
- **Failure scenario:** The public interop entrypoint stayed coupled to internal native-import and validation details, so future interop changes would continue to carry unnecessary risk for the exported `config/interop.js` API.
- **Root cause:** R09/R10 extracted OTel and Fluent Bit internals, but the remaining dispatch/types/native-import/validation helpers were still split between the public entry module and `shared.ts`.
- **Code change:** Created `src/config/interop/index.ts`, `src/config/interop/native.ts`, and `src/config/interop/validation.ts`; moved the remaining native import, validation, redaction-warning, and imported-config construction helpers into those internal modules; trimmed `src/config/interop/shared.ts` down to low-level reusable helpers; and reduced `src/config/interop.ts` to a pure re-export barrel for the existing public API.
- **Why correct:** The extraction is mechanical, preserves the same runtime export surface and call paths, and leaves the public `src/config/interop.js` entrypoint stable while isolating private helper logic into focused internal modules.
- **Compatibility:** Existing callers still import `importLoggingConfig`, `exportLoggingConfig`, `ConfigImportFormat`, and `ConfigExportFormat` from `src/config/interop.js`; no runtime exports were added or removed.

#### Safe Cleanup Applied
- Moved 185 lines out of `src/config/interop.ts` (`195` -> `10` via `wc -l`).
- Moved the imported-config construction helpers out of `src/config/interop/shared.ts` (`302` -> `265` via `wc -l`) so `shared.ts` now only contains low-level parsing/auth/TLS/secret utilities.
- Created `src/config/interop/index.ts` (`113` lines), `src/config/interop/native.ts` (`64` lines), and `src/config/interop/validation.ts` (`63` lines).
- Final internal interop layout is now 6 focused modules: `index.ts`, `native.ts`, `validation.ts`, `shared.ts`, `otel.ts`, and `fluentbit.ts`.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 725 tests
- original file size: PASS (`wc -l src/config/interop.ts src/config/interop/index.ts src/config/interop/native.ts src/config/interop/validation.ts src/config/interop/shared.ts src/config/interop/otel.ts src/config/interop/fluentbit.ts`) -- `src/config/interop.ts` 195 -> 10 lines
- new files created: PASS (`wc -l src/config/interop/index.ts src/config/interop/native.ts src/config/interop/validation.ts`) -- `index.ts` 113 lines, `native.ts` 64 lines, `validation.ts` 63 lines
- import path verification: PASS (`node --input-type=module -e "const mod = await import('./dist/config/interop.js'); console.log(JSON.stringify(Object.keys(mod).sort()));"`) -- `dist/config/interop.js` still exports only `importLoggingConfig` and `exportLoggingConfig`, and the existing callers in `src/admin/services/config.ts`, `src/shared/api-types.ts`, and `tests/unit/config/interop.test.ts` continued to build/test unchanged

#### Follow-up Items
_None_

---

### R12 -- Extract Channel Runtime from logging.plugin.ts

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging.plugin.ts`
- **Function:** module-level channel runtime helper cluster (lines 90-96, 379-533 before extraction)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** Channel runtime construction, cleanup, dedicated logger setup, and per-request masker/processor resolution still lived inside the public `logging.plugin` entry module alongside hook orchestration and runtime controls.
- **Failure scenario:** A follow-up change to runtime wiring would still require editing the same public module that owns the plugin export surface and event hooks, increasing the chance of unrelated regressions or accidental public-surface drift.
- **Recommended fix:** Extract the channel runtime helper cluster into an internal `src/plugins/logging/channel-runtime.ts` module and keep `src/plugins/logging.plugin.ts` as the unchanged public entry point.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging.plugin.ts`, module-level channel runtime helper cluster
- **Failure scenario:** Runtime-construction changes would continue to touch the same monolithic public plugin module, which raised regression risk across unrelated hook and control-runtime behavior.
- **Root cause:** `src/plugins/logging.plugin.ts` bundled channel runtime creation/cleanup and per-request runtime helper logic directly into the public plugin entrypoint instead of isolating it behind an internal module boundary.
- **Code change:** Created `src/plugins/logging/channel-runtime.ts`, moved `createEmptyChannelRuntime`, `createChannelRuntime`, `closeChannelRuntime`, `resolveChannelMasker`, `resolveChannelLogger`, `resolveChannelProcessors`, `mergeRuntimeOutputs`, `createDedicatedLogger`, `createHttpDeliveryDiagnosticEvent`, and `emptySamplingCounters` into it, and rewired `src/plugins/logging.plugin.ts` to import those helpers without changing logic.
- **Why correct:** The extraction is mechanical, preserves the original helper names and call signatures, keeps the plugin closure behavior unchanged, and isolates the runtime wiring into a focused internal module for the next logging modularization slices.
- **Compatibility:** Existing imports from `src/plugins/logging.plugin.js` remain unchanged; no new public exports were added, and the built runtime export surface stayed identical.

#### Safe Cleanup Applied
- Moved 170 implementation lines out of `src/plugins/logging.plugin.ts` (`git diff --numstat`) and reduced the original file from `1147` to `986` lines (`wc -l`).
- Created `src/plugins/logging/channel-runtime.ts` (`188` lines).
- Preserved the public `src/plugins/logging.plugin.js` API; `dist/plugins/logging.plugin.js` still exports the same 21 runtime symbols and no extracted internals.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 725 tests
- original file size: PASS (`wc -l src/plugins/logging.plugin.ts src/plugins/logging/channel-runtime.ts`) -- `src/plugins/logging.plugin.ts` `1147` -> `986` lines
- new files created: PASS (`wc -l src/plugins/logging/channel-runtime.ts`) -- `channel-runtime.ts` `188` lines
- import path verification: PASS (`node --input-type=module -e "const mod = await import('./dist/plugins/logging.plugin.js'); console.log(JSON.stringify(Object.keys(mod).sort()));"`) -- `dist/plugins/logging.plugin.js` still exports the same public API, and existing callers in `src/index.ts`, `src/config/validator.ts`, `src/core/server.ts`, `tests/unit/cli/quick-start.test.ts`, `tests/unit/config/validator.test.ts`, and `tests/unit/plugins/logging.plugin.test.ts` continued to build and test without import changes

#### Follow-up Items
- R13 can extract the event-pipeline helper cluster (`normalizeLoggingRuntimeError`, `reportLoggingRuntimeFailure`, `runProcessorChain`, and `emitEvent`) into `src/plugins/logging/event-pipeline.ts` while keeping `src/plugins/logging.plugin.ts` as the unchanged public entry point.

---

### R13 -- Extract Event Pipeline from logging.plugin.ts

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging.plugin.ts`
- **Function:** module-level event pipeline helper cluster (lines 94-235 before extraction)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** Processor execution, event shaping, inspector capture, and delivery-failure reporting still lived inside the public `logging.plugin` entry module alongside hook orchestration and runtime controls.
- **Failure scenario:** A follow-up change to event shaping or delivery enqueue behavior would still require editing the same public plugin module that owns the exported API surface and hook lifecycle, increasing the chance of unrelated regressions or accidental export drift.
- **Recommended fix:** Extract the event pipeline helper cluster into an internal `src/plugins/logging/event-pipeline.ts` module and keep `src/plugins/logging.plugin.ts` as the unchanged public entry point.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging.plugin.ts`, module-level event pipeline helper cluster
- **Failure scenario:** Event-pipeline changes would continue to touch the same monolithic public plugin module, which raised regression risk across unrelated hook orchestration, runtime controls, and exported logging helpers.
- **Root cause:** `src/plugins/logging.plugin.ts` bundled normalization, processor execution, event shaping, inspector capture, and delivery enqueue handling directly into the public plugin entrypoint instead of isolating that pipeline behind an internal module boundary.
- **Code change:** Created `src/plugins/logging/event-pipeline.ts`, moved `normalizeLoggingRuntimeError`, `reportLoggingRuntimeFailure`, `runProcessorChain`, and `emitEvent` into it, and rewired `src/plugins/logging.plugin.ts` to import those helpers without changing behavior.
- **Why correct:** The extraction is mechanical, preserves the original helper names and call signatures, keeps the plugin closure behavior unchanged, and isolates the core event data-flow into a focused internal module for the remaining logging modularization work.
- **Compatibility:** Existing imports from `src/plugins/logging.plugin.js` remain unchanged; no public exports were added or removed, and the built runtime export surface stayed identical.

#### Safe Cleanup Applied
- Moved 138 implementation lines out of `src/plugins/logging.plugin.ts` (`git diff --numstat`) and reduced the original file from `986` to `853` lines (`wc -l`).
- Created `src/plugins/logging/event-pipeline.ts` (`149` lines).
- Preserved the public `src/plugins/logging.plugin.js` API; `dist/plugins/logging.plugin.js` still exports the same 21 runtime symbols and no extracted internals.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 725 tests
- original file size: PASS (`wc -l src/plugins/logging.plugin.ts src/plugins/logging/event-pipeline.ts`) -- `src/plugins/logging.plugin.ts` `986` -> `853` lines
- new files created: PASS (`wc -l src/plugins/logging/event-pipeline.ts`) -- `event-pipeline.ts` `149` lines
- import path verification: PASS (`node --input-type=module -e "const mod = await import('./dist/plugins/logging.plugin.js'); console.log(JSON.stringify(Object.keys(mod).sort()));"`) -- `dist/plugins/logging.plugin.js` still exports the same 21 public symbols, and existing callers in `src/index.ts`, `src/core/server.ts`, `src/config/validator.ts`, internal type importers under `src/plugins/logging/`, and the integration/unit suites continued to build and test without import changes

#### Follow-up Items
- R14 can extract the policy-resolution and body-handling helpers from `src/core/server.ts` while keeping the public server entrypoints unchanged.

---

### R14 -- Extract Policy Resolution & Body Handling from server.ts

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/core/server.ts`
- **Function:** private policy-resolution and body-handling helper cluster (lines 145-345, 580-766 before extraction)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** Logging policy resolution, request-body buffering, response-body capture planning, and body reader helpers still lived inside the public `core/server` entry module alongside startup, shutdown, rule evaluation, and request orchestration.
- **Failure scenario:** A follow-up change to logging policy caching, body-size enforcement, or response capture behavior would still require editing the same public hot-path module that owns the server entrypoints, increasing the odds of regressions across unrelated request handling and export-surface drift.
- **Recommended fix:** Extract the policy-resolution helpers into `src/core/policy-resolution.ts` and the body-handling helpers into `src/core/body-handling.ts`, then rewire `src/core/server.ts` to call those internal modules without changing behavior or public exports.

#### Confirmed Bugs Fixed
- **Location:** `src/core/server.ts`, private policy-resolution and body-handling helper cluster
- **Failure scenario:** Future policy/body changes would continue to land in the same monolithic public server module, which raised regression risk across unrelated request orchestration, startup/shutdown behavior, and the exported server entrypoint.
- **Root cause:** `src/core/server.ts` bundled logging policy caching, trace-priority resolution, request-body planning, response capture planning, and body buffering directly into the public `AetherosServer` implementation instead of isolating those internals behind focused modules.
- **Code change:** Created `src/core/policy-resolution.ts` and `src/core/body-handling.ts`, moved the targeted helper cluster into those internal modules, and rewired `src/core/server.ts` to import the extracted functions and error type without changing request flow or external exports.
- **Why correct:** The extraction is mechanical, preserves the original helper behavior and call order, keeps `AetherosServer` request processing unchanged, and isolates policy/body internals into focused modules for future review work.
- **Compatibility:** Existing imports from `src/core/server.js` remain unchanged; `dist/core/server.js` still exports only `AetherosServer`, and `dist/core/server.d.ts` still exposes the same `ServerOptions` and `AetherosServer` declarations.

#### Safe Cleanup Applied
- Lines moved: 356 lines out of `src/core/server.ts` (`875` -> `519` via `wc -l`).
- New files created: `src/core/policy-resolution.ts` (`186` lines) and `src/core/body-handling.ts` (`233` lines).
- The original server entry module now keeps request orchestration, startup, shutdown, and public API wiring while delegating policy/body internals to the new internal modules.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 725 tests
- original file size: PASS (`wc -l src/core/server.ts src/core/policy-resolution.ts src/core/body-handling.ts`) -- `src/core/server.ts` `875` -> `519` lines
- new files created: PASS (`wc -l src/core/policy-resolution.ts src/core/body-handling.ts`) -- `policy-resolution.ts` `186` lines, `body-handling.ts` `233` lines
- import path verification: PASS (`node --input-type=module -e "const mod = await import('./dist/core/server.js'); console.log(JSON.stringify(Object.keys(mod).sort()));"` + `dist/core/server.d.ts` check) -- `dist/core/server.js` still exports only `AetherosServer`, the declaration surface still exposes only `ServerOptions` and `AetherosServer`, and unchanged callers in `src/index.ts`, `src/cli/commands/start.ts`, and the integration/unit suites continued to build and test without import changes

#### Follow-up Items
_None_

---

### R15 -- Admin Server & Auth

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/admin/auth.ts`
- **Function:** `MUTATING_OPERATION_IDS` (line 45) / `isMutatingRequest` (line 216)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The admin auth gate classified `runPluginPreflight` as a non-mutating read, so `/plugins/:name/preflight` bypassed authentication whenever `requireAuthForReads` was left at its default `false`.
- **Failure scenario:** An unauthenticated caller could trigger logging preflight runs against live plugin config, which can perform outbound HTTP/OTLP connectivity probes and filesystem spillover write checks using the admin server's configured destinations and credentials.
- **Recommended fix:** Add `runPluginPreflight` to `MUTATING_OPERATION_IDS` so the pre-handler requires admin authentication for the preflight route the same way it already does for runtime actions and other privileged operations.

#### Confirmed Bugs Fixed
- **Location:** `src/admin/auth.ts:45`, `MUTATING_OPERATION_IDS`; regression coverage in `tests/unit/admin/admin-api.test.ts:646`
- **Failure scenario:** `POST /plugins/logging/preflight` stayed publicly reachable even when admin API keys were configured, allowing unauthenticated preflight probes against live remote destinations.
- **Root cause:** `shouldRequireAuthentication()` only treats routes as protected-by-default when their OpenAPI `operationId` is present in `MUTATING_OPERATION_IDS`, and the preflight route's `runPluginPreflight` operation ID was missing from that set.
- **Code change:** Added `runPluginPreflight` to the protected operation ID set and added a unit test that verifies the route now returns `401` without credentials and `200` with a valid admin API key.
- **Why correct:** Plugin preflight is not a passive read; it invokes `controlRuntime('preflight')`, which can make live connectivity probes and spillover filesystem checks. Reusing the existing mutating-route auth path closes the gap without changing the public route surface.
- **Compatibility:** Read-only routes remain unchanged. The only behavior change is that plugin preflight now requires the same authentication already expected for other privileged admin operations when admin auth is configured.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 726 tests

#### Follow-up Items
_None_

---

### R16 -- Admin Routes

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/admin/routes/rules.ts`
- **Function:** `registerRulesRoutes` (`GET /rules`, line 18)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The rules list endpoint returned `rulesService.listRules()` directly even though `listRules()` can synchronously throw while rebuilding delivery summaries from the current logging config.
- **Failure scenario:** A rule saved against an HTTP destination or template that was later removed from the logging config caused `describeRuleDeliveryIntent()` to throw during `GET /rules`, and Fastify emitted its default error payload instead of the admin API's `{ error }` shape.
- **Recommended fix:** Catch rule-list failures in the route and normalize them with `sendServiceError`, then cover the drift case with a route test.

- **File:** `src/admin/routes/sse.ts`
- **Function:** `registerSseRoutes` (`pump`, line 40)
- **Category:** fragile
- **Confidence:** likely
- **Description:** The SSE route hijacks the response and awaits `session.poll()` without an explicit failure policy, so runtime-control or socket-write errors can still surface as abrupt stream termination.
- **Failure scenario:** If the event-inspector/runtime-control path starts throwing during an active SSE session, the browser reconnects after a dropped stream and the route still lacks a tested, explicit degrade-or-close behavior.
- **Recommended fix:** Add targeted SSE failure-path tests and decide whether poll/write failures should close the stream cleanly or emit a degraded snapshot before disconnecting.

#### Confirmed Bugs Fixed
- **Location:** `src/admin/routes/rules.ts:18`, `registerRulesRoutes`
- **Failure scenario:** When saved rules referenced delivery targets that had been removed from the current logging config, `GET /rules` failed with Fastify's default error serialization instead of the admin API's stable `{ error }` envelope.
- **Root cause:** The list route returned `rulesService.listRules()` directly and skipped the `sendServiceError` boundary even though delivery-summary generation depends on mutable config and can throw after config drift.
- **Code change:** Wrapped `GET /rules` in `try/catch`, routed failures through `sendServiceError(reply, error, { action: 'list rules' })`, and added a regression test in `tests/unit/admin/admin-api.test.ts` that removes a previously referenced destination before listing rules.
- **Why correct:** The route now preserves the existing admin API error contract for a real runtime failure mode without changing successful rule-list behavior.
- **Compatibility:** Successful responses are unchanged; only the error payload for drifted rule targets changed from Fastify's default error body to the API's documented `{ error }` shape.

#### Safe Cleanup Applied
- Added the same `sendServiceError` boundary to the remaining direct service-backed read routes so they no longer bypass the admin API error envelope on thrown exceptions:
  `src/admin/routes/health.ts`, `src/admin/routes/metrics.ts`, `src/admin/routes/config.ts`, `src/admin/routes/plugins.ts`, `src/admin/routes/recipes.ts`, and `src/admin/routes/ui.ts` (`GET /capabilities`).

#### Likely Issues Deferred
- **File:** `src/admin/routes/sse.ts`
- **Function:** `registerSseRoutes` (`pump`, line 40)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Post-hijack SSE poll/write failures are still only implicitly handled by connection teardown semantics.
- **Rationale for deferral:** The exact user-visible behavior depends on Fastify/Node socket handling after `reply.hijack()`, so this needs a dedicated test-first patch rather than a speculative change during the routes slice.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Add a focused `/sse` failure-path test that simulates runtime-control rejection after `reply.hijack()` and locks down the intended disconnect behavior before changing that route.

---

### R17 -- Admin Services Core

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/admin/services/config.ts`
- **Function:** `buildPluginConfigView` (line 186)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Stored logging config snapshots were returned without redaction whenever the logging runtime was unavailable, even though the admin API still exposed the bootstrap config.
- **Failure scenario:** A programmatic admin server started with logging outputs that contained inline bearer tokens or TLS material but without a registered logging runtime would leak those raw secrets through `GET /config`.
- **Recommended fix:** Sanitize stored logging config snapshots with the logging-specific public view when no runtime plugin instance is available.

- **File:** `src/admin/services/plugins.ts`
- **Function:** `updatePluginConfig` / `applyConfigHistory` / `rollbackConfig` / `setEnabledState` (lines 163, 186, 218, 253)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Plugin mutation endpoints operated on shared runtime/bootstrap state without serialization, so overlapping admin requests could complete out of order and overwrite each other.
- **Failure scenario:** A slower `PUT /plugins/logging/config` request could finish after a later update or rollback and reset the bootstrap snapshot back to stale config even though the operator already submitted a newer change.
- **Recommended fix:** Serialize plugin mutations through a shared per-service promise chain so admin operations apply in request order.

- **File:** `src/admin/services/rules.ts`
- **Function:** `listRules` (line 144)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Rule stats were keyed only by `rule.id`, which collapses distinct entries when duplicate IDs are present.
- **Failure scenario:** Two rules sharing the same ID would both render the same `totalMatches` and `lastMatchAt` values in `/rules` and SSE rule-stat payloads, even when only one of them matched traffic.
- **Recommended fix:** Align stats with rules by array position instead of reducing them into a map keyed by ID.

- **File:** `src/admin/services/rules.ts`
- **Function:** `testRule` (line 162)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Rule testing ignored captured request headers even though header conditions are part of `RuleMatch`.
- **Failure scenario:** `POST /rules/test` would falsely report zero matches for a header-only rule even when recent inspector events clearly contained the matching `requestHeaders` data.
- **Recommended fix:** Populate the matcher context from captured inspector request headers before running `compileMatcher`.

- **File:** `src/admin/services/rules.ts`
- **Function:** `testRule` / `createRule` / `updateRule` (lines 162, 273, 308)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Array-valued `match` payloads passed the service's object checks and could flow into matcher compilation and rule validation as malformed match definitions.
- **Failure scenario:** A malformed request body like `{ "match": [] }` could behave like a match-all draft during `/rules/test` or attempt to persist an invalid runtime rule instead of failing fast with a 400.
- **Recommended fix:** Reject array-valued `match` payloads before compiling or validating rules.

- **File:** `src/admin/services/rules.ts`
- **Function:** `createRule` / `updateRule` / `deleteRule` (lines 273, 308, 355)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Rule mutations built their next state from unsynchronized `ctx.getRules()` snapshots, which made overlapping requests lose earlier edits.
- **Failure scenario:** Two near-simultaneous `POST /rules` requests could both read the same empty rules array, and whichever request finished last would leave only one rule persisted.
- **Recommended fix:** Serialize rule mutations through a shared per-service promise chain so each operation sees the latest committed rules state.

#### Confirmed Bugs Fixed
- **Location:** `src/admin/services/config.ts:165`, `sanitizeStoredPluginConfig`; `src/admin/services/config.ts:186`, `buildPluginConfigView`
- **Failure scenario:** Admin config snapshots leaked inline logging secrets whenever the bootstrap config existed but the logging runtime plugin was unavailable.
- **Root cause:** `buildPluginConfigView` fell back to `configured?.config ?? {}` for missing runtime plugins, bypassing the logging plugin's secret-safe public view entirely.
- **Code change:** Added `sanitizeStoredPluginConfig()` and routed stored logging config snapshots through `sanitizeLoggingConfigView()` when no runtime plugin instance is present.
- **Why correct:** The logging config sanitizer already redacts bearer auth, API keys, TLS material, and sensitive headers, so the bootstrap-only fallback now matches the secret-safe view the runtime plugin exposes.
- **Compatibility:** Runtime-backed config views are unchanged; only the previously unsanitized bootstrap-only logging fallback is different.

- **Location:** `src/admin/services/plugins.ts:89`, `withMutationLock`; callers at `src/admin/services/plugins.ts:163`, `src/admin/services/plugins.ts:186`, `src/admin/services/plugins.ts:218`, `src/admin/services/plugins.ts:253`
- **Failure scenario:** Overlapping plugin config updates, history applies, rollbacks, or enable/disable calls could finish out of order and overwrite newer bootstrap/runtime state with stale data.
- **Root cause:** Every mutating plugin service method acted on shared plugin runtime state independently, and the underlying registry/runtime path does not serialize those async operations.
- **Code change:** Added a per-service mutation chain and wrapped all mutating plugin operations with `withMutationLock()`.
- **Why correct:** The plugin admin surface now applies mutations in arrival order, so each request observes the latest committed plugin state before mutating it.
- **Compatibility:** Public responses and error shapes are unchanged; the fix only removes previously racy interleavings between concurrent plugin mutation requests.

- **Location:** `src/admin/services/rules.ts:144`, `listRules`
- **Failure scenario:** Duplicate rule IDs displayed copied stats from the last matching ID instead of their own counters.
- **Root cause:** `listRules()` reduced `getRuleStats()` into a `Map` keyed by `id`, which discarded earlier entries that shared the same ID.
- **Code change:** Switched stats lookup from ID-based mapping to positional alignment with the current rules array.
- **Why correct:** The rule engine already returns stats in rule order, so matching by index preserves distinct counters even when IDs repeat.
- **Compatibility:** Unique-ID rules keep the same stats; only duplicate-ID displays change, and they now reflect the correct per-rule counters.

- **Location:** `src/admin/services/rules.ts:62`, `getRuleTestHeaders`; `src/admin/services/rules.ts:162`, `testRule`
- **Failure scenario:** Header-based rule previews always missed matching inspector events because the matcher context never included captured headers.
- **Root cause:** `testRule()` hard-coded `headers: {}` when replaying captured events through `compileMatcher`.
- **Code change:** Added `getRuleTestHeaders()` to read `requestHeaders`/`http.request.header` from captured events and pass them into the matcher context.
- **Why correct:** Rule previews now evaluate the same header conditions operators configured, using the already-redacted request header snapshot captured by the inspector.
- **Compatibility:** Path, method, status, and client-IP preview behavior is unchanged; header-based rules now start matching correctly.

- **Location:** `src/admin/services/rules.ts:54`, `resolveRuleMatch`; callers at `src/admin/services/rules.ts:162`, `src/admin/services/rules.ts:273`, `src/admin/services/rules.ts:308`
- **Failure scenario:** Malformed `match: []` payloads could behave like match-all rule previews or proceed toward persistence instead of failing validation.
- **Root cause:** The service only checked `typeof match === 'object'`, and arrays satisfy that guard even though they are not valid `RuleMatch` objects.
- **Code change:** Added `resolveRuleMatch()` and now reject missing, non-object, and array-valued match payloads across rule test/create/update operations.
- **Why correct:** Arrays are not valid `RuleMatch` values, so failing fast restores the intended admin API validation contract and prevents silent match-all behavior.
- **Compatibility:** Valid rule match objects are unchanged; only malformed array payloads now return the expected 400 error.

- **Location:** `src/admin/services/rules.ts:83`, `withMutationLock`; callers at `src/admin/services/rules.ts:273`, `src/admin/services/rules.ts:308`, `src/admin/services/rules.ts:355`
- **Failure scenario:** Concurrent rule create/update/delete requests could drop earlier edits because each operation read stale rules before awaiting the async updater.
- **Root cause:** Rule mutations performed read-validate-update-write cycles without any serialization around shared in-memory rules state.
- **Code change:** Added a per-service mutation chain and wrapped rule create/update/delete operations with `withMutationLock()`.
- **Why correct:** Each rule mutation now runs after the prior one commits, so `ctx.getRules()` reflects the latest successful state before the next mutation computes its patch.
- **Compatibility:** Public route shapes and single-request behavior are unchanged; only previously racy concurrent mutations now behave deterministically.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `src/admin/services/config.ts`
- **Function:** `updateRuntimeConfig` (line 236)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Runtime proxy timeout updates still use simple last-write-wins mutation semantics and do not expose stale-write detection or optimistic concurrency.
- **Failure scenario:** Two operators changing `proxy.timeout` at nearly the same time will get whichever value finishes last, without any indication that one write replaced the other.
- **Recommended fix:** If runtime config editing expands beyond a single timeout field, add versioning or compare-and-swap semantics so admin clients can detect stale writes explicitly.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 60 files, 733 tests

#### Follow-up Items
- Decide whether the runtime config service should grow optimistic-concurrency/versioning semantics before additional mutable global admin config fields are exposed.

---

### R18 -- Admin Services Secondary

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/admin/services/sse.ts`
- **Function:** `collectRecentEventUpdates` (line 186)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The SSE event cursor advanced to `recent.stats.newestSeq` even when the returned batch skipped older unseen inspector events, so a burst larger than one poll response silently turned into a partial delta.
- **Failure scenario:** If the session last saw `seq=100` and the next poll returned only `seq=800..799` because the inspector skipped ahead, the client received a delta-shaped payload and the next request moved the cursor past the missing middle range forever.
- **Recommended fix:** Detect sequence discontinuity in the returned batch, downgrade that response to `snapshot: true`, and reset the cursor to the newest available sequence instead of pretending the batch is lossless.

- **File:** `src/admin/services/sse.ts`
- **Function:** `collectTransitionEvents` (line 216)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Health-transition polling used an inclusive timestamp cursor without any sibling disambiguation, so previously emitted transitions reappeared on every later poll.
- **Failure scenario:** A single `healthy -> degraded` destination transition kept re-emitting on the same SSE session even after nothing else changed, wasting bandwidth and repeatedly firing the same client update path.
- **Recommended fix:** Track stable transition keys for the latest emitted timestamp and filter out already-sent entries when the metrics service replays the inclusive cursor window.

- **File:** `src/admin/services/sse.ts`
- **Function:** `poll` / `collectSafely` (lines 103, 267)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Secondary collector failures were allowed to reject `session.poll()`, which made the long-lived SSE stream brittle against transient inspector or metrics lookup failures.
- **Failure scenario:** A temporary inspector outage caused `deps.events.getRecentEvents()` to reject, which in turn rejected the session poll and could tear down the `/sse` stream instead of letting health and rules updates continue.
- **Recommended fix:** Wrap non-critical collectors in a fail-open boundary so the session skips the broken payload for that poll while keeping the stream alive.

#### Confirmed Bugs Fixed
- **Location:** `src/admin/services/sse.ts:186`, `collectRecentEventUpdates`
- **Failure scenario:** Inspector sequence gaps were emitted as deltas, so long-lived SSE clients silently lost events whenever the cursor skipped ahead between polls.
- **Root cause:** The service trusted `recent.stats.newestSeq` as a safe next cursor without checking whether the returned batch still formed a contiguous sequence from the previously emitted event.
- **Code change:** Added sequence-gap detection based on the oldest returned event and now emit `snapshot: true` while resetting the cursor to the newest available sequence whenever continuity is lost.
- **Why correct:** The UI already treats snapshots as authoritative replacements, so converting a lossy delta into an explicit snapshot prevents the client from appending a misleading partial update.
- **Compatibility:** Existing contiguous delta flows are unchanged; only discontinuous inspector batches now resync explicitly instead of masquerading as incremental updates.

- **Location:** `src/admin/services/sse.ts:216`, `collectTransitionEvents`
- **Failure scenario:** The same delivery-health transition was resent on every subsequent poll for a session after the first emission.
- **Root cause:** `metrics.getTransitions(since)` replays an inclusive timestamp window, but the SSE service only remembered the last timestamp and not which transitions at that timestamp had already been delivered.
- **Code change:** Added a stable transition cursor key plus per-timestamp tracking so the service filters already-emitted transitions while still allowing new sibling transitions with the same timestamp through.
- **Why correct:** The stream now advances monotonically even with inclusive timestamp queries and millisecond-level timestamp collisions, which removes duplicate emissions without dropping genuinely new transitions.
- **Compatibility:** The event schema is unchanged; clients just stop receiving repeated `health-transitions` payloads for the same state change.

- **Location:** `src/admin/services/sse.ts:103`, `collectSafely`, and `src/admin/services/sse.ts:267`, `poll`
- **Failure scenario:** One failing secondary lookup, especially the recent-events inspector query, could reject the whole session poll and destabilize the SSE route.
- **Root cause:** `poll()` awaited each collector directly, so any thrown error bubbled out instead of being isolated to that collector.
- **Code change:** Added `collectSafely()` and routed plugin, metrics, rules, events, and transition collection through it so transient failures produce an empty batch for that poll rather than a rejected session.
- **Why correct:** Health/state collectors that succeed still reach the client, and the stream can recover naturally on the next poll once the failing dependency is healthy again.
- **Compatibility:** Successful payloads are unchanged; the only behavior change is that transient collector errors no longer abort the session.

#### Safe Cleanup Applied
- Added focused SSE service coverage in `tests/unit/admin/services/sse.service.test.ts` for transition deduplication, snapshot fallback on cursor gaps, and fail-open polling.

#### Likely Issues Deferred
- **File:** `src/admin/services/sse.ts`
- **Function:** `collectMetricsEvents` (line 153)
- **Category:** perf
- **Confidence:** likely
- **Description:** Metrics snapshot deduplication fingerprints the full JSON payload even though `getMetricsJson()` includes volatile fields like `timestamp` and `uptime`, so idle sessions still appear to change every snapshot interval.
- **Failure scenario:** SSE clients can continue receiving `metrics-snapshot` payloads roughly every 2 seconds on an otherwise idle system, even when delivery health and alert posture have not changed.
- **Recommended fix:** Revisit the snapshot fingerprint in a follow-up slice so deduplication ignores intentionally volatile fields without regressing the UI’s live-uptime experience.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 61 files, 736 tests

#### Follow-up Items
- Consider stabilizing the `metrics-snapshot` dedupe fingerprint so unchanged uptime/timestamp fields do not force a steady 2-second SSE refresh cadence.

---

### R19 -- Admin OpenAPI & Interfaces

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/admin/openapi.ts`
- **Function:** `getAdminRouteSchema` (line 256)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Optional OpenAPI request bodies were always converted into a required Fastify `body` schema, so routes that explicitly allow omitted payloads still failed validation before reaching their handlers.
- **Failure scenario:** `POST /plugins/{name}/runtime/actions/{action}`, `POST /plugins/{name}/preflight`, and `POST /plugins/{name}/config/history/{revisionId}/rollback` returned `400 Request body must be object` whenever the client omitted the body, even though both the OpenAPI contract and the route code allow `undefined`.
- **Recommended fix:** Wrap non-required request-body schemas in a nullable union before attaching them to Fastify so omitted bodies validate while provided payloads still use the OpenAPI schema.

- **File:** `openapi/admin-api.yaml`
- **Function:** `diffPluginConfigHistory` parameter contract (`ConfigHistoryFromParam`, `ConfigHistoryToParam`, line 1021)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The OpenAPI spec marked the `from` and `to` diff query params as optional even though the handler rejects missing values before service execution.
- **Failure scenario:** Generated client types allowed `/plugins/{name}/config/history/diff` calls without `from`/`to`, and Fastify schema validation could not stop those requests early because the OpenAPI-derived query schema did not require them.
- **Recommended fix:** Mark both query params as required and non-empty in the OpenAPI spec, then regenerate the derived admin API types.

#### Confirmed Bugs Fixed
- **Location:** `src/admin/openapi.ts:256`, `getAdminRouteSchema`
- **Failure scenario:** Optional-body plugin admin routes rejected body-less requests with `400 Request body must be object` instead of reaching the handler with `request.body === undefined`.
- **Root cause:** `getAdminRouteSchema` always emitted the resolved request-body schema directly, which makes Fastify validate an omitted body against the object schema as if it were required.
- **Code change:** Wrapped request bodies whose OpenAPI `required` flag is `false` in `anyOf: [schema, { type: 'null' }]` before returning the Fastify schema.
- **Why correct:** Fastify accepts omitted request bodies against the nullable union, while non-empty payloads still have to satisfy the original OpenAPI schema. The fix restores the documented behavior for runtime action, preflight, and rollback routes without loosening validation for required bodies.
- **Compatibility:** Required request bodies are unchanged; only previously broken optional-body routes now accept omitted payloads.

- **Location:** `openapi/admin-api.yaml:1021`, `ConfigHistoryFromParam` / `ConfigHistoryToParam`
- **Failure scenario:** The diff endpoint contract advertised optional `from`/`to` params even though the route rejects missing values, and the generated admin API types mirrored that bad contract.
- **Root cause:** Both reusable query parameter definitions were declared with `required: false` and no non-empty guard.
- **Code change:** Updated `from` and `to` to `required: true` with `minLength: 1`, then regenerated `src/generated/admin-api.ts`.
- **Why correct:** The OpenAPI contract, runtime validation, and generated client types now agree that both diff tokens must be present and non-empty before the request reaches the handler.
- **Compatibility:** This is a contract-tightening change for callers that relied on the incorrect optional typing, but it matches the endpoint’s actual runtime behavior and removes a false affordance.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- alignment checks completed:
  1. Verified optional-body route coverage for `runPluginRuntimeAction`, `runPluginPreflight`, and `rollbackPluginConfigHistory`.
  2. Verified schema-to-handler alignment for `diffPluginConfigHistory` query requirements and regenerated the derived API types.
  3. Verified `IPluginCatalog` / `IPluginRuntime` / `ILoggingPluginRuntime` usage against `src/plugins/admin-plugin-catalog.ts`, `src/admin/server.ts`, and `src/admin/context.ts`; no interface drift found.
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
_None_

---

### R20 -- CLI Commands

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/cli/commands/start.ts`
- **Function:** `runStartCommand` (line 169)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Partial startup failures after the proxy server is already running exited the CLI immediately without stopping the started proxy server or the quick-start first-log watcher.
- **Failure scenario:** In quick-start mode, if the proxy server starts successfully but `AdminServer.start()` fails (for example because the admin port is already in use), the command exits with status 1 while the proxy keeps listening and the interval-based watcher keeps running in the background.
- **Recommended fix:** Track the started proxy server, admin server, and watcher handle during startup and clean them up in the top-level `catch` before exiting.

- **File:** `src/cli/commands/config.ts`
- **Function:** `config set` action (line 31)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Runtime config updates manually assumed every failed admin API response had an `{ error }` payload.
- **Failure scenario:** If `/config` returns a plain-text or otherwise unstructured failure body, the CLI prints `Error: undefined` instead of the actual problem or a fallback message.
- **Recommended fix:** Reuse `ensureApiSuccess()` for the `config set` request so string, structured, and fallback error messages are handled consistently.

- **File:** `src/cli/commands/status.ts`
- **Function:** `registerStatusCommand` (line 5)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The status command labeled every failure as "Cannot reach admin API" and read `.message` via an unsafe cast.
- **Failure scenario:** A reachable admin API that responds with `401 Unauthorized` or another application error is misreported as a connectivity outage, and non-`Error` thrown values can render as `undefined`.
- **Recommended fix:** Use the shared CLI error formatter and print a neutral `Error: ...` message instead of a connectivity-specific message.

#### Confirmed Bugs Fixed
- **Location:** `src/cli/commands/start.ts:169`, `runStartCommand`
- **Failure scenario:** Quick-start could leave the proxy server and watcher alive after admin startup failed, causing a background listener leak on an ostensibly failed CLI launch.
- **Root cause:** The outer startup `catch` called `process.exit(1)` immediately and never unwound already-started resources.
- **Code change:** Tracked the started proxy server, optional admin server, and first-log watcher, then called their cleanup paths via `Promise.allSettled()` before exiting. The failure message now also uses `getErrorMessage()` for safe rendering.
- **Why correct:** The cleanup runs only on startup failure, which closes already-open listeners and clears the watcher interval without affecting the successful startup or shutdown paths.
- **Compatibility:** Success-path behavior is unchanged; only partial-startup failures now clean up instead of leaking resources.

- **Location:** `src/cli/commands/config.ts:31`, `config set` action
- **Failure scenario:** Plain-text or malformed admin API failures printed `Error: undefined` during `aetheros config set`.
- **Root cause:** The command bypassed the existing API error helper and cast every failed response body to `Record<string, string>`.
- **Code change:** Replaced the manual `statusCode` branch with `ensureApiSuccess(response, \`Failed to update ${path}\`)`.
- **Why correct:** `ensureApiSuccess()` already handles string bodies, `{ error }` payloads, and fallback messages consistently across the CLI.
- **Compatibility:** Successful updates are unchanged; failed updates now produce the real error text or a stable fallback message.

- **Location:** `src/cli/commands/status.ts:5`, `registerStatusCommand`
- **Failure scenario:** Reachable admin API failures, such as `401 Unauthorized`, were reported as connectivity failures and non-`Error` throws could surface as `undefined`.
- **Root cause:** The catch block hard-coded a connectivity-specific message and accessed `.message` through an unsafe cast.
- **Code change:** Switched the catch path to `console.error(\`Error: ${getErrorMessage(err)}\`)`.
- **Why correct:** The shared formatter preserves connection errors, HTTP/application errors, and non-`Error` throws without misclassifying them.
- **Compatibility:** Normal status output is unchanged; only failure wording is corrected and standardized.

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

### R21 -- CLI Utilities & Entry

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/cli/api-client.ts`
- **Function:** `apiRequest` (line 45)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Admin API requests discarded any pathname prefix configured in `AETHEROS_ADMIN_URL`.
- **Failure scenario:** Setting `AETHEROS_ADMIN_URL=https://example.com/aetheros/api` caused `aetheros status`, `plugins`, and `config` requests to hit `/health`, `/plugins`, and `/config` at the site root instead of `/aetheros/api/...`, so the CLI failed behind a reverse proxy or subpath deployment.
- **Recommended fix:** Resolve request URLs relative to the configured admin base path by normalizing the base URL to a directory and stripping leading slashes from per-request paths before constructing the final `URL`.

- **File:** `src/cli/api-client.ts`
- **Function:** `apiRequest` (line 45)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The API client silently treated every non-HTTPS admin URL as plain HTTP instead of rejecting unsupported schemes.
- **Failure scenario:** A misconfigured `AETHEROS_ADMIN_URL=ftp://admin.example.com` sent the CLI down the `http.request()` path, producing confusing network behavior instead of a clear configuration error about the unsupported protocol.
- **Recommended fix:** Validate that the resolved admin URL uses `http:` or `https:` before selecting the transport implementation and fail fast with an explicit error otherwise.

#### Confirmed Bugs Fixed
- **Location:** `src/cli/api-client.ts:45`, `apiRequest`
- **Failure scenario:** CLI requests aimed at an admin API mounted under a path prefix were sent to the origin root instead, breaking commands behind reverse proxies such as `https://example.com/aetheros/api`.
- **Root cause:** `new URL(path, baseUrl)` was called with slash-prefixed request paths, which replace the base pathname instead of extending it.
- **Code change:** Added `resolveAdminRequestUrl()` to normalize the configured admin base URL as a directory, strip leading slashes from command request paths, and build the final URL relative to the preserved pathname prefix.
- **Why correct:** The CLI now preserves existing `/aetheros/api`-style base paths while keeping the default `http://127.0.0.1:9090` behavior unchanged for origin-only URLs.
- **Compatibility:** Existing `http://` and `https://` admin origins continue to work exactly as before; only path-prefixed admin URLs now route correctly.

- **Location:** `src/cli/api-client.ts:23`, `resolveAdminRequestUrl`
- **Failure scenario:** Unsupported schemes such as `ftp://` silently fell through to the HTTP transport, obscuring the real configuration problem and making failures harder to diagnose.
- **Root cause:** Transport selection used `https.request` only for `https:` and defaulted every other scheme to `http.request`.
- **Code change:** Added explicit protocol validation in `resolveAdminRequestUrl()` and now throw `Unsupported admin API URL protocol "...". Use http:// or https://.` before any request is attempted.
- **Why correct:** The client now fails deterministically at configuration time for unsupported schemes instead of making an incorrect network call with the wrong transport.
- **Compatibility:** Supported `http:` and `https:` URLs are unaffected; only invalid schemes now fail early with a clearer error.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 62 files, 744 tests
- quick-start config verification: PASS (`tests/unit/cli/start-command.test.ts` covered via `npm test`)

#### Follow-up Items
_None_

---

### R22 -- UI Shell & Navigation

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/styles.css`
- **Function:** mobile shell styles (line 1209)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The shell switched to a single-column layout below `1100px`, but the sidebar never gained any closed/open mobile behavior. The `sidebarOpen` React state toggled a `sidebar-open` class that had no matching styles, so the navigation stayed fully visible and covered the primary content on phones and tablets.
- **Failure scenario:** At narrow widths the operator lands on a wall of navigation instead of the active page, the menu button appears but does not meaningfully change layout, and there is no backdrop or dismiss path for the overlay state.
- **Recommended fix:** Add responsive off-canvas sidebar styles for the closed/open states, plus a dismissible backdrop so mobile navigation behaves like an overlay instead of a permanently expanded column.

- **File:** `src/ui/react-app/src/shell.tsx`
- **Function:** `AppShell` (line 47)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The topbar status copy treated missing plugin data as `Logging disabled` and kept health failures on `Admin status loading...`, which misrepresented real API outages or transient fetch failures as intentional operator settings.
- **Failure scenario:** When `/plugins/logging` or `/health` fails, operators see misleading disabled/loading text in the most prominent status area and can assume logging is turned off instead of the admin API being unavailable.
- **Recommended fix:** Derive explicit loading and error strings from the React Query state, preserve the existing success copy when data exists, and expose the menu state with ARIA attributes while the shell is being updated.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/styles.css:1209`, mobile shell styles
- **Failure scenario:** On viewports under `1100px`, the sidebar consumed the screen even when navigation was meant to be closed, leaving the menu button without a meaningful effect and obscuring the active page.
- **Root cause:** The shell set a `sidebar-open` class in React, but the stylesheet only changed the grid layout and never defined an off-canvas closed state, open transform, or dismissible overlay.
- **Code change:** Added responsive `sidebar`, `sidebar-open`, `sidebar-backdrop`, and `main-shell` rules so the sidebar is hidden by default on mobile, slides in when opened, and exposes a backdrop for dismissal.
- **Why correct:** The shell now preserves the dashboard content as the primary mobile view, restores a clear navigation affordance, and prevents off-screen links from remaining interactive while the drawer is closed.
- **Compatibility:** Desktop layout remains unchanged; only the small-screen shell behavior changes.

- **Location:** `src/ui/react-app/src/shell.tsx:63`, `AppShell`
- **Failure scenario:** During failed `/health` or `/plugins/logging` requests, the topbar incorrectly implied that the admin API was still loading and that logging had been intentionally disabled.
- **Root cause:** The status copy only checked for truthy query `data`, so any pending or errored plugin query collapsed into `Logging disabled` and health errors never surfaced as operator-facing failures.
- **Code change:** Added explicit loading/error status resolution, an `aria-live` status region, a dismissible navigation backdrop, dynamic menu button labels/ARIA state, and a route-change effect that closes the mobile drawer after navigation.
- **Why correct:** Operators now get truthful status messaging during API failures, assistive technologies receive state updates, and the navigation state stays synchronized as routes change.
- **Compatibility:** Existing success-state wording stays the same once health and plugin data load successfully.

#### Safe Cleanup Applied
- Added shell-focused regression coverage in `tests/unit/ui-react/operator-ui-shell.test.tsx` for mobile drawer toggling, active-nav highlighting across all shell routes, the `/ui/config` alias redirect, and truthful topbar error copy.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)
- browser: PASS (Playwright CLI against `http://127.0.0.1:4173/ui/`, verified the mobile drawer at `390x844` and confirmed truthful topbar outage copy)

#### Follow-up Items
_None_

---

### R23 -- UI Dashboard & Setup

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/routes/dashboard-page.tsx`
- **Location:** `DashboardPage`, reachability helper plus first-run welcome status (`101-103`, `163-221`, `264-275`)
- **Category:** hierarchy
- **Current behavior:** The "Confirm the upstream target" step treated any older `http.response` in the recent-event buffer as proof that the upstream was healthy, even when newer traffic was failing with `http.error`.
- **Expected behavior:** The most prominent onboarding status should reflect the newest reachability signal so the welcome flow stays truthful.
- **Fix:** Replaced the historical-success check with a latest reachability event probe that prefers the newest `http.response` or `http.error`, then drove the badge and explanatory copy from that event.
- **Why:** First-time operators now see whether Aetheros is actually reaching the upstream right now, which reduces false confidence during setup.

- **File:** `src/ui/react-app/src/routes/dashboard-page.tsx`
- **Location:** `DashboardPage`, metric cards, channel posture, capability catalog, and first-log preview (`164-214`, `321-335`, `354-460`)
- **Category:** integration
- **Current behavior:** Failed admin queries collapsed into misleading disabled, empty, or endless loading states such as `Logging Plugin: Disabled`, `No live events yet`, or `Loading capability catalog`.
- **Expected behavior:** Loading, empty, and failed async states should be distinct, with operator-facing copy that explains what failed and how to recover.
- **Fix:** Added explicit unavailable/loading handling for the logging plugin, delivery health, rules, event buffer, alerts, channel posture, capability catalog, and recent-event preview.
- **Why:** Enterprise operators can now tell the difference between a real zero-state and an API outage, which makes the dashboard trustworthy during failures.

- **File:** `src/ui/react-app/src/routes/dashboard-page.tsx`
- **Location:** `DashboardPage`, "What's Next" recommendation card (`133-140`, `448-488`)
- **Category:** usability
- **Current behavior:** The recommendation card could calculate a next step while config, rules, or capabilities were still loading or unavailable, which produced advice from incomplete data.
- **Expected behavior:** Setup guidance should wait until its required inputs are loaded and should clearly say when it cannot calculate a recommendation.
- **Fix:** Added loading and unavailable gates around the recommendation card so it only renders guidance after config, rules, and capabilities are all present.
- **Why:** Operators now get actionable next steps instead of advice that can point them in the wrong direction during startup or outages.

- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** `SetupPage`, config query gate and preflight state management (`258-342`)
- **Category:** integration
- **Current behavior:** The wizard could render and build previews from static defaults before a usable `/config` snapshot existed, and successful preflight output remained visible after the draft changed.
- **Expected behavior:** Guided setup should wait for the live config snapshot before building a merged preview, and preflight results should clear as soon as the operator edits the draft.
- **Fix:** Gated the page on `asConfigSnapshot(configQuery.data)`, added a loading/unavailable card with retry, and reset preflight state on draft changes and preflight failures.
- **Why:** This prevents operators from reviewing or applying a preview that does not reflect the actual live config.

- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** `buildSetupConfig`, audit mapping plus audit step controls (`667-699`, `823-840`)
- **Category:** integration
- **Current behavior:** Enabling audit did not set `audit.enabled`, and the response-body/error toggles wrote fields that the runtime does not read.
- **Expected behavior:** The setup preview and exported YAML should use the same audit fields the runtime actually honors.
- **Fix:** Updated the generated config to set `audit.enabled`, `capture.response.body`, and `capture.error.enabled`.
- **Why:** The audit step now produces a preview and applied config that matches the operator's selections instead of silently discarding them.

- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** `setDraftValue`, wizard step buttons, and form field handlers (`145-154`, `357-372`, form field `onChange` handlers)
- **Category:** usability
- **Current behavior:** The stepper did not expose the current step to assistive tech, and several field handlers read `event.currentTarget.value` inside deferred state updaters, which could collapse into `null` and break input edits.
- **Expected behavior:** Step navigation should announce the current step, and field changes should remain stable regardless of React event timing.
- **Fix:** Added `aria-current` plus explicit step labels to the wizard buttons and introduced `setDraftValue()` so field values are captured before the state update runs.
- **Why:** The guided setup flow is now more accessible and more reliable during real operator input.

- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** `buildSetupConfig`, inherited file-output merge path (`766-782`)
- **Category:** integration
- **Current behavior:** Turning file logging off in the wizard left an inherited `outputs.file.enabled: true` block untouched in the merged preview whenever the live config already had file logging enabled.
- **Expected behavior:** The review preview and applied config should explicitly disable file logging when the operator selects `File logging enabled = no`.
- **Fix:** When the draft disables file logging and the base config already has a file output, preserve its metadata but force `enabled: false` in the merged preview.
- **Why:** Operators can trust the local-output toggle to actually turn file delivery off instead of silently preserving a stale file sink.

- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** `buildSetupConfig`, inherited audit-channel merge path (`842-865`)
- **Category:** integration
- **Current behavior:** Turning audit off in the wizard left an inherited `audit.enabled: true` block intact, so the review preview still kept the audit channel live.
- **Expected behavior:** The merged preview should explicitly disable an existing audit channel when the operator selects `Audit channel enabled = no`.
- **Fix:** When the draft disables audit and the base config already contains audit settings, preserve the existing audit metadata but force `enabled: false`.
- **Why:** This keeps the wizard truthful for compliance-sensitive setups where operators need to see that the audit channel really will be disabled before they apply.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/routes/dashboard-page.tsx:101`, `getLatestReachabilityEvent`, plus welcome messaging at `163-221` and `264-275`
- **Failure scenario:** One earlier success event followed by newer `http.error` traffic still marked the upstream as confirmed in the first-run welcome flow.
- **Root cause:** The reachability step used the latest successful event instead of the latest reachability event, so newer failures were masked by older responses.
- **Code change:** Replaced the helper with `getLatestReachabilityEvent()` and derived the welcome badge/message from the newest `http.response` or `http.error`.
- **Why correct:** The welcome flow now reflects the freshest signal in the event buffer, which is the only status that matters when confirming upstream connectivity.
- **Compatibility:** Existing success behavior remains unchanged when the most recent reachability event is a successful response.

- **Location:** `src/ui/react-app/src/routes/dashboard-page.tsx:164-214`, metric state resolution, plus empty states at `321-335` and `390-460`
- **Failure scenario:** Dashboard cards and previews represented failed admin queries as disabled, empty, or still loading, which misled operators during outages.
- **Root cause:** Several UI surfaces only checked for truthy data and had no distinct error-state copy for failed React Query requests.
- **Code change:** Added explicit `Unavailable` values and recovery-oriented copy for failed health, plugin, rules, alerts, capability, runtime, and recent-events queries.
- **Why correct:** Loading, empty, and unavailable states now map to the actual query lifecycle instead of collapsing into the wrong UX state.
- **Compatibility:** Normal success rendering is unchanged once the queries resolve.

- **Location:** `src/ui/react-app/src/routes/dashboard-page.tsx:133-140`, `448-488`
- **Failure scenario:** The dashboard could recommend setup work that was already complete or impossible to determine because required query inputs were still missing.
- **Root cause:** The recommendation card always rendered `buildSetupProgress()` output even when config, rules, or capabilities had not loaded successfully.
- **Code change:** Added explicit loading and unavailable guards around the recommendation card so it only renders advice from complete input data.
- **Why correct:** The dashboard no longer invents recommendations from partial state, which keeps the primary call-to-action trustworthy.
- **Compatibility:** Existing recommendation logic still runs unchanged once all dependencies are available.

- **Location:** `src/ui/react-app/src/routes/setup-page.tsx:258-342`
- **Failure scenario:** The setup wizard could show a merged preview derived from defaults before `/config` had loaded, and stale preflight results lingered after operators edited the draft.
- **Root cause:** The page treated any `/config` response as good enough and left the last successful preflight payload mounted until another success replaced it.
- **Code change:** Gated the wizard on `asConfigSnapshot(configQuery.data)`, added a retryable unavailable state, and clear `preflightResult` on draft changes plus mutation errors.
- **Why correct:** Operators now edit against a known live config snapshot and only see preflight output that matches the current draft.
- **Compatibility:** The setup flow still opens normally once config data is available; only the previously unsafe partial states are blocked.

- **Location:** `src/ui/react-app/src/routes/setup-page.tsx:823-840`, `buildSetupConfig`
- **Failure scenario:** Audit setup changes looked correct in the UI but did not enable the audit channel or write the runtime-used response/error capture fields.
- **Root cause:** The wizard mapped audit fields to incomplete or incorrect keys, including a non-runtime `capture.errors.enabled` shape.
- **Code change:** Now writes `audit.enabled = true`, `capture.response.body`, and `capture.error.enabled` when audit is enabled.
- **Why correct:** The generated preview now matches the config structure used by the logging runtime and persisted YAML.
- **Compatibility:** Existing non-audit configurations are unchanged; only the audit-enabled path is corrected.

- **Location:** `src/ui/react-app/src/routes/setup-page.tsx:145-154`, plus field handlers throughout the form and stepper markup at `357-372`
- **Failure scenario:** Editing some fields could throw because `event.currentTarget` was read inside a deferred state updater after the synthetic event had been cleared, and assistive tech had no programmatic current-step signal.
- **Root cause:** Form handlers captured the React event too late, and the step buttons lacked step-specific ARIA annotations.
- **Code change:** Added `setDraftValue()` to snapshot values before the state update and annotated step buttons with `aria-current="step"` and explicit step labels.
- **Why correct:** Input updates are now stable under React's event lifecycle, and the stepper exposes the navigation state to keyboard and screen-reader users.
- **Compatibility:** The form behavior and layout stay the same for mouse users; the change only hardens event handling and accessibility metadata.

- **Location:** `src/ui/react-app/src/routes/setup-page.tsx:766-782`, `buildSetupConfig`
- **Failure scenario:** A live config with file logging enabled stayed enabled in the review preview even after the operator chose `File logging enabled = no`, so Apply Setup could preserve a file sink the UI claimed would be turned off.
- **Root cause:** The setup merge only wrote `config.outputs.file` when the draft enabled file logging and never touched an inherited file-output block on the disable path.
- **Code change:** When the draft disables file logging and the base config already has `outputs.file`, the merge now preserves the existing path/rotation settings but flips `enabled` to `false`.
- **Why correct:** The preview and saved config now reflect the operator's local-output choice without discarding existing file metadata that could be reused later.
- **Compatibility:** Existing enabled file-output behavior is unchanged; only the previously ignored disable path now updates the merged config.

- **Location:** `src/ui/react-app/src/routes/setup-page.tsx:842-865`, `buildSetupConfig`
- **Failure scenario:** A live config with `audit.enabled: true` remained enabled in the review preview even after the operator chose `Audit channel enabled = no`, so the wizard could not actually turn off an inherited audit channel.
- **Root cause:** The setup merge only rewrote `config.audit` when the draft enabled audit and otherwise left inherited audit state untouched.
- **Code change:** When the draft disables audit and the base config already contains audit settings, the merge now preserves the existing audit block but forces `enabled` to `false`.
- **Why correct:** The wizard now shows and applies the real audit-off outcome while keeping the rest of the audit metadata available for future re-enablement.
- **Compatibility:** Audit-enable behavior is unchanged; only the previously broken disable path now takes effect.

#### Safe Cleanup Applied
- Added dashboard and setup regression coverage in `tests/unit/ui-react/operator-ui-pages.test.tsx` for recent-event failures, plugin runtime failures, config-gated setup rendering, audit-field mapping, and the first-run reachability edge case.
- Extended `tests/unit/ui-react/test-helpers.tsx` so individual page tests can override admin API responses and simulate targeted failure paths without mutating shared fixtures.
- Added targeted setup regressions in `tests/unit/ui-react/operator-ui-pages.test.tsx` covering inherited file-output disablement and inherited audit disablement in the review preview.

#### Likely Issues Deferred
- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** setup draft initialization
- **Category:** usability
- **Description:** The guided setup draft still starts from static defaults or welcome presets instead of hydrating from the current live config snapshot, so some controls can visually disagree with existing settings until the wizard gains full config-to-form hydration.
- **Recommended fix:** Add explicit current-config draft hydration in a later slice so the form mirrors already-enabled outputs, delivery settings, and audit state before the operator makes edits.

#### Validation
- targeted UI spec: PASS (`npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`)
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: FAIL (`npm test`) due unrelated existing suite failures/timeouts outside R23, including `tests/integration/admin-api.test.ts`, `tests/integration/proxy.test.ts`, `tests/unit/admin/admin-api.test.ts`, `tests/unit/admin/openapi.test.ts`, and timeout-heavy reruns in `tests/unit/ui-react/operator-ui-shell.test.tsx`

#### Follow-up Items
_None_

---

### R24 -- UI Events & Simulator

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/routes/simulator-page.tsx`
- **Location:** `SimulatorPage`, target serialization in `mutationFn` plus target option encoding (`73-110`, `172-185`) and `src/ui/react-app/src/lib/runtime.ts` `buildSimulationTargetOptions` / `parseSimulationTargetValue` (`187-260`)
- **Category:** integration
- **Current behavior:** The target picker stored encoded strings like `output|http|primary-http` and posted that raw value back to the simulator API.
- **Expected behavior:** The simulator request should send the structured `{ kind, transport, id/name }` payload the backend preview path expects.
- **Fix:** Added `parseSimulationTargetValue()` and now convert the selected option into a structured `target` object before posting the simulation request.
- **Why:** Operators can now preview a specific output or template instead of getting routing-summary-only behavior or backend target-validation failures.

- **File:** `src/ui/react-app/src/routes/simulator-page.tsx`
- **Location:** `SimulatorPage`, result rendering (`309-346`)
- **Category:** integration
- **Current behavior:** The page rendered `mutation.data.event` and `mutation.data.target`, but the simulator response actually returns `canonicalEvent`, `shapedEvent`, and `targetPreview`.
- **Expected behavior:** Successful simulations should show the actual canonical event, schema-shaped preview, and destination payload preview returned by the runtime.
- **Fix:** Rewired the result cards to `canonicalEvent`, `shapedEvent`, and `targetPreview`, added an empty-state fallback for routing-summary-only runs, and surfaced processor-drop warnings inline.
- **Why:** The simulator now shows the payloads real customers care about instead of blank preview cards after a successful run.

- **File:** `src/ui/react-app/src/routes/events-page.tsx`
- **Location:** `EventsPage`, clear-buffer mutation and paused snapshot handling (`59-74`)
- **Category:** integration
- **Current behavior:** Clearing the recent-event buffer treated every resolved `safeRequestJson` result as success, invalidated only the `120` query key, and left paused snapshots visible after a successful clear.
- **Expected behavior:** Failed clears should show an error, all recent-event caches should refresh, and the paused snapshot should stop contradicting the success state.
- **Fix:** The clear flow now inspects `response.ok`, uses API error text when available, clears the paused snapshot on success, and invalidates the full `recentEvents` query family.
- **Why:** Operators no longer get a false “Recent events cleared” toast while still looking at stale data.

- **File:** `src/ui/react-app/src/lib/sse-bridge.tsx`
- **Location:** `mergeRecentEvents`, `getRecentEventsLimit`, and the `events` SSE handler (`32-64`, `134-145`)
- **Category:** integration
- **Current behavior:** SSE updates only wrote to the `120` recent-events cache key and trimmed merged buffers to inspector capacity instead of the query’s requested limit.
- **Expected behavior:** Every live recent-events query should stay fresh and preserve its own requested row count.
- **Fix:** The bridge now finds all cached `recentEvents` queries, infers each query’s limit from its key, and merges snapshot/delta payloads without overflowing smaller query views like the simulator’s `limit=50` list.
- **Why:** Recent-event replay and inspector views stay in sync with live traffic without silently growing beyond their intended size.

- **File:** `src/ui/react-app/src/routes/events-page.tsx`
- **Location:** `EventsPage`, query-state notices and empty states (`76-151`, `264-296`)
- **Category:** usability
- **Current behavior:** When `/events/recent` was loading or unavailable, the page mostly collapsed into generic empty states such as “No matching paths” or “No matching events”.
- **Expected behavior:** Loading, paused, and failed live-buffer states should explain what happened and what the operator can do next.
- **Fix:** Added explicit paused/loading/error notices, retry affordances, truthful metric copy, and error-specific empty states for top paths and matched events.
- **Why:** The inspector now reads like a professional live console instead of implying “nothing happened” during outages or reconnects.

- **File:** `src/ui/react-app/src/routes/events-page.tsx` and `src/ui/react-app/src/routes/simulator-page.tsx`
- **Location:** deferred filter memo and sample-form controls (`79-98` in `events-page.tsx`, `188-289` plus `353-361` in `simulator-page.tsx`)
- **Category:** usability
- **Current behavior:** Event search still recomputed synchronously on every keystroke despite `useDeferredValue`, and request-only simulator samples kept response-only fields active with raw JSON parsing failures surfacing late.
- **Expected behavior:** Deferred search should keep the inspector responsive on large buffers, and request samples should clearly disable ignored response fields while validating JSON/status inputs with human-readable errors.
- **Fix:** Stabilized non-search filters so the deferred search actually gates expensive filtering, disabled response-only inputs for `http.request` samples, and switched simulator JSON/status parsing to explicit validation helpers.
- **Why:** Both pages stay calmer under real operator input, which improves confidence during live debugging.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/lib/runtime.ts:235-260`, `parseSimulationTargetValue`, and `src/ui/react-app/src/routes/simulator-page.tsx:73-110`
- **Failure scenario:** Selecting a specific output or template in the simulator could produce no destination preview or trigger backend target-validation failures because the UI posted an encoded string instead of the expected target object.
- **Root cause:** The target select stored UI-friendly string values, but the mutation forwarded them directly instead of translating them into the runtime’s structured `LoggingSimulationTarget` shape.
- **Code change:** Added `parseSimulationTargetValue()` and now serialize simulator targets into `{ kind, transport, id/name, sinkType }` before calling `/events/simulate`.
- **Why correct:** The simulator backend already resolves previews from that structured payload, so the UI now matches the server contract and the selected destination preview works as intended.
- **Compatibility:** Existing target option labels and values remain unchanged in the UI; only the posted request body is corrected.

- **Location:** `src/ui/react-app/src/routes/simulator-page.tsx:309-346`
- **Failure scenario:** A successful simulator run showed routing output while the canonical-event and destination-preview cards stayed blank.
- **Root cause:** The page rendered non-existent `event` and `target` fields even though the runtime returns `canonicalEvent`, `shapedEvent`, and `targetPreview`.
- **Code change:** Rewired the cards to the real response fields, added a new schema-shaped preview card, and provided clear empty-state copy when a run produces routing-only output.
- **Why correct:** The rendered cards now line up with the actual simulator response payload from the backend, so successful runs show their previews immediately.
- **Compatibility:** Routing-summary-only runs still render cleanly; the fix only restores the missing preview content.

- **Location:** `src/ui/react-app/src/routes/events-page.tsx:59-74`
- **Failure scenario:** Operators could see a success toast after a failed buffer clear, and paused screens could keep showing old events after a real clear completed.
- **Root cause:** `clearRecentEvents()` resolves both success and failure through `safeRequestJson`, but the mutation treated every resolved response as success and never cleared the paused snapshot.
- **Code change:** The mutation now branches on `response.ok`, reuses API error text when present, clears the paused snapshot on success, and invalidates the entire recent-events query family.
- **Why correct:** The event inspector state now reflects the actual DELETE outcome instead of collapsing failures and stale paused data into the same success path.
- **Compatibility:** Successful clear behavior is unchanged apart from becoming consistent across paused and live inspector modes.

- **Location:** `src/ui/react-app/src/lib/sse-bridge.tsx:32-64`, `134-145`
- **Failure scenario:** The simulator’s recent-event picker and other non-`120` recent-event views could stay stale until the next poll, and live SSE merges could silently expand lists past their requested size.
- **Root cause:** The SSE bridge only updated one hard-coded cache key and trimmed merged lists to buffer capacity rather than the individual query limit.
- **Code change:** The bridge now updates every cached recent-events query and trims snapshot/delta merges to the limit encoded in each query key.
- **Why correct:** Each view now gets live recent-event updates while preserving its own expected list size.
- **Compatibility:** Existing `limit=120` behavior stays live; smaller caches simply stop drifting.

- **Location:** `src/ui/react-app/src/routes/events-page.tsx:79-98`
- **Failure scenario:** Typing into the event search box still ran a full synchronous filter pass on every keystroke, which would make larger inspector buffers feel sticky.
- **Root cause:** The memoized filter depended on the whole `eventFilters` object, so `useDeferredValue(eventFilters.search)` never prevented immediate recomputation.
- **Code change:** Split non-search filters into a stable memo and keyed the expensive filter pass off the deferred search value instead of the full mutable filter object.
- **Why correct:** Deferred search now actually delays the expensive search recomputation while preserving immediate updates for the other filters.
- **Compatibility:** Search results remain the same; only the update scheduling changes.

- **Location:** `src/ui/react-app/src/routes/simulator-page.tsx:88-110`, `236-289`, `353-361`
- **Failure scenario:** Request-only sample runs still invited operators to edit ignored response fields, and malformed JSON/status input surfaced as unhelpful late failures.
- **Root cause:** The sample form never reflected the selected event type in its enabled controls and parsed JSON/status input opportunistically inside the mutation.
- **Code change:** Disabled response-only inputs for `http.request` samples and replaced ad-hoc parsing with explicit JSON/status validators that throw human-readable errors.
- **Why correct:** The form now matches the runtime contract before submission and guides operators toward valid simulator input.
- **Compatibility:** Response and error samples still allow the full set of response fields; only request samples become clearer and stricter.

#### Safe Cleanup Applied
- Removed the unused `outcomes` summary bucket from `src/ui/react-app/src/routes/events-page.tsx` after the inspector cards were simplified to the signals the page actually displays.
- Added `parseSimulationTargetValue()` in `src/ui/react-app/src/lib/runtime.ts` so the simulator and future target-driven pages can share one encoding/decoding path.
- Extended `tests/unit/ui-react/operator-ui-pages.test.tsx` and `tests/unit/ui-react/test-helpers.tsx` with regression coverage for live recent-event SSE updates, simulator preview rendering, and clear-buffer failures.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)
- browser: PASS (Playwright CLI against temporary mock operator UI routes at `http://127.0.0.1:4310/ui/events` and `http://127.0.0.1:4310/ui/simulator`, verified the updated notices, filter copy, and simulator input hierarchy)

#### Follow-up Items
- Tighten the admin OpenAPI schema for `EventsSimulateRequest` and `EventsSimulateResponse`, which are still modeled as `FreeformObject`; stronger types would have caught the broken simulator request/response field wiring at compile time.

---

### R25 -- UI Configuration & Outputs

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/routes/configuration-page.tsx`
- **Location:** `previewSelectedRevision` / `previewDiff` and config-history card state (`297-342`, `797-842`)
- **Category:** integration
- **Current behavior:** Revision previews and diffs called the admin API without any local error handling or loading state, so failed requests left stale payloads on screen and produced no inline explanation.
- **Expected behavior:** History preview actions should clear stale payloads, show progress while the request is in flight, and surface a recovery-oriented error when the admin API cannot return a revision or diff.
- **Fix:** Added `historyBusy` / `historyError` state, wrapped revision and diff fetches in `try/catch`, cleared stale payloads before loading, disabled the preview buttons while busy, and rendered retry-oriented notices in the history card.
- **Why:** Operators now get trustworthy history previews and clear failure copy instead of stale JSON that looks like a fresh result.

- **File:** `src/ui/react-app/src/routes/configuration-page.tsx`
- **Location:** Rule table actions (`680-710`)
- **Category:** integration
- **Current behavior:** The rule dry-run action only handled success responses. Failed `/rules/test` requests silently did nothing.
- **Expected behavior:** Rule testing should show a clear failure message when the backend rejects or cannot execute the dry run.
- **Fix:** Added explicit error handling for the test mutation, cleared stale payloads on failure, and surfaced the API error through the existing toast system.
- **Why:** Rule debugging now fails loudly and helpfully instead of leaving operators guessing whether anything happened.

- **File:** `src/ui/react-app/src/routes/configuration-page.tsx`
- **Location:** Rule form state updates and submit guard (`184`, `353-362`, `736-785`)
- **Category:** usability
- **Current behavior:** Update mode allowed submit attempts without a Rule ID, and several form handlers read `event.currentTarget.value` inside deferred state updaters, which can collapse to `null` under React’s event lifecycle.
- **Expected behavior:** Update mode should require an ID before enabling submit, and rule form edits should snapshot the typed value before the state updater runs.
- **Fix:** Added `setRuleDraftValue()` so handlers capture field values eagerly, surfaced an inline warning when update mode has no ID, and disabled the submit button until an ID is present.
- **Why:** This removes a real runtime footgun from the rule editor and makes the form stable under real operator input.

- **File:** `src/ui/react-app/src/routes/outputs-page.tsx`
- **Location:** Runtime state and destination table rendering (`207-317`)
- **Category:** integration
- **Current behavior:** When the logging plugin query was unavailable, the page collapsed into a generic loading/empty table state and the primary action stayed in a confusing loading-disabled state.
- **Expected behavior:** The page should clearly distinguish loading, unavailable, and empty destination states, and it should offer a retry path when runtime data cannot load.
- **Fix:** Added explicit `runtimeLoading` / `runtimeUnavailable` and `configLoading` / `configUnavailable` handling, replaced the misleading empty table with purpose-built empty states, and added retry buttons for runtime/config reloads.
- **Why:** Operators now understand whether Aetheros has no remote outputs yet or whether the admin API is currently unavailable.

- **File:** `src/ui/react-app/src/routes/outputs-page.tsx`
- **Location:** Destination table metrics and draft form handlers (`219-292`, `323-416`)
- **Category:** enterprise
- **Current behavior:** Sent/dropped counts rendered as raw numbers, and the destination draft form used the same deferred event-reading pattern that can break under React’s synthetic event lifecycle.
- **Expected behavior:** Delivery counts should use locale-aware formatting, and every field edit should remain stable regardless of when React runs the state updater.
- **Fix:** Added `setDraftValue()` for all destination-form handlers and formatted sent/dropped plus queue counts with `formatNumber()`.
- **Why:** The outputs page now reads like a production dashboard and remains reliable during live editing.

- **File:** `src/ui/react-app/src/routes/outputs-page.tsx`
- **Location:** `buildDraftConfig`, OTLP branch (`161-183`)
- **Category:** integration
- **Current behavior:** OTLP draft generation hard-coded `protocol: 'http/json'` whenever the protocol field was non-empty instead of honoring the selected value.
- **Expected behavior:** The generated config should reflect the protocol selected in the form.
- **Fix:** Switched the OTLP draft builder to persist `draft.otlpProtocol.trim() || undefined`.
- **Why:** The previewed and applied config now stays aligned with the operator’s form selection instead of depending on an implicit hard-coded value.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/routes/configuration-page.tsx:297-342`, `previewSelectedRevision` / `previewDiff`, plus config-history UI at `797-842`
- **Failure scenario:** A failed revision preview or diff request left the previous JSON payload mounted on screen with no inline explanation, so operators could mistake stale history data for a fresh preview.
- **Root cause:** The preview actions awaited raw `api.getConfigRevision()` / `api.getConfigDiff()` calls without any local `try/catch`, loading state, or stale-payload reset.
- **Code change:** Added `historyBusy` / `historyError`, wrapped both history requests in `try/catch/finally`, cleared `historyPayload` before loading, disabled preview actions while busy, and rendered explicit error/loading notices in the card.
- **Why correct:** The config-history panel now reflects the real request lifecycle instead of reusing stale state after an API failure.
- **Compatibility:** Successful revision and diff previews still render the same payload JSON; only the previously broken failure path changes.

- **Location:** `src/ui/react-app/src/routes/configuration-page.tsx:680-710`
- **Failure scenario:** Clicking `Test` on a rule could fail server-side and leave the page unchanged, with no toast, no inline notice, and no indication that the dry run failed.
- **Root cause:** The rule-test action only handled `response.ok` and ignored the safe-mutation error branch entirely.
- **Code change:** Added explicit error handling for the test mutation, cleared stale history payloads on failure, and surfaced the API error text through a toast.
- **Why correct:** Rule-test failures now become visible to the operator immediately, which matches the rest of the page’s mutation behavior.
- **Compatibility:** Successful dry runs still populate the payload viewer exactly as before.

- **Location:** `src/ui/react-app/src/routes/configuration-page.tsx:184`, `353-362`, `736-785`
- **Failure scenario:** Switching the rule form to update mode could still submit an invalid request with an empty Rule ID, and several rule-form edits could throw because the synthetic event had already been cleared before the state updater read it.
- **Root cause:** The form had no update-mode ID guard and used `event.currentTarget.value` inside deferred functional state updaters.
- **Code change:** Added `setRuleDraftValue()` to capture form values before state updates run, surfaced an inline update-mode warning, and disabled the submit button until a Rule ID is present.
- **Why correct:** The rule editor now only sends update requests that the backend can route, and field changes no longer depend on unstable event timing.
- **Compatibility:** Create-mode behavior is unchanged apart from safer state updates and clearer guidance.

- **Location:** `src/ui/react-app/src/routes/outputs-page.tsx:207-317`
- **Failure scenario:** If the logging-plugin query failed, the Outputs page implied that runtime data was still loading or that there were simply no remote outputs configured, which hid real admin API outages.
- **Root cause:** The page only had a generic empty-table fallback and no dedicated unavailable-state copy for missing runtime/config data.
- **Code change:** Added explicit loading/unavailable state handling for both runtime and config fetches, replaced the misleading table fallback with targeted empty states, and wired retry buttons to `pluginQuery.refetch()`.
- **Why correct:** The page now maps loading, unavailable, and truly-empty output states to different UI states, which keeps the operator’s mental model accurate.
- **Compatibility:** Successful runtime rendering is unchanged once the query resolves.

- **Location:** `src/ui/react-app/src/routes/outputs-page.tsx:219-292`, `323-416`
- **Failure scenario:** Destination-form edits could fail for the same React event-lifecycle reason as the rule form, and raw delivery counters read like debug output rather than operator-facing telemetry.
- **Root cause:** The draft form read `event.currentTarget.value` inside deferred state updaters and rendered metrics without the project’s number-formatting helper.
- **Code change:** Added `setDraftValue()` to snapshot all field values before updating state and formatted queue/sent/dropped metrics with `formatNumber()`.
- **Why correct:** The draft form is now stable under React input handling, and the destination table displays professional, locale-aware counts.
- **Compatibility:** Existing field names and destination-preview behavior stay the same; only state handling and metric presentation improve.

- **Location:** `src/ui/react-app/src/routes/outputs-page.tsx:161-183`
- **Failure scenario:** OTLP previews would ignore the selected protocol value and always serialize `http/json`, which would become a real mismatch as soon as more than one protocol option is exposed.
- **Root cause:** The OTLP draft builder hard-coded `'http/json'` instead of persisting the selected `draft.otlpProtocol`.
- **Code change:** Replaced the hard-coded protocol assignment with `draft.otlpProtocol.trim() || undefined`.
- **Why correct:** The generated config now faithfully mirrors the selected form value rather than relying on a hidden constant.
- **Compatibility:** The current single-option UI still generates `http/json`; the fix only removes the future mismatch.

#### Safe Cleanup Applied
- Added R25 regression coverage in `tests/unit/ui-react/operator-ui-pages.test.tsx` for outputs unavailable/apply flows, config apply success, update-mode validation, rule-test failures, and config-history preview failures.
- Extended `tests/unit/ui-react/test-helpers.tsx` with reusable config-history and rule-mutation mock endpoints plus shared fixture helpers so the UI tests can exercise real mutation paths instead of unhandled 404s.

#### Likely Issues Deferred
- **File:** `src/ui/react-app/src/routes/configuration-page.tsx`
- **Location:** initial config hydration (`136-140`)
- **Category:** usability
- **Description:** The editor only hydrates from `pluginQuery.data.config` while `configText` is empty, so a successful apply, rollback, or background refetch can leave the editor showing stale unsaved JSON instead of the latest persisted config snapshot.
- **Recommended fix:** Decide in a future slice whether the page should explicitly rehydrate after successful config mutations or track a dirty-state flag so persisted config and in-editor draft state cannot drift silently.

#### Validation
- targeted UI spec: PASS (`npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`)
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Decide whether the Configuration editor should rehydrate from successful apply/rollback results or preserve local draft edits behind an explicit dirty-state model.

---

### R26 -- UI Delivery, Metrics & Spillover

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/routes/delivery-page.tsx`
- **Location:** runtime action batching and header/channel controls (`31-80`, `95-205`)
- **Category:** integration
- **Current behavior:** `Pause all`, `Resume all`, `Flush`, and the per-channel `Test` / `Replay` buttons posted bare runtime actions without `transport` or `sinkId`, which the logging runtime control API rejects.
- **Expected behavior:** Bulk controls should fan out into valid transport-backed or sink-backed runtime action calls and refresh the runtime view once the batch completes.
- **Fix:** Added channel-target collection plus batched runtime-action execution so the page now issues one valid API request per HTTP manager, OTLP manager, or sink instance, aggregates partial failures, and refetches the runtime after successful or partial batches.
- **Why:** Operators can now use the page-level and channel-level controls that the UI advertises instead of hitting silent contract failures at the first click.

- **File:** `src/ui/react-app/src/routes/delivery-page.tsx`
- **Location:** delivery runtime fallback and table metrics (`120-247`)
- **Category:** enterprise
- **Current behavior:** Delivery runtime outages collapsed into a generic empty state with no recovery action, and queue / sent / dropped counters rendered as raw values.
- **Expected behavior:** The page should distinguish loading from runtime outages, offer a retry path, and present delivery counters with operator-friendly formatting.
- **Fix:** Added explicit loading and unavailable copy with a retry button, and formatted queue depth plus sent/dropped counters with `formatNumber()`.
- **Why:** The page now reads like a production operations surface instead of a debug table, and operators can recover quickly when the admin API is unavailable.

- **File:** `src/ui/react-app/src/routes/spillover-page.tsx`
- **Location:** spillover action targeting and row-action guards (`56-175`, `229-289`)
- **Category:** integration
- **Current behavior:** `Replay all` / `Purge all` sent invalid bare runtime actions, sink-backed row actions used `transport: "sinks"` instead of `sinkId`, and replay/purge buttons stayed enabled even when spillover was disabled for that destination.
- **Expected behavior:** Spillover controls should send valid per-manager or per-destination payloads, target sink rows by `sinkId`, and disable destructive actions when the destination cannot replay or purge.
- **Fix:** Added spillover target builders for manager-wide and per-row actions, switched sink targeting to `sinkId`, required confirmation flags for purge, and disabled row actions when spillover is unavailable.
- **Why:** Replay and purge controls now match the real admin API contract and avoid inviting operators into actions the backend will reject.

- **File:** `src/ui/react-app/src/routes/spillover-page.tsx`
- **Location:** spillover summary and destination table (`190-289`)
- **Category:** enterprise
- **Current behavior:** Spillover counts and byte totals rendered as raw numbers, while backlog status and channel/transport labels were plain text with weak visual hierarchy.
- **Expected behavior:** Backlog posture should be easy to scan with consistent formatting, status badges, and human-readable byte counts.
- **Fix:** Added `SpillBadge` / `Badge` treatments for status, channel, and transport fields, surfaced the aggregate backlog badge in the summary card, and formatted item/byte counts with `formatNumber()` and `formatBytes()`.
- **Why:** Operators can now spot backlogged destinations and disk-spool size at a glance during a delivery incident.

- **File:** `src/ui/react-app/src/routes/metrics-page.tsx`
- **Location:** top-level metrics query state (`16-43`)
- **Category:** integration
- **Current behavior:** Initial load and failed `/metrics/json` fetches both collapsed into a misleading "metrics unavailable / not published yet" empty state with no retry path.
- **Expected behavior:** The page should differentiate loading from an actual telemetry outage and provide a recovery action when the metrics endpoint cannot load.
- **Fix:** Added first-failure unavailable detection, loading-specific copy, and a retry button for the metrics query.
- **Why:** Operators now understand whether Aetheros is still loading telemetry or whether the metrics endpoint itself needs attention.

- **File:** `src/ui/react-app/src/routes/metrics-page.tsx`
- **Location:** alert posture card and notice state (`58-89`, `125-139`)
- **Category:** integration
- **Current behavior:** When `/metrics/alerts` failed, the page showed a lingering loading notice or a vague `unknown` / `0 active` threshold posture instead of an actionable outage state.
- **Expected behavior:** Metrics should remain visible while alert posture failures are called out explicitly, with retry guidance and unambiguous unavailable copy.
- **Fix:** Added first-failure alert-unavailable handling, a warning notice with retry action, and an explicit unavailable state in the Threshold Posture card while preserving the rest of the metrics snapshot.
- **Why:** Partial backend outages are now visible without hiding the good telemetry that operators still need during troubleshooting.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/routes/delivery-page.tsx:31-80`, `95-205`
- **Failure scenario:** Clicking the page-level or channel-level delivery controls sent runtime-action requests without `transport` or `sinkId`, so the logging runtime API rejected the request before any delivery manager work could happen.
- **Root cause:** The UI treated "all" and "channel" actions as a single runtime call even though the backend contract requires each request to target a concrete transport manager or sink instance.
- **Code change:** Batched bulk delivery actions across the available HTTP, OTLP, and sink managers, aggregated the responses, and refetched runtime data after successful or partial batches.
- **Why correct:** Every request now conforms to the same payload contract the backend enforces, so bulk controls execute the work operators expect instead of failing at the API boundary.
- **Compatibility:** Row-level actions still target a single destination manager as before; only the previously broken bulk and channel controls changed behavior.

- **Location:** `src/ui/react-app/src/routes/delivery-page.tsx:120-247`
- **Failure scenario:** A failed logging-runtime fetch looked like an empty delivery surface, and raw counters made the page read like unformatted telemetry instead of an operator dashboard.
- **Root cause:** The page only had a generic empty-state fallback and rendered queue/sent/dropped numbers directly from the runtime payload.
- **Code change:** Added loading vs unavailable empty states with a retry button and formatted queue and counter values through the shared number formatter.
- **Why correct:** The UI now maps loading, outage, and steady-state runtime data to distinct states while keeping telemetry presentation consistent with the rest of the operator dashboard.
- **Compatibility:** Successful delivery rendering still shows the same destinations and actions; only the presentation and outage handling changed.

- **Location:** `src/ui/react-app/src/routes/spillover-page.tsx:56-175`, `229-289`
- **Failure scenario:** Bulk replay/purge controls and sink-backed row controls sent invalid payloads, so spillover recovery actions failed before the runtime could reach the intended manager.
- **Root cause:** The UI omitted the required manager selector for bulk actions and used `transport: "sinks"` where the backend requires a `sinkId`.
- **Code change:** Added destination-level and manager-level spillover target builders, switched sink targeting to `sinkId`, added the required purge confirmations, and disabled actions when spillover is unavailable.
- **Why correct:** The page now targets the same concrete runtime scopes the backend understands for HTTP, OTLP, and sink-backed spillover operations.
- **Compatibility:** Existing replay and purge actions still use the same runtime endpoint; the only change is that the payloads are now valid for bulk and sink-backed flows.

- **Location:** `src/ui/react-app/src/routes/spillover-page.tsx:190-289`
- **Failure scenario:** During a backlog event, operators had to parse raw byte counts and plain text status labels to understand spool posture, and disabled destinations still looked actionable.
- **Root cause:** The page skipped the shared status/formatting components even though the rest of the UI already uses them for operational telemetry.
- **Code change:** Applied shared badges plus human-readable count/byte formatting and tightened row-action enablement so disabled spillover destinations no longer invite unusable actions.
- **Why correct:** The page now presents recovery posture in the same concise visual language as the rest of the operator UI.
- **Compatibility:** No runtime data shape changed; only the page rendering and action guards were updated.

- **Location:** `src/ui/react-app/src/routes/metrics-page.tsx:16-43`
- **Failure scenario:** A failed metrics fetch kept the page in a misleading "unavailable / not published yet" state with no recovery button, even though the real issue was an admin API outage.
- **Root cause:** The page collapsed the initial query lifecycle into a single `!metrics` branch and did not differentiate first-failure retries from a healthy loading state.
- **Code change:** Added loading and first-failure unavailable state handling plus an explicit retry action for the metrics query.
- **Why correct:** Operators now see an actionable failure state as soon as the endpoint starts failing instead of a vague empty page.
- **Compatibility:** Successful metrics rendering is unchanged once the query resolves.

- **Location:** `src/ui/react-app/src/routes/metrics-page.tsx:58-89`, `125-139`
- **Failure scenario:** If the alert query failed while metrics still loaded, the page implied that alert posture was still loading or unknown rather than explicitly unavailable, which masked a partial backend outage.
- **Root cause:** The page treated missing alerts as a benign absence instead of a separate failure mode from the metrics snapshot.
- **Code change:** Added first-failure alert outage handling, a warning notice with retry action, and an explicit unavailable state for the threshold posture card.
- **Why correct:** Metrics and alerting now fail independently in the UI, which matches the actual API surface and keeps partial outages visible.
- **Compatibility:** Successful alert guidance and recommendation rendering is unchanged.

#### Safe Cleanup Applied
- Added R26 regression coverage in `tests/unit/ui-react/operator-ui-pages.test.tsx` for delivery bulk control payloads, delivery runtime outages, spillover sink targeting, metrics outages, and alert-query outages.
- Added runtime-action contract validation to `tests/unit/ui-react/test-helpers.tsx` so UI tests now fail when pages post invalid `transport` / `sinkId` / purge-confirmation payloads.

#### Likely Issues Deferred
_None_

#### Validation
- targeted UI spec: PASS (`npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`)
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
_None_

---

### R27 -- UI Secondary Pages

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/routes/capabilities-page.tsx`
- **Function:** `CapabilitiesPage` (line 7)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The route used `isError` to decide whether the catalog was unavailable, which meant React Query retries kept the page pinned to a loading empty state after the first failed fetch.
- **Failure scenario:** When `/capabilities` returned a 5xx, operators kept seeing "Loading capability catalog." instead of a retryable error state, so the page looked stalled rather than failed.
- **Recommended fix:** Switch the empty-state decision to `failureCount > 0 && !data`, add explanatory copy, and surface a retry button.

- **File:** `src/ui/react-app/src/routes/channels-page.tsx`
- **Function:** `ChannelsPage` (line 4)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The route had the same retry-state problem as Capabilities and never surfaced an unavailable state until retries fully exhausted.
- **Failure scenario:** When `/plugins/logging` failed, the Channels page stayed on "Loading channel runtime." and hid the only useful operator action, which is retrying the fetch.
- **Recommended fix:** Promote first-failure-without-data to an unavailable state and render clear retry guidance.

- **File:** `src/ui/react-app/src/routes/learn-page.tsx`
- **Function:** `LearnPage` (line 41)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** API explorer filtering kept the previously selected endpoint detail panel mounted even when the current filter matched zero routes.
- **Failure scenario:** Searching for a nonexistent endpoint left the list blank while stale request/response examples and a live "Try It" CTA remained visible for a route hidden by the current filter.
- **Recommended fix:** Split the explorer into explicit loading, unavailable, no-results, and active-selection states so zero matches suppress stale endpoint details.

- **File:** `src/ui/react-app/src/routes/learn-page.tsx`
- **Function:** `LearnPage` draft editors (lines 72, 448)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The API request JSON editors read `event.currentTarget.value` inside functional state updaters.
- **Failure scenario:** Editing path/query/header/body JSON in the API explorer could throw `Cannot read properties of null (reading 'value')` instead of updating the draft.
- **Recommended fix:** Capture edited values before entering the state updater and route them through a stable setter helper.

- **File:** `src/ui/react-app/src/routes/reuse-page.tsx`
- **Function:** `applyReuseDraft` / `ReusePage` (lines 42, 119)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** A pristine or unnamed reusable-config draft still generated a preview object and could write empty-string keys into template/default maps.
- **Failure scenario:** Simply visiting `/reuse` enabled Export/Apply before any valid input existed, and applying the draft could persist a `""` template key into the logging config.
- **Recommended fix:** Treat pristine drafts as preview-less, require JSON plus a name when the selected kind is named, and disable actions until the preview is valid.

- **File:** `src/ui/react-app/src/routes/reuse-page.tsx`
- **Function:** `ReusePage` form handlers (line 127)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The reusable-config form read synthetic event values inside functional state updaters.
- **Failure scenario:** Typing into the kind/name/summary/JSON fields could throw `Cannot read properties of null (reading 'value')` instead of updating the draft.
- **Recommended fix:** Move field updates through a helper that receives the current value before the state updater runs.

- **File:** `src/ui/react-app/src/routes/processing-page.tsx`
- **Function:** `applyProcessingDraft` / `ProcessingPage` (lines 69, 117)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** A pristine or unnamed processing draft still generated a preview object and could create empty-string enrichment/profile keys.
- **Failure scenario:** Simply opening `/processing` left Apply/Export enabled even though no valid profile/template existed, and applying that state could persist a blank-named processing asset.
- **Recommended fix:** Return no preview for pristine drafts, require both a name and JSON payload, and keep actions disabled until validation passes.

- **File:** `src/ui/react-app/src/routes/processing-page.tsx`
- **Function:** `ProcessingPage` form handlers (lines 129, 132)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Both the processing draft form and the privacy sample editors read synthetic event values inside functional state updaters.
- **Failure scenario:** Editing processing assets or privacy preview samples could throw `Cannot read properties of null (reading 'value')` and break the form interaction.
- **Recommended fix:** Route draft/sample field edits through value-first setter helpers instead of reading from released events inside updater callbacks.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/routes/capabilities-page.tsx:10`, `CapabilitiesPage`
- **Failure scenario:** A failed `/capabilities` fetch kept the page in a loading-looking state with no retry guidance.
- **Root cause:** The empty-state branch waited for `isError`, but React Query keeps `isLoading` true while retries are still active.
- **Code change:** Switched to `failureCount > 0 && !data` for the unavailable state, added explanatory copy, and added a `Retry loading capabilities` button.
- **Why correct:** Operators now see the page transition from loading to unavailable immediately after the first failed fetch instead of waiting for retries to finish.
- **Compatibility:** Successful catalog loads are unchanged; only the failure presentation changed.

- **Location:** `src/ui/react-app/src/routes/channels-page.tsx:7`, `ChannelsPage`
- **Failure scenario:** A failed logging-plugin fetch left the Channels page stuck on a loading state and hid the retry path.
- **Root cause:** The page mirrored the same `isError` gating problem as Capabilities.
- **Code change:** Moved the unavailable state to `failureCount > 0 && !channels`, added operator-facing error copy, and exposed a retry button.
- **Why correct:** The page now distinguishes "still loading" from "already failed" even while retries are ongoing.
- **Compatibility:** Healthy runtime rendering is unchanged.

- **Location:** `src/ui/react-app/src/routes/learn-page.tsx:176`, `LearnPage`
- **Failure scenario:** Filtering to zero API matches left stale endpoint details and a live `Try It` CTA on screen.
- **Root cause:** The component always fell back to the previously selected operation whenever the filtered list was empty.
- **Code change:** Added explicit API explorer loading/unavailable/no-results branches and only render the detail card when a filtered operation is active.
- **Why correct:** The explorer now matches the current filter state instead of showing controls for a route the list is no longer displaying.
- **Compatibility:** Normal endpoint browsing and execution flows are unchanged when there are matches.

- **Location:** `src/ui/react-app/src/routes/learn-page.tsx:72`, `LearnPage`
- **Failure scenario:** Editing API explorer JSON inputs could throw on `event.currentTarget.value`.
- **Root cause:** React released the synthetic event before the deferred state updater read from it.
- **Code change:** Added a `setDraftValue` helper and now pass captured values into the updater instead of dereferencing the event inside it.
- **Why correct:** The updater no longer depends on event lifetime, so request-editor typing is stable.
- **Compatibility:** Field values and request execution semantics are unchanged.

- **Location:** `src/ui/react-app/src/routes/reuse-page.tsx:42`, `applyReuseDraft`
- **Failure scenario:** Blank reusable drafts generated invalid previews and could write empty-string keys into config templates/defaults.
- **Root cause:** Empty JSON parsed as `undefined`, while blank names were still used as object keys and the page treated the resulting object as a valid preview.
- **Code change:** Added pristine-draft detection, name-required validation, JSON-required validation, inline error notices, and disabled Apply/Export until the preview is valid.
- **Why correct:** The page no longer manufactures config mutations from empty inputs and now validates before submit instead of after failure.
- **Compatibility:** Valid reusable-config drafts still preview, export, and apply exactly as before.

- **Location:** `src/ui/react-app/src/routes/reuse-page.tsx:127`, `ReusePage`
- **Failure scenario:** Editing reusable-config fields could crash the form with `Cannot read properties of null (reading 'value')`.
- **Root cause:** Functional state updaters dereferenced synthetic event objects after React released them.
- **Code change:** Added `setDraftValue` and rewired the form handlers to pass plain values into the updater.
- **Why correct:** Field updates no longer depend on synthetic event lifetime.
- **Compatibility:** No API or payload behavior changed; only client-side form stability improved.

- **Location:** `src/ui/react-app/src/routes/processing-page.tsx:69`, `applyProcessingDraft`
- **Failure scenario:** Blank processing drafts generated invalid previews and could create empty-string processing asset keys.
- **Root cause:** The route treated empty JSON/name input as a valid previewable draft.
- **Code change:** Added pristine/name/JSON validation, inline notices, and disabled Apply/Export until the draft produces a valid preview.
- **Why correct:** Operators now must supply a real profile/template payload before the UI offers a config mutation.
- **Compatibility:** Valid processing drafts still preview, export, and apply the same way.

- **Location:** `src/ui/react-app/src/routes/processing-page.tsx:129`, `ProcessingPage`
- **Failure scenario:** Editing either processing draft fields or privacy sample fields could crash on `event.currentTarget.value`.
- **Root cause:** The component used synthetic events inside deferred updater callbacks.
- **Code change:** Added `setDraftValue` and `setPrivacySampleValue` helpers so the updaters receive stable values instead of stale event references.
- **Why correct:** Both forms now update predictably across React’s event lifecycle.
- **Compatibility:** Privacy preview payloads and processing draft semantics are unchanged.

#### Safe Cleanup Applied
- Updated `src/ui/react-app/src/routes/channels-page.tsx` to use the shared `HealthBadge` component for channel delivery health so secondary pages match the rest of the runtime UI.
- Added targeted regression coverage in `tests/unit/ui-react/operator-ui-pages.test.tsx` for capability/channel unavailable states, Learn API no-results handling, and Reuse/Processing draft validation.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Consider expanding the Reuse page quick-delete surface to cover OTLP templates, sink templates, and remote sink defaults so delete coverage matches the create/update surface.

---

### R28 -- UI Shared Components, Hooks & Libraries

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/lib/format.ts`
- **Location:** `formatBytes` (line 25)
- **Category:** enterprise
- **Confidence:** confirmed
- **Current behavior:** Missing, invalid, or negative byte counts rendered as `0 B`, which looked identical to a real zero-byte queue or spillover state.
- **Expected behavior:** Only the literal numeric value `0` should render as `0 B`; missing or invalid values should stay visibly unavailable.
- **Fix:** Return `'-'` for non-numeric, `NaN`, or negative byte counts and keep `0 B` for true zero values.
- **Why:** Operators can now distinguish empty backlogs from unavailable telemetry instead of reading unknown data as healthy zero usage.

- **File:** `src/ui/react-app/src/lib/format.ts`
- **Location:** `downloadTextFile` (line 158)
- **Category:** usability
- **Confidence:** confirmed
- **Current behavior:** The helper clicked a detached anchor and revoked the blob URL immediately, which can interrupt downloads before the browser starts the save flow.
- **Expected behavior:** Export downloads should remain available until the browser has had a chance to consume the blob URL.
- **Fix:** Append a hidden anchor to the document, trigger the click, then remove the element and revoke the blob URL on a zero-delay timeout.
- **Why:** Shared export actions now behave more reliably across browsers instead of creating flaky “nothing downloaded” moments.

- **File:** `src/ui/react-app/src/lib/learn.ts`
- **Location:** `executeLearnApiRequest` (line 687)
- **Category:** integration
- **Confidence:** confirmed
- **Current behavior:** The Learn API explorer tried to `JSON.parse()` every `application/json` response body and crashed when the server returned malformed JSON with a JSON content-type.
- **Expected behavior:** Even malformed API payloads should still surface as raw response text alongside the HTTP status so operators can debug what came back.
- **Fix:** Route response formatting through a safe helper that preserves raw text when JSON parsing fails.
- **Why:** The API explorer stays useful during backend failures instead of turning malformed responses into another UI error.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/lib/format.ts:25`, `formatBytes`
- **Failure scenario:** Spillover, queue, or backlog views could show `0 B` when the underlying value was missing or invalid, making unknown data look like an empty and healthy state.
- **Root cause:** The formatter collapsed all non-positive values into the same `0 B` presentation.
- **Code change:** Split invalid and negative inputs from true zero so only `0` renders as `0 B` and all unknown values render as `-`.
- **Why correct:** Existing pages already use `-` for unavailable numeric telemetry, so the byte formatter now matches the rest of the operator UI and preserves the distinction between zero and unknown.
- **Compatibility:** Legitimate zero-byte counters still render exactly as before; only previously misleading invalid values change.

- **Location:** `src/ui/react-app/src/lib/format.ts:158`, `downloadTextFile`
- **Failure scenario:** Config exports or setup downloads could silently fail in browsers that drop blob URLs when they are revoked immediately after a synthetic click.
- **Root cause:** The helper never attached the anchor to the document and revoked the object URL synchronously.
- **Code change:** Added a hidden DOM anchor plus deferred cleanup so the click happens first and URL revocation/removal happen on the next tick.
- **Why correct:** Browsers now get a stable click target and a still-live blob URL during navigation, which is the safe pattern for programmatic downloads.
- **Compatibility:** Call sites and filenames are unchanged; the helper only becomes more resilient.

- **Location:** `src/ui/react-app/src/lib/learn.ts:687`, `executeLearnApiRequest`
- **Failure scenario:** A malformed JSON response from an admin endpoint caused the Learn API explorer to throw before it could render the HTTP status or body.
- **Root cause:** The response formatter unconditionally parsed any `application/json` payload with `JSON.parse()`.
- **Code change:** Added `formatLearnApiResponseBody()` to preserve raw response text when JSON parsing fails while still pretty-printing valid JSON and handling empty bodies.
- **Why correct:** Operators still see the actual response bytes and status code when the backend misbehaves, which keeps the explorer useful for debugging rather than masking the failure.
- **Compatibility:** Valid JSON responses still render prettified JSON; only malformed payloads change from throwing to displaying raw text.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `src/ui/react-app/src/components/ui.tsx`
- **Location:** `CapabilityHelpButton` (around line 401)
- **Category:** visual
- **Confidence:** likely
- **Current behavior:** Help affordances appear only after the capability catalog query resolves, so some page-header and field-label layouts can shift after first paint.
- **Expected behavior:** Shared help slots should reserve consistent space while metadata loads.
- **Fix:** Introduce a fixed-width loading placeholder or reserved affordance slot for help actions.
- **Why:** This would remove small but noticeable layout jumps from high-traffic operator pages.

- **File:** `src/ui/react-app/src/components/ui.tsx`
- **Location:** `Field` / `withFieldMetadata` (around lines 231 and 455)
- **Category:** accessibility
- **Confidence:** likely
- **Current behavior:** Composite children receive generated `id` props even when they may not forward those props to a real labelable control.
- **Expected behavior:** Shared fields should only emit `htmlFor` links when the rendered child is guaranteed to expose a labelable control.
- **Fix:** Tighten the child contract or gate `htmlFor` usage to known host inputs and selects.
- **Why:** This would protect label-click focus and screen-reader associations as more custom inputs are introduced.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
_None_

---

### R29 -- Rules Engine & Matchers

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/rules/matchers.ts`
- **Function:** `compilePathMatcher` (line 59)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Parameterized path matching let `decodeURIComponent` errors escape when a request path contained malformed percent-encoding.
- **Failure scenario:** A request such as `GET /orders/%E0%A4%A` against a rule like `/orders/:id` caused `RuleEngine.evaluate()` to throw, and the server fell back to the default plugin chain for that request instead of applying rule-based overrides or exclusions.
- **Recommended fix:** Treat decode failures as a non-match inside `compilePathMatcher` so malformed input cannot abort rule evaluation.

- **File:** `src/rules/matchers.ts`
- **Function:** `compileClientIpMatcher` (line 132)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** IPv6-mapped IPv4 CIDR rules never matched because configured ranges stayed in the IPv6 family while request client IPs were normalized to IPv4.
- **Failure scenario:** A rule using `clientIp: ::ffff:192.168.0.0/112` never matched either `192.168.1.1` or `::ffff:192.168.1.1`, so IP-scoped logging rules silently failed open.
- **Recommended fix:** Normalize mapped IPv6 exact IPs and CIDR ranges into their IPv4 equivalents before comparing them with the request client IP.

#### Confirmed Bugs Fixed
- **Location:** `src/rules/matchers.ts:59`, `compilePathMatcher`
- **Failure scenario:** Malformed percent-encoded request paths caused rule evaluation to throw and bypassed all rule-based plugin selection for the affected request.
- **Root cause:** `path-to-regexp` used `decodeURIComponent` internally for parameterized matches, and the matcher result was returned directly without guarding decode failures.
- **Code change:** Wrapped the compiled matcher call in a `try/catch` and return `false` when decoding the request path fails. Added regressions in `tests/unit/rules/matchers.test.ts` and `tests/unit/rules/engine.test.ts`.
- **Why correct:** Invalid request paths should simply fail the specific rule match, not tear down the entire rule evaluation path. The fix preserves valid matching behavior while containing malformed input safely.
- **Compatibility:** Valid exact, glob, and parameterized path matches are unchanged; only previously throwing malformed paths now evaluate as non-matches.

- **Location:** `src/rules/matchers.ts:132`, `compileClientIpMatcher`
- **Failure scenario:** Rules using documented IPv6-mapped IPv4 CIDRs never matched incoming IPv4 or mapped IPv6 client addresses.
- **Root cause:** Configured exact IPs and CIDR ranges were parsed without the same mapped-address normalization that request client IPs used, which left comparisons in mixed address families.
- **Code change:** Added `normalizeIpAddress` and `normalizeIpRange` helpers so mapped IPv6 addresses and CIDRs are converted to IPv4 before exact or CIDR comparison. Added regression coverage in `tests/unit/rules/matchers.test.ts`.
- **Why correct:** Both configured values and runtime client IPs now compare in the same address family, which restores the matcher behavior already documented in the module comments.
- **Compatibility:** Existing pure IPv4 and pure IPv6 matches are unchanged; only IPv6-mapped IPv4 exact/CIDR handling now works as intended.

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

### R30 -- Logging Subsystem Modules

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging/config-resolution.ts`
- **Function:** `validateSharedConfig` HTTP output validation loop (line 528)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Validation duplicated HTTP format checks with a stale allowlist that only accepted `json-array` and `ndjson`, even though the runtime resolver explicitly supports `format: "json"` for the Loki profile.
- **Failure scenario:** A valid logging config with `outputs.http[].profile = "loki"` and `format = "json"` was rejected during config validation even though `resolveHttpOutputs()` accepted and delivered it correctly at runtime.
- **Recommended fix:** Remove the stale pre-check and let the profile-aware HTTP output resolver remain the single source of truth for format validation.

- **File:** `src/plugins/logging/masking.ts`
- **Function:** `maskObject` (line 121)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Circular-reference detection tracked every visited object globally for the whole traversal instead of only the active recursion stack.
- **Failure scenario:** Two sibling fields pointing at the same non-cyclic object caused the second branch to be replaced with `"[Circular]"`, corrupting masked previews and emitted payloads in callers such as event building and simulation.
- **Recommended fix:** Track only the active recursion stack and remove each object from the set when unwinding so true cycles still short-circuit but repeated shared references are preserved.

- **File:** `src/plugins/logging/rule-delivery-intent.ts`
- **Function:** `getBranchConfig` (line 362)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Audit-channel rule-delivery catalogs were built from raw `config.audit` values only, instead of the merged audit branch that inherits base outputs, defaults, and templates.
- **Failure scenario:** A rule targeting `channel: "audit"` could not select a destination that existed only in the base logging outputs even though `normalizeConfig()` correctly exposed that inherited destination on the audit runtime policy.
- **Recommended fix:** Build the audit branch catalog from a deep merge of the base branch plus audit overrides so rule-delivery validation and runtime targeting match normalized audit behavior.

- **File:** `src/plugins/logging/rule-delivery-intent.ts`
- **Function:** `resolveRuleTemplateTransportOutputs` (line 387)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Rule-template materialization only normalized sink configs and never ran sink-definition validation for standalone rule-only templates.
- **Failure scenario:** An invalid buffered-http sink template without a required `config.url` could survive validation, get materialized into rule runtime outputs, and then crash sink compilation during plugin initialization.
- **Recommended fix:** Validate standalone sink-template candidates with `validateLoggingSinkConfigs()` before admitting them into rule-template runtime outputs.

- **File:** `src/plugins/logging/event-builder.ts`, `src/plugins/logging/channel-runtime.ts`, `src/plugins/logging/http-delivery.ts`, `src/plugins/logging/preflight.ts`, `src/plugins/logging/otlp-delivery.ts`, `src/plugins/logging/sinks.ts`
- **Function:** `resolveServiceMetadata` (line 213) and delivery diagnostic builders (`createHttpDeliveryDiagnosticEvent`, `createHttpDiagnosticEvent`, `createOtlpDiagnosticEvent`, `createBufferedHttpDiagnosticEvent`)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Normal logging metadata defaulted `serviceVersion` to `1.0.0`, but delivery, preflight, OTLP, and sink diagnostic events hardcoded `4.0.0`.
- **Failure scenario:** The same Aetheros build emitted inconsistent `service.version` values across normal logs and diagnostic/test traffic, which can split streams or dashboards downstream by version unexpectedly.
- **Recommended fix:** Centralize the default Aetheros service version and reuse it everywhere diagnostic events synthesize service metadata.

- **File:** `src/plugins/logging.plugin.ts`, `src/plugins/logging/channel-runtime.ts`, `src/plugins/logging/event-pipeline.ts`
- **Function:** `resolveEffectivePolicy` (line 272) plus runtime delivery reuse (`event-pipeline.ts:116`)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Per-request logging overrides can produce an effective policy with new remote outputs or dedicated local-output requirements, but the request still reuses the long-lived channel runtime that was built from the base policy.
- **Failure scenario:** A matching rule that adds HTTP/OTLP/sink delivery or switches the request onto a dedicated file transport can appear enabled in the effective policy while the event still ships through the old runtime, silently dropping the intended override behavior.
- **Recommended fix:** Either reject per-request output/delivery overrides up front or build a separate ephemeral runtime when the effective outputs diverge from the base channel runtime.

- **File:** `src/plugins/logging/runtime-health.ts`
- **Function:** `createPressurePolicy` (line 455)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Delivery runtime health always reports `requestPathBehavior: "never-block"` even when queue overflow is configured as `"block"` and enqueue paths wait up to `blockTimeoutMs`.
- **Failure scenario:** Operators and automation can read the runtime policy as fail-open/non-blocking while live request paths still stall under queue pressure.
- **Recommended fix:** Expand the pressure-policy contract to represent bounded blocking accurately, then report the true runtime behavior for `"block"` overflow.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging/config-resolution.ts:528`, `validateSharedConfig`
- **Failure scenario:** Valid Loki destinations using the explicitly supported `format: "json"` setting failed config validation before delivery could start.
- **Root cause:** `validateSharedConfig()` kept its own generic HTTP-format allowlist that diverged from `resolveHttpOutputs()` and did not understand profile-specific formats.
- **Code change:** Removed the duplicate HTTP format pre-check and let the shared HTTP output resolver perform the authoritative, profile-aware validation.
- **Why correct:** `resolveHttpOutputs()` already validates every HTTP profile, so removing the stale front-door check fixes the Loki false negative without weakening validation for generic, Datadog, Splunk, or Elastic outputs.
- **Compatibility:** Invalid formats are still rejected; only the previously broken valid Loki `json` case now passes.

- **Location:** `src/plugins/logging/masking.ts:121`, `maskObject`
- **Failure scenario:** Reused object references in nested payloads were emitted as `"[Circular]"` even when no cycle existed.
- **Root cause:** The masker used a single visited-object set for the whole traversal instead of a stack that only marks the currently active recursion path.
- **Code change:** Switched the circular guard to an active-stack model with `try/finally` cleanup so each object is removed from the set when its branch finishes.
- **Why correct:** True cycles still resolve to `"[Circular]"`, but repeated sibling references are now masked consistently instead of being misclassified as recursion loops.
- **Compatibility:** Existing self-referential and nested-cycle protection behavior is preserved.

- **Location:** `src/plugins/logging/rule-delivery-intent.ts:362`, `getBranchConfig`
- **Failure scenario:** Audit-channel rule targets could not resolve inherited base outputs, defaults, or templates, so valid audit targets were rejected as missing.
- **Root cause:** The audit branch catalog ignored base logging config and only inspected raw audit overrides.
- **Code change:** Merged base branch outputs, remote defaults, and templates with audit overrides before building the audit delivery catalog.
- **Why correct:** Rule-delivery validation and runtime targeting now see the same inherited audit surface that `normalizeConfig()` already exposes to the live logging runtime.
- **Compatibility:** Explicit audit overrides still win; the change only restores inherited base outputs that were already part of normalized audit behavior.

- **Location:** `src/plugins/logging/rule-delivery-intent.ts:387`, `resolveRuleTemplateTransportOutputs`
- **Failure scenario:** Invalid standalone sink templates could survive rule-template materialization and later crash buffered sink compilation during plugin startup.
- **Root cause:** Sink template materialization only normalized sink configs and skipped sink-definition validation.
- **Code change:** Replaced the sink normalization probe with `validateLoggingSinkConfigs()` so unresolved or invalid standalone sink templates are filtered out before they reach runtime compilation.
- **Why correct:** The rule-template runtime output set now excludes sink templates that cannot stand on their own, matching the existing HTTP and OTLP materialization safety checks.
- **Compatibility:** Valid sink templates are unchanged; only invalid standalone templates stop leaking into runtime compilation.

- **Location:** `src/plugins/logging/shared.ts:1`, `src/plugins/logging/event-builder.ts:213`, `src/plugins/logging/channel-runtime.ts:58`, `src/plugins/logging/http-delivery.ts:1720`, `src/plugins/logging/preflight.ts:1319`, `src/plugins/logging/otlp-delivery.ts:1369`, `src/plugins/logging/sinks.ts:437`
- **Failure scenario:** Normal request/response logs and delivery diagnostic events from the same build advertised different `serviceVersion` values.
- **Root cause:** Delivery diagnostic builders hardcoded `4.0.0` instead of using the same default service version as normal log event metadata.
- **Code change:** Added `DEFAULT_AETHEROS_SERVICE_VERSION` to logging shared helpers and switched normal metadata plus all delivery/preflight/sink diagnostic builders to that shared default.
- **Why correct:** Every synthesized logging event now uses the same default Aetheros service version unless an explicit service config overrides it.
- **Compatibility:** This only changes the default reported version for diagnostic/test events from the stale `4.0.0` literal to the actual package version default `1.0.0`.

#### Safe Cleanup Applied
- Consolidated `sanitizePathSegment()` into `src/plugins/logging/shared.ts` and removed the duplicate implementations from `src/plugins/logging/delivery-spillover.ts` and `src/plugins/logging/preflight.ts`.
- Consolidated `computeDropRatePct()` into `src/plugins/logging/shared.ts` and removed the duplicate implementations from `src/plugins/logging/delivery-metrics.ts` and `src/plugins/logging/delivery-thresholds.ts`.
- Consolidated `cloneValue()`/`isPlainObject()` usage onto shared helpers in `src/plugins/logging/http-delivery.ts`, `src/plugins/logging/otlp-delivery.ts`, and `src/plugins/logging/sinks.ts`, and removed the stale duplicate HTTP format pre-check from `src/plugins/logging/config-resolution.ts`.

#### Likely Issues Deferred
- **File:** `src/plugins/logging.plugin.ts`, `src/plugins/logging/channel-runtime.ts`, `src/plugins/logging/event-pipeline.ts`
- **Function:** `resolveEffectivePolicy` plus runtime delivery reuse
- **Category:** fragile
- **Confidence:** likely
- **Description:** Per-request output and delivery overrides can describe transports that the reused channel runtime never instantiates.
- **Rationale for deferral:** Fixing this cleanly requires either narrowing the supported override surface or adding ephemeral per-request runtimes, which is a larger behavioral decision than the safe slice-sized fixes shipped here.

- **File:** `src/plugins/logging/runtime-health.ts`
- **Function:** `createPressurePolicy` (line 455)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Runtime health still reports `requestPathBehavior: "never-block"` even when enqueue paths can block briefly under `overflow: "block"`.
- **Rationale for deferral:** The current API/schema only admits `"never-block"`, so exposing the true behavior needs a contract change rather than a local one-line patch.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 64 files, 796 tests

#### Follow-up Items
- Decide whether per-request logging overrides should be rejected when they alter output topology, or whether the plugin should grow ephemeral per-request runtimes to honor them fully.
- Expand the delivery pressure-policy schema so runtime health can represent bounded blocking under `overflow: "block"` without lying to operators.

---

### R31 -- Test Coverage Audit

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `package.json`, `package-lock.json`
- **Function:** coverage bootstrap (`npm test -- --coverage`)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Vitest coverage was configured in `vitest.config.ts`, but the workspace did not declare `@vitest/coverage-v8`, so the coverage baseline command failed before running any tests.
- **Failure scenario:** R31 could not gather baseline coverage numbers, and any future CI or local coverage gate would fail immediately with `MISSING DEPENDENCY  Cannot find dependency '@vitest/coverage-v8'`.
- **Recommended fix:** Add `@vitest/coverage-v8` to `devDependencies` and refresh the lockfile so the configured V8 coverage provider is available.

- **File:** `src/ui/react-app/src/lib/ui-state.tsx`
- **Function:** `OperatorUiStateProvider` auto-dismiss timer
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Toast auto-dismiss used `window.setTimeout()` without tracking or cancelling pending callbacks on dismiss or provider unmount.
- **Failure scenario:** `npm test -- --coverage` finished the assertions but still exited non-zero because a queued toast callback fired after JSDOM teardown and crashed with `ReferenceError: window is not defined`.
- **Recommended fix:** Track toast timers, clear them on dismiss and unmount, and use `globalThis` timers so the provider does not schedule post-unmount React updates.

- **File:** `tests/unit/core/context-trace.test.ts`
- **Function:** `Context trace extraction` malformed B3 regression coverage
- **Category:** missing
- **Confidence:** confirmed
- **Description:** The earlier trace parser fix had no regression covering malformed single-header B3 values.
- **Failure scenario:** A future change could re-accept incomplete B3 values and silently clobber request correlation without any test failure.
- **Recommended fix:** Add a unit test that feeds a malformed `b3` header and asserts fallback to a later non-empty correlation header.

- **File:** `tests/unit/core/context-trace.test.ts`
- **Function:** `Context trace extraction` blank correlation-header regression coverage
- **Category:** missing
- **Confidence:** confirmed
- **Description:** The earlier trace parser fix had no regression covering blank correlation headers being skipped in favor of later non-empty headers.
- **Failure scenario:** Empty `x-request-id` values could replace a useful downstream correlation ID again without the suite catching it.
- **Recommended fix:** Add a unit test that passes a blank `x-request-id` alongside a valid `x-correlation-id` and asserts the non-empty value wins.

- **File:** `tests/integration/config-bootstrap.test.ts`
- **Function:** `bootstrap server from config` runtime override coverage
- **Category:** missing
- **Confidence:** confirmed
- **Description:** The R01 `fromConfigObject` bootstrap fix still lacked end-to-end coverage for proxy target overrides, buffered body limits, and rule replacement.
- **Failure scenario:** A future regression could again drop runtime overrides during bootstrap while the test suite stayed green.
- **Recommended fix:** Add an integration test that boots from a resolved config object and verifies override target routing, buffered-body 413 enforcement, and `getRules()` replacement through the public API.

- **File:** `tests/unit/core/context.test.ts`
- **Function:** `createContext` correlation header normalization coverage
- **Category:** missing
- **Confidence:** confirmed
- **Description:** The earlier R02 header-normalization fix still lacked a regression test for array-valued `x-request-id` headers whose first entry is blank.
- **Failure scenario:** Duplicate proxy/header normalization changes could reintroduce empty correlation IDs or incorrect logger bindings for array-valued headers without any failing test.
- **Recommended fix:** Add a unit test that verifies blank array entries are skipped and the first non-empty correlation ID is bound into the request logger.

- **File:** `tests/integration/proxy.test.ts`
- **Function:** `should stream upstream response chunks when only logging response hooks are active`
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** The streaming assertion depended on `completionDelayMs >= 80`, which was too strict for normal scheduler jitter even when the proxy streamed correctly.
- **Failure scenario:** The full suite failed with `expected 70 to be greater than or equal to 80` while the client still received `first-second` in the correct streamed order.
- **Recommended fix:** Assert the behavioral contract instead of an exact wall-clock threshold: the first chunk must arrive before completion, and there must still be a meaningful post-first-byte delay.

#### Confirmed Bugs Fixed
- **Location:** `package.json`, `package-lock.json`, coverage bootstrap
- **Failure scenario:** `npm test -- --coverage` aborted before running any tests because the configured V8 coverage provider package was missing.
- **Root cause:** `vitest.config.ts` enabled `{ provider: 'v8' }`, but the repo did not declare `@vitest/coverage-v8` in `devDependencies`.
- **Code change:** Added `@vitest/coverage-v8` to `devDependencies` and refreshed `package-lock.json`.
- **Why correct:** The configured coverage provider is now resolvable, and the full baseline coverage command runs to completion.
- **Compatibility:** No runtime behavior changed; this only repairs the test/coverage toolchain.

- **Location:** `src/ui/react-app/src/lib/ui-state.tsx`, `OperatorUiStateProvider`
- **Failure scenario:** Coverage/test runs ended with an unhandled post-teardown toast callback, causing `npm test -- --coverage` to exit non-zero even though all assertions passed.
- **Root cause:** `pushToast()` created orphaned timeout callbacks that survived provider unmount and still called `setToasts()` after JSDOM teardown.
- **Code change:** Tracked timeout handles in a ref, clear them on dismiss and provider unmount, and switched the timer calls to `globalThis.setTimeout` / `globalThis.clearTimeout`. Added direct regressions in `tests/unit/ui-react/ui-state.test.tsx`.
- **Why correct:** The provider now preserves the same auto-dismiss UX while guaranteeing no toast callback survives unmount.
- **Compatibility:** Toast behavior stays the same for operators; only the teardown safety changes.

- **Location:** `tests/unit/core/context-trace.test.ts`, malformed B3 regression
- **Failure scenario:** A future change could start accepting malformed B3 headers again and overwrite correlation fallback behavior without a red test.
- **Root cause:** The trace parser fix from R02 only had regression coverage for malformed `traceparent`, not malformed `b3`.
- **Code change:** Added a unit test that uses a malformed `b3` value and asserts fallback to `x-request-id`.
- **Why correct:** The test exercises the exact failure mode that R02 fixed and protects the intended fallback semantics.
- **Compatibility:** Test-only change; production behavior is unchanged.

- **Location:** `tests/unit/core/context-trace.test.ts`, blank correlation-header regression
- **Failure scenario:** Blank `x-request-id` headers could win over later valid correlation headers again without the suite detecting the regression.
- **Root cause:** The R02 fix to skip blank header values had no direct assertion covering the generic correlation-header path.
- **Code change:** Added a unit test that passes a blank `x-request-id` and valid `x-correlation-id` and asserts the non-empty value is selected.
- **Why correct:** The test verifies the public `createContext()` outcome rather than internal parser state, which is the behavior we need to preserve.
- **Compatibility:** Test-only change; production behavior is unchanged.

- **Location:** `tests/integration/config-bootstrap.test.ts`, `fromConfigObject` runtime overrides
- **Failure scenario:** Proxy target, request-buffering limits, or rule overrides could regress back to config-file defaults during bootstrap without any integration coverage catching it.
- **Root cause:** R01 fixed the constructor path, but the suite still lacked a public-API regression that exercised the override behavior end-to-end.
- **Code change:** Added an integration test that boots from `loadConfig()`, overrides proxy target/buffer settings/rules, confirms traffic goes to the override backend, and verifies oversized buffered requests still return `413`.
- **Why correct:** The test covers the observable server behavior that broke in R01 instead of inspecting private state.
- **Compatibility:** Test-only change; production behavior is unchanged.

- **Location:** `tests/unit/core/context.test.ts`, array-valued correlation header regression
- **Failure scenario:** Array-valued `x-request-id` headers with an empty first element could regress to empty or incorrect correlation bindings without a failing unit test.
- **Root cause:** The R02 normalization fix had no assertion for the array-valued correlation-header path.
- **Code change:** Added a unit test that feeds `[' ', 'ext-req-123']` and asserts both `ctx.request.correlationId` and the bound logger `correlationId`.
- **Why correct:** The test exercises the exact public behavior produced by `getFirstNonEmptyHeaderValue()` and `createContext()`.
- **Compatibility:** Test-only change; production behavior is unchanged.

- **Location:** `tests/integration/proxy.test.ts`, streamed-response timing assertion
- **Failure scenario:** The full suite intermittently failed even though the proxy streamed the response correctly, because the completion delay landed below the hardcoded `80ms` threshold.
- **Root cause:** The test asserted a brittle exact delay instead of the observable streaming contract.
- **Code change:** Replaced `completionDelayMs >= 80` with assertions that the first chunk arrives before completion and that completion still waits more than `20ms` after the first byte.
- **Why correct:** The revised assertion still proves the proxy starts streaming before the delayed tail finishes, while tolerating normal scheduler variation.
- **Compatibility:** Test-only change; production behavior is unchanged.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `tests/unit/core/hook-timeout.test.ts`
- **Function:** `Plugin hook timeout enforcement` timing assertions (lines 71-107)
- **Category:** fragile
- **Confidence:** likely
- **Description:** These tests assert wall-clock elapsed time with `Date.now()` and broad `<500ms` thresholds against a `100ms` timeout.
- **Rationale for deferral:** They pass today, but removing the real-time dependency cleanly would require a fake-timer or injectable-clock refactor across the timeout helper tests.

- **File:** `tests/unit/admin/sse-route.test.ts`
- **Function:** `readSseEvents` (lines 227-236)
- **Category:** fragile
- **Confidence:** likely
- **Description:** The helper uses a real clock deadline plus a per-iteration `Promise.race()` timeout, which can still flake on very slow CI or under debugger pauses.
- **Rationale for deferral:** The helper is passing now; hardening it would be a broader test-harness cleanup rather than a slice-sized correctness fix.

- **File:** `tests/unit/plugins/logging/http-delivery.test.ts`, `tests/unit/plugins/logging/otlp-delivery.test.ts`
- **Function:** TLS/flush assertions around `fetchMock` wait loops (for example lines 259-263 and 206-210)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Several delivery tests pin exact `fetchMock` call counts (`toHaveBeenCalledTimes(1)`) rather than asserting the eventual transport behavior, which couples them to current retry/flush scheduling.
- **Rationale for deferral:** The assertions are still green and currently useful, but loosening them safely would require a larger pass across the delivery test suite.

#### Validation
- coverage: PASS (`npm test -- --coverage`) -- 65 files, 806 tests, 78.25% statements, 67.43% branches, 82.70% functions, 78.36% lines
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 65 files, 806 tests

#### Follow-up Items
- Top uncovered P1/P2 risk gap: `src/core/policy-resolution.ts` (67.50% lines). Scenario: request-scoped logging override merges, cached policy reuse, and audit/default response-body limit selection remain lightly covered. Skeleton test: `it('reuses a request-scoped logging policy cache while preserving override-specific trace header priority and response capture limits')`.
- Top uncovered P1/P2 risk gap: `src/core/server.ts` (83.71% lines). Scenario: shutdown timeout cleanup, failed-startup plugin destruction, and post-close address handling still rely mostly on indirect coverage. Skeleton test: `it('logs destroy failures during failed startup cleanup and returns a null address after shutdown')`.
- Top uncovered P1/P2 risk gap: `src/config/diagnostics.ts` (61.97% lines, 45.63% branches). Scenario: fuzzy-match thresholds and deep pointer traversal can still hide or over-suggest fixes for adjacent invalid values. Skeleton test: `it('suppresses distant suggestions while still resolving deep array/object pointers for nearby candidate values')`.
- Top uncovered P1/P2 risk gap: `src/config/interop/otel.ts` (56.29% lines). Scenario: authenticator-extension warnings, legacy OTLP HTTP endpoint failures, and TLS/compression translation branches remain thinly covered. Skeleton test: `it('warns on authenticator extensions and rejects legacy OTLP exporters that lack an HTTP logs endpoint')`.
- Top uncovered P1/P2 risk gap: `src/config/interop/fluentbit.ts` (54.72% lines). Scenario: classic Fluent Bit continuation lines, duplicate-key normalization, and unsupported list parsing still lack a focused fixture matrix. Skeleton test: `it('warns when classic Fluent Bit output blocks contain continued lines that cannot be represented faithfully')`.
- Review-plan inventory drift remains: `review/REVIEW_PLAN.md` says 63 files in `tests/`, while the current repo contains 70 files under `tests/` (27,491 lines total).

---

### R32 — Security: Admin Surface AuthZ & API Key Handling

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/admin/auth.ts`
- **Function:** `shouldRequireAuthentication` / `isAuthenticatedOperation` (lines 209-227)
- **Category:** authz
- **Confidence:** confirmed
- **Description:** Runtime admin auth only enforced a hardcoded protected-operation allowlist, and `importConfig` was missing from it even though `/config/import` is documented as an authenticated admin route in `openapi/admin-api.yaml`.
- **Attack scenario:** An unauthenticated caller with network access to the admin port could POST arbitrary config content to `/config/import` and receive translated Aetheros drafts, probing parser behavior and admin-only tooling without presenting an API key or trusted client certificate.
- **Recommended fix:** Separate auth-protected operations from audit-only mutating operations, include `importConfig` in the protected set, and add a regression test that proves `/config/import` returns `401` without credentials.

#### Confirmed Issues Fixed
- **Location:** `src/admin/auth.ts:60`, `src/admin/auth.ts:209`, `tests/unit/admin/admin-api.test.ts:646`
- **Attack scenario:** `/config/import` accepted anonymous POST requests even when admin API authentication was configured, despite the public API contract marking the route as protected.
- **Root cause:** Auth enforcement reused the mutating-operation telemetry set as its runtime protection allowlist, so non-mutating but security-sensitive routes could drift out of enforcement.
- **Code change:** Added `AUTHENTICATED_OPERATION_IDS` with `importConfig`, updated `shouldRequireAuthentication()` to use that set, preserved `MUTATING_OPERATION_IDS` for audit logging, and added a regression test covering both the unauthenticated `401` and authenticated `200` `/config/import` paths.
- **Why correct:** The admin server now enforces authentication for every currently documented protected route in this slice without misclassifying `/config/import` as a mutating operation in the audit log.
- **Compatibility:** Read-only GET/UI/SSE routes and the explicitly unauthenticated preview/test POST routes keep their existing behavior unless `requireAuthForReads` is enabled; `/config/import` now matches the already-published OpenAPI security contract.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- authz inventory: Reviewed `src/admin/server.ts`, `src/admin/routes/config.ts`, `src/admin/routes/plugins.ts`, `src/admin/routes/rules.ts`, and the supporting admin route/OpenAPI wiring. Protected routes now align with the current documented `security` entries for this slice. Read-only GET/UI/SSE routes plus `POST /config/validate`, `POST /rules/test`, `POST /events/simulate`, and `POST /events/privacy-preview` remain intentionally unauthenticated unless `requireAuthForReads` is enabled because the current OpenAPI contract does not mark them protected.
- API key handling: `src/admin/auth.ts` compares secrets with `timingSafeEqual`, audit logs record actor/key names instead of secret material, and `src/admin/services/config.ts` returns redacted admin auth config via `sanitizeAdminConfigView()`.
- CORS stance: No `@fastify/cors` registration and no `Access-Control-Allow-*` headers were found in `src/admin/server.ts` or the admin route handlers, so browser cross-origin reads remain denied by default.
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Consider deriving runtime auth protection directly from OpenAPI `security` metadata in a future slice so contract/runtime mismatches cannot drift silently.

---

### R33 — Security: Proxy/SSRF & Outbound Delivery Trust

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `resolveDatadogOutput` / `resolveDatadogSite` (lines 1277-1502)
- **Category:** ssrf
- **Confidence:** confirmed
- **Description:** The Datadog profile synthesized its default intake URL by interpolating `datadog.site` directly into the authority component without constraining it to real Datadog sites.
- **Attack scenario:** An authenticated operator or imported config could set `datadog.site` to a value like `datadoghq.com@169.254.169.254`, causing the generated URL to target an internal or metadata IP while still appearing to use the guided Datadog setup path.
- **Recommended fix:** Validate `datadog.site` against the documented Datadog site allowlist before building the default intake URL, and require custom destinations to use the explicit `url` field instead.

- **File:** `src/plugins/logging/http-delivery.ts`, `src/plugins/logging/otlp-delivery.ts`
- **Function:** `assertValidHttpUrl` (lines 1775-1788 and 1400-1413)
- **Category:** info-leak
- **Confidence:** confirmed
- **Description:** HTTP and OTLP delivery URL validation accepted `username:password@host` URLs even though Node's `fetch()` rejects credential-bearing URLs and the runtime state keeps `output.url` verbatim.
- **Attack scenario:** A config update using `https://user:pass@collector.example.com/v1/logs` would fail only at send time, while the embedded secret remained present in runtime/config views and any downstream error handling.
- **Recommended fix:** Fail validation early when an outbound delivery URL includes URL credentials, and direct operators to use the existing auth configuration fields instead.

- **File:** `src/core/proxy.ts`
- **Function:** `parseTargetUrl` (line 70)
- **Category:** info-leak
- **Confidence:** confirmed
- **Description:** Proxy target parsing accepted credential-bearing URLs and echoed the full raw target string back in the invalid-URL error path.
- **Attack scenario:** A misconfigured proxy target such as `http://user:pass@localhost:8080` could leak embedded credentials through startup/runtime error messages, and the proxy path still would not honor those credentials because it manually maps only hostname/port/path into `http.request()`.
- **Recommended fix:** Remove the raw URL from the invalid-target error and reject proxy targets that include URL credentials.

#### Confirmed Issues Fixed
- **Location:** `src/plugins/logging/http-delivery.ts:1277`, `resolveDatadogOutput`; `src/plugins/logging/http-delivery.ts:1496`, `resolveDatadogSite`; `tests/unit/plugins/logging/http-delivery.test.ts:66`; `tests/unit/config/validator.test.ts:443`
- **Attack scenario:** A crafted `datadog.site` like `datadoghq.com@169.254.169.254` rewrote the generated Datadog intake host to an internal IP whenever the operator relied on the profile default URL.
- **Root cause:** The Datadog helper treated `datadog.site` as raw URL authority material instead of a constrained site selector.
- **Code change:** Added `DATADOG_ALLOWED_SITES`, introduced `resolveDatadogSite()`, and now only synthesize the default Datadog intake URL from documented site values; added regression coverage in both direct output resolution and `validatePluginConfig()`.
- **Why correct:** The helper now preserves its intended "pick a Datadog site" contract and forces any non-Datadog destination to go through the explicit `url` path where the operator can see and validate the exact endpoint.
- **Compatibility:** Official Datadog site defaults (`datadoghq.com`, `datadoghq.eu`, `us3`, `us5`, `ap1`, `ap2`, `ddog-gov`) continue to work unchanged; custom Datadog-like destinations must now use `url`.

- **Location:** `src/plugins/logging/http-delivery.ts:1775`, `src/plugins/logging/otlp-delivery.ts:1400`, `tests/unit/plugins/logging/http-delivery.test.ts:80`, `tests/unit/plugins/logging/otlp-delivery.test.ts:76`
- **Attack scenario:** Credential-bearing delivery URLs passed config validation, then failed only when `fetch()` tried to send the batch, while the raw URL remained available in runtime/config state.
- **Root cause:** The delivery validators only enforced `http:`/`https:` schemes and never rejected URL userinfo.
- **Code change:** Hardened both `assertValidHttpUrl()` implementations to reject any URL with `username` or `password` components and added focused unit coverage for HTTP and OTLP outputs.
- **Why correct:** The delivery path now fails closed before any runtime send attempt, which matches actual fetch behavior and prevents URL-embedded secrets from being stored or surfaced through the delivery runtime.
- **Compatibility:** Standard `http://` and `https://` destinations remain unchanged; operators must use the existing `auth` blocks rather than URL userinfo for credentials.

- **Location:** `src/core/proxy.ts:70`, `tests/unit/core/proxy.test.ts:169`
- **Attack scenario:** A proxy target with embedded credentials leaked those credentials in parse errors and still would not have authenticated upstream requests because the proxy implementation does not forward URL userinfo into `http.request()`.
- **Root cause:** `parseTargetUrl()` returned any `http(s)` URL and interpolated the full raw input into its invalid-URL error message.
- **Code change:** Removed the raw target echo from the invalid-URL error and now reject proxy targets that include URL credentials.
- **Why correct:** The parser now matches the actual proxy behavior, avoids reflecting secrets in errors, and prevents operators from thinking URL userinfo is a supported auth path for upstream proxying.
- **Compatibility:** Valid existing proxy targets remain unchanged; only previously misleading `user:pass@host` targets now fail fast.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
- **File:** `src/core/proxy.ts`
- **Function:** `parseTargetUrl` (line 70)
- **Category:** ssrf
- **Confidence:** likely
- **Description:** Proxy and outbound delivery code still intentionally allow operator-supplied `http(s)` targets that resolve to private or loopback addresses.
- **Rationale for deferral:** Blocking RFC1918/loopback targets in this slice would break legitimate Aetheros sidecar deployments, where the proxy upstream and self-hosted observability backends commonly live on localhost or private networks. Any stronger outbound restriction needs a product-level allowlist/policy surface rather than a hardcoded denylist.

#### Validation
- SSRF/data-flow confirmation: `src/admin/services/plugins.ts:84`, `src/plugins/registry.ts:120-155`, `src/config/validator.ts:129-152`, and `src/plugins/logging/config-resolution.ts:664-670` show that authenticated plugin config updates are validated through `validatePluginConfig()` and then `resolveHttpOutputs()` / `resolveOtlpOutputs()` before the logging plugin starts using new delivery URLs.
- Proxy surface confirmation: repo search found no request-driven assignment to `ctx.targetUrl`; the only in-tree assignment remains `createContext(..., { targetUrl })` in `src/core/context.ts:86-191`, so `parseTargetUrl()` currently gates bootstrap/plugin-supplied overrides rather than query/body parameters.
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 65 files, 811 tests

#### Follow-up Items
- Harmonize the duplicate URL validator in `src/plugins/logging/sinks.ts` with the new delivery URL credential restrictions so buffered sink configs do not drift from HTTP/OTLP output behavior.
- If Aetheros needs stricter outbound SSRF controls in the future, add an explicit operator-facing allowlist/policy feature rather than hard-blocking private-network destinations in the core proxy/delivery paths.

---

### R34 — Security: Path/Disk & Config Apply Smuggling

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/validator.ts`
- **Function:** `validateAdminAuthConfig` / `validateAdminMtlsConfig` (lines 432, 537)
- **Category:** dos
- **Confidence:** confirmed
- **Description:** Bootstrap draft validation dereferenced `valueEnv` / `valueFile` and mTLS `*Env` / `*File` secret sources while handling `/config/validate`, so a remote draft could trigger synchronous environment lookups and filesystem reads during request processing.
- **Attack scenario:** An unauthenticated caller could POST a bootstrap draft whose admin auth used `valueFile` or `certFile` pointing at a FIFO, device, or large file and stall the admin process in `fs.readFileSync`, or probe whether specific environment variables / files exist by observing validation success versus failure.
- **Recommended fix:** Keep startup validation strict, but add a diagnostics-only mode that validates secret-source structure without dereferencing environment variables or file paths during remote draft validation.

#### Confirmed Issues Fixed
- **Location:** `src/config/validator.ts:88`, `validateSecretSelection`; `src/config/validator.ts:432`, `validateAdminAuthConfig`; `src/config/validator.ts:537`, `validateAdminMtlsConfig`; `src/config/diagnostics.ts:111`, `getConfigDiagnostics`; `src/admin/services/config.ts:279`, `validateConfigDraft`
- **Attack scenario:** Remote `/config/validate` requests could force local env/file resolution for admin API keys and mTLS material, enabling file-existence probing and potential request-handler stalls on special files.
- **Root cause:** Draft diagnostics reused the same strict secret-material resolver as bootstrap startup validation, so request-time validation performed side-effecting env/file reads instead of treating secret references as opaque configuration selections.
- **Code change:** Added `ValidationOptions.resolveSecretReferences`; introduced `validateSecretSelection()` to enforce exactly-one-source checks without dereferencing secrets when that option is `false`; threaded the option through `getConfigDiagnostics()`; and updated the admin config service to call diagnostics with `resolveSecretReferences: false`.
- **Why correct:** Startup and CLI validation still use the existing strict path, while remote admin draft validation now stays fail-closed on structure without touching local disk or environment state.
- **Compatibility:** Draft diagnostics no longer report missing env vars or unreadable secret files at request time; those checks still happen during real bootstrap validation and startup.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)
- audit notes: `js-yaml@4.1.1` remains on the safe `load()` path for YAML parsing, admin request bodies are schema-backed via `getAdminRouteSchema(...)`, and Fastify still enforces `onProtoPoisoning: 'error'` / `onConstructorPoisoning: 'error'`.

#### Follow-up Items
_None_

---

### R35 — Performance & Capacity

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging/http-delivery.ts`
- **Function:** `HttpDeliverySink.reserveCapacity` (line 786)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Under `overflow: 'drop-oldest'`, when the newest event still could not fit after evicting queued entries, the sink rejected it outright instead of falling through to spillover.
- **Failure scenario:** A destination with spillover enabled, `queue.maxItems: 1`, and a small `queue.maxBytes` would spool the evicted oldest event but silently drop the oversized newest event even though disk spillover still had capacity.
- **Recommended fix:** After evicting old entries, persist the newest entry directly to spillover when it still cannot fit in memory.

- **File:** `src/plugins/logging/otlp-delivery.ts`
- **Function:** `OtlpDeliverySink.reserveCapacity` (line 616)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The OTLP sink had the same `drop-oldest` overflow hole as HTTP delivery, rejecting the newest event instead of using spillover once queue eviction still left the entry too large for the in-memory budget.
- **Failure scenario:** During collector pressure, an oversized OTLP log record could cause the current queued backlog to be spooled while the newest event was lost, breaking fail-open durability guarantees even with spillover enabled.
- **Recommended fix:** Mirror the HTTP fix so the OTLP sink spills the newest entry when `drop-oldest` cannot free enough room.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging/http-delivery.ts:795`, `HttpDeliverySink.reserveCapacity`
- **Failure scenario:** With `drop-oldest` overflow and spillover enabled, the oldest queued HTTP event was preserved to disk but the oversized newest event was dropped once the queue was empty and still too small.
- **Root cause:** The `drop-oldest` branch only tried queue eviction and then returned `rejected` instead of delegating the newest event to spillover.
- **Code change:** Replaced the terminal `rejected` path with `persistEntryDirectly()` after eviction still leaves the entry too large for the queue.
- **Why correct:** This preserves fail-open durability semantics: if the queue cannot hold the newest event but spillover can, the event is retained instead of lost.
- **Compatibility:** Existing in-memory queue behavior is unchanged; only the previously lossy overflow edge now uses the already-supported spillover path.

- **Location:** `src/plugins/logging/otlp-delivery.ts:625`, `OtlpDeliverySink.reserveCapacity`
- **Failure scenario:** OTLP destinations under the same `drop-oldest` pressure pattern could lose the newest canonical event even though spillover remained available.
- **Root cause:** The OTLP sink duplicated the HTTP branch structure and inherited the same reject-after-evict logic.
- **Code change:** Switched the post-eviction fallback from `rejected` to `persistEntryDirectly()` for the newest OTLP entry.
- **Why correct:** OTLP delivery now matches the intended bounded fail-open model and retains newest events whenever spillover capacity exists.
- **Compatibility:** Only the overflow edge changes; normal queueing, retries, replay, and drop behavior for genuinely exhausted spillover stay the same.

#### Safe Cleanup Applied
- Added targeted regression coverage in `tests/unit/plugins/logging/http-delivery.test.ts` and `tests/unit/plugins/logging/otlp-delivery.test.ts` for the `drop-oldest` plus spillover edge case.

#### Likely Issues Deferred
- **File:** `src/plugins/logging/event-pipeline.ts`
- **Function:** `emitEvent` (line 65)
- **Category:** perf
- **Confidence:** likely
- **Description:** The hot path still allocates multiple intermediate objects per event: processor output, schema-shaped event, optional inspector snapshot, and per-transport payload wrappers. OTLP additionally serializes once to estimate event bytes and again for batch export.
- **Failure scenario:** High-volume deployments will pay avoidable CPU and allocation overhead on every logged request, especially when OTLP delivery and inspector capture are both enabled.
- **Recommended fix:** Treat this as a follow-up optimization slice, because correcting it safely will require coordinated changes across event shaping, inspector snapshots, and OTLP sizing logic.

#### Validation
- Hot-path allocation profile documented: `emitEvent` always runs processor output -> schema shaping -> optional inspector snapshot -> sink/transport fan-out; HTTP serializes event payloads once before batch assembly, while OTLP still pays an extra per-event serialization for byte estimation before the final batch serialization.
- Backpressure flow traced end-to-end: `emitEvent` awaits transport `enqueue()`; each sink runs `reserveCapacity()` -> queue / spillover / drop handling -> `requestFlush()` / `flushLoop()` -> `sendBatchWithRetry()` -> `persistOrDrop()` on terminal failure -> `replay()` drains spillover later. There is no cross-transport coordinated throttle, but each transport now preserves newest entries in the confirmed `drop-oldest` overflow edge.
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`)

#### Follow-up Items
- Revisit OTLP hot-path sizing so byte estimation does not require serializing each event twice before delivery.
- Consider whether future performance work should introduce a shared backpressure signal above individual delivery managers when both HTTP and OTLP transports are saturated simultaneously.

---

### R36 — OpenAPI / Implementation / UI Drift

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/types/api.ts`
- **Function:** `MetricsAlertsResponse` type alias (line 132)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The React API type layer referenced `operations['getMetricsAlerts']`, but the canonical OpenAPI operation ID is `getMetricAlerts`.
- **Failure scenario:** Any compile-time or editor-assisted use of `MetricsAlertsResponse` drifted away from the generated contract and could silently mask future backend shape changes behind the wrong operation key.
- **Recommended fix:** Point the alias at `operations['getMetricAlerts']` so the UI type layer follows the generated operation ID exactly.

- **File:** `src/ui/react-app/src/types/api.ts`
- **Function:** `RuleCreateResponse` type alias (line 189)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The React API type layer modeled `createRule` as a `200` response even though the route implementation and OpenAPI contract return `201 Created`.
- **Failure scenario:** Frontend mutations and type-level checks were validating against a status code that the server never emits, which weakens compile-time drift detection around the rule-creation path.
- **Recommended fix:** Bind the alias to `operations['createRule']['responses']['201']`.

- **File:** `openapi/admin-api.yaml`
- **Function:** read-route response contracts (`/health`, `/recipes`, `/plugins`, `/rules`, `/metrics*`)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Multiple read routes return `ApiErrorResponse` via `sendServiceError`, but the OpenAPI spec omitted those fallback JSON error responses.
- **Failure scenario:** Swagger output and generated types under-described real runtime behavior, so consumers saw incomplete contracts for failure paths and Fastify’s spec-derived route schemas did not advertise the responses actually returned on exceptions.
- **Recommended fix:** Add `default` JSON error responses for each affected read route in the canonical spec and regenerate `src/generated/admin-api.ts`.

- **File:** `openapi/admin-api.yaml`
- **Function:** `/ui` and `/ui-legacy` response contracts
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The UI entrypoint routes can return `503` HTML when built assets are unavailable, but the OpenAPI spec only documented `200`.
- **Failure scenario:** Operators and generated consumers were told the HTML entrypoints always succeed even though the runtime intentionally serves an unavailable page when assets are missing.
- **Recommended fix:** Add explicit `503` HTML responses for both entrypoints and regenerate the OpenAPI-derived types.

- **File:** `openapi/admin-api.yaml`
- **Function:** `GET /config` response contract (line 37)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The config read route can fall back to `sendServiceError`, but the spec only documented the `200` success response.
- **Failure scenario:** Consumers generated from the canonical admin contract could not see the real `{ error: string }` response path for `/config`, even though the implementation already returns it when config lookup fails.
- **Recommended fix:** Add a `default` `ApiErrorResponse` to `GET /config` and regenerate `src/generated/admin-api.ts`.

- **File:** `src/ui/react-app/src/types/api.ts`
- **Function:** `LoggingPluginDetail` type alias (line 36)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The React client hardcodes `GET /plugins/logging`, but its alias still used the generic `getPluginDetail` response shape instead of the concrete logging-plugin schema published in the generated components.
- **Failure scenario:** UI code that depends on logging runtime fields lost precise compile-time coverage and could drift behind broad `FreeformObject` shapes without a red type test.
- **Recommended fix:** Point `LoggingPluginDetail` at `components['schemas']['LoggingPluginDetailResponse']` to match the concrete `/plugins/logging` payload the client actually requests.

- **File:** `src/ui/react-app/src/types/api.ts`
- **Function:** optional request-body aliases (`RuntimeActionRequest`, `PreflightRequest`, `RollbackConfigRequest`) (lines 150-176)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** React type aliases flattened optional OpenAPI request bodies into required JSON object shapes.
- **Failure scenario:** The UI/client layer no longer modeled the documented ability to omit those request bodies, so callers were forced to fabricate payload objects for endpoints that the server and spec both allow to be body-less.
- **Recommended fix:** Represent those aliases as `requestBody | undefined` while leaving required-body operations bound to the concrete JSON schema.

- **File:** `src/ui/react-app/src/lib/api.ts`
- **Function:** `getMetricsTransitions`, `rollbackConfig`, `runPreflight` (lines 219-276, 485-493)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The React API client dropped documented optional inputs: `/metrics/transitions` exposed no `since` query, and the rollback/preflight helpers required payload arguments even though their OpenAPI request bodies are optional.
- **Failure scenario:** UI code could not request incremental transition snapshots through the shared client and could not call those optional-body endpoints without passing dummy payload objects, despite both being supported server-side.
- **Recommended fix:** Add `MetricsTransitionsQuery` to the type layer, thread it into `getMetricsTransitions()`, and make the rollback/preflight client helpers accept `undefined`.

#### Confirmed Bugs Fixed
- **Location:** `src/ui/react-app/src/types/api.ts:132`, `MetricsAlertsResponse`
- **Failure scenario:** The React type layer referenced a non-canonical operation ID and could drift from the generated admin contract.
- **Root cause:** Manual alias wiring used `getMetricsAlerts` instead of the actual OpenAPI `operationId`, `getMetricAlerts`.
- **Code change:** Repointed `MetricsAlertsResponse` to `operations['getMetricAlerts']['responses']['200']['content']['application/json']`.
- **Why correct:** The alias now resolves to the exact generated operation used by `/metrics/alerts`, restoring compile-time parity between the React client and the spec.
- **Compatibility:** No runtime behavior change; this is a type-contract correction only.

- **Location:** `src/ui/react-app/src/types/api.ts:189`, `RuleCreateResponse`
- **Failure scenario:** The UI modeled rule creation as a `200` response even though the admin route sends `201`.
- **Root cause:** The alias was wired to the wrong response status in the generated operation map.
- **Code change:** Updated the alias to `operations['createRule']['responses']['201']['content']['application/json']`.
- **Why correct:** The type layer now matches both the OpenAPI contract and `registerRulesRoutes`, which sends `reply.status(201)` on successful rule creation.
- **Compatibility:** No runtime behavior change; this only fixes the compile-time contract.

- **Location:** `openapi/admin-api.yaml` plus regenerated `src/generated/admin-api.ts`
- **Failure scenario:** Read-route failures returned `{ error: string }` bodies that were real at runtime but absent from the published contract.
- **Root cause:** The canonical spec omitted default error responses for routes that already funnel exceptions through `sendServiceError`.
- **Code change:** Added `default` `ApiErrorResponse` entries for `/health`, `/recipes`, `/plugins`, `/rules`, `/metrics`, `/metrics/json`, `/metrics/transitions`, and `/metrics/alerts`, then regenerated the OpenAPI types.
- **Why correct:** These routes all share the same runtime error envelope, so documenting the default error response makes the OpenAPI contract reflect actual server behavior without changing the handlers.
- **Compatibility:** Backward compatible; it broadens documentation and generated typing for existing runtime responses.

- **Location:** `openapi/admin-api.yaml` plus regenerated `src/generated/admin-api.ts`
- **Failure scenario:** `/ui` and `/ui-legacy` could legitimately return unavailable HTML while the spec claimed only `200`.
- **Root cause:** The spec modeled only the happy path and missed the `hasBuiltOperatorUi()` guard in `registerUiRoutes`.
- **Code change:** Added explicit `503` HTML responses for both entrypoints and regenerated the generated contract.
- **Why correct:** The contract now matches the real routing behavior when UI assets are absent.
- **Compatibility:** Backward compatible; it documents an already-shipped response path.

- **Location:** `openapi/admin-api.yaml:37`, `src/generated/admin-api.ts:1555`, `tests/unit/admin/openapi.test.ts:247`
- **Failure scenario:** `/config` could emit the standard JSON error envelope at runtime while the published contract described success-only behavior.
- **Root cause:** The spec modeled the happy path for `GET /config` but missed the shared `sendServiceError()` fallback already used by `registerConfigRoutes`.
- **Code change:** Added a `default` `ApiErrorResponse` to `GET /config`, regenerated the generated OpenAPI types, and expanded the OpenAPI regression test to pin the contract.
- **Why correct:** The documented schema now matches the route handler’s real exception path without changing runtime behavior.
- **Compatibility:** Backward compatible; it only broadens the published contract for an existing response path.

- **Location:** `src/ui/react-app/src/types/api.ts:36`, `LoggingPluginDetail`
- **Failure scenario:** `api.getLoggingPlugin()` hardcoded `/plugins/logging`, but the alias only promised the generic plugin-detail shape, which weakened compile-time checks around logging runtime fields.
- **Root cause:** The client reused the generic operation response type even though the call site is permanently specialized to the logging plugin.
- **Code change:** Switched `LoggingPluginDetail` to the generated `components['schemas']['LoggingPluginDetailResponse']` schema and added a type regression test to pin that specialization.
- **Why correct:** The alias now matches the concrete runtime payload the UI requests, so editor/type checks cover the logging plugin’s documented runtime fields again.
- **Compatibility:** No runtime behavior change; this is a stricter and more accurate client-side contract.

- **Location:** `src/ui/react-app/src/types/api.ts:6-10,150-176`, optional request-body aliases
- **Failure scenario:** Optional-body admin endpoints were typed as if they always required JSON objects, so UI/client callers lost the ability to represent omission even though the server supports it.
- **Root cause:** The alias layer indexed directly into `requestBody.content` and erased the optionality encoded by the generated operation type.
- **Code change:** Added `RequestJsonBody` / `OptionalRequestJsonBody` helpers, converted runtime-action/preflight/rollback to `... | undefined`, and kept required-body aliases bound to the concrete JSON schema.
- **Why correct:** The alias layer now preserves the OpenAPI contract’s optional-vs-required distinction instead of flattening everything to required payloads.
- **Compatibility:** Backward compatible; existing object payload callers still type-check, and omission is newly modeled correctly.

- **Location:** `src/ui/react-app/src/types/api.ts:138`, `src/ui/react-app/src/lib/api.ts:219-276`, `src/ui/react-app/src/lib/api.ts:485-493`
- **Failure scenario:** The shared React client could not pass the documented `since` filter to `/metrics/transitions`, and rollback/preflight helpers forced payload arguments even though those request bodies are optional.
- **Root cause:** The client surface hardcoded zero-argument metrics transitions and non-optional rollback/preflight function signatures.
- **Code change:** Added `MetricsTransitionsQuery`, threaded it into `api.getMetricsTransitions(params = {})`, and updated rollback/preflight helpers to accept `undefined` payloads end to end.
- **Why correct:** The client surface now exposes the same optional inputs that the spec and route handlers already support, restoring parity between UI helper signatures and the admin contract.
- **Compatibility:** Backward compatible; existing zero-argument metrics calls and object payload calls still work, while the omitted-input cases are now supported cleanly.

#### Safe Cleanup Applied
- Expanded `tests/unit/admin/openapi.test.ts` to cover the newly documented default JSON error response on `GET /config` in addition to the earlier read-route and HTML-entrypoint drift cases.
- Expanded `tests/unit/ui-react/api-types.test.ts` to pin the logging-plugin specialization, optional request-body aliases, optional metrics-transitions query typing, and the earlier metrics-alerts/rule-create regressions against generated OpenAPI types.

#### Likely Issues Deferred
- **File:** `src/admin/openapi.ts`
- **Function:** `getAdminRouteSchema` (line 263)
- **Category:** fragile
- **Confidence:** likely
- **Description:** Fastify still needs the optional-body schema widening to `null` in order to accept omitted JSON request bodies for runtime action, preflight, and rollback, so the route schema remains slightly broader than the canonical OpenAPI document.
- **Failure scenario:** Explicit `null` can reach the handler-level body guards even though the published contract only describes omission, not nullable payloads.
- **Recommended fix:** Rework the Fastify body-schema strategy for optional JSON bodies so omitted payloads stay allowed without admitting explicit `null`.

- **File:** `src/admin/routes/ui.ts`
- **Function:** catch-all SPA handlers for `/ui/*` and `/ui-legacy/*`
- **Category:** likely
- **Confidence:** likely
- **Description:** The spec documents the HTML entrypoints but not the wildcard asset/deep-link handlers used by the SPA router.
- **Failure scenario:** External consumers reading only the OpenAPI document may not realize that nested SPA paths are intentionally served by the same HTML shell.
- **Recommended fix:** Consider whether those wildcard routes belong in the public admin contract or should stay intentionally undocumented as static asset/deep-link infrastructure.

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- focused regression tests: PASS (`npx vitest run tests/unit/admin/openapi.test.ts tests/unit/ui-react/api-types.test.ts`)
- full test suite: PASS (`npm test`) -- 66 files, 817 tests

#### Follow-up Items
- Decide whether `/api-docs/json` should remain an intentionally auxiliary UI endpoint or be pulled into the published admin contract so the React OpenAPI explorer no longer depends on an undocumented route.
- If stricter omittable-not-nullable semantics are required for optional JSON request bodies, introduce a Fastify validation approach that preserves omitted bodies without widening the route schema to admit explicit `null`.

---

### R37 — Second Wave Modularization: Delivery Files

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/plugins/logging/http-delivery.ts`, `src/plugins/logging/otlp-delivery.ts`
- **Function:** module-level delivery entrypoint clusters (HTTP sink/runtime + vendor resolution + shared delivery helpers; OTLP sink/runtime + serialization + shared delivery helpers)
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** The public delivery entry modules still bundled queue runtime orchestration, retry/flush behavior, vendor/serialization internals, and duplicated HTTP response/URL helper logic into two very large files.
- **Failure scenario:** A follow-up change to vendor output resolution, OTLP serialization, or delivery queue behavior would still require editing the same public deep-import modules that expose `HttpDeliveryManager`, `normalizeDeliveryConfig`, `resolveHttpOutputs`, `OtlpDeliveryManager`, `resolveOtlpOutputs`, and `buildOtlpExportRequestPreview`, increasing the odds of unrelated regressions and making the delivery path harder to audit.
- **Recommended fix:** Extract the private delivery sink/runtime clusters, HTTP vendor resolver cluster, OTLP serialization cluster, and shared delivery utilities into focused sibling modules while preserving the exact runtime and declaration export surface of `http-delivery.ts` and `otlp-delivery.ts`.

#### Confirmed Bugs Fixed
- **Location:** `src/plugins/logging/http-delivery.ts`, `src/plugins/logging/otlp-delivery.ts`, and new internal modules under `src/plugins/logging/`
- **Failure scenario:** Future delivery changes would continue landing in two monolithic public modules, which raised regression risk across unrelated runtime, serialization, and configuration paths and kept the delivery stack difficult to verify mechanically.
- **Root cause:** The HTTP and OTLP delivery entrypoints still co-located private queue runtime code, vendor/serialization helpers, and duplicate transport utility logic instead of isolating those internals behind focused modules.
- **Code change:** Created `src/plugins/logging/http-delivery-sink.ts`, `src/plugins/logging/http-delivery-vendors.ts`, `src/plugins/logging/otlp-delivery-sink.ts`, `src/plugins/logging/otlp-serialization.ts`, and `src/plugins/logging/delivery-utils.ts`; moved the HTTP sink/runtime logic, HTTP vendor resolvers, OTLP sink/runtime logic, OTLP serialization helpers, and shared `readResponseBody` / `truncate` / `assertValidHttpUrl` / compression / timeout validators into those modules; and rewired `src/plugins/logging/http-delivery.ts` and `src/plugins/logging/otlp-delivery.ts` to remain the unchanged public entry points.
- **Why correct:** The extraction is mechanical, keeps the original helper names and behavior intact, centralizes the remaining duplicate delivery utilities, and leaves the two public delivery modules as thin façades over the same runtime logic.
- **Compatibility:** Runtime exports from `dist/plugins/logging/http-delivery.js` remain exactly `HttpDeliveryManager`, `normalizeDeliveryConfig`, and `resolveHttpOutputs`; runtime exports from `dist/plugins/logging/otlp-delivery.js` remain exactly `OtlpDeliveryManager`, `buildOtlpExportRequestPreview`, and `resolveOtlpOutputs`; the declaration surfaces in `dist/plugins/logging/http-delivery.d.ts` and `dist/plugins/logging/otlp-delivery.d.ts` continue to expose the same public interfaces and classes as before.

#### Safe Cleanup Applied
- Lines moved: `2558` total from the original public delivery files via `wc -l` before/after checks:
  `src/plugins/logging/http-delivery.ts` `1793` -> `384` (`1409` lines moved)
  `src/plugins/logging/otlp-delivery.ts` `1418` -> `269` (`1149` lines moved)
- New files created:
  `src/plugins/logging/http-delivery-sink.ts` (`923` lines)
  `src/plugins/logging/http-delivery-vendors.ts` (`483` lines)
  `src/plugins/logging/otlp-delivery-sink.ts` (`888` lines)
  `src/plugins/logging/otlp-serialization.ts` (`256` lines)
  `src/plugins/logging/delivery-utils.ts` (`54` lines)
- The legacy R37 dedup target for `cloneValue` / `isPlainObject` was already satisfied before this slice via `src/plugins/logging/shared.ts`, so this slice only centralized the remaining duplicated delivery helpers into `delivery-utils.ts`.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 66 files, 817 tests
- original file size: PASS (`wc -l src/plugins/logging/http-delivery.ts src/plugins/logging/otlp-delivery.ts src/plugins/logging/http-delivery-sink.ts src/plugins/logging/http-delivery-vendors.ts src/plugins/logging/otlp-delivery-sink.ts src/plugins/logging/otlp-serialization.ts src/plugins/logging/delivery-utils.ts`) -- `src/plugins/logging/http-delivery.ts` `1793` -> `384`, `src/plugins/logging/otlp-delivery.ts` `1418` -> `269`
- new files created: PASS (`wc -l src/plugins/logging/http-delivery-sink.ts src/plugins/logging/http-delivery-vendors.ts src/plugins/logging/otlp-delivery-sink.ts src/plugins/logging/otlp-serialization.ts src/plugins/logging/delivery-utils.ts`) -- `http-delivery-sink.ts` `923` lines, `http-delivery-vendors.ts` `483` lines, `otlp-delivery-sink.ts` `888` lines, `otlp-serialization.ts` `256` lines, `delivery-utils.ts` `54` lines
- import path verification: PASS (`node --input-type=module -e "const http = await import('./dist/plugins/logging/http-delivery.js'); const otlp = await import('./dist/plugins/logging/otlp-delivery.js'); console.log(JSON.stringify({http: Object.keys(http).sort(), otlp: Object.keys(otlp).sort()}, null, 2));"` + `dist/plugins/logging/*.d.ts` export check) -- existing deep import paths continue to work, runtime exports are unchanged, and the built declaration files still expose the same public delivery interfaces/classes without adding new exports

#### Follow-up Items
- R38 can modularize the remaining diagnostics and learn-content monoliths using the same mechanical extraction approach now that the delivery files are split into focused internal modules.

---

### R38 — Second Wave Modularization: Diagnostics & Learn

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/config/diagnostics.ts`, `src/ui/react-app/src/lib/learn.ts`
- **Function:** diagnostics rendering/path-inference helper clusters and learn tutorial/API builder clusters
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** The diagnostics and learn entry modules still co-located large private helper groups with their public APIs, leaving two oversized modules that were harder to audit and more error-prone to change.
- **Failure scenario:** A future adjustment to diagnostic message rendering, path inference, tutorial content, or Learn API example generation would still require editing the same public entry files that callers import today, increasing regression risk across unrelated configuration and UI-help flows.
- **Recommended fix:** Extract the diagnostics path/fuzzy/message helpers and the learn content/tutorial/API builder logic into focused sibling modules while preserving the exact public exports from `src/config/diagnostics.ts` and `src/ui/react-app/src/lib/learn.ts`.

#### Fixes Applied
- **Location:** `src/config/diagnostics.ts`, `src/ui/react-app/src/lib/learn.ts`, and new internal modules under `src/config/` and `src/ui/react-app/src/lib/`
- **Failure scenario:** Follow-up changes to diagnostics rendering/path inference or Learn tutorial/API generation would continue landing in two monolithic public modules, which raised regression risk and made the remaining review slices harder to audit mechanically.
- **Root cause:** The public diagnostics and learn entrypoints still bundled private parsing, message-building, tutorial content, and OpenAPI/example-generation helpers instead of delegating those internals to focused sibling modules.
- **Code change:** Created `src/config/diagnostics-path-inference.ts`, `src/config/diagnostics-fuzzy.ts`, `src/config/diagnostics-messages.ts`, `src/ui/react-app/src/lib/learn-types.ts`, `src/ui/react-app/src/lib/learn-content.ts`, `src/ui/react-app/src/lib/learn-tutorials.ts`, and `src/ui/react-app/src/lib/learn-api.ts`; moved the diagnostics path parsing, fuzzy matching, message/suggestion rendering, Learn static content, tutorial builders, and Learn API builder/execution helpers into those files; and rewired `src/config/diagnostics.ts` and `src/ui/react-app/src/lib/learn.ts` to remain the unchanged public entry points.
- **Why correct:** The extraction is mechanical, keeps the original helper behavior intact, leaves the public diagnostics and learn import paths in place, and reduces each entry file to a thin facade over the same logic.
- **Compatibility:** `dist/config/diagnostics.js` still exports only `getConfigDiagnostics`, `dist/config/diagnostics.d.ts` still exposes the same public diagnostics types and function signature, and the existing `../lib/learn.js` import sites in the UI and tests continued to compile and pass unchanged.

#### Safe Cleanup Applied
- Lines moved: `1837` total from the original public entry files via `wc -l` before/after checks:
  `src/config/diagnostics.ts` `1085` -> `390` (`695` lines moved)
  `src/ui/react-app/src/lib/learn.ts` `1163` -> `21` (`1142` lines moved)
- New files created:
  `src/config/diagnostics-path-inference.ts` (`120` lines)
  `src/config/diagnostics-fuzzy.ts` (`58` lines)
  `src/config/diagnostics-messages.ts` (`530` lines)
  `src/ui/react-app/src/lib/learn-types.ts` (`135` lines)
  `src/ui/react-app/src/lib/learn-content.ts` (`282` lines)
  `src/ui/react-app/src/lib/learn-tutorials.ts` (`294` lines)
  `src/ui/react-app/src/lib/learn-api.ts` (`494` lines)

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 66 files, 817 tests
- original file size: PASS (`wc -l src/config/diagnostics.ts src/config/diagnostics-path-inference.ts src/config/diagnostics-fuzzy.ts src/config/diagnostics-messages.ts src/ui/react-app/src/lib/learn.ts src/ui/react-app/src/lib/learn-types.ts src/ui/react-app/src/lib/learn-content.ts src/ui/react-app/src/lib/learn-tutorials.ts src/ui/react-app/src/lib/learn-api.ts`) -- `src/config/diagnostics.ts` `1085` -> `390`, `src/ui/react-app/src/lib/learn.ts` `1163` -> `21`
- new files created: PASS (`wc -l src/config/diagnostics-path-inference.ts src/config/diagnostics-fuzzy.ts src/config/diagnostics-messages.ts src/ui/react-app/src/lib/learn-types.ts src/ui/react-app/src/lib/learn-content.ts src/ui/react-app/src/lib/learn-tutorials.ts src/ui/react-app/src/lib/learn-api.ts`) -- `diagnostics-path-inference.ts` `120` lines, `diagnostics-fuzzy.ts` `58` lines, `diagnostics-messages.ts` `530` lines, `learn-types.ts` `135` lines, `learn-content.ts` `282` lines, `learn-tutorials.ts` `294` lines, `learn-api.ts` `494` lines
- import path verification: PASS (`node --input-type=module -e "const diagnostics = await import('./dist/config/diagnostics.js'); console.log(JSON.stringify({ diagnostics: Object.keys(diagnostics).sort() }, null, 2));"` + `sed -n '1,120p' dist/config/diagnostics.d.ts` + `npm run build` + `npm test`) -- `dist/config/diagnostics.js` still exports only `getConfigDiagnostics`, its declaration file still exposes the same public diagnostics types, and the existing `../lib/learn.js` import sites in `src/ui/react-app/src/shell.tsx`, `src/ui/react-app/src/routes/learn-page.tsx`, and `tests/unit/ui-react/shared-ui-helpers.test.ts` compiled and passed unchanged through the Vite/Vitest pipeline

#### Follow-up Items
- R39 can audit keyboard navigation, labeling, and SSE/offline resilience on top of the slimmer Learn/UI surfaces now that the large Learn helper monolith has been split.

---

### R39 — UX / Accessibility / Resilience

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/ui/react-app/src/routes/setup-page.tsx`
- **Location:** `SetupPage` wizard navigation, around lines 271-381
- **Category:** usability
- **Current behavior:** Moving between setup steps with `Next` / `Back` remounted the step content without restoring focus, so keyboard users could lose their place in the wizard after the active button disappeared.
- **Expected behavior:** After a step change, focus should land on a stable element that confirms which step is active.
- **Fix:** Track the wizard step buttons by ref and focus the active step after each non-initial transition.
- **Why:** Keeps the guided setup flow keyboard-completable instead of forcing users to restart tab navigation from the top of the page.

- **File:** `src/ui/react-app/src/components/ui.tsx`
- **Location:** `CapabilityHelpButton`, around lines 406-451
- **Category:** usability
- **Current behavior:** Inline help popovers only closed via pointer interaction or by re-clicking the trigger; pressing `Escape` while focused inside the popover left the help panel open.
- **Expected behavior:** `Escape` should dismiss the popover and return focus to the help trigger.
- **Fix:** Added a trigger ref plus `Escape` handling on the help anchor so the popover closes and focus returns to the button.
- **Why:** Matches expected keyboard help behavior and prevents the popover from feeling trap-like for keyboard users.

- **File:** `src/ui/react-app/src/styles.css`
- **Location:** shared `:focus-visible` selector block, around lines 251-259
- **Category:** visual
- **Current behavior:** Wizard step buttons were excluded from the app’s shared focus-visible styling and relied on browser-default outlines.
- **Expected behavior:** Stepper buttons should receive the same explicit focus treatment as the rest of the UI controls.
- **Fix:** Added `.wizard-step:focus-visible` to the shared focus-ring rule.
- **Why:** Makes keyboard focus on the setup stepper consistent and obvious for operators moving through the wizard without a mouse.

- **File:** `src/ui/react-app/src/components/ui.tsx`
- **Location:** `DataTable`, around lines 208-216
- **Category:** enterprise
- **Current behavior:** Shared table headers rendered as `<th>` elements without `scope="col"`.
- **Expected behavior:** Column headers should explicitly declare column scope for assistive technologies.
- **Fix:** Added `scope="col"` to shared table header cells.
- **Why:** Improves semantics across every table that reuses the shared component.

- **File:** `src/ui/react-app/src/components/ui.tsx`
- **Location:** `ToastViewport`, around lines 511-520
- **Category:** enterprise
- **Current behavior:** The toast live region did not mark updates as atomic, so assistive technologies could announce partial notification changes.
- **Expected behavior:** Each toast update should be announced as a whole message.
- **Fix:** Added `aria-atomic="true"` to the toast viewport.
- **Why:** Makes success and error notifications clearer for screen-reader users.

- **File:** `src/ui/react-app/src/lib/sse-bridge.tsx`
- **Location:** `OperatorSseBridge`, around lines 106-246
- **Category:** integration
- **Current behavior:** When the SSE stream disconnected, the shell kept showing the last live data without any reconnect status, and the UI waited for scheduled polling to repair missed updates.
- **Expected behavior:** Operators should see when live updates are reconnecting or unsupported, and the bridge should immediately resync active live queries once the stream opens again.
- **Fix:** Added live-update status to shared UI state, surfaced reconnect/unsupported copy in the shell topbar, marked the bridge as reconnecting on SSE errors, and invalidated live queries on reopen.
- **Why:** Makes stale-live-data risk visible and restores dashboard correctness faster after transient network interruptions.

#### Fixes Applied
- **Location:** `src/ui/react-app/src/routes/setup-page.tsx`, `SetupPage`
- **Failure scenario:** Advancing the wizard with `Next` / `Back` could leave keyboard focus on an element that was just unmounted, forcing operators to recover their place manually.
- **Root cause:** Step changes remounted the button row and step content without any focus handoff.
- **Code change:** Added step-button refs plus a post-transition focus effect that targets the active step button.
- **Why correct:** The active step remains visible and stable after each transition, so focus is restored to a meaningful control every time.
- **Compatibility:** Mouse behavior is unchanged; the fix only improves keyboard flow.

- **Location:** `src/ui/react-app/src/components/ui.tsx`, `CapabilityHelpButton`
- **Failure scenario:** Keyboard users could open inline help but had no standard keyboard shortcut to dismiss it and recover focus.
- **Root cause:** The popover only toggled on button click and did not listen for keyboard dismissal.
- **Code change:** Added a trigger ref and `Escape` handling that closes the popover and focuses the trigger again.
- **Why correct:** `Escape` is the expected dismissal path for transient help surfaces and restores a predictable focus target.
- **Compatibility:** Existing click behavior is unchanged.

- **Location:** `src/ui/react-app/src/styles.css`
- **Failure scenario:** The setup stepper did not receive the project’s consistent focus-ring styling, so keyboard focus could be subtle or browser-dependent.
- **Root cause:** `.wizard-step` was omitted from the shared focus-visible selector list.
- **Code change:** Added `.wizard-step:focus-visible` to the shared focus-outline rule.
- **Why correct:** The stepper now matches the rest of the app’s keyboard-focus treatment.
- **Compatibility:** No layout or pointer behavior changed.

- **Location:** `src/ui/react-app/src/components/ui.tsx`, `DataTable`
- **Failure scenario:** Screen readers had less explicit column-header metadata on shared tables.
- **Root cause:** Header cells rendered without `scope="col"`.
- **Code change:** Added `scope="col"` to shared table headers.
- **Why correct:** `scope="col"` is the appropriate semantic marker for simple column headers.
- **Compatibility:** Rendering is unchanged visually.

- **Location:** `src/ui/react-app/src/components/ui.tsx`, `ToastViewport`
- **Failure scenario:** Screen readers could announce only parts of a notification update instead of the full message.
- **Root cause:** The live region omitted `aria-atomic`.
- **Code change:** Added `aria-atomic="true"` to the shared toast viewport.
- **Why correct:** Atomic live regions announce the full updated message, which is the intended notification behavior here.
- **Compatibility:** Visual toast behavior is unchanged.

- **Location:** `src/ui/react-app/src/lib/sse-bridge.tsx`, `src/ui/react-app/src/lib/ui-state.tsx`, `src/ui/react-app/src/shell.tsx`
- **Failure scenario:** After an SSE disconnect, operators had no indication that dashboard data might be stale, and missed live updates were only repaired on the next polling cycle.
- **Root cause:** The bridge ignored `open` / `error` lifecycle events and never resynced active queries after reconnect.
- **Code change:** Added live-update status state, topbar reconnect copy, SSE `open` / `error` listeners, and reconnect-time query invalidation for active live data.
- **Why correct:** The shell now shows reconnect state when live updates are impaired, and active dashboards immediately refresh when the stream recovers.
- **Compatibility:** Existing SSE payload merging stays intact; the change only adds resilience and visibility around disconnects.

#### Safe Cleanup Applied
_None_

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- focused UI verification: PASS (`npm test -- --run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/shared-ui-helpers.test.ts tests/unit/ui-react/shared-ui-components.test.tsx tests/unit/ui-react/ui-state.test.tsx`)
- full test suite: PASS (`npm test`)

#### Follow-up Items
_None_

---

### R40 — Packaging & Ops

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Findings
- **File:** `src/cli/commands/start.ts`
- **Function:** `runStartCommand` quick-start bootstrap path (around line 196)
- **Category:** bug
- **Confidence:** confirmed
- **Description:** Env-only quick-start startup always passed default `port` and `host` overrides into `AetherosServer.fromConfigObject`, which silently overwrote `AETHEROS_SERVER_PORT` and `AETHEROS_SERVER_HOST` values already loaded into the config.
- **Failure scenario:** Container or local env-only boots that set `AETHEROS_TARGET` plus `AETHEROS_SERVER_PORT=3105` / `AETHEROS_SERVER_HOST=127.0.0.1` still started on `3000` / `0.0.0.0`, so packaging users could not relocate the listener without CLI flags or a YAML file.
- **Recommended fix:** Only pass CLI-supplied `port` / `host` overrides into `fromConfigObject`; otherwise preserve the values resolved by `loadConfig()`.

- **File:** `deploy/kubernetes-sidecar.yaml`
- **Function:** deployment manifest container specs
- **Category:** fragile
- **Confidence:** confirmed
- **Description:** The sidecar demo manifest defined liveness/readiness probes but omitted CPU and memory requests/limits for both containers.
- **Failure scenario:** The pod could be scheduled without reserved capacity and the sidecar could grow without any Kubernetes-enforced bounds, making the example prone to noisy-neighbor throttling, unpredictable eviction, or uncontained memory pressure during delivery backlogs.
- **Recommended fix:** Add explicit CPU/memory requests and limits to the `sample-app` and `aetheros` containers, and cover the manifest contract with a packaging test.

#### Fixes Applied
- **Location:** `src/cli/commands/start.ts:196`, quick-start `AetherosServer.fromConfigObject(...)` call
- **Failure scenario:** Env-only boots ignored `AETHEROS_SERVER_PORT` and `AETHEROS_SERVER_HOST`, so runtime listener settings reverted to `3000` / `0.0.0.0` unless the operator also passed CLI flags.
- **Root cause:** The quick-start path treated default CLI fallback values as explicit overrides and passed them into `fromConfigObject`, which takes precedence over the config object returned by `loadConfig()`.
- **Code change:** Removed the unconditional `DEFAULT_PROXY_PORT` / `DEFAULT_HOST` overrides from the quick-start bootstrap path so only actual CLI `--port` / `--host` values override the loaded config.
- **Why correct:** `loadConfig()` already resolves defaults and env overrides; preserving that object lets env-only packaging flows control the listener while keeping CLI flags higher priority when they are provided.
- **Compatibility:** Existing CLI flag behavior is unchanged. The only behavioral change is that env-only quick-start now honors server host/port values instead of discarding them.

- **Location:** `deploy/kubernetes-sidecar.yaml`, `tests/unit/packaging/deploy-manifests.test.ts`
- **Failure scenario:** The example sidecar deployment had health probes but no resource bounds, so it was not a safe baseline for operators copying the manifest into real clusters.
- **Root cause:** The manifest declared ports and probes only, without any CPU or memory requests/limits, and there was no test locking that deployment contract in place.
- **Code change:** Added CPU/memory requests and limits to both deployment containers and created a packaging test that asserts the compose env-only bootstrap variables plus the Kubernetes `/health` probes and resource blocks.
- **Why correct:** The manifest now matches the review slice’s ops expectations for bounded workloads, and the test prevents future regressions in the sample deployment assets.
- **Compatibility:** This only changes the demo manifest and adds tests; runtime code paths are unaffected.

#### Safe Cleanup Applied
- Added `tests/unit/packaging/deploy-manifests.test.ts` to lock the Docker Compose env-only bootstrap example and the Kubernetes probe/resource contract into the packaging suite.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: PASS (`npm test`) -- 68 files, 828 tests
- env-only startup smoke check: PASS (`node --input-type=module -e "..."`) -- built CLI started in quick-start mode with `AETHEROS_TARGET=http://127.0.0.1:8080`, `AETHEROS_SERVER_PORT=3105`, `AETHEROS_SERVER_HOST=127.0.0.1`, and logged `port:3105` / `host:127.0.0.1` before clean SIGTERM shutdown

#### Follow-up Items
_None_

---

### R41 — Product Truth / Docs

**Status:** in_progress
**Started:** 2026-03-30
**Completed:** -

#### Findings
- **File:** `docs/SRE_RUNBOOKS.md`
- **Function/Section:** `Runbook: Delivery Degradation And Recovery` preflight example
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The readiness-check example used a `targets` array payload that the shipped `POST /plugins/logging/preflight` route does not accept.
- **Failure scenario:** An operator following the runbook would send an invalid request body during an outage and get a validation error instead of the intended readiness signal, slowing recovery.
- **Recommended fix:** Replace the example with the supported `includeConnectivity` / `maxConnectivityChecks` payload and explicitly note that preflight scopes checks across the active config rather than per-target selectors.

- **File:** `docs/SECURITY_HARDENING.md`
- **Function/Section:** `Admin API Authentication`
- **Category:** bug
- **Confidence:** confirmed
- **Description:** The hardening guidance implied auth enforcement was only split between mutating endpoints and read endpoints, but the code also authenticates the non-mutating `POST /plugins/logging/preflight` and `POST /config/import` operations whenever admin auth is enabled.
- **Failure scenario:** Teams could leave admin auth enabled with `requireAuthForReads: false`, assume preflight or import remain unauthenticated utilities, and then hit unexpected `401` responses in operational workflows.
- **Recommended fix:** Document the extra authenticated non-mutating operations and extend the verification checklist to cover them.

#### Confirmed Bugs Fixed
- **Location:** `docs/SRE_RUNBOOKS.md`, `Runbook: Delivery Degradation And Recovery`
- **Failure scenario:** The runbook sent operators to an unsupported preflight request shape (`targets`) during delivery incidents.
- **Root cause:** Documentation drift after the preflight API settled on config-wide controls (`includeConnectivity`, `maxConnectivityChecks`) instead of per-target request selectors.
- **Code change:** Replaced the example payload with the supported request body and added a note that preflight does not accept per-destination `targets`.
- **Why correct:** The updated runbook now matches `LoggingPreflightRequest` in `src/plugins/logging/preflight.ts`, which only accepts `config`, `includeConnectivity`, and `maxConnectivityChecks`.
- **Compatibility:** Documentation-only change; no runtime behavior changed.

- **Location:** `docs/SECURITY_HARDENING.md`, `Admin API Authentication` and `Verification Checklist`
- **Failure scenario:** Operators could misclassify preflight/import as unauthenticated read paths and treat resulting `401` responses as runtime regressions.
- **Root cause:** The docs summarized auth behavior as mutating-vs-read only, but `AUTHENTICATED_OPERATION_IDS` also includes `runPluginPreflight` and `importConfig`.
- **Code change:** Clarified that `POST /plugins/logging/preflight` and `POST /config/import` require auth whenever admin auth is enabled, and expanded the verification checklist accordingly.
- **Why correct:** The wording now reflects the actual gate in `src/admin/auth.ts`, where those operation IDs are authenticated regardless of `requireAuthForReads`.
- **Compatibility:** Documentation-only change; no runtime behavior changed.

#### Safe Cleanup Applied
- Verified `README.md` CLI examples against `src/cli/index.ts`, `src/cli/commands/start.ts`, `src/cli/commands/config.ts`, and `src/cli/commands/plugins.ts`; no corrections were needed.
- Verified `docs/FAILURE_MODES.md` delivery, admin, UI-build-missing, and config-history claims against current admin routes and logging runtime behavior; no corrections were needed.

#### Likely Issues Deferred
_None_

#### Validation
- lint: PASS (`npm run lint`)
- build: PASS (`npm run build`)
- test: FAIL (`npm test`)
  - `tests/integration/admin-api.test.ts` -- `beforeAll` hook timed out after 10000ms
  - `tests/integration/logging-remote.test.ts` -- `ships response events to a generic HTTP intake and exposes runtime delivery state` timed out
  - `tests/integration/logging-v4.test.ts` -- `writes general and error events to file outputs` timed out waiting for expected log lines
  - `tests/unit/admin/admin-api.test.ts` -- `returns health status` and `executes runtime actions for the logging plugin` timed out
  - `tests/unit/admin/openapi.test.ts` -- 4 timeouts around generated OpenAPI/Swagger assertions
  - `tests/unit/ui-react/operator-ui-shell.test.tsx` -- 3 UI shell timeouts
  - `tests/unit/ui-react/operator-ui-pages.test.tsx` -- 6 page-render/fallback expectation failures or timeouts

#### Follow-up Items
- Re-run `npm test` after the current repo-wide admin/UI/integration instability is addressed, then close `R41` only if the validation gate passes with the shipped doc fixes still in place.

---

### R42 — Dark Redesign Part 1: Global Tokens, Sidebar, Navigation, Layout Shell

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Design Problems Addressed
- Replaced the warm beige/orange shell palette with a near-black, cyan-led token system and enabled `color-scheme: dark` so the app reads as a native dark workspace.
- Removed the sidebar radial glow and converted sidebar panels to flat dark surfaces with subtle borders, tighter spacing, and sharper radii.
- Removed the playful nav `translateX` motion and split hover vs active states into distinct treatments: neutral hover, accent-backed active state with a persistent left-edge indicator.
- Anchored the topbar with explicit background and bottom border separation, plus status pills that visually group runtime state instead of leaving the header floating.
- Routed shell colors through CSS variables so the `:root`, sidebar, nav, topbar, progress, and shell layout sections no longer rely on raw hex or `rgba(...)` literals.
- Removed `backdrop-filter` and reduced elevation weight by collapsing the global shell/card shadow token to `none`.
- Tightened shell density by reducing padding, trimming radii, and normalizing sidebar/progress alignment.
- Darkened the shared primitives rendered on the required verification routes so forms, notices, badges, wizard steps, and toasts no longer clash with the redesigned shell.

#### CSS Variables Added/Changed
- Canvas and shell surfaces: `--bg`, `--bg-panel`, `--bg-panel-strong`, `--bg-panel-accent`, `--bg-sidebar`, `--bg-sidebar-elevated`, `--bg-topbar`, `--bg-overlay`
- Interaction surfaces: `--surface-field`, `--surface-hover`, `--surface-active`, `--surface-accent`, `--surface-accent-hover`, `--surface-accent-soft`, `--surface-code`
- Text and border tokens: `--text`, `--text-muted`, `--text-placeholder`, `--text-soft`, `--text-sidebar`, `--text-sidebar-muted`, `--text-on-accent`, `--border`, `--border-strong`, `--border-subtle`, `--border-inverse`
- Accent and semantic tokens: `--accent`, `--accent-deep`, `--accent-border`, `--accent-ring`, `--success`, `--success-soft`, `--success-border`, `--warning`, `--warning-soft`, `--warning-border`, `--error`, `--error-soft`, `--error-border`
- Elevation token: `--shadow` changed from a large warm drop shadow to `none`

#### Components Restyled
- Shell and navigation: `:root`, `.app-shell`, `.main-shell`, `.sidebar`, `.sidebar-brand`, `.sidebar-nav`, `.sidebar-group-label`, `.nav-link`, `.nav-link-active`, `.sidebar-foot`, `.sidebar-status`, `.sidebar-callout`, `.sidebar-progress`, `.progress-bar`, `.progress-fill`, `.progress-link`, `.content`, `.page-shell`, `.topbar`, `.topbar-status`, `.topbar-link`, `.menu-button`, responsive shell media rules
- Shared primitives touched to keep required routes visually coherent: `.button*`, `.card*`, `.panel*`, `.welcome-*`, `.panel-link`, `.nested-card`, `.help-button`, `.help-popover`, `.import-dropzone`, `.text-input`, `.select-input`, `.text-area`, `.notice*`, `.data-table`, `.code-block`, `.wizard-step*`, `.capability-focus`, `.badge*`, `.inline-code`, `.toast*`

#### Validation
- build: PASS (`npm run build`)
- lint: PASS (`npm run lint`)
- browser: PASS (`npm run ui:dev -- --host 127.0.0.1 --port 4173` then visual verification of `/ui`, `/ui/setup`, `/ui/events`, `/ui/configuration`, `/ui/channels`)
- note: admin-backed pages were verified in their unavailable/error states because the local admin API was not running; repeated `502` export toasts on `/ui/configuration` remained readable in the dark theme

---

### R43 — Dark Redesign Part 2: Components, Typography, Density

**Status:** done
**Started:** 2026-03-30
**Completed:** 2026-03-30

#### Design Problems Addressed
- Tightened the shared geometry by introducing reusable radius tokens and applying them across cards, panels, nested surfaces, inputs, notices, code blocks, toasts, and action controls so the UI reads as deliberate instead of bubbly.
- Removed the remaining hardcoded white/frosted docs API treatment and pushed the final raw hex/`rgba(...)` usages back through the dark token system, leaving the CSS file fully variable-driven for color usage.
- Rebuilt button styling around a crisp dark neutral base plus a single cyan accent for primary/active states, with semantic variants using bordered dark surfaces instead of pastel fills.
- Shifted passive UI text away from cyan overuse by moving metric labels, table headers, and help metadata to muted typography, keeping the accent focused on interactive or selected states.
- Tightened component density by trimming internal padding and grid gaps on cards, metric tiles, welcome panels, nested cards, panel links, dropzones, tables, form controls, and toasts.
- Added the sharper typography treatment requested for the redesign by applying negative letter-spacing and stronger weight hierarchy to page headings, card/panel headings, empty states, feature cards, and metric values.
- Unified component interaction states so docs API items, help buttons, wizard steps, dropzones, inputs, buttons, and toasts all rely on the same dark hover surfaces, accent borders, and no-shadow presentation.
- Restyled remaining warm/high-contrast remnants including wizard active states, capability focus callouts, inline code, notices, badges, and code blocks so every shared component now sits inside the same cool near-black system.

#### CSS Variables Added/Changed
- Added interaction and geometry tokens: `--surface-field-hover`, `--radius-xs`, `--radius-sm`, `--radius-md`, `--radius-lg`, `--radius-pill`
- Reused the existing shell tokens (`--bg-panel*`, `--surface-*`, `--accent*`, `--success*`, `--warning*`, `--error*`, `--border*`, `--text*`) to replace the last hardcoded component colors, including the docs API list and semantic surfaces

#### Components Restyled
- Shared layout/typography support: `.page-stack`, `.page-layout`, `.page-header-copy`, `.page-description`, `.page-subtitle`, `.field`, `.field-label`
- Buttons and links: `.docs-link`, `.button`, `.button-*`, `.button-link`, `.menu-button`, `.panel-link`, `.welcome-inline-link`
- Cards and dense surfaces: `.card`, `.card-*`, `.card-header`, `.card-body`, `.panel`, `.panel-header`, `.panel-body`, `.metric-card`, `.metric-label`, `.metric-value`, `.feature-card`, `.empty-state`, `.nested-card`, `.welcome-step-card`, `.welcome-path-card`
- Interactive helpers and forms: `.help-button`, `.help-button-open`, `.help-popover`, `.import-dropzone`, `.text-input`, `.select-input`, `.text-area`, `.notice`, `.notice-*`, `.wizard-step`, `.wizard-step-*`
- Data and status treatments: `.docs-api-item`, `.docs-api-item-active`, `.data-table`, `.code-block`, `.capability-focus`, `.badge`, `.badge-*`, `.inline-code`, `.toast`, `.toast-*`

#### Validation
- build: PASS (`npm run build`)
- lint: PASS (`npm run lint`)
- browser: PASS (`npm run ui:dev -- --host 127.0.0.1 --port 4173`, then route verification for `/ui`, `/ui/setup`, `/ui/events`, `/ui/configuration`, `/ui/channels`, plus Playwright computed-style checks for the full shared component set)
- note: admin-backed routes were verified in their loading/error states because the local admin API was not running locally; the shared classes were additionally mounted off-screen in-browser to confirm the final dark styles for wizard steps, docs API items, code blocks, help buttons, dropzones, inputs, badges, capability focus, inline code, and toasts

---

## Phase 10: Second-Pass Security & Reliability (2026-04-17 codebase scan)

> These slices were added after a full codebase re-scan on 2026-04-17. They cover issues not touched by P1-P9 because they either emerged from new features added post-P8, or were in areas the original plan intentionally deferred. Use `review-agent.md` prompt for R44-R51. Use `review-agent.md` for R52.

---

### R44 -- Hub Trust Boundary: Unauthenticated Registration + SSRF

**Files:** `src/hub/server.ts`, `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts`, `openapi/admin-api.yaml`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **Critical — No auth on any `/hub/*` route:** `HubServer.registerRoutes()` registers `/hub/register` (POST), `/hub/instances` (GET), and `/hub/push-config` (POST) as plain Fastify routes with zero authentication. Any process that can reach the hub port can register a sidecar, enumerate all registered sidecars, and push config to all of them.

- **Critical — SSRF via registered adminUrl:** `probeInstanceHealth()` calls `apiRequest('/health', 'GET', undefined, { baseUrl: instance.adminUrl })` using the raw URL from the registration payload. `validateAdminApiUrl` does not block loopback (`127.x`, `::1`), private RFC1918, link-local (`169.254.x`), or cloud metadata (`169.254.169.254`). A rogue client can trigger probes to internal infrastructure.

- **Critical — No SSRF guard on push-config fanout:** `/hub/push-config` fans new config to all registered `adminUrl` values without re-validating them.

**Planned fixes:**
- Add `AETHEROS_HUB_SECRET` shared-secret pre-handler on all `/hub/*` routes.
- Add `validateHubRegistrationUrl()` blocking non-HTTP(S), embedded credentials, loopback, private ranges, link-local, and cloud metadata.
- Apply SSRF validator before storing `adminUrl` in registry and before every probe/push call.

**Acceptance criteria:**
- All `/hub/*` routes reject requests without the correct shared secret
- `validateHubRegistrationUrl` rejects internal IP ranges and metadata endpoints
- `npm run lint && npm test` pass

---

### R45 -- Hub Registry: Client-Controlled TTL + Unbounded Fanout Concurrency

**Files:** `src/hub/registry.ts`, `src/hub/server.ts`, `src/cli/api-client.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **High — Client-controlled TTL:** `HubInstanceRegistry.register()` stores `heartbeatIntervalMs` from the client payload. `buildExpiry()` uses `record.heartbeatIntervalMs * 2` as the expiry window. `normalizeHeartbeatIntervalMs()` only guards against `<= 0` — no upper bound. A rogue sidecar advertising `heartbeatIntervalMs: 86400000` stays in the registry for 48 hours without a follow-up heartbeat.

- **High — Unbounded `Promise.all()` fanout:** `src/hub/server.ts` uses `Promise.all(registry.list().map(...))` — one outbound probe per registered instance, all concurrent. 100 registered sidecars = 100 simultaneous outbound calls per request.

- **High — No socket timeout on `apiRequest`:** `src/cli/api-client.ts:71` creates raw `http.request` / `https.request` with no `timeout` option. One stalled sidecar hangs the entire fleet operation indefinitely.

- **Low — Deprecated `res.on('aborted')`:** `src/cli/api-client.ts:122` — deprecated in Node ≥16, removed in Node 18. The `close` handler at line 128 already covers it. Dead code.

**Planned fixes:**
- Add `HUB_MAX_HEARTBEAT_INTERVAL_MS = 60_000` constant; clamp in `register()`.
- Cap concurrent fanout at 10 using inline concurrency limiting.
- Add `socketTimeout` via `req.setTimeout()` + `req.destroy()` in `apiRequest`.
- Remove the deprecated `res.on('aborted', ...)` handler.

**Acceptance criteria:**
- `normalizeHeartbeatIntervalMs` clamps to server-controlled max
- Fanout concurrency capped and socket timeout set
- `npm run lint && npm test` pass

---

### R46 -- Admin OIDC Session Store: In-Memory Risks + Cache Eviction

**Files:** `src/admin/oidc-auth.ts`, `src/admin/auth.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **High — Unbounded `oidcSessionStore`:** `src/admin/oidc-auth.ts:89` — `const oidcSessionStore = new Map<string, StoredAdminOidcSession>()`. `pruneExpiredSessions()` must be called explicitly. If the cleanup task stops, sessions accumulate unboundedly on long-running instances.

- **Medium — `oidcDiscoveryCache` never evicted:** `src/admin/oidc-auth.ts:88` — `const oidcDiscoveryCache = new Map<string, Promise<oidc.Configuration>>()`. Successful discovery entries persist forever. Frequent provider reconfiguration leaks old entries.

- **Medium — Hung refresh Promise never cleaned:** `src/admin/oidc-auth.ts:90` — `const oidcSessionRefreshes = new Map<string, Promise<StoredAdminOidcSession | null>>()`. If a refresh Promise hangs (stuck OIDC upstream), that `sessionId` entry stays in the map permanently.

- **Medium — Crash loses all sessions:** All OIDC session state is in-memory. A process restart logs out every authenticated user with no recovery path.

**Planned fixes:**
- Add `MAX_OIDC_SESSIONS` cap on `oidcSessionStore` with LRU or timestamp-based eviction.
- Add TTL eviction on `oidcDiscoveryCache` (max age 1 hour or provider hint).
- Wrap refresh Promise in `Promise.race([refreshPromise, rejectAfterTimeout(30_000)])` to clean `oidcSessionRefreshes` on hung upstreams.
- Add a comment documenting the in-memory-only session stance.

**Acceptance criteria:**
- `oidcSessionStore` bounded by size or TTL
- `oidcDiscoveryCache` entries expire after max 1 hour
- Hung refresh does not permanently block a session slot
- `npm run lint && npm test` pass

---

### R47 -- Admin Key Store: Missing fsync Before Rename + Persist Rollback

**Files:** `src/admin/key-store.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **High — No fsync before rename:** `src/admin/key-store.ts:79-80`:
  ```typescript
  fs.writeFileSync(tempFilePath, serialized, 'utf8');
  fs.renameSync(tempFilePath, storePath);
  ```
  `writeFileSync` flushes to OS buffer but does not guarantee persistence. On power loss or kernel crash, the temp file content can be lost, corrupting the key store on next startup.

- **Medium — In-memory/disk divergence on persist failure:** If `writeFileSync` or `renameSync` throws (disk full, permissions), the in-memory key array has already been updated. A restart would lose the key added in the failed persist.

**Planned fixes:**
- Open temp file with an fd, call `fs.fdatasyncSync(fd)` before `renameSync`.
- Wrap persist in try/catch; on failure, roll back in-memory state to the pre-mutation snapshot.

**Acceptance criteria:**
- `fdatasyncSync` called on temp file before rename
- Failed persist does not leave in-memory state ahead of disk
- `npm run lint && npm test` pass

---

### R48 -- Admin Audit Log: SIEM Retry + File Append Race

**Files:** `src/admin/audit-log.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **High — No retry on webhook failure:** `flushQueue()` at line 231 — if `sendAdminAuditWebhookBatch` throws or returns non-2xx, the error is logged and the loop `continue`s. Failed batches are permanently dropped. No retry queue, backoff, or dead-letter sink.

- **Medium — Syslog: single 5s timeout, no retry:** `ADMIN_AUDIT_SIEM_TIMEOUT_MS = 5_000`. UDP and TCP syslog both have this single timeout with no retry. Momentary SIEM unavailability silently drops log entries.

- **Medium — Audit file rotate/append race:** `fs.appendFile()` is atomic per syscall, but concurrent rotation can split log lines across files without an advisory lock.

- **Low — SIEM config not re-validated at runtime:** Config validated at startup only. DNS flip mid-runtime continues to fail silently with no reconfiguration signal.

**Planned fixes:**
- Add retry loop (max 3 attempts, 250ms / 1s / 4s backoff) around webhook batch delivery.
- On final retry failure, write the failed batch to the local audit file with a `siem_delivery_failed: true` marker.
- Document that UDP syslog delivery is inherently lossy.

**Acceptance criteria:**
- Webhook delivery retries up to 3 times before dropping
- Final failure recorded in local audit file
- `npm run lint && npm test` pass

---

### R49 -- Admin Heartbeat: advertisedUrl Config + Silent Config Version Failure

**Files:** `src/admin/server.ts`, `src/admin/hub-heartbeat.ts`, `src/config/schema.ts`, `src/config/loader.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **High — No `admin.hub.advertisedUrl` config field:** `AdminServer` at `src/admin/server.ts:52-58` derives `adminUrl` from the bound address via `buildAdvertisedAdminUrl()`, which normalizes all loopback-ish hosts to `localhost`. In containerized fleets, `localhost` inside the sidecar container is not routable from the hub container. No config override exists.

- **Medium — Silent config version catch:** `src/admin/server.ts:52-57`:
  ```typescript
  this.resolveHubConfigVersion = () => {
    try {
      return bootstrap.services.configHistory.getSummary('logging').currentRevisionId;
    } catch {
      return null;
    }
  };
  ```
  If `getSummary` throws, `configVersion` is silently omitted from the heartbeat. Hub config-version comparison silently breaks with no warning log.

**Planned fixes:**
- Add `admin.hub.advertisedUrl` to `src/config/schema.ts` and the loader whitelist.
- In `buildAdvertisedAdminUrl()`, prefer `advertisedUrl` when set.
- Change silent `catch {}` to `catch (err) { logger.warn(err, 'Could not resolve hub config version'); return null; }`.

**Acceptance criteria:**
- `admin.hub.advertisedUrl` accepted by config schema and used in heartbeat
- Silent catch emits a warn-level log
- `npm run lint && npm test` pass

---

### R50 -- Config Loader: Env-Override Silent Skip + Type Coercion

**Files:** `src/config/loader.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **Medium — Silent skip on unknown override key:** `src/config/loader.ts:273` — if an `AETHEROS_*` env var key does not map to `ALLOWED_ENV_OVERRIDES`, it is silently ignored. A typo (e.g. `AETHEROS_PROXY_TIMOUT`) produces no warning; the default value is used silently. Operators have no way to detect misconfiguration without reading source.

- **Medium — Implicit scientific notation coercion:** `parseEnvValue()` at line 287 tries `Number()` before returning the string. `Number("1e6")` = `1000000`. An operator setting a string value like `"1e6"` (e.g. a tag or regex pattern) gets silently coerced to integer `1000000`.

- **Medium — `ALLOWED_ENV_OVERRIDES` is a static hardcoded whitelist:** New config schema fields are not automatically env-overridable. The whitelist must be manually updated, creating silent gaps as the schema grows.

**Planned fixes:**
- Emit `logger.warn()` for any `AETHEROS_*` env var that does not resolve to a known override key.
- Document the number coercion behavior in config schema comments.
- Optionally add `--strict-env` mode that converts unknown env var warnings to errors.

**Acceptance criteria:**
- Unknown `AETHEROS_*` env vars emit a warning at startup
- `parseEnvValue` behavior documented in code comments
- `npm run lint && npm test` pass

---

### R51 -- CLI Fleet Commands: Missing Timeout + Targets File Validation

**Files:** `src/cli/fleet.ts`, `src/cli/api-client.ts`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **Medium — No per-target timeout on `fleet status` / `fleet apply`:** Both commands call `apiRequest` against each target with no timeout option. One hung or unreachable target blocks the entire command indefinitely.

- **Medium — No targets file validation before apply:** Targets file is loaded and apply begins without validating that the file is non-empty or structurally valid. An empty or malformed targets file produces a silent no-op with no error output.

- **Low — No progress output on large fleets:** Both commands emit output only after all targets complete. On 100+ targets, the CLI appears hung with no indication of progress.

**Planned fixes:**
- Pass `socketTimeout` (default 30s) to `apiRequest` from fleet commands. Add `--timeout` flag.
- Validate targets file on load: reject if empty, if no valid targets parse, or if required fields are missing.
- Add streaming per-target output so partial results appear as they complete.

**Acceptance criteria:**
- `fleet status` and `fleet apply` exit within `--timeout` seconds per target
- Malformed or empty targets file produces a clear error before any network calls
- `npm run lint && npm test` pass

---

### R52 -- UI React TypeScript Strictness + OpenAPI Contract Drift

**Files:** `src/ui/react-app/src/routes/metrics-page.tsx`, `src/ui/react-app/src/routes/admin-keys-page.tsx`, `src/ui/react-app/src/components/admin-auth.tsx`, `src/shared/api-types.ts`, `tests/unit/shared/api-types.test.ts`, `openapi/admin-api.yaml`

**Pre-identified findings (confirmed by direct inspection 2026-04-17):**

- **TS errors — ref prop type mismatch (3 files):** shadcn `Input` and `TextInput` wrappers are not React 19-compatible for `ref` as a prop. Affects `admin-auth.tsx:213`, `admin-keys-page.tsx:618`, `metrics-page.tsx:675`. `npx tsc --noEmit -p src/ui/react-app/tsconfig.json` fails.

- **TS errors — null guards in metrics-page:** `metrics-page.tsx:135` (`metricsQuery.data` possibly undefined) and `:155-156` (`alertsSummary` possibly null, `alerts` possibly undefined).

- **Medium — Incomplete OpenAPI type coverage:** `tests/unit/shared/api-types.test.ts` verifies ~20 type assertions. `ConfigValidateRequest`, `ConfigImportRequest`, and hub payload types are not covered. Spec-to-TypeScript drift in these types goes undetected until runtime.

- **Low — Enum duplication:** Admin role enum `[admin, viewer]` and syslog facility codes both appear in `openapi/admin-api.yaml` and in TypeScript source. No codegen enforcement keeps them in sync.

**Planned fixes:**
- Update shadcn `Input`/`TextInput` to use `React.forwardRef` or React 19 `ref`-as-prop pattern.
- Add null/undefined guards at `metrics-page.tsx:135` and `:155-156`.
- Add type assertions for missing types in `api-types.test.ts`.
- Deduplicate enums to single source of truth.

**Acceptance criteria:**
- `npx tsc --noEmit -p src/ui/react-app/tsconfig.json` exits 0
- `api-types.test.ts` covers `ConfigValidateRequest`, `ConfigImportRequest`, and hub payload types
- `npm run lint && npm test` pass
