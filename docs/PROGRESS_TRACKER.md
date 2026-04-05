# PlugCore Progress Tracker

> **Last Updated:** 2026-04-05
> **Current Phase:** P82 — Enterprise security posture and IAM foundation (security path)
> **Current Task:** P82-T4 — Supply chain and SBOM documentation
> **Overall Status:** 264 total tasks; 214 done; 46 pending; 4 superseded. PlugCore has broad functional coverage, the 2026-04-04 UI re-audit remains the current truth, historical task detail now lives in `docs/PROGRESS_ARCHIVE.md`, `P124`, `P114`, `P115`, `P116`, `P117`, `P118`, and `P119` are now complete, and `P82-T4` is the next recommended implementation task while `P94-T1` and `P108-T1` remain parallel candidates.

---

| Phase | Name | Status | Tasks | Done |
|-------|------|--------|-------|------|
| P82 | Enterprise security posture and IAM foundation | pending | 4 | 3 |
| P83 | Documentation consistency and staleness cleanup | pending | 3 | 0 |
| P84 | Test coverage expansion for enterprise scenarios | pending | 3 | 0 |
| P85 | Core proxy and admin concurrency/safety hardening | pending | 6 | 0 |
| P86 | Logging delivery reliability and safety hardening | pending | 5 | 0 |
| P87 | SSRF and input validation hardening | pending | 4 | 0 |
| P88 | React UI robustness and error resilience | pending | 4 | 0 |
| P94 | Dependency security patching | pending | 2 | 0 |
| P95 | Code quality and maintainability hardening | pending | 3 | 0 |
| P96 | Developer tooling and lint hardening | pending | 2 | 0 |
| P97 | Performance optimization | pending | 3 | 0 |
| P98 | Frontend polish for enterprise UX | pending | 4 | 0 |
| P107 | Observability metrics and monitoring foundation | pending | 2 | 0 |
| P108 | Deployment manifest and build hardening | pending | 2 | 0 |
| P109 | Config validation and input safety hardening | pending | 2 | 0 |
| P126 | Actual bugs and integration gaps | pending | 3 | 0 |
| **Total** | | | **264** | **214** |

---

## Task Table

> Historical completed/superseded phase detail moved to `docs/PROGRESS_ARCHIVE.md` by `P125`. This tracker now keeps the status dashboard plus active, pending, and recently completed maintenance work only.


