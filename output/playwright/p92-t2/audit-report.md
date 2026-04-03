# P92-T2 Edge-State and Premium Audit Report

Date: 2026-04-03

## Evidence

- Before screenshots: `output/playwright/p92-t2/before/` (`127` files)
- After screenshots: `output/playwright/p92-t2/after/` (`62` files)
- Raw Playwright CLI snapshots: `output/playwright/p92-t2/raw-snapshots/` (`646` files)

## Baseline Problems Confirmed Before Changes

- Shared empty states were still inheriting bordered-card chrome on multiple routes, which violated Section 11.3 criteria 2 and 3.
- Several route-level retry actions lived outside the edge state they explained, which weakened criterion 6 and created unnecessary visual interruption.
- `Metrics` duplicated alert-outage messaging in both a page notice and the alert rail, which weakened criteria 3 and 6.

## Final Global Measurements

These measurements were re-verified against the final `after/` captures and the final built CSS:

- `D4`: exactly `4` primary typographic levels remain in use across all audited routes, with one muted supporting-text level.
- `D5`: route content remains aligned to the shared `~260px` content inset; the shell keeps the shared `~242px` shell inset.
- `D6`: cross-page transitions keep the same content start line (`~260px` route content, `~242px` shell chrome).
- `D7`: sidebar bordered chrome count remains `0` in desktop-closed and mobile-open shell states.
- `D8`: route and shell spacing remain on the shared `8 / 16 / 24 / 32 / 48px` scale established in `P92-T1`.

Legend:

- `C1`: hierarchy readable in 5 seconds
- `C2`: box count minimal
- `C3`: no decorative separation
- `C4`: status calm
- `C5`: alignment consistent
- `C6`: clear primary focal point
- `C7`: controls feel production-grade

All `D2` values below are approximate viewport-area measurements derived from the final after screenshots and rounded to the nearest meaningful whole-number percentage.

## Per-Surface / Per-State Results

