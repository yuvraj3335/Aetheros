# Aetheros Quality Slice Plan

> **Updated:** 2026-04-12
> **Purpose:** Break lint, type, and bug-bounty-style runtime cleanup into small slices instead of repo-wide sweeps.
> **Source of truth:** `docs/MASTER_PLAN.md` + `docs/PROGRESS_TRACKER.md`
> **Execution rule:** One slice at a time. No repo-wide cleanup passes.
> **Current slice:** none — `P128` and `P129` are complete; the active roadmap task is `P97-T1` outside the quality-slice workflow

---

## Why this exists

- Current quality work spans three surfaces: lint, typecheck, and real runtime/flow mismatches.
- Repo-wide cleanup would create noisy diffs, hide root causes, and collide with higher-priority security and reliability tasks.
- Every slice must include both a deep audit pass and the smallest correct patch set for confirmed issues.
- `P128` handles the UI/type-heavy quality recovery; `P129` extends the same workflow across backend, config, delivery, CLI, contracts, packaging, and integration surfaces.

## Mandatory per-slice flow

Every quality slice in `P128` and `P129` has two required parts:

1. `Bug review`
2. `BUG FIX followup`

That requirement applies to every slice in the map below, not just to the phase as a whole.

## Current measured baseline (2026-04-11)

| Command | Current result | Notes |
|---------|----------------|-------|
| `npm run lint` | Passes | Global ESLint baseline is currently clean. Keep it that way during all remaining slices. |
| `npx tsc --noEmit` | Passes | `P128-T7` closed the final repo-wide type backlog on 2026-04-11. Keep the zero-drift baseline clean throughout `P129`. |
| `npm run build` | Passes | `tsconfig.build.json` remains the build-only backend transpile config. Vite still warns about the large operator UI chunk; track that only under `P108-T2`. |

## Slice workflow

1. Take exactly one pending `P128` or `P129` task.
2. Read only the slice files plus immediately coupled dependencies.
3. Run the `Bug review` first and ground every finding in real code paths.
4. Dry-run the main user flows in that slice before patching.
5. Run the `BUG FIX followup` for confirmed bugs, safe cleanup, and minimal supporting tests.
6. Validate the slice before closing it.
7. Update the tracker and slice-plan status only after validation passes.

`P128-T2` to `P128-T7` should normally start after `P127-T1` to `P127-T6`, unless the active task explicitly combines the overlapping files into one bounded patch.

`P129-T1` to `P129-T11` should normally start after `P128-T7` so the UI/type baseline is stabilized before the backend/platform bug-bounty sweep begins.

## Required audit scope

Every slice review should explicitly check:

- dead code
- unused imports or unreachable branches
- duplicated or over-engineered logic
- missing implementations or broken TODO paths
- syntax, type, or runtime failure risks
- backward-compatibility hazards
- module-boundary mismatches
- hidden coupling or contradictory behavior
- code that looks fine statically but is likely to break in real usage
- only issues grounded in the actual code

## Required response format

When a user asks for a quality review or a follow-up bug fix inside a `P128` slice, use this structure:

**Findings**

For each issue:

- Location
- Category
- Problem
- Confidence
- Recommended fix

**Summary**

- Highest-risk issues
- Most unnecessary complexity
- Easiest cleanup wins
- Anything that should be fixed before shipping

**Confirmed bugs fixed**

For each bug:

- Location
- Failure scenario
- Root cause
- Patch
- Why this fix works
- Compatibility notes

**Safe cleanup applied**

- unused imports removed
- dead code removed
- redundant logic simplified
- over-engineered code reduced where safe

If something is suspicious but not proven, label it as a likely issue and do not patch it as fact.

## Validation policy

- `P128-T1` must make `npx tsc --noEmit` meaningful for TSX/JSX files before broader slices start. A non-zero exit is acceptable in this slice only when the remaining output is a documented, sliceable baseline rather than parser/config noise.
- `P128-T2` to `P128-T6` must:
  - run focused tests for the touched flows
  - keep global `npm run lint` and `npx tsc --noEmit` from getting worse
  - drive slice-local files to zero known lint/type errors before marking the slice done
  - run `npm run build` whenever UI runtime code is touched
- `P128-T7` is the only slice that can close the full-program quality gate with repo-wide zero remaining lint/type errors, and it completed that closure on 2026-04-11.
- `P129-T1` to `P129-T10` must:
  - run focused tests for the touched backend/platform surfaces
  - keep the clean global lint/type/build/test baseline from regressing
  - record confirmed versus likely findings clearly
  - prefer bug fixes and real cleanup over tracker-only churn
- `P129-T11` is the backend/platform final sweep and should only close when the remaining contract/script/deploy/integration issues for that wave are resolved or explicitly documented as isolated follow-up work.

## P128 Slice Map

