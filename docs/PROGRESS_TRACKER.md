# Aetheros Progress Tracker

> **Last Updated:** 2026-04-05
> **Current Phase:** P82 — Enterprise security posture and IAM foundation
> **Current Task:** P82-T4 — Supply chain and SBOM documentation
> **Overall Status:** 267 total; 215 done; 46 pending; 6 superseded

---

## Status Dashboard

| Phase | Name | Tasks | Done |
|-------|------|-------|------|
| P82 | Enterprise security posture and IAM foundation | 4 | 3 |
| P83 | Documentation consistency and staleness cleanup | 3 | 0 |
| P84 | Test coverage expansion for enterprise scenarios | 3 | 0 |
| P85 | Core proxy and admin concurrency/safety hardening | 6 | 0 |
| P86 | Logging delivery reliability and safety hardening | 5 | 0 |
| P87 | SSRF and input validation hardening | 4 | 0 |
| P88 | React UI robustness and error resilience | 4 | 0 |
| P94 | Dependency security patching | 2 | 0 |
| P95 | Code quality and maintainability hardening | 3 | 0 |
| P96 | Developer tooling and lint hardening | 2 | 0 |
| P97 | Performance optimization | 3 | 0 |
| P98 | Frontend polish (functional only — T1/T2 superseded) | 2 | 0 |
| P107 | Observability metrics and monitoring foundation | 2 | 0 |
| P108 | Deployment manifest and build hardening | 2 | 0 |
| P109 | Config validation and input safety hardening | 2 | 0 |
| P126 | Actual bugs and integration gaps | 6 | 1 |

---

## Next Recommended Task

**P82-T4** — Supply chain and SBOM documentation (`SECURITY.md`, SBOM, `npm audit` policy).

**Parallel (all unblocked):** `P94-T1` (patch 4 npm vulns) · `P108-T1` (K8s manifest hardening) · `P126-T3` (proxy.target onboarding gap) · `P126-T4` (enable/disable plugin toggle)

---

## Pending Tasks

### P82 — Enterprise Security Posture and IAM Foundation

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P82-T1 Secure-by-default admin posture | done | P81-T4 | `admin.host` loopback default; zero-config DX preserved |
| P82-T2 RBAC and scoped admin tokens | done | P82-T1 | `admin`/`viewer` roles; `AETHEROS_ADMIN_API_KEY` env var |
| P82-T3 CSRF threat model | done | P82-T2 | Documented: `sessionStorage` + JS-set headers; no CSRF tokens needed |
| P82-T4 Supply chain and SBOM documentation | **pending** | P82-T3 | No SBOM, no `npm audit` policy, no `SECURITY.md` |

### P83 — Documentation Consistency and Staleness Cleanup

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P83-T1 UI_BACKEND_ARCHITECTURE V1 banner and agent prompt update | pending | P119-T2 | §3 reads as current; agent prompt references P66/P68 as future |
| P83-T2 Cross-reference numbering deduplication | pending | P83-T1 | §11.3.1 MASTER_PLAN vs §11 architecture doc — same content, two places |
| P83-T3 Stale path and change-log cleanup | pending | P83-T2 | Old `src/ui/operator-ui/` paths; 32+ HTML comment change entries in arch doc |

### P84 — Test Coverage Expansion

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P84-T1 Playwright E2E under admin auth | pending | P81-T1 | All 3 existing tests run unauthenticated |
| P84-T2 Broader route E2E coverage | pending | P84-T1 | Only 3 flows exist; need metrics, channels, events, rules CRUD, recipes, learn |
| P84-T3 Accessibility (WCAG) test foundation | pending | P84-T2 | No `@axe-core/playwright`; no WCAG target documented |

