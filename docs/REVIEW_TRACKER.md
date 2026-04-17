# Aetheros Review Tracker

> **Purpose:** Post-build audit and bug-fix workflow tracking. Independent from `PROGRESS_TRACKER.md`.
> **Protocol:** See `docs/REVIEW_PROTOCOL.md` for the canonical run workflow.
> **Baseline (2026-04-17):** `npm run lint` = Pass (0 errors). `npm test` = 1312 passed (all 120 files). `npm run build` = Blocked by pre-existing `audit:gate` — `fastify` ≤5.8.4 high-severity CVE (predates this review programme).
> **Full codebase scan:** Completed 2026-04-17. All slices below derive from direct file inspection.

---

## Slice Status Index

| Slice | Title | Status | Date |
|-------|-------|--------|------|
| `RS1` | UI component lint + test regression sweep | **done** | 2026-04-17 |
| `RS2` | Hub trust boundary — unauthenticated registration + SSRF | pending | — |
| `RS3` | Hub registry lease/expiry — client-controlled TTL | pending | — |
| `RS4` | Hub fanout timeout + unbounded concurrency | pending | — |
| `RS5` | Dependency vulnerability remediation (audit:gate) | pending | — |
| `RS6` | Admin OIDC session store + discovery cache in-memory risks | pending | — |
| `RS7` | Key store atomic write — missing fsync before rename | pending | — |
| `RS8` | Audit log SIEM delivery — fire-and-forget, no retry | pending | — |
| `RS9` | Admin heartbeat advertised URL + config version silent failure | pending | — |
| `RS10` | Config loader env-var override silent skip + type coercion | pending | — |
| `RS11` | Rate limiter in-memory isolation (not distributed) | pending | — |
| `RS12` | CLI fleet commands — missing timeout + no-op deployment risk | pending | — |
| `RS13` | React app TypeScript strictness errors (ref prop + null guards) | pending | — |
| `RS14` | OpenAPI contract drift — type coverage gaps + duplicate enums | pending | — |
| `RS15` | Admin API socket timeout on outbound calls (api-client.ts) | pending | — |
| `RS16` | React UI test harness reset audit | pending | — |
| `RS17` | SSE reconnect and live-update regressions | pending | — |
| `RS18` | Surface-aware navigation: sidecar vs hub route gating | pending | — |

**Next Recommended Slice:** `RS2` — Hub trust boundary (highest-severity security item)

---

## RS1 — UI Component Lint + Test Regression Sweep

**Status:** done  
**Date:** 2026-04-17  
**Material progress:** Fixed 2 lint errors + 5 failing tests across 3 source files. Lint clean. All 1312 tests pass.

### Scope

`src/ui/react-app/src/components/ui.tsx`, `src/ui/react-app/src/routes/metrics-page.tsx`, `src/ui/react-app/src/routes/capabilities-page.tsx`, `src/ui/react-app/src/lib/capability-controls.ts`

### Confirmed Bugs Fixed

**Bug 1 — Unused imports in `ui.tsx` (lint errors)**

