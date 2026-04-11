# Aetheros Agent Protocol

> **Read this → `docs/MASTER_PLAN.md` → `docs/PROGRESS_TRACKER.md` before starting any task.**
> **If the selected task is in `P128` or `P129`, or the user asks for lint/type/audit cleanup, also read `docs/QUALITY_SLICE_PLAN.md`.**

---

## What Aetheros is

Drop-in observability sidecar. Node.js HTTP proxy + Fastify admin API (:9090) + React operator UI. UI is complete and manually polished by the product owner — **do not touch UI styling**.

UI stack: React 19 + Vite + shadcn/ui + Tailwind CSS v4 at `src/ui/react-app/`. Backend: `src/admin/`, `src/core/`, `src/plugins/`, `src/config/`, `src/rules/`. OpenAPI contract: `openapi/admin-api.yaml`.

---

## Picking a task

If the user says **"continue"** — pick the highest-priority unblocked task from `docs/PROGRESS_TRACKER.md`.

**Priority (top = do first):**

1. **P82-T4** — SECURITY.md + SBOM + npm audit CI ← ACTIVE
2. **P82-T5** — Fix mTLS hardcoded `role: 'admin'` in `auth.ts:465` — SECURITY, parallel OK
3. **P128-T1** — Normalize root `npx tsc --noEmit` for TSX/JSX + capture baseline in `docs/QUALITY_SLICE_PLAN.md` — COMPILE GATE
4. **P127-T1** — Fix `*QueryOptions()` return type `QueryOptions→UseQueryOptions` in `api.ts:355-449` — COMPILE ERROR
5. **P127-T2** — Re-export `LoggingConfig` from `src/shared/api-types.ts` — COMPILE ERROR, after T1
6. **P94-T1** — `npm audit fix` (`path-to-regexp` HIGH, `vite` HIGH ×3) — parallel OK
7. **P87-T4** — `yaml.load()` + `maxAliasCount: 50` in `loader.ts:54` + `openapi.ts:87` — parallel OK, one-liner
8. **P85-T1** — Fix mutation lock race in `rules.ts:83-96` — CRITICAL DATA CORRUPTION
9. **P85-T2→T6** — SSE/proxy/state/pipeline/keepAlive hardening (sequential T1→T6; T2 also fixes `collectHealthEvents` not in `collectSafely` at `sse.ts:269`)
10. **P127-T3** — Fix `mergePluginPayload` returning undefined instead of seeding from incoming (`sse-bridge.tsx:17-18`)
11. **P127-T4** — Guard `setQueryData(rules)` against missing `payload.rules` (`sse-bridge.tsx:298`)
12. **P86-T1→T5** — Circuit breaker, hot-reload, cred sanitization, sampling, spillover (sequential)
13. **P87-T1→T3** — SSRF, XFF, path traversal (sequential, after P87-T4)
14. **P109-T1** — Numeric range + API key checks — parallel OK
15. **P126-T3** — proxy.target in Setup Basics (UI-only) — parallel OK
16. **P126-T4** — Plugin enable/disable toggle (wire `api.ts` + UI)
17. **P126-T5** — Wire `api.getMetricsTransitions()` in `metrics-page.tsx` (fn exists in `api.ts:238`)
18. **P126-T6** — `upstreamReachable` in HealthResponse (backend + OpenAPI + dashboard)
19. **P130-T1** — Generic Plugin Management page (wire `GET /plugins`; replace hardcoded `getLoggingPlugin()`)
20. **P130-T2** — Global config section in Configuration page (wire `PUT /config`)
21. **P130-T3** — Aggregate Events tab (wire `GET /events/aggregate`)
22. **P130-T4** — Config export dropdown (`GET /config/export/{format}` → file download)
23. **P130-T5** — Delivery runtime action controls (Pause/Resume/Drain buttons)
24. **P130-T6** — Alert suppression actions (new backend endpoints + UI wiring)
25. **P130-T7** — Capability toggles (verify backend support; make rows interactive)
26. **P88-T1→T4** — Error boundaries, fetch timeout, SSE buffer, retry hardening
27. **P131-T1** — Config editor inline validation highlights (map error paths to editor line numbers)
28. **P131-T2** — Processing page live preview (300ms debounced `POST /events/privacy-preview`)
29. **P131-T3** — Config import diff preview modal (diff before confirming import)
30. **P131-T4** — Rules dedicated navigation route (first-class sidebar entry)
31. **P132-T1→T4** — Enterprise SSO / OIDC: middleware, JWT Bearer, role claims, session management (sequential)
32. **P133-T1→T4** — Enterprise audit trail: HMAC log, GET /audit, SIEM forwarding, UI page (sequential)
33. **P134-T1→T5** — Enterprise API key lifecycle: schema, CRUD, expiry/scope auth, rotation, UI (sequential)
34. **P135-T1→T4** — Enterprise fleet management: fleet CLI, heartbeat, hub server, config push (sequential)
35. **P127-T5** — Fix `control.props` unknown type in `ui.tsx:631`
36. **P127-T6** — Fix implicit `any` on `output` param in `runtime.ts:193,199,205`
37. **P128-T2→T7** — Slice-by-slice lint/type/runtime audit + patching — covers original code AND all new P130–P135 UI pages
38. **P129-T1→T11** — Backend/platform bug-bounty audit + patching — covers original code AND all new P130–P135 backend modules
39. **P84-T1→T3** — E2E auth, broader coverage, WCAG
40. **P98-T3** — API error standardization
41. **P107-T1→T2** — Metrics export + config/rule metrics
42. **P83-T1→T3** — Doc staleness cleanup
43. **P95-T1→T3** — ReDoS, type cast audit, large file decomposition
44. **P96-T1→T2** — ESLint hooks + a11y; CLI logging migration
45. **P94-T2** — npm audit CI gate (after P94-T1)
46. **P108-T1** — K8s manifest hardening — parallel OK
47. **P108-T2** — Vite code splitting + Docker multi-stage
48. **P97-T1** — Policy resolution LRU cache
49. **P97-T3** — Benchmarking suite
50. **P109-T2** — CLI TLS + URL validation
51. **P98-T4** — Syntax highlighting in CodeBlock
52. **P126-T2** — E2E authenticated mutations

