# Aetheros — Task Acceptance Criteria

> **Updated:** 2026-04-12 · **Active task:** none — roadmap complete
> **Architecture reference:** `docs/UI_BACKEND_ARCHITECTURE.md`
> **Task status / what's pending:** `docs/PROGRESS_TRACKER.md`
> **What's already done:** `docs/COMPLETED_TASKS.md`
> **Quality slice protocol:** `docs/QUALITY_SLICE_PLAN.md`

<!-- Changed 2026-04-12: completed P126-T2 by extending the Playwright operator-ui suite to assert authenticated rule creation, Configuration-page apply, Delivery runtime actions, and stale-key 401 recovery, closing the final active roadmap task. -->
<!-- Changed 2026-04-12: completed P98-T4 by adding scoped highlight.js-powered syntax highlighting to the shared code/config viewers, covering config previews, history payloads, event inspector evidence, simulator output, and Learn request/response previews without changing the existing layout, and advancing the active task to P126-T2. -->
<!-- Changed 2026-04-12: completed P109-T2 by making CLI/admin-client HTTPS verification explicit with a `--insecure` opt-out, validating quick-start/admin URLs across CLI and fleet flows, and advancing the active task to P98-T4. -->
<!-- Changed 2026-04-12: completed P97-T3 by replacing the ad hoc benchmark smoke test with a documented proxy/body-buffering/pipeline/rule-scaling suite plus a measured local baseline in docs/PERFORMANCE_BASELINE.md, and advancing the active task to P109-T2. -->
<!-- Changed 2026-04-12: completed P97-T1 by finalizing the logging-policy LRU cache with active-config invalidation timing, adding a dedicated steady-traffic benchmark regression, and advancing the active task to P97-T3. -->
<!-- Changed 2026-04-12: completed P108-T2 by lazy-loading the operator UI route manifest, splitting shared framework/UI vendor bundles so every shipped JavaScript asset stays below the 200KB gzip budget, revalidating the existing multi-stage non-root HEALTHCHECK Docker image, and advancing the active task to P97-T1. -->
<!-- Changed 2026-04-12: completed P94-T2 by adding a blocking npm audit high/critical gate to the standard build and CI validation path while retaining JSON audit artifact reporting, and advancing the active task to P108-T1. -->
<!-- Changed 2026-04-12: completed P108-T1 by hardening the shipped Kubernetes sidecar manifest with preferred hostname anti-affinity, a single-replica PodDisruptionBudget, a namespace-scoped admin ingress policy, and explicit resource-tuning guidance comments, and advancing the active task to P108-T2. -->
<!-- Changed 2026-04-12: completed P95-T1 by validating glob-based rule path matchers with safe-regex2, deduplicating compiled path matchers through a per-engine LRU cache that invalidates on rule-engine rebuild, and advancing the active task to P95-T2. -->
<!-- Changed 2026-04-12: completed P95-T2 by replacing the remaining `src/` and `tests/` `as unknown as` double casts with guards plus typed normalizers/test helpers, validating zero remaining matches under those trees, and advancing the active task to P95-T3. -->
<!-- Changed 2026-04-12: completed P95-T3 by decomposing `setup-page.tsx` and `preflight.ts` into focused helper modules while keeping their public route/runtime entrypoints stable, adding direct setup-draft regressions, and advancing the active task to P96-T1. -->
<!-- Changed 2026-04-12: completed P96-T1 by adding React Hooks and jsx-a11y flat lint presets for the React operator UI, normalizing ESLint to the plugin-supported v9 line, refactoring effect-driven UI state syncs to satisfy the new rules without disables, and advancing the active task to P96-T2. -->
<!-- Changed 2026-04-12: completed P96-T2 by routing the CLI command surface through a shared Pino-backed terminal logger, centralizing strict 0-65535 `--port` parsing for the start and hub entrypoints, refreshing the stream-capture CLI regressions plus the setup onboarding Playwright expectation for the already-expanded authentication section, and advancing the active task to P94-T2. -->
<!-- Changed 2026-04-10: completed P82-T4 with SECURITY.md, CycloneDX SBOM generation, and CI supply-chain reporting; advanced the active task to P82-T5. -->
<!-- Changed 2026-04-11: completed P82-T5 by making trusted mTLS clients viewer-scoped by default and requiring OU=admin for admin-scoped mutations; advanced the active task to P128-T1. -->
<!-- Changed 2026-04-11: completed P128-T1 by enabling JSX-aware root typechecking, capturing the real lint/type/build baseline, and fixing the PeerCertificate CN compatibility blocker so build validation passes; advanced the active task to P127-T1. -->
<!-- Changed 2026-04-11: completed P127-T1 by switching the shared React Query helper factories to UseQueryOptions-backed observer options, restoring useQuery compatibility, and locking the polling contract with focused tests; advanced the active task to P127-T2. -->
<!-- Changed 2026-04-11: completed P127-T2 by re-exporting the shared LoggingConfig/CapturedEvent contract types plus the ConfigResponse alias from the api-types composition layer, clearing the TS2459 shared-import hole without introducing runtime cycles; advanced the active task to P127-T3. -->
<!-- Changed 2026-04-11: completed P127-T3 by seeding the logging plugin query cache from the first delivery-health SSE payload so runtime health is visible before the full plugin detail query resolves; advanced the active task to P127-T4. -->
<!-- Changed 2026-04-11: completed P94-T1 by refreshing the audited dependency graph to patched fastify/path-to-regexp/vite/axios/lodash/brace-expansion resolutions, adding a lockfile regression test for the supply-chain surface, and advancing the active task to P87-T4. -->
<!-- Changed 2026-04-11: completed P87-T4 by moving config/OpenAPI YAML parsing to an alias-bounded parser with explicit failure handling, adding DoS regressions, and advancing the active task to P85-T1. -->
<!-- Changed 2026-04-11: completed P85-T1 by replacing the duplicated admin mutation locks with a shared serial queue and adding 10-request rule/config concurrency regressions; advanced the active task to P85-T2. -->
<!-- Changed 2026-04-11: completed P85-T2 by serializing SSE pump teardown, adding config-backed SSE idle expiry plus a 50-stream cap, and advancing the active task to P85-T3. -->
<!-- Changed 2026-04-11: completed P85-T3 by replacing implicit proxy piping with explicit stream lifecycle handling, adding truncation/backpressure/client-abort regressions, and advancing the active task to P85-T4. -->
<!-- Changed 2026-04-11: completed P85-T4 by swapping rules and rule-engine stats through a shared atomic snapshot, validating logging inspector runtime responses before shaping admin API output, and hardening scheduled SSE pump execution against unhandled rejections; advanced the active task to P85-T5. -->
<!-- Changed 2026-04-11: completed P85-T5 by fencing timed-out plugin hooks from mutating live request state, wiring a configurable server.maxRules limit through validation/admin bootstrap, documenting best-effort rule stats, and advancing the active task to P85-T6. -->
<!-- Changed 2026-04-11: completed P85-T6 by bounding the reusable upstream HTTP/HTTPS keep-alive pools with a 5s idle timeout and a 32-socket free-pool cap, adding proxy agent regressions, and advancing the active task to P86-T1. -->
<!-- Changed 2026-04-11: completed P86-T1 by adding configurable delivery circuit breakers across the HTTP/OTLP sinks, surfacing spillover-drop operator alerts through the existing delivery-health SSE/runtime path, and advancing the active task to P86-T2. -->
<!-- Changed 2026-04-11: completed P127-T4 by ignoring malformed `rules-stats` SSE payloads that omit `rules`, preserving the shared React Query rules cache during partial-event drift; the active task remains P86-T2. -->
<!-- Changed 2026-04-11: completed P86-T2 by hot-swapping logging config/runtime state before retiring prior outputs, awaiting logger flushes, and closing sibling sinks/managers with all-settled cleanup; advanced the active task to P86-T3. -->
<!-- Changed 2026-04-11: completed P86-T3 by redacting transport-auth failures before they surface through HTTP/OTLP delivery diagnostics/runtime state, validating builtin masking patterns against `safe-regex2` with a safer phone matcher, capping OTLP `AnyValue` recursion at 32 levels, and advancing the active task to P86-T4. -->
<!-- Changed 2026-04-11: completed P86-T4 by evaluating slow 5xx responses against the stronger of slow/error sampling, adding a configurable 5s shutdown-only delivery flush timeout without regressing hot-reload teardown latency, and advancing the active task to P86-T5. -->
<!-- Changed 2026-04-11: completed P86-T5 by replacing the spillover mutex with a timeout-aware lock, retrying acknowledged spillover deletes, coordinating HTTP sink flushes around generation-aware state transitions, and bounding inspector recent-event queries/counters; advanced the active task to P87-T1. -->
<!-- Changed 2026-04-11: completed P87-T1 by blocking loopback/private/metadata literal targets across proxy overrides and HTTP/OTLP delivery URLs, threading explicit allowInternalTargets opt-ins through config/import/admin/UI flows, and advancing the active task to P87-T2. -->
<!-- Changed 2026-04-11: completed P87-T2 by accepting only syntactically valid first-hop X-Forwarded-For client IPs, falling back malformed trustProxy input to the socket remote address, rewriting malformed forwarded headers before proxying, and documenting the trustProxy reverse-proxy threat model; advanced the active task to P87-T3. -->
<!-- Changed 2026-04-11: completed P87-T3 by resolving bootstrap admin secret file refs against the config file directory, rejecting escape paths, dropping Fluent Bit TLS host-file refs during import with operator warnings, rejecting CRLF-tainted Host headers before proxying, normalizing CLI config paths to absolute disk paths, and advancing the active task to P109-T1. -->
<!-- Changed 2026-04-11: completed P109-T1 by bounding bootstrap/runtime timeout and body-limit inputs, rejecting NaN/Infinity env overrides through startup validation, enforcing 16-character minimum admin API keys across inline/env/file sources, and advancing the active task to P109-T2. -->
<!-- Changed 2026-04-11: completed P126-T3 by surfacing the live proxy.target as read-only Setup Basics context with a missing-target warning, and advanced the active task to P126-T4. -->
<!-- Changed 2026-04-11: completed P126-T4 by wiring the logging plugin enable/disable admin mutations into the shared React API layer and shell with auth-aware refetch-backed UI regressions; advanced the active task to P126-T5. -->
<!-- Changed 2026-04-11: completed P126-T5 by wiring the metrics page to the dedicated /metrics/transitions query with an incremental since cursor, merging endpoint-backed transitions with live snapshot/SSE state, and advanced the active task to P126-T6. -->
<!-- Changed 2026-04-11: completed P126-T6 by tracking nullable upstream reachability in the core proxy runtime, surfacing it through GET /health and the dashboard’s fresh-start state, and advanced the active task to P130-T1. -->
<!-- Changed 2026-04-11: completed P130-T1 by adding the generic /ui/plugins management route, reusing the generic plugin/config-history endpoints in the React API layer, and advancing the active task to P130-T2. -->
<!-- Changed 2026-04-11: completed P130-T2 by wiring the shared React API layer to PUT /config, adding a distinct Configuration-page global settings section with live proxy.timeout updates plus bootstrap-backed admin setting context, and advancing the active task to P130-T3. -->
<!-- Changed 2026-04-11: completed P130-T3 by wiring the Events page Trends tab to GET /events/aggregate with grouped path/method/status summaries plus focused route regressions, and advancing the active task to P130-T4. -->
<!-- Changed 2026-04-11: completed P130-T4 by wiring a Configuration-page header export control to GET /config/export/{format}, reusing backend-provided filenames/MIME types for OTel/native YAML/JSON downloads, hardening the shared browser route loader against blank-page navigation flake, and advancing the active task to P130-T5. -->
<!-- Changed 2026-04-11: completed P130-T5 by wiring status-aware Delivery header pause/resume/drain-now controls to the secured runtime action path, refreshing the shared delivery/runtime queries after successful actions, and advancing the active task to P130-T6. -->
<!-- Changed 2026-04-11: completed P130-T6 by adding alert mute/threshold admin endpoints, updating the OpenAPI/shared/generated contracts, wiring auth-aware Metrics-page inline actions, and advancing the active task to P130-T7. -->
<!-- Changed 2026-04-11: completed P130-T7 by reusing the existing logging plugin/config mutation paths to expose live capability toggles where backend support exists, leaving unsupported catalog rows explicitly read-only, and advancing the active task to P88-T1. -->
<!-- Changed 2026-04-11: completed P88-T1 by adding route-scoped UI error boundaries, a shared 30s request timeout with React Query abort-signal propagation, and partial logging-detail guards for config-history surfaces; advanced the active task to P88-T2. -->
<!-- Changed 2026-04-11: completed P88-T2 by null-guarding route-level API response access, clearing auth-sensitive React Query caches on 401/403 failures, and capping authenticated SSE reconnect attempts at 20; advanced the active task to P88-T3. -->
<!-- Changed 2026-04-11: completed P88-T3 by adding shared destructive-action confirmation dialogs, inline field validation metadata/errors, and bounded recent-event load-more behavior beyond the old 120-item UI cap; advanced the active task to P88-T4. -->
<!-- Changed 2026-04-11: completed P88-T4 by bounding the authenticated SSE parse buffer at 1 MiB, promoting the shared React Query defaults to three retries with exponential backoff, and advancing the active task to P127-T5. -->
<!-- Changed 2026-04-11: completed P131-T1 by mapping `/config/validate` field paths back onto Configuration-page editor line numbers with red gutter annotations and focused validation regressions; advanced the active task to P131-T2. -->
<!-- Changed 2026-04-11: completed P131-T2 by replacing the manual Processing-page privacy-preview button flow with a 300 ms debounce-driven live preview that cancels superseded requests and refreshes the before/after panel automatically; advanced the active task to P131-T3. -->
<!-- Changed 2026-04-11: completed P131-T3 by gating translated config imports behind a live diff-review dialog before the draft is accepted into the Configuration import workspace; advanced the active task to P131-T4. -->
<!-- Changed 2026-04-11: completed P131-T4 by adding a first-class /ui/rules sidebar route backed by the shared rules CRUD/test workspace, updating rule-focused guidance links, and advancing the active task to P132-T1. -->
<!-- Changed 2026-04-11: completed P132-T1 by adding OIDC discovery/PKCE login routes, signed browser session cookies, admin.oidc config redaction/validation, and advancing the active task to P132-T2. -->
<!-- Changed 2026-04-11: completed P132-T2 by accepting verified OIDC JWT bearer tokens alongside API keys and browser sessions, adding configurable admin.oidc.jwksUri overrides plus 30-second clock tolerance, and advancing the active task to P132-T3. -->
<!-- Changed 2026-04-11: completed P132-T3 by mapping OIDC session and bearer roles from configurable claim paths with viewer fallback, invalidating pre-mapping session cookies, and advancing the active task to P132-T4. -->
<!-- Changed 2026-04-11: completed P132-T4 by replacing the stateless browser OIDC cookie with a refresh-token-backed server-side session registry, adding deduplicated pre-expiry refresh plus /admin/logout invalidation and configurable session max-age, and advancing the active task to P133-T1. -->
<!-- Changed 2026-04-11: completed P133-T1 by adding an HMAC-signed admin mutation audit log with config-backed file/stdout sinks, pre-append rotation, config redaction/validation coverage, and advancing the active task to P133-T2. -->
<!-- Changed 2026-04-11: completed P133-T2 by adding a viewer-readable file-backed /audit history endpoint with integrity-checked actor/action/time filters plus bounded pagination, and advancing the active task to P133-T3. -->
<!-- Changed 2026-04-11: completed P133-T3 by adding non-blocking admin audit SIEM forwarding with webhook JSONL batching, RFC 5424 syslog delivery, and config redaction/validation coverage; advanced the active task to P133-T4. -->
<!-- Changed 2026-04-11: completed P133-T4 by adding the /ui/audit operator route with typed audit-history query helpers, exact actor/date filters, expandable before/after payload review, and shell/learn wiring; advanced the active task to P134-T1. -->
<!-- Changed 2026-04-11: completed P134-T1 by adding the persistent admin key-store scaffold, wiring the new admin.keys.storePath bootstrap contract through config/OpenAPI, auto-registering existing bootstrap API keys on admin-server startup, and advancing the active task to P134-T2. -->
<!-- Changed 2026-04-11: completed P127-T5 by replacing the shared field helper's unsafe control-props access with typed React-element narrowing plus label-id regressions, and advanced the active task to P127-T6. -->
<!-- Changed 2026-04-11: completed P127-T6 by deriving explicit simulator target-output element types from LoggingConfig.outputs, adding focused runtime target-option regressions, and advanced the active task to P128-T2. -->
<!-- Changed 2026-04-11: completed P128-T2 by making the shell/auth/shared UI slice React-19 JSX-safe, aligning the shared toast helper with existing error-tone consumers, tightening the shell/shared test harness contracts, and advancing the active task to P128-T3. -->
<!-- Changed 2026-04-11: completed P128-T3 by auditing the overview/monitoring routes plus supporting SSE/runtime fixtures, aligning shared runtime/API typing for dashboard-delivery-metrics-spillover flows, and advancing the active task to P128-T4. -->
<!-- Changed 2026-04-11: completed P128-T4 by auditing the authoring routes, requiring object-backed Configuration editor payloads, aligning setup/output sink and routing flows to the backend logging contract, and advancing the active task to P128-T5. -->
<!-- Changed 2026-04-11: completed P128-T5 by clearing the discovery/support route JSX blockers, fixing the Learn API explorer to reuse stored admin auth with 401/403 prompt recovery, and advancing the active task to P128-T6. -->
<!-- Changed 2026-04-11: completed P128-T6 by aligning the ui-react test harness to the current shared/generated contracts, clearing the remaining rules/template/helper test-file type drift, proxying `/audit` through the Vite harness, and advancing the active task to P128-T7. -->
<!-- Changed 2026-04-11: completed P134-T2 by adding persistent `/admin/keys` CRUD with one-time plaintext returns, `manage:keys`-or-admin authorization, immediate revoke enforcement through shared key-store-backed auth lookups, and aligned OpenAPI/shared/generated contracts; advanced the active task to P134-T3. -->
<!-- Changed 2026-04-11: completed P128-T7 by clearing the final repo-wide type drift across residual React JSX, admin/logging helper, CLI/core, and plugin-test surfaces, closing the zero-drift quality gate, and advancing the active task to P129-T1. -->
<!-- Changed 2026-04-11: completed P129-T1 by restoring documented OIDC read-auth semantics, failing closed on unresolved API-key material, fixing delegated admin CORS PATCH preflights, extending server-tracked OIDC sessions across short idle expiry within session max-age, and advancing the active task to P129-T2. -->
<!-- Changed 2026-04-11: completed P134-T3 by enforcing managed-key expiry checks plus expired-key WWW-Authenticate headers, applying write:* and operation-scoped API-key auth for mutating control-plane routes while preserving dedicated manage:keys handling, persisting lastUsedAt on successful auth, and advancing the active task to P134-T4. -->
<!-- Changed 2026-04-11: completed P134-T4 by adding POST /admin/keys/{id}/rotate with config-backed grace-period overlap, store/service/auth wiring, OpenAPI/config contract updates, and bootstrap-key rotation guards; advanced the active task to P134-T5. -->
<!-- Changed 2026-04-12: completed P134-T5 by adding the /ui/admin/keys operator route with status-aware key inventory, create/revoke/rotate actions, one-time plaintext reveal modals, and advancing the active task to P135-T1. -->
<!-- Changed 2026-04-12: completed P135-T1 by adding fleet apply/status CLI commands with newline-delimited target fan-out, per-instance result tables, and partial-failure continuation; advanced the active task to P135-T2. -->
<!-- Changed 2026-04-12: completed P135-T2 by adding the admin.hub heartbeat contract plus startup/interval fleet-hub registration with warning-only failures and clean shutdown teardown; advanced the active task to P135-T3. -->
<!-- Changed 2026-04-12: completed P129-T2 by restoring raw config exports, serializing rule writes behind the shared admin mutation queue, rejecting contradictory recent/aggregate event status filters, and advancing the active task to P129-T3. -->
<!-- Changed 2026-04-12: completed P129-T3 by reframing buffered request-body rewrites, honoring direct raw response short-circuits plus hook-authored onError responses, and extending timeout fencing to mutable request state; advanced the active task to P129-T4. -->
<!-- Changed 2026-04-12: completed P135-T3 by adding the fleet hub server, hub-backed operator fleet overview, live per-instance health probing, and the `aetheros hub start` CLI; advanced the active task to P135-T4. -->
<!-- Changed 2026-04-12: completed P135-T4 by adding hub-backed fleet config fanout with per-instance push results plus a Configuration-page Push to All action when hub mode is detected; advanced the active task to P129-T4. -->
<!-- Changed 2026-04-12: completed P129-T4 by preserving malformed nested admin/plugin config so bootstrap validation fails instead of silently dropping typos, keeping invalid admin API key roles from defaulting to admin, allowing path-based OIDC issuer URLs, and advancing the active task to P129-T5. -->
<!-- Changed 2026-04-12: completed P129-T5 by bounding YAML alias expansion across config imports, warning when native bootstrap imports drop sibling plugins or Fluent Bit HTTP auth features, preserving Datadog host plus Loki bearer-token metadata in translation paths, warning when OTel export omits inline/env TLS secret material, and advancing the active task to P129-T6. -->
<!-- Changed 2026-04-12: completed P129-T6 by making audit-targeting rules participate in request/response body-capture planning and by ignoring content-type-excluded capture policies when enforcing request-body buffer limits; advanced the active task to P129-T7. -->
<!-- Changed 2026-04-12: completed P129-T7 by freezing and validating plugin metadata at the registry boundary, aligning generic plugin runtime/preflight/config-history apply contracts across shared/OpenAPI/UI layers, and advancing the active task to P129-T8. -->
<!-- Changed 2026-04-12: completed P129-T8 by stopping paused OTLP destinations from continuing retry loops, restoring interrupted OTLP batches for later resume, honoring buffered-sink routing overrides during targeted delivery, pruning stale health-transition state when destinations disappear, redacting configured custom auth-header names from exposed delivery runtime state, and advancing the active task to P129-T9. -->
<!-- Changed 2026-04-12: completed P129-T9 by rejecting invalid logging inspector/body/sampling numeric inputs before runtime init, fixing connectivity-preflight skip accounting, preserving spillover backlog when disk deletes fail during replay/purge, hardening simulator snapshots against cyclic request state plus impossible event-shape fields, and advancing the active task to P129-T10. -->
<!-- Changed 2026-04-12: completed P129-T10 by making explicit --config startup paths override quick-start --target flags, using the actual bound admin port for quick-start UI URLs after ephemeral admin binds, rejecting interrupted admin API response streams instead of hanging CLI calls, and advancing the active task to P129-T11. -->
<!-- Changed 2026-04-12: completed P129-T11 by shipping the runtime OpenAPI spec in published npm and Docker artifacts, replacing the brittle OpenAPI breaking-change CLI with a repo-native 3.1-aware comparer plus CI validation/check steps, hardening the OpenAPI/supply-chain scripts for Windows npm/npx shims plus lint coverage, making dist cleanup retry-aware for transient ENOTEMPTY build races, locking the distribution paths with packaging regressions, and advancing the active task to P84-T1. -->
<!-- Changed 2026-04-12: completed P84-T1 by preloading the browser-tab admin API key across the Playwright happy-path flows, asserting authenticated /health and /sse requests plus an explicit 401 mutation recovery path, and advancing the active task to P84-T2. -->
<!-- Changed 2026-04-12: completed P84-T2 by expanding Playwright coverage across metrics, delivery/channels, event search/trends, rules CRUD, recipes apply, live Learn API execution, and capability toggles, and advanced the active task to P84-T3. -->
<!-- Changed 2026-04-12: completed P84-T3 by adding @axe-core/playwright WCAG 2.2 AA audits for the real dashboard/setup/configuration flows, documenting the current dashboard first-run contrast exception on #dashboard-first-log-title, and advanced the active task to P98-T3. -->
<!-- Changed 2026-04-12: completed P98-T3 by standardizing admin and fleet-hub JSON failures on `{ error: { code, message, requestId } }`, publishing the OpenAPI-backed machine-readable error schemas plus shared/generated contract updates, and advancing the active task to P98-T4. -->
<!-- Changed 2026-04-12: completed P83-T1 by confirming Section 3 is explicitly historical, removing the stale future-tense P66/P68 guidance from the reusable architecture prompt, and advancing the active task to P83-T2. -->
<!-- Changed 2026-04-12: completed P83-T2 by retiring the stale MASTER_PLAN Section 11 reference, explicitly pointing roadmap docs at `docs/UI_BACKEND_ARCHITECTURE.md` Section 11.3 as the only operator design-quality source of truth, and advancing the active task to P83-T3. -->
<!-- Changed 2026-04-12: completed P107-T1 by adding bounded proxy-side request-rate, latency/body-size, error-category, and hook-timing metrics to `/metrics`, `/metrics/json`, and the existing metrics SSE snapshot export, and advanced the active task to P107-T2. -->
<!-- Changed 2026-04-12: completed P107-T2 by adding shared config/rule runtime metrics for bootstrap load timing, validation-error totals, rule-evaluation latency, logging-policy cache hit rate, and config apply/rollback mutation counts across `/metrics`, `/metrics/json`, and the existing metrics SSE snapshot export; advanced the active task to P83-T3. -->
<!-- Changed 2026-04-12: completed P83-T3 by removing the last active-doc legacy operator-ui path reference, moving the embedded architecture change-log comments into an appendix, and advancing the active task to P95-T1. -->

