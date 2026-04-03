# Enterprise UI Recovery Audit

> **Date:** 2026-04-03
> **Scope:** Full operator UI audit across all reachable routes and major states
> **Evidence:** `output/playwright/ui-recovery-audit-2026-04-03/`
> **Related planning phases:** `P99` complete, `P100–P106` newly seeded

---

## 1. Executive Verdict

The current UI is **functionally useful but not enterprise-grade**.

The earlier redesign and layout passes improved the product from its original state, but they did **not** solve the structural problems that make the product still feel:

- boxy
- visually weak
- text-heavy
- spatially confusing
- inconsistent in hierarchy
- inconsistent in alignment
- difficult to scan
- closer to an internal tool than a premium observability product

The failure is **systemic**, not isolated to one or two pages. The product still relies too heavily on generic section shells, weak typography, inconsistent grid discipline, overexposed secondary content, and navigation labels that do not create a strong mental model.

This audit concludes that the existing `P93` scope is **under-sized** for the actual remaining UI work. A broader recovery programme is required before `P81` browser-auth integration.

---

## 2. Evidence Set

All screenshots and text snapshots for this audit live under:

- `output/playwright/ui-recovery-audit-2026-04-03/`
- `output/playwright/ui-recovery-audit-2026-04-03/text/`

Desktop evidence was captured for these states:

- Dashboard first-run, configured, with traffic
- Capabilities
- Setup default, partner welcome, review
- Recipes
- Learn
- Channels
- Outputs empty, draft, populated
- Event Inspector empty, with traffic
- Payload Simulator empty, with result
- Delivery
- Spillover
- Metrics
- Reuse
- Processing
- Configuration

Mobile evidence was captured for the global shell plus the major top-level routes to confirm that the weak hierarchy and navigation issues persist in the constrained layout.

---

## 3. Blunt Diagnosis

### 3.1 Navigation and IA are still weak

- The sidebar is still too long, too flat, and too jargon-heavy.
- The groups do not create a strong workflow model.
- Important user journeys are still buried among equal-weight destinations.
- Mobile makes the problem worse because the sidebar becomes a long, crowded drawer with weak emphasis.

### 3.2 The product is still over-framed

- Too many pages still rely on large rectangular containers to do basic composition work.
- Secondary information is often given full section treatment instead of being subordinate.
- Several routes still read as "stack of boxes" instead of one designed workspace plus supporting context.

### 3.3 Typography is not premium enough

- The current type system is too timid and too uniform.
- Body copy, metadata, labels, counters, helper text, and section headings often sit too close in visual weight.
- Long text-heavy routes like Capabilities, Recipes, Learn, and Configuration become tiring because the hierarchy does not do enough work.

### 3.4 Alignment discipline is still inconsistent

- Right-rail summaries and contextual actions frequently feel detached from the main workspace.
- Dense screens do not sit on a strict optical grid.
- Repeated list rows and metadata clusters often drift in alignment instead of feeling locked to a system.

### 3.5 Density control is poor

- Some pages are too empty in the main workspace.
- Other pages cram large bodies of text and metadata into enclosed regions.
- The result is a product that feels both bloated and unfinished.

### 3.6 The weakest routes are still weak for structural reasons

- **Capabilities** still behaves like a documentation inventory rather than a product surface.
- **Recipes** still behaves like a long list rather than a designed comparison and selection experience.
- **Setup** still feels under-designed and overly exposed.
- **Config/review surfaces** still rely too heavily on raw code/config blocks without enough decision-support framing.

---

## 4. Route-by-Route Audit

Severity scale:

- `Critical`: harms first impression or core workflow clarity immediately
- `High`: materially weakens enterprise quality or scanability
- `Medium`: not the worst offender, but still below the target bar