| Task | Slice | Required passes | Primary scope | Current hotspots |
|------|-------|-----------------|---------------|------------------|
| `P128-T1` | Toolchain baseline | `Bug review` + `BUG FIX followup` | Root typecheck config, JSX/TSX coverage, quality-baseline doc | `tsconfig.json`, root JSX/lib coverage, refreshed `npx tsc --noEmit` baseline, `tests/unit/ui-react/*` |
| `P128-T2` | Shell + shared UI | `Bug review` + `BUG FIX followup` | App shell, auth gate, route manifest, shared UI helpers/primitives | `app.tsx`, `shell.tsx`, `components/admin-auth.tsx`, `components/ui.tsx`, `route-manifest.tsx` |
| `P128-T3` | Overview + monitoring routes | `Bug review` + `BUG FIX followup` | Dashboard, metrics, delivery, spillover flows | `dashboard-page.tsx`, `metrics-page.tsx`, `delivery-page.tsx`, `spillover-page.tsx` |
| `P128-T4` | Authoring routes | `Bug review` + `BUG FIX followup` | Setup, configuration, processing, outputs, simulator, channels flows | `setup-page.tsx`, `configuration-page.tsx`, `processing-page.tsx`, `outputs-page.tsx`, `simulator-page.tsx`, `channels-page.tsx` |
| `P128-T5` | Discovery/support routes | `Bug review` + `BUG FIX followup` | Events, recipes, learn, reuse, capabilities flows | `events-page.tsx`, `recipes-page.tsx`, `learn-page.tsx`, `reuse-page.tsx`, `capabilities-page.tsx` |
| `P128-T6` | UI test harness + fixtures | `Bug review` + `BUG FIX followup` | React unit tests, test helpers, fixture/type alignment | `tests/unit/ui-react/*`, shared test helpers, fixture builders |
| `P128-T7` | Residual backend/test cleanup + final sweep | `Bug review` + `BUG FIX followup` | Non-UI stragglers surfaced after UI slices, final repo-wide gate | `tests/unit/admin/*`, `tests/unit/cli/*`, `tests/unit/config/*`, `tests/unit/plugins/*`, any remaining root type/lint failures |

`P128` is complete as of 2026-04-11. `P129-T1` completed on 2026-04-11, `P129-T2` completed on 2026-04-12, `P129-T3` completed on 2026-04-12, `P129-T4` completed on 2026-04-12, `P129-T5` completed on 2026-04-12, `P129-T6` completed on 2026-04-12, `P129-T7` completed on 2026-04-12, `P129-T8` completed on 2026-04-12, `P129-T9` completed on 2026-04-12, `P129-T10` completed on 2026-04-12, and `P129-T11` completed on 2026-04-12, closing the backend/platform quality sweep from the same clean repo-wide lint/type baseline.

## P129 Slice Map

| Task | Slice | Required passes | Primary scope | Current hotspots |
|------|-------|-----------------|---------------|------------------|
| `P129-T1` | Admin auth/control boundary | `Bug review` + `BUG FIX followup` | Auth, rate limiting, HTTP hardening, admin context/server bootstrap | `src/admin/auth.ts` (700), `src/admin/rate-limit.ts`, `tests/unit/admin/auth.test.ts`, `tests/unit/admin/admin-api.auth.test.ts` |
| `P129-T2` | Admin routes/services/SSE | `Bug review` + `BUG FIX followup` | Routes, services, config history, lifecycle, shutdown, OpenAPI bridge | `src/admin/services/*`, `src/admin/routes/*`, `tests/unit/admin/admin-api.control-plane.test.ts` (628), `tests/unit/admin/sse-route.test.ts` |
| `P129-T3` | Core proxy/pipeline | `Bug review` + `BUG FIX followup` | Proxy server, body handling, request context, pipeline, policy resolution | `src/core/server.ts` (519), `src/core/proxy.ts`, `src/core/body-handling.ts`, `tests/unit/core/proxy.test.ts` (416) |
| `P129-T4` | Config load/validate | `Bug review` + `BUG FIX followup` | Loader, validator, schema, diagnostics, env/config boundaries | `src/config/loader.ts` (717), `src/config/validator.ts` (674), `tests/unit/config/validator.test.ts` (1377) |
| `P129-T5` | Config interop | `Bug review` + `BUG FIX followup` | OTel, FluentBit, native/shared translation layers | `src/config/interop/otel.ts` (850), `src/config/interop/fluentbit.ts` (663) |
| `P129-T6` | Rules and policy | `Bug review` + `BUG FIX followup` | Matchers, engine, policy resolution, rule-to-delivery assumptions | `src/rules/engine.ts`, `src/rules/matchers.ts`, `src/core/policy-resolution.ts` |
| `P129-T7` | Contracts and registry | `Bug review` + `BUG FIX followup` | Plugin registry, plugin interface, shared/admin contracts, capability model | `src/shared/api-types.ts` (635), `src/ui/capabilities.ts` (840), `src/plugins/plugin.interface.ts` |
| `P129-T8` | Logging delivery hot path | `Bug review` + `BUG FIX followup` | HTTP/OTLP sinks, transports, auth/security, delivery metrics/thresholds | `src/plugins/logging/http-delivery-sink.ts` (923), `src/plugins/logging/otlp-delivery-sink.ts` (897), `src/plugins/logging/transport-security.ts` (527) |
| `P129-T9` | Logging runtime complexity | `Bug review` + `BUG FIX followup` | Preflight, config resolution, simulation, processors, spillover, inspector, runtime state | `src/plugins/logging/preflight.ts` (1367), `src/plugins/logging/simulation.ts` (1317), `src/plugins/logging/config-resolution.ts` (1171) |
| `P129-T10` | CLI and startup | `Bug review` + `BUG FIX followup` | CLI commands, browser handoff, quick-start, API client | `src/cli/commands/plugins.ts` (469), `tests/unit/cli/plugins-command.test.ts` (500), `tests/unit/cli/start-command.test.ts` (481) |
| `P129-T11` | Platform final sweep | `Bug review` + `BUG FIX followup` | OpenAPI, scripts, deploy manifests, integration and packaging surfaces | `openapi/admin-api.yaml` (3468), `tests/integration/admin-api.test.ts` (2284), `tests/integration/logging-remote.test.ts` (2106) |