### Phase 82: Enterprise Security Posture and IAM Foundation

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P82-T1 | Secure-by-default admin posture evaluation | done | P81-T4 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `config/{default.yaml,schema/config.schema.json}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE}.md`, `openapi/admin-api.yaml`, `package.json`, `src/{admin/server,cli/commands/start,config/{loader,schema}.ts,generated/admin-api.ts}`, `tests/{integration/{admin-api,config-bootstrap},unit/{admin/openapi,cli/start-command,config/{loader,validator},packaging/npm-package}}.test.ts` | `npx vitest run tests/unit/packaging/npm-package.test.ts tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/unit/cli/start-command.test.ts tests/unit/admin/openapi.test.ts tests/integration/config-bootstrap.test.ts tests/integration/admin-api.test.ts`; `npm run lint`; `npm run build`; `npm exec -- plugcore start` (verified zero-config boot on alternate ports after confirming the packaged CLI shim executes again); `npm test` | Chose the secure-default option that keeps DX intact: added `admin.host` with a loopback default (`127.0.0.1`), preserved zero-config local `/ui` startup, restored executable packaging for the built CLI so `npx`/`npm exec` works again after build, and required explicit config/env opt-in for wider admin exposure. |
| P82-T2 | RBAC foundation and scoped admin tokens | done | P82-T1 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `config/schema/config.schema.json`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE}.md`, `openapi/admin-api.yaml`, `src/{admin/auth,config/{loader,schema}.ts,generated/admin-api.ts}`, `tests/unit/{admin/{admin-api.auth,openapi},config/{loader,validator}}.test.ts` | `npx vitest run tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/unit/admin/admin-api.auth.test.ts tests/unit/admin/openapi.test.ts`; `npm run lint`; `npm run build`; `npm test` | Added `admin` and `viewer` roles to admin API keys with default-`admin` compatibility for existing configs and `PLUGCORE_ADMIN_API_KEY`, enforced viewer `403` responses on mutating admin operations while preserving authenticated read access, documented the role contract in the security guide, and aligned the OpenAPI/config schema surfaces with the shipped RBAC behavior. |
| P82-T3 | CSRF threat model for browser auth flows | done | P82-T2 | Codex GPT-5 | 2026-04-04 | 2026-04-04 | `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE,plugcore-threat-model}.md` | `npm run lint`; `npm run build`; `npm test` | Documented the shipped browser-auth CSRF boundary: PlugCore's first-party flow stores the admin key in `sessionStorage`, attaches explicit JS-set headers, and does not require in-product CSRF tokens; deployments that add ambient browser auth upstream remain responsible for CSRF at that boundary. |
| P82-T4 | Supply chain and SBOM documentation | pending | P82-T3 | — | — | — | — | — | No SBOM, no `npm audit` policy, no SECURITY.md. Add supply chain artifacts for enterprise buyers. |

### Phase 83: Documentation Consistency and Staleness Cleanup

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P83-T1 | UI_BACKEND_ARCHITECTURE V1 banner and agent prompt update | pending | P119-T2 | — | — | — | — | — | §3 V1 problems read as current. Agent prompt (§10) references P66/P68 as future. This cleanup should land after the broader UI recovery so the docs reflect the stabilized post-recovery architecture. `P125` already corrected the stale AGENTS priority list and tracker archival workflow; the remaining scope here is the V1-banner/agent-prompt refresh. |
| P83-T2 | Cross-reference numbering and design standards deduplication | pending | P83-T1 | — | — | — | — | — | §11.3.1 in MASTER_PLAN vs §11 in architecture doc — same content, different numbers. Choose one source of truth. |
| P83-T3 | Progress tracker stale path and historical cleanup | pending | P83-T2 | — | — | — | — | — | Old path references (e.g., `src/ui/operator-ui/`), 32+ `` comments in architecture doc. Consolidate change logs. |

### Phase 84: Test Coverage Expansion for Enterprise Scenarios

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P84-T1 | Playwright E2E under admin auth | pending | P81-T1 | — | — | — | — | — | Current E2E harness has no `admin.auth` config. All 3 tests run unauthenticated. Add auth-enabled E2E scenario. |
| P84-T2 | Broader route E2E coverage | pending | P84-T1 | — | — | — | — | — | Only 3 Playwright flows exist. Add: metrics, delivery/channels, event inspector, rules CRUD, recipes, learn, capabilities. |
| P84-T3 | Accessibility (WCAG) test foundation | pending | P84-T2 | — | — | — | — | — | No WCAG testing. Integrate `@axe-core/playwright`, add baseline accessibility audits, document conformance target. |

### Phase 85: Core Proxy and Admin Concurrency/Safety Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P85-T1 | Fix mutation lock to be truly serialized | pending | P79-T3 | — | — | — | — | — | `withMutationLock` in `src/admin/services/rules.ts:83-96` has non-atomic check-then-act race. Two concurrent requests can both read same `mutationChain`, bypassing serialization → data corruption under concurrent rule creates. Replace with proper async queue. |
| P85-T2 | Fix SSE pump/close race and add idle timeout | pending | P85-T1 | — | — | — | — | — | `src/admin/routes/sse.ts:49-97`: `pumping`/`closed` flags not atomic, writes after stream close possible. Add SSE idle timeout (default 30min) and max concurrent connection limit (default 50) to prevent DoS. |
| P85-T3 | Fix proxy stream error handling and body backpressure | pending | P85-T2 | — | — | — | — | — | `src/core/proxy.ts:243-272`: stream error after headers sent → client gets truncated response silently. `src/core/body-handling.ts:228-231`: 4 listeners leak if client aborts before events fire. `src/core/proxy.ts:214-220`: no backpressure on response body buffering. |
| P85-T4 | Non-atomic rule/engine state update and type safety | pending | P85-T3 | — | — | — | — | — | `src/admin/services/rules.ts:296-308`: rule engine and local state updated non-atomically. `src/admin/services/events.ts:114+`: unsafe `as unknown as` double casts. `src/admin/routes/sse.ts:91`: `void pump()` suppresses rejections. |
| P85-T5 | Pipeline timer/promise leak and timing map cleanup | pending | P85-T4 | — | — | — | — | — | `pipeline.ts:6-18`: `withTimeout` leaves the original promise running after timeout (resource leak, race with subsequent hooks). `ctx.timing.pluginDurations` Map grows per-request — verify GC or add cleanup. `rules/engine.ts:55-84`: no max rule count limit (DoS risk). `rules/engine.ts:109-110`: non-atomic stats counters under concurrent requests. |
| P85-T6 | HTTP agent keepAliveTimeout and maxFreeSockets | pending | P85-T5 | — | — | — | — | — | `src/core/proxy.ts:132-133`: `new http.Agent({ keepAlive: true, maxSockets: 256 })` and `new https.Agent({ keepAlive: true, maxSockets: 256 })` have no `keepAliveTimeout`. On silent upstream restart (e.g., rolling deploy), Node.js holds stale sockets until the OS closes them; subsequent requests on those sockets fail with ECONNRESET and under load this silently exhausts all 256 sockets. Also no `maxFreeSockets` limit means the idle pool is unconstrained. Fix: add `keepAliveTimeout: 5_000` (ms) and `maxFreeSockets: 32` to both agent constructors. This is distinct from P85-T3 which covers streaming errors — this is the agent socket lifecycle. |

### Phase 86: Logging Delivery Reliability and Safety Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P86-T1 | Circuit breaker and spillover alerting | pending | P79-T3 | — | — | — | — | — | No circuit breaker in `src/plugins/logging/http-delivery-sink.ts:451-469` — endless retries on permanently down destinations. Silent event drops on spillover overflow (`delivery-spillover.ts:187`) with no operator notification. |
| P86-T2 | Config hot-reload atomicity and sink cleanup safety | pending | P86-T1 | — | — | — | — | — | `plugin-lifecycle.ts:76-123`: race window during reload where runtimes are empty. `channel-runtime.ts:154-161`: `Promise.all()` means one sink failure cancels others' cleanup. `logger.flush()` not awaited. |
| P86-T3 | Credential sanitization and ReDoS hardening | pending | P86-T2 | — | — | — | — | — | `transport-auth.ts:298-309`: auth errors may contain raw credentials. `masking.ts:22-31`: builtin regex patterns not validated for ReDoS. `otlp-serialization.ts:263-270`: recursive `toAnyValue()` has no depth limit. |
| P86-T4 | Sampling correctness and shutdown flush | pending | P86-T3 | — | — | — | — | — | `sampling.ts:22-67`: slow 5xx errors dropped because slow-request sampling is evaluated before error-rate sampling. Shutdown flush timeout hardcoded to 2s (`http-delivery-sink.ts:245`). |
| P86-T5 | Spillover lock timeout, HTTP sink atomicity, and inspector bounds | pending | P86-T4 | — | — | — | — | — | `delivery-spillover.ts:437-450`: spillover lock has no timeout (deadlock risk). `http-delivery-sink.ts:624-872`: concurrent pause/resume/flush race. `http-delivery-sink.ts:605-622`: flushPromise TOCTOU. `event-inspector.ts:130-194`: seq/totalCaptured integer overflow. `event-inspector.ts:161-170`: unbounded query results. `http-delivery-sink.ts:643-651`: missing ackBatch retry. |

### Phase 87: SSRF and Input Validation Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P87-T1 | Block SSRF in proxy and delivery transport URLs | pending | P79-T3 | — | — | — | — | — | `proxy.ts:139` and `transport-security.ts:179-184`: URLs validated for protocol only, not for private/loopback/metadata IPs. Misconfigured transport can reach `169.254.169.254`, `127.0.0.1`, internal services. |
| P87-T2 | X-Forwarded-For IP validation and log poisoning prevention | pending | P87-T1 | — | — | — | — | — | `context.ts:73-82`: XFF header value accepted as `clientIp` without IP format validation. Attacker can inject arbitrary strings into logs and rule matching via crafted XFF header. |
| P87-T3 | Config file path traversal and CRLF header injection hardening | pending | P87-T2 | — | — | — | — | — | `loader.ts:482,520`: `valueFile` refs passed to `fs.readFileSync` without path traversal check. `fluentbit.ts:453-456`: imported cert/key paths not validated. `proxy.ts:153`: proxy target host header susceptible to CRLF injection. `cli/commands/config.ts:49-77`: unsanitized config file path. |
| P87-T4 | YAML anchor alias DoS hardening | pending | P87-T3 | — | — | — | — | — | `src/config/loader.ts:54` and `src/admin/openapi.ts:87` call `yaml.load()` with no options. Confirmed vulnerable: a 4-level recursive anchor YAML (`&a [...]`, `&b [*a,*a,*a...]`, etc.) parses without error on js-yaml v4.1.1. While v4 has a default `maxAliasCount`, it applies to alias reference count not expansion size — a deeply-nested YAML with 8–10 levels still OOMs the process. Fix: pass `{ maxAliasCount: 50 }` to both call sites; wrap in try/catch and surface a descriptive ValidationError. No behavioral change for valid configs. This is distinct from P87-T3 (path traversal/CRLF) — this is the YAML parsing DoS vector. |

### Phase 88: React UI Robustness and Error Resilience

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P88-T1 | Error boundaries and fetch timeout/cancellation | pending | P79-T3 | — | — | — | — | — | No error boundaries in `app.tsx` — single component error crashes entire UI. `lib/api.ts:102-126`: `fetch()` with no timeout or AbortController — hung backend freezes UI indefinitely. |
| P88-T2 | API response safety and SSE resilience | pending | P88-T1 | — | — | — | — | — | Unsafe property access on API responses across route pages. No query cache invalidation on 401/403. SSE reconnection has no maximum attempt limit. |
| P88-T3 | Destructive action confirmation, form validation, and event pagination | pending | P88-T2 | — | — | — | — | — | Only `learn-page.tsx` uses `window.confirm()` — all other destructive actions (clear events, rollback config, pause delivery, delete rules, purge spillover) execute immediately with zero confirmation. No inline form validation on any authoring form. Hard-coded event limit of 120 in `events-page.tsx:426` with no "Load more" or pagination. |
| P88-T4 | SSE bridge buffer size cap and React Query retry hardening | pending | P88-T3 | — | — | — | — | — | (a) `src/ui/react-app/src/lib/sse-bridge.tsx` line ~233: `buffer += decoder.decode(value, { stream: true })` has no maximum size guard. A server streaming data without `\n\n` delimiters (degraded state, reverse proxy buffering, or adversarial) causes the string to grow unbounded, crashing the browser tab with OOM. This is distinct from P88-T2 "SSE reconnection attempt limit" — that is retry count; this is in-flight buffer size. Fix: add `const MAX_SSE_BUFFER = 1_048_576` (1 MB); after each `buffer +=`, if `buffer.length > MAX_SSE_BUFFER`, abort and schedule reconnect. (b) `src/ui/react-app/src/app.tsx:51`: global React Query default `retry: 1` is too low for enterprise. A single transient network blip immediately surfaces as a hard error state. Fix: change to `retry: 3` with `retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 30_000)`. Keep mutations at `retry: 0`. |

### Phase 94: Dependency Security Patching

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P94-T1 | Patch critical npm dependency vulnerabilities | pending | — | — | — | — | — | — | `npm audit` confirms 4 active vulnerabilities: **path-to-regexp** (HIGH: ReDoS, GHSA-27v5-c462-wpq7 + GHSA-j3q9-mxjg-w52f), **lodash** (HIGH: code injection + prototype pollution, GHSA-r5fr-rjxr-66jc + GHSA-f23m-r3pf-42rh), **fastify** (MODERATE: X-Forwarded-Proto/Host spoofing, GHSA-444r-cwp2-x5xf), **brace-expansion** (MODERATE: DoS via zero-step sequence, GHSA-f886-m6hf-6m8v). All fixable via `npm audit fix`. Can run immediately in parallel with `P100–P106` — no UI-code dependency. |
| P94-T2 | Add npm audit gate to CI/build pipeline | pending | P94-T1 | — | — | — | — | — | Add `npm audit --audit-level=high` as a build step (package.json script or CI YAML). Document the policy in SECURITY.md. |

### Phase 95: Code Quality and Maintainability Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P95-T1 | Rules engine ReDoS validation and regex caching | pending | P79-T3 | — | — | — | — | — | `src/rules/matchers.ts:44` compiles user-supplied glob patterns to `new RegExp()` without `safe-regex2` validation — unlike masking at `src/plugins/logging/masking.ts:88` which does validate. No regex caching: each request recompiles. P86-T3 covers masking ReDoS only; this is a separate code path. Fix: add `safe-regex2` validation + LRU cache for compiled patterns. |
| P95-T2 | Codebase-wide unsafe `as unknown as T` type cast audit | pending | P85-T4 | — | — | — | — | — | P85-T4 covers `events.ts:114+` only. Actual scope is **37 occurrences across 13 files** (not ~5 as originally estimated): `runtime.ts` (3), `configuration-page.tsx` (3), `setup-page.tsx` (1), `simulation.ts` (4), `config-resolution.ts` (4), `runtime-state.ts` (6), `preflight.ts` (2), `sinks.ts` (2), `spillover-operations.ts` (1), `plugin-runtime-controls.ts` (2), `quick-start.ts` (1), `rules.ts` (1). Replace all with type guards or discriminated unions. |
| P95-T3 | Large file decomposition | pending | P95-T2 | — | — | — | — | — | 5 files exceed 1,000 LOC: `src/plugins/logging/preflight.ts` (1,367), `src/plugins/logging/simulation.ts` (1,317), `src/plugins/logging/config-resolution.ts` (1,171), `src/ui/react-app/src/routes/setup-page.tsx` (1,693), `src/ui/react-app/src/routes/configuration-page.tsx` (1,078). Extract logical sub-modules/sub-components. Target: no file exceeds 600 LOC. No behavioral changes. |

### Phase 96: Developer Tooling and Lint Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P96-T1 | ESLint rule expansion for React hooks and accessibility | pending | P88-T2 | — | — | — | — | — | Current `eslint.config.js` is bare-minimum. Missing: `react-hooks/exhaustive-deps` (catches real bugs — missing useEffect deps), `react-hooks/rules-of-hooks`, `jsx-a11y/recommended`. Add plugins and fix all new violations without `eslint-disable` suppressions. |
| P96-T2 | CLI structured logging migration | pending | P96-T1 | — | — | — | — | — | **100** `console.log`/`console.error` calls across **4 files** (not 50+ across 2 as originally estimated): `plugins.ts` (47), `start.ts` (38), `config.ts` (8), `status.ts` (7). Replace with pino logger. Also add `--port` bounds validation in `start.ts:29-31` (currently accepts any value). |

### Phase 97: Performance Optimization

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P97-T1 | Policy resolution caching with config-change invalidation | pending | P86-T2 | — | — | — | — | — | Config policy resolution runs synchronously on every proxied request. Add LRU cache for rule→policy mappings; invalidate on config change events (already emitted via SSE on each admin save). |
| P97-T2 | Remove stale src/redis/ references | pending | — | — | — | — | — | — | Directory already deleted during 2026-04-03 audit. Remaining work: grep for all references to `src/redis`, `redis/`, or `RedisConfig` across src/, tests/, docs/, config/, AGENTS.md and remove them. Update MASTER_PLAN Section 7 to remove the `[redis/]` legacy note. |
| P97-T3 | Proxy, plugin, and rule engine benchmarking suite | pending | P97-T1 | — | — | — | — | — | `benchmarks/` contains only a diagnostic utility — **zero actual benchmarks**. Add benchmarks for proxy throughput (req/s), plugin pipeline latency, body buffering, rule matching (10/100/500 rules), and p50/p95/p99 response times under load. |

### Phase 98: Frontend Polish for Enterprise UX

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P98-T1 | Dark mode support | pending | P119-T2 | — | — | — | — | — | After P123, styles.css is token-only. Dark mode via Tailwind `dark:` class strategy (`darkMode: 'class'`), not CSS media query overrides. Add dark: variants to shadcn/ui components and page templates, shell toggle persisting to localStorage, WCAG AA contrast verification on all 15 routes. |
| P98-T2 | Loading skeletons and progressive loading UX | pending | P98-T1 | — | — | — | — | — | Use shadcn `skeleton` component (Tailwind animate-pulse) — not styles.css animation primitives (removed in P123). Add skeletons for Dashboard, Channels, Delivery, Metrics, Events Inspector. |
| P98-T3 | API error standardization and request ID propagation | pending | P81-T2 | — | — | — | — | — | Admin API returns inconsistent error shapes. Standardize to `{ error: { code: string, message: string, requestId: string } }`. Include the existing `request.id` UUID in all error responses for log correlation. P81-T2 prevents stack trace leaks; this task standardizes the positive error shape and adds machine-readable codes. Update OpenAPI spec. |
| P98-T4 | Code/config syntax highlighting in operator UI | pending | P98-T3 | — | — | — | — | — | `CodeBlock` in `ui.tsx:232-244` has `data-language` attr but **no syntax highlighting library** — all JSON/YAML/config renders as plain monospace. Add lightweight highlighting (highlight.js or shiki) for JSON, YAML, and bash. |

### Phase 107: Observability Metrics and Monitoring Foundation

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P107-T1 | Request/response metrics aggregation and export | pending | P85-T5 | — | — | — | — | — | Zero exportable proxy metrics exist. Per-request timing stays in `ctx.timing.pluginDurations` and is GC'd. Add: request rate, response time histogram (p50/p95/p99), body size histograms, error rate by category, plugin hook execution time, hook timeout rate. Expose via admin `/metrics` and SSE. |
| P107-T2 | Config validation and rule engine metrics | pending | P107-T1 | — | — | — | — | — | Add config loading metrics (load time, validation errors), rule engine metrics (rules evaluated per request, evaluation latency, cache hit rate), and config change metrics (changes/hour, rollback count). |

### Phase 108: Deployment Manifest and Build Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P108-T1 | Kubernetes manifest hardening | pending | — | — | — | — | — | — | K8s manifests lack NetworkPolicy, PodDisruptionBudget, affinity rules, and resource tuning guidance. Resource limits (32Mi/64Mi app, 128Mi/512Mi sidecar) have no load-testing justification. |
| P108-T2 | Vite code splitting and Docker multi-stage build | pending | P108-T1 | — | — | — | — | — | Vite emits a single 571KB JS chunk (161KB gzip) — above 500KB threshold. Add route-level code splitting via dynamic `import()`. Dockerfile uses single-stage build — add multi-stage, non-root user, HEALTHCHECK. |

### Phase 109: Config Validation and Input Safety Hardening

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P109-T1 | Numeric range validation and API key format checks | pending | P79-T3 | — | — | — | — | — | Config accepts port outside 1-65535, negative timeouts, zero body limits. Env var `parseInt`/`parseFloat` can produce NaN/Infinity. API keys have no minimum length. Add range validation, NaN checks, and 16-char minimum for keys. |
| P109-T2 | CLI API client TLS verification and URL validation | pending | P109-T1 | — | — | — | — | — | CLI API client (`api-client.ts`) trusts all certificates — MITM can intercept admin credentials. Add TLS verification by default with `--insecure` opt-out. Validate CLI `--target` and `--admin-url` formats. |



---

### Phase 126: Actual bugs and integration gaps

| Task ID | Title | Status | Dependencies | Owner/Agent | Started | Completed | Files Changed | Validation | Notes |
|---------|-------|--------|-------------|-------------|---------|-----------|---------------|------------|-------|
| P126-T1 | Fix Configuration page export preview request spam | pending | — | — | — | — | — | — | The Configuration page has a known issue where unsupported export preview requests spam the backend, leading to duplicate toasts (noted in docs/UI_BACKEND_ARCHITECTURE.md). |
| P126-T2 | Implement E2E tests for authenticated UI-Backend communication | pending | — | — | — | — | — | — | E2E tests (tests/e2e/operator-ui.spec.ts) explicitly state that no scenario verifies the secured admin + UI integration. Critical gap for enterprise readiness. |
| P126-T3 | Polish Setup 'Review' stage | pending | — | — | — | — | — | — | Redesign the Setup 'Review' stage to move from a JSON dump to a structured summary. Ensure onboarding status is real-time and reflects backend reachability signals. Polish partner-specific onboarding heroes. |


## Blockers / Decision Log

| Date | Task ID | Blocker / Decision | Status | Resolution |
|------|---------|-------------------|--------|------------|
| 2026-04-04 | P125 | `docs/PROGRESS_TRACKER.md` had reached 387KB, which exceeded the agent read-path limit and caused a confirmed task-selection regression during the 2026-04-04 audit. The tracker needed archival without losing active-roadmap fidelity. | done | Created `docs/PROGRESS_ARCHIVE.md`, moved historical phase detail and older tracker history there, kept the dashboard plus active/pending task rows in the main tracker, and added startup/count-maintenance guidance in `AGENTS.md`. |
| 2026-04-03 | P99 / P93 | The new enterprise UI audit showed that the earlier plan overstated how much the UI recovery had actually achieved. Navigation, typography, container discipline, page-template quality, dense-surface composition, and config/review presentation are still below the enterprise bar across multiple routes. The narrower `P93` plan was too shallow to address the real remaining work. | done | Added `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md`, seeded the broader recovery programme `P100–P106`, updated the architecture/master-plan/tracker/agent protocol, moved `P81`, `P83`, and `P98` dependencies to the post-`P106` recovery gate, and marked `P93` as superseded. |
| 2026-04-03 | P80-T4 | The final P80 slice needed to prove that the remaining discovery surfaces and the persistent shell could clear the enterprise-quality bar without hiding layout-architecture issues behind extra chrome or introducing any new product behavior. | done | Rebuilt Capabilities, Recipes, Learn, the sidebar, and the topbar around calmer inline status, flatter discovery workspaces, and stricter typographic/alignment hooks; validated with focused UI regressions, full lint/build/test, and desktop/mobile browser review; `P89-T1` is now the next recommended task. |
| 2026-04-03 | P80 | User reviewed the live UI after all P70–P79 work completed and confirmed functional completeness but persistent visual immaturity. The P70–P75 redesign improved the visual system but the product still relied on boxed layouts, equal-weight composition, and badge-inflated status. `P80` was seeded with explicit enterprise design standards (Section 11.3.1 of MASTER_PLAN.md), seven acceptance criteria, eight prohibited patterns, and `P80-T1` through `P80-T4`, and the phase remains active through `P80-T4` with `P80-T1` now complete. | done | Seeded `P80-T1` through `P80-T4` with explicit enterprise design standards (Section 11.3.1 of MASTER_PLAN.md), seven acceptance criteria every route must meet, eight explicitly prohibited patterns, a design language requirements table, and a phased redesign plan across dashboard/runtime, form, and discovery surfaces. Updated `docs/MASTER_PLAN.md`, `docs/PROGRESS_TRACKER.md`, `docs/UI_BACKEND_ARCHITECTURE.md`, and `AGENTS.md`. |

## Next Recommended Task

**P82-T4** — Supply chain and SBOM documentation. `P119` is now complete, so the next highest-priority unblocked task is the remaining enterprise security posture slice: add supply-chain artifacts (`SECURITY.md`, SBOM / audit-policy documentation, and related hardening notes) for enterprise buyers.

**Parallel security track:** `P94-T1` and `P108-T1` still can run in parallel with the Phase 82 work because they have no UI dependency.


## Resume Here

> **For future coding agents:**
>
> 1. Read `AGENTS.md` first.
> 2. Read `docs/MASTER_PLAN.md` for task definitions and acceptance criteria.
> 3. Read this tracker for the current dashboard, next task pointer, and active/pending task rows.
> 4. Read `docs/PROGRESS_ARCHIVE.md` when you need historical completed-task detail or older tracker context.
> 5. Read `docs/UI_BACKEND_ARCHITECTURE.md` for admin/UI work and `docs/ENTERPRISE_UI_RECOVERY_AUDIT.md` Section 8 for `P110–P124`/`P114–P119` UI tasks.
>
> **Current state:** 264 total tasks; 214 done; 46 pending; 4 superseded. The active implementation path has now advanced to `P82-T4` followed by the remaining security/documentation/test tracks. `P94-T1` and `P108-T1` remain valid parallel tracks. Historical completed detail that used to bloat this tracker now lives in `docs/PROGRESS_ARCHIVE.md`. All UI-redesign tasks have been removed from the pending list since they are handled manually.
>
> **Roadmap note:** `P100–P106` remain historical partial success after the 2026-04-04 re-audit invalidated `P106-T2` certification. `P110–P113` are complete structural Recovery II phases. `P82-T4` is the next recommended task.
