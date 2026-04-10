# Aetheros Failure Modes

This document describes how shipped Aetheros behavior fails, what operators should expect to see, and which failures are fail-open versus request-path impacting.

## Request Path Failure Modes

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Request rejected during context creation | Malformed request URL or request metadata that cannot be parsed into `PlugContext` | Proxy request is rejected with `400 Bad Request`; plugins do not run | Proxy logs show `Failed to create request context` | Fix the client request or upstream proxy generating malformed URLs |
| Buffered request body exceeds `server.maxRequestBodyBytes` | Request buffering is enabled and the incoming body grows past the configured hard limit | Aetheros returns `413 Payload Too Large` if it is actively buffering; if headers already prove the body is too large for logging capture, Aetheros omits body capture and keeps proxying | Proxy logs show `Failed to buffer request body`; recent events may include request-body omission metadata | Lower capture scope, increase `server.maxRequestBodyBytes`, or stop buffering request bodies for large payload routes |
| Upstream proxy failure | Upstream host is unreachable, resets, or times out | Aetheros emits error hooks and returns `502 Bad Gateway`; logging still attempts to emit `http.error` and audit events | Proxy logs show `Request failed`; recent events show `http.error` | Restore upstream connectivity or fix proxy target settings |
| New requests during graceful shutdown | `stop()` has started | New requests return `503 Service Unavailable`; existing requests are allowed to drain until timeout | Proxy logs show `Graceful shutdown initiated` | Wait for restart completion or increase shutdown timeout if needed |

## Delivery Semantics That Matter During Failure

- Remote delivery is fail-open. Aetheros prefers queueing, spillover, or dropping logs over blocking request handling indefinitely.
- `delivery.queue.overflow: block` is bounded by `blockTimeoutMs`. Aetheros waits only up to that timeout before spilling or dropping the event.
- If spillover is disabled or full, failed batches can be dropped even though request proxying continues.
- Local logging failures are reported to the request logger, but they do not stop sibling remote destinations from enqueueing.

## HTTP Output Failure Modes

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Auth or TLS secret posture degraded | Missing env var, unreadable file, empty secret file, partial mTLS config | Destination health becomes `degraded`; `flush`, `replay`, and `test` fail fast; queue and spillover still operate under current overflow policy | `secretPosture`, `lastError`, `lastErrorAt`, and `/metrics/alerts` | Fix secret refs, then run `test`, `flush`, and `replay` |
| Retryable downstream failure | HTTP response matches configured retry status codes or network error occurs before max attempts | Destination enters `retrying`; batch is retried with exponential backoff | `health: retrying`, `retriedBatches`, `lastError` | Restore downstream health and let retries drain or run `flush` after fix |
| Terminal downstream failure | Non-retryable response or retry budget exhausted | Batch is persisted to spillover if possible, otherwise dropped | `failedBatches`, `droppedEvents`, `spillover`, threshold alerts | Fix downstream, then `replay` or accept data loss |
| Queue overflow | Queue exceeds `maxItems` or `maxBytes` | Oldest or newest entries are spilled or dropped based on overflow policy; `block` waits only up to `blockTimeoutMs` | `queueSize`, `queueUtilizationPct`, `droppedEvents`, spillover counters | Increase queue/spillover capacity, reduce destination latency, or rebalance outputs |
| Destination paused | Operator action | New events still enqueue; no active flush loop runs | `health: paused` | `resume`, then `flush` or `replay` |

## OTLP Output Failure Modes

OTLP delivery uses the same queue, retry, spillover, pause, replay, purge, and test semantics as HTTP delivery. The shipped OTLP transport is `http/json` only.

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Auth, TLS, or endpoint failure | Missing secret ref, TLS problem, network error, or collector response failure | Same fail-open queue and spillover path as HTTP outputs | OTLP destination runtime state, alerts, and `lastError` | Fix secret refs or collector reachability, then `test`, `flush`, and `replay` |
| Oversized or backlogged export batches | Queue or batch bytes exceed configured caps | Events spill or drop according to delivery policy | Queue depth, spillover depth, replay lag | Tune batch and queue settings, or reduce downstream latency |