---

## P82 — Supply Chain and SBOM

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P82-T4 Supply chain and SBOM | Generate SBOM (CycloneDX or SPDX); add `npm audit` to CI; document dependency update strategy; add `SECURITY.md` with vuln reporting instructions. | SBOM generation succeeds. `npm run lint`, `npm run build`, `npm test`. |
| P82-T5 Fix mTLS hardcoded admin role | `src/admin/auth.ts:465` hardcodes `role: 'admin'` for every valid mTLS client certificate. Change default to `'viewer'`; optionally parse role from cert subject/OU attribute with explicit opt-in for admin. | Auth regressions — valid cert gets viewer, cert with admin OU gets admin. `npm test`. |

## P83 — Documentation Staleness Cleanup

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P83-T1 UI_BACKEND_ARCHITECTURE V1 banner | Add "Historical context — resolved by V2" banner to §3; update agent prompt in §10 to remove future-tense P66/P68 refs. | No outdated future-tense refs remain. `npm run lint`, `npm run build`. |
| P83-T2 Cross-reference dedup | Retire the stale MASTER_PLAN Section 11 reference and point all operator design-quality guidance to `docs/UI_BACKEND_ARCHITECTURE.md` §11.3 as the single source of truth. | Grep confirms the architecture doc remains the only normative design-criteria source. |
| P83-T3 Stale path cleanup | Remove old `src/ui/operator-ui/` path refs; consolidate HTML comment change logs to appendix. | Doc bodies read as current-state only. |

