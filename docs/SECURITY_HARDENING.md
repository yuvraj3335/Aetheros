# Aetheros Security Hardening Guide

This guide covers the shipped hardening surfaces in Aetheros's enterprise architecture: admin API authentication, admin auth audit logging, admin rate limiting, optional admin mTLS, outbound delivery TLS, network segmentation, and secret handling.

## Baseline Hardening Checklist

- Enable admin API authentication with at least one API key.
- Use separate `viewer` and `admin` API keys when dashboards or read-only automation do not need mutation access.
- Keep the default loopback-only admin bind (`admin.host: 127.0.0.1`) unless you intentionally need remote operator access.
- Keep the default admin rate limits unless a trusted automation path requires different thresholds.
- Turn on `requireAuthForReads` if the admin port is reachable outside a localhost-only environment.
- Keep Aetheros's first-party browser auth on the shipped header-based API-key flow. If you front the admin UI with cookie-backed SSO or any other automatically attached browser credential, enforce CSRF protections at that upstream layer.
- Enable admin mTLS for shared or untrusted networks.
- Bind the admin server to a private interface or protect it with network policy.
- Prefer env or file references for auth and TLS material instead of inline secrets.
- Ship the admin server logs to a durable sink or SIEM so auth audit events survive sidecar restarts.
- Enable TLS verification for outbound HTTP and OTLP destinations unless you have a documented exception.
- Restrict filesystem permissions for spillover paths and certificate files.
- Review config history and admin auth audit logs for authenticated actor identity, failed attempts, and rate-limit triggers after changes.

## Admin API Authentication

Aetheros supports:

- `Authorization: Bearer <key>`
- `X-API-Key: <key>`
- optional mTLS identity on the admin port

If auth is configured, Aetheros authenticates every mutating endpoint plus two protected non-mutating workflows: `POST /plugins/logging/preflight` and `POST /config/import`. Read endpoints, UI/SSE routes, and read-style preview/test POST workflows follow `admin.auth.requireAuthForReads` instead.
If both API keys and admin mTLS are configured, either a valid API key or a trusted client certificate can authenticate the request.

API-key roles:

- `admin`: full control-plane access, including config changes, rule mutation, runtime actions, and destructive operations
- `viewer`: read access only; viewer keys can read every endpoint and can use authenticated non-mutating workflows such as `POST /config/import`, but Aetheros returns `403` for mutating operations
- admin mTLS identities currently map to `admin` access; certificate role-mapping is not part of the shipped P82-T2 scope

Secure-by-default posture:

- Aetheros now binds the admin server to `127.0.0.1` by default, even when auth is not configured.
- This preserves zero-config local `npx aetheros` workflows while reducing accidental admin exposure on shared networks.
- To expose the admin surface beyond loopback, set `admin.host` explicitly (for example `0.0.0.0`) and enable admin auth before doing so.

Recommended config:

```yaml
admin:
  port: 9090
  host: '127.0.0.1'
  enabled: true
  http:
    bodyLimitBytes: 1048576
    cors:
      allowedOrigins:
        - 'https://ops.example.com'
  rateLimit:
    global:
      maxRequests: 600
      windowMs: 60000
    authFailures:
      maxFailures: 5
      windowMs: 300000
  auth:
    apiKeys:
      - name: 'ops-primary'
        role: 'admin'
        valueEnv: 'AETHEROS_ADMIN_API_KEY'
      - name: 'ops-viewer'
        role: 'viewer'
        valueEnv: 'AETHEROS_ADMIN_VIEWER_API_KEY'
    requireAuthForReads: true
    mtls:
      certFile: './certs/admin-server.pem'
      keyFile: './certs/admin-server-key.pem'
      caFile: './certs/admin-clients-ca.pem'
```

Role guidance:

- Keep the browser operator UI on a `viewer` key unless that operator truly needs apply/rollback/runtime-control access.
- Reserve `admin` keys for change workflows, break-glass operators, or tightly scoped automation.
- If you omit `role`, Aetheros defaults the API key to `admin` so existing configs and `AETHEROS_ADMIN_API_KEY` bootstraps stay compatible.

## Browser Auth CSRF Threat Model

Aetheros's shipped browser auth flow is intentionally header-based, not cookie-based.

Evidence anchors:

