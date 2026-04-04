// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MemoryRouter } from 'react-router-dom';
import { AuthoringGuide, AuthoringLeadBand, AuthoringSection, AuthoringStatStrip } from '../../../src/ui/react-app/src/components/authoring.js';
import {
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  DataTable,
  DisclosureSection,
  EmptyState,
  Field,
  Badge,
  HealthBadge,
  PageHeader,
  SelectInput,
  TextInput,
  ToastViewport,
} from '../../../src/ui/react-app/src/components/ui.js';
import { OperatorUiStateProvider, useOperatorUiState } from '../../../src/ui/react-app/src/lib/ui-state.js';

const sharedStyles = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../../src/ui/react-app/src/styles.css'),
  'utf8',
);

type CssRule = {
  selector: string;
  body: string;
};

function parseCssRules(css: string): CssRule[] {
  const rules: CssRule[] = [];

  const skipComment = (start: number): number => {
    const commentEnd = css.indexOf('*/', start + 2);
    return commentEnd < 0 ? css.length : commentEnd + 2;
  };

  const scan = (block: string): void => {
    let i = 0;
    let selectorStart = 0;

    while (i < block.length) {
      const char = block[i];

      if (char === '/' && block[i + 1] === '*') {
        i = skipComment(i);
        selectorStart = i;
        continue;
      }

      if (char === '{') {
        const rawSelector = block.slice(selectorStart, i).trim();
        i += 1;

        let depth = 1;
        const bodyStart = i;
        while (i < block.length && depth > 0) {
          if (block[i] === '/' && block[i + 1] === '*') {
            i = skipComment(i);
            continue;
          }
          if (block[i] === '{') {
            depth += 1;
          } else if (block[i] === '}') {
            depth -= 1;
          }
          i += 1;
        }

        const body = block.slice(bodyStart, i - 1);
        const selector = rawSelector.trim();
        if (selector && !selector.startsWith('@import') && !selector.startsWith('@charset')) {
          if (selector.startsWith('@media') || selector.startsWith('@supports')) {
            scan(body);
          } else {
            rules.push({ selector, body });
          }
        }

        selectorStart = i;
        continue;
      }

      if (char === ';') {
        selectorStart = i + 1;
      }

      i += 1;
    }
  };

  scan(css);
  return rules;
}

function splitSelectorList(selectorText: string): string[] {
  return selectorText
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part.length > 0);
}