## Focused Validation Guide

| Task | Focused validation |
|------|--------------------|
| `P128-T2` | `npx vitest run tests/unit/ui-react/operator-ui-auth.test.tsx tests/unit/ui-react/operator-ui-shell.test.tsx tests/unit/ui-react/shared-ui-components.test.tsx tests/unit/ui-react/shadcn-components.test.tsx` |
| `P128-T3` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-guardrails.test.tsx` |
| `P128-T4` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/setup-progress.test.ts` |
| `P128-T5` | `npx vitest run tests/unit/ui-react/operator-ui-pages.test.tsx tests/unit/ui-react/operator-ui-guardrails.test.tsx` |
| `P128-T6` | `npx vitest run tests/unit/ui-react` |
| `P128-T7` | `npm test` |
| `P129-T1` | `npx vitest run tests/unit/admin/auth.test.ts tests/unit/admin/admin-api.auth.test.ts tests/unit/admin/admin-bootstrap.test.ts tests/integration/admin-api.test.ts` |
| `P129-T2` | `npx vitest run tests/unit/admin/admin-api.control-plane.test.ts tests/unit/admin/admin-api.events.test.ts tests/unit/admin/admin-api.metrics.test.ts tests/unit/admin/admin-api.rules.test.ts tests/unit/admin/sse-route.test.ts tests/unit/admin/services/*.test.ts tests/integration/admin-shutdown.test.ts` |
| `P129-T3` | `npx vitest run tests/unit/core/*.test.ts tests/integration/proxy.test.ts tests/integration/server.test.ts tests/integration/rules-pipeline.test.ts tests/integration/graceful-shutdown.test.ts` |
| `P129-T4` | `npx vitest run tests/unit/config/loader.test.ts tests/unit/config/validator.test.ts tests/integration/config-bootstrap.test.ts` |
| `P129-T5` | `npx vitest run tests/unit/config/interop.test.ts` |
| `P129-T6` | `npx vitest run tests/unit/rules/*.test.ts tests/integration/rules-pipeline.test.ts` |
| `P129-T7` | `npx vitest run tests/unit/plugins/registry.test.ts tests/unit/shared/api-types.test.ts tests/unit/admin/admin-api.capabilities.test.ts` |
| `P129-T8` | `npx vitest run tests/unit/plugins/logging/http-delivery.test.ts tests/unit/plugins/logging/otlp-delivery.test.ts tests/unit/plugins/logging/sinks.test.ts tests/unit/plugins/logging/transports.test.ts tests/unit/plugins/logging/transport-security.test.ts tests/unit/plugins/logging/delivery-thresholds.test.ts tests/unit/plugins/logging/delivery-metrics.test.ts` |
| `P129-T9` | `npx vitest run tests/unit/plugins/logging/preflight.test.ts tests/unit/plugins/logging/plugin-lifecycle.test.ts tests/unit/plugins/logging/plugin-delivery-runtime.test.ts tests/unit/plugins/logging/plugin-config-contract.test.ts tests/unit/plugins/logging/plugin-simulation-privacy.test.ts tests/unit/plugins/logging/processors.test.ts tests/unit/plugins/logging/routing.test.ts tests/unit/plugins/logging/event-inspector.test.ts tests/unit/plugins/logging/delivery-spillover.test.ts tests/unit/plugins/logging/masking.test.ts` |
| `P129-T10` | `npx vitest run tests/unit/cli/*.test.ts` |
| `P129-T11` | `npm test` |