### P85 — Core Proxy and Admin Concurrency/Safety

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P85-T1 Fix mutation lock race | pending | P79-T3 | `src/admin/services/rules.ts:83-96` — non-atomic check-then-act; data corruption under concurrent creates |
| P85-T2 Fix SSE pump/close race + idle timeout | pending | P85-T1 | `sse.ts:49-97` — flags not atomic; no idle timeout (DoS); no connection limit |
| P85-T3 Fix proxy stream error + backpressure | pending | P85-T2 | `proxy.ts:243-272` — truncated silent response; `body-handling.ts:228-231` — 4 listener leak; no backpressure |
| P85-T4 Non-atomic state update + type safety | pending | P85-T3 | `rules.ts:296-308` — non-atomic; `events.ts:114+` — unsafe double casts; `sse.ts:91` — void suppresses rejections |
| P85-T5 Pipeline timer/promise leak + rule limits | pending | P85-T4 | `pipeline.ts:6-18` — timeout leaks original promise; no max rule count; non-atomic stats counters |
| P85-T6 HTTP agent keepAliveTimeout + maxFreeSockets | pending | P85-T5 | `proxy.ts:132-133` — no `keepAliveTimeout` → ECONNRESET on rolling deploys; no `maxFreeSockets` |

### P86 — Logging Delivery Reliability

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P86-T1 Circuit breaker + spillover alerting | pending | P79-T3 | `http-delivery-sink.ts:451-469` — endless retries; `delivery-spillover.ts:187` — silent drops |
| P86-T2 Config hot-reload atomicity + sink cleanup | pending | P86-T1 | `plugin-lifecycle.ts:76-123` — empty runtime race window; `Promise.all` aborts other sinks on error |
| P86-T3 Credential sanitization + ReDoS hardening | pending | P86-T2 | `transport-auth.ts:298-309` — raw creds in errors; `masking.ts:22-31` — builtin patterns not ReDoS-validated; `otlp-serialization.ts:263-270` — no depth limit |
| P86-T4 Sampling correctness + shutdown flush | pending | P86-T3 | `sampling.ts:22-67` — slow 5xx dropped; shutdown flush hardcoded 2s |
| P86-T5 Spillover lock timeout + HTTP sink atomicity + inspector bounds | pending | P86-T4 | `delivery-spillover.ts:437-450` — deadlock; `http-delivery-sink.ts:624-872` — concurrent state race; `event-inspector.ts:130-194` — int overflow + unbounded results |

### P87 — SSRF and Input Validation

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P87-T1 Block SSRF in proxy + transport URLs | pending | P79-T3 | `proxy.ts:139`, `transport-security.ts:179-184` — protocol-only validation; can reach 169.254.169.254 |
| P87-T2 XFF IP validation + log poisoning prevention | pending | P87-T1 | `context.ts:73-82` — arbitrary string accepted as clientIp |
| P87-T3 Config path traversal + CRLF injection | pending | P87-T2 | `loader.ts:482,520` — `valueFile` path traversal; `proxy.ts:153` — CRLF in host header |
| P87-T4 YAML anchor alias DoS | pending | P87-T3 | `loader.ts:54`, `openapi.ts:87` — `yaml.load()` with no `maxAliasCount`; deeply-nested anchors OOM the process |

### P88 — React UI Robustness

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P88-T1 Error boundaries + fetch timeout | pending | P79-T3 | No error boundaries in `app.tsx`; `api.ts:102-126` — `fetch()` with no timeout |
| P88-T2 API response safety + SSE resilience | pending | P88-T1 | Unsafe property access on API responses; no 401/403 cache invalidation; no SSE reconnect limit |
| P88-T3 Destructive action confirmation + form validation + event pagination | pending | P88-T2 | No confirm dialogs on destructive ops; no inline form validation; hard-coded event limit 120 |
| P88-T4 SSE buffer cap + React Query retry | pending | P88-T3 | `sse-bridge.tsx:~233` — unbounded buffer OOM; `app.tsx:51` — `retry: 1` too low |

### P94 — Dependency Security Patching

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P94-T1 Patch npm vulnerabilities | **pending** | — | path-to-regexp (HIGH), lodash (HIGH), fastify (MOD), brace-expansion (MOD) — all fixable via `npm audit fix` |
| P94-T2 Add npm audit gate to CI | pending | P94-T1 | `npm audit --audit-level=high` as build step |