- The operator enters the admin API key manually and Aetheros stores it under `aetheros.adminApiKey` in `window.sessionStorage` only (`src/ui/react-app/src/lib/admin-auth.ts`).
- The React API client and authenticated SSE bridge attach that credential through explicit JavaScript-set `X-API-Key` headers (`src/ui/react-app/src/lib/api.ts`, `src/ui/react-app/src/lib/sse-bridge.tsx`).
- The browser auth dialog explicitly documents that Aetheros does not create cookies or server-side sessions for this flow (`src/ui/react-app/src/components/admin-auth.tsx`).

Threat-model summary:

- **Classic CSRF against Aetheros's first-party browser auth is mitigated by design.** A malicious third-party site cannot read `sessionStorage` for the Aetheros origin, cannot cause the victim browser to add `X-API-Key` or `Authorization` on a form/image/navigation request, and cannot successfully send those custom headers from cross-origin JavaScript because the same-origin policy and Aetheros's restrictive CORS policy block that path. There is no Aetheros-issued cookie or server-side browser session for a CSRF attack to ride.
- **JS-initiated same-origin requests are the trust boundary.** Mutation requests succeed only when JavaScript already running on the Aetheros origin can read the saved key and attach it explicitly. If an attacker gains same-origin script execution, that becomes an XSS/session-theft problem rather than a CSRF problem.
- **Read exposure is separate from CSRF.** If `admin.auth.requireAuthForReads` is disabled, cross-site navigation can still hit unauthenticated read endpoints or the UI shell. That is a control-plane exposure issue, not a bypass of the header-based mutation flow. Enable `requireAuthForReads` whenever the admin surface is reachable beyond loopback-only localhost access.
- **Upstream browser auth changes the threat boundary.** Aetheros also supports deployments where the browser is authenticated upstream through trusted client certificates or a reverse proxy. If that upstream path relies on cookies, browser-managed client certificates, or another credential the browser attaches automatically, CSRF risk moves to that upstream layer because Aetheros is no longer the component deciding whether the credential is ambient or explicit.

Required deployment posture:

- Keep the first-party Aetheros browser flow on explicit header-based API keys whenever possible.
- Treat `@fastify/cors` as a JavaScript access control, not as a complete CSRF defense. CORS helps stop cross-origin JS from adding custom auth headers, but it does not replace deliberate auth design.
- If you front Aetheros with cookie-backed SSO or any other ambient browser credential, add CSRF protection at that front door before exposing mutating browser workflows. Acceptable controls include proxy-side Origin/Referer enforcement, SameSite cookies plus explicit unsafe-method checks, or proxy-issued CSRF tokens.
- If Aetheros ever introduces its own cookies or another automatically attached browser credential in the future, CSRF protection becomes mandatory inside Aetheros itself. The acceptable implementation options are the ones tracked in the roadmap: origin enforcement, double-submit cookies, or CSRF tokens.

Supporting artifact:

- See `docs/aetheros-threat-model.md` for the scoped browser-auth threat model captured for `P82-T3`.

## Admin HTTP Surface Hardening

Aetheros now hardens the admin HTTP surface in three ways:

- `@fastify/cors` is enabled with a restrictive default policy: the admin server only reflects same-origin browser requests unless you explicitly allow additional origins through `admin.http.cors.allowedOrigins`.
- Standard response hardening headers are set on the admin surface: `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a default `Content-Security-Policy` that blocks framing and limits scripts to `self`, and `Strict-Transport-Security` whenever the admin server itself is running with TLS.
- The Fastify admin app now uses an explicit body-size limit so oversized config-import or mutation payloads fail early with `413`.

Recommended posture:

- Keep the default same-origin-only CORS behavior if the UI and API stay on the same origin.
- Add `admin.http.cors.allowedOrigins` only for known operator origins such as a management-plane reverse proxy.
- Keep `admin.http.bodyLimitBytes` at 1 MiB unless you have a concrete import workflow that needs more headroom.

Example override:

```yaml
admin:
  http:
    bodyLimitBytes: 2097152
    cors:
      allowedOrigins:
        - 'https://ops.example.com'
        - 'https://aetheros-admin.internal.example'