function hasTokenMatch(selectorText: string, token: string): boolean {
  return splitSelectorList(selectorText).some((selector) => {
    if (selector === token) {
      return true;
    }

    if (!selector.startsWith(token)) {
      return false;
    }

    const suffix = selector.slice(token.length);
    return /^[\\s:.>#~+\\[,[]/.test(suffix);
  });
}

function extractStyleRule(selector: string): string {
  const selectorText = `.${selector}`;
  const rules = parseCssRules(sharedStyles);
  const exactMatches = rules.filter((rule) => splitSelectorList(rule.selector).includes(selectorText));

  if (exactMatches.length > 0) {
    const directMatch = exactMatches.find((rule) => splitSelectorList(rule.selector).length === 1);
    return (directMatch ?? exactMatches[0]).body;
  }

  const fallbackMatch = rules.find((rule) => hasTokenMatch(rule.selector, selectorText));

  if (!fallbackMatch) {
    throw new Error(`Missing shared style rule for .${selector}`);
  }

  return fallbackMatch.body;
}

function extractSelectorRule(selectorText: string): string {
  const rules = parseCssRules(sharedStyles);
  const matches = rules
    .filter((rule) => splitSelectorList(rule.selector).includes(selectorText))
    .map((rule) => rule.body.trim());

  if (matches.length === 0) {
    throw new Error(`Missing shared style rule for selector ${selectorText}`);
  }

  return matches.join('\n');
}

const APPROVED_REM_SPACING_VALUES = new Set(['0.5rem', '1rem', '1.5rem', '2rem', '3rem']);
const APPROVED_SPACING_VARS = new Set(['var(--route-content-inline)', 'var(--shell-inline-padding)']);

function collectExactSpacingDeclarations(css: string): Array<{ selector: string; property: string; value: string }> {
  const declarations: Array<{ selector: string; property: string; value: string }> = [];
  const pattern = /^\s*(margin(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?|padding(?:-(?:top|right|bottom|left|inline|block|inline-start|inline-end|block-start|block-end))?|gap|row-gap|column-gap):\s*([^;]+);/gm;

  for (const rule of parseCssRules(css)) {
    for (const match of rule.body.matchAll(pattern)) {
      declarations.push({
        selector: rule.selector,
        property: match[1],
        value: match[2].trim(),
      });
    }
  }

  return declarations;
}

function ToastHarness(): JSX.Element {
  const { pushToast } = useOperatorUiState();

  return (
    <>
      <button type="button" onClick={() => pushToast('Saved config', 'success')}>
        Push toast
      </button>
      <ToastViewport />
    </>
  );
}

function SharedPrimitiveHarness(): JSX.Element {
  return (
    <div>
      <PageHeader
        title="Runtime layout"
        subtitle="Shared shell primitives"
        description={<p>Calmer shared styles should still preserve the same reusable structure.</p>}
        actions={<Button tone="primary">Review changes</Button>}
      />
      <AuthoringLeadBand
        eyebrow="Authoring focus"
        title="Keep one workspace primary"
        summary="Lead bands keep the page focused on the active authoring flow before operators inspect supporting evidence."
        stats={[
          {
            label: 'Live assets',
            value: '4',
            detail: 'Reference the library without letting it overpower the current draft.',
          },
        ]}
        sideEyebrow="Review posture"
        sideTitle="Supporting evidence stays secondary"
        sideSummary="Action rails and supporting sections should reinforce the draft, not compete with it."
        sideFacts={[
          { label: 'Preview', value: 'Ready' },
        ]}
      />
      <Card
        title="Runtime summary"
        subtitle="Key signals stay grouped under the same shared card header structure."
        actions={<Button tone="ghost">Secondary action</Button>}
      >
        <AuthoringStatStrip
          stats={[
            {
              label: 'Destinations',
              value: '3',
              detail: '2 healthy, 1 degraded',
            },
          ]}
        />
        <Field label="Destination URL" hint="Use HTTPS when possible.">
          <TextInput placeholder="https://logs.example.com/v1/input" />
        </Field>
        <DataTable
          columns={[
            {
              key: 'id',
              header: 'Destination',
              render: (row: { id: string }) => row.id,
            },
            {
              key: 'health',
              header: 'Health',
              render: (row: { health: string }) => row.health,
            },
          ]}
          rows={[{ id: 'primary-http', health: 'healthy' }]}
        />
      </Card>
      <div className="authoring-workflow-grid">
        <AuthoringSection
          title="Draft details"
          summary="Authoring pages use the shared workflow section wrapper for calmer grouped forms."
        >
          <Field label="Template name">
            <TextInput placeholder="payments-enrichment" />
          </Field>
        </AuthoringSection>
        <AuthoringGuide
          className="authoring-sidebar-rail authoring-support-rail"
          eyebrow="Apply Path"
          title="Preview before apply"
          summary="Guidance rails keep the status and actions aligned across authoring routes."
          facts={[
            { label: 'Preview', value: 'Ready' },
          ]}
          actions={<Button tone="primary">Apply draft</Button>}
        />
      </div>
      <CodeBlock className="code-block-review" language="json" value={'{"ready":true}'} />
      <EmptyState title="No spillover backlog" message="Everything is flowing normally right now." />
    </div>
  );
}

function CollapsibleHarness(): JSX.Element {
  return (
    <div className="authoring-workflow-grid">
      <DisclosureSection
        defaultOpen={false}
        openLabel="Show runtime details"
        closeLabel="Hide runtime details"
        summary="Secondary runtime detail stays one click away."
        title="Runtime details"
      >
        <p>Expanded runtime content</p>
      </DisclosureSection>
      <AuthoringGuide
        className="authoring-sidebar-rail authoring-support-rail"
        collapsible
        defaultOpen={false}
        eyebrow="Guide"
        title="Preview posture"
        summary="Details collapse, but primary actions remain available."
        facts={[
          { label: 'Preview', value: 'Ready' },
        ]}
        actions={<Button tone="primary">Apply draft</Button>}
      >
        <Badge tone="success">Preview ready</Badge>
      </AuthoringGuide>
    </div>
  );
}

describe('shared UI components', () => {
  afterEach(() => {
    cleanup();
  });

  it('announces toast updates through an atomic live region', async () => {
    const { container } = render(
      <OperatorUiStateProvider>
        <ToastHarness />
      </OperatorUiStateProvider>,
    );

    expect(container.querySelector('.toast-viewport')).toHaveAttribute('aria-atomic', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'Push toast' }));
    expect(await screen.findByRole('button', { name: 'Saved config' })).toBeInTheDocument();
  });

  it('renders shared layout primitives with the structural hooks the calmer visual system styles rely on', () => {
    const { container } = render(<SharedPrimitiveHarness />);

    const pageHeader = container.querySelector('.page-header');
    const card = screen.getByRole('heading', { name: 'Runtime summary' }).closest('section');
    const fieldControl = container.querySelector('.field-control');
    const tableWrap = container.querySelector('.table-wrap');
    const emptyState = screen.getByRole('heading', { name: 'No spillover backlog' }).closest('.empty-state');
    const authoringLeadBand = screen.getByRole('heading', { name: 'Keep one workspace primary' }).closest('.authoring-focus-band');
    const authoringSection = screen.getByRole('heading', { name: 'Draft details' }).closest('.workflow-section');
    const authoringGuide = screen.getByRole('heading', { name: 'Preview before apply' }).closest('.authoring-guide-card');
    const authoringStatStrip = container.querySelector('.authoring-stat-strip');

    expect(pageHeader?.querySelector('.page-header-heading')).not.toBeNull();
    expect(pageHeader?.querySelector('.page-header-main')).not.toBeNull();
    expect(pageHeader?.querySelector('.type-role-page-title')).not.toBeNull();
    expect(pageHeader?.querySelector('.page-subtitle.type-role-body')).not.toBeNull();
    expect(pageHeader?.querySelector('.section-support-page-header')).not.toBeNull();
    expect(card?.querySelector('.card-header-copy')).not.toBeNull();
    expect(card?.querySelector('.type-role-section')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Review changes' })).toHaveAttribute('data-variant', 'primary');
    expect(container.querySelector('.eyebrow.type-role-label')).not.toBeNull();
    expect(container.querySelector('.field-label.type-role-label')).not.toBeNull();
    expect(fieldControl?.querySelector('[data-slot="input"]')).not.toBeNull();
    expect(tableWrap).not.toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Destination' })).toBeInTheDocument();
    expect(authoringStatStrip).not.toBeNull();
    expect(authoringLeadBand?.querySelector('.authoring-focus-band-main')).not.toBeNull();
    expect(authoringLeadBand?.querySelector('.authoring-focus-band-side')).not.toBeNull();
    expect(authoringLeadBand?.querySelector('.type-role-section')).not.toBeNull();
    expect(authoringSection).not.toBeNull();
    expect(authoringGuide?.querySelector('.workflow-guide-copy')).not.toBeNull();
    expect(authoringGuide).toHaveClass('authoring-sidebar-rail');
    expect(container.querySelector('.code-block.type-role-code')).not.toBeNull();
    expect(emptyState?.querySelector('.empty-state-copy')).not.toBeNull();
  });

  it('marks busy buttons with the shared loading affordance hooks', () => {
    render(<Button busy tone="primary">Apply draft</Button>);

    const button = screen.getByRole('button', { name: 'Apply draft' });
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(button).toHaveAttribute('data-busy', 'true');
    expect(button.querySelector('[data-slot="button-spinner"]')).not.toBeNull();
  });

  it('renders shared edge-state variants without decorative chrome and keeps retry actions attached to the state copy', () => {
    render(
      <EmptyState
        title="Loading channel runtime."
        message="Gathering sampling, privacy, and destination posture for both logging channels."
        tone="loading"
        actions={<Button>Retry loading channels</Button>}
      />,
    );

    const emptyState = screen.getByRole('heading', { name: 'Loading channel runtime.' }).closest('.empty-state');
    expect(emptyState?.querySelector('.empty-state-status-loading')).not.toBeNull();
    expect(emptyState?.querySelector('.empty-state-spinner')).not.toBeNull();
    expect(emptyState?.querySelector('.empty-state-actions')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Retry loading channels' })).toBeInTheDocument();
  });

  it('toggles disclosure primitives while keeping guide actions available', () => {
    render(<CollapsibleHarness />);

    expect(screen.queryByText('Expanded runtime content')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show runtime details' }));
    expect(screen.getByText('Expanded runtime content')).toBeInTheDocument();

    expect(screen.getByRole('button', { name: 'Apply draft' })).toBeInTheDocument();
    expect(screen.queryByText('Preview ready')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show details' }));
    expect(screen.getByText('Preview ready')).toBeInTheDocument();
  });

  it('renders status badges as a dot-indicator plus compact text', () => {
    const { container } = render(
      <div>
        <Badge tone="muted">Disabled</Badge>
        <Badge tone="success">Healthy</Badge>
        <Badge tone="warning">Pending</Badge>
        <Badge tone="error">Failed</Badge>
        <Badge tone="info">Retrying</Badge>
      </div>,
    );

    const badges = container.querySelectorAll('[data-slot="badge"]');
    expect(badges).toHaveLength(5);
    expect(badges[0]?.querySelector('[data-slot="status-dot"][data-tone="muted"]')).not.toBeNull();
    expect(badges[1]?.querySelector('[data-slot="status-dot"][data-tone="success"]')).not.toBeNull();
    expect(badges[2]?.querySelector('[data-slot="status-dot"][data-tone="warning"]')).not.toBeNull();
    expect(badges[3]?.querySelector('[data-slot="status-dot"][data-tone="error"]')).not.toBeNull();
    expect(badges[4]?.querySelector('[data-slot="status-dot"][data-tone="info"]')).not.toBeNull();
  });

  it('keeps button links on the shared shadcn button wrapper while preserving link semantics', () => {
    render(
      <MemoryRouter>
        <ButtonLink to="/outputs" tone="ghost">
          Open Outputs
        </ButtonLink>
      </MemoryRouter>,
    );

    const link = screen.getByRole('link', { name: 'Open Outputs' });
    expect(link).toHaveAttribute('href', '/outputs');
    expect(link).toHaveAttribute('data-slot', 'button');
    expect(link).toHaveAttribute('data-variant', 'ghost');
  });

  it('keeps select wrappers labelable while preserving currentTarget.value semantics', async () => {
    let selectedValue = 'create';

    render(
      <Field label="Mode">
        <SelectInput
          onChange={(event) => {
            selectedValue = event.currentTarget.value;
          }}
          value={selectedValue}
        >
          <option value="create">Create</option>
          <option value="update">Update</option>
        </SelectInput>
      </Field>,
    );

    const combobox = screen.getByRole('combobox', { name: 'Mode' });
    expect(combobox).toHaveTextContent('Create');

    fireEvent.pointerDown(combobox, { button: 0, ctrlKey: false, pointerId: 1, pointerType: 'mouse' });
    fireEvent.click(await screen.findByRole('option', { name: 'Update' }));

    expect(selectedValue).toBe('update');
  });

  it('maps specialized health badges through the shared badge tone system', () => {
    render(
      <div>
        <HealthBadge value="healthy" />
        <HealthBadge value="paused" />
      </div>,
    );

    const badges = screen.getAllByText(/healthy|paused/i).map((text) => text.closest('[data-slot="badge"]'));
    expect(badges[0]?.querySelector('[data-slot="status-dot"][data-tone="success"]')).not.toBeNull();
    expect(badges[1]?.querySelector('[data-slot="status-dot"][data-tone="info"]')).not.toBeNull();
  });

  it('lets shared code blocks opt into review variants while keeping language metadata attached', () => {
    const { container } = render(<CodeBlock className="code-block-review" language="yaml" value={'outputs:\n  http: []'} />);

    const codeBlock = container.querySelector('.code-block.code-block-review');
    expect(codeBlock).not.toBeNull();
    expect(codeBlock).toHaveAttribute('data-language', 'yaml');
    expect(codeBlock?.querySelector('code')?.textContent).toContain('outputs:');
  });

  it('guards anti-pattern-remediating shared CSS rules used by multiple routes', () => {
    const cardRule = extractStyleRule('card');
    const cardHeaderRule = extractSelectorRule('.card-with-header .card-header');
    const cardBodyRule = extractSelectorRule('.card-with-header .card-body');
    const metricRule = extractStyleRule('metric-card');
    const runtimePanelRule = extractStyleRule('runtime-detail-panel');
    const runtimePathRule = extractStyleRule('runtime-path-card');
    const runtimeWorkspaceCardRule = extractStyleRule('runtime-workspace-card');
    const dashboardFirstLogPanelRule = extractStyleRule('dashboard-first-log-panel');
    const nestedCardRule = extractStyleRule('nested-card');
    const authoringWorkspaceCardRule = extractStyleRule('authoring-workspace-card');
    const authoringSidebarRailRule = extractStyleRule('authoring-sidebar-rail');
    const authoringFocusBandRule = extractStyleRule('authoring-focus-band');
    const authoringLibraryRowRule = extractStyleRule('authoring-library-row');
    const workflowFormGridRule = extractStyleRule('workflow-form-grid');
    const configurationReviewLayoutRule = extractSelectorRule('.configuration-review-layout');
    const configurationReviewStageRule = extractSelectorRule('.configuration-review-stage');
    const configurationReviewMetaRule = extractStyleRule('configuration-review-stage-meta');
    const configurationInteropGridRule = extractStyleRule('configuration-interop-grid');
    const outputsWorkflowGridRule = extractStyleRule('outputs-workflow-grid');
    const authoringPreviewPanelRule = extractStyleRule('authoring-preview-panel');
    const authoringStatStripRule = extractStyleRule('authoring-stat-strip');
    const discoveryFocusCardRule = extractStyleRule('discovery-focus-card');
    const discoverySurfaceCardRule = extractStyleRule('discovery-surface-card');
    const discoveryStatStripRule = extractStyleRule('discovery-stat-strip');
    const simulatorInputCardRule = extractStyleRule('simulator-input-card');
    const simulatorSupportRailRule = extractStyleRule('simulator-support-rail');
    const simulatorContextGridRule = extractStyleRule('simulator-context-grid');
    const simulatorEvidenceTabRule = extractStyleRule('simulator-evidence-tab');
    const workflowHandoffSurfaceRule = extractStyleRule('workflow-handoff-surface');
    const setupJourneyBandRule = extractStyleRule('setup-journey-band');
    const setupStageFrameRule = extractStyleRule('setup-stage-frame');
    const setupContextPanelRule = extractStyleRule('setup-context-panel');
    const setupReviewDisclosureRule = extractStyleRule('setup-review-disclosure');
    const panelLinkRule = extractStyleRule('panel-link');
    const wizardStepRule = extractStyleRule('wizard-step');
    const welcomePathCardRule = extractSelectorRule('.welcome-path-card');
    const sidebarGroupLabelRule = extractStyleRule('sidebar-group-label');
    const navLinkMetaRule = extractStyleRule('nav-link-meta');
    const topbarKickerRule = extractStyleRule('topbar-kicker');
    const topbarStatusRule = extractStyleRule('topbar-status');
    const topbarStatusItemRule = extractStyleRule('topbar-status-item');
    const topbarContextCopyRule = extractStyleRule('topbar-context-copy');
    const topbarLinkRule = extractStyleRule('topbar-link');
    const contextualSubnavLabelRule = extractStyleRule('contextual-subnav-label');
    const contextualSubnavLinkRule = extractStyleRule('contextual-subnav-link');
    const authoringHeaderSubtitleTrimRule = extractSelectorRule(".page-template-authoring[data-has-lead='true'] > .page-header .page-subtitle");
    const reviewHeaderSubtitleTrimRule = extractSelectorRule(".page-template-review[data-has-lead='true'] > .page-header .page-subtitle");
    const railGuideSummaryTrimRule = extractSelectorRule(".page-template[data-has-rail='true'] .page-template-rail > .authoring-guide-card .workflow-guide-copy > .muted-copy");
    const dashboardRailSummaryTrimRule = extractSelectorRule('.dashboard-primary-rail > .authoring-guide-card .workflow-guide-copy > .muted-copy');
    const authoringLeadSideSummaryTrimRule = extractSelectorRule('.authoring-focus-band-side > .muted-copy');
    const setupJourneySideSummaryTrimRule = extractSelectorRule('.setup-journey-band-side > .muted-copy');
    const setupStageSummaryTrimRule = extractSelectorRule('.setup-stage-frame-copy > .muted-copy');
    const setupStageCardSubtitleTrimRule = extractSelectorRule('.setup-stage-card .card-header .table-subtle');
    const configurationCardSubtitleTrimRule = extractSelectorRule('.configuration-review-card .card-header .table-subtle');
    const configurationStageSummaryTrimRule = extractSelectorRule('.configuration-review-stage-copy > .muted-copy');
    const recipeSelectionSummaryTrimRule = extractSelectorRule('.recipe-selection-panel > .discovery-section-heading > div > .muted-copy');
    const pageHeaderActionsRule = extractSelectorRule('.section-support-page-header.section-support-with-actions');
    const disclosureToggleRule = extractStyleRule('disclosure-toggle');
    const tableWrapRule = extractStyleRule('table-wrap');
    const dataTableHeaderRule = extractSelectorRule('.data-table th');
    const codeBlockRule = extractStyleRule('code-block');
    const emptyStateRule = extractStyleRule('empty-state');
    const emptyStateStatusRule = extractStyleRule('empty-state-status');
    const tableValueStackRule = extractStyleRule('table-value-stack');
    const timestampTextRule = extractStyleRule('timestamp-text');
    const codeBlockReviewRule = extractStyleRule('code-block-review');
    const inlineCodeRule = extractStyleRule('inline-code');

    expect(cardRule).toContain('border: 0');
    expect(cardRule).toContain('background: transparent');
    expect(cardHeaderRule).toContain('padding-bottom: 1rem');
    expect(cardBodyRule).toContain('padding-top: 1rem');
    expect(metricRule).toContain('border: 0');
    expect(metricRule).toContain('background: transparent');
    expect(runtimePanelRule).toContain('border: 0');
    expect(runtimePanelRule).toContain('padding: 0');
    expect(runtimePathRule).toContain('background: transparent');
    expect(runtimeWorkspaceCardRule).toContain('background: transparent');
    expect(runtimeWorkspaceCardRule).toContain('border: 0');
    expect(dashboardFirstLogPanelRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(dashboardFirstLogPanelRule).toContain('background: transparent');
    expect(nestedCardRule).toContain('background: transparent');
    expect(authoringWorkspaceCardRule).toContain('border: 0');
    expect(authoringWorkspaceCardRule).toContain('background: transparent');
    expect(authoringSidebarRailRule).toContain('padding: 1rem var(--route-content-inline)');
    expect(authoringSidebarRailRule).toContain('border: 0');
    expect(authoringFocusBandRule).toContain('grid-template-columns: minmax(0, 1.2fr) minmax(16rem, 0.8fr)');
    expect(authoringFocusBandRule).toContain('border-bottom: 1px solid var(--border-subtle)');
    expect(authoringLibraryRowRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(workflowFormGridRule).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(configurationReviewLayoutRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(configurationReviewStageRule).toContain('grid-template-columns: minmax(0, 1.15fr) minmax(14rem, 0.85fr)');
    expect(configurationReviewStageRule).toContain('border-bottom: 1px solid var(--border-subtle)');
    expect(configurationReviewMetaRule).toContain('border-left: 1px solid var(--border-subtle)');
    expect(configurationInteropGridRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(outputsWorkflowGridRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(authoringPreviewPanelRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(authoringStatStripRule).toContain('grid-template-columns');
    expect(discoveryFocusCardRule).toContain('border: 0');
    expect(discoveryFocusCardRule).toContain('background: transparent');
    expect(discoverySurfaceCardRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(discoverySurfaceCardRule).toContain('background: transparent');
    expect(discoveryStatStripRule).toContain('border-bottom: 1px solid var(--border-subtle)');
    expect(simulatorInputCardRule).toContain('border: 1px solid var(--border-subtle)');
    expect(simulatorInputCardRule).toContain('background: hsl(0 0% 100% / 0.9)');
    expect(simulatorSupportRailRule).toContain('position: sticky');
    expect(simulatorContextGridRule).toContain('grid-template-columns: repeat(2, minmax(0, 1fr))');
    expect(simulatorEvidenceTabRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(simulatorEvidenceTabRule).toContain('background: transparent');
    expect(workflowHandoffSurfaceRule).toContain('background: transparent');
    expect(setupJourneyBandRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(setupJourneyBandRule).toContain('border-bottom: 1px solid var(--border-subtle)');
    expect(setupStageFrameRule).toContain('border-bottom: 1px solid var(--border-subtle)');
    expect(setupContextPanelRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(setupContextPanelRule).toContain('background: transparent');
    expect(setupReviewDisclosureRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(panelLinkRule).toContain('border-bottom: 1px solid var(--border-subtle)');
    expect(panelLinkRule).toContain('border-radius: 0');
    expect(wizardStepRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(wizardStepRule).toContain('background: transparent');
    expect(welcomePathCardRule).toContain('border: 0');
    expect(welcomePathCardRule).toContain('background: transparent');
    expect(sidebarGroupLabelRule).toContain('text-transform: none');
    expect(navLinkMetaRule).toContain('font-size: var(--type-secondary-label)');
    expect(navLinkMetaRule).toContain('text-transform: uppercase');
    expect(topbarKickerRule).toContain('text-transform: uppercase');
    expect(topbarStatusRule).toContain('line-height: 1.32');
    expect(topbarStatusItemRule).toContain('display: inline-flex');
    expect(topbarStatusItemRule).toContain('min-height: 1.1rem');
    expect(topbarStatusItemRule).toContain('font-size: var(--type-supporting-meta)');
    expect(topbarStatusItemRule).toContain('font-weight: var(--weight-role-meta)');
    expect(topbarStatusItemRule).toContain('line-height: 1.18');
    expect(topbarLinkRule).toContain('min-height: 1.4rem');
    expect(topbarContextCopyRule).toContain('line-height: 1.24');
    expect(topbarLinkRule).toContain('line-height: 1.22');
    expect(contextualSubnavLabelRule).toContain('line-height: 1.05');
    expect(contextualSubnavLinkRule).toContain('min-height: 1.7rem');
    expect(contextualSubnavLinkRule).toContain('font-size: 0.84rem');
    expect(contextualSubnavLinkRule).toContain('line-height: 1.14');
    expect(authoringHeaderSubtitleTrimRule).toContain('display: none');
    expect(reviewHeaderSubtitleTrimRule).toContain('display: none');
    expect(railGuideSummaryTrimRule).toContain('display: none');
    expect(dashboardRailSummaryTrimRule).toContain('display: none');
    expect(authoringLeadSideSummaryTrimRule).toContain('display: none');
    expect(setupJourneySideSummaryTrimRule).toContain('display: none');
    expect(setupStageSummaryTrimRule).toContain('display: none');
    expect(setupStageCardSubtitleTrimRule).toContain('display: none');
    expect(configurationCardSubtitleTrimRule).toContain('display: none');
    expect(configurationStageSummaryTrimRule).toContain('display: none');
    expect(recipeSelectionSummaryTrimRule).toContain('display: none');
    expect(pageHeaderActionsRule).toContain('position: static');
    expect(pageHeaderActionsRule).toContain('background: transparent');
    expect(disclosureToggleRule).toContain('border: 1px solid var(--border)');
    expect(disclosureToggleRule).toContain('background: linear-gradient');
    expect(tableWrapRule).toContain('border: 1px solid var(--border)');
    expect(tableWrapRule).toContain('background: linear-gradient');
    expect(dataTableHeaderRule).toContain('background: linear-gradient');
    expect(dataTableHeaderRule).toContain('box-shadow: inset 0 -1px 0 var(--border-subtle)');
    expect(codeBlockRule).toContain('background: linear-gradient');
    expect(codeBlockRule).toContain('box-shadow: inset 0 1px 0 hsl(0 0% 100% / 0.72)');
    expect(emptyStateRule).toContain('border: 0');
    expect(emptyStateRule).toContain('box-shadow: none');
    expect(emptyStateStatusRule).toContain('text-transform: uppercase');
    expect(emptyStateStatusRule).toContain('font-size: var(--type-secondary-label)');
    expect(tableValueStackRule).toContain('display: grid');
    expect(timestampTextRule).toContain('font-family: var(--font-family-mono)');
    expect(timestampTextRule).toContain('font-size: var(--type-role-code)');
    expect(timestampTextRule).toContain('color: var(--text-soft)');
    expect(codeBlockReviewRule).toContain('border-color: var(--accent-border)');
    expect(codeBlockReviewRule).toContain('linear-gradient');
    expect(inlineCodeRule).toContain('font-family: var(--font-family-mono)');
    expect(inlineCodeRule).toContain('font-size: var(--type-role-code)');
    expect(inlineCodeRule).toContain('border: 1px solid var(--border)');
  });

  it('does not reference removed focus or background placeholder tokens in shared CSS', () => {
    expect(sharedStyles).not.toContain('var(--focus)');
    expect(sharedStyles).not.toContain('var(--bg-subtle)');
  });

  it('guards the shared cross-page alignment grid CSS rules', () => {
    const rootRule = extractSelectorRule(':root');
    const pageShellRule = extractSelectorRule('.page-shell');
    const topbarRule = extractSelectorRule('.topbar');
    const topbarContextRule = extractSelectorRule('.topbar-context');
    const topbarStatusListRule = extractSelectorRule('.topbar-status-list');
    const contextualSubnavShellRule = extractSelectorRule('.contextual-subnav-shell');
    const contextualSubnavRule = extractSelectorRule('.contextual-subnav');
    const pageHeaderRule = extractSelectorRule('.page-header');
    const pageTemplateSplitRule = extractSelectorRule('.page-template-split');
    const pageTemplateRailRule = extractSelectorRule('.page-template-split > .page-template-rail');
    const discoveryPrimaryLayoutRule = extractSelectorRule('.discovery-primary-layout');
    const learnSecondaryLayoutRule = extractSelectorRule('.learn-secondary-layout');
    const setupFlowLayoutRule = extractSelectorRule('.setup-flow-layout');
    const discoveryFocusCardRule = extractSelectorRule('.discovery-focus-card');
    const workflowGuideRule = extractSelectorRule('.workflow-guide-card');
    const authoringWorkflowGridRule = extractSelectorRule('.authoring-workflow-grid');
    const authoringFocusBandRule = extractSelectorRule('.authoring-focus-band');
    const authoringHeaderRule = extractSelectorRule('.authoring-workspace-card .card-header');
    const authoringBodyRule = extractSelectorRule('.authoring-workspace-card .card-body');
    const authoringSidebarRailRule = extractSelectorRule('.authoring-sidebar-rail');
    const setupJourneyBandRule = extractSelectorRule('.setup-journey-band');
    const setupStageFrameRule = extractSelectorRule('.setup-stage-frame');
    const outputsWorkflowGridRule = extractSelectorRule('.outputs-workflow-grid');
    const configurationReviewLayoutRule = extractSelectorRule('.configuration-review-layout');
    const configurationReviewStageRule = extractSelectorRule('.configuration-review-stage');
    const configurationInteropGridRule = extractSelectorRule('.configuration-interop-grid');
    const channelsSurfaceGridRule = extractSelectorRule('.channels-surface-grid');
    const recipeCollectionGridRule = extractSelectorRule('.recipe-collection-grid');
    const recipeCollectionCardRule = extractSelectorRule('.recipe-collection-card');
    const recipeCollectionCardActiveRule = extractSelectorRule('.recipe-collection-card-active');
    const recipeSelectionRowRule = extractSelectorRule('.recipe-selection-row');
    const recipeReviewStageRule = extractSelectorRule('.recipe-review-stage');
    const recipeGuideDisclosureRule = extractSelectorRule('.recipe-guide-disclosure');
    const docsSearchRowRule = extractSelectorRule('.docs-search-row');
    const docsApiItemHeadingRule = extractSelectorRule('.docs-api-item-heading');
    const fieldLabelRowRule = extractSelectorRule('.field-label-row');
    const recipeSelectionActiveRule = extractSelectorRule('.recipe-selection-row-active');
    const docsApiItemActiveRule = extractSelectorRule('.docs-api-item-active');
    const capabilityFocusRule = extractSelectorRule('.capability-focus');
    const kvRowRule = extractSelectorRule('.kv-row');

    expect(rootRule).toContain('--space-1: 0.5rem');
    expect(rootRule).toContain('--space-2: 1rem');
    expect(rootRule).toContain('--space-3: 1.5rem');
    expect(rootRule).toContain('--space-4: 2rem');
    expect(rootRule).toContain('--space-6: 3rem');
    expect(rootRule).toContain('--shell-inline-padding: var(--space-4)');
    expect(rootRule).toContain('--route-content-inline: var(--space-2)');
    expect(rootRule).toContain('--support-rail-min: 12rem');
    expect(rootRule).toContain('--support-rail-max: 13rem');
    expect(rootRule).toContain('--alignment-meta-width: 10.5rem');
    expect(rootRule).toContain('--alignment-action-width: 13rem');

    expect(pageShellRule).toContain('padding: 1.5rem var(--shell-inline-padding) 1.5rem');
    expect(topbarRule).toContain('padding: 0.5rem var(--shell-inline-padding)');
    expect(topbarRule).toContain('box-shadow: inset 0 -1px 0 var(--border-subtle)');
    expect(topbarContextRule).toContain('display: flex');
    expect(topbarContextRule).toContain('align-items: center');
    expect(topbarStatusListRule).toContain('flex-wrap: nowrap');
    expect(topbarStatusListRule).toContain('overflow-x: auto');
    expect(contextualSubnavShellRule).toContain('display: flex');
    expect(contextualSubnavShellRule).toContain('align-items: center');
    expect(contextualSubnavShellRule).toContain('padding: 0.5rem var(--shell-inline-padding)');
    expect(contextualSubnavShellRule).toContain('box-shadow: inset 0 -1px 0 var(--border-subtle)');
    expect(contextualSubnavRule).toContain('flex-wrap: nowrap');
    expect(contextualSubnavRule).toContain('overflow-x: auto');
    expect(pageHeaderRule).toContain('padding-inline: var(--route-content-inline)');
    expect(pageTemplateSplitRule).toContain('gap: 1rem');
    expect(pageTemplateRailRule).toContain('position: sticky');
    expect(pageTemplateRailRule).toContain('top: calc(var(--sticky-top) + 0.2rem)');
    expect(pageTemplateRailRule).toContain('gap: 0.5rem');
    expect(pageTemplateRailRule).toContain('padding-inline-start: var(--route-content-inline)');
    expect(discoveryPrimaryLayoutRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(learnSecondaryLayoutRule).toContain('grid-template-columns: 1fr');
    expect(setupFlowLayoutRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(setupJourneyBandRule).toContain('grid-template-columns: minmax(0, 1.2fr) minmax(16rem, 0.8fr)');
    expect(setupStageFrameRule).toContain('grid-template-columns: minmax(0, 1.15fr) minmax(14rem, 0.85fr)');
    expect(discoveryFocusCardRule).toContain('padding: 0 var(--route-content-inline)');
    expect(workflowGuideRule).toContain('padding: 1rem var(--route-content-inline)');
    expect(authoringWorkflowGridRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(authoringFocusBandRule).toContain('padding: 0 var(--route-content-inline) 1rem');
    expect(authoringHeaderRule).toContain('padding-inline: var(--route-content-inline)');
    expect(authoringBodyRule).toContain('padding-inline: var(--route-content-inline)');
    expect(authoringSidebarRailRule).toContain('padding: 1rem var(--route-content-inline)');
    expect(outputsWorkflowGridRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(configurationReviewLayoutRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(configurationReviewStageRule).toContain('grid-template-columns: minmax(0, 1.15fr) minmax(14rem, 0.85fr)');
    expect(configurationInteropGridRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(channelsSurfaceGridRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(var(--support-rail-min), var(--support-rail-max))');
    expect(channelsSurfaceGridRule).toContain('gap: 1rem');
    expect(recipeCollectionGridRule).toContain('grid-template-columns: repeat(3, minmax(0, 1fr))');
    expect(recipeCollectionCardRule).toContain('padding: 1rem 0');
    expect(recipeCollectionCardRule).toContain('background: transparent');
    expect(recipeSelectionRowRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(11.5rem, var(--alignment-action-width))');
    expect(recipeReviewStageRule).toContain('padding-top: 1rem');
    expect(recipeReviewStageRule).toContain('border-top: 1px solid var(--border-subtle)');
    expect(recipeGuideDisclosureRule).toContain('padding-top: 1rem');
    expect(docsSearchRowRule).toContain('grid-template-columns: minmax(0, 1fr) minmax(10rem, var(--alignment-action-width))');
    expect(docsApiItemHeadingRule).toContain('grid-template-columns: minmax(4.75rem, 5.5rem) minmax(0, 1fr)');
    expect(fieldLabelRowRule).toContain('grid-template-columns: minmax(0, 1fr) auto');
    expect(fieldLabelRowRule).toContain('column-gap: 0.5rem');

    expect(recipeCollectionCardActiveRule).toContain('box-shadow: inset 2px 0 0 var(--accent)');
    expect(recipeSelectionActiveRule).not.toContain('padding-left');
    expect(docsApiItemActiveRule).not.toContain('padding-left');
    expect(capabilityFocusRule).toContain('padding: 1rem 0');
    expect(capabilityFocusRule).toContain('box-shadow: inset 2px 0 0 var(--accent)');
    expect(kvRowRule).toContain('grid-template-columns: minmax(0, 160px) 1fr');
  });

  it('keeps margin, padding, and gap declarations on the shared 8px spacing scale', () => {
    const unexpectedSpacing = collectExactSpacingDeclarations(sharedStyles)
      .map((declaration) => {
        const remTokens = declaration.value.match(/-?\d*\.?\d+rem/g) ?? [];
        const pxTokens = declaration.value.match(/-?\d*\.?\d+px/g) ?? [];
        const variableTokens = declaration.value.match(/var\(--[^)]+\)/g) ?? [];
        const negativeRemTokens = remTokens.filter((token) => token.startsWith('-'));
        const nonScaleRemTokens = remTokens.filter((token) => !APPROVED_REM_SPACING_VALUES.has(token));
        const unexpectedPxTokens = pxTokens.filter((token) => (
          token !== '0px'
          && (
          !(token === '-1px' && declaration.selector === '.sr-only' && declaration.property === 'margin')
          )
        ));
        const unexpectedVars = variableTokens.filter((token) => !APPROVED_SPACING_VARS.has(token));

        if (
          negativeRemTokens.length === 0
          && nonScaleRemTokens.length === 0
          && unexpectedPxTokens.length === 0
          && unexpectedVars.length === 0
        ) {
          return null;
        }

        return {
          ...declaration,
          negativeRemTokens,
          nonScaleRemTokens,
          unexpectedPxTokens,
          unexpectedVars,
        };
      })
      .filter((declaration): declaration is {
        selector: string;
        property: string;
        value: string;
        negativeRemTokens: string[];
        nonScaleRemTokens: string[];
        unexpectedPxTokens: string[];
        unexpectedVars: string[];
      } => declaration !== null);

    expect(unexpectedSpacing).toEqual([]);
  });

  it('guards the shared Geist Sans role-based typography system across shell and content primitives', () => {
    const rootRule = extractSelectorRule(':root');
    const rolePageTitleRule = extractSelectorRule('.type-role-page-title');
    const roleSectionRule = extractSelectorRule('.type-role-section');
    const roleBodyRule = extractSelectorRule('.type-role-body');
    const roleMetaRule = extractSelectorRule('.type-role-meta');
    const roleLabelRule = extractSelectorRule('.type-role-label');
    const roleCodeRule = extractSelectorRule('.type-role-code');
    const roleCounterRule = extractSelectorRule('.type-role-counter');
    const pageTitleRule = extractSelectorRule('.page-header h1');
    const shellSectionRule = extractSelectorRule('.sidebar-brand-copy h1');
    const pageSectionRule = extractSelectorRule('.page-shell h2');
    const primaryValueRule = extractSelectorRule('.metric-value');
    const authoringValueRule = extractSelectorRule('.authoring-stat dd');
    const secondaryLabelRule = extractSelectorRule('.eyebrow');
    const compareLabelRule = extractSelectorRule('.runtime-compare-label');
    const fieldLabelRule = extractSelectorRule('.field-label');
    const pageDescriptionRule = extractSelectorRule('.page-description');
    const pageSubtitleRule = extractSelectorRule('.page-subtitle');
    const supportingRule = extractSelectorRule('.muted-copy');
    const topbarStatusRule = extractSelectorRule('.topbar-status');
    const codeBlockRule = extractSelectorRule('.code-block');

    expect(rootRule).toContain('--font-family-sans: "Geist Sans"');
    expect(rootRule).toContain('--font-family-mono:');
    expect(rootRule).toContain('--type-role-page-title:');
    expect(rootRule).toContain('--type-role-section:');
    expect(rootRule).toContain('--type-role-body:');
    expect(rootRule).toContain('--type-role-meta:');
    expect(rootRule).toContain('--type-role-label:');
    expect(rootRule).toContain('--type-role-code:');
    expect(rootRule).toContain('--type-role-counter:');
    expect(rootRule).toContain('--type-supporting-meta: var(--type-role-meta)');
    expect(rootRule).toContain('--type-page-title:');
    expect(rootRule).toContain('--type-section-title:');
    expect(rootRule).toContain('--type-primary-value:');
    expect(rootRule).toContain('--type-secondary-label:');
    expect(rootRule).toContain('--type-supporting:');
    expect(rootRule).toContain('font-family: var(--font-family-sans)');

    expect(rolePageTitleRule).toContain('font-size: var(--type-role-page-title)');
    expect(rolePageTitleRule).toContain('font-weight: var(--weight-role-page-title)');
    expect(roleSectionRule).toContain('font-size: var(--type-role-section)');
    expect(roleSectionRule).toContain('font-weight: var(--weight-role-section)');
    expect(roleBodyRule).toContain('font-size: var(--type-role-body)');
    expect(roleMetaRule).toContain('font-size: var(--type-role-meta)');
    expect(roleLabelRule).toContain('font-size: var(--type-role-label)');
    expect(roleCodeRule).toContain('font-family: var(--font-family-mono)');
    expect(roleCodeRule).toContain('font-size: var(--type-role-code)');
    expect(roleCounterRule).toContain('font-size: var(--type-role-counter)');

    expect(pageTitleRule).toContain('font-size: var(--type-role-page-title)');
    expect(pageTitleRule).toContain('font-weight: var(--weight-role-page-title)');
    expect(shellSectionRule).toContain('font-size: var(--type-role-section)');
    expect(pageSectionRule).toContain('font-size: var(--type-role-section)');

    expect(primaryValueRule).toContain('font-size: var(--type-role-counter)');
    expect(primaryValueRule).toContain('font-weight: var(--weight-role-counter)');
    expect(authoringValueRule).toContain('font-size: var(--type-role-counter)');

    expect(secondaryLabelRule).toContain('font-size: var(--type-role-label)');
    expect(secondaryLabelRule).toContain('font-weight: var(--weight-role-label)');
    expect(compareLabelRule).toContain('font-size: var(--type-secondary-label)');
    expect(fieldLabelRule).toContain('font-size: var(--type-role-label)');
    expect(fieldLabelRule).toContain('text-transform: uppercase');

    expect(pageDescriptionRule).toContain('font-size: var(--type-supporting)');
    expect(pageDescriptionRule).toContain('text-wrap: pretty');
    expect(pageSubtitleRule).toContain('font-size: var(--type-supporting)');
    expect(supportingRule).toContain('font-size: var(--type-role-body)');
    expect(topbarStatusRule).toContain('font-size: var(--type-supporting-meta)');
    expect(codeBlockRule).toContain('font-family: var(--font-family-mono)');
    expect(codeBlockRule).toContain('font-size: var(--type-role-code)');
  });
});
