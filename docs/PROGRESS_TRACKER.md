# Aetheros Progress Tracker

> **Last Updated:** 2026-04-12
> **Current Phase:** `P136` — Fleet Hub Trust Boundary Hardening
> **Current Task:** `P136-T1`
> **Overall Status:** 14 pending
> **Active plan:** `docs/MASTER_PLAN.md`
> **Completed/history archive:** `docs/PROGRESS_ARCHIVE.md`

Keep this tracker lean. Completed work logs, superseded tasks, and retired UI redesign phases belong in `docs/PROGRESS_ARCHIVE.md`, not here.

## Status Dashboard

| Phase | Name | Pending Tasks |
|-------|------|---------------|
| `P136` | Fleet hub trust boundary hardening | 3 |
| `P137` | UI/backend surface alignment | 4 |
| `P138` | Onboarding and guide accuracy | 2 |
| `P139` | Fleet hub operability and scale hardening | 3 |
| `P140` | Validation truth recovery | 2 |
| Total | Active backlog | 14 |

## Current Findings

| ID | Severity | Finding | Evidence |
|----|----------|---------|----------|
| `F1` | Critical | The fleet hub accepts unauthenticated registration and later probes/pushes to the registered `adminUrl`, creating a trust-boundary and SSRF problem. | `src/hub/server.ts`, `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts` |
| `F2` | High | The shared React shell does not adapt to sidecar vs hub mode, so each deployment advertises routes the backend does not actually support. | `src/ui/react-app/src/navigation-model.ts`, `src/ui/react-app/src/shell.tsx`, `src/hub/server.ts` |
| `F3` | Medium | OIDC logout exists on the backend, but there is no first-class UI affordance for session state or logout. | `src/admin/oidc-auth.ts`, `src/ui/react-app/src/components/admin-auth.tsx` |
| `F4` | Medium | Deployment and in-product onboarding docs still lag shipped auth and fleet flows. | `README.md`, `docs/SECURITY_HARDENING.md`, `docs/SRE_RUNBOOKS.md`, `src/ui/react-app/src/lib/learn-content.ts` |
| `F5` | High | Validation is not fully green. The operator UI auth/shell/guardrail baseline is currently broken. | Local validation run on 2026-04-12 |
| `F6` | High | Sidecars advertise non-routable admin URLs in real fleets because the heartbeat uses the bound admin listener and normalizes loopback-ish hosts to `localhost`, with no explicit advertised URL override. | `src/admin/server.ts`, `src/admin/hub-heartbeat.ts`, `src/config/schema.ts`, `src/config/loader.ts` |
| `F7` | High | Hub lease expiry is driven by client-reported `heartbeatIntervalMs`, so stale-record eviction currently depends on untrusted sidecar input. | `src/hub/registry.ts`, `src/admin/hub-heartbeat.ts` |
| `F8` | High | Hub inventory, hub fanout, and `fleet` CLI calls have no transport timeout and no bounded fanout model, so large or hung fleets can stall the hub. | `src/hub/server.ts`, `src/cli/api-client.ts`, `src/cli/fleet.ts`, `src/ui/react-app/src/routes/fleet-page.tsx` |
| `F9` | High | The React UI test reset is broken around storage cleanup, so many auth/shell test failures are currently harness failures rather than trustworthy product assertions. | `tests/unit/ui-react/test-helpers.tsx`, focused `vitest` runs on 2026-04-12 |
| `F10` | Medium | After the harness issue, authenticated SSE reconnect/buffer-overflow flows still do not reliably surface the expected live-update status in the shell. | `tests/unit/ui-react/operator-ui-shell.test.tsx`, `src/ui/react-app/src/lib/sse-bridge.tsx` |

## Pending Tasks

### `P136` — Fleet Hub Trust Boundary Hardening

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| `P136-T1` Authenticate hub registration, inventory, and fanout routes | pending | — | Highest priority. Close the anonymous `/hub/*` trust gap without breaking loopback-first local defaults. |
| `P136-T2` Validate registered admin URLs and block SSRF-by-registration | pending | `P136-T1` | Reuse the existing URL/SSRF hardening posture for hub registration, probing, and push fanout. |
| `P136-T3` Add an explicit advertised admin URL and fleet credential model | pending | `P136-T2` | Real fleets need a hub-reachable admin URL and a non-hand-wavy auth story; binding to `0.0.0.0` and calling it `localhost` is not enough. |

### `P137` — UI/Backend Surface Alignment

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| `P137-T1` Surface-aware navigation and route gating | pending | — | Hide Fleet-only routes on sidecars and sidecar-only routes on hubs; redirect unsupported deep links cleanly. |
| `P137-T2` Hub-aware shell status and query model | pending | `P137-T1` | Stop hub mode from polling missing plugin/metrics/rules endpoints and present hub-focused status instead. |
| `P137-T3` Expose OIDC session state and logout in the UI | pending | `P137-T2` | Wire a first-class logout path to `GET /admin/logout` and distinguish API-key vs OIDC browser auth. |
| `P137-T4` Use the per-instance hub health endpoint in Fleet UI | pending | `P137-T1` | Surface drill-down health data so `/hub/instances/{id}/health` is not backend-only. |

### `P138` — Onboarding And Guide Accuracy

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| `P138-T1` Finish startup docs for auth and fleet modes | pending | — | Carry the current auth/fleet truth through README, security/runbook docs, and operator guidance without overpromising. |
| `P138-T2` Update in-product guide copy for hub mode and auth recovery | pending | `P138-T1` | Align Learn/onboarding copy with real deployment shapes and current auth behavior. |

### `P139` — Fleet Hub Operability And Scale Hardening

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| `P139-T1` Move heartbeat leases under hub control | pending | — | Stop stale inventory from depending entirely on sidecar-advertised heartbeat intervals. |
| `P139-T2` Add transport timeouts to outbound admin fanout and CLI calls | pending | `P139-T1` | One hung target should not freeze `/hub/instances`, `/hub/push-config`, or `fleet status/apply`. |
| `P139-T3` Bound fleet fanout concurrency and stop re-probing the whole fleet on every refresh | pending | `P139-T2` | The current 15-second Fleet polling plus per-request live fanout does not scale. |

### `P140` — Validation Truth Recovery

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| `P140-T1` Repair the React auth/shell test harness reset path | pending | — | Fix storage cleanup after `vi.unstubAllGlobals()` so the UI suites can be trusted again. |
| `P140-T2` Fix live-updates shell regressions exposed once the harness is green | pending | `P140-T1` | Reconnect/unavailable status copy is still drifting in authenticated SSE reconnect and oversized-buffer flows. |

## Validation Snapshot

| Command | Result | Notes |
|---------|--------|-------|
| `npm run lint` | Pass | Confirmed on 2026-04-12 during investigation. |
| `npm run build` | Pass | Confirmed on 2026-04-12 during investigation. |
| `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx --reporter=verbose` | Fails | Reproducible `window.localStorage.clear is not a function` reset failure plus downstream auth-flow assertions falling over once the suite is poisoned. |
| `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx --reporter=verbose` | Fails | Broad `window.localStorage.clear is not a function` failures, plus separate live-update-status regressions in authenticated SSE reconnect/buffer-overflow scenarios. |
| `npm test` | Fails | Current failures remain concentrated in `tests/unit/ui-react/operator-ui-auth.test.tsx`, `tests/unit/ui-react/operator-ui-shell.test.tsx`, `tests/unit/ui-react/operator-ui-guardrails.test.tsx`, and related page-template assertions. |
