# Aetheros Threat Model

## Executive summary

The browser auth flow shipped in `P81-T1` is intentionally resistant to classic CSRF because Aetheros does not mint browser cookies or server-side sessions for operators. The highest-risk residual case is not the first-party `sessionStorage` plus `X-API-Key` path, but deployments that front Aetheros with cookie-backed SSO or another browser-automatic credential and then assume Aetheros's header-based CSRF posture still applies.

## Scope and assumptions

- In scope: the admin browser auth path implemented in `src/ui/react-app/src/lib/admin-auth.ts`, `src/ui/react-app/src/lib/api.ts`, `src/ui/react-app/src/lib/sse-bridge.tsx`, the Fastify admin auth layer in `src/admin/auth.ts`, and the shipped guidance in `docs/SECURITY_HARDENING.md`.
- Out of scope: broader concurrency, SSRF, delivery, and supply-chain risks tracked in `P85+`; build/CI security; the proxy dataplane request/response path.
- Assumption: the shipped first-party browser auth flow is the one in use unless an operator explicitly deploys Aetheros behind upstream browser auth such as reverse-proxy SSO or browser client-certificate auth.
- Assumption: the admin API is usually same-origin with the UI because Fastify serves both `/ui` and the admin routes from the same process.
- Open questions that materially change the ranking:
  - Are any production deployments fronting Aetheros with cookie-backed SSO?
  - Do any operator browsers auto-present client certificates to the admin origin?
  - Is `admin.auth.requireAuthForReads` enabled whenever the admin surface is reachable beyond loopback?

## System model

### Primary components

- React operator UI served from Fastify at `/ui`, with the auth prompt mounted in `src/ui/react-app/src/app.tsx`.
- Browser credential store in `window.sessionStorage` keyed by `aetheros.adminApiKey` (`src/ui/react-app/src/lib/admin-auth.ts`).
- JSON API client and authenticated SSE bridge that add `X-API-Key` from JavaScript (`src/ui/react-app/src/lib/api.ts`, `src/ui/react-app/src/lib/sse-bridge.tsx`).
- Fastify admin auth hook that accepts API-key headers or trusted mTLS identity and applies RBAC for mutating routes (`src/admin/auth.ts`).
- Optional upstream auth layers outside Aetheros, such as reverse proxies or browser-managed client-certificate selection.

### Data flows and trust boundaries

- Operator browser -> React auth prompt -> `sessionStorage`
  - Data: admin API key entered manually by the operator.
  - Channel: in-browser JavaScript only.
  - Security guarantees: key never leaves the browser until JS attaches it to a request; no Aetheros cookie or server-side session is created.
  - Validation: key is trimmed and stored per tab in `sessionStorage`; empty values clear the stored key.
- React UI -> Fastify admin API
  - Data: JSON control-plane reads and mutations, plus SSE subscription.
  - Channel: same-origin `fetch()` and either `EventSource('/sse')` or authenticated `fetch('/sse')`.
  - Security guarantees: explicit `X-API-Key` header when a browser key is stored; restrictive CORS on the admin API; RBAC in `registerAdminSecurity`.
  - Validation: Fastify route schemas plus auth and role enforcement in `src/admin/auth.ts`.
- Browser -> Upstream browser auth layer -> Fastify admin API
  - Data: ambient browser credentials such as proxy cookies or client certificates.
  - Channel: browser-managed auth outside Aetheros's first-party key store.
  - Security guarantees: deployment-specific; not enforced by Aetheros itself.
  - Validation: depends on the upstream reverse proxy or TLS gateway.

#### Diagram

```mermaid
flowchart TD
  A["Operator Browser"] -->|manual key entry| B["React UI"]
  B -->|sessionStorage key| C["Browser key store"]
  B -->|fetch X-API-Key| D["Fastify Admin API"]
  B -->|SSE| D
  A -->|ambient browser auth| E["Upstream Proxy or mTLS"]
  E -->|forwarded auth| D
```

## Assets and security objectives

- Admin API keys: confidentiality and integrity matter because they gate configuration mutation and runtime control.
- Configuration state and config history: integrity matters because attackers could change logging policy, outputs, or redaction.
- Runtime actions and destructive controls: integrity and availability matter because attackers could pause delivery, clear events, or alter rules.
- Read-only runtime posture and recent events: confidentiality matters because the UI and event surfaces expose operational metadata and potentially sensitive request data.
- Audit logs: integrity matters because security review and incident response depend on actor-attributed admin history.

## Attacker model

- Capabilities:
  - A remote web attacker can lure an authenticated operator to a malicious site and attempt cross-site browser requests against the Aetheros admin origin.
  - A remote attacker may know the admin host if the operator exposes it beyond loopback or places it behind a reverse proxy.
  - An attacker can exploit any same-origin XSS separately if one exists.
