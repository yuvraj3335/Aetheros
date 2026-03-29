# Operator UI Components

This directory holds the reusable reactive component layer for the self-contained PlugCore operator UI.

## Core primitives

- `renderUiNotice(deps, title, message, tone?)`
  Renders a lightweight contextual panel for onboarding or operator guidance.
- `renderUiFeatureCard(deps, title, summary, details?, hint?)`
  Renders a capabilities-style feature tile with optional detail bullets and a hint badge.
- `renderUiTableCard(deps, title, columns, rows, options?)`
  Renders a standard PlugCore table wrapped in a card. Use this for destination lists, telemetry tables, and summary views.
- `renderUiBadgeList(deps, entries, emptyLabel?)`
  Renders a compact wraparound list of badges.

## Logging-aware helpers

- `renderUiRoutingTags(deps, routing)`
  Shows channel, event, level, and outcome selectors as badges.
- `renderUiReuseTags(deps, item)`
  Shows reusable-template and defaults posture for outputs and delivery objects.
- `renderUiSecretPostureBadge(deps, posture)`
  Shows a high-level credential posture badge.
- `renderUiSecretPostureCell(deps, posture)`
  Compact table-cell posture renderer with remediation text.
- `renderUiSecretPostureBody(deps, posture, compact?)`
  Full credential posture body for cards or detail panels.
- `renderUiSecretSummarySection(deps, title, summary, entries)`
  Summary section for tracked secret posture collections.

## Form primitives

- `renderUiField(deps, options)`
  Standard label + control + hint wrapper.
- `renderUiInput(deps, options)`
  Text/number/url/etc input helper.
- `renderUiTextarea(deps, options)`
  Textarea helper.
- `renderUiSelect(deps, options)`
  Select helper.
- `renderUiToggle(deps, options)`
  Toggle row helper that matches the existing operator UI styling.
- `renderUiActionBar(deps, children)`
  Standard action row for buttons.
- `renderUiFilterBar(deps, children)`
  Inline filter/control row for dense operator workflows.
- `renderUiModalFrame(deps, title, body, footer?)`
  Modal/panel frame for isolated review workflows.

## Usage pattern

1. Import the component helpers you need into a page module.
2. Pass the page's `deps` object into each helper.
3. Keep page-specific business logic in the page module and keep reusable rendering logic here.
4. When a page still needs a legacy helper during migration, prefer wrapping only the narrowest remaining fragment instead of rebuilding the whole page as a raw HTML string.
