# Aetheros Progress Tracker

> **Last Updated:** 2026-04-11
> **Current Phase:** P88 — React UI robustness and error resilience
> **Current Task:** P88-T4 — SSE buffer cap + React Query retry
> **Overall Status:** 63 pending · 8 superseded · See `docs/COMPLETED_TASKS.md` for done items
> **Quality slice protocol:** `docs/QUALITY_SLICE_PLAN.md`

---

## Status Dashboard

| Phase | Name | Pending Tasks |
|-------|------|---------------|
| P82 | Enterprise security posture — SBOM/supply chain | 0 |
| P83 | Documentation consistency and staleness cleanup | 3 |
| P84 | Test coverage expansion for enterprise scenarios | 3 |
| P85 | Core proxy and admin concurrency/safety hardening | 0 |
| P86 | Logging delivery reliability and safety hardening | 0 |
| P87 | SSRF and input validation hardening | 0 |
| P88 | React UI robustness and error resilience | 1 |
| P94 | Dependency security patching | 1 |
| P95 | Code quality and maintainability hardening | 3 |
| P96 | Developer tooling and lint hardening | 2 |
| P97 | Performance optimization | 2 |
| P98 | API error standardization + syntax highlighting | 2 |
| P107 | Observability metrics and monitoring foundation | 2 |
| P108 | Deployment manifest and build hardening | 2 |
| P109 | Config validation and input safety hardening | 1 |
| P130 | Backend–UI integration completeness | 0 |
| P131 | DX & UX hardening (functional) | 4 |
| P132 | Enterprise: SSO / identity provider integration | 4 |
| P133 | Enterprise: durable audit trail | 4 |
| P134 | Enterprise: API key lifecycle management | 5 |
| P135 | Enterprise: fleet management | 4 |
| P126 | Actual bugs and integration gaps (remaining) | 1 |
| P127 | UI/Backend runtime type safety (remaining) | 2 |
| P128 | Slice-by-slice quality audit and remediation | 6 |
| P129 | Backend and platform bug-bounty audit and remediation | 11 |
| Total | Active roadmap | 63 |

---

## Completed Work Log