### P95 — Code Quality

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P95-T1 Rules engine ReDoS + regex caching | pending | P79-T3 | `matchers.ts:44` — no `safe-regex2`; no caching (recompiles per request) |
| P95-T2 Codebase `as unknown as T` audit | pending | P85-T4 | 37 occurrences across 13 files |
| P95-T3 Large file decomposition | pending | P95-T2 | 5 files >1000 LOC; `setup-page.tsx` (1693), `preflight.ts` (1367), `simulation.ts` (1317) |

### P96 — Developer Tooling

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P96-T1 ESLint React hooks + jsx-a11y | pending | P88-T2 | Missing `react-hooks/exhaustive-deps`, `rules-of-hooks`, `jsx-a11y/recommended` |
| P96-T2 CLI structured logging migration | pending | P96-T1 | 100 `console.log/error` calls across 4 CLI files; no `--port` bounds validation |

### P97 — Performance

| Task | Status | Dep | Notes | 
|------|--------|-----|-------|
| P97-T1 Policy resolution caching | pending | P86-T2 | Runs synchronously on every proxied request; no LRU cache |
| P97-T2 Remove stale `src/redis/` references | pending | — | Directory deleted; stale references remain in src/, tests/, docs/ |
| P97-T3 Proxy/plugin/rule benchmarking suite | pending | P97-T1 | `benchmarks/` has zero actual benchmarks |

### P98 — Frontend Polish (functional tasks only)

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P98-T1 ~~Dark mode~~ | superseded | — | Handled manually by owner |
| P98-T2 ~~Loading skeletons~~ | superseded | — | Handled manually by owner |
| P98-T3 API error standardization + request ID | pending | P81-T2 | Inconsistent error shapes; no machine-readable codes; no requestId in errors |
| P98-T4 Syntax highlighting in CodeBlock | pending | P98-T3 | `ui.tsx:232-244` — `data-language` attr but no highlighting library |

### P107 — Observability Metrics

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P107-T1 Request/response metrics aggregation + export | pending | P85-T5 | No exportable proxy metrics; timing data GC'd per request |
| P107-T2 Config validation + rule engine metrics | pending | P107-T1 | No config load time, rule eval latency, cache hit rate metrics |

### P108 — Deployment Hardening

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P108-T1 Kubernetes manifest hardening | **pending** | — | Missing NetworkPolicy, PodDisruptionBudget; resource limits unjustified |
| P108-T2 Vite code splitting + Docker multi-stage | pending | P108-T1 | Single 571KB JS chunk; single-stage Dockerfile, no non-root user |

### P109 — Config Validation

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P109-T1 Numeric range + API key format checks | pending | P79-T3 | Port/timeout/body-limit ranges unchecked; NaN from env vars; no key min-length |
| P109-T2 CLI TLS verification + URL validation | pending | P109-T1 | `api-client.ts` trusts all certs; no `--target`/`--admin-url` format validation |

### P126 — Actual Bugs and Integration Gaps

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P126-T1 ~~Export preview spam~~ | done | — | Fixed in P71 via `otelExportSupported` guard |
| P126-T2 E2E tests for authenticated mutating workflows | pending | — | No test covers full auth mutations or 401 mid-session recovery |
| P126-T3 Surface proxy.target onboarding gap | pending | — | Setup Basics has no target field or guidance; `ConfigUpdateRequest` only allows `proxy.timeout` |
| P126-T4 Add enable/disable plugin toggle to UI | pending | — | `POST /plugins/logging/enable\|disable` endpoints exist but no UI surface |
| P126-T5 Wire `/metrics/transitions` endpoint | pending | — | Documented in UI but never called; only embedded `recentTransitions` used |
| P126-T6 Add upstream reachability to HealthResponse | pending | — | `GET /health` returns only `{status, uptime, plugins}`; fresh start shows unknown indefinitely |

---

## Resume Here

> 1. Read `AGENTS.md` → `docs/MASTER_PLAN.md` (task acceptance criteria) → this file (current state).
> 2. Read `docs/PROGRESS_ARCHIVE.md` for historical completed-task detail when needed.
> 3. Read `docs/UI_BACKEND_ARCHITECTURE.md` for any admin API or UI work.
>
> **Active task:** P82-T4. **Parallel options:** P94-T1, P108-T1, P126-T3, P126-T4.