- **Location:** [src/ui/react-app/src/components/ui.tsx](src/ui/react-app/src/components/ui.tsx#L30)
- **Failure:** `npm run lint` exits non-zero. `META_TEXT_CLASS` and `TABLE_SUBTLE_CLASS` imported but never used.
- **Root cause:** Previous UI refactor removed usages but left the imports.
- **Patch:** Removed both from the import list.

---

**Bug 2 — `Threshold posture` label case mismatch**

- **Location:** [src/ui/react-app/src/routes/metrics-page.tsx:280](src/ui/react-app/src/routes/metrics-page.tsx#L280)
- **Failure:** `renders the metrics route` and `keeps the metrics route mounted` — `findByText('Threshold Posture')` finds nothing.
- **Patch:** `"Threshold posture"` → `"Threshold Posture"`.

---

**Bug 3 — `Needs attention`, `Destination telemetry`, `Scrape endpoints` case mismatches**

- **Location:** [src/ui/react-app/src/routes/metrics-page.tsx:308,333,622](src/ui/react-app/src/routes/metrics-page.tsx#L308)
- **Failure:** `renders the metrics route` fails three text assertions.
- **Patch:** `"Needs attention"` → `"Needs Attention"`, `"Destination telemetry"` → `"Per-Destination Telemetry"`, `"Scrape endpoints"` → `"Scrape Endpoints"`.

---

**Bug 4 — Alert empty state text and button label drift**

- **Location:** [src/ui/react-app/src/routes/metrics-page.tsx:612](src/ui/react-app/src/routes/metrics-page.tsx#L612)
- **Failure:** `surfaces alert posture outages` — expects `"...this metrics snapshot"` and `"Retry loading alerts"`.
- **Patch:** Updated message and button label to match test expectations.

---

**Bug 5 — `whyItMatters` hidden by progressive disclosure; `control.detail` never rendered**

- **Location:** [src/ui/react-app/src/routes/capabilities-page.tsx](src/ui/react-app/src/routes/capabilities-page.tsx#L215) (CapabilityDetail), [capabilities-page.tsx:540](src/ui/react-app/src/routes/capabilities-page.tsx#L540) (action rail)
- **Failure:** (1) `getByText(/Guided setup keeps the five-minute promise/i)` finds nothing — `whyItMatters` was inside collapsed `{open ? ... : null}` which unmounts from DOM. (2) `getByText(/configure a file or error-file path first/i)` finds nothing — `control.detail` for readonly state was never rendered.
- **Patch:** (1) Made `whyItMatters` always visible above disclosure toggle. (2) Added `control.detail` rendering in action rail for `readonly` kind.

### Validation

| Command | Result |
|---------|--------|
| `npm run lint` | **Pass** — 0 errors |
| `npm run build` | **Blocked (pre-existing)** — `audit:gate` CVEs pre-date this run |
| `npm test` | **Pass** — 1312 passed, 0 failed |

---

## RS2 — Hub Trust Boundary (Unauthenticated Registration + SSRF)

**Status:** pending  
**Scope:** `src/hub/server.ts`, `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts`, `openapi/admin-api.yaml`  
**Finding references:** A7, A8  
**Material progress target:** Authentication middleware on all `/hub/*` routes. SSRF deny-list applied before storing or probing any `adminUrl`.

### Pre-audit findings (confirmed by file inspection)

1. **Unauthenticated registration (critical):** `HubServer.registerRoutes()` in `src/hub/server.ts` registers `/hub/register`, `/hub/instances`, and `/hub/push-config` as plain `this.app.post()` / `this.app.get()` calls with no auth middleware or shared-secret check. Any process that can reach the hub port can register itself, enumerate all registered sidecars, and push arbitrary configs to all of them.

2. **SSRF via adminUrl (critical):** `probeInstanceHealth()` calls `apiRequest('/health', 'GET', undefined, { baseUrl: instance.adminUrl })` using the raw URL received in the registration payload. `apiRequest` calls `validateAdminApiUrl` but that function validates URL structure for the admin API — it does not block loopback (`127.x`, `::1`), private RFC1918 ranges, link-local (`169.254.x`), or cloud metadata endpoints (`169.254.169.254`). A rogue client can register `adminUrl: "http://169.254.169.254/latest/meta-data"` and the hub will faithfully probe it.

3. **No validation before push (critical):** `/hub/push-config` fans out new config to all registered instances via their stored `adminUrl` values without re-validating those URLs against any deny-list.

### Planned fixes for RS2

- Add `AETHEROS_HUB_SECRET` env var (or config field `admin.hub.secret`) verified on all `/hub/*` routes via a pre-handler hook.
- Add `validateHubRegistrationUrl()` that rejects non-HTTP(S), embedded credentials, loopback, private ranges, link-local, and cloud metadata endpoints.
- Apply SSRF validator before storing `adminUrl` in `HubInstanceRegistry` and before every probe/fanout call.

### Validation

```bash
npm run lint
npm test -- tests/integration/hub-server.test.ts tests/unit/admin/openapi.test.ts
```

---

## RS3 — Hub Registry Lease/Expiry (Client-Controlled TTL)

**Status:** pending  
**Scope:** `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts`, `src/shared/api-types.ts`  
**Finding reference:** A9  
**Material progress target:** Hub controls the lease window. Server-side clamp on `heartbeatIntervalMs`.

### Pre-audit findings (confirmed by file inspection)

1. **Unbounded client TTL:** `HubInstanceRegistry.register()` in `src/hub/registry.ts:51` stores `heartbeatIntervalMs` from the client payload after normalizing negatives/non-integers, but with no upper bound. `buildExpiry()` at `src/hub/registry.ts:24` uses `record.heartbeatIntervalMs * 2` as the expiry window. A rogue sidecar advertising `heartbeatIntervalMs: 86400000` (24 hours) stays in the registry for 48 hours without a follow-up heartbeat.

2. **`normalizeHeartbeatIntervalMs()` only guards floor:** Guards against `<= 0` and non-integer values but has no maximum.

### Planned fixes for RS3

- Add `HUB_MAX_HEARTBEAT_INTERVAL_MS = 60_000` constant.
- Clamp: `Math.min(normalizedInterval, HUB_MAX_HEARTBEAT_INTERVAL_MS)` before storing.
- Optional: `admin.hub.maxHeartbeatIntervalMs` config for operator tuning.

---

## RS4 — Hub Fanout Timeout + Unbounded Concurrency

**Status:** pending  
**Scope:** `src/hub/server.ts`, `src/cli/api-client.ts`  
**Finding references:** A10, A11, A12  
**Material progress target:** All outbound hub calls have a transport timeout. Concurrent fanout capped at a reasonable limit.

### Pre-audit findings (confirmed by file inspection)

1. **No socket timeout:** `src/cli/api-client.ts:71` creates raw `http.request` / `https.request` with no `timeout` option. A sidecar that accepts the TCP connection and then stalls hangs the hub call indefinitely.

2. **Unbounded `Promise.all()` fanout:** `src/hub/server.ts` uses `Promise.all(this.registry.list().map(...))` — one outbound probe per registered instance, all concurrent. 100 registered sidecars = 100 simultaneous outbound calls per `/hub/instances` or `/hub/push-config` request.

3. **Deprecated `res.on('aborted')` (dead code):** `src/cli/api-client.ts:122` uses `res.on('aborted', ...)`, deprecated in Node ≥16 and removed in Node 18. The `close` event handler at line 128 already covers the disconnection case. This handler is effectively dead code and may suppress errors in future Node versions.

### Planned fixes for RS4

- Add `socketTimeout` option to `apiRequest` using `req.setTimeout()` + `req.destroy()`.
- Cap concurrent fanout at 10 simultaneous probes using inline concurrency limiting or `p-limit`.
- Remove deprecated `res.on('aborted', ...)` handler.

---

## RS5 — Dependency Vulnerability Remediation (audit:gate)

**Status:** pending  
**Scope:** `package.json`, `package-lock.json`  
**Material progress target:** `npm run build` passes. Zero high/critical CVEs in production dependency tree.

### Pre-audit findings

| Package | Vulnerability | Severity | Fix path |
|---------|--------------|----------|----------|
| `fastify ≤5.8.4` | GHSA-247c-9743-5963 — body schema validation bypass via leading space in Content-Type | High | `npm audit fix` (non-breaking) |
| `protobufjs <7.5.5` | GHSA-xq3m-2v4x-88gg — arbitrary code execution via prototype pollution | Critical | `npm audit fix` (non-breaking) |
| `follow-redirects ≤1.15.11` | GHSA-r4q5-vmmm-2653 — auth header leak on redirect | Moderate | `npm audit fix` (non-breaking) |
| `@fastify/static 8.0.0–9.1.0` | GHSA-pr96-94w5-mx2h, GHSA-x428-ghpx-8j92 — path traversal, route guard bypass | Moderate | `npm audit fix --force` (breaking v8→v9) |

**Fix sequence:** Fix `fastify`, `protobufjs`, `follow-redirects` first (non-breaking). Then evaluate `@fastify/static` major bump separately with integration testing.

### Validation

```bash
npm audit --audit-level=high
npm run build
npm test
```

---

## RS6 — Admin OIDC Session Store + Discovery Cache In-Memory Risks

**Status:** pending  
**Scope:** `src/admin/oidc-auth.ts`, `src/admin/auth.ts`  
**Finding references:** A19, A20, A21  
**Material progress target:** OIDC session store has bounded eviction. Discovery cache does not grow unbounded on long-running instances. Concurrent session refresh race is documented or resolved.

### Pre-audit findings (confirmed by file inspection)

1. **Three in-memory global stores (high):** `src/admin/oidc-auth.ts:88-90` declares:
   ```typescript
   const oidcDiscoveryCache = new Map<string, Promise<oidc.Configuration>>();
   const oidcSessionStore = new Map<string, StoredAdminOidcSession>();
   const oidcSessionRefreshes = new Map<string, Promise<StoredAdminOidcSession | null>>();
   ```
   - `oidcSessionStore`: all active OIDC sessions stored in-memory. On a long-running instance, sessions accumulate. There is a `pruneExpiredSessions()` call but it must be called explicitly — if the cleanup task stops, the map grows unbounded.
   - `oidcDiscoveryCache`: keys are `${issuer}:${clientId}`. If an operator reconfigures providers frequently, old discovery entries are never evicted (deleted on error, but successful entries persist).
   - `oidcSessionRefreshes`: concurrent refresh guard. If a refresh Promise never settles (e.g., hung OIDC upstream), the entry stays in the map permanently for that `sessionId`.

2. **Crash = all sessions lost (medium):** All sessions are in-memory. A process restart (crash, OOM kill, deploy) logs out every authenticated user. No persistence layer. Fine for a single-node sidecar; a problem if the admin API is expected to survive restarts.

3. **Concurrent session refresh race (medium):** `src/admin/oidc-auth.ts:627-634` guards against concurrent refresh by checking `oidcSessionStore.get(session.sessionId) === session` (reference equality). A refresh that succeeds between two concurrent callers replaces the session reference in the store. The second caller then falls through to return the new session from the store. Logic appears correct but relies on a non-obvious reference equality check.

### Planned fixes for RS6

- Add `MAX_OIDC_SESSIONS` cap on `oidcSessionStore` to prevent unbounded growth.
- Add TTL-based eviction to `oidcDiscoveryCache` (max age = OIDC provider's cache hint or 1 hour).
- Add `Promise.race([refreshPromise, timeout])` guard in `oidcSessionRefreshes` to prevent hung refresh entries.
- Document that in-memory session store is intentionally ephemeral (add comment).

---

## RS7 — Key Store Atomic Write: Missing fsync Before Rename

**Status:** pending  
**Scope:** `src/admin/key-store.ts`  
**Finding reference:** A22  
**Material progress target:** Key store write is durable. `fsync()` called on temp file before rename. Persist failure rolls back in-memory state.

### Pre-audit findings (confirmed by file inspection)

1. **Missing fsync (high):** `src/admin/key-store.ts:79-80`:
   ```typescript
   fs.writeFileSync(tempFilePath, serialized, 'utf8');
   fs.renameSync(tempFilePath, storePath);
   ```
   `writeFileSync` flushes to the OS buffer but does not guarantee the data has reached disk. On power loss or kernel crash between the write and the rename, the temp file can be lost or the rename can complete to a partial write. The key store would be corrupted or empty on next startup.
   
   Fix: use `fs.fdatasyncSync(fd)` or open the file with `O_SYNC` before renaming.

2. **In-memory/disk divergence on persist failure (medium):** If `writeFileSync` or `renameSync` throws (disk full, permissions), the in-memory key array has already been updated. The in-memory state is ahead of what was persisted. Subsequent reads see the new key but a restart would lose it.

### Planned fixes for RS7

- Open temp file with an fd, call `fs.fdatasyncSync(fd)` before `renameSync`.
- Wrap the persist in try/catch; on failure, roll back in-memory state to the pre-mutation snapshot.

---

## RS8 — Audit Log SIEM Delivery: Fire-and-Forget, No Retry

**Status:** pending  
**Scope:** `src/admin/audit-log.ts`  
**Finding reference:** A23  
**Material progress target:** Failed SIEM webhook deliveries are retried with bounded backoff. Total delivery attempts are bounded. Failure after all retries is recorded in the local audit file.

### Pre-audit findings (confirmed by file inspection)

1. **No retry on webhook failure (high):** `src/admin/audit-log.ts:231-280` — the `flushQueue` function sends batches to the SIEM webhook. If `sendAdminAuditWebhookBatch` throws or returns a non-2xx, the error is logged via `logger?.error(...)` and the loop continues (`continue`). Failed batches are permanently dropped. There is no retry queue, exponential backoff, or dead-letter sink.

2. **Syslog: single 5-second timeout, no retry (medium):** `ADMIN_AUDIT_SIEM_TIMEOUT_MS = 5_000`. Both UDP and TCP syslog have this timeout. No per-entry or per-batch retry if the SIEM is momentarily unavailable.

3. **Audit file rotate/append race (medium):** `src/admin/audit-log.ts` uses `fs.appendFile()`. If file rotation happens concurrently with an append, log lines can split across files or one can be silently dropped. No advisory lock.

4. **SIEM config not re-validated at runtime (low):** SIEM config is validated at startup. If the SIEM endpoint DNS changes mid-runtime, the cached resolved config continues to fail silently.

### Planned fixes for RS8

- Add retry loop (max 3 attempts, 250ms/1s/4s backoff) for webhook SIEM batch delivery.
- On final failure, write the failed batch to the local audit file with a `siem_delivery_failed: true` marker.
- Document that UDP syslog delivery is inherently lossy (no TCP guarantee).

---

## RS9 — Admin Heartbeat Advertised URL + Config Version Silent Failure

**Status:** pending  
**Scope:** `src/admin/server.ts`, `src/admin/hub-heartbeat.ts`, `src/config/schema.ts`  
**Finding references:** A24, A25  
**Material progress target:** `admin.hub.advertisedUrl` config field accepted. Heartbeat uses it when set. `resolveHubConfigVersion` surface error logged, not silently swallowed.

### Pre-audit findings (confirmed by file inspection)

1. **No advertised URL config field (high):** `src/admin/server.ts:52-58` derives `adminUrl` for the heartbeat from the bound address using `buildAdvertisedAdminUrl()`. That function normalizes all loopback-ish hosts to `localhost`. In a containerized fleet where sidecars and the hub run in separate containers, `localhost` inside the sidecar container is not routable from the hub container. There is no `admin.hub.advertisedUrl` config field for an explicit hub-reachable override.

2. **Config version silent catch (medium):** `src/admin/server.ts:52-57`:
   ```typescript
   this.resolveHubConfigVersion = () => {
     try {
       return bootstrap.services.configHistory.getSummary('logging').currentRevisionId;
     } catch {
       return null;
     }
   };
   ```
   If `getSummary` throws (e.g., uninitialized config history service), the heartbeat omits `configVersion` silently. The hub's config-version comparison feature becomes silently inoperative. No log warning.

### Planned fixes for RS9

- Add `admin.hub.advertisedUrl` to the config schema and loader.
- Prefer `advertisedUrl` over derived address in `buildAdvertisedAdminUrl()`.
- Change the silent `catch {}` to `catch (err) { logger.warn(err, 'Could not resolve hub config version'); return null; }`.

---

## RS10 — Config Loader Env-Var Override Silent Skip + Type Coercion

**Status:** pending  
**Scope:** `src/config/loader.ts`  
**Finding references:** A26, A27  
**Material progress target:** Unknown env var override keys emit a warning. Implicit scientific-notation coercion does not corrupt config.

### Pre-audit findings (confirmed by file inspection)

1. **Silent skip on unknown override key (medium):** `src/config/loader.ts:273` — if an env var key resolves to a field not in `ALLOWED_ENV_OVERRIDES`, the override is silently skipped. A typo in an env var name (e.g., `AETHEROS_PROXY_TIMOUT` instead of `AETHEROS_PROXY_TIMEOUT`) produces no warning; the default value is silently used instead. Operators have no way to detect misconfiguration without reading source code.

2. **Implicit scientific notation coercion (medium):** `parseEnvValue()` at `src/config/loader.ts:287` tries `Number()` before returning the string. `Number("1e6")` returns `1000000`. If an operator intends a string "1e6" (e.g., a regex pattern, a tag value), it will be silently coerced to the integer `1000000`.

3. **`ALLOWED_ENV_OVERRIDES` is a static hardcoded whitelist (medium):** New config fields added to the schema do not automatically become overridable via env vars. The whitelist must be manually updated. This is a maintenance gap that will cause silent failures as the schema grows.

### Planned fixes for RS10

- Emit a `logger.warn()` for any `AETHEROS_*` env var that does not map to a known override key.
- Add a `--strict-env` CLI flag (or always-on in non-production) that converts the silent skip to an error.
- Document the coercion behavior in config schema comments.

---

## RS11 — Rate Limiter In-Memory Isolation (Not Distributed)

**Status:** pending  
**Scope:** `src/admin/rate-limit.ts`, `src/admin/auth.ts`  
**Finding reference:** A28  
**Material progress target:** Rate limiter limitations documented. Operators warned when running multiple admin API replicas without a shared rate-limit store.

### Pre-audit findings (confirmed by file inspection)

1. **In-memory only (medium):** `src/admin/rate-limit.ts:22` — `FixedWindowRateLimiter` stores buckets in a `private readonly buckets = new Map<string, FixedWindowRateLimitBucket>()`. Rate limit state is per-process. In a horizontally-scaled deployment (multiple admin API replicas behind a load balancer), each replica has independent buckets. An attacker distributing brute-force attempts across replicas can multiply their per-replica quota by the replica count.

2. **No warning on replica count > 1 (low):** There is no detection or logging of multi-replica deployments that would warn operators about rate-limit isolation.

### Planned fixes for RS11

- Add a config comment and startup log warning: "Rate limiter is in-memory. For distributed deployments, configure an external rate-limit store."
- Document in `docs/SRE_RUNBOOKS.md` that horizontal scaling requires external rate limiting at the load balancer or API gateway layer.
- (Stretch) Add an optional Redis-backed rate limiter implementation.

---

## RS12 — CLI Fleet Commands: Missing Timeout + No-op Deployment Risk

**Status:** pending  
**Scope:** `src/cli/fleet.ts`, `src/cli/api-client.ts`  
**Finding references:** A29, A30  
**Material progress target:** `fleet status` and `fleet apply` have a `--timeout` flag. Targets file validation rejects empty or malformed inputs before any deployment.

### Pre-audit findings (confirmed by file inspection)

1. **No timeout on `fleet status` (medium):** `src/cli/fleet.ts:82-100` — `fleet status` calls `apiRequest` against each target with no timeout option. If a target admin instance is hung or unreachable, the command blocks indefinitely on that target. On large fleets, one hung node stalls the entire status output.

2. **No timeout on `fleet apply` (medium):** Same root cause as above — `fleet apply` distributes config without a per-target timeout. One slow or hung sidecar prevents the apply from completing.

3. **No feedback on large fleets (low):** Both commands emit output only after all targets complete. On 100+ targets, the CLI appears hung with no progress indication. No `--progress` or streaming output option.

### Planned fixes for RS12

- Pass `socketTimeout` to `apiRequest` from fleet commands (default 30s, overridable via `--timeout` flag).
- Validate targets file on load: reject if empty, if no valid targets parse, or if required fields are missing — before initiating any network calls.
- Add per-target result streaming so operators see partial results as they arrive.

---

## RS13 — React App TypeScript Strictness Errors (ref prop + null guards)

**Status:** pending  
**Scope:** `src/ui/react-app/src/routes/metrics-page.tsx`, `src/ui/react-app/src/routes/admin-keys-page.tsx`, `src/ui/react-app/src/components/admin-auth.tsx`  
**Finding references:** A13, A14, A15  
**Material progress target:** `npx tsc --noEmit -p src/ui/react-app/tsconfig.json` exits 0.

### Pre-audit findings (confirmed by file inspection)

Three files have `ref` prop type errors from React 19's changed ref handling. Two additional null-safety violations in `metrics-page.tsx`:

| File | Line | Error |
|------|------|-------|
| `admin-auth.tsx` | 213 | `ref` not assignable on shadcn `Input` — React 19 ref-as-prop requires `forwardRef` wrapper |
| `admin-keys-page.tsx` | 618 | Same — `ref` on shadcn `Input` |
| `metrics-page.tsx` | 675 | Same — `ref` on shadcn `TextInput` |
| `metrics-page.tsx` | 135 | `metricsQuery.data` possibly `undefined` — strict null check |
| `metrics-page.tsx` | 155-156 | `alertsSummary` possibly `null`; `alerts` possibly `undefined` |

**Root cause:** shadcn `Input` and `TextInput` wrap `<input>` but don't expose React 19-compatible `forwardRef`. The React app tsconfig likely has stricter settings than the backend tsconfig used by `npm run build`.

### Planned fixes for RS13

- Update shadcn `Input` and `TextInput` wrappers to use `React.forwardRef` pattern or the React 19 `ref`-as-prop pattern.
- Add null/undefined guards at `metrics-page.tsx:135` and `:155-156`.

---

## RS14 — OpenAPI Contract Drift: Type Coverage Gaps + Duplicate Enums

**Status:** pending  
**Scope:** `openapi/admin-api.yaml`, `src/shared/api-types.ts`, `tests/unit/shared/api-types.test.ts`  
**Finding references:** A31, A32  
**Material progress target:** All request/response types verified against OpenAPI. No duplicate enum definitions. Breaking-change test passes.

### Pre-audit findings (confirmed by file inspection)

1. **Incomplete type coverage assertions (medium):** `tests/unit/shared/api-types.test.ts` verifies ~20 type shape assertions. Several types are not covered: `ConfigValidateRequest`, `ConfigImportRequest`, and the full hub payload types. Drift between spec and generated TypeScript can go undetected until a consumer hits a runtime error.

2. **Enum duplication risk (medium):** `openapi/admin-api.yaml:2268` and `src/config/schema.ts` both define the admin role enum `[admin, viewer]`. The syslog facility code enum also appears in both the YAML and in `src/admin/audit-log.ts`. Both must stay in sync manually. No codegen enforcement.

3. **No codegen pipeline (low):** TypeScript types are hand-written against the OpenAPI spec. There is a `tests/unit/packaging/openapi-breaking-check.test.ts` but it tests backward compatibility of the spec itself, not spec-to-TypeScript alignment.

### Planned fixes for RS14

- Add type assertions for `ConfigValidateRequest`, `ConfigImportRequest`, and hub payload types to `api-types.test.ts`.
- Deduplicate enum definitions — single source in `openapi/admin-api.yaml`, consumed or re-exported in TypeScript.

---

## RS15 — Admin API Socket Timeout on Outbound Calls

**Status:** pending  
**Scope:** `src/cli/api-client.ts`  
**Finding reference:** A12 (partially overlaps RS4)  
**Material progress target:** All `apiRequest` callers that are not hub fanout (i.e., CLI commands, health checks, direct admin calls) also have a transport timeout.

### Pre-audit findings

This slice isolates the `apiRequest` timeout gap from the hub fanout concern in RS4. The hub fanout is one consumer of `apiRequest`, but CLI commands (`aetheros admin status`, `aetheros admin config get`, etc.) are also consumers and face the same hung-connection risk.

The `res.on('aborted', ...)` dead code at `src/cli/api-client.ts:122` is cleaned up here if not already done in RS4.

---

## RS16 — React UI Test Harness Reset Audit

**Status:** pending  
**Scope:** `tests/unit/ui-react/test-helpers.tsx`, `tests/unit/ui-react/operator-ui-auth.test.tsx`, `tests/unit/ui-react/operator-ui-shell.test.tsx`  
**Finding reference:** F9 from PROGRESS_TRACKER.md  
**Material progress target:** `resetOperatorUiTestState()` is self-contained across suite orderings. All focused runs of auth and shell suites pass.

### Pre-audit findings

1. **Current state (2026-04-17):** Full test run passes. `operator-ui-auth.test.tsx` and `operator-ui-shell.test.tsx` both pass (1312 total). The `window.localStorage.clear is not a function` error reported in PROGRESS_TRACKER.md F9 is not reproducible.

2. **Remaining fragility:** `resetOperatorUiTestState()` calls `vi.unstubAllGlobals()` then `window.localStorage.clear()`. After unstub, jsdom restores real `localStorage` which is callable — so the sequence is correct. However, `window.history.replaceState({}, '', '/ui/')` assumes jsdom history. Low risk.

**Assessment:** F9 likely resolved by a prior run. Verify with isolated focused runs: `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx`.

---

## RS17 — SSE Reconnect and Live-Update Regressions

**Status:** pending  
**Scope:** `src/ui/react-app/src/lib/sse-bridge.tsx`, `tests/unit/ui-react/operator-ui-shell.test.tsx`  
**Finding reference:** F10 from PROGRESS_TRACKER.md  
**Material progress target:** All SSE shell tests pass in isolated run. Buffer overflow path verified.

### Pre-audit findings

1. **Current state (2026-04-17):** All SSE-related shell tests pass. `surfaces SSE reconnect state and resyncs live queries`, `stops authenticated SSE reconnect attempts after 20 consecutive failures`, and `drops oversized authenticated SSE buffers and reconnects instead of holding them in memory` all pass.

2. **Assessment:** F10 appears resolved. Verify with: `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx`.

---

## RS18 — Surface-Aware Navigation: Sidecar vs Hub Route Gating

**Status:** pending  
**Scope:** `src/ui/react-app/src/navigation-model.ts`, `src/ui/react-app/src/shell.tsx`, `src/hub/server.ts`  
**Finding reference:** A18  
**Material progress target:** Sidecar deployments hide Fleet-only nav items. Hub deployments hide sidecar-only items. Unsupported deep links redirect with explanatory copy.

### Pre-audit findings

1. **No surface awareness (high):** The navigation model does not differentiate between sidecar and hub deployments. All routes are visible regardless of which surface the user is on. A sidecar deployment shows "Fleet" and hub-specific routes that will 404 when navigated to.

2. **No mode flag in API responses (medium):** The admin API does not currently expose a `mode: "sidecar" | "hub"` field in its health or info endpoints that the React shell could use to conditionally render navigation.

### Planned fixes for RS18

- Add `mode` field to admin API `/health` response.
- In `navigation-model.ts`, mark each route with its required surface (`sidecar`, `hub`, `both`).
- In `shell.tsx`, filter nav items based on the `mode` from the health response.
- Add a redirect with explanatory copy for unsupported routes.

---

## Overall Findings Register

| ID | Category | File | Issue | Severity | Slice |
|----|----------|------|-------|----------|-------|
| `A1` | Dead import | `src/ui/react-app/src/components/ui.tsx:30` | `META_TEXT_CLASS`, `TABLE_SUBTLE_CLASS` imported but never used | Lint error | **Fixed RS1** |
| `A2` | String drift | `src/ui/react-app/src/routes/metrics-page.tsx:280` | `"Threshold posture"` → `"Threshold Posture"` | Test regression | **Fixed RS1** |
| `A3` | String drift | `src/ui/react-app/src/routes/metrics-page.tsx:308,333,622` | `"Needs attention"`, `"Destination telemetry"`, `"Scrape endpoints"` case wrong | Test regression | **Fixed RS1** |
| `A4` | String drift | `src/ui/react-app/src/routes/metrics-page.tsx:612` | Alert empty-state copy and retry button label drifted from tests | Test regression | **Fixed RS1** |
| `A5` | Missing impl | `src/ui/react-app/src/routes/capabilities-page.tsx` (action rail) | `control.detail` for `readonly` state never rendered | Missing feature | **Fixed RS1** |
| `A6` | Hidden content | `src/ui/react-app/src/routes/capabilities-page.tsx` (CapabilityDetail) | `help.whyItMatters` hidden inside collapsed disclosure — unmounted from DOM | UX bug + test regression | **Fixed RS1** |
| `A7` | Security — SSRF | `src/hub/server.ts:69`, `src/hub/registry.ts` | Registered `adminUrl` probed without SSRF deny-list | Critical | RS2 pending |
| `A8` | Security — auth | `src/hub/server.ts` | `/hub/register`, `/hub/instances`, `/hub/push-config` have no authentication | Critical | RS2 pending |
| `A9` | Security — TTL | `src/hub/registry.ts:24,51` | Lease expiry driven by client-reported `heartbeatIntervalMs`, no upper bound | High | RS3 pending |
| `A10` | Runtime — timeout | `src/cli/api-client.ts:71` | No socket timeout on outbound calls; hung sidecar stalls fleet operation | High | RS4 pending |
| `A11` | Runtime — concurrency | `src/hub/server.ts` | Unbounded `Promise.all()` fanout — one probe per registered instance, all concurrent | High | RS4 pending |
| `A12` | Dead code | `src/cli/api-client.ts:122` | `res.on('aborted', ...)` deprecated Node API — removed in Node 18 | Low | RS4 / RS15 |
| `A13` | TS strictness | `src/ui/react-app/src/routes/metrics-page.tsx:135,155,675` | `metricsQuery.data` possibly undefined; `alertsSummary` null; `ref` type error | TS error | RS13 pending |
| `A14` | TS strictness | `src/ui/react-app/src/components/admin-auth.tsx:213` | `ref` prop type error on shadcn `Input` | TS error | RS13 pending |
| `A15` | TS strictness | `src/ui/react-app/src/routes/admin-keys-page.tsx:618` | `ref` prop type error on shadcn `Input` | TS error | RS13 pending |
| `A16` | CVE — critical | `package.json` (`protobufjs`) | `protobufjs <7.5.5` critical RCE via prototype pollution | Critical | RS5 pending |
| `A17` | CVE — high | `package.json` (`fastify`) | `fastify ≤5.8.4` high-severity body schema bypass | High | RS5 pending |
| `A18` | UI/backend gap | `src/ui/react-app/src/navigation-model.ts` | Navigation not surface-aware; sidecar shows Fleet routes that 404 on hub | High | RS18 pending |
| `A19` | Security — session | `src/admin/oidc-auth.ts:89` | `oidcSessionStore` in-memory global; crash = all sessions lost; unbounded growth | High | RS6 pending |
| `A20` | Memory leak | `src/admin/oidc-auth.ts:88` | `oidcDiscoveryCache` never evicted — grows unbounded on long-running instances | Medium | RS6 pending |
| `A21` | Race condition | `src/admin/oidc-auth.ts:90,627` | `oidcSessionRefreshes` entry never cleaned if refresh Promise hangs | Medium | RS6 pending |
| `A22` | Data integrity | `src/admin/key-store.ts:79-80` | No `fsync()` before rename — key store can be lost on power-loss or crash | High | RS7 pending |
| `A23` | Reliability | `src/admin/audit-log.ts:231-280` | SIEM webhook delivery has no retry — failed batches permanently dropped | High | RS8 pending |
| `A24` | Deployment gap | `src/admin/hub-heartbeat.ts`, `src/config/schema.ts` | No `admin.hub.advertisedUrl` config — loopback normalization breaks containers | High | RS9 pending |
| `A25` | Silent failure | `src/admin/server.ts:52-57` | `resolveHubConfigVersion` silently returns null; config version sync silently broken | Medium | RS9 pending |
| `A26` | Observability | `src/config/loader.ts:273` | Unknown env var override keys silently skipped — typos undetectable | Medium | RS10 pending |
| `A27` | Type coercion | `src/config/loader.ts:287` | `parseEnvValue` coerces `"1e6"` to `1000000` — string values using scientific notation corrupted | Medium | RS10 pending |
| `A28` | Security — rate limit | `src/admin/rate-limit.ts:23` | `FixedWindowRateLimiter` is per-process; multi-replica deployments multiply attacker quota | Medium | RS11 pending |
| `A29` | Runtime — timeout | `src/cli/fleet.ts:82-100` | `fleet status` and `fleet apply` have no per-target timeout — one hung node blocks all | Medium | RS12 pending |
| `A30` | Reliability | `src/cli/fleet.ts` | Targets file not validated before apply — empty/malformed file produces silent no-op | Medium | RS12 pending |
| `A31` | Contract drift | `src/shared/api-types.ts`, `openapi/admin-api.yaml` | `ConfigValidateRequest`, `ConfigImportRequest`, hub types not in shape assertions | Medium | RS14 pending |
| `A32` | Duplication | `openapi/admin-api.yaml:2268`, `src/config/schema.ts` | Admin role enum and syslog facility enum defined in both spec and TypeScript | Low | RS14 pending |

---

## Next Recommended Slice

**RS2 — Hub Trust Boundary (Unauthenticated Registration + SSRF)**

A7 + A8 together create an attack surface reachable without credentials: register a crafted `adminUrl`, trigger SSRF probes to internal network endpoints, enumerate all registered sidecars, push arbitrary config to all of them. Fix before any fleet feature work.

Validation:
```bash
npm run lint
npx vitest run tests/integration/hub-server.test.ts tests/unit/admin/openapi.test.ts
npm test
```
