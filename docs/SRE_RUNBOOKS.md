# Aetheros SRE Runbooks

Aetheros runs as a single Node.js sidecar process with two HTTP servers by default:

- Proxy server on `server.port` (default `3000`) for application traffic.
- Admin server on `admin.port` (default `9090`) for `/health`, `/plugins/logging`, `/metrics/*`, `/events/*`, `/rules`, `/config`, `/ui`, `/ui-legacy`, `/sse`, and `/api-docs`.

The proxy and admin surfaces are separate listeners in the same process. A degraded delivery destination should not stop request proxying, but a full process crash or restart affects both surfaces.

## Core Signals

- Delivery health and per-destination runtime: `GET /plugins/logging`
- Delivery metrics snapshot: `GET /metrics/json`
- Alert posture and remediation guidance: `GET /metrics/alerts`
- Recent canonical events: `GET /events/recent`
- Spillover and backlog posture: `GET /plugins/logging` and the Spillover page in `/ui`
- Runtime controls: `POST /plugins/logging/runtime/actions/:action`
- Readiness checks: `POST /plugins/logging/preflight`
- Config history and rollback: `GET /plugins/logging/config/history`, `GET /plugins/logging/config/history/diff`, `POST /plugins/logging/config/history/:revisionId/rollback`

For authenticated environments, send `Authorization: Bearer <key>` or `X-API-Key: <key>` to the admin API. Mutating endpoints always require auth when admin auth is enabled. Aetheros also requires auth for the non-mutating `POST /plugins/logging/preflight` and `POST /config/import` workflows whenever admin auth is enabled.

## Current Fleet Hub Caveats

The standalone fleet hub is useful today, but it is not yet an enterprise-grade management plane. Operate it with these current constraints in mind:

- Hub inventory is in-memory only and rebuilds from fresh sidecar heartbeats after a hub restart.
- Registered instance expiry currently derives from the sidecar-reported `heartbeatIntervalMs`, so stale-record eviction is not yet fully hub-owned.
- `/hub/instances` performs live best-effort probes and current fanout paths use synchronous outbound calls, so unreachable or large fleets can make hub reads and pushes noticeably slow.
- Keep `aetheros hub start` on trusted/private networks only until the fleet auth and hardening backlog lands.

## Runbook: Delivery Degradation And Recovery

### Symptoms

- `/metrics/alerts` shows warning or critical delivery alerts.
- `runtime.deliveryHealth` or a destination runtime record reports `retrying` or `degraded`.
- Queue depth, spillover depth, replay lag, or consecutive failures are rising.
- `lastError` and `lastErrorAt` keep updating for the same destination.

### Immediate Triage

1. Identify the affected channel and destination from `/ui`, `GET /plugins/logging`, or `GET /metrics/json`.
2. Check whether the problem is isolated to one destination or shared across multiple outputs.
3. If the destination is clearly unhealthy and backlog is growing, pause it to stop active retry churn while you investigate.

Example pause request:

```json
POST /plugins/logging/runtime/actions/pause
{
  "channel": "default",
  "transport": "http",
  "destinationId": "datadog-shared"
}
```

Pausing does not stop request handling. Events continue to queue and then follow the configured overflow or spillover policy.

### Diagnosis

1. Inspect `lastError`, `consecutiveFailures`, `secretPosture`, `queueSize`, and `spillover` for the destination.
2. Run a readiness check to verify config validity, secret posture, spillover readiness, and optional destination connectivity.
3. Run a targeted delivery test once connectivity and credentials look healthy.

Example live-config preflight request:

```json
POST /plugins/logging/preflight
{
  "includeConnectivity": true,
  "maxConnectivityChecks": 1
}
```

To preflight a draft before apply, include a `config` object containing the candidate logging config in the same request body. `/plugins/logging/preflight` does not accept per-destination `targets`; it evaluates the active logging config by default and bounds remote probes with `includeConnectivity` and `maxConnectivityChecks`.

Example delivery test request:

```json
POST /plugins/logging/runtime/actions/test
{
  "channel": "default",
  "transport": "http",
  "destinationId": "datadog-shared"
}
```

### Recovery

1. Fix the downstream problem:
   - wrong URL or routing
   - missing or rotated auth secret
   - missing CA, cert, or key
   - downstream outage or DNS/network issue
2. Resume the destination if it was paused.
3. Flush queued traffic.
4. Replay disk spillover only after the destination is healthy again.

Example recovery sequence:

```json
POST /plugins/logging/runtime/actions/resume
{
  "channel": "default",
  "transport": "http",
  "destinationId": "datadog-shared"
}
```

```json
POST /plugins/logging/runtime/actions/flush
{
  "channel": "default",
  "transport": "http",
  "destinationId": "datadog-shared"
}
```

```json
POST /plugins/logging/runtime/actions/replay
{
  "channel": "default",
  "transport": "http",
  "destinationId": "datadog-shared"
}
```

### Verify Recovery

- `health` returns to `healthy`.
- `queueSize`, `queuedBytes`, and spillover counts trend back toward zero.
- `lastSuccessAt` advances.
- `/metrics/alerts` clears or drops back to expected noise levels.

## Runbook: Spillover Exhaustion And Purge

### Symptoms