## P84 — Test Coverage Expansion

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P84-T1 Playwright E2E under admin auth | E2E runs against auth-enabled instance; existing tests pass with auth; mutations fail with 401 when no creds stored. | `npm run test:e2e`. |
| P84-T2 Broader route E2E coverage | Add tests for: metrics, delivery/channels, event inspector search, rules CRUD, recipes apply, learn, capabilities. | `npm run test:e2e`. |
| P84-T3 WCAG accessibility foundation | Add `@axe-core/playwright`; run audit on dashboard/setup/config flows; document WCAG AA target and known violations. | `npm run test:e2e`. |

## P85 — Core Proxy and Admin Concurrency/Safety

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P85-T1 Fix mutation lock race | Replace `withMutationLock` in `rules.ts:83-96`/`plugins.ts` with proper async queue. 10 concurrent creates → no duplicate IDs, no lost writes. | Concurrency regression + `npm test`. |
| P85-T2 Fix SSE pump/close race + idle timeout | Atomic pump/close coordination; configurable idle timeout (30min default); max 50 concurrent connections. Wrap `collectHealthEvents` in `collectSafely` at `sse.ts:269` (currently only unwrapped collector — uncaught exception here crashes all SSE clients). | Focused SSE regressions + `npm test`. |
| P85-T3 Fix proxy stream error + backpressure | Truncation signalled to client; `proxyRes.pause()` backpressure; listener cleanup on client abort. `body-handling.ts:228-231` listener leak fixed. | Stream/listener regressions + `npm test`. |
| P85-T4 Non-atomic state + type safety | Atomic rule/engine state swap; replace `as unknown as` double casts in `events.ts`; `.catch()` on `void pump()`. | `npm test`. |
| P85-T5 Pipeline timer leak + rule limits | `withTimeout` fences original promise; max 500 rules configurable; approximate stats counters documented. | Timeout + rule-limit regressions + `npm test`. |
| P85-T6 HTTP agent keepAliveTimeout | Add `keepAliveTimeout: 5_000` and `maxFreeSockets: 32` to both agents in `proxy.ts:132-133`. | `npm test`. |