| Task | Status | Started | Completed | Files Changed | Validation | Notes |
|------|--------|---------|-----------|---------------|------------|-------|
| P88-T3 Destructive action confirmation + form validation + event pagination | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{components/{confirmation-dialog,ui},routes/{configuration,delivery,events,spillover}-page}.tsx`, `tests/{unit/ui-react/{test-helpers,operator-ui-pages,operator-ui-auth,shared-ui-components}.test.tsx,e2e/operator-ui.spec.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/ui-react/shared-ui-components.test.tsx`; `npx playwright test tests/e2e/operator-ui.spec.ts -g "rolls back configuration history through the browser workspace"`; `npm run lint`; `npm test` | Added a shared confirmation dialog for destructive buffer/config/delivery/rule/spillover actions, promoted inline field-level validation with shared `aria-invalid`/`aria-describedby` wiring for config and rule forms, expanded recent-events loading beyond the old 120-item UI cap up to the backend’s bounded 1000-event ceiling, and locked the flows with focused unit plus browser rollback regressions. |
| P88-T2 API response safety + SSE resilience | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{components/admin-auth,lib/{admin-auth,api,capability-help,setup-progress,sse-bridge},routes/{channels,configuration,dashboard,delivery,metrics,outputs,plugins,setup,spillover}-page}.ts{x}`, `tests/unit/ui-react/{operator-ui-auth,operator-ui-pages,operator-ui-shell}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm run lint`; `npm run build`; `npm test` | Hardened route pages against partial/null API payloads by normalizing optional arrays and nested config/runtime reads, cleared auth-sensitive TanStack Query entries on 401/403 via the shared admin-auth flow, and capped authenticated SSE reconnect attempts at 20 with an explicit unavailable-state fallback plus regressions for all three behaviors. |
| P88-T1 Error boundaries + fetch timeout | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{app,lib/api,routes/{configuration,plugins}-page}.tsx`, `tests/unit/ui-react/{operator-ui-app,operator-ui-pages,operator-ui-shell,operator-query-options}.test.ts{x}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-app.test.tsx tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-query-options.test.ts`; `npx playwright test tests/e2e/operator-ui.spec.ts -g "rolls back configuration history through the browser workspace"`; `npm run lint`; `npm run build`; `npm test` | Added route-scoped render boundaries around every operator route so unexpected page crashes stay contained inside the shell, wrapped `requestJson` in a shared 30s timeout while threading React Query abort signals through every polling helper so in-flight fetches cancel on unmount, and hardened configuration/plugin history views against SSE-seeded logging detail snapshots that temporarily omit `configHistory`. |
| P130-T7 Capability toggles | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{lib/capability-controls.ts,routes/capabilities-page.tsx}`, `tests/unit/ui-react/{operator-ui-pages,operator-ui-auth}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE,COMPLETED_TASKS}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx`; `npm test` | Confirmed no `PUT /capabilities/{name}` admin endpoint exists, joined the static capability catalog with the live logging-plugin detail snapshot so only backend-backed rows expose enable/disable controls, left unsupported rows explicitly read-only, and covered direct toggles plus 401-to-auth-retry recovery. |
| P130-T6 Alert suppression actions | done | 2026-04-11 | 2026-04-11 | `src/admin/{auth,context,routes/metrics,services/{index,metrics,plugins}}.ts`, `openapi/admin-api.yaml`, `src/{generated/admin-api.ts,shared/api-types.ts}`, `src/ui/react-app/src/{lib/api,routes/metrics-page,types/api}.ts{x}`, `tests/unit/{admin/{admin-api.metrics,openapi,services/events-metrics.service}.test.ts,ui-react/{operator-ui-auth,operator-ui-pages,test-helpers}.test.tsx}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/admin/admin-api.metrics.test.ts tests/unit/admin/openapi.test.ts tests/unit/admin/services/events-metrics.service.test.ts tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx`; `npm run openapi:validate`; `npm test` | Added metrics-alert mute and threshold admin endpoints over the existing delivery-threshold evaluation path, shared the admin mutation queue with the logging config updater so threshold edits serialize with other plugin mutations, wired inline Metrics-page mute/adjust-threshold actions with auth-aware cache refreshes, and locked the flow with backend route/service/OpenAPI plus UI/auth regressions. |
| P130-T5 Delivery runtime action controls | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/routes/delivery-page.tsx`, `tests/unit/ui-react/{operator-ui-pages,operator-ui-auth}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx`; `npm run lint`; `npm run build`; `npm test` | Reworked the Delivery page header to expose status-aware Pause all, Resume, and Drain now controls over the existing secured logging runtime action path, limited each bulk action to eligible managers based on live runtime posture, refreshed the shared delivery/runtime queries after successful actions, and added focused UI/auth regressions that prove a 401 opens the admin-auth recovery flow before a successful retry. |
| P130-T4 Config export dropdown | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/routes/configuration-page.tsx`, `tests/{unit/ui-react/operator-ui-pages.test.tsx,e2e/operator-ui.spec.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`; `npx playwright test tests/e2e/operator-ui.spec.ts`; `npm run lint`; `npm run build`; `npm test` | Added a Configuration-page header export control that requests `GET /config/export/{format}` for OTel/native YAML/JSON downloads using the backend-provided filenames and MIME types, limited export-preview polling to the Import / Export workspace instead of every page load, removed the stale client-only YAML shortcut so exports follow one backend-backed path, and hardened the shared Playwright route loader against intermittent blank-page navigation during the history rollback flow. |
| P130-T3 Aggregate Events tab | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{lib/api.ts,routes/events-page.tsx}`, `tests/unit/ui-react/{test-helpers,operator-ui-pages}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm run lint`; `npm run build`; `npm test` | Added a Trends tab on the Events page backed by `GET /events/aggregate`, summarized grouped paths/methods/status outcomes alongside latency facts, refreshed the aggregate view after buffer clears, and covered the new flow with focused UI regressions plus the required repo validation sweep. |
| P130-T2 Global config section in Configuration page | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{types/api,lib/api,hooks/use-operator-data,routes/configuration-page}.ts{x}`, `tests/unit/ui-react/{test-helpers,operator-ui-pages}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm run lint`; `npm run build`; `npm test` | Wired the shared React API layer to `PUT /config`, added a distinct Global settings section on the Configuration page with live-editable `proxy.timeout`, surfaced bootstrap-backed admin body-limit/CORS/rate-limit context without overpromising unsupported runtime edits, and locked the flow with focused route regressions plus the full repo validation sweep. |
| P130-T1 Generic Plugin Management page | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{types/api,lib/{api,query-keys,learn-content},hooks/use-operator-data,route-manifest,navigation-model}.ts{x}`, `src/ui/react-app/src/routes/plugins-page.tsx`, `tests/unit/ui-react/{test-helpers,operator-query-options,operator-ui-pages,operator-ui-shell,operator-ui-auth}.test.ts{x}`, `src/{core/proxy,plugins/logging/delivery-utils}.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-query-options.test.ts tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx`; `npm run lint`; `npm run build`; `npm test` | Added a new `/ui/plugins` management route backed by the existing generic plugin admin endpoints, replaced the React API layer’s hardcoded logging-detail fetch path with reusable generic plugin/config-history helpers, wired auth-aware enable/disable plus generic JSON config apply/history preview flows, and fixed two pre-existing `preserve-caught-error` lint blockers in `proxy.ts` and `delivery-utils.ts` so the required repo-wide validation could pass cleanly. |
| P126-T6 Add upstream reachability to HealthResponse | done | 2026-04-11 | 2026-04-11 | `src/{core/{proxy,server},utils/target-url-validation}.ts`, `src/admin/{bootstrap,context,services/health}.ts`, `src/cli/commands/start.ts`, `src/shared/api-types.ts`, `openapi/admin-api.yaml`, `src/generated/admin-api.ts`, `src/ui/react-app/src/routes/dashboard-page.tsx`, `tests/{integration/admin-api.test.ts,fixtures/operator-ui-browser-harness.ts,unit/{admin/{admin-api.control-plane,admin-bootstrap,openapi,services/sse.service}.test.ts,shared/api-types.test.ts,ui-react/{operator-ui-pages,operator-ui-shell,test-helpers}.test.ts{x}}}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/admin/admin-api.control-plane.test.ts tests/unit/admin/admin-bootstrap.test.ts tests/unit/admin/openapi.test.ts tests/unit/admin/services/sse.service.test.ts tests/unit/shared/api-types.test.ts`; `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx`; `npx vitest run tests/integration/admin-api.test.ts`; `npm run build`; `npm test` | Tracked nullable upstream reachability on the core proxy runtime, exposed it through the admin health service/OpenAPI/generated contracts, switched the dashboard’s no-traffic guidance to the backend truth source so fresh starts stay `null` until real proxy traffic arrives, and fixed the `ipaddr.process(...)` narrowing plus upstream-agent option typing needed for build validation to pass cleanly. |
| P126-T5 Wire `/metrics/transitions` endpoint | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/lib/{api,sse-bridge}.ts`, `src/ui/react-app/src/routes/metrics-page.tsx`, `tests/unit/ui-react/{test-helpers,operator-ui-pages}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm test` | Wired the metrics route to the dedicated `/metrics/transitions` query with an incremental `since` cursor seeded from the latest snapshot transition, merged endpoint-backed transitions with the live metrics snapshot so the table stays current without duplicate rows, and invalidated the transitions query alongside the other live metrics surfaces after SSE reconnects. |
| P126-T4 Enable/disable plugin toggle | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/{types/api,lib/api,hooks/use-operator-data}.ts`, `src/ui/react-app/src/shell.tsx`, `tests/unit/ui-react/{test-helpers,operator-ui-shell,operator-ui-auth}.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/operator-ui-auth.test.tsx`; `npm test` | Wired the existing logging-plugin enable/disable admin endpoints into the shared React API layer, added a topbar toggle that reflects the live plugin-enabled state and reuses the admin-auth prompt flow, and locked the behavior with shell/auth regressions that prove the control refetches the plugin snapshot and recovers cleanly after a 401 once a valid key is saved. |
| P126-T3 Surface proxy.target onboarding gap | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/routes/setup-page.tsx`, `tests/unit/ui-react/operator-ui-pages.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | Manual review; `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm test` | Surfaced the live `proxy.target` in Setup Basics as a read-only upstream-target field, added an inline warning when the bootstrap config omits it so operators know setup cannot generate live traffic without a proxy target first, and kept the flow UI-only because `/config` already exposes the needed value while runtime config writes remain intentionally limited to `proxy.timeout`. |
| P109-T1 Numeric range + API key format checks | done | 2026-04-11 | 2026-04-11 | `src/{config/{schema,validator},admin/services/config}.ts`, `config/schema/config.schema.json`, `openapi/admin-api.yaml`, `tests/unit/{config/validator,core/server-config,admin/{admin-api.control-plane,openapi,services/config.service}}.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/config/validator.test.ts tests/unit/core/server-config.test.ts tests/unit/admin/services/config.service.test.ts tests/unit/admin/admin-api.control-plane.test.ts tests/unit/admin/openapi.test.ts`; `npm test` | Added shared bounds for proxy timeouts and bootstrap/admin body limits, rejected `NaN`/`Infinity` env overrides on the real startup path via validation, enforced 16-character minimum admin API keys across inline/env/file-backed secrets, and aligned `/config` runtime timeout updates plus the documented OpenAPI/config contract with the new limits. |
| P87-T3 Config path traversal + CRLF injection | done | 2026-04-11 | 2026-04-11 | `src/{config/{loader,interop/fluentbit},core/proxy,cli/commands/start}.ts`, `tests/unit/{config/{loader,interop},core/proxy,cli/start-command}.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE,COMPLETED_TASKS}.md` | `npx vitest run tests/unit/config/loader.test.ts tests/unit/config/interop.test.ts tests/unit/core/proxy.test.ts tests/unit/cli/start-command.test.ts`; `npm test` | Resolved bootstrap admin secret file refs against the config file directory and rejected `..` escapes, dropped Fluent Bit TLS host-file references during import with explicit operator warnings, rejected CRLF-tainted `Host` headers before proxy forwarding, and normalized CLI startup config paths to absolute filesystem paths so config-bound secret resolution stays stable. |
| P87-T2 XFF IP validation + log poisoning prevention | done | 2026-04-11 | 2026-04-11 | `src/core/{context,proxy}.ts`, `tests/{unit/core/context.test.ts,integration/plugins.test.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/core/context.test.ts tests/integration/plugins.test.ts`; `npm test` | Limited `server.trustProxy` to the first syntactically valid `X-Forwarded-For` hop, fell back malformed forwarded client IPs to the socket remote address so rule matching/runtime logs keep a safe `clientIp`, rewrote malformed inbound `x-forwarded-for` headers before proxying downstream, and documented the reverse-proxy trust model so operators only enable `trustProxy` behind infrastructure that strips and rebuilds forwarded headers. |
| P87-T1 Block SSRF in proxy + transport URLs | done | 2026-04-11 | 2026-04-11 | `src/{core/{proxy,server},config/{schema,loader,validator,interop/{shared,fluentbit,otel}},plugins/logging/{delivery-utils,http-delivery-vendors,otlp-delivery,preflight,simulation,sinks,transport-security,transports},admin/services/config,shared/api-types,utils/target-url-validation}.ts`, `config/schema/{config,plugins/logging}.schema.json`, `openapi/admin-api.yaml`, `src/generated/admin-api.ts`, `tests/{unit/{core/proxy,plugins/logging/{http-delivery,otlp-delivery,preflight},config/{validator,interop},admin/{openapi,services/config.service},ui-react/operator-ui-pages}.test.ts{x},integration/{admin-api,logging-remote}.test.ts,fixtures/operator-ui-browser-harness.ts,e2e/operator-ui.spec.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/core/proxy.test.ts tests/unit/plugins/logging/http-delivery.test.ts tests/unit/plugins/logging/otlp-delivery.test.ts tests/unit/config/validator.test.ts tests/unit/admin/openapi.test.ts tests/unit/admin/services/config.service.test.ts`; `npx vitest run tests/unit/plugins/logging/preflight.test.ts tests/integration/admin-api.test.ts tests/integration/logging-remote.test.ts tests/unit/config/interop.test.ts tests/unit/ui-react/operator-ui-pages.test.tsx`; `npm test` | Added a shared internal-target URL validator for proxy overrides plus HTTP/OTLP delivery endpoints, blocked loopback/private/metadata literal targets by default while preserving explicit `allowInternalTargets` opt-ins, carried that opt-in through config/OpenAPI/admin snapshots/import translators, and updated the local browser/integration harnesses plus guided setup payload generation so intentional loopback test and bootstrap flows stay explicit and passing. |
| P86-T5 Spillover lock timeout + HTTP sink atomicity + inspector bounds | done | 2026-04-11 | 2026-04-11 | `src/{admin/services/events,plugins/logging/{delivery-spillover,event-inspector,http-delivery-sink}}.ts`, `tests/unit/{admin/{admin-api.events,services/events-metrics.service}.test.ts,plugins/logging/{delivery-spillover,event-inspector,http-delivery}.test.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE,COMPLETED_TASKS}.md` | `npx vitest run tests/unit/plugins/logging/delivery-spillover.test.ts tests/unit/plugins/logging/event-inspector.test.ts tests/unit/plugins/logging/http-delivery.test.ts tests/unit/admin/admin-api.events.test.ts tests/unit/admin/services/events-metrics.service.test.ts`; `npm test` | Replaced the spillover promise-chain mutex with a 30s timeout-aware lock, retried acknowledged spillover deletes before clearing tracked backlog, coordinated HTTP flushes around generation-aware state transitions so paused sinks stop retrying without losing batches, and raised the inspector/admin recent-event ceiling to a bounded 1000 results while rebasing long-lived sequence counters before they can overflow safe integers. |
| P86-T4 Sampling correctness + shutdown flush | done | 2026-04-11 | 2026-04-11 | `src/plugins/logging/{sampling,transports,http-delivery,http-delivery-sink,otlp-delivery,otlp-delivery-sink,channel-runtime,plugin-lifecycle,config-resolution,runtime-state}.ts`, `src/shared/api-types.ts`, `config/{default.yaml,schema/plugins/logging.schema.json}`, `tests/unit/{config/validator,plugins/logging/{plugin-sampling-inspector,http-delivery,otlp-delivery,plugin-config-contract,plugin-delivery-runtime,plugin-lifecycle}.test.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/plugins/logging/plugin-sampling-inspector.test.ts tests/unit/plugins/logging/http-delivery.test.ts tests/unit/plugins/logging/otlp-delivery.test.ts tests/unit/plugins/logging/plugin-config-contract.test.ts tests/unit/plugins/logging/plugin-delivery-runtime.test.ts tests/unit/plugins/logging/plugin-lifecycle.test.ts tests/unit/config/validator.test.ts`; `npm test` | Promoted slow 5xx responses to the stronger of slow/error sampling without losing error-severity emission, added a configurable `delivery.shutdownFlushTimeoutMs` runtime/config surface with a 5s default, and applied that longer timeout only during true plugin teardown so shutdown drains more gracefully without slowing hot-reload cleanup. |
| P86-T3 Credential sanitization + ReDoS hardening | done | 2026-04-11 | 2026-04-11 | `src/plugins/logging/{transport-auth,http-delivery-vendors,http-delivery,http-delivery-sink,otlp-delivery,otlp-delivery-sink,masking,otlp-serialization}.ts`, `tests/unit/plugins/logging/{transport-auth,http-delivery,otlp-delivery,masking-safety,otlp-serialization}.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/plugins/logging/transport-auth.test.ts tests/unit/plugins/logging/http-delivery.test.ts tests/unit/plugins/logging/otlp-delivery.test.ts tests/unit/plugins/logging/masking.test.ts tests/unit/plugins/logging/masking-safety.test.ts tests/unit/plugins/logging/otlp-serialization.test.ts`; `npm test` | Redacted transport-auth secrets both when auth config resolution fails and when downstream HTTP/OTLP diagnostics or retries echo auth headers back, validated builtin masking regexes against `safe-regex2` with a safer phone matcher, and capped OTLP `AnyValue` recursion at 32 levels so deep payloads degrade predictably instead of walking unbounded structures. |
| P86-T2 Config hot-reload atomicity + sink cleanup | done | 2026-04-11 | 2026-04-11 | `src/plugins/{registry,logging/{channel-runtime,plugin-lifecycle}}.ts`, `tests/{unit/plugins/logging/plugin-lifecycle.test.ts,integration/logging-v4.test.ts}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/plugins/logging/plugin-lifecycle.test.ts tests/integration/logging-v4.test.ts tests/unit/plugins/registry.test.ts`; `npm test` | Hot-swapped logging runtime/config state before retiring previous outputs, updated the registry’s visible config in the same window so request seeding follows the new runtime immediately, awaited dedicated logger flushes, and switched channel teardown to all-settled cleanup with regressions for both sink-close failures and reload-under-load behavior. |
| P127-T4 Guard rules `setQueryData` against missing payload | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/lib/sse-bridge.tsx`, `tests/unit/ui-react/operator-ui-shell.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx`; `npm test` | Guarded the `rules-stats` SSE cache write so malformed or partial payloads that omit `rules` no longer blank the shared React Query rules cache, and added a configuration-workspace regression that proves the saved rules list stays visible after the bad event arrives. |
| P86-T1 Circuit breaker + spillover alerting | done | 2026-04-11 | 2026-04-11 | `src/plugins/logging/{config-resolution,http-delivery,http-delivery-sink,otlp-delivery,otlp-delivery-sink,spillover-operations,transports}.ts`, `config/schema/plugins/logging.schema.json`, `src/ui/react-app/src/lib/sse-bridge.tsx`, `tests/unit/{config/validator,plugins/logging/{http-delivery,otlp-delivery,plugin-config-contract},ui-react/operator-ui-shell}.test.ts{x}` | `npx vitest run tests/unit/plugins/logging/http-delivery.test.ts tests/unit/plugins/logging/otlp-delivery.test.ts tests/unit/plugins/logging/plugin-config-contract.test.ts tests/unit/config/validator.test.ts tests/unit/ui-react/operator-ui-shell.test.tsx`; `npm test` | Added a configurable delivery circuit breaker (default 10 consecutive failures) across the HTTP and OTLP sinks, surfaced breaker state through runtime spillover operations, counted spillover capacity rejections in the dropped-event telemetry, and raised operator toasts when `delivery-health` SSE snapshots showed new spillover rejects. |
| P85-T6 HTTP agent keepAliveTimeout + maxFreeSockets | done | 2026-04-11 | 2026-04-11 | `src/core/proxy.ts`, `tests/unit/core/proxy.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE,COMPLETED_TASKS}.md` | `npx vitest run tests/unit/core/proxy.test.ts tests/integration/proxy.test.ts`; `npm test` | Bounded the reusable upstream HTTP/HTTPS keep-alive pools with a 5s idle timeout and 32 free sockets so rolling upstream deploys retire stale idle connections instead of hanging onto them indefinitely, and added a regression that locks the constructor defaults for both agent types. |
| P85-T5 Pipeline timer/promise leak + rule limits | done | 2026-04-11 | 2026-04-11 | `src/{core/{pipeline,server},config/{loader,schema,validator},admin/{bootstrap,context,routes/sse,services/rules},cli/commands/start}.ts`, `config/{default.yaml,schema/config.schema.json}`, `openapi/admin-api.yaml`, `src/generated/admin-api.ts`, `tests/{fixtures/test-config.yaml,unit/{admin/{admin-api.rules,openapi}.test.ts,cli/start-command.test.ts,config/{loader,validator}.test.ts,core/{hook-timeout,server-config}.test.ts}}`, `README.md`, `docs/{FAILURE_MODES,MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/core/hook-timeout.test.ts tests/unit/core/pipeline.test.ts tests/unit/core/server-config.test.ts tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/unit/admin/admin-api.rules.test.ts tests/unit/admin/openapi.test.ts`; `npx vitest run tests/unit/cli/start-command.test.ts`; `npm run lint`; `npm run build`; `npm test` | Fenced timed-out plugin hooks from mutating the live request context after timeout, threaded a configurable `server.maxRules` limit from config/bootstrap/CLI through admin rule validation, documented `/rules` stats as best-effort live counters, and fixed the SSE route narrowing plus CLI quick-start harness drift surfaced by repo-wide validation. |
| P85-T4 Non-atomic state update + type safety | done | 2026-04-11 | 2026-04-11 | `src/{core/server,admin/{bootstrap,context,routes/sse,services/{events,logging-runtime-responses,rules}},cli/commands/start}.ts`, `tests/{fixtures/operator-ui-browser-harness.ts,integration/admin-api.test.ts,unit/{admin/{admin-api.helpers,admin-api.rules,admin-bootstrap,services/events-metrics}.test.ts,core/server-config.test.ts}}`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/admin/admin-api.rules.test.ts tests/unit/admin/admin-api.events.test.ts tests/unit/admin/admin-bootstrap.test.ts tests/unit/admin/services/events-metrics.service.test.ts tests/unit/admin/services/rules.service.test.ts tests/unit/admin/sse-route.test.ts tests/unit/core/server-config.test.ts`; `npm test` | Replaced the split rule/rule-engine reads with an atomic server snapshot that admin list/SSE consumers can read consistently during live updates, validated logging inspector runtime envelopes before shaping recent/aggregate/clear responses or rule-test inspector data, and wrapped scheduled SSE pump runs in an explicit rejection handler while refreshing the admin test harnesses to the real inspector payload shape. |
| P85-T3 Fix proxy stream error + backpressure | done | 2026-04-11 | 2026-04-11 | `src/core/{body-handling,proxy}.ts`, `tests/unit/core/{body-handling,proxy}.test.ts`, `tests/integration/proxy.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/core/body-handling.test.ts tests/unit/core/proxy.test.ts tests/integration/proxy.test.ts tests/integration/server.test.ts`; `npm test` | Replaced the streamed `pipe(...)` path with explicit lifecycle handling so truncated upstream responses now abort the downstream client instead of hanging, downstream backpressure pauses and resumes upstream reads explicitly, downstream disconnects tear down the upstream promptly, and request-body buffering now drains already-ended requests instead of leaving impossible listeners behind. |
| P85-T2 Fix SSE pump/close race + idle timeout | done | 2026-04-11 | 2026-04-11 | `src/{admin/routes/{index,sse},admin/server,admin/services/sse,config/{loader,schema}.ts,generated/admin-api.ts}`, `config/schema/config.schema.json`, `openapi/admin-api.yaml`, `tests/unit/{admin/{openapi,sse-route,services/sse.service},config/{loader,validator}}.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/admin/services/sse.service.test.ts tests/unit/admin/sse-route.test.ts tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/unit/admin/openapi.test.ts`; `npm test` | Reworked the admin SSE route into a single scheduled pump with idempotent teardown so close races stop arming orphaned timers, wrapped the last unprotected health collector, added a config-backed `admin.http.sse.idleTimeoutMs` override with a 30-minute default plus a 50-stream cap, and locked the behavior with route/service/config/OpenAPI regressions. |
| P85-T1 Fix mutation lock race | done | 2026-04-11 | 2026-04-11 | `src/admin/services/{mutation-queue,plugins,rules}.ts`, `tests/unit/admin/{admin-api.rules,services/{plugin,rules}.service}.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/admin/services/rules.service.test.ts tests/unit/admin/services/plugin.service.test.ts tests/unit/admin/admin-api.rules.test.ts`; `npm run lint`; `npm test` | Replaced the duplicated inline mutation locks with a shared serial mutation queue for admin rule/plugin writes, then added 10-request concurrency regressions at the service and rules-route layers so overlapping creates/config updates keep every write and return unique rule ids. |
| P87-T4 YAML anchor alias DoS | done | 2026-04-11 | 2026-04-11 | `package.json`, `package-lock.json`, `src/{config/loader,admin/openapi}.ts`, `tests/unit/{config/loader,admin/openapi}.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/config/loader.test.ts tests/unit/admin/openapi.test.ts`; `npm run lint`; `npm run build`; `npm test` | Swapped the vulnerable runtime YAML parse sites over to the alias-bounded `yaml` parser with a `maxAliasCount` of 50, added explicit config/OpenAPI parse errors, and locked the mitigation with regressions that reject resource-exhaustion alias payloads during startup/admin schema loading. |
| P94-T1 Patch npm vulnerabilities | done | 2026-04-11 | 2026-04-11 | `package-lock.json`, `tests/unit/packaging/supply-chain-artifacts.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/packaging/supply-chain-artifacts.test.ts tests/unit/rules/matchers.test.ts tests/unit/admin/admin-bootstrap.test.ts tests/unit/ui-react/vite-config.test.ts`; `npm audit`; `npm run build`; `npm test` | Refreshed the committed dependency graph to patched `path-to-regexp`, `vite`, `fastify`, `axios`, `lodash`, and `brace-expansion` resolutions, then added a packaging regression that keeps the audited lockfile entries at or above their fixed versions. |
| P127-T3 Fix mergePluginPayload null initialisation | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/lib/sse-bridge.tsx`, `tests/unit/ui-react/operator-ui-shell.test.tsx`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-ui-shell.test.tsx`; `npm test` | Seeded the logging plugin query cache from the first `delivery-health` SSE payload when no plugin detail response is cached yet, and added a regression that keeps `/plugins/logging` unresolved so the shell/dashboard prove runtime health still hydrates immediately from live SSE traffic. |
| P127-T2 Export LoggingConfig from shared api-types | done | 2026-04-11 | 2026-04-11 | `src/shared/api-types.ts`, `tests/unit/shared/api-types.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/shared/api-types.test.ts`; `npx tsc --noEmit` (cleared the shared `TS2459` missing-export failures so typecheck now advances to the next real `runtime.ts`/`setup-page.tsx`/`dashboard-page.tsx`/`events-page.tsx` backlog); `npm run build` | Re-exported `LoggingConfig` and `CapturedEvent` as type-only shared contract exports, added the missing `ConfigResponse` alias used by setup helpers, and locked the adapter surface with a focused regression test so the UI can keep importing from the shared composition layer without new runtime coupling. |
| P127-T1 Fix QueryOptions return types in api.ts | done | 2026-04-11 | 2026-04-11 | `src/ui/react-app/src/lib/api.ts`, `tests/unit/ui-react/operator-query-options.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/ui-react/operator-query-options.test.ts`; `npx tsc --noEmit` (cleared the `api.ts` `TS2353` and query-helper `TS2769` failures; documented post-`P128-T1` baseline remains elsewhere); `npm run lint`; `npm run build`; `npm test` | Switched all 11 shared React Query helper factories to `UseQueryOptions` with typed query keys so the shell, hooks, and direct route-level `useQuery(...)` consumers regain observer options like `refetchInterval` and `refetchOnWindowFocus` without changing request paths or polling cadence. |
| P128-T1 Normalize TypeScript quality gate + baseline | done | 2026-04-11 | 2026-04-11 | `tsconfig.json`, `src/admin/auth.ts`, `tests/unit/admin/auth.test.ts`, `tests/unit/packaging/typescript-toolchain.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,QUALITY_SLICE_PLAN,UI_BACKEND_ARCHITECTURE}.md` | `npx vitest run tests/unit/admin/auth.test.ts tests/unit/packaging/typescript-toolchain.test.ts`; `npx tsc --noEmit` (874-line meaningful baseline, no `TS17004`/`TS6142` parser noise); `npm run lint`; `npm run build` | Enabled JSX-aware root typechecking for the React UI and tests, captured the real post-normalization type baseline for the remaining slices, and fixed the `PeerCertificate.subject.CN` compatibility regression that was blocking the required build validation. |
| P82-T5 Fix mTLS hardcoded admin role | done | 2026-04-11 | 2026-04-11 | `src/admin/auth.ts`, `tests/fixtures/tls-assets.ts`, `tests/unit/admin/{auth,admin-api.auth}.test.ts`, `tests/integration/admin-api.test.ts`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,UI_BACKEND_ARCHITECTURE,COMPLETED_TASKS}.md` | `npx vitest run tests/unit/admin/auth.test.ts tests/unit/admin/admin-api.auth.test.ts`; `npx vitest run tests/integration/admin-api.test.ts`; `npm test` | Trusted mTLS client certificates now authenticate as `viewer` by default and only elevate to `admin` when the certificate subject explicitly includes `OU=admin`, preserving actor/audit logging and mutating-route enforcement. |
| P82-T4 Supply chain and SBOM documentation | done | 2026-04-10 | 2026-04-10 | `package.json`, `.github/workflows/ci.yml`, `scripts/{generate-sbom,run-npm-audit-report}.ts`, `SECURITY.md`, `sbom/aetheros.cyclonedx.json`, `tests/unit/packaging/supply-chain-artifacts.test.ts`, `README.md`, `docs/{MASTER_PLAN,PROGRESS_TRACKER,SECURITY_HARDENING,UI_BACKEND_ARCHITECTURE,COMPLETED_TASKS}.md`, `.gitignore` | `npm run sbom:generate`; `npm run lint`; `npm run build`; `npm test` | Added a tracked CycloneDX SBOM, CI audit/SBOM reporting, a public security policy, and the dependency update workflow without prematurely turning the current audit backlog into a blocking gate. |

---

## Pending Tasks

### P83 — Documentation Consistency and Staleness Cleanup

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P83-T1 UI_BACKEND_ARCHITECTURE V1 banner and agent prompt update | pending | — | §3 reads as current; agent prompt in §10 references P66/P68 as future |
| P83-T2 Cross-reference numbering deduplication | pending | P83-T1 | §11.3.1 MASTER_PLAN vs §11 architecture doc — same content, two places |
| P83-T3 Stale path and change-log cleanup | pending | P83-T2 | Old `src/ui/operator-ui/` paths; remaining HTML comment change entries in arch doc |

### P84 — Test Coverage Expansion

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P84-T1 Playwright E2E under admin auth | pending | — | All 3 existing tests run unauthenticated |
| P84-T2 Broader route E2E coverage | pending | P84-T1 | Only 3 flows exist; need metrics, channels, events, rules CRUD, recipes, learn |
| P84-T3 Accessibility (WCAG) test foundation | pending | P84-T2 | No `@axe-core/playwright`; no WCAG target documented |

### P88 — React UI Robustness

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P88-T4 SSE buffer cap + React Query retry | pending | P88-T3 | `sse-bridge.tsx:~233` — unbounded buffer OOM; `app.tsx:51` — `retry: 1` too low |

### P94 — Dependency Security Patching

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P94-T2 Add npm audit gate to CI | pending | P94-T1 | `npm audit --audit-level=high` as build step; policy documented in `SECURITY.md` |

### P95 — Code Quality

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P95-T1 Rules engine ReDoS + regex caching | pending | — | `matchers.ts:44` — no `safe-regex2`; no caching (recompiles per request) |
| P95-T2 Codebase `as unknown as T` audit | pending | P85-T4 | 38 occurrences across 13+ files |
| P95-T3 Large file decomposition | pending | P95-T2 | Files >1000 LOC: `setup-page.tsx` (2029), `preflight.ts` (1367), `loader.ts` (717 — growing) |

### P96 — Developer Tooling

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P96-T1 ESLint React hooks + jsx-a11y | pending | P88-T2 | Missing `react-hooks/exhaustive-deps`, `rules-of-hooks`, `jsx-a11y/recommended` |
| P96-T2 CLI structured logging migration | pending | P96-T1 | 100 `console.log/error` calls across 4 CLI files; no `--port` bounds validation |

### P97 — Performance

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P97-T1 Policy resolution caching | pending | P86-T2 | Runs synchronously on every proxied request; no LRU cache |
| P97-T3 Proxy/plugin/rule benchmarking suite | pending | P97-T1 | `benchmarks/` has zero actual benchmarks |

### P98 — API and UI Polish (functional tasks only)

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P98-T3 API error standardization + request ID | pending | — | Inconsistent error shapes; no machine-readable codes; no `requestId` in errors |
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
| P109-T2 CLI TLS verification + URL validation | pending | P109-T1 | `api-client.ts` trusts all certs; no `--target`/`--admin-url` format validation |

### P131 — DX & UX Hardening (Functional)

Functional behavior fixes only — no styling, no skeletons, no CSS mobile polish.

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P131-T1 Config editor inline validation highlights | pending | — | `POST /config/validate` returns field paths; errors only shown as toast; map paths to editor line numbers and show gutter annotations |
| P131-T2 Processing page live preview | pending | — | `processing-page.tsx`: users must click "Preview" manually; backend has `POST /events/privacy-preview`; debounce 300ms on input change |
| P131-T3 Config import diff preview | pending | — | `POST /config/import` applies with no preview; `GET /plugins/logging/config/history/diff` already exists; show diff modal before confirming |
| P131-T4 Rules dedicated navigation route | pending | — | Rules CRUD is inside Configuration tab; verify `/rules` route existence; add to sidebar nav as first-class entry |

### P132 — Enterprise: SSO / Identity Provider Integration

OIDC authorization-code flow for admin UI login and JWT Bearer support for the admin API. Requires `openid-client` dep.

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P132-T1 OIDC provider middleware | pending | — | New `src/admin/oidc-auth.ts`; configurable `admin.oidc` block; authorization-code + PKCE flow; signed session cookie |
| P132-T2 JWT Bearer verification for admin API | pending | P132-T1 | Accept `Authorization: Bearer` alongside `X-API-Key`; verify against OIDC JWKS; 401 on expired/invalid |
| P132-T3 Group-to-role claim mapping | pending | P132-T2 | Configurable claim path → admin/viewer mapping; falls back to viewer |
| P132-T4 Session management | pending | P132-T3 | Access token refresh before expiry; logout invalidation; configurable session max-age |

### P133 — Enterprise: Durable Audit Trail

HMAC-signed append-only JSONL audit log. No new external deps (Node.js `crypto`).

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P133-T1 Append-only HMAC-signed audit log | pending | — | New `src/admin/audit-log.ts`; log every admin mutation with `{ timestamp, actor, action, before, after, sourceIp, hmac }`; configurable file or stdout |
| P133-T2 GET /audit endpoint | pending | P133-T1 | New `src/admin/routes/audit.ts`; paginated with actor/action/since/until/limit filters; viewer-accessible; update OpenAPI |
| P133-T3 SIEM forwarding | pending | P133-T2 | `admin.audit.siem` config: webhook (POST JSONL batch) or syslog (RFC 5424); failures logged but non-blocking |
| P133-T4 Audit Log UI page | pending | P133-T2 | `/audit` route in operator UI; table: timestamp, actor, action, sourceIp; date/actor filter controls; expandable before/after diff rows |

### P134 — Enterprise: API Key Lifecycle Management

Expiry, scopes, rotation, revocation. Backward-compatible: existing config-file keys auto-register as permanent admin-scoped entries.

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P134-T1 Key schema + persistent store | pending | — | New `src/admin/key-store.ts`; schema `{ id, name, keyHash, role, scopes[], expiresAt?, createdAt, lastUsedAt, revokedAt? }`; persisted to configurable JSON file |
| P134-T2 GET/POST/DELETE /admin/keys CRUD | pending | P134-T1 | Create returns plaintext once; list never exposes plaintext; delete = immediate revoke; `manage:keys` scope required; update OpenAPI |
| P134-T3 Key expiry + scope enforcement at auth time | pending | P134-T2 | Check `expiresAt`/`revokedAt` in `src/admin/auth.ts`; 401 with `WWW-Authenticate: API-Key error="expired"`; scope-based route guard; update `lastUsedAt` on auth |
| P134-T4 Key rotation endpoint | pending | P134-T3 | `POST /admin/keys/{id}/rotate`; old key gets grace-period expiry (default 24h); new plaintext returned once; update OpenAPI |
| P134-T5 API Keys management UI | pending | P134-T4 | `/admin/keys` route; table: name/role/scopes/created/expires/last-used/status; Create/Revoke/Rotate actions; plaintext shown once in copy-to-clipboard modal |

### P135 — Enterprise: Fleet Management

CLI-first fleet coordination, then optional hub server. P135-T3 depends on P135-T2 client-side heartbeat.

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P135-T1 Fleet CLI commands | pending | — | New `src/cli/fleet.ts`; `aetheros fleet apply` + `fleet status`; newline-delimited targets file; per-instance status table; partial failure does not abort |
| P135-T2 Instance heartbeat registration | pending | P135-T1 | `admin.hub.url` config; POST heartbeat `{ instanceId, adminUrl, version, startedAt }` to hub on startup and every `heartbeatIntervalMs`; failure is warning-only |
| P135-T3 Hub server + fleet overview UI | pending | P135-T2 | New `src/hub/` module; `GET /hub/instances` + `GET /hub/instances/{id}/health`; `aetheros hub start` CLI; Fleet Overview page in operator UI |
| P135-T4 Fleet-wide config push | pending | P135-T3 | Hub `POST /hub/push-config` fans out to all instances; per-instance result summary; "Push to All" button in Configuration page when hub detected |

### P126 — Actual Bugs and Integration Gaps

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P126-T2 E2E tests for authenticated mutating workflows | pending | — | No test covers full auth mutations or 401 mid-session recovery |

### P127 — UI/Backend Runtime Type Safety

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P127-T5 Fix control.props unknown type in ui.tsx | pending | P127-T4 | `ui.tsx:631` — `control.props` is `unknown` (TS18046); add type assertion or proper discriminated-union narrowing |
| P127-T6 Fix implicit any on output param in runtime.ts | pending | P127-T5 | `runtime.ts:193,199,205` — `output` parameter has implicit `any` type; annotate with correct union type from plugin interface |

### P128 — Slice-by-Slice Quality Audit and Remediation

Every `P128` slice requires both a `Bug review` pass and a `BUG FIX followup` pass before it can be closed.

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P128-T2 Shell/auth/shared UI audit + cleanup | pending | P128-T1 | Current shell/shared hotspots: `components/ui.tsx` (34), `shell.tsx` (4), `components/admin-auth.tsx` (2), `app.tsx` (1); also covers new nav entries added by P131-T4 (rules), P133-T4 (audit), P134-T5 (keys), P135-T3 (fleet), and any OIDC login surface from P132 |
| P128-T3 Overview/monitoring routes audit + cleanup | pending | P128-T2 | Runtime overview cluster: `metrics-page.tsx` (17), `dashboard-page.tsx` (15), `spillover-page.tsx` (14), `delivery-page.tsx` (11); also covers new delivery controls (P130-T5), aggregate events tab (P130-T3), and alert suppression UI (P130-T6) |
| P128-T4 Authoring routes audit + cleanup | pending | P128-T3 | Authoring cluster: `channels-page.tsx` (50), `setup-page.tsx` (46), `outputs-page.tsx` (17), `configuration-page.tsx` (14), `simulator-page.tsx` (3), `processing-page.tsx` (3); also covers global config section (P130-T2), export dropdown (P130-T4), inline validation highlights (P131-T1), live preview (P131-T2), and import diff modal (P131-T3) |
| P128-T5 Discovery/support routes audit + cleanup | pending | P128-T4 | Discovery cluster: `events-page.tsx` (9), `reuse-page.tsx` (2), `learn-page.tsx` (2), `capabilities-page.tsx` (2), `recipes-page.tsx` (1); also covers new plugin management page (P130-T1) and capability toggles (P130-T7) |
| P128-T6 UI React test harness + fixture alignment | pending | P128-T5 | `tests/unit/ui-react/test-helpers.tsx` (11) and `shared-ui-components.test.tsx` (5); also updates test fixtures to cover new pages and components from P130–P135 |
| P128-T7 Residual backend/test cleanup + final zero-drift sweep | pending | P128-T6 | Remaining tail: admin/cli/config/plugin tests plus final repo-wide lint/type closure; also covers all new P130–P135 UI pages in the final zero-drift sweep |

### P129 — Backend and Platform Bug-Bounty Audit and Remediation

Every `P129` slice requires both a `Bug review` pass and a `BUG FIX followup` pass before it can be closed.

| Task | Status | Dep | Notes |
|------|--------|-----|-------|
| P129-T1 Admin auth/control-plane boundary audit + cleanup | pending | P128-T7 | `src/admin/auth.ts` (700 LOC), `rate-limit.ts`, `http-hardening.ts`, `context.ts`, `server.ts`, `bootstrap.ts`; also covers new OIDC middleware (P132) and key expiry/scope enforcement added to auth.ts (P134-T3) |
| P129-T2 Admin routes/services/SSE/config-history audit + cleanup | pending | P129-T1 | `src/admin/routes/*`, `src/admin/services/*`, `config-history.ts`, `lifecycle.ts`, `shutdown.ts`, `openapi.ts`; also covers new audit log routes (P133-T1/T2), API key CRUD routes (P134-T2/T4), and alert mute/threshold endpoints (P130-T6) |
| P129-T3 Core proxy/runtime pipeline audit + cleanup | pending | P129-T2 | `src/core/server.ts` (519), `proxy.ts`, `body-handling.ts`, `context.ts`, `pipeline.ts`, `policy-resolution.ts` — hot request path, error path, and shutdown cleanup |
| P129-T4 Config loader/validator/schema/env audit + cleanup | pending | P129-T3 | `src/config/loader.ts` (717), `validator.ts` (674), diagnostics helpers, schema boundary — coercion/validation/runtime cleanup |
| P129-T5 Config interop/translation audit + cleanup | pending | P129-T4 | `src/config/interop/otel.ts` (850), `fluentbit.ts` (663), native/shared helpers — partner translation drift and duplicate logic |
| P129-T6 Rules engine/policy resolution audit + cleanup | pending | P129-T5 | `src/rules/engine.ts`, `src/rules/matchers.ts`, `src/core/policy-resolution.ts` — matching correctness, hidden coupling, dead branches |
| P129-T7 Plugin registry/shared contract/capability audit + cleanup | pending | P129-T6 | `plugin.interface.ts`, `registry.ts`, `admin-plugin-catalog.ts`, `src/shared/api-types.ts` (635), `src/ui/capabilities.ts` (840) — contract drift and boundary cleanup |
| P129-T8 Logging delivery transport/sink/security audit + cleanup | pending | P129-T7 | `http-delivery-sink.ts` (923), `otlp-delivery-sink.ts` (897), transports/auth/security/sinks — retry/state/runtime coupling cleanup |
| P129-T9 Logging runtime/config/simulation/spillover audit + cleanup | pending | P129-T8 | `preflight.ts` (1367), `simulation.ts` (1317), `config-resolution.ts` (1171), spillover/inspector/processors — highest-complexity logging slice |
| P129-T10 CLI/startup/browser/api-client audit + cleanup | pending | P129-T9 | `src/cli/*`, `browser.ts`, `quick-start.ts`, `api-client.ts` — command flow, startup assumptions, and boundary/runtime cleanup |
| P129-T11 OpenAPI/scripts/deploy/integration/packaging final sweep | pending | P129-T10 | `openapi/admin-api.yaml` (3468), scripts, deploy manifests, integration harnesses, packaging tests — final backend/platform consistency sweep; also covers all new endpoints introduced in P130–P135 |