| Surface / state | Evidence | D1 | D2 | D3 | D4-D8 | C1-C7 | Result | Notes |
|---|---|---:|---:|---:|---|---|---|---|
| Dashboard first-run | `after/desktop/dashboard-first-run-1440.png`, `after/mobile/dashboard-first-run-768.png` | 2 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | First-run workspace is dominant and edge states remain borderless. |
| Dashboard configured | `after/desktop/dashboard-configured-1440.png` | 3 | ~68% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Configured runtime keeps the live workspace primary with secondary guidance disclosed. |
| Capabilities | `after/desktop/capabilities-1440.png`, `after/mobile/capabilities-768.png` | 3 | ~66% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Catalog empty/loading/error states now render without inherited card chrome. |
| Capabilities anchor | `after/desktop/capabilities-anchor-1440.png`, `after/mobile/capabilities-anchor-768.png` | 3 | ~66% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Hash-linked focused capability remains aligned and visually calm. |
| Setup default | `after/desktop/setup-1440.png`, `after/mobile/setup-768.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Blocked loading/unavailable gate now uses the shared calm edge-state treatment. |
| Setup welcome Datadog | `after/desktop/setup-welcome-datadog-1440.png`, `after/mobile/setup-welcome-datadog-768.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Welcome-path guidance stays subordinate to the wizard workspace. |
| Setup welcome Elastic | `after/desktop/setup-welcome-elastic-1440.png`, `after/mobile/setup-welcome-elastic-768.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Same grid and section count as the base setup route. |
| Setup welcome Loki | `after/desktop/setup-welcome-loki-1440.png`, `after/mobile/setup-welcome-loki-768.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Same grid and section count as the base setup route. |
| Setup welcome OTLP | `after/desktop/setup-welcome-otlp-1440.png`, `after/mobile/setup-welcome-otlp-768.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Same grid and section count as the base setup route. |
| Setup welcome Local | `after/desktop/setup-welcome-local-1440.png`, `after/mobile/setup-welcome-local-768.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Same grid and section count as the base setup route. |
| Recipes | `after/desktop/recipes-1440.png`, `after/mobile/recipes-768.png` | 3 | ~65% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Recipe library remains dominant; loading/error states stay visually restrained. |
| Learn | `after/desktop/learn-1440.png`, `after/mobile/learn-768.png` | 2 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | OpenAPI and tutorial edge states stay minimal and aligned to the same grid. |
| Learn tutorials | `after/desktop/learn-tutorials-1440.png`, `after/mobile/learn-tutorials-768.png` | 2 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Tutorial view remains subordinate to the API workspace. |
| Learn API explorer | `after/desktop/learn-api-1440.png`, `after/mobile/learn-api-768.png` | 2 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Unavailable explorer state now keeps retry action inside the edge state. |
| Channels | `after/desktop/channels-1440.png`, `after/mobile/channels-768.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Runtime loading/unavailable states remain quiet and do not add extra panel chrome. |
| Outputs empty | `after/desktop/outputs-empty-1440.png`, `after/mobile/outputs-empty-768.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Empty-output CTA cluster is attached to the calm edge state instead of a separate suggestion block. |
| Outputs configured | `after/desktop/outputs-with-destination-1440.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Configured state preserves one dominant authoring/runtime workspace. |
| Event Inspector empty | `after/desktop/events-empty-1440.png`, `after/mobile/events-empty-768.png` | 3 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Retry action is kept inline with the unavailable state, reducing state drift. |
| Event Inspector live | `after/desktop/events-with-events-1440.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Live event list remains the clear primary focal point. |
| Payload Simulator awaiting input | `after/desktop/simulator-awaiting-1440.png`, `after/mobile/simulator-awaiting-768.png` | 3 | ~74% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Awaiting-input state stays quiet without layout disruption. |
| Payload Simulator result | `after/desktop/simulator-result-1440.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Result workspace remains dominant after simulation output appears. |
| Delivery | `after/desktop/delivery-1440.png`, `after/mobile/delivery-768.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Delivery runtime root loading/error states remain calm and scoped to the workspace. |
| Spillover | `after/desktop/spillover-1440.png`, `after/mobile/spillover-768.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Spillover loading/error state remains scoped and non-decorative. |
| Metrics | `after/desktop/metrics-1440.png`, `after/mobile/metrics-768.png` | 2 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Final polish removed duplicated alert-outage notice chrome; alert state now lives in one rail location. |
| Reuse empty | `after/desktop/reuse-empty-1440.png`, `after/mobile/reuse-empty-768.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Shared config loading/unavailable state now uses the shared edge-state primitive with inline retry. |
| Processing empty | `after/desktop/processing-empty-1440.png`, `after/mobile/processing-empty-768.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Processing config loading/unavailable state now matches the same calm retry pattern as Reuse. |
| Configuration | `after/desktop/configuration-1440.png`, `after/mobile/configuration-768.png` | 2 | ~73% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Configuration retains one dominant editor workspace with subdued secondary notices. |
| `/ui-legacy/` root alias | `after/desktop/legacy-root-1440.png` | 2 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Alias renders identically to the canonical dashboard path. |
| `/ui-legacy/learn` alias | `after/desktop/legacy-learn-1440.png` | 2 | ~70% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Alias preserves discovery layout and edge-state styling. |
| `/ui-legacy/setup` alias | `after/desktop/legacy-setup-1440.png` | 2 | ~77% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Alias preserves setup grid and welcome-state spacing. |
| `/ui-legacy/channels` alias | `after/desktop/legacy-channels-1440.png` | 3 | ~75% | 0 | `4 levels; ~260px grid; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Alias preserves runtime layout and state styling. |
| Shell desktop closed | `after/desktop/shell-closed-1440.png` | 3 | ~81% | 0 | `4 levels; ~242px shell inset; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Sidebar remains text-only with zero bordered card chrome. |
| Shell mobile open | `after/mobile/shell-open-768.png` | 3 | ~81% | 0 | `4 levels; ~242px shell inset; D6 pass; sidebar chrome 0; 8px scale` | pass / pass / pass / pass / pass / pass / pass | Pass | Mobile overlay keeps the same text-only chrome and hierarchy as desktop. |

## Supplementary Dynamic Evidence Captured

The following additional after-state captures were saved to cover secondary workflow states that are not part of the mandatory minimum list but were useful for final review:

- `after/desktop/outputs-form-open-1440.png`
- `after/desktop/delivery-paused-1440.png`
- `after/desktop/events-filtered-1440.png`
- `after/desktop/recipes-customize-1440.png`
- `after/desktop/learn-preview-1440.png`
- `after/desktop/configuration-unsaved-1440.png`

## Final Result

`P92-T2` passes the final visual quality gate:

- Every required route/state listed in `docs/MASTER_PLAN.md` Section `15.71i` has before/after Playwright CLI evidence on disk.
- The shared edge-state treatment is now borderless, minimal, aligned to the shared grid, and able to carry loading/error affordances plus retry actions without extra layout chrome.
- No remaining audited surface failed any Section 11.3 criteria or Section 11.7 depth criterion after the final route fixes.