**Sequential within phases:**
- P85: T1→T2→T3→T4→T5→T6
- P86: T1→T2→T3→T4→T5
- P87: T4 (unblocked) → T1→T2→T3
- P88: T1→T2→T3→T4
- P126: T3→T4→T5→T6→T2
- P127: T1→T2→T3→T4→T5→T6
- P128: T1→T2→T3→T4→T5→T6→T7
- P129: T1→T2→T3→T4→T5→T6→T7→T8→T9→T10→T11
- P130: T1–T5 independent; T6 after T5; T7 independent
- P131: T1–T4 independent of each other
- P132: T1→T2→T3→T4
- P133: T1→T2→T3→T4
- P134: T1→T2→T3→T4→T5
- P135: T1→T2→T3→T4

---

## Executing a task

1. State the task ID + acceptance criteria from `docs/MASTER_PLAN.md`.
2. Confirm dependencies are done.
3. Code + write tests. Tests are mandatory for every code task.
4. Validate per the criteria (run `npm test`, `npm run lint`, `npm run build` as required).
5. **Never mark done without passing validation.**

### Quality slices

1. Stay inside the current slice scope from `docs/QUALITY_SLICE_PLAN.md`.
2. Every `P128` and `P129` slice has two required passes: `Bug review` first, then `BUG FIX followup`.
3. Do the audit pass first: dead code, unused imports, duplicated logic, incomplete paths, runtime risks, backward-compatibility issues, hidden coupling, and style/convention mismatches.
4. Patch only confirmed bugs and safe cleanup. Do not turn a slice into a repo-wide refactor.
5. Use the required response format from `docs/QUALITY_SLICE_PLAN.md`: `Findings`, `Summary`, `Confirmed bugs fixed`, `Safe cleanup applied`.
6. For `P128-T2` to `P128-T6`, focused tests must pass and global lint/type counts must not get worse. Only `P128-T7` can claim the full repo-wide zero-drift sweep.
7. For `P129-T1` to `P129-T10`, focused backend/platform validation must pass and cross-module behavior must not regress. `P129-T11` is the final backend/platform sweep.

---

## After the task

1. Remove the completed task row from `docs/PROGRESS_TRACKER.md`.
2. Update the phase pending count in the dashboard table.
3. Update the header pending total.
4. If a phase is fully done: add a line to `docs/COMPLETED_TASKS.md`.
5. Commit: `agent[iter X]: P85-T1 — Fix mutation lock race`

---

## Hard rules

- **No UI styling.** P98-T1/T2 are superseded. Dark mode, skeletons, aesthetic polish — not for agents.
- **UI changes: match the existing design system exactly.** New pages and components must use existing primitives from `src/ui/react-app/src/components/ui/` (shadcn/ui). Copy layout, spacing, card/table/button patterns from an existing page — never invent new ones. Do not change any color variables, font sizes, border radii, spacing tokens, or visual properties on existing components. Use `npx shadcn add <component>` to add missing shadcn primitives; do not hand-roll styled elements. If a new page needs a pattern that doesn't exist yet, stop and ask the product owner rather than designing a new one.
- **One task at a time.** Complete and validate before moving on.
- **Backend bugs before features.** P85 + P86 are CRITICAL.
- **`npx shadcn add <component>` is pre-approved** for UI component tasks.
- **Do not introduce new deps** without noting why.
