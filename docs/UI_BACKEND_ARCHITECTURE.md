# Backend + UI Architecture Direction

> **Version:** 2.7.24 · **Last Updated:** 2026-04-12
> **Status:** All architecture migration phases complete (V1: P59–P63, V2: P64–P69). All UI redesign/recovery phases complete (P70–P81, P89–P93, P99–P119, P120–P124). Admin auth (P81) complete. P82 is complete, including viewer-by-default mTLS role resolution with explicit `OU=admin` elevation for admin-scoped mutations. P94-T1 dependency patching, P94-T2 blocking npm audit high/critical gate enforcement, P87-T4 YAML alias hardening, P87-T1 SSRF target blocking for proxy overrides plus HTTP/OTLP delivery URLs, P87-T2 trusted `X-Forwarded-For` validation plus malformed-header fallback hardening, P87-T3 config-bound secret path plus proxy host-header hardening, P85-T1 admin mutation queue serialization, P85-T2 SSE teardown/idle-timeout hardening, P85-T3 proxy stream truncation/backpressure hardening, P85-T4 atomic rule snapshot/runtime type-safety hardening, P85-T5 pipeline timeout fencing plus configurable rule-limit hardening, P85-T6 upstream keep-alive pool hardening, P86-T1 delivery circuit-breaker/spillover-alerting hardening, P86-T2 logging hot-reload/sink-cleanup hardening, P86-T3 transport-auth/masking/OTLP-serialization hardening, P86-T4 slow-5xx sampling plus shutdown-flush hardening, P86-T5 spillover-lock/HTTP-sink/inspector-bounds hardening, P109-T1 numeric-range/API-key hardening, P109-T2 CLI TLS verification + URL validation hardening, P127-T4 partial `rules-stats` cache-guard hardening, P127-T5 shared field-control prop narrowing hardening, P127-T6 simulator output-target typing hardening, P128-T2 shell/auth/shared UI typing/test-harness cleanup, P128-T3 overview/monitoring route and runtime-state cleanup, P128-T4 authoring route and config-flow cleanup, P128-T5 discovery/support route and Learn API auth-flow cleanup, P128-T6 UI React test-harness, rules-workspace, and fixture alignment cleanup, P128-T7 residual repo-wide zero-drift cleanup, P126-T3 setup proxy-target onboarding visibility hardening, P126-T4 logging-plugin enable/disable toggle wiring, P126-T5 metrics transitions endpoint wiring, P126-T6 admin health upstream-reachability wiring, P126-T2 Playwright-authenticated mutation and stale-key recovery coverage, P130-T1 generic plugin management wiring, P130-T2 configuration global-settings wiring, P130-T3 aggregate events tab wiring, P130-T4 configuration export dropdown wiring, P130-T5 delivery runtime action controls wiring, P130-T6 alert suppression actions wiring, P130-T7 capability-toggle wiring, P88-T1 route-level error-boundary/request-timeout hardening, P88-T2 API-response null-guard/auth-cache/SSE-reconnect hardening, P88-T3 destructive-action confirmation/form-validation/event-pagination hardening, P88-T4 authenticated SSE buffer cap plus React Query retry/backoff hardening, P131-T1 config-editor inline validation highlighting, P131-T2 processing-page live privacy preview, P131-T3 config import diff preview, P131-T4 rules dedicated navigation route, P132-T1 OIDC provider middleware, P132-T2 JWT Bearer verification for the admin API, P132-T3 group-to-role claim mapping, P132-T4 session management, P133-T1 append-only audit logging, P133-T2 viewer-readable file-backed audit history queries, P133-T3 non-blocking webhook/syslog SIEM forwarding, P133-T4 the operator `/ui/audit` history page, P134-T1 persistent admin key-store bootstrap seeding, P134-T2 `/admin/keys` CRUD plus immediate revoke authorization wiring, P134-T3 managed-key expiry/scope/usage-auth enforcement, P134-T4 managed-key rotation with config-backed grace-period overlap, P134-T5 the operator `/ui/admin/keys` lifecycle-management page, P135-T1 fleet apply/status CLI fan-out, P135-T2 warning-only fleet-hub heartbeat registration, P135-T3 fleet hub server plus the operator `/ui/fleet` overview, P135-T4 hub-backed fleet-wide config push from the Configuration page, P129-T1 admin auth/control-plane boundary cleanup, P129-T2 admin routes/services/SSE/config-history cleanup, P129-T3 core proxy/runtime pipeline cleanup, P129-T4 config loader/validator/schema/env cleanup, P129-T5 config interop/translation cleanup, P129-T6 rules/policy resolution cleanup, P129-T7 plugin registry/shared contract/capability cleanup, P129-T8 logging delivery transport/sink/security cleanup, P129-T9 logging runtime/config/simulation/spillover cleanup, P129-T10 CLI/startup/browser/api-client cleanup, P129-T11 OpenAPI/scripts/deploy/integration/packaging cleanup, P84-T1 Playwright admin-auth E2E coverage, P84-T2 Playwright broader route coverage across metrics/delivery/channels/events/rules/recipes/learn/capabilities, P84-T3 Playwright WCAG accessibility baseline coverage across dashboard/setup/configuration flows, P98-T3 OpenAPI-backed admin/fleet-hub error-envelope standardization, P98-T4 scoped syntax highlighting across shared code/config viewers, P107-T1 proxy request/response metrics export, P107-T2 config/rule observability metrics export, P95-T1 rules-engine ReDoS plus path-matcher cache hardening, P95-T2 codebase `as unknown as T` cleanup, P95-T3 large-file decomposition, P96-T1 React hooks/jsx-a11y lint hardening, P96-T2 CLI structured logging plus shared `--port` validation hardening, P97-T1 logging policy-resolution caching, P97-T3 proxy/plugin/rule benchmarking suite plus the documented local baseline in `docs/PERFORMANCE_BASELINE.md`, P108-T1 Kubernetes manifest hardening, and P108-T2 operator-UI code splitting plus Docker packaging revalidation are complete. Browser-side admin access now uses OIDC discovery plus authorization-code-with-PKCE login to obtain a signed server-tracked session that stores refresh tokens off-cookie, refreshes expiring access-token-backed browser sessions before expiry on both `/ui` and authenticated admin API requests, allows refreshable sessions to survive short access-token expiry within the configured session max-age window, scopes server-tracked OIDC cookies to the current admin-server process, and still derives `admin`/`viewer` from configurable claim-path matching with viewer fallback while keeping audit actor identity pinned to the IdP subject. Documentation cleanup `P83` is complete. The active roadmap is fully complete; see `docs/COMPLETED_TASKS.md` and `docs/PROGRESS_TRACKER.md` for the final ledger.
> **UI stack:** React 19 + Vite + shadcn/ui + Tailwind CSS v4, served by Fastify at `/ui`. The product owner has additionally performed manual aesthetic polish beyond what was agent-implemented.
> **Scope:** Admin API backend layer, operator UI rendering/state/data-flow, API contract strategy, enterprise security posture, design quality standards, and the contract between frontend and backend

---

## Table of Contents