- Spillover utilization is near 100%.
- `/metrics/alerts` reports `spilloverDepthPct` or `replayLagMs`.
- Spillover Ops shows `saturated` or `backlogged`.
- `storedItems`, `storedBytes`, or `oldestStoredAgeMs` continue increasing.

### Safe Response

1. Do not purge first unless you have explicitly decided to lose backlog.
2. Stabilize the downstream destination.
3. Pause the destination only if active retrying is making diagnosis harder.
4. Replay backlog after the destination is healthy.

### When Purge Is Appropriate

- The downstream destination is permanently retired.
- The backlog is known to be disposable.
- You are deliberately trading data loss for capacity recovery.

Aetheros requires explicit confirmation for destructive purge operations:

- `confirmPurge: true` is always required.
- `confirmAll: true` is also required when purging more than one destination at once.

Targeted purge example:

```json
POST /plugins/logging/runtime/actions/purge
{
  "channel": "default",
  "transport": "http",
  "destinationId": "elastic-shared",
  "confirmPurge": true
}
```

Transport-wide purge example:

```json
POST /plugins/logging/runtime/actions/purge
{
  "channel": "default",
  "transport": "http",
  "confirmPurge": true,
  "confirmAll": true
}
```

### Verify After Replay Or Purge

- `storedItems` and `storedBytes` shrink as expected.
- `replaying` returns to `false`.
- `oldestStoredAgeMs` drops.
- Queue and alert posture returns to nominal.

## Runbook: Admin API Or UI Unavailability

### Symptoms

- `GET /health` on the admin port fails.
- `/ui` does not load.
- `/ui` returns a `503` page that says the React UI assets are not built.
- Mutating requests fail with `401` after auth or mTLS changes.

### Triage Matrix

- `401 Unauthorized`: API key mismatch, missing auth header, or mTLS client certificate mismatch.
- TLS handshake failure on the admin port: broken `admin.auth.mtls` cert, key, or CA configuration.
- `503` with UI build warning: `dist/operator-ui/index.html` is missing on disk.
- Connection refused or timeout on admin port while proxy traffic still flows: admin listener problem or port-level network policy problem.
- Proxy and admin both unavailable: process-level failure, restart loop, or host issue.

For fleet hub deployments, also check:

- whether sidecars registered `localhost` or another non-routable `adminUrl`
- whether the hub can actually reach the advertised admin endpoint from its own network namespace
- whether a slow or hung sidecar is stalling `/hub/instances` or `/hub/push-config`

### Recovery Steps

1. Confirm whether proxy traffic is still flowing through the proxy port.
2. Check whether admin auth was recently enabled or rotated.
3. If mTLS is configured, verify server cert, key, CA, and the client certificate presented by operators.
4. If the UI build is missing in a source checkout, rebuild assets with `npm run ui:build`.
5. Restart Aetheros if the admin listener failed after a cert or config change and cannot recover in place.

### Verify Recovery

- `GET /health` succeeds on the admin port.
- `/ui` and `/api-docs` load from the admin port.
- Mutating requests succeed with the expected auth method.
- Proxy traffic still flows after any admin-side restart.

## Runbook: Config Rollback

### Scope

Config history and rollback cover the logging plugin configuration stored in the plugin registry. Runtime updates to global proxy settings only support `proxy.timeout` and are not versioned by the config-history system.

### Steps

1. List logging config history.
2. Compare the current revision with the candidate rollback target.
3. Roll back to the chosen revision.
4. Verify runtime state, metrics, and recent events after rollback.

History request:

```http
GET /plugins/logging/config/history
```

Diff request:

```http
GET /plugins/logging/config/history/diff?from=current&to=logging-cfg-12
```

Rollback request:

```json
POST /plugins/logging/config/history/logging-cfg-12/rollback
{
  "actor": "operator-ui",
  "changeSummary": "Rollback after delivery regression"
}
```

### Notes

- History is bounded to 50 revisions per plugin.
- History is kept in process memory and is cleared on restart.
- Admin responses redact secret values, but inline secrets still exist in memory if you store them inline instead of using env or file references.
- Rolling back to the current revision returns an error instead of creating a no-op revision.

## Runbook: Certificate Rotation

### Admin API mTLS Or HTTPS Material

1. Replace the files or env-backed values referenced by `admin.auth.mtls`.
2. Restart Aetheros so the Fastify admin server rebuilds its HTTPS listener.
3. Verify `GET /health` and a mutating authenticated request with the new client certificate or API key.

There is no hot reload for the admin listener's TLS material.

### Outbound Delivery TLS Or Auth Material

1. Rotate the files or env vars referenced by the affected HTTP, OTLP, or buffered-http destination.
2. Reapply the logging plugin config or restart Aetheros so delivery dispatchers are rebuilt with the new material.
3. Run preflight or delivery `test`.
4. Resume and replay backlog if the destination had been paused or degraded.

### Rotation Safety Notes

- If a destination has `spillover.purgeOnStartup: true`, restarting Aetheros will discard persisted spillover for that destination.
- Reapply or restart before running `flush` or `replay`, otherwise Aetheros continues using the previously resolved secret material.
- Prefer file or env references so rotation does not require writing new secret values into config history.
