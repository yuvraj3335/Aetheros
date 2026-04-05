# P119-T2 Certification Report

Date: 2026-04-05
Task: `P119-T2 - Route-by-route certification and tracker close-out`
Evidence root: `output/playwright/p119-t2/`

## Scope and State Coverage

This certification pass covers all 15 operator routes at `1440x1600` and `430x1200`, plus the major multi-state surfaces called out in the Recovery II tasks:

- Dashboard: `dashboard-first-run`, `dashboard-configured-no-traffic`, `dashboard-live`
- Setup: `setup-authoring`, `setup-review`
- Outputs: `outputs-empty`, `outputs-draft`, `outputs-configured`
- Simulator: `simulator-empty`, `simulator-result`
- Shared shell: `mobile-drawer-dashboard`

## Shared Shell Certification

- R1: pass. Desktop primary navigation remains at `9` destinations.
- R2: pass. Desktop shell chrome remains `40px` on non-contextual routes and `90px` on contextual routes, both within the `<=96px` budget.
- R7: pass. The mobile drawer remains one-screen scannable; `scrollHeight === clientHeight === 1200` in `notes/final-route-metrics.json`.

Evidence:

- `desktop/dashboard-live.png`
- `mobile/mobile-drawer-dashboard.png`
- `notes/final-route-metrics.json`

## Route-by-Route Certification

| Route | Evidence | Certification |
| --- | --- | --- |
| Dashboard | `desktop/dashboard-first-run.png`, `desktop/dashboard-configured-no-traffic.png`, `desktop/dashboard-live.png`, mobile equivalents | Pass. R4 and R8 hold across all three states: first-run keeps one dominant `Open Setup` CTA, configured/no-traffic keeps one dominant `Open Live events` CTA, and live traffic keeps one primary evidence block plus one dominant `Open Live events` action. The live viewport stays within the `<=4` above-fold module budget and keeps raw JSON behind disclosure. |
| Capabilities | `desktop/capabilities.png`, `mobile/capabilities.png` | Pass. The route remains a category-led catalog with one selected-area workspace, no detached rail, and no documentation-table regression. The desktop route stays full-width (`dominantWorkspaceRatio: 1.0`) and the top viewport keeps the header, catalog workflow frame, category navigator, and selected-area workspace within the four-module budget. |
| Setup | `desktop/setup-authoring.png`, `desktop/setup-review.png`, mobile equivalents | Pass. Authoring remains a single dominant column and review still leads with summary, readiness, and change framing before any raw config evidence. The review state preserves one dominant `Apply Setup` CTA and zero raw code blocks above the fold. |
| Recipes | `desktop/recipes.png`, `mobile/recipes.png` | Pass. The route remains one connected compare/select/review/apply studio with a single dominant apply action, summary before generated JSON, and no duplicate review summary blocks. The top viewport still reads as four modules: header, collection library, shortlist workspace, and selected review workspace. |
| Learn | `desktop/learn.png`, `mobile/learn.png` | Pass. The page stays question-first, with one subordinate live API workspace rather than competing primaries. The mobile and desktop views preserve the one-desk mental model and avoid the old multi-tool documentation-table composition. |
| Channels | `desktop/channels.png`, `mobile/channels.png` | Pass. The route keeps the row-first policy comparison spine with no detached support rail and no equal-weight mirrored slabs. R3 stays compliant through the full-width main workspace model introduced in P115. |
| Outputs | `desktop/outputs-empty.png`, `desktop/outputs-draft.png`, `desktop/outputs-configured.png`, mobile equivalents | Pass. R8 holds in all three major states: `Add first destination` in empty, `Apply destination` in draft, `Add destination` in configured. The route keeps the `100%` main-workspace model with no detached rail and no duplicated summary framing. |
| Events | `desktop/events.png`, `mobile/events.png` | Pass. The route remains evidence-first: one dense table plus one selected-payload review surface, with search/filters/signal slices subordinate to the main evidence story. The row-first operations composition and support lane proportions from P115 remain intact. |
| Simulator | `desktop/simulator-empty.png`, `desktop/simulator-result.png`, `mobile/simulator-empty.png`, `mobile/simulator-result.png` | Pass. Empty state keeps the guided-run framing subordinate to the main workspace, and the result state still follows summary -> run facts -> evidence. The active result tab is visible only after the summary/facts framing, so the route remains compliant with R6. |
| Delivery | `desktop/delivery.png`, `mobile/delivery.png` | Pass. The route keeps the dense row-first delivery posture table with connected channel/action support, not detached slabs. The P115 main/rail ratio (`75.0% / 23.2%`) remains visually intact in the final certification artifacts. |
| Spillover | `desktop/spillover.png`, `mobile/spillover.png` | Pass. The backlog-recovery surface remains a dense operations workspace with row-first posture and a subordinate recovery lane. The P115 main/rail ratio (`76.4% / 21.7%`) remains visually intact in the final certification artifacts. |
| Metrics | `desktop/metrics.png`, `mobile/metrics.png` | Pass. The page remains a compact evidence-first telemetry route rather than a stacked dashboard. The P115 main/rail ratio (`76.4% / 21.7%`) remains visually intact in the final certification artifacts. |
| Reuse | `desktop/reuse.png`, `mobile/reuse.png` | Pass. The route stays library-first by default, with heavy edit/review panes hidden until activation. Desktop remains full-width (`dominantWorkspaceRatio: 1.0`) and no duplicate summary framing or code-first review blocks reappear. |
| Processing | `desktop/processing.png`, `mobile/processing.png` | Pass. The page preserves the same library-first default-state model as Reuse, keeping editing and privacy preview subordinate until explicitly opened. Desktop remains full-width (`dominantWorkspaceRatio: 1.0`). |
| Configuration | `desktop/configuration.png`, `mobile/configuration.png` | Pass. This route remains the strongest review-first surface in the product: the editor stays above the fold, the decision rail stays connected, duplicate summary blocks remain at zero, and raw JSON remains below the summary frame. Desktop R3 remains compliant at `904px / 1152px = 78.5%` main with `224px / 1152px = 19.4%` support rail. |

## Recovery II Problem Checklist

Section 9.2 of the recovery audit is resolved in the final UI:

1. Navigation is now short, grouped, and one-glance scannable.
2. Heavy box accumulation does not reappear; whitespace and dividers do the structural work.
3. Typography stays deliberate and role-based across overview, runtime, authoring, and review routes.
4. Left-edge alignment and connected support rails hold across the full route set.
5. Density is now route-specific instead of simultaneously empty and crowded.
6. Capabilities and Recipes read as product surfaces, not documentation tables.
7. Setup remains a premium guided workflow with a review-first approval stage.
8. Configuration/review surfaces keep summary and decision support ahead of raw code.

## Conclusion

`P119-T2` passes the final UI certification gate. The evidence in `output/playwright/p119-t2/` shows every route and every major state covered by the Recovery II program meeting the corrected R1-R8 floor while preserving all existing routes, features, API integrations, SSE updates, and admin-auth behavior.