1. [Purpose](#1-purpose)
2. [Historical Context: V1 Architecture (P59–P63)](#2-historical-context-v1-architecture-p59p63)
3. [Problems Identified in V1](#3-problems-identified-in-v1)
4. [Why the Zero-Dependency Constraint Was Lifted](#4-why-the-zero-dependency-constraint-was-lifted)
5. [Recommended Architecture Direction (V2)](#5-recommended-architecture-direction-v2)
6. [Migration Phases (P64–P69)](#6-migration-phases-p64p69)
7. [Risks and Mitigations](#7-risks-and-mitigations)
8. [What Not To Do](#8-what-not-to-do)
9. [Decision Rationale Summary](#9-decision-rationale-summary)
10. [Reusable Agent Prompt](#10-reusable-agent-prompt)

---

## 1. Purpose

This document captures the architecture direction for Aetheros's admin API backend, operator UI, API contract strategy, and enterprise security posture. It supersedes the V1 architecture plan (phases P59–P63, now complete) and defines the V2 migration (phases P64–P69) required to make Aetheros ready for huge teams and enterprise deployments.

The V1 migration delivered meaningful improvements — a service layer, SSE-based data flow, shared TypeScript types, and a hand-rolled reactive rendering layer. However, the V1 approach was designed for a small-team sidecar product and does not scale to the enterprise positioning Aetheros now targets. This document explains why, and what replaces it.

Current cleanup work intentionally happens in bounded slices instead of repo-wide sweeps so route-level and service-level quality fixes can land without architecture churn; see `docs/QUALITY_SLICE_PLAN.md` for the execution protocol.

---

## 2. Historical Context: V1 Architecture (P59–P63)

The V1 architecture migration (completed 2026-03-29) addressed the most urgent structural issues in the original codebase:

| Phase | What It Delivered | Status |
|-------|-------------------|--------|
| P59 | Shared TypeScript API types (`src/shared/api-types.ts`) for compile-time safety between admin routes and UI | Done |
| P60 | Service layer extraction (`src/admin/services/`) — route handlers became thin adapters | Done |
| P61 | SSE endpoint (`GET /sse`) for push-based UI updates, `ETag` support for slow-changing endpoints | Done |
| P62 | Hand-rolled reactive rendering layer (`h()`, `render()`, `component()`) with pub/sub state store | Done |
| P63 | Component library extraction, remaining page migrations, legacy string-rendering path removed | Done |

**These improvements are preserved.** The service layer (P60), SSE infrastructure (P61), and the architectural separation they introduced remain valid foundations for the V2 migration. The reactive rendering layer (P62–P63) and shared TypeScript types (P59) were later replaced by more scalable alternatives during V2.

---

## 3. Problems Identified in V1

> **Historical context — resolved by V2 migration (P64–P68).** The problems described in this section were the motivation for the V2 enterprise architecture migration. All items below have been addressed: the hand-rolled reactive layer was replaced by React/Vite (P67–P68), the shared TypeScript types were replaced by an OpenAPI 3.1 contract with generated types (P64), the PluginRegistry coupling was eliminated by a strict plugin-facing interface boundary (P66), admin API security was added (P65), and enterprise operability documentation was shipped (P69). This section is retained for architectural context only — it does not describe the current system.

Despite the V1 improvements, several structural problems remained that blocked Aetheros's enterprise ambitions.

### 3.1 UI Rendering — Hand-Rolled Reactive Layer Does Not Scale for Enterprise

The V1 reactive layer (`h()`, `render()`, `component()`, tagged template literals) eliminated the worst string-concatenation issues, but it introduced its own scaling problems:

- **No ecosystem.** Every UI pattern (routing, data fetching, form management, error boundaries, accessibility) must be hand-built. The DX-first extension (P44–P50) requires welcome screens, recipe galleries, config importers, interactive API explorers, contextual help, and progress trackers — each one demands UI primitives that mature frameworks provide out of the box.
- **Two rendering models coexist.** Some pages use typed reactive renderers directly; others mount through the reactive registry with legacy form helpers. This hybrid creates cognitive overhead for developers and agents working across the UI.
- **No component-level testing with standard tooling.** The hand-rolled virtual DOM cannot be tested with React Testing Library, Storybook, or any standard frontend testing tool. Component tests assert on custom virtual DOM node shapes instead of rendered behavior.
- **Talent and tooling friction.** Frontend engineers joining an enterprise team expect React/Vue/Svelte — not a bespoke 500-line rendering engine. IDE support (autocomplete, linting, refactoring) is weaker for custom tagged-template HTML than for JSX/TSX.

### 3.2 API Contract — Shared TypeScript Types Are Not Enough

`src/shared/api-types.ts` provides compile-time safety within the TypeScript monorepo, but it falls short of enterprise requirements:

- **No machine-readable contract.** CI/CD pipelines, external consumers, partner integrations, and SDK generators cannot consume TypeScript interfaces. Large teams need an OpenAPI/JSON Schema spec that tools can validate, diff, and generate clients from.
- **No versioning.** There is no mechanism to track breaking changes, deprecate fields, or maintain backward compatibility across API versions.
- **No documentation generation.** The shared types file is the API reference, but it produces no browsable documentation, no Swagger UI, and no Postman collection.
- **Coupled to monorepo build.** If the UI is ever built separately (e.g., in a Vite dev server), the shared import path breaks.

### 3.3 Backend Coupling — PluginRegistry Leaks Into the API Layer

The P60 service layer improved route handlers, but the underlying dependency graph still couples the admin API to plugin internals:

- **`PluginRegistry` is passed through services.** Services like `PluginService` receive the full registry and call `registry.getPlugin('logging')` to access plugin internals. A field rename or method change inside the logging plugin can break admin API behavior without any route-level type error.
- **No interface boundary.** There is no abstract interface between the admin/service layer and the plugin runtime. The admin API knows about `LoggingPlugin` internals (runtime state shape, control actions, config history) rather than consuming a stable plugin-facing API.
- **Testing requires full plugin instantiation.** Service-level unit tests must construct real plugin instances because there is no mockable interface boundary.

### 3.4 No Admin API Security

The admin API listens on port 9090 with zero authentication or authorization. Any process or network peer that can reach the port can read configuration, mutate logging policy, purge spillover, and access recent canonical events. This is acceptable for a local dev sidecar but unacceptable for enterprise deployments where:

- Multiple teams share infrastructure and the admin port may be network-accessible.
- Compliance requires audit trails for configuration changes with authenticated actor identity.
- Secret material (API keys, TLS certificates) is managed through the admin API.

### 3.5 No Enterprise Operability Documentation

Aetheros has no SRE runbooks, failure mode documentation, data retention policies, or privacy impact assessments. Enterprise adoption requires these artifacts before a security or compliance review can approve deployment.

---

## 4. Why the Zero-Dependency Constraint Was Lifted

The V1 architecture was built around a hard constraint: **"Zero-dependency self-contained HTML — no external frameworks, no CDN loads, no separate static file serving."** This constraint was motivated by the sidecar deployment model (a single `docker run` or `npx` should serve the UI) and DX simplicity (read the source, understand the system).

We are lifting this constraint for the following reasons:

1. **Unmanageable string-concatenation debt.** Even with the reactive layer, the UI codebase mixes two rendering approaches, uses custom tagged-template HTML instead of standard JSX, and requires hand-built versions of routing, data fetching, form state, and accessibility patterns that React provides out of the box. Every DX feature in P44–P50 would add more custom infrastructure.

2. **Enterprise scalability requires standard tooling.** Large teams cannot onboard onto a bespoke rendering engine. Enterprise frontend work requires standard component testing (React Testing Library), standard state management (TanStack Query, Zustand), standard routing (React Router), and standard IDE support (JSX/TSX autocomplete, ESLint plugins, Storybook).

3. **Modern bundlers preserve the single-process model.** Vite produces a static `dist/` folder of HTML, CSS, and JS files. Fastify can serve these files with a single `@fastify/static` registration or even inline them into a single HTML response. The deployment model does not change — Aetheros remains a single-process sidecar. The build pipeline runs at development time, not at deployment time.

4. **The "read the source" DX goal is better served by standard code.** A React component written in TSX with React Router and TanStack Query is more readable to more developers than a tagged-template-literal component using a custom `h()`/`render()`/`component()` API. Standard patterns are documentation.

**What is preserved:** The single-process sidecar deployment model. Fastify serves the compiled frontend assets. No separate frontend server in production. No CDN dependency at runtime.

---

## 5. Recommended Architecture Direction (V2)

### 5.1 Guiding Constraints

1. **Single-process sidecar.** The admin API and UI are served from the same Fastify instance. No separate frontend server in production.
2. **OpenAPI as the contract source of truth.** The API contract is defined in an OpenAPI 3.1 specification, not in TypeScript interfaces. TypeScript types are generated from the spec, not the other way around.
3. **Standard frontend stack.** React (or Preact) with Vite, using established ecosystem libraries for routing, data fetching, and testing.
4. **Strict backend boundaries.** The admin API interacts with a clean service layer through defined interfaces. No plugin internals leak into the API surface.
5. **Security by default.** The admin API requires authentication for all mutating endpoints and optionally for read endpoints.

### 5.2 Frontend: React + Vite SPA

**Stack:**

| Concern | Choice | Why |
|---------|--------|-----|
| Framework | React 18+ (or Preact for size) | Industry standard, massive ecosystem, strong TypeScript support |
| Build tool | Vite | Fast HMR in development, optimized production builds, zero-config TypeScript/JSX |
| Routing | React Router v6+ | Standard SPA routing with nested layouts, lazy loading |
| Data fetching / cache | TanStack Query (React Query) | Automatic caching, background refetching, SSE integration, optimistic updates |
| SSE integration | TanStack Query + native `EventSource` | TanStack Query manages cache invalidation; `EventSource` provides the push channel |
| Component testing | React Testing Library + Vitest | Behavior-driven component tests, no custom virtual DOM assertions |
| Styling | CSS Modules or Tailwind CSS (evaluated during P67) | Scoped styles without runtime overhead |

**Build output:** Vite produces a `dist/` folder containing `index.html`, hashed JS/CSS bundles, and static assets. This folder is committed or built at CI time and served by Fastify via `@fastify/static` or inlined at build time.

**Development workflow:** `vite dev` runs a local dev server with HMR that proxies API calls to the Fastify backend. This gives frontend developers instant feedback without rebuilding the backend.

**Production serving:** Fastify registers a static file handler for the `dist/` folder. All non-API routes fall through to `index.html` for client-side routing. The deployment model is unchanged — `docker run` or `npx aetheros` serves both the API and the UI.

### 5.3 API Contract: OpenAPI 3.1

Replace `src/shared/api-types.ts` with a formal OpenAPI 3.1 specification as the single source of truth for the admin API contract.

**Approach:**

1. **Spec file:** `openapi/admin-api.yaml` — the canonical, version-controlled API specification.
2. **TypeScript generation:** Use `openapi-typescript` to generate TypeScript types from the spec. Both the Fastify backend and the React frontend import these generated types.
3. **Runtime validation:** Use `@fastify/swagger` and `@fastify/type-provider-typebox` (or direct AJV integration) to validate request/response shapes against the OpenAPI spec at runtime.
4. **Documentation:** `@fastify/swagger-ui` serves interactive API documentation at `/api-docs` in development. Optionally available in production behind authentication.
5. **Versioning:** The OpenAPI spec includes a version field. Breaking changes increment the major version. CI checks detect breaking changes via `openapi-diff` or similar tooling.
6. **SDK generation:** Enterprise consumers can generate clients in any language from the OpenAPI spec using `openapi-generator`.

**Migration from shared types:** The existing `src/shared/api-types.ts` is replaced by generated types from the OpenAPI spec. The transition is mechanical — for each interface in `api-types.ts`, the equivalent schema is defined in the OpenAPI spec, and the generated output replaces the manual interface.

### 5.4 Backend: Strict Service Layer with Interface Boundaries

Build on the P60 service layer to introduce strict interface boundaries between the admin API and plugin internals.

**Key changes:**

1. **Plugin-facing interfaces.** Define abstract interfaces (e.g., `ILoggingPluginRuntime`) that expose only the operations the admin API needs: `getRuntimeState()`, `updateConfig()`, `controlRuntime()`, `getConfigHistory()`. The admin services depend on these interfaces, not on concrete plugin classes.
2. **Dependency injection.** Services receive interface-typed dependencies at construction time. In tests, these can be replaced with mocks or stubs without instantiating real plugins.
3. **No `PluginRegistry` in the API layer.** The admin server receives pre-constructed services during initialization. Services do not hold references to the registry or look up plugins by name at request time.
4. **Response shaping at the service boundary.** Services return typed response objects that match the OpenAPI spec. Route handlers do not transform plugin internals into API shapes — that mapping lives inside the service, behind the interface boundary.

### 5.5 Admin API Security

Add authentication and authorization to the Fastify admin server.

**Approach:**

1. **API key authentication.** Support static API keys configured via environment variable (`AETHEROS_ADMIN_API_KEY`) or config file. Requests must include the key in an `Authorization: Bearer <key>` header or `X-API-Key` header.
2. **Optional mTLS.** For enterprise deployments, support mutual TLS on the admin port using the existing transport-security infrastructure.
3. **Role-based access (future).** The initial implementation supports a single admin role. The authentication middleware is designed to be extended with role-based access control in a future phase.
4. **Audit trail.** All mutating API calls log the authenticated actor identity (API key name or certificate CN) alongside the existing config-history change records, and the auth layer emits structured success, failure, and rate-limit events through a dedicated audit logger for enterprise monitoring.
5. **Opt-in for local development.** Authentication is disabled by default when Aetheros runs in `--target` quick-start mode or when no API key is configured. This preserves the zero-friction local dev experience.

### 5.6 State Management: TanStack Query + SSE

The existing SSE infrastructure (P61) is preserved and enhanced:

- **TanStack Query** manages all server state (caching, background refetch, optimistic updates, error/loading states).
- **SSE events** invalidate or update TanStack Query cache entries, replacing the custom pub/sub store from P62.
- **Polling fallback** remains for corporate proxy environments where SSE is blocked.
- **ETag support** (P61) continues for slow-changing endpoints like capabilities and config history.

### 5.7 UI Testing: React Testing Library + Vitest

- **Component tests** use React Testing Library to render components and assert on DOM behavior (user interactions, visible text, accessibility roles) rather than virtual DOM node shapes.
- **Integration tests** render full pages with mocked API responses via MSW (Mock Service Worker) or TanStack Query's test utilities.
- **E2E tests** use Playwright against the running Fastify + Vite build.
- **Accessibility baseline** is WCAG 2.2 AA for the operator UI's real browser flows. `P84-T3` added `@axe-core/playwright` audits for the dashboard, setup, and configuration routes; setup and configuration currently pass that scoped audit, while the current known violation is a dashboard first-run `color-contrast` issue on `#dashboard-first-log-title`.
- **Visual regression** (optional, future) uses Storybook + Chromatic or similar.

---

## 6. Migration Phases (P64–P69)

The migration is sequenced to minimize risk and deliver value incrementally. Each phase is independently shippable and testable.

### Phase P64: API Contract Formalization (OpenAPI)

- **Status:** done (2026-03-29)
- Create `openapi/admin-api.yaml` with OpenAPI 3.1 schemas for all admin API request/response shapes.
- Set up `openapi-typescript` code generation pipeline.
- Add `@fastify/swagger` for runtime validation and `@fastify/swagger-ui` for dev-time documentation.
- Replace `src/shared/api-types.ts` imports with generated types across admin routes and UI bootstrap.
- Add CI checks for OpenAPI spec validity and breaking-change detection.
- **Delivered:** canonical `openapi/admin-api.yaml`, generated `src/generated/admin-api.ts`, a spec-backed `src/shared/api-types.ts` adapter with compile-time assertions, Fastify route schemas derived from the spec, `/api-docs` Swagger UI output, and validation scripts for spec health, breaking-change checks, and intentional compile-drift verification.
- **Dependencies:** P63 (V1 architecture migration complete).
- **Risk:** Low. Mechanical type replacement with no runtime behavior changes.

### Phase P65: Admin API Security

- Add authentication middleware to Fastify admin server (API key via `Authorization` header or `X-API-Key`).
- Support optional mTLS on the admin port.
- Add authenticated actor identity to config-history change records and audit logs.
- Add schema/config support for `admin.auth` settings.
- Keep authentication opt-in for local dev (disabled when no key configured).
- **Dependencies:** P64 (OpenAPI contract must be in place for security middleware to validate against).
- **Risk:** Medium. Authentication changes affect every admin API consumer. Opt-in default mitigates breaking existing workflows.

### Phase P66: Backend Decoupling

- **Status:** done (2026-03-29)
- Define plugin-facing interfaces (`ILoggingPluginRuntime`, etc.) in `src/admin/interfaces/`.
- Refactor admin services to depend on interfaces instead of concrete plugin classes.
- Remove `PluginRegistry` references from the admin API layer.
- Ensure service-level unit tests use mocked interface implementations.
- **Delivered:** `src/admin/interfaces/plugins.ts` now defines the admin-facing plugin contracts, `src/plugins/admin-plugin-catalog.ts` adapts registry-backed plugins outside `src/admin/`, admin services/context/server consume `IPluginCatalog` and `ILoggingPluginRuntime` instead of `PluginRegistry`, `aetheros start` now passes the same interface boundary into the admin server, and the service-unit suite uses mocked interface fixtures instead of live registry instances.
- **Dependencies:** P64 (services must return OpenAPI-typed responses).
- **Risk:** Medium. Interface extraction requires careful behavior preservation. Existing integration tests provide safety net.

### Phase P67: Vite + React Toolchain Setup

- **Status:** done (2026-03-29)
- Scaffold the Vite project under `src/ui/` (or `ui/`) with React, TypeScript, React Router, and TanStack Query.
- Configure Vite's `build.outDir` to produce assets that Fastify can serve.
- Update Fastify admin server to serve the Vite `dist/` folder via `@fastify/static`.
- Set up Vite dev server proxy to forward API calls to the Fastify backend.
- Add React Testing Library + Vitest configuration for component tests.
- Create a minimal "shell" app (navigation, layout, one placeholder page) to validate the full pipeline.
- **Delivered:** a Vite project now lives under `src/ui/react-app` with React, React Router, TanStack Query, and a typed placeholder Dashboard shell; Vite builds to `dist/operator-ui`; Fastify serves the built SPA at `/ui` with `/ui/*` falling back to `index.html`; the legacy hand-rolled UI remains available at `/ui-legacy`; Vite dev-server proxies are defined for admin APIs; and React Testing Library + Vitest now cover the shell plus Vite config.
- **Dependencies:** P64 (generated types from OpenAPI spec are imported by React components).
- **Risk:** Medium. Build pipeline changes require careful integration testing. The existing hand-rolled UI continues to work until pages are migrated.

### Phase P68: UI Framework Migration

- **Status:** done (2026-03-29)
- Rewrite existing operator UI pages as React components, starting with the most interactive pages (Event Inspector, Delivery Controls, Dashboard) and proceeding through the remaining pages.
- Replace the hand-rolled pub/sub store with TanStack Query for server state and React context/Zustand for UI state.
- Integrate SSE with TanStack Query cache invalidation.
- Add React Testing Library component tests for each migrated page.
- Remove the legacy hand-rolled reactive rendering layer and inline script code once all pages are migrated.
- Remove `buildOperatorUI()` and the server-side HTML string generation path.
- **Delivered:** all operator routes now render through the Vite/React SPA; `/ui-legacy` serves the same app as a compatibility alias (including deep links and old hash-route normalization); the legacy hand-rolled operator UI tree, `buildOperatorUI()`, and the server-side HTML string generation path were removed; and admin/browser regressions now validate the React routes plus alias behavior.
- **Dependencies:** P67 (React toolchain must be operational).
- **Risk:** Highest phase. Incremental page migration with feature-flag or route-level switchover. Both old and new UIs can coexist during transition via path-based routing.

### Phase P69: Enterprise Operability Documentation

- **Status:** done (2026-03-29)
- Create SRE runbooks for common operational scenarios (delivery degradation, spillover exhaustion, admin API unavailability, config rollback procedures).
- Document failure modes and recovery procedures for each delivery transport.
- Create data privacy and retention documentation (what Aetheros stores, where, for how long, how to purge).
- Create security hardening guide (admin API authentication, mTLS setup, network segmentation recommendations).
- **Delivered:** `docs/SRE_RUNBOOKS.md`, `docs/FAILURE_MODES.md`, `docs/DATA_PRIVACY_AND_RETENTION.md`, and `docs/SECURITY_HARDENING.md`, each cross-checked against the shipped proxy, delivery, auth, admin, and React UI implementation.
- **Dependencies:** P65 (security documentation requires the auth implementation to be complete).
- **Risk:** Low. Documentation-only phase with no code changes.

### Sequencing Relative to Existing Roadmap

```
P15-P43 (Foundation + Enterprise Reliability)    ← done
P54-P57 (Code Health)                            ← done
P51-P53 (Shipped-Code Improvements)              ← done
P58-P63 (V1 Architecture Migration)              ← done
    │
P64 (OpenAPI Contract Formalization)             ← done
P65 (Admin API Security)                         ← done
P66 (Backend Decoupling)                         ← done
P67 (Vite + React Toolchain Setup)               ← done
P68 (UI Framework Migration)                     ← done
P69 (Enterprise Operability Docs)                ← done
    │
P44-P50 (DX-First Extension)                    ← built on the enterprise foundation
```

The enterprise architecture phases (P64–P69) completed before the DX-first extension (P44–P50). That sequencing avoided building welcome screens, recipe galleries, config importers, and interactive API explorers on the hand-rolled reactive layer, and it kept those features on the React stack from the start.

### Post-V2 Operator Experience Refinement, Review Carry-Forward, And Hardening (P70–P79)

The next UI, review carry-forward, and hardening work does **not** reopen architecture decisions. Phases `P70–P79` stay on the shipped React + Vite + TanStack Query + OpenAPI-generated-types + Fastify stack and focus on product-layer refinement plus explicit follow-through from the independent review system:

- A live browser audit of every top-level route confirmed the main product-layer issues are heavy shell chrome, bulky onboarding/forms, sparse runtime pages, monolithic authoring surfaces, and at least one concrete UI-trust bug on Configuration (unsupported export preview request spam with duplicate toasts). The roadmap refinement work should stay anchored to those observed surfaces.
- `P71` is complete: the shipped React UI now hydrates Setup from the live config, keeps Configuration drafts aligned with persisted apply/rollback/refetch results, suppresses unsupported OTel export-preview request/toast spam, and resyncs `/config` state more reliably after SSE reconnects.
- `P72` is complete: the shared visual system now uses calmer light surfaces, subtler dividers, quieter pills/help affordances, flatter shared cards and empty states, softer form chrome, and clearer typography/spacing while staying on the same React + shared CSS stack.
- `P73-T1` is complete: the calmer system now covers the global shell, topbar, sidebar, setup-progress rail, and shared page-header pattern without changing the underlying data-flow architecture.
- `P73-T2` is complete: the dashboard and first-run setup surfaces now use flatter onboarding hierarchy, a dedicated first-log preview, calmer partner-path navigation, and a richer live-config-aware setup context panel without changing the underlying data-flow architecture.
- `P73-T3` is complete: the calmer system now covers the runtime analytics surfaces (Channels, Event Inspector, Delivery, Spillover, and Metrics) with denser KPI strips, lighter filter/guidance panels, quieter status treatments, and calmer tables on the same React + Query + SSE stack.
- `P74-T1`, `P74-T2`, and `P74-T3` are complete: the same calmer system now covers setup/output workflows, configuration authoring surfaces across Configuration/Reuse/Processing, and the Recipes/Learn/Capabilities discovery pages without changing the underlying React + Query + SSE + Fastify stack.
- `P75` is complete: interaction polish, responsive hardening, dedicated route-layout guardrails, and refreshed live README screenshots now protect the refined shell/dashboard/setup/runtime/configuration/discovery surfaces on the same React + Query + SSE + Fastify stack.
- `P76-T1` is complete: the shipped runbook/security docs now match the real logging preflight request and protected non-mutating admin operations, and the stale review-plan test inventory count is reconciled with the current repository.
- `P76-T2` is complete: the previously failing focused suites plus the full lint/build/test stack now pass cleanly on the shipped React/OpenAPI/Fastify implementation, so the review-blocking stability follow-through is closed without changing the architecture direction.
- `P77-T1` is complete: request-scoped logging rule config and preview flows now reject runtime-managed output/delivery topology changes that would diverge from the long-lived compiled channel runtime, route-specific targeting continues to flow through `rule.delivery.outputs`, and runtime health plus the OpenAPI/CLI contract now report `bounded-block` with optional `blockTimeoutMs` when `overflow: "block"` can briefly block the request path.
- `P77-T2` is complete: OTLP queue sizing now prepares export entries once and estimates bytes without enqueue-time full-request stringification, and the shared-backpressure follow-through concluded that the existing channel-level `deliveryHealth` summary remains the supported cross-transport signal because HTTP and OTLP bounded-block waits already overlap within a channel.
- A direct code audit also confirmed several non-UI-polish gaps that deserved their own seeded work: the admin server still relied on plain `app.close()` while the proxy server had explicit timeout-based teardown, `src/cli/commands/start.ts` still registered async shutdown handlers without a re-entrancy guard, the largest unit tests still lived in multi-thousand-line files, and the repo still lacked a first-class browser E2E harness wired into package scripts. `P78` closes the shutdown and logging-plugin modularity items; `P79` carries the remaining testability and browser-regression gaps.
- `P78` is complete: the lifecycle and backend modularity follow-through now covers admin/proxy shutdown parity, CLI shutdown hardening, and logging-plugin orchestration extraction on the same React/OpenAPI/Fastify stack.
- `P79-T1` is complete: the largest admin and logging-plugin unit megafiles were decomposed into focused helper-backed domain suites so failures localize more clearly without reducing behavioral coverage.
- `P79-T2` is complete: the repo now ships a first-class Playwright harness, wired into package scripts and README guidance, that boots the real Aetheros/Admin stack in-process and covers dashboard first-run guidance, guided setup apply, config-history rollback, and SSE/React Query live updates through the Fastify-served `/ui` path.
- `P79-T3` is complete: admin app construction now isolates Fastify transport/auth/OpenAPI/static setup, runtime bootstrap/service assembly, route composition, and shutdown orchestration into focused modules while preserving one Fastify process, the same admin contracts, and the same bounded SSE/keep-alive teardown behavior.

These phases are explicitly **not** a third migration. Do not reopen the framework, routing, data-fetching, API-contract, or build-tool choices unless a new user directive changes scope. With `P79` complete, there is no remaining seeded architecture/testability hardening task on this stack until the roadmap is extended again by user direction.

---

## 7. Risks and Mitigations

| Risk | Severity | Mitigation |
|------|----------|------------|
| React/Vite adds build complexity and dependencies | Medium | Vite is zero-config for TypeScript/React. The build output is static files served by Fastify — no runtime framework dependency. |
| Two UIs coexisted during P68 migration | High | Route-level switchover kept migrated pages on React while unmigrated pages stayed on the legacy path. Each page was fully legacy or fully React until the migration completed. |
| OpenAPI spec maintenance overhead | Medium | CI checks enforce spec validity. Generated types ensure compile-time drift detection. The spec replaces manual type maintenance, not adds to it. |
| Authentication breaks existing scripts/integrations | Medium | Auth is opt-in by default. Disabled when no API key is configured. Breaking change is documented with migration guide. |
| Mis-trusting `X-Forwarded-For` when `server.trustProxy` is enabled | Medium | Enable `trustProxy` only when Aetheros is reachable exclusively through a trusted reverse proxy or load balancer that strips and rebuilds `X-Forwarded-For`. Aetheros trusts only the first syntactically valid hop and falls back to the socket remote address for malformed values. |
| Bundle size increase from React | Low | Preact (3KB gzipped) is an option if React's size (~40KB gzipped) is unacceptable. TanStack Query adds ~12KB. Both are small relative to the UI's own code. |
| Agent/developer onboarding to new stack | Low | React/Vite/TanStack Query are the most widely documented frontend tools. Standard patterns reduce onboarding time compared to the custom reactive layer. |

---

## 8. What Not To Do

These are explicit architectural non-goals for the V2 migration. If a future task or agent proposes any of these, they should be rejected unless the user explicitly overrides.

| Approach | Why Not |
|----------|---------|
| **GraphQL** | The API surface is well-defined and resource-oriented. GraphQL adds schema maintenance overhead, query complexity, and a new dependency without meaningful benefit for ~30 endpoints serving a small number of clients. |
| **WebSocket for real-time data** | SSE (already shipped in P61) is simpler, HTTP-native, works with standard HTTP/2 multiplexing, and sufficient for unidirectional server-to-client push. WebSocket adds connection management complexity for no gain. |
| **Micro-frontend architecture** | Aetheros is a single product. React component boundaries are sufficient. |
| **Server-side rendering (Next.js, Remix)** | The UI is a local admin dashboard, not a public-facing website. SSR adds complexity without SEO or first-paint benefits for this use case. |
| **Separate frontend deployment** | The UI must be served from the same Fastify process. No CDN, no separate origin, no CORS complexity. |
| **Vue, Svelte, or Angular** | React has the largest ecosystem, the most hiring pool, and the best TypeScript tooling. For a product targeting enterprise teams, React is the safest choice. |
| **Hand-rolling another custom rendering layer** | The V1 experiment proved that custom rendering layers create scaling problems. Use the ecosystem. |
| **Keeping `src/shared/api-types.ts` alongside OpenAPI** | Two sources of truth for the API contract will drift. The OpenAPI spec is the single source; TypeScript types are generated from it. |
| **Writing new custom CSS component classes after P120** | The 2026-04-04 decision replaced `styles.css` hand-rolled components with shadcn/ui + Tailwind. New UI styles go in Tailwind utility classes or shadcn component variants — not in `styles.css`. The only exception is `:root` CSS variable token definitions. |

---

## 8a. Approved UI Component Layer (2026-04-04 decision)

The hand-rolled `styles.css` (5,185 lines) and custom `ui.tsx` component library are being replaced by:

| Layer | Library | Notes |
|-------|---------|-------|
| **Utility CSS** | **Tailwind CSS v4** | Replaces all custom component CSS classes. During the coexistence phase (`P120–P122`), `styles.css` imported Tailwind theme + utilities without preflight so the legacy UI stayed visually unchanged while old classes still existed. After `P123`, `styles.css` is certified down to Tailwind theme/preflight/utilities imports plus the shared `:root` token layer. |
| **UI primitives** | **shadcn/ui** | Components you own (not a runtime dependency) built on Radix UI. Accessible, unstyled-to-start, styled with Tailwind variants. Lives in `src/ui/react-app/src/components/ui/`. |
| **Class merging** | `clsx` + `tailwind-merge` via `cn()` | Utility in `src/ui/react-app/src/lib/utils.ts`. |
| **Design tokens** | CSS variables in `:root` | The only content that remains in `styles.css` after P123. |

**Migration programme:** `P120` (infrastructure) → `P121` (atomic components) → `P122` (shell/layout) → `P123` (CSS cleanup + certification). After P123, all new UI code uses shadcn/ui + Tailwind exclusively.

**Why shadcn/ui over MUI / Chakra / Ant Design:** Components are copied into the repo (you own them), built on accessible Radix primitives, styled with Tailwind (no CSS-in-JS runtime), easy to customize per-component without fighting a library's override system.

---

## 9. Decision Rationale Summary

| Decision | Rationale |
|----------|-----------|
| Lift zero-dependency constraint | String-concatenation debt, hand-rolled reactive layer scaling limits, enterprise team onboarding friction, and modern bundlers that preserve the single-process model. |
| React over Preact/htm | Larger ecosystem, better TypeScript tooling, more hiring pool. Preact remains a fallback if bundle size becomes a concern. |
| Vite over webpack/rollup | Fastest build tool, zero-config TypeScript/JSX, excellent dev server with HMR. |
| OpenAPI over shared TypeScript types | Machine-readable, versionable, language-agnostic, CI-checkable, documentation-generating. Scales to enterprise consumers and partner integrations. |
| TanStack Query over custom pub/sub store | Handles caching, background refetch, SSE integration, loading/error states, and optimistic updates out of the box. Eliminates custom state management code. |
| API key auth over OAuth/OIDC | Simplest secure option for a sidecar admin API. OAuth/OIDC can be added later if needed for SSO integration. |
| Interface boundaries over direct plugin access | Enables testing without full plugin instantiation, prevents plugin internal changes from breaking the API surface, and documents the contract between layers. |
| Enterprise docs phase (P69) | Compliance and security reviews require these artifacts. Shipping them alongside the technical changes prevents a documentation bottleneck at adoption time. |
| shadcn/ui + Tailwind CSS v4 over hand-rolled CSS (2026-04-04) | 5,185-line custom `styles.css` had scaled to a maintenance burden and required every new UI pattern to be built from scratch. shadcn/ui gives accessible Radix-based primitives you own; Tailwind eliminates bespoke CSS class proliferation. Migration programme is P120–P123. |
| V1 migration preserved, not reverted | The service layer (P60) and SSE infrastructure (P61) remain valid. Only the UI rendering layer (P62–P63) and shared types (P59) are replaced. |

---

## 10. Reusable Agent Prompt

The following prompt block can be given to any coding agent working on Aetheros's backend or UI. Copy it as-is or adapt for the specific task.

```
## Architecture Context for Backend + UI Work

Before starting any task that touches the admin API backend (src/admin/), operator UI
(src/ui/), or the contract between them, read docs/UI_BACKEND_ARCHITECTURE.md first.
It defines the V2 target architecture, migration phases (P64–P69), and explicit non-goals.

Key rules:
1. The operator UI is a React + Vite SPA (migration completed in P68). New UI work must
   use React components with TypeScript (TSX). Do not reintroduce a custom rendering
   layer — the legacy hand-rolled reactive renderer was removed in P68.
2. The API contract source of truth is the OpenAPI spec at openapi/admin-api.yaml.
   TypeScript types are generated from the spec. `src/shared/api-types.ts` is a
   composition layer over the generated types — extend OpenAPI first, do not invent
   new HTTP shapes in the composition file.
3. New admin API endpoints should be defined in the OpenAPI spec first, then implemented
   in route handlers with runtime validation via @fastify/swagger.
4. Backend services must depend on plugin-facing interfaces (shipped in P66),
   not on concrete plugin classes or PluginRegistry.
5. Do not add GraphQL, WebSocket, Vue, Svelte, Angular, SSR frameworks, or micro-frontend
   patterns. See Section 8 of the architecture doc for the full non-goals list.
6. Real-time data uses the existing SSE endpoint (P61). In React, integrate SSE with
   TanStack Query cache invalidation.
7. Authentication is required for mutating admin API endpoints.
   Include authentication in new endpoint implementations. The browser UI must attach
   admin credentials when auth is configured (see P81 for the browser auth integration).

Migration phase status (check PROGRESS_TRACKER.md for current state):
- P64: OpenAPI Contract Formalization (done)
- P65: Admin API Security (done)
- P66: Backend Decoupling (done)
- P67: Vite + React Toolchain Setup (done)
- P68: UI Framework Migration (done)
- P69: Enterprise Operability Documentation (done)
- P70–P79: Post-V2 operator experience refinement, review carry-forward, and hardening (all done)
- P80: UI Design Maturity and Premium Polish (historically shipped but not sufficient on its own — see Section 11)
- P89–P92: Deep UI architecture rework (historically shipped but not sufficient on their own — see Sections 11.7–11.8)
- P93: Original information-architecture pass (superseded by the broader recovery programme)
- P99: Enterprise UI recovery audit and planning correction (done)
- P100–P106: Enterprise UI recovery programme (complete)

The enterprise architecture phases (P64–P69) are already complete. Any remaining or
future DX-first extension work should stay on the shipped React/Vite/OpenAPI stack
rather than reopening the pre-V2 architecture choices.

For all design-quality work in P80, P89–P92, and the recovery programme P100–P106:
every implementation task requires live browser review against the seven acceptance
criteria in Section 11.3 of this document before it can be marked done. For the recovery
programme, the route failures and evidence in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`
are additional mandatory inputs. Passing functional regressions is necessary but not
sufficient.
```

---

## 11. UI Design Quality Standards and Direction

This section is the source of truth for Aetheros's operator UI design quality standards. It defines what "enterprise-grade" means for every route, what patterns are explicitly prohibited, and what the acceptance criteria are for all P80 work. `docs/MASTER_PLAN.md` and `docs/PROGRESS_TRACKER.md` may reference this section by section number, but they must not restate or fork these criteria.

### 11.1 Design North Star

The Aetheros operator UI must present as serious, premium software. A senior engineer evaluating Aetheros for enterprise adoption must not find the UI a liability. The product must not feel like a student project, a hackathon prototype, or a feature-complete-but-visually-immature internal tool.

Reference standard: Linear, Vercel Dashboard, Stripe Radar, Railway, Tailscale Admin. These products share a quality: calm composition, strong typographic hierarchy, disciplined color restraint, flat surfaces with minimal chrome, and confident control styling. That is the target.

### 11.2 Current State and Gap (as of the P99 audit)

The P70–P75 redesign and the later P80/P89–P92 work delivered real improvement over the original operator UI: calmer colors, lighter surfaces, reduced nesting, fewer badges, and better baseline spacing. However, the full-route Playwright audit captured in `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` confirmed that the product still does **not** read as premium enterprise software. The product still exhibits:

- **Box accumulation:** Sections grouped in bordered containers that are themselves inside larger bordered containers. The Channels page, for example, presents two large bordered channel panels each containing further bordered subsections for every configuration attribute ("LEVEL", "LOCAL MODE", "DESTINATIONS" each in their own bordered box). The Dashboard presents multiple equal-weight bordered panels that compete rather than compose.
- **Equal-weight composition:** Dashboard stat cards, operator guidance panels, and content surfaces all receive the same visual prominence. Nothing is clearly primary.
- **Badge and pill inflation:** Routine status states — "unconfigured", "disabled", "pending", "waiting" — are displayed as colorful full-width pill badges on every element that has a status, creating visual noise rather than information.
- **Label-above-value card grids:** Stat cards use small uppercase labels above large values, each in their own bordered box, arranged in a row — the most common immature dashboard pattern.
- **Inconsistent alignment:** Form labels, input edges, and content margins vary within and between pages.
- **Weak navigation model:** Sidebar groupings and route labels still require product knowledge, feel overlong, and do not create a crisp workflow mental model.
- **Timid typography:** Headings, labels, metadata, helper text, counters, and dense operational copy still cluster too closely in visual weight.
- **Poor density control:** Several routes feel simultaneously sparse and crowded because whitespace, disclosure, and page-template rules are still too generic.
- **Under-designed review surfaces:** Setup review, Outputs draft, Simulator results, and Configuration still rely too heavily on raw config/code blocks without enough decision-support framing.

These are not minor polish issues. They combine to give the product a visual register that still reads as amateur relative to modern observability/admin SaaS. The recovery programme P100–P106 exists because the narrower post-P92 plan was too shallow.

### 11.3 Acceptance Criteria — All Routes

A route passes the enterprise design bar when all of the following are true:

1. **Hierarchy is readable in 5 seconds.** The three most important facts on the page can be extracted by scanning, without reading paragraph text.
2. **Box count is minimal.** No more than two visually prominent bordered regions on initial viewport. A page that requires more than this must justify the exception explicitly.
3. **No decorative separation.** Every border, divider, and panel chrome element communicates structural purpose. Decorative separation must be removed.
4. **Status is calm.** Routine status states use typography weight changes, subtle muted color, or small monochrome dot indicators — not prominent colored pill badges.
5. **Alignment is consistent.** Text edges, input left edges, and label widths align within sections. Content does not look arbitrarily placed.
6. **A clear primary focal point exists.** Every page has one obvious center of attention. Secondary information is visually subordinate.
7. **Controls feel production-grade.** Buttons, toggles, and form inputs match the visual register of commercial software — not rounded, colorful, or heavily tinted like a prototype.

### 11.4 Explicitly Prohibited Patterns

These patterns must be eliminated wherever they exist and must not appear in new work:

| Pattern | Description | Why Prohibited |
|---------|-------------|----------------|
| Box accumulation | Bordered containers inside bordered containers. Cards inside cards. | Creates visual noise, communicates false hierarchy, reads as immature. |
| Equal-weight composition | Multiple content blocks that all receive the same visual prominence. | Prevents scanning. The user cannot identify where to look. |
| Label-above-value card grids | Individual bordered cards, each containing one uppercase label and one large value, arranged in a row. | The most common immature dashboard pattern. Flat label-value rows are always preferred. |
| Badge and pill inflation | Full-color pill badges on every routine status state. | Treats visual ornamentation as information. Status must be quieter. |
| Nested section chrome | Titled bordered sections inside form pages, inside larger bordered panels. | Creates claustrophobic, bureaucratic layouts. Use spacing and typographic headings instead. |
| Empty state decoration | Decorative bordered containers or heavy suggestion blocks compensating for absent content. | Empty states must be calm and minimal. |
| Form section overboxing | Every form section in its own titled bordered panel. | Sections belong to a coherent authoring surface, not to individual containers. |
| Crowded equal-weight panel grids | Multiple panels of equal visual weight side by side when one should be primary. | Forces parsing rather than scanning. |

### 11.5 Design Language Requirements

| Element | Required | Prohibited |
|---------|---------|-----------|
| Surfaces | Flat white or near-white. Minimal fill variation. | Colored section fills, prominent gradients |
| Structural separation | Spacing and typographic hierarchy. Hairline dividers only with structural purpose. | Prominent bordered boxes for every section, nested panel chrome |
| Status communication | Monochrome dot indicators, muted typography weight. Color for critical/error states only. | Colorful full-width pill badges on routine states |
| Typography hierarchy | Four unambiguous levels: page title → section heading → primary value → secondary label. | Flat text where all elements appear the same weight |
| Color | Near-monochrome base, one accent. Color reserved for error, active, destructive states. | Decorative multi-hue accents, colored card tints, badge rainbow systems |
| Spacing | Generous and consistent. Content breathes. | Dense packing without data to justify it |
| Controls | Crisp, minimal, well-proportioned. Production software register. | Over-rounded, colorful, gradient-filled, or heavily bordered |
| Stats | Flat label-value rows or minimal KPI strips with typographic contrast. | Grid of individually bordered cards per metric |

### 11.6 P80 Implementation Phases (CSS-Level Polish)

P80 consists of four tasks focused on CSS-level pattern elimination (box chrome, badge styling, stat card borders). Each task requires live browser review of target routes against the seven acceptance criteria in Section 11.3 before it can be marked done.

`P80-T1` through `P80-T4` are historically complete as of 2026-04-03. They are retained as a record of the first enterprise-quality pass, but the `P99` audit confirmed they were not sufficient to close the actual UI gap.

| Task | Routes | Focus |
|------|--------|-------|
| P80-T1 | All routes | Full audit, document violations, eliminate box accumulation, equal-weight composition, stat-card grids, badge inflation across the full product surface |
| P80-T2 | Dashboard, Channels, Event Inspector, Delivery & Controls, Spillover Ops, Metrics & Alerts | Premium redesign of highest-frequency runtime surfaces |
| P80-T3 | Setup, Outputs, Configuration, Reuse, Processing | Premium redesign of form-heavy workflow surfaces — eliminate nested section chrome and form overboxing |
| P80-T4 | Capabilities, Recipes, Learn, global shell | Discovery surfaces, shell refinement, global typographic scale, cross-page alignment hardening — final enterprise quality pass |

### 11.7 Supplementary Depth Criteria (P89–P92)

P80's CSS-level work addressed surface patterns but not the underlying layout architecture, information density, typographic grid, or spatial composition. P89–P92 were intended to perform the structural JSX/component rework needed to meet the enterprise bar across **all 16 operator UI routes**. The `P99` audit later confirmed they improved the product but still left significant failures in shell IA, page-template quality, dense-surface composition, and review/config framing.

In addition to the seven acceptance criteria in Section 11.3, all P89–P92 tasks must satisfy these measurable depth criteria:

| # | Criterion | Measurement | Pass Threshold |
|---|-----------|-------------|----------------|
| D1 | **Section count** | Count of top-level content sections visible on initial viewport (1440px, no scroll) | ≤5 per page. Dashboard ≤5. No page may exceed 7 under any state. |
| D2 | **Dominant workspace proportion** | Percentage of main-content viewport area occupied by the primary workspace | ≥60% on every page. If a second panel exists, it must be ≤30%. |
| D3 | **Content duplication** | Number of content blocks that present the same information in different locations on the same page | Zero. No information may appear in two places on the same viewport. |
| D4 | **Typographic level count** | Number of visually distinct font-size/weight combinations used for content text (excluding navigation and footer) | Exactly 4 primary levels across all routes. A 5th muted level for supporting text is acceptable. |
| D5 | **Alignment grid compliance** | For each page: do all section headings share the same left edge? Do all form labels share the same left edge? Do all input/value elements share the same left edge? | Yes to all three questions on every page. |
| D6 | **Cross-page spatial consistency** | When navigating between any two pages, does the content left-margin, section heading position, and primary content area start at the same horizontal position? | Yes for all page transitions. |
| D7 | **Sidebar chrome** | Number of bordered card/panel elements in the sidebar | Zero. Sidebar navigation uses text items only, no bordered containers. |
| D8 | **Spacing scale adherence** | All spacing values (margin, padding, gap) between content elements follow a defined scale | All spacing values are multiples of the base unit (8px). No ad-hoc values. |

**Reporting requirement:** When marking a P89–P92 task done, the agent must report specific measurements for each relevant depth criterion — not generic "passed criteria 1-7" statements. Example: "Dashboard has 4 top-level sections (D1 pass), dominant workspace occupies ~65% of viewport (D2 pass), zero duplicated content blocks (D3 pass)."

**Playwright requirement (mandatory):** Every recovery task must use Playwright-based screenshots of all affected routes and states BEFORE making changes (baseline documentation) and AFTER changes (measurement verification). The agent must derive concrete measurements and route-specific observations from those screenshots. A task MUST NOT be marked done without screenshot evidence. Read the skill at `/Users/yuvrajmuley/.codex/skills/playwright/SKILL.md` before starting any recovery task.

**Complete UI surface coverage — no route or state left behind:**

The following table defines the COMPLETE scope of the historical P89–P93 improvement programme. It remains the baseline route/state coverage for the later enterprise recovery audit and for the broader `P100–P106` recovery work.

| Surface | Route Path | Dynamic States Required |
|---------|-----------|------------------------|
| Dashboard | `/` | First-run state (unconfigured); configured state (with traffic) |
| Capabilities | `/capabilities` | Default list; `/capabilities#<capability-id>` (anchor scroll) |
| Setup | `/setup` | Fresh/empty; `/setup?welcome=datadog`; `?welcome=elastic`; `?welcome=loki`; `?welcome=otlp`; `?welcome=local`; partially completed |
| Recipes | `/recipes` | Default (first recipe selected); customize mode active; apply success |
| Learn | `/learn` | Default; `/learn#tutorials`; `/learn#api-explorer`; tutorial preview loaded |
| Channels | `/channels` | Default (loaded); empty/loading |
| Outputs | `/outputs` | Empty (no destinations); with destinations; add-destination form open |
| Event Inspector | `/events` | Empty (no events); with events captured; filter applied |
| Payload Simulator | `/simulator` | Awaiting input; with simulation result |
| Delivery & Controls | `/delivery` | Default; paused channel state |
| Spillover Ops | `/spillover` | Healthy/idle; backlogged/recovering |
| Metrics & Alerts | `/metrics` | Default; with active alerts |
| Reusable Config | `/reuse` | Empty library; with templates defined |
| Processing | `/processing` | Empty library; with processors defined |
| Configuration | `/configuration` | Default editor; unsaved draft; validation errors |
| Global shell | sidebar + topbar | Sidebar open (mobile overlay); sidebar closed (desktop) |
| Legacy alias | `/ui-legacy/*` | `/ui-legacy/`, `/ui-legacy/setup`, `/ui-legacy/channels`, `/ui-legacy/learn` |

### 11.9 P93 Information Architecture Standards

P93 addressed the information architecture (IA) dimension of enterprise-grade UI quality in the original post-P92 plan. It remains useful as historical context, but it is now **superseded** by the broader recovery programme because the audit found that navigation, page purpose, and user-journey issues are tightly coupled to shell architecture, typography, page templates, and dense-surface composition.

#### 11.9.1 IA Quality Criteria (P93)

All P93 tasks must satisfy these criteria in addition to the P89–P92 visual criteria:

| # | Criterion | Measurement | Pass Threshold |
|---|-----------|-------------|----------------|
| IA1 | **Nav label legibility** | Can a first-time user predict what a page does before clicking its nav label? | Yes for every nav item. No label may require product knowledge to decode. |
| IA2 | **Page single purpose** | Does each page have exactly one primary job that can be stated in one sentence? | Yes for every page. A page that serves multiple distinct user jobs fails. |
| IA3 | **Cross-page content duplication** | Does the same content (tutorials, recipes, capability listings) appear on more than one page? | Zero cross-page content duplication. If content is needed on two pages, one is canonical and the other links to it. |
| IA4 | **User journey legibility** | Can a new user determine what to do next after completing the primary action on each key page? | Yes for Setup, Event Inspector, and Outputs — each must have an explicit in-page CTA pointing to the logical next step. |
| IA5 | **First-run CTA clarity** | On the Dashboard first-run state, is there exactly one visually dominant primary action? | Yes. Exactly one primary CTA (Setup wizard). Partner paths are secondary. |

#### 11.9.2 Navigation Constraints (P93-T1)

- **URL paths do not change.** The 15 operator route paths (/reuse, /processing, /delivery, /spillover, etc.) remain unchanged for backward compatibility. Only display labels change: `NAV_ITEMS` label text, `<PageHeader>` title/eyebrow, and cross-page link display text.
- Maximum 14 nav items in the sidebar after any merges
- All nav labels must be self-explanatory without product context
- Sidebar must not contain bordered card/panel elements after P89-T3 (confirmed by D7)
- Sidebar's setup progress must be expressed as a single compact text indicator, not a multi-element dashboard widget
- No compatibility footnotes or internal migration notes in the sidebar

#### 11.9.3 Page Purpose Constraints (P93-T2)

- The Learn page's sole purpose after P93-T2: answer "How do I...?" questions and expose the live API explorer
- The Recipes page's sole purpose after P93-T2: let operators apply a scenario-backed config; tutorials are a subordinate secondary path, not a competing primary surface
- No tutorial cards on the Learn page after P93-T2
- API explorer occupies ≥60% of Learn page main content area (D2 pass)

#### 11.9.4 User Journey Handoff Constraints (P93-T3)

- Each of the following page states requires an explicit in-page CTA to the next logical step:
  - Dashboard first-run state → Setup wizard (primary CTA, visually dominant)
  - Setup final step success → send a test request (inline instruction with sample command)
  - Event Inspector with captured traffic → add an output destination → Outputs
  - Outputs with first destination configured → verify delivery posture → Channels
- These CTAs must be in-page success-state elements, not hidden behind nav, sidebar, or topbar links

### 11.10 Enterprise UI Recovery Architecture (P100–P106) — Historical Partial Success

The `P99` audit established that Aetheros still needs a more opinionated architecture for shell/navigation, typography, page templates, dense operational surfaces, and review/config screens. `P100–P106` materially improved the product but the 2026-04-04 re-audit (Section 8 of `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`) concluded they did not certify it as enterprise-grade. **The `P106-T2` "no further UI changes required" conclusion is invalidated.** The active path forward is Section 11.11.

#### 11.10.1 Shell and Navigation Model

- The sidebar must communicate user jobs, not internal product taxonomy.
- Groupings must read as a workflow model with clearer emphasis on the install → verify → deliver journey.
- The shell must visually frame content, not compete with it through utility chrome or overloaded contextual blocks.
- Route names must be legible without product knowledge.

#### 11.10.2 Typography System Standards

- Replace the current type stack with a more polished enterprise-grade family that carries authority in dense operational UIs.
- Use a strict hierarchy for: page title, section heading, body copy, metadata/helper text, counters, inline status, and code/config text.
- Long-form content routes must rely on typographic hierarchy to reduce fatigue, not on extra containers.
- Dense operational pages must treat metadata and counters as part of a deliberate system, not as ad-hoc small text.

#### 11.10.3 Grid, Alignment, and Density Rules

- Every route must share one cross-page alignment grid that governs headers, section starts, rows, form labels, and supporting rails.
- Density should be intentional: no page should feel simultaneously empty in the main workspace and crowded in its supporting regions.
- Secondary content belongs behind disclosure, in subordinate rails, or in compressed inline patterns when it is not the primary task.

#### 11.10.4 Container Usage Rules

- Borders and cards are not the default structure.
- Use typographic grouping, spacing, and row architecture first.
- Large bordered surfaces are reserved for high-value evidence or editing workspaces, not for every section.
- Nested bordered sections inside larger bordered panels are prohibited on all recovery routes.

#### 11.10.5 Dense Operational Surface Patterns

- Dashboard, Channels, Event Inspector, Delivery, Spillover, Metrics, and Simulator must use purpose-built operational patterns rather than stacked content sections.
- Data rows, filters, counters, and supporting summaries must work together as one designed system.
- The first scan should reveal the route's primary operational story within seconds.

#### 11.10.6 Guided Workflow and Review Patterns

- Setup, Outputs, Configuration, Templates, and Transforms must feel like premium authoring workflows.
- Review-before-apply states must combine summary, evidence, code/config treatment, and action hierarchy.
- Raw JSON/YAML blocks are supporting evidence, not the whole composition.

#### 11.10.7 Canonical Page Templates

The recovery programme standardizes these route templates:

- **Dashboard / runtime overview:** one dominant operational story plus compressed secondary modules
- **Dense operations surface:** scannable primary evidence table/list with subordinate filters and summaries
- **Catalog / discovery surface:** high-scan listing with strong grouping and comparison rhythm
- **Guided setup / authoring surface:** dominant authoring column with compressed contextual support
- **Config review surface:** summary + evidence + code/config review + action confirmation

#### 11.10.8 Recovery Evidence Requirements

Every `P100–P106` task must:

- start from `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`
- use the audit screenshots in `output/playwright/ui-recovery-audit-2026-04-03/` as the baseline
- capture new before/after screenshots for all affected routes and states
- report route-specific improvements in navigation clarity, hierarchy, alignment, density control, and container reduction
- avoid generic pass claims without concrete evidence

### 11.8 Historical P89–P93 Implementation Phases

P89–P92 addressed structural layout architecture and composition problems that P80's CSS-level work could not fix, and the original P93 plan attempted to finish the remaining IA work. `P100–P106` materially improved the product but did not close the enterprise-quality gap (see Section 11.11). All of these sections are retained as historical roadmap context only. The active path forward is now the **Recovery II programme (`P110–P119`)** described in Section 11.11.

| Phase | Tasks | Routes in Scope | Focus |
|-------|-------|-----------------|-------|
| P89 | 3 tasks | **T1:** Dashboard, Channels, Delivery & Controls, Spillover Ops, Metrics & Alerts. **T2:** Setup, Outputs, Configuration, Reusable Config, Processing. **T3:** Capabilities, Recipes, Learn, Event Inspector, Payload Simulator, global shell. | **Layout architecture reset** — reduce runtime surfaces to ≤5 sections, fix authoring two-column duplication, reset discovery/shell/sidebar layout. **Learn note:** API explorer becomes dominant workspace; tutorial grid stays on Learn but visually subordinate (full migration to Recipes is P93-T2). |
| P90 | 2 tasks | All 16 routes | **Typographic/alignment grid** — strict four-level type scale, cross-page alignment grid enforcement across all routes |
| P91 | 2 tasks | **T1:** All 16 routes. **T2:** Dashboard, Setup, Configuration, Outputs, Reuse, Processing, Event Inspector, Channels, Capabilities, Recipes, Learn. | **Content composition** — dominant workspace enforcement on every route, progressive disclosure for secondary content |
| P92 | 2 tasks | All 16 routes | **Spacing + final audit** — spacing scale normalization, edge state refinement, comprehensive Playwright CLI screenshot audit at 1440px and 768px for every route |
| P93 | 3 tasks | Historical only | **Superseded.** The audit found that the original IA slice was too narrow. Its concerns are now absorbed by `P100`, `P104`, and `P105` inside the broader recovery programme. |

### 11.11 Enterprise UI Recovery II Architecture (P110–P119)

The 2026-04-04 re-audit (`docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`, Section 8) found that the product remains structurally bloated, visually passive, navigation-heavy, and over-claimed as complete. `P110–P119` correct these problems with a stronger structural programme and measurable acceptance criteria.

#### 11.11.1 Corrected Shell Model

- Desktop primary nav capped at **10 destinations**.
- `/channels`, `/metrics`, `/spillover`, `/reuse`, `/processing`, and `/configuration` preserved as deep-link aliases or contextual tabs rather than primary sidebar items.
- Mobile drawer fits within **one screen** before scroll.
- Shell chrome above page content stays below **96px** on desktop.

#### 11.11.2 Route Hierarchy

- **Primary routes** (visible in sidebar): Dashboard, Setup, Outputs, Events, Capabilities, Recipes, Learn, Simulator, Delivery, Channels (max 10).
- **Secondary routes** (deep-link aliases, contextual tabs, or subnav): Metrics, Spillover, Reuse, Processing, Configuration.
- All existing URLs remain functional as deep-link aliases.

#### 11.11.3 Typography System

- **Primary UI face:** `Geist Sans` (bundled).
- **Code/config face:** `IBM Plex Mono` (already bundled).
- **Explicit roles:** page title, section heading, body copy, metadata/helper text, label, counter, inline status, code/config.
- **One left-edge grid** enforced across headers, rails, forms, and dense rows.

#### 11.11.4 Page-Template Rules

- Dashboard/Setup/Configuration/Capabilities/Recipes/Learn have **at most 4 above-the-fold modules**.
- Support rails stay at or below **24% width**.
- Nested chrome is eliminated.
- **Summary-before-code** ordering on all review surfaces.

#### 11.11.5 Border Budget

- Borders and cards are not the default structure.
- Large bordered surfaces reserved for high-value evidence or editing workspaces only.
- Nested bordered sections inside larger bordered panels are prohibited.

#### 11.11.6 Dense-Surface Patterns

- Event Inspector, Channels, Delivery, Spillover, Metrics, and Simulator use **purpose-built operational patterns** (not stacked content sections).
- Data rows, filters, counters, and supporting summaries work together as one designed system.
- The first scan reveals the route's primary operational story within seconds.

#### 11.11.7 Measurable Criteria (R1–R8)

These replace the earlier D1–D8 depth criteria and the invalidated P106-T2 certification:

| ID | Criterion | Target |
|---|---|---|
| R1 | Primary nav destination count | ≤10 |
| R2 | Shell chrome height budget (desktop) | ≤96px above page content |
| R3 | Dominant workspace width | ≥70% on authoring/review routes, ≥65% on ops routes |
| R4 | Duplicated summary blocks above the fold | Zero |
| R5 | Above-the-fold module count on key routes | ≤4 |
| R6 | Summary-before-code ordering on review surfaces | 100% compliance |
| R7 | Mobile drawer scanability | One-screen before scroll |
| R8 | Route-specific CTA clarity | Dashboard/Setup/Outputs/Recipes each have one dominant CTA |

#### 11.11.8 Recovery II Evidence Requirements

Every `P111–P119` implementation task must:

- Start from the 2026-04-04 re-audit evidence in `output/playwright/ui-recovery-audit-2026-04-04/`
- Capture both full-page and viewport screenshots at `1440x1600` and `430x1200` for affected routes
- Report before/after notes with section counts, focal ratios, and duplication counts
- Measure against R1–R8 criteria where applicable
- Preserve backend/API behavior and existing route URLs
- When the sidebar is simplified, old paths become deep-link aliases or contextual tabs rather than breaking links

#### 11.11.9 Recovery II Programme Overview

| Phase | Objective | Scope |
|---|---|---|
| `P110` | Truth reset and roadmap correction | Docs only — this pass |
| `P111` | Shell navigation and route architecture recovery | `shell.tsx`, `navigation-model.ts`, `app.tsx`, `route-manifest.tsx`, `styles.css`, shell tests |
| `P112` | Typography and alignment system replacement | `styles.css`, shared UI components, page headers, table rows, authoring primitives |
| `P113` | Shell/page-template/container reset | `components/page-templates.tsx`, `shell.tsx`, `styles.css`, route wrappers |
| `P114` | Dashboard first-impression rebuild | `dashboard-page.tsx`, overview helpers, shell handoff text |
| `P115` | Runtime operations surface recovery | Events, Channels, Delivery, Spillover, Metrics, Simulator route files plus shared row/table/status helpers |
| `P116` | Guided workflow recovery | `setup-page.tsx`, `outputs-page.tsx`, `components/authoring.tsx`, related shared styles/tests |
| `P117` | Policy library and config-review recovery | `reuse-page.tsx`, `processing-page.tsx`, `configuration-page.tsx`, `page-templates.tsx`, shared code/review components |
| `P118` | Discovery, catalog, and help recovery | Capabilities, Recipes, Learn route files, help/capability content helpers, shared catalog primitives |
| `P119` | Final token polish, responsive hardening, and certification | `styles.css`, shared UI primitives, shell/tests, audit outputs, docs |

---

## Appendix — Embedded Change Notes

`P83-T3` removed the in-body HTML comment log from this document so the architecture sections read as current-state guidance. The historical notes those comments carried are preserved here:

- `2026-03-29` — Section 4 recorded the enterprise architecture pivot from the zero-dependency UI constraint to the shipped React + Vite direction.
- `2026-04-03` — Section 11 was added after post-`P70–P79` review confirmed that functional completeness did not yet meet the operator design-quality bar.
- `2026-04-03` — Section 11.7 expanded the historical `P89–P92` recovery scope to all 16 operator UI routes and made Playwright screenshot evidence mandatory.
- `2026-04-03` — Section 11.9 captured the later information-architecture follow-through after the deeper walkthrough showed that visual criteria alone were not enough.
- `2026-04-04` — Section 8a recorded the product-owner decision to replace the hand-rolled UI layer with shadcn/ui plus Tailwind CSS v4.
- `2026-04-04` — Section 11.11 recorded the Recovery II course correction after the re-audit found `P100–P106` materially improved the UI but did not certify it.