## P86 — Logging Delivery Reliability

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P86-T1 Circuit breaker + spillover alerting | Circuit breaker after N failures (default 10); spillover drops emit SSE notification + `droppedEvents` counter. `http-delivery-sink.ts:451-469` fixed. | Circuit state regressions + `npm test`. |
| P86-T2 Config hot-reload atomicity + sink cleanup | Swap-on-ready; `Promise.allSettled` in sink close; `logger.flush()` awaited. `plugin-lifecycle.ts:76-123` fixed. | Reload-under-load regression + `npm test`. |
| P86-T3 Credential sanitization + ReDoS | Sanitize auth errors before logging (`transport-auth.ts:298-309`); validate builtin masking patterns against `safe-regex`; depth limit 32 in `toAnyValue()`. | `npm test`. |
| P86-T4 Sampling correctness + shutdown flush | Slow 5xx captured at max(slow-rate, error-rate); flush timeout configurable (default 5s). | Sampling regression + `npm test`. |
| P86-T5 Spillover lock timeout + sink atomicity + inspector bounds | Spillover lock timeout 30s; HTTP sink state machine; `flushPromise` TOCTOU fix; integer overflow guards; max 1000 query results; `ackBatch` retry. | `npm test`. |

## P87 — SSRF and Input Validation

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P87-T1 SSRF URL blocking | Reject private/loopback/metadata IPs in `proxy.ts:139` and transport URLs; configurable `allowInternalTargets` opt-out. | Blocklist regressions + `npm test`. |
| P87-T2 XFF IP validation | Reject non-IP XFF values in `context.ts:73-82`; fall back to `remoteAddress`; document `trustProxy` threat model. | XFF regressions + `npm test`. |
| P87-T3 Path traversal + CRLF injection | `valueFile` path traversal check in `loader.ts:482,520`; cert paths in `fluentbit.ts:453-456`; CRLF in host header `proxy.ts:153`; CLI config path. | `npm test`. |
| P87-T4 YAML anchor alias DoS | Pass `{ maxAliasCount: 50 }` to `yaml.load()` in `loader.ts:54` and `openapi.ts:87`; wrap in try/catch. | DoS regression + `npm test`. |