```

## Current Fleet Hub Security Caveat

The standalone fleet hub (`aetheros hub start`) is not yet security-equivalent to the admin server.

Current behavior:

- the hub accepts anonymous registration, inventory, and fanout requests today
- the hub stores sidecar-supplied `adminUrl` values and later probes or pushes config to them
- the hub does not yet share the admin server's auth and HTTP-hardening stack

Operational guidance:

- keep the hub loopback-only or on a trusted private operator network
- do not expose it beyond that boundary until the `P136` and `P139` backlog work lands
- treat sidecar-reported `adminUrl` values as untrusted input even on internal networks

## Admin API Rate Limiting

Aetheros now ships two in-memory fixed-window rate limiters on the admin surface:

- `admin.rateLimit.global`: 600 requests per 60 seconds across the admin server by default
- `admin.rateLimit.authFailures`: 5 failed authentication attempts per source IP per 5 minutes by default

Both limiters return `429` and set `Retry-After` so callers can back off cleanly.

Use overrides when operator automation needs different thresholds:

```yaml
admin:
  rateLimit:
    global:
      maxRequests: 1200
      windowMs: 60000
    authFailures:
      maxFailures: 10
      windowMs: 900000
```

Disable a limiter only when the admin port is already protected by tighter upstream controls:

```yaml
admin:
  rateLimit:
    global:
      enabled: false
    authFailures:
      enabled: false
