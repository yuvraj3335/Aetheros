# Aetheros — Active Task Acceptance Criteria

> **Updated:** 2026-04-12
> **Active task:** `P136-T1`
> **Live tracker:** `docs/PROGRESS_TRACKER.md`
> **Completed/history archive:** `docs/PROGRESS_ARCHIVE.md`
> **Architecture reference:** `docs/UI_BACKEND_ARCHITECTURE.md`
> **Historical quality-slice archive:** `docs/QUALITY_SLICE_PLAN.md`

This file is intentionally small. Keep only the still-open, code-grounded backlog here. Historical roadmap detail, retired UI redesign phases, and completed slices belong in `docs/PROGRESS_ARCHIVE.md`.

## Investigation Summary

| ID | Finding | Grounding |
|----|---------|-----------|
| `F1` | The fleet hub trusts unauthenticated heartbeats and stores caller-supplied `adminUrl` values, then later probes and pushes config to those URLs. | `src/hub/server.ts`, `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts`, `openapi/admin-api.yaml` |
| `F2` | The operator UI is not surface-aware. Sidecars expose Fleet nav that 404s, while the hub serves the full sidecar shell even though it only implements a subset of routes. | `src/ui/react-app/src/navigation-model.ts`, `src/ui/react-app/src/shell.tsx`, `src/hub/server.ts` |
| `F3` | Browser OIDC session management is only partially integrated: the backend exposes `GET /admin/logout`, but the UI only offers an API-key prompt and no session/logout affordance. | `src/admin/oidc-auth.ts`, `src/ui/react-app/src/components/admin-auth.tsx` |
| `F4` | Deployment and in-product onboarding docs still lag the shipped auth and fleet flows. | `README.md`, `docs/SECURITY_HARDENING.md`, `docs/SRE_RUNBOOKS.md`, `src/ui/react-app/src/lib/learn-content.ts` |
| `F5` | Validation is not fully green today. `npm run lint` and `npm run build` pass, but the UI auth/shell/guardrail baseline is broken. | Local validation run on 2026-04-12 |
| `F6` | Sidecars currently advertise the admin listener they are bound to, and loopback-ish hosts are normalized to `localhost`. There is no explicit advertised admin URL override, so remote or containerized fleets can register non-routable endpoints. | `src/admin/server.ts`, `src/admin/hub-heartbeat.ts`, `src/config/schema.ts`, `src/config/loader.ts` |
| `F7` | Hub instance expiry is derived from the sidecar-reported `heartbeatIntervalMs` with no server clamp, so liveness and stale-record eviction are currently driven by untrusted client input. | `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts`, `src/shared/api-types.ts` |
| `F8` | Hub inventory and fanout operations use synchronous unbounded outbound calls through a shared admin client with no transport timeout, so hung or large fleets can stall `/hub/instances`, `/hub/push-config`, and `fleet` CLI flows. | `src/hub/server.ts`, `src/cli/api-client.ts`, `src/cli/fleet.ts`, `src/ui/react-app/src/lib/api.ts`, `src/ui/react-app/src/routes/fleet-page.tsx` |
| `F9` | The React UI test reset path is broken around storage cleanup (`window.localStorage.clear is not a function`), so the auth/shell suites are not currently trustworthy. | `tests/unit/ui-react/test-helpers.tsx`, focused `vitest` runs on 2026-04-12 |
| `F10` | Once the harness issue is bypassed, the shell still has live-update regressions: authenticated SSE reconnect/buffer-overflow flows do not reliably surface the expected reconnecting/unavailable status. | `tests/unit/ui-react/operator-ui-shell.test.tsx`, `src/ui/react-app/src/lib/sse-bridge.tsx` |

## P136 — Fleet Hub Trust Boundary Hardening

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| `P136-T1` Authenticate hub registration, inventory, and fanout routes | The hub must not accept anonymous fleet registration or anonymous inventory/fanout access when exposed beyond loopback. Protect `/hub/register`, `/hub/instances`, `/hub/instances/{id}/health`, and `/hub/push-config` with an explicit auth model for sidecars and operators. Unauthorized callers receive structured `401`/`403` responses, and the OpenAPI contract documents the security requirements. | `npx vitest run tests/integration/admin-heartbeat.test.ts tests/integration/hub-server.test.ts tests/unit/admin/openapi.test.ts`; `npm run build`; `npm test` |
| `P136-T2` Validate registered admin URLs and block SSRF-by-registration | Heartbeat `adminUrl` values must be validated before they enter the hub registry: absolute `http(s)` only, no embedded credentials, and no loopback/private/metadata destinations unless an explicit opt-in says otherwise. The same validator must protect live hub health probes and config push fanout. | `npx vitest run tests/integration/admin-heartbeat.test.ts tests/integration/hub-server.test.ts`; `npm run lint`; `npm run build`; `npm test` |
| `P136-T3` Add an explicit advertised admin URL and fleet credential model | Sidecars need a documented way to advertise a hub-reachable admin URL instead of whatever host they bind locally. The config schema/loader/docs must support this, and the hub-side auth story must work for real fleets rather than assuming every instance is reachable and manageable with one implicit localhost-style identity. | `npx vitest run tests/integration/admin-heartbeat.test.ts tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts`; `npm run lint`; `npm run build`; `npm test` |