## Buffered-HTTP Sink Failure Modes

Buffered-http sinks surface under `transport: sinks`, but they reuse the same HTTP delivery engine internally.

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Buffered sink destination unhealthy | Same auth, TLS, URL, or downstream failures as HTTP outputs | Same retry, spillover, pause, replay, purge, and test semantics as HTTP outputs | Sink runtime destinations under `/plugins/logging` and spillover summaries | Treat it like an HTTP destination and use sink-targeted runtime actions via `sinkId` |
| Sink config cannot be resolved at startup | Invalid sink type or buffered-http config | Plugin init or config update fails | Admin config update error | Fix sink config and reapply |

## Spillover Failure Modes

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Spillover disabled | `delivery.spillover.enabled` is false | Failed batches rely only on the in-memory queue and then drop when capacity is exhausted | Spillover Ops says disabled; guidance calls out queue-only behavior | Enable spillover for destinations that need outage tolerance |
| Spillover path full or over cap | `maxItems` or `maxBytes` reached | New failed batches are rejected and dropped | `rejectedEvents`, `utilizationPct`, alerts | Recover destination, replay or purge backlog, then raise capacity if needed |
| Spillover file unreadable or corrupt on replay | JSON parse or read failure | Aetheros deletes the bad file, records an error, and continues | `lastError`, `purgedEvents`, recovered counts | Investigate disk health and confirm the rest of the backlog is readable |
| `purgeOnStartup` enabled | Process restarts | Persisted spillover for that destination is deleted on startup | Spillover runtime state shows `purgeOnStartup: true` | Use only when backlog durability is less important than clean restarts |

## Admin API And UI Failure Modes

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Unauthorized admin request | Admin auth enabled and request lacks valid API key or mTLS identity | Fastify returns `401` with a structured auth error | Admin logs show rejected unauthenticated request | Supply valid bearer or `X-API-Key`, or fix mTLS client certs |
| Validation failure on admin request | Query, path, or body does not match OpenAPI-backed route schema | Fastify returns `400` with a human-readable validation message | Client sees structured JSON error | Fix the request shape |
| Rule limit exceeded | Bootstrap config or admin rule mutation would push the rule set past `server.maxRules` (default `500`) | Validation fails before the rule engine swaps state; existing rules keep running | Config validation or `/rules` response returns a `400` error scoped to `/rules` | Raise `server.maxRules` if the deployment genuinely needs more rules, or consolidate overlapping rules |
| UI assets missing | `dist/operator-ui/index.html` is absent | `/ui` returns `503` with a build-missing HTML page | Browser shows build warning | Build UI assets or deploy a build that includes them |
| SSE disconnect | Browser or network drops `EventSource` | UI keeps TanStack Query polling for live and slow endpoints | Browser devtools show SSE reconnects; data still refreshes on intervals | Restore network path or keep using interval-based polling |

## Config History And Rollback Failure Modes

| Failure mode | Trigger | Runtime behavior | Operator signal | Recovery |
|--------------|---------|------------------|-----------------|----------|
| Invalid config update | Logging config fails validation or plugin init | Update is rejected; previous runtime stays active | Admin response explains failure | Fix config and retry |
| Rollback target not found | Requested revision ID missing | Admin returns `404` | History lookup fails | Use `GET /plugins/logging/config/history` to select a valid revision |
| Rollback to current revision | Requested revision already current | Admin returns `400` | Rollback error message | Pick an older revision or stop the rollback |
| History exhausted | More than 50 revisions have been created | Oldest revisions are evicted from memory | History list no longer shows oldest revisions | Export or snapshot important configs outside Aetheros if long-term retention is required |

## What Does Not Fail Open

- Admin API auth failures are hard failures by design.
- Invalid config and rule mutations are rejected before they change runtime state.
- Rule match counters exposed through `/rules` are best-effort live stats and may be slightly approximate around concurrent traffic, hook timeouts, or rule-engine swaps.
- Admin mTLS certificate changes require restart; there is no hot reload.
- A full process crash or restart affects both proxy and admin listeners.