## P88 — React UI Robustness

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P88-T1 Error boundaries + fetch timeout | Route-level error boundaries in `app.tsx`; 30s `AbortController` timeout in `requestJson`; cancel in-flight on unmount. | Error boundary + timeout regressions + `npm test`. |
| P88-T2 API response safety + SSE resilience | Null-safe access on all route page API responses; 401/403 invalidates query cache; max 20 SSE reconnect attempts. | `npm test`. |
| P88-T3 Destructive confirmations + form validation + event pagination | Confirm dialogs on: clear events, rollback config, pause delivery, delete rules, purge spillover; inline form validation; "Load more" for events beyond 120. | `npm test`. |
| P88-T4 SSE buffer cap + React Query retry | `MAX_SSE_BUFFER = 1_048_576` in `sse-bridge.tsx:~233`; `retry: 3` with exponential backoff in `app.tsx:51`. | `npm test`. |

## P94 — Dependency Security Patching

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P94-T1 Patch npm vulnerabilities | `npm audit fix` clears all high/critical findings (current: `path-to-regexp` HIGH, `vite` HIGH × 3); 0 high/critical remaining. | `npm audit`, `npm run build`, `npm test`. |
| P94-T2 Add npm audit gate to CI | `npm audit --audit-level=high` in build pipeline; policy documented in `SECURITY.md`. | Gate triggers on `npm test` or `npm run build`. |

## P95 — Code Quality

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P95-T1 Rules engine ReDoS + regex caching | `safe-regex2` at `matchers.ts:44`; LRU cache per pattern; invalidate on rule change. | ReDoS + cache-hit regressions + `npm test`. |
| P95-T2 `as unknown as T` audit | Replace all 38 occurrences across 13+ files with type guards or discriminated unions. | `npm run lint`, `npm run build`, `npm test`. |
| P95-T3 Large file decomposition | `setup-page.tsx` (2029 LOC), `preflight.ts` (1367 LOC) decomposed to <600 LOC each; no behavioral changes. | `npm run lint`, `npm run build`, `npm test`. |

## P96 — Developer Tooling

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P96-T1 ESLint React hooks + jsx-a11y | Add `react-hooks/recommended` + `jsx-a11y/recommended`; fix all new violations without `eslint-disable`. | `npm run lint` zero errors. |
| P96-T2 CLI structured logging migration | Replace 100 `console.log/error` calls across 4 CLI files with pino; add `--port` bounds validation. | `npm run lint`, `npm run build`, `npm test`. |

## P97 — Performance

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P97-T1 Policy resolution caching | LRU cache for rule→policy mappings; invalidate on config change; >95% hit rate under steady traffic. | Benchmark regression + `npm test`. |
| P97-T3 Benchmarking suite | Benchmarks for proxy throughput, pipeline latency, body buffering, rule matching (10/100/500 rules), p50/p95/p99. | Benchmarks run; baseline documented. |

## P98 — API Error Standardization + Syntax Highlighting

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P98-T3 API error standardization | All admin API errors return `{ error: { code, message, requestId } }`; machine-readable codes enum; OpenAPI spec updated. | `npm run lint`, `npm run build`, `npm test`. |
| P98-T4 Syntax highlighting in CodeBlock | Add `highlight.js` or `shiki` to `ui.tsx:232-244`; applied to config preview, history diff, event inspector, simulator. | JSON/YAML renders with syntax color. |

## P107 — Observability Metrics

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P107-T1 Request/response metrics | Request rate, response time histogram (p50/p95/p99), body size histograms, error rate by category, plugin hook timing; exposed via `/metrics` and SSE. | `npm test`; verify metrics populate after traffic. |
| P107-T2 Config + rule engine metrics | Config load time, validation error count, rule eval latency, cache hit rate, config change/rollback counts. | `npm test`. |

## P108 — Deployment Hardening

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P108-T1 Kubernetes manifest hardening | NetworkPolicy, PodDisruptionBudget, anti-affinity, resource tuning comments in `kubernetes-sidecar.yaml`. | `kubectl apply --dry-run=client`. |
| P108-T2 Vite code splitting + Docker multi-stage | Route-level dynamic imports; no chunk >200KB gzip. Multi-stage Dockerfile; non-root user; HEALTHCHECK. | `npm run build`; `docker build`. |

## P109 — Config Validation

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P109-T1 Numeric range + API key checks | Port/timeout/body-limit ranges validated; NaN/Infinity rejected from env vars; API keys ≥16 chars. | Invalid value regressions + `npm test`. |
| P109-T2 CLI TLS verification + URL validation | `api-client.ts` verifies TLS by default; `--insecure` opt-out; `--target`/`--admin-url` validated. | `npm run lint`, `npm run build`, `npm test`. |

## P126 — Actual Bugs and Integration Gaps

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P126-T2 E2E authenticated mutations | E2E covers: create rule with auth, apply config with auth, run runtime action, 401 mid-session recovery. | `npm run test:e2e`, `npm test`. |
| P126-T3 Surface proxy.target onboarding gap | Setup Basics shows read-only target value + inline warning when absent. No backend changes needed. | Manual review + `npm test`. |
| P126-T4 Enable/disable plugin toggle | Wire `POST /plugins/logging/enable\|disable` into `api.ts`; add toggle to UI; reflects `pluginQuery.data.enabled`; requires auth; invalidates plugin query. | Focused UI regressions + `npm test`. |
| P126-T5 Wire `/metrics/transitions` endpoint | `metrics-page.tsx` calls `api.getMetricsTransitions()` (already in `api.ts:238`) with `since` param instead of SSE-only `recentTransitions`. | Focused UI regressions + `npm test`. |
| P126-T6 Add upstream reachability to HealthResponse | Add `upstreamReachable: boolean \| null` to `HealthResponse`; update OpenAPI, health service, generated types, dashboard display. | `npm test`; verify dashboard state on fresh start with no traffic. |

