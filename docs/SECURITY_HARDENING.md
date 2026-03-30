# PlugCore Security Hardening Guide

This guide covers the shipped hardening surfaces in PlugCore's enterprise architecture: admin API authentication, optional admin mTLS, outbound delivery TLS, network segmentation, and secret handling.

## Baseline Hardening Checklist

- Enable admin API authentication with at least one API key.
- Turn on `requireAuthForReads` if the admin port is reachable outside a localhost-only environment.
- Enable admin mTLS for shared or untrusted networks.
- Bind the admin server to a private interface or protect it with network policy.
- Prefer env or file references for auth and TLS material instead of inline secrets.
- Enable TLS verification for outbound HTTP and OTLP destinations unless you have a documented exception.
- Restrict filesystem permissions for spillover paths and certificate files.
- Review config history and admin logs for authenticated actor identity after changes.

## Admin API Authentication

PlugCore supports:

- `Authorization: Bearer <key>`
- `X-API-Key: <key>`
- optional mTLS identity on the admin port

If auth is configured, PlugCore authenticates every mutating endpoint plus two protected non-mutating workflows: `POST /plugins/logging/preflight` and `POST /config/import`. Read endpoints, UI/SSE routes, and read-style preview/test POST workflows follow `admin.auth.requireAuthForReads` instead.
If both API keys and admin mTLS are configured, either a valid API key or a trusted client certificate can authenticate the request.

Recommended config:

```yaml
admin:
  port: 9090
  enabled: true
  auth:
    apiKeys:
      - name: 'ops-primary'
        valueEnv: 'PLUGCORE_ADMIN_API_KEY'
    requireAuthForReads: true
    mtls:
      certFile: './certs/admin-server.pem'
      keyFile: './certs/admin-server-key.pem'
      caFile: './certs/admin-clients-ca.pem'
```

## Admin mTLS

- When `admin.auth.mtls` is configured, the admin server listens with HTTPS options built from the same secret-resolution path used by outbound delivery TLS.
- Client certificates must chain to the configured CA and present a usable common name for identity.
- There is no hot reload for admin TLS material. Restart PlugCore after rotating the server cert, key, or CA.

Use admin mTLS when:

- multiple teams can reach the admin port
- the admin UI and API cross host or namespace boundaries
- compliance requires certificate-based operator identity

## Network Segmentation

Recommended deployment posture:

- Expose the proxy port only to the traffic sources that should pass through PlugCore.
- Expose the admin port only to operator networks, localhost, or a tightly controlled management plane.
- Treat `/ui`, `/ui-legacy`, `/api-docs`, `/sse`, `/events/*`, and `/plugins/logging` as sensitive admin surfaces because they expose runtime posture and recent log data.
- Do not publish the admin port directly to the public internet.

Good patterns:

- bind admin to `127.0.0.1` behind an SSH tunnel or local reverse proxy
- keep admin on a cluster-internal service with policy-limited ingress
- separate proxy and admin network paths even though they run in the same process

## Secret Management

PlugCore supports inline, env-backed, and file-backed secret material for:

- admin API keys
- outbound HTTP auth
- outbound OTLP auth
- outbound TLS CA, cert, key, and passphrase
- admin mTLS CA, cert, key, and passphrase

Recommended practice:

- Prefer env or file references over inline secrets.
- Use separate env vars per destination or trust domain.
- Lock down certificate and key files to the PlugCore runtime user.
- Reapply logging config or restart PlugCore after rotating outbound secret material so dispatchers are rebuilt with the new values.

What PlugCore exposes back to operators:

- redacted config values
- secret posture health summaries
- missing-env or unreadable-file remediation guidance

What PlugCore does not expose:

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

PlugCore records:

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

- Authentication is disabled by default when no admin auth config is provided. This is convenient for local development but not suitable for shared environments.
- The shipped admin auth model is all-or-nothing admin access. There is no RBAC layer yet.
- Admin TLS and outbound delivery TLS do not hot reload.
- Read endpoints and read-style preview/test workflows can remain unauthenticated unless `requireAuthForReads` is explicitly enabled; `POST /plugins/logging/preflight` and `POST /config/import` stay protected whenever admin auth is configured.

## Verification Checklist

After hardening, verify:

1. `GET /health` requires auth when `requireAuthForReads` is enabled.
2. Mutating requests fail with `401` when auth is missing or wrong.
3. `POST /plugins/logging/preflight` and `POST /config/import` fail with `401` when admin auth is enabled and the request is unauthenticated.
4. When admin mTLS is the auth path, requests without a trusted client certificate and usable certificate common name fail with `401`.
5. `/plugins/logging` shows healthy secret posture for destinations that need auth or TLS.
6. `POST /plugins/logging/runtime/actions/test` succeeds for each critical remote destination.