## P137 — UI/Backend Surface Alignment

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| `P137-T1` Surface-aware navigation and route gating | The React shell must detect whether it is running against a sidecar or a fleet hub and hide unsupported nav destinations accordingly. Sidecars must not advertise Fleet-only routes, and hub deployments must not keep sending users into sidecar-only workspaces. Unsupported deep links should redirect to a supported route with explicit explanatory copy. | `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm run build`; `npm test` |
| `P137-T2` Hub-aware shell status and query model | In hub mode, the topbar, dashboard, and shared queries must stop polling unsupported plugin/metrics/rules endpoints and instead show hub-relevant status. The hub UI should feel intentionally scoped to fleet operations rather than broken by missing sidecar APIs. | `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-ui-pages.test.tsx tests/integration/hub-server.test.ts`; `npm run build`; `npm test` |
| `P137-T3` Expose OIDC session state and logout in the UI | The UI must surface when the browser is running on an OIDC session, offer a first-class logout action wired to `GET /admin/logout`, and preserve the existing API-key prompt for key-based deployments. Session-backed and key-backed auth paths must both remain test-covered. | `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/admin/oidc-auth.test.ts`; `npm run build`; `npm test` |
| `P137-T4` Use the per-instance hub health endpoint in Fleet UI | The Fleet page should consume `GET /hub/instances/{id}/health` for drill-down details such as the latest probe error, timestamp, and reachability context, so the endpoint is no longer backend-only. | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/integration/hub-server.test.ts`; `npm run build`; `npm test` |

## P138 — Onboarding And Guide Accuracy

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| `P138-T1` Finish startup docs for auth and fleet modes | `README.md`, security/runbook docs, and the active operator guidance must document the current quick-start path, `AETHEROS_ADMIN_API_KEY` / `admin.auth` usage, current OIDC browser login/logout behavior, `aetheros hub start`, `admin.hub`, current fleet-hub limitations, and the difference between sidecar UI and hub UI surfaces. | Manual doc review; verify referenced commands/paths against the repo |
| `P138-T2` Update in-product guide copy for hub mode and auth recovery | Learn/onboarding copy should stop implying that every page exists in every deployment shape. Hub mode, API-key recovery, and OIDC session behavior must be explained in-product without restyling the UI. | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx`; `npm run build`; `npm test` |

## P139 — Fleet Hub Operability And Scale Hardening

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| `P139-T1` Move heartbeat leases under hub control | Hub expiry must no longer depend entirely on sidecar-reported `heartbeatIntervalMs`. The hub should clamp or own the lease window, reject absurd intervals, and avoid keeping stale registrations alive purely because a client advertised a huge TTL. | `npx vitest run tests/integration/admin-heartbeat.test.ts tests/integration/hub-server.test.ts`; `npm run lint`; `npm run build`; `npm test` |
| `P139-T2` Add transport timeouts to outbound admin fanout and CLI calls | The shared Node admin client used by the hub and `fleet` CLI must fail fast on stalled sockets instead of hanging forever. Timeout behavior must be test-covered and surfaced as actionable error messages. | `npx vitest run tests/unit/cli/api-client.test.ts tests/unit/cli/fleet-command.test.ts tests/integration/hub-server.test.ts`; `npm run build`; `npm test` |
| `P139-T3` Bound fleet fanout concurrency and stop re-probing the whole fleet on every page refresh | `/hub/instances` and `/hub/push-config` must stop doing unbounded live fanout on every request. Add a bounded, cache-aware probe model so a large or partially hung fleet does not block the hub UI or stampede every sidecar every 15 seconds. | `npx vitest run tests/integration/hub-server.test.ts tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm run build`; `npm test` |

## P140 — Validation Truth Recovery

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| `P140-T1` Repair the React auth/shell test harness reset path | The shared React test reset must restore usable `localStorage` and `sessionStorage` after `vi.unstubAllGlobals()`, so the auth/shell suites can execute without poisoning later tests. | `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-ui-guardrails.test.tsx`; `npm test` |
| `P140-T2` Fix live-updates shell regressions exposed once the harness is green | The shell must reliably surface reconnecting/unavailable live-update status during authenticated SSE reconnect storms and oversized-buffer recovery, and the topbar status copy must match the real query state. | `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx`; `npm run build`; `npm test` |

## Sequencing

- `P136`: `T1 -> T2 -> T3`
- `P137`: `T1 -> T2 -> T3`, with `T4` starting after `T1`
- `P138`: `T1 -> T2`
- `P139`: `T1 -> T2 -> T3`
- `P140`: `T1 -> T2`

## Execution Notes

- Security and trust-boundary work stays ahead of feature polish.
- Hub correctness now includes real-fleet reachability, lease ownership, and timeout behavior, not just route auth.
- Do not resurrect archived UI redesign or styling phases from the archive.
- For code tasks, tests remain mandatory before a task can be closed.