| Route / State | Evidence | What is wrong | Why it is wrong | Severity | Recommended fix |
|---|---|---|---|---|---|
| Global shell, desktop | `output/playwright/ui-recovery-audit-2026-04-03/dashboard-configured.png` | Sidebar remains overlong, weakly grouped, and jargon-heavy. Topbar still adds low-value chrome. | The shell should create confidence and orientation; today it adds cognitive load and dilutes hierarchy. | Critical | Rebuild shell IA and chrome: stronger grouping, clearer destination names, tighter visual rhythm, fewer competing utility elements. |
| Global shell, mobile drawer | `output/playwright/ui-recovery-audit-2026-04-03/dashboard-mobile-sidebar-open.png` | Mobile navigation becomes a long crowded drawer with weak scanning cues and poor priority. | If the nav collapses into a long undifferentiated list on mobile, the IA is not strong enough. | High | Redesign mobile nav hierarchy and spacing together with the desktop shell, not as a responsive afterthought. |
| Dashboard, first-run | `output/playwright/ui-recovery-audit-2026-04-03/dashboard-first-run.png` | The page still presents too many equal-weight ideas: getting started, partner shortcuts, preview, next steps, delivery path links. | First-run should tell one story. Right now it asks the user to parse the product before they trust it. | Critical | Rebuild the dashboard around one dominant first action, one supporting preview, and one quiet secondary guidance zone. |
| Dashboard, configured | `output/playwright/ui-recovery-audit-2026-04-03/dashboard-configured.png` | Large surfaces still compete for attention, and the page does not feel like a crisp operational summary. | A dashboard should let operators read system posture quickly; this one still feels like stacked content modules. | High | Redesign the dashboard template around one primary runtime workspace with compressed secondary modules and sharper KPI hierarchy. |
| Dashboard, with traffic | `output/playwright/ui-recovery-audit-2026-04-03/dashboard-with-traffic.png` | Code/log preview dominates without enough supporting framing; supporting sections still feel bolted underneath. | The route has useful information, but not enough compositional control to feel premium. | High | Introduce a clearer runtime-summary + evidence pattern so the preview feels intentional rather than dumped into the page. |
| Capabilities | `output/playwright/ui-recovery-audit-2026-04-03/capabilities.png` | Reads like a documentation table: too text-heavy, weak row rhythm, weak grouping, detached actions. | A catalog page should reward scanning; this one asks for too much reading and too little pattern recognition. | Critical | Rebuild as an opinionated catalog surface with stronger category architecture, row composition, and summary-to-detail hierarchy. |
| Setup, default | `output/playwright/ui-recovery-audit-2026-04-03/setup.png` | The main form area feels empty while the whole page still feels over-framed. The right rail helps, but the core composition is weak. | Guided setup should feel premium and intentional, not like a partially styled internal wizard. | Critical | Redesign the setup template around a single guided authoring column with better step framing, tighter narrative, and less exposed empty canvas. |
| Setup, partner welcome | `output/playwright/ui-recovery-audit-2026-04-03/setup-welcome-datadog.png` | Preset context exists, but the central composition is still generic and under-designed. | The most important onboarding flow should feel like a polished product moment, not a form plus helpers. | High | Create a partner-aware setup hero and clearer preset context that materially changes the feel of the page. |
| Setup, review | `output/playwright/ui-recovery-audit-2026-04-03/setup-review-datadog.png` | JSON/YAML review dominates the experience without enough decision support, summary framing, or confidence cues. | Review-before-apply is critical to trust; raw config blocks alone do not create a premium approval experience. | Critical | Introduce a dedicated review surface pattern with summary, risk/context framing, code treatment, and clear apply semantics. |
| Recipes | `output/playwright/ui-recovery-audit-2026-04-03/recipes.png` | Long repeated rows with repetitive preview/apply controls; weak comparison rhythm; feels like a list, not a product page. | Recipes should help users compare and choose quickly; current structure creates fatigue. | Critical | Redesign around stronger comparison, categorisation, and preview architecture with clearer primary and secondary actions. |
| Learn | `output/playwright/ui-recovery-audit-2026-04-03/learn.png` | Still tries to do too many jobs at once: guidance, links, tutorials, API explorer, support metadata. | A page with multiple primary jobs cannot feel calm or legible. | High | Give Learn a single purpose, compress supporting content, and treat API exploration as a focused workspace or move non-core content elsewhere. |
| Channels | `output/playwright/ui-recovery-audit-2026-04-03/channels.png` | Better than the weakest pages, but still relies on broad section shells and passive hierarchy. | Runtime truth surfaces need sharper scanability and less generic framing. | Medium | Tighten row architecture, data emphasis, and section rhythm so state comparison feels operational rather than editorial. |
| Outputs, empty | `output/playwright/ui-recovery-audit-2026-04-03/outputs-empty.png` | Empty-state structure still feels like generic product chrome rather than a strong authoring invitation. | Output creation is a core workflow and should feel decisive, not padded. | High | Redesign empty authoring states around one obvious action path and one quiet context band. |
| Outputs, draft authoring | `output/playwright/ui-recovery-audit-2026-04-03/outputs-draft-http.png` | The authoring, current-state, and preview surfaces compete. The page still feels card-driven. | Too many major regions fight for attention in a workflow that should prioritize drafting. | Critical | Rebuild Outputs around a dominant editor, a compressed current-state summary, and a purpose-built preview rail. |
| Outputs, populated | `output/playwright/ui-recovery-audit-2026-04-03/outputs-populated.png` | Destination truth and authoring controls do not resolve into one strong story. | Operators should quickly understand current delivery state and what they can change next. | High | Redesign the populated state separately from the empty/draft state instead of forcing one layout to do all jobs. |
| Event Inspector, empty | `output/playwright/ui-recovery-audit-2026-04-03/events-empty.png` | Empty-state messaging is functional but still visually generic, with too much surrounding structure. | The route should calmly teach the user what to do next, not feel like a blank tool shell. | Medium | Use a calmer empty evidence-surface template with stronger next-step guidance. |
| Event Inspector, with traffic | `output/playwright/ui-recovery-audit-2026-04-03/events-with-traffic.png` | Useful, but still over-sectioned: events, filters, slices, paths, stats all compete in separate blocks. | Dense data pages need tighter compositional hierarchy than stacked sections. | High | Consolidate the evidence surface, compress secondary analytics, and redesign dense operational rows for scan-first behavior. |
| Payload Simulator, empty | `output/playwright/ui-recovery-audit-2026-04-03/simulator-empty.png` | Functional but generic; the page still depends on broad containers and inert spacing. | A simulation tool should feel deliberate and trustworthy, not like a placeholder form. | Medium | Introduce a purpose-built simulation template with stronger input/result relationship and calmer empty-state framing. |
| Payload Simulator, result | `output/playwright/ui-recovery-audit-2026-04-03/simulator-result.png` | Result view still feels like stacked framed regions rather than a designed compare-and-evaluate surface. | The page should support confidence and comparison, not just dump inputs and outputs. | High | Redesign around an input/result review pattern with stronger evidence framing and decision hierarchy. |
| Delivery | `output/playwright/ui-recovery-audit-2026-04-03/delivery.png` | Operational data is present, but the page still feels visually passive and over-sectioned. | Delivery posture should read fast; current composition is competent but not premium. | Medium | Tighten row hierarchy, secondary guidance placement, and operational summary framing. |
| Spillover | `output/playwright/ui-recovery-audit-2026-04-03/spillover.png` | Recovery controls and status still feel isolated inside generic product framing. | This route should feel like a controlled operations console. | Medium | Rework into a denser operational template with clearer action posture and reduced container weight. |
| Metrics | `output/playwright/ui-recovery-audit-2026-04-03/metrics.png` | Information is rich, but visual hierarchy is still too flat across stats, charts/tables, and guidance. | Metrics pages need disciplined focal hierarchy to avoid looking like a report page. | High | Redesign metrics composition around one primary telemetry surface, compressed KPI framing, and secondary explainers behind disclosure. |
| Reuse / Templates | `output/playwright/ui-recovery-audit-2026-04-03/reuse.png` | Useful authoring surface, but still too box-led and text-heavy for a reusable-asset library. | Libraries need better scan rhythm and lighter control framing. | Medium | Rebuild into a template-library pattern with stronger list rows, quieter forms, and clearer item focus states. |
| Processing / Transforms | `output/playwright/ui-recovery-audit-2026-04-03/processing.png` | Library, editor, and preview still read as parallel framed zones instead of one dominant workflow. | Complex authoring routes need one obvious primary workspace. | High | Redesign around one active draft workspace with subordinate preview and inventory structures. |
| Configuration | `output/playwright/ui-recovery-audit-2026-04-03/configuration.png` | Too many powerful tools share the same visual weight: editor, validation, import/export, history, review. | The route is functionally strong but visually bureaucratic. | Critical | Rebuild as a premium config-review surface with a dominant editor, compressed controls, and a first-class review/apply model. |