## P127 — UI/Backend Runtime Type Safety

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P127-T1 Fix QueryOptions return types | All 11 `*QueryOptions()` functions in `api.ts:355-449` return `UseQueryOptions<T>` not `QueryOptions<T>`; zero TS2353 / TS2769 errors; `refetchInterval` and `refetchOnWindowFocus` type-check correctly in `use-operator-data.ts:39-75`. | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test`. |
| P127-T2 Export LoggingConfig from api-types | `src/shared/api-types.ts` re-exports `LoggingConfig`; `runtime.ts:3` import resolves without TS2459; no circular imports introduced. | `npx tsc --noEmit`, `npm run build`. |
| P127-T3 Fix mergePluginPayload null initialisation | `sse-bridge.tsx:17-18` — when `current` is `undefined`, return `incoming` (seed from first SSE payload) not `current` (undefined); delivery-health state populates on first event after load and after reconnect. | SSE reconnect regression: delivery-health data visible immediately after first event. `npm test`. |
| P127-T4 Guard rules setQueryData against missing payload | `sse-bridge.tsx:298` — add `if (payload.rules != null)` guard before `queryClient.setQueryData(OPERATOR_QUERY_KEYS.rules, payload.rules)`; malformed or partial SSE event does not wipe rules cache. | `npm test`; verify rules list survives a partial-payload SSE event. |
| P127-T5 Fix control.props unknown type in ui.tsx | `ui.tsx:631` — `control.props` typed as `unknown` (TS18046); add discriminated-union narrowing or explicit cast with explanatory comment. | `npx tsc --noEmit`, `npm run build`. |
| P127-T6 Fix implicit any on output param in runtime.ts | `runtime.ts:193,199,205` — `output` parameter annotated with correct union type from plugin interface; no `--noImplicitAny` suppression. | `npx tsc --noEmit`, `npm run build`. |

## P128 — Slice-by-Slice Quality Audit and Remediation

Every quality-slice task in `P128` and `P129` includes two mandatory passes inside the same slice: `Bug review` first, then `BUG FIX followup` for all confirmed issues that can be safely patched within the slice boundary.

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P128-T1 Normalize TypeScript quality gate + baseline | Root `npx tsc --noEmit` parses TSX/JSX correctly for UI + tests; build-only config remains unchanged; `docs/QUALITY_SLICE_PLAN.md` captures actual lint/type/build baseline counts, slice scopes, and per-slice validation rules. | `npx tsc --noEmit`, `npm run lint`, `npm run build`. |
| P128-T2 Shell/auth/shared UI audit + cleanup | Audit and fix the shell/auth/shared UI slice (`app.tsx`, `shell.tsx`, route manifest, admin auth, shared UI helpers/primitives) for dead code, unused imports, broken logic, type/runtime bugs, and slice-local inconsistencies; no styling changes. Also audit new nav entries added by P131-T4, P133-T4, P134-T5, P135-T3, and any OIDC session/login surface from P132. | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/shared-ui-components.test.tsx tests/unit/ui-react/shadcn-components.test.tsx`. |
| P128-T3 Overview/monitoring routes audit + cleanup | Audit and fix the runtime overview slice (`dashboard`, `metrics`, `delivery`, `spillover`) with practical flow checks against query/SSE state, dead code cleanup, and slice-local type/runtime fixes. Also audit new delivery runtime controls (P130-T5), aggregate events tab (P130-T3), and alert suppression UI (P130-T6). | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-guardrails.test.tsx`. |
| P128-T4 Authoring routes audit + cleanup | Audit and fix the authoring slice (`setup`, `configuration`, `processing`, `outputs`, `simulator`, `channels`) for incomplete flows, duplicated logic, dead code, and runtime/type mismatches without UI restyling. Also audit global config section (P130-T2), export dropdown (P130-T4), inline validation highlights (P131-T1), live preview (P131-T2), and import diff modal (P131-T3). | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/setup-progress.test.ts`. |
| P128-T5 Discovery/support routes audit + cleanup | Audit and fix the discovery slice (`events`, `recipes`, `learn`, `reuse`, `capabilities`) for broken paths, stale assumptions, dead code, and slice-local lint/type/runtime issues. Also audit new plugin management page (P130-T1) and capability toggles (P130-T7). | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-guardrails.test.tsx`. |
| P128-T6 UI React test harness + fixture alignment | `tests/unit/ui-react/*` compiles cleanly under the JSX-enabled typecheck; helpers and fixtures match current API/runtime shapes; readonly/nullability mismatches resolved without weakening public types; test coverage extended to new P130–P135 UI pages. | `npx tsc --noEmit`, `npm run lint`, `npx vitest run tests/unit/ui-react`. |
| P128-T7 Residual backend/test cleanup + final zero-drift sweep | Remaining non-UI type/lint stragglers resolved after UI slices; repo-wide `npm run lint` and `npx tsc --noEmit` are clean; all new P130–P135 UI pages included in the final zero-drift sweep; slice plan and tracker updated. | `npx tsc --noEmit`, `npm run lint`, `npm run build`, `npm test`. |

## P129 — Backend and Platform Bug-Bounty Audit and Remediation

Every `P129` task is a bug-bounty-style deep audit plus fix slice: it must report only grounded issues, summarize the highest-risk and easiest-cleanup findings, and ship the smallest correct patch set for confirmed bugs in the selected subsystem.

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P129-T1 Admin auth/control-plane boundary audit + cleanup | Audit and fix `src/admin/auth.ts`, `src/admin/rate-limit.ts`, `src/admin/http-hardening.ts`, `src/admin/context.ts`, `src/admin/server.ts`, and `src/admin/bootstrap.ts` for dead code, auth/role logic bugs, rate-limit/runtime edge cases, hidden coupling, and backward-compatible control-plane behavior. Also covers new OIDC middleware (`src/admin/oidc-auth.ts`, P132) and key expiry/scope enforcement added to `auth.ts` (P134-T3). | `npm run lint`, `npm run build`, `npx vitest run tests/unit/admin/auth.test.ts tests/unit/admin/admin-api.auth.test.ts tests/unit/admin/admin-bootstrap.test.ts tests/integration/admin-api.test.ts`. |
| P129-T2 Admin routes/services/SSE/config-history audit + cleanup | Audit and fix `src/admin/routes/*`, `src/admin/services/*`, `src/admin/config-history.ts`, `src/admin/lifecycle.ts`, `src/admin/shutdown.ts`, and `src/admin/openapi.ts` for duplicate logic, incomplete handlers, SSE/control-plane bugs, response-shaping drift, and runtime inconsistencies. Also covers new audit log routes (`src/admin/routes/audit.ts`, P133-T1/T2), API key CRUD (`src/admin/routes/keys.ts`, P134-T2/T4), and alert mute/threshold endpoints (P130-T6). | `npm run lint`, `npm run build`, `npx vitest run tests/unit/admin/admin-api.control-plane.test.ts tests/unit/admin/admin-api.events.test.ts tests/unit/admin/admin-api.metrics.test.ts tests/unit/admin/admin-api.rules.test.ts tests/unit/admin/sse-route.test.ts tests/unit/admin/services/*.test.ts tests/integration/admin-shutdown.test.ts`. |
| P129-T3 Core proxy/runtime pipeline audit + cleanup | Audit and fix `src/core/server.ts`, `src/core/proxy.ts`, `src/core/body-handling.ts`, `src/core/context.ts`, `src/core/pipeline.ts`, and `src/core/policy-resolution.ts` for broken request/error paths, backpressure/listener issues, dead code, shutdown/runtime failures, and cross-module coupling bugs. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/core/*.test.ts tests/integration/proxy.test.ts tests/integration/server.test.ts tests/integration/rules-pipeline.test.ts tests/integration/graceful-shutdown.test.ts`. |
| P129-T4 Config loader/validator/schema/env audit + cleanup | Audit and fix `src/config/loader.ts`, `src/config/validator.ts`, `src/config/schema.ts`, and diagnostics helpers for unsafe coercion, missing validation, inconsistent error paths, dead branches, and backward-compatible config parsing behavior. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/integration/config-bootstrap.test.ts`. |
| P129-T5 Config interop/translation audit + cleanup | Audit and fix `src/config/interop/*` for duplicated translation logic, native/OTel/FluentBit drift, missing edge-case handling, and runtime mismatches across imported/exported config formats. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/config/interop.test.ts`. |
| P129-T6 Rules engine/policy resolution audit + cleanup | Audit and fix `src/rules/*` plus `src/core/policy-resolution.ts` for matching inconsistencies, dead code, regex/runtime risks, hidden coupling to delivery logic, and broken or contradictory rule-evaluation paths. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/rules/*.test.ts tests/integration/rules-pipeline.test.ts`. |
| P129-T7 Plugin registry/shared contract/capability audit + cleanup | Audit and fix `src/plugins/registry.ts`, `src/plugins/plugin.interface.ts`, `src/plugins/admin-plugin-catalog.ts`, `src/admin/interfaces/plugins.ts`, `src/shared/api-types.ts`, and `src/ui/capabilities.ts` for contract drift, over-engineered abstractions, type/runtime boundary mismatches, and safe dead-code removal. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/plugins/registry.test.ts tests/unit/shared/api-types.test.ts tests/unit/admin/admin-api.capabilities.test.ts`. |
| P129-T8 Logging delivery transport/sink/security audit + cleanup | Audit and fix the delivery hot path across `src/plugins/logging/http-delivery-sink.ts`, `src/plugins/logging/otlp-delivery-sink.ts`, `src/plugins/logging/http-delivery.ts`, `src/plugins/logging/otlp-delivery.ts`, `src/plugins/logging/transports.ts`, `src/plugins/logging/sinks.ts`, `src/plugins/logging/transport-auth.ts`, and `src/plugins/logging/transport-security.ts` for retry/state bugs, hidden coupling, runtime failure risks, and safe cleanup. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/plugins/logging/http-delivery.test.ts tests/unit/plugins/logging/otlp-delivery.test.ts tests/unit/plugins/logging/sinks.test.ts tests/unit/plugins/logging/transports.test.ts tests/unit/plugins/logging/transport-security.test.ts tests/unit/plugins/logging/delivery-thresholds.test.ts tests/unit/plugins/logging/delivery-metrics.test.ts`. |
| P129-T9 Logging runtime/config/simulation/spillover audit + cleanup | Audit and fix `src/plugins/logging/preflight.ts`, `src/plugins/logging/config-resolution.ts`, `src/plugins/logging/simulation.ts`, `src/plugins/logging/plugin-lifecycle.ts`, `src/plugins/logging/runtime-state.ts`, `src/plugins/logging/runtime-health.ts`, `src/plugins/logging/event-inspector.ts`, `src/plugins/logging/delivery-spillover.ts`, `src/plugins/logging/spillover-operations.ts`, `src/plugins/logging/processors.ts`, `src/plugins/logging/routing.ts`, `src/plugins/logging/sampling.ts`, and `src/plugins/logging/masking.ts` for broken logic, incomplete implementations, runtime edge cases, and safe complexity reduction. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/plugins/logging/preflight.test.ts tests/unit/plugins/logging/plugin-lifecycle.test.ts tests/unit/plugins/logging/plugin-delivery-runtime.test.ts tests/unit/plugins/logging/plugin-config-contract.test.ts tests/unit/plugins/logging/plugin-simulation-privacy.test.ts tests/unit/plugins/logging/processors.test.ts tests/unit/plugins/logging/routing.test.ts tests/unit/plugins/logging/event-inspector.test.ts tests/unit/plugins/logging/delivery-spillover.test.ts tests/unit/plugins/logging/masking.test.ts`. |
| P129-T10 CLI/startup/browser/api-client audit + cleanup | Audit and fix `src/cli/*` plus `src/cli/browser.ts`, `src/cli/quick-start.ts`, and `src/cli/api-client.ts` for command-path bugs, startup mismatches, browser-launch assumptions, dead code, and runtime/compatibility issues without changing the public CLI surface unnecessarily. | `npm run lint`, `npm run build`, `npx vitest run tests/unit/cli/*.test.ts`. |
| P129-T11 OpenAPI/scripts/deploy/integration/packaging final sweep | Audit and fix `openapi/admin-api.yaml`, `src/admin/openapi.ts`, `scripts/*.ts`, `deploy/*`, integration harnesses, and packaging/deploy surfaces for cross-module drift, broken automation paths, derived-file mismatches, packaging issues, and final backend/platform cleanup; regenerate derived files instead of hand-editing them. Also covers all new OpenAPI paths introduced in P130–P135 (alert mute/threshold, /admin/keys, /audit, /hub/*, /config/export, /events/aggregate). | `npm run lint`, `npm run build`, `npm test`. |

## P130 — Backend–UI Integration Completeness

Wire existing, working backend endpoints that have no UI surface. No new backend logic required for T1–T5; T6 requires two new admin API endpoints; T7 requires a backend capability check. All tasks are independent of each other and may be done in any order.

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P130-T1 Generic Plugin Management page | Add `/plugins` route listing all installed plugins (name, version, status, priority) via `GET /plugins`; generic enable/disable per plugin via `POST /plugins/{name}/enable\|disable`; generic config editor per plugin reusing the logging-config pattern; link to per-plugin detail/history. Replace hardcoded `getLoggingPlugin()` calls in `api.ts` with a `getPlugin(name)` helper that the logging-specific functions delegate to. | Focused UI regressions + `npm test`. |
| P130-T2 Global config section in Configuration page | Wire `PUT /config` in `api.ts`; add "Global Settings" section to Configuration page exposing `proxy.timeout`, admin body-limit, CORS, and rate-limit fields; distinct from plugin-level config. | Focused UI regressions + `npm test`. |
| P130-T3 Aggregate Events tab | Add "Trends" tab on Events page calling `GET /events/aggregate`; display event counts grouped by path, method, and status; no new backend code. | Focused UI regressions + `npm test`. |
| P130-T4 Config export dropdown | Add Export button/dropdown in Configuration page header; calls `GET /config/export/{format}` for `yaml`, `json`, and `otel` formats; triggers a file download with an appropriate MIME type. | Focused UI regressions + `npm test`. |
| P130-T5 Delivery runtime action controls | Add Pause All, Resume, and Drain Now buttons to Delivery page header calling `POST /plugins/logging/runtime/actions/{action}` with actions `pause`, `resume`, `drain`; reflect current runtime status; require admin auth; invalidate delivery query on success. | Focused UI regressions + `npm test`. |
| P130-T6 Alert suppression actions | Make alert rows on the Metrics/Alerts surface interactive: "Mute for 1h" and "Adjust Threshold" inline actions. Backend: add `POST /metrics/alerts/{id}/mute` (body: `{ durationMs: number }`) and `PATCH /metrics/alerts/{id}/threshold` (body: `{ value: number }`); update OpenAPI; wire UI actions. | `npm test`; OpenAPI validates. |
| P130-T7 Capability toggles | Check if `PUT /capabilities/{name}` exists or if toggling goes via `PUT /config`; make capability rows in the Capabilities page toggleable where the backend supports it; show a read-only badge where it does not. | Focused UI regressions + `npm test`. |

## P131 — DX & UX Hardening (Functional)

Functional UX fixes that change behavior, not aesthetics. Loading skeletons, CSS mobile polish, and pure layout changes are excluded (no-styling rule).

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P131-T1 Config editor inline validation highlights | `POST /config/validate` error response includes field paths; map those paths to editor line numbers in the config editor component; show a red gutter annotation per erroring line; toast remains as supplemental feedback, not the sole signal. | Validation error regressions + `npm test`. |
| P131-T2 Processing page live preview | Debounce-trigger `POST /events/privacy-preview` 300 ms after any change to masking/redaction rule inputs; update the before/after comparison panel without requiring an explicit "Preview" click; cancel in-flight requests when a new keystroke arrives before the debounce fires. | Debounce regression (fast typing → single inflight request) + `npm test`. |
| P131-T3 Config import diff preview | Before executing `POST /config/import`, call `GET /plugins/logging/config/history/diff` between the current config and the about-to-be-imported config; render the diff in a confirmation modal with Confirm and Cancel actions; import proceeds only on Confirm. | Import-diff modal regression + `npm test`. |
| P131-T4 Rules dedicated navigation route | Verify whether a `/rules` route exists in `src/ui/react-app/src/routes/` and appears in the nav manifest; if it is absent or hidden, add/unhide it so Rules appear as a first-class sidebar nav entry independent of the Configuration tab. | Nav regression (rules link visible and navigable) + `npm test`. |

## P132 — Enterprise: SSO / Identity Provider Integration

OIDC-based admin UI login and JWT Bearer token support for the admin API. Requires the `openid-client` npm dependency. SAML 2.0 is a future follow-on and not part of this phase.

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P132-T1 OIDC provider middleware | Add `src/admin/oidc-auth.ts`; new `admin.oidc` config block: `{ issuerUrl, clientId, clientSecret, redirectUri, scopes[] }`; OIDC discovery + authorization-code flow with PKCE; signed session cookie containing short-lived JWT; add `openid-client` dep. | OIDC login flow unit regressions + `npm test`. |
| P132-T2 JWT Bearer verification for admin API | Admin API accepts `Authorization: Bearer <access_token>` alongside `X-API-Key`; token verified against OIDC JWKS endpoint (configurable `admin.oidc.jwksUri`); clock-skew tolerance 30 s; expired/invalid tokens return 401. | Bearer token regressions + `npm test`. |
| P132-T3 Group-to-role claim mapping | Configurable `admin.oidc.roleClaimPath` (e.g. `roles`, `groups`); values compared against `admin.oidc.adminGroup` / `viewerGroup`; unmapped claim falls back to `viewer`; actor logged as IdP subject in audit/Pino output. | Role-claim mapping regressions + `npm test`. |
| P132-T4 Session management | Short-lived access tokens (default 1 h) refreshed via OIDC refresh token before expiry; `GET /admin/logout` invalidates session cookie; concurrent refresh requests for the same session deduplicated (one inflight at a time); `admin.oidc.sessionMaxAgeSec` configurable. | Session expiry + refresh + logout regressions + `npm test`. |

## P133 — Enterprise: Durable Audit Trail

Append-only, HMAC-signed audit log for SOC 2 / HIPAA / ISO 27001 compliance. No new external runtime deps required (Node.js built-in `crypto` for HMAC).

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P133-T1 Append-only HMAC-signed audit log | Add `src/admin/audit-log.ts`; log every admin mutation (PUT config, POST/DELETE rules, plugin enable/disable, key create/revoke/rotate) as newline-delimited JSON with fields `{ timestamp, actor, action, before, after, sourceIp, hmac }`; HMAC-SHA256 keyed from `admin.auditHmacSecret`; write to configurable file path (`admin.audit.filePath`) or stdout when unset; log rotation at configurable `admin.audit.maxSizeBytes`. | HMAC integrity + rotation regressions + `npm test`. |
| P133-T2 GET /audit endpoint | Add `src/admin/routes/audit.ts`; `GET /audit` returns paginated audit entries with `?actor=`, `?action=`, `?since=` (ISO 8601), `?until=`, `?limit=` support; read-only, viewer-accessible; update OpenAPI spec. | Audit query regressions + `npm test`; `npm run lint`, `npm run build`. |
| P133-T3 SIEM forwarding | Add `admin.audit.siem` config block `{ type: 'webhook' \| 'syslog', url, authHeader?, facility? }`; webhook: POST JSONL batches to the configured URL with optional auth header; syslog: RFC 5424 UDP/TCP emission; SIEM delivery failures are logged but must not block the mutation that generated the audit event. | SIEM forwarding unit regressions + `npm test`. |
| P133-T4 Audit Log UI page | Add `/audit` route to the operator UI; table with timestamp, actor, action, source IP columns; filter controls for actor and date range; rows are expandable to show the before/after diff field in V1. | Focused UI regressions + `npm test`. |

## P134 — Enterprise: API Key Lifecycle Management

Adds expiry, scoping, rotation, and revocation to the current static-string key model. Backward-compatible: existing config-file keys auto-register as permanent admin-scoped entries on startup.

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P134-T1 Key schema + persistent store | Add `src/admin/key-store.ts` with key schema `{ id, name, keyHash, role, scopes[], expiresAt?, createdAt, lastUsedAt, revokedAt? }`; persisted to a configurable JSON file (`admin.keys.storePath`); on startup, existing config-file keys are auto-registered as permanent entries with `scopes: ['*']` and no `expiresAt`. | Key store load/save regressions + `npm test`. |
| P134-T2 GET/POST/DELETE /admin/keys CRUD | `POST /admin/keys` creates a key and returns the plaintext value once; `GET /admin/keys` lists keys without exposing plaintext; `DELETE /admin/keys/{id}` revokes immediately; endpoints require `manage:keys` scope or admin role; update OpenAPI. | CRUD regressions + `npm test`; OpenAPI validates. |
| P134-T3 Key expiry + scope enforcement at auth time | `src/admin/auth.ts` checks `expiresAt` and `revokedAt` on every request; expired keys return 401 with `WWW-Authenticate: API-Key error="expired"`; mutating routes require a key with `write:*` or a matching specific scope; `lastUsedAt` updated on every successful auth. | Expiry + scope regressions + `npm test`. |
| P134-T4 Key rotation endpoint | `POST /admin/keys/{id}/rotate` issues a new key and sets the old key's expiry to `now + admin.keys.rotationGracePeriodMs` (default 24 h) so existing CI pipelines can update before cutoff; returns the new plaintext key once; update OpenAPI. | Rotation + grace-period regressions + `npm test`. |
| P134-T5 API Keys management UI | Add `/admin/keys` route to operator UI; table shows name, role, scopes, created, expires, last-used, and status (active / expiring / expired / revoked); "Create Key" dialog with name/role/scope/expiry fields; "Revoke" and "Rotate" actions per row; plaintext displayed once in a copy-to-clipboard modal on create or rotate. | Focused UI regressions + `npm test`. |

## P135 — Enterprise: Fleet Management

Coordinated config push and health oversight across multiple Aetheros sidecar instances. Delivered in stages: CLI first, then the optional hub server.

| Task | Acceptance Criteria | Validation |
|------|---------------------|------------|
| P135-T1 Fleet CLI commands | Add `src/cli/fleet.ts` with `aetheros fleet apply <config.yaml> --targets <targets.txt>` and `aetheros fleet status --targets <targets.txt>`; targets file is newline-delimited `http[s]://host:port` admin URLs; `apply` calls `PUT /config` on each target; `status` calls `GET /health` on each; results rendered as a per-instance status table; one target failure does not abort remaining targets. | Fleet CLI unit regressions + `npm test`. |
| P135-T2 Instance heartbeat registration (client side) | Add `admin.hub` config block `{ url, heartbeatIntervalMs }`; if set, POST `{ instanceId, adminUrl, version, startedAt }` to `{hub.url}/register` on startup and every `heartbeatIntervalMs` (default 30 s); heartbeat failures are logged as warnings but must not crash the sidecar; no hub server in this task. | Heartbeat emission regressions + `npm test`. |
| P135-T3 Hub server + fleet overview UI | Add `src/hub/` module exposing `GET /hub/instances` (registered instance list) and `GET /hub/instances/{id}/health` (proxied health check); instances expire if no heartbeat received within `2 × heartbeatIntervalMs`; add `aetheros hub start` CLI command; add Fleet Overview page to operator UI showing instance name, admin URL, health status, config version, and uptime. | Hub server + UI regressions + `npm test`. |
| P135-T4 Fleet-wide config push | Hub server adds `POST /hub/push-config` that fans out the provided YAML/JSON config payload to all registered instances via `PUT /config`; returns a per-instance `{ url, status, error? }` summary; operator UI adds "Push to All" button on the Configuration page when hub mode is detected (i.e. `GET /hub/instances` responds). | Fleet push regressions + `npm test`. |