```

Because Aetheros runs as a single-process sidecar, these counters are process-local and reset on restart.

## Admin Auth Audit Logging

Aetheros now emits structured auth audit events through a dedicated `audit` child logger on the admin server logger.

The admin auth layer logs:

- successful authentication with the resolved actor, auth method, key name or certificate CN, and source IP
- failed authentication with the failure reason, attempted method, and source IP
- rate-limit triggers for both the global admin limiter and the repeated-auth-failure limiter

Recommended practice:

- forward admin logs to your central log platform or SIEM so auth history survives process restarts
- alert on repeated `admin.auth.failure` or `admin.auth.rate_limit` events from the same source IP
- correlate auth audit events with config-history revisions when reviewing high-risk changes

## Admin mTLS

- When `admin.auth.mtls` is configured, the admin server listens with HTTPS options built from the same secret-resolution path used by outbound delivery TLS.
- Client certificates must chain to the configured CA and present a usable common name for identity.
- There is no hot reload for admin TLS material. Restart Aetheros after rotating the server cert, key, or CA.

### Why `rejectUnauthorized: false` Is Intentional

Aetheros intentionally sets `requestCert: true` and `rejectUnauthorized: false` on the admin HTTPS server when `admin.auth.mtls` is configured.

This is not a trust bypass. It is how Aetheros keeps the trust decision in the admin auth layer instead of letting Node terminate the TLS connection before Fastify can apply the product's normal authentication flow.

The security invariants are:

- Node still validates the presented client certificate against the configured CA and records the result on `request.raw.socket.authorized`.
- Aetheros only accepts mTLS identity inside `registerAdminSecurity` in `src/admin/auth.ts`.
- `extractMtlsIdentity` immediately returns `null` unless `socket.authorized === true`.
- Aetheros also requires a non-empty peer certificate common name before it sets `request.adminAuth`.
- If any of those checks fail, the request remains unauthenticated and protected routes return `401`.

In practice, this means an untrusted client can reach the Fastify handler, but it is never treated as an authenticated operator. The request either succeeds through another configured auth path (for example a valid API key when both modes are enabled) or it fails with the same JSON auth response the rest of the admin surface uses.

This pattern exists for two reasons:

- Aetheros can return a consistent `401` JSON error for missing, invalid, or CN-less client certificates instead of failing earlier with a transport-level reset.
- Deployments that allow either API-key auth or trusted client-certificate auth can keep both checks on the same HTTPS listener.

Use admin mTLS when:

- multiple teams can reach the admin port
- the admin UI and API cross host or namespace boundaries
- compliance requires certificate-based operator identity

## Network Segmentation

Recommended deployment posture:

- Expose the proxy port only to the traffic sources that should pass through Aetheros.
- Expose the admin port only to operator networks, localhost, or a tightly controlled management plane.
- Treat `/ui`, `/ui-legacy`, `/api-docs`, `/sse`, `/events/*`, and `/plugins/logging` as sensitive admin surfaces because they expose runtime posture and recent log data.
- Do not publish the admin port directly to the public internet.

Good patterns:

- bind admin to `127.0.0.1` behind an SSH tunnel or local reverse proxy
- keep admin on a cluster-internal service with policy-limited ingress
- separate proxy and admin network paths even though they run in the same process

## Secret Management

Aetheros supports inline, env-backed, and file-backed secret material for:

- admin API keys
- outbound HTTP auth
- outbound OTLP auth
- outbound TLS CA, cert, key, and passphrase
- admin mTLS CA, cert, key, and passphrase

Recommended practice:

- Prefer env or file references over inline secrets.
- Use separate env vars per destination or trust domain.
- Lock down certificate and key files to the Aetheros runtime user.
- Reapply logging config or restart Aetheros after rotating outbound secret material so dispatchers are rebuilt with the new values.

What Aetheros exposes back to operators:

- redacted config values
- secret posture health summaries
- missing-env or unreadable-file remediation guidance

What Aetheros does not expose:

- raw secret values through the admin API or UI

## Outbound Delivery TLS

Use outbound TLS controls for HTTP, OTLP, and buffered-http sinks:

- `verify`
- custom CA
- client cert and key for mTLS
- `serverName` override when required

Recommended posture:

- keep `verify` enabled unless you have a documented exception
- use custom CA bundles for private PKI
- use client certs only where required
- verify secret posture in `/plugins/logging`, `/metrics/alerts`, or the Outputs and Delivery UI before replaying backlog

## Audit And Change Control

Aetheros records:

- authenticated actor identity for config apply and rollback operations
- change summary metadata in config revisions
- mutating admin-operation audit logs

Recommended practice:

- require operators to include meaningful `changeSummary` values for high-risk config changes
- use config-history diff before rollback or mass config apply
- store longer-term audit records outside the sidecar if organizational policy requires durable audit retention

## Storage Hardening

- Treat the spillover directory as sensitive application data.
- Place spillover on encrypted or access-controlled storage when it can contain production request metadata or captured bodies.
- Review `purgeOnStartup` carefully before enabling it in regulated environments because it trades retention for operational cleanliness.
- Remember that config history is in memory only; restart clears it, but inline secrets still exist in process memory until restart.

## Known Security Limitations

<!-- Changed 2026-04-04: refreshed this section after P81 completed with browser auth, uncaught-error sanitization, admin rate limiting, explicit admin HTTP hardening, mTLS trust-model documentation, and structured auth audit logging. -->

### Acknowledged Gaps — Pending Implementation

The items below remain open hardening work. They are tracked roadmap gaps, not shipped behavior.

**Security and Auth Gaps (P81–P84):**

- **Dependency vulnerability remediation remains pending (P94-T1/P94-T2, severity-medium-to-high).** Aetheros now ships `SECURITY.md`, a tracked CycloneDX SBOM, and CI audit reporting, but dependency fixes and a blocking high/critical audit gate still need to land.

**Concurrency and Data Integrity Gaps (P85–P86):**

- **Mutation lock race condition (P85-T1, severity-critical).** `withMutationLock` in admin services uses a non-atomic check-then-act pattern. Under concurrent load, two simultaneous rule-create requests can both execute their critical section — causing data corruption (duplicate IDs, lost updates).
- **SSE pump/close race and DoS (P85-T2, severity-high).** SSE connections have no idle timeout and the pump/close coordination uses non-atomic boolean flags. Forgotten browser tabs consume resources indefinitely; concurrent close + pump can write after stream close.
- **Proxy stream truncation (P85-T3, severity-high).** When a proxy upstream error occurs after response headers are sent, clients receive truncated responses with no failure indication.
- **Request body listener memory leak (P85-T3, severity-high).** Client abort before body events fire leaks 4 event listeners per request.
- **No circuit breaker on delivery (P86-T1, severity-critical).** HTTP and OTLP delivery retry endlessly against permanently down destinations. Spillover capacity exceeded silently drops events with no operator notification.
- **Config hot-reload drops events (P86-T2, severity-high).** Race window during logging config reload where runtimes are empty and events are silently lost.
- **Credential leak in error messages (P86-T3, severity-high).** Transport auth resolution errors may contain raw API keys that get stored in `lastError` and logged.
- **Builtin masking regex ReDoS (P86-T3, severity-medium).** Builtin patterns (email, phone, creditCard) are not validated for catastrophic backtracking.
- **Slow 5xx errors dropped by sampling (P86-T4, severity-medium).** A slow request returning 500 is only subject to slow-request sampling rate; the error rate is never evaluated.

**SSRF and Input Validation Gaps (P87):**

- **SSRF via proxy/transport URLs (P87-T1, severity-high).** Proxy target and delivery transport URLs are validated for protocol only — private IPs (`10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`), loopback, and cloud metadata endpoints (`169.254.169.254`) are not blocked.
- **X-Forwarded-For log poisoning (P87-T2, severity-medium).** XFF header values are accepted as `clientIp` without IP format validation. Attacker can inject arbitrary strings into logs and rule matching.

**UI Robustness Gaps (P88):**

- **No error boundaries (P88-T1, severity-high).** A single component runtime error crashes the entire operator dashboard.
- **No fetch timeout (P88-T1, severity-high).** API client uses `fetch()` with no timeout or AbortController — a hung backend freezes the UI indefinitely.
- **Unsafe API response access (P88-T2, severity-medium).** Multiple route pages access nested API response properties without null checks.

### Acknowledged Design Limitations

- Authentication is still optional when no admin auth config is provided. The shipped secure default is the localhost-only admin bind; remote exposure still requires operator judgment plus auth and network controls.
- Admin RBAC currently applies only to API keys. Trusted admin mTLS clients still map to full `admin` access because certificate role mapping is not part of the shipped scope.
- Admin TLS and outbound delivery TLS do not hot reload.
- Read endpoints and read-style preview/test workflows can remain unauthenticated unless `requireAuthForReads` is explicitly enabled; `POST /plugins/logging/preflight` and `POST /config/import` stay protected whenever admin auth is configured.
- Aetheros does not issue CSRF tokens because the shipped browser auth path uses an operator-entered API key attached through explicit JavaScript headers rather than cookies or other automatically attached browser credentials. Deployments that add cookie-backed SSO, browser-managed client certificates, or other ambient browser auth in front of Aetheros must enforce CSRF at that upstream layer.
- Everything runs in one process (proxy + admin + UI static). There is no structural resource isolation between admin load and proxy latency. Network controls and container resource limits are the current mitigation.
- Fail-open logging semantics mean events may be dropped under backpressure. This is by design for a sidecar that must not block the host application, but compliance teams should understand the data-loss SLO.
- Config history is in-memory only (50 revisions). There is no durable audit trail across restarts. Organizations requiring long-term audit retention should export config history to an external system.
- Spillover on disk can hold sensitive payload-derived data. Operators must ensure appropriate filesystem permissions and encryption-at-rest for spillover directories.
- OTLP export supports `http/json` only. gRPC OTLP is not supported.
- Aetheros now publishes a tracked CycloneDX SBOM and CI audit artifacts, but signed container images and stronger provenance guarantees are still future work.
- Accessibility (WCAG) and internationalization (i18n) are not gated requirements. P84-T3 establishes a baseline accessibility testing foundation.

## Verification Checklist

After hardening, verify:

1. `GET /health` requires auth when `requireAuthForReads` is enabled.
2. Mutating requests fail with `401` when auth is missing or wrong.
3. Viewer-scoped API keys can read authenticated endpoints but mutating requests fail with `403`.
4. `POST /plugins/logging/preflight` and `POST /config/import` fail with `401` when admin auth is enabled and the request is unauthenticated.
5. When admin mTLS is the auth path, requests without a trusted client certificate, with an untrusted client certificate, or without a usable certificate common name fail with `401`.
6. `/plugins/logging` shows healthy secret posture for destinations that need auth or TLS.
7. `POST /plugins/logging/runtime/actions/test` succeeds for each critical remote destination.
8. Repeated failed auth attempts from the same IP eventually return `429` with a `Retry-After` header.
9. Repeated requests beyond the configured global admin threshold return `429` with a `Retry-After` header.
10. The browser auth prompt stores Aetheros-managed credentials in `sessionStorage` for the active tab only; Aetheros does not set auth cookies or create server-side browser sessions.
11. If a reverse proxy or mTLS gateway authenticates the browser upstream, verify that layer enforces CSRF for mutating browser requests before exposing Aetheros beyond localhost-only access.