- Non-capabilities:
  - A third-party origin cannot read Aetheros `sessionStorage`.
  - A third-party origin cannot set `X-API-Key` or `Authorization` on a successful cross-origin browser request to Aetheros without cooperation from CORS and the victim page's JavaScript.
  - This model does not assume shell access, container breakout, or direct control of the upstream reverse proxy.

## Threats and prioritization

| Threat | Evidence anchors | Likelihood | Impact | Priority |
|--------|------------------|------------|--------|----------|
| Classic CSRF against the first-party browser API-key flow | `src/ui/react-app/src/lib/admin-auth.ts`, `src/ui/react-app/src/lib/api.ts`, `src/admin/http-hardening.ts` | Low. Aetheros does not issue an ambient browser credential, and the auth header is attached only by same-origin JS. | High if it worked, because mutating endpoints control config and runtime state. | Low |
| CSRF through upstream cookie-backed SSO or other automatically attached browser auth | `src/ui/react-app/src/components/admin-auth.tsx`, `src/admin/auth.ts` | Medium. The risk depends on deployment choices outside Aetheros, and Aetheros explicitly allows "upstream auth flow" use when no saved key is present. | High, because a browser-authenticated operator could trigger mutating admin actions without seeing the response. | High, conditional on that deployment model |
| Same-origin XSS steals the saved API key from `sessionStorage` and sends authenticated mutations | `src/ui/react-app/src/lib/admin-auth.ts`, `src/ui/react-app/src/app.tsx` | Low to medium. No XSS is asserted here, but the sessionStorage design makes same-origin script execution equivalent to full browser auth compromise. | High, because the attacker can read the saved key and act as the operator. | Medium |
| Remotely reachable admin read surfaces with `requireAuthForReads` disabled leak operational metadata | `src/admin/auth.ts`, `docs/SECURITY_HARDENING.md` | Medium. This depends on whether operators keep the loopback-only default or expose the admin surface. | Medium, because UI shell, events, metrics, and plugin runtime data are sensitive. | Medium |

## Existing mitigations and residual gaps

### Existing mitigations

- Header-based operator auth: `buildAdminAuthHeaders()` sets `X-API-Key` only from JS-controlled state, not from cookies.
- Per-tab browser storage: the key is stored in `sessionStorage`, which is not readable cross-origin and does not persist like a long-lived browser session.
- Restrictive CORS: `registerAdminHttpHardening()` only reflects same-origin or explicitly allowlisted browser origins, blocking the cross-origin JS path needed to send custom auth headers.
- RBAC and auth enforcement: `registerAdminSecurity()` protects mutating operations and can require auth for reads.
- The auth prompt text explicitly tells operators that Aetheros does not create cookies or server-side sessions for this flow.

### Residual gaps

- Aetheros does not police reverse-proxy cookies or browser-managed client certificates because those auth artifacts live outside the first-party Aetheros browser flow.
- `requireAuthForReads` remains optional, so confidentiality still depends on deployment posture when the admin surface is remotely reachable.
- If a same-origin XSS lands in the UI, the header-based CSRF posture no longer helps because the attacker can read the key directly.

### Recommendations

- Keep the first-party Aetheros browser flow on explicit API-key headers whenever possible.
- If you deploy Aetheros behind cookie-backed SSO or another ambient browser credential, enforce CSRF at that upstream layer with Origin/Referer validation, SameSite cookies, or CSRF tokens before enabling mutating browser workflows.
- Enable `admin.auth.requireAuthForReads` whenever the admin surface is reachable outside loopback-only localhost access.
- Treat XSS prevention in the React UI as a credential-protection control because it protects the sessionStorage-backed admin key.

## Focus paths for manual security review

- `src/ui/react-app/src/lib/admin-auth.ts`: browser credential storage, prompt state, and header construction.
- `src/ui/react-app/src/lib/api.ts`: JSON request path that attaches auth headers and handles `401` recovery.
- `src/ui/react-app/src/lib/sse-bridge.tsx`: SSE path that switches between unauthenticated `EventSource` and authenticated `fetch`.
- `src/admin/auth.ts`: Fastify auth enforcement, RBAC, and trusted-client-certificate handling.
- `src/admin/http-hardening.ts`: same-origin and allowlisted CORS behavior that supports the explicit-header trust model.
- `docs/SECURITY_HARDENING.md`: operator-facing deployment guidance that determines whether upstream cookie or proxy auth is in play.

## Quality check

- All discovered browser entry points for this scope are covered: auth prompt, JSON API client, SSE bridge, and Fastify auth hook.
- Each trust boundary is represented in the threat list at least once.
- Runtime behavior is separated from CI/build/dev concerns.
- Assumptions and deployment-sensitive open questions are explicit.
- The threat model stays scoped to the browser auth flow introduced in `P81-T1` rather than general repo-wide security.