---

## 5. Systemic Remediation Themes

### 5.1 Navigation and mental model recovery

- Rebuild sidebar grouping around user jobs, not internal taxonomy.
- Make destination names self-explanatory without product knowledge.
- Surface the setup-to-verification journey more clearly in the shell and on-page handoffs.

### 5.2 Typography and scanning recovery

- Replace the current type stack with a more polished enterprise-grade family.
- Define a stricter title / section / body / metadata / code hierarchy.
- Tighten dense operational text and reduce same-weight text clusters.

### 5.3 Layout and template recovery

- Stop using generic bordered boxes as the default structuring device.
- Define explicit templates for dashboard, runtime operations, catalog/discovery, guided setup, authoring, and config review.
- Use whitespace, type, and rhythm as primary structure.

### 5.4 Dense-surface composition recovery

- Event Inspector, Metrics, Channels, Delivery, Spillover, and Configuration need dense-data patterns, not stacked content blocks.
- Rows, controls, counters, and evidence surfaces must feel designed as one system.

### 5.5 Trust and review-surface recovery

- Setup review, Outputs preview, Simulator results, and Configuration review need stronger decision-support framing.
- Raw config/code should be treated as evidence inside a review system, not as the whole design.

---

## 6. Recovery Workstreams

The new implementation programme is:

| Phase | Objective | Scope | Primary files likely affected | Visual goal |
|---|---|---|---|---|
| `P100` | Shell navigation and route architecture recovery | Sidebar grouping, labels, shell chrome, route handoffs | `src/ui/react-app/src/{shell.tsx,app.tsx}` and shared shell/header components | A calmer, clearer shell that creates orientation instead of noise |
| `P101` | Typography, density, and alignment system recovery | Font stack, type ramp, metadata rules, dense operational text, cross-page grid | `src/ui/react-app/src/{styles.css,components/ui.tsx}` and page typography primitives | Stronger hierarchy, better readability, premium text rhythm |
| `P102` | Container reduction and page-template recovery | Page shell rules, container usage, whitespace model, canonical templates | Shared layout components, route wrappers, CSS tokens | Fewer bulky boxes, cleaner composition, stronger focal control |
| `P103` | Dashboard and runtime surface recovery | Dashboard, Channels, Events, Delivery, Spillover, Metrics, Simulator | Runtime route components and shared data-display primitives | Operational surfaces that scan quickly and feel enterprise-grade |
| `P104` | Guided workflow and config-review recovery | Setup, Outputs, Configuration, review/apply surfaces, reusable authoring templates | Authoring route components and shared review/editor primitives | Guided, premium workflows with stronger confidence cues |
| `P105` | Discovery, catalog, and learning surface recovery | Capabilities, Recipes, Learn | Discovery route components and shared catalog/list primitives | Product-native catalog pages with stronger scanability and clearer ownership |
| `P106` | Final visual token refinement and enterprise certification | Cross-product polish, controls, tokens, comprehensive before/after audit | Global styles, shared UI primitives, audit artifacts | A cohesive enterprise product rather than a collection of improved pages |

### 6.1 Dependency order

- `P99-T1` is planning-only and complete in this pass.
- `P100–P106` must complete before `P81-T1`.
- `P94` remains eligible to run in parallel because it does not depend on UI recovery.
- The old `P93` work is absorbed into `P100`, `P104`, and `P105` and should not be implemented separately.

---

## 7. Required Quality Gates For Recovery Implementation

Every `P100–P106` task must:

- start from the evidence in `output/playwright/ui-recovery-audit-2026-04-03/`
- capture before/after Playwright screenshots for all affected routes and states
- report concrete visual measurements, not generic pass claims
- state exactly how the work improves hierarchy, density control, alignment, container reduction, and route clarity
- preserve shipped behavior unless the task explicitly calls for content/IA movement

No future UI task should be marked done simply because the page is "cleaner" or "passes tests". The success bar is a visibly more premium, more legible, more trustworthy product.

