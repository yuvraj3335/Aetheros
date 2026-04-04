// @vitest-environment jsdom

import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createFirstRunOperatorUiFixtures,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

async function expectGuardrails(container: HTMLElement, selectors: string[]): Promise<void> {
  await waitFor(() => {
    selectors.forEach((selector) => {
      expect(container.querySelector(selector), `Expected layout hook "${selector}" to be present`).not.toBeNull();
    });
  });
}

async function chooseComboboxOption(label: string | RegExp, optionName: string | RegExp): Promise<void> {
  const combobox = screen.getByRole('combobox', { name: label });
  await waitFor(() => expect(combobox).toBeEnabled());
  fireEvent.pointerDown(combobox, { button: 0, ctrlKey: false, pointerId: 1, pointerType: 'mouse' });
  fireEvent.click(await screen.findByRole('option', { name: optionName }));
}

describe('React operator UI visual guardrails', () => {
  beforeEach(() => {
    installOperatorUiMocks();
  });

  afterEach(() => {
    cleanup();
    resetOperatorUiTestState();
  });

  it('keeps the shared shell structure used by the calmer React UI', async () => {
    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    await expectGuardrails(container, [
      '.app-shell',
      '.sidebar',
      '.main-shell',
      '.topbar',
      '.page-shell[data-route-template="overview"]',
      '.sidebar-nav-section[data-nav-group="start"]',
      '.sidebar-nav-section[data-nav-group="reference"]',
      '.nav-link-meta',
      '.topbar-kicker',
      '.topbar-status-list',
      '.topbar-status-item',
    ]);
  });

  it('keeps the first-run dashboard hero and quieter operator rail layout hooks', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    await expectGuardrails(container, [
      '.dashboard-primary-workspace',
      '.dashboard-primary-layout',
      '.dashboard-story-shell',
      '.dashboard-story-main',
      '.dashboard-story-side',
      '.dashboard-first-run-hero',
      '.dashboard-first-log-panel',
      '.dashboard-first-run-paths',
      '.dashboard-primary-rail',
      '.dashboard-status-strip',
    ]);
  });

  it('keeps the configured dashboard runtime story and evidence layout hooks', async () => {
    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    await expectGuardrails(container, [
      '.dashboard-primary-workspace',
      '.dashboard-primary-layout',
      '.dashboard-story-shell.dashboard-runtime-shell',
      '.dashboard-story-main',
      '.dashboard-story-side',
      '.dashboard-story-stage',
      '.dashboard-evidence-surface',
      '.dashboard-next-step-panel',
      '.dashboard-status-strip',
    ]);
  });

  it('keeps the guided setup split-layout and workflow rails intact', async () => {
    const { container } = renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });

    await expectGuardrails(container, [
      '.setup-journey-band',
      '.setup-flow-layout',
      '.setup-flow-main',
      '.setup-flow-sidebar',
      '.setup-stage-card.authoring-primary-workspace',
      '.setup-stage-frame',
      '.setup-context-panel.workflow-rail-card',
      '.setup-step-rail',
      '.wizard-steps',
      '.workflow-action-row',
    ]);
  });

  it.each([
    {
      pathname: '/ui/',
      heading: 'Dashboard',
      selectors: [
        '.page-template-overview',
        '.page-header',
        '.dashboard-primary-workspace',
      ],
    },
    {
      pathname: '/ui/setup',
      heading: 'Setup',
      selectors: [
        '.page-template-authoring',
        '.page-template-split',
        '.page-template-main',
        '.page-template-rail',
        '.page-header',
        '.setup-flow-layout',
      ],
    },
    {
      pathname: '/ui/configuration',
      heading: 'Configuration',
      selectors: [
        '.contextual-subnav-shell',
        '.contextual-subnav',
        '.page-template-review',
        '.page-template-split',
        '.page-template-main',
        '.page-template-rail',
        '.page-header',
        '.configuration-review-layout',
      ],
    },
    {
      pathname: '/ui/channels',
      heading: 'Channels',
      selectors: [
        '.contextual-subnav-shell',
        '.contextual-subnav',
        '.page-template-operations',
        '.page-header',
        '.runtime-workspace-card.runtime-comparison-card',
      ],
    },
    {
      pathname: '/ui/outputs',
      heading: 'Outputs',
      selectors: [
        '.contextual-subnav-shell',
        '.contextual-subnav',
        '.page-template-authoring',
        '.page-template-split',
        '.page-template-main',
        '.page-template-rail',
        '.page-header',
        '.outputs-workflow-grid',
      ],
    },
    {
      pathname: '/ui/capabilities',
      heading: 'Capabilities',
      selectors: [
        '.page-template-discovery',
        '.page-template-split',
        '.page-template-main',
        '.page-template-rail',
        '.page-header',
        '.discovery-primary-layout',
      ],
    },
    {
      pathname: '/ui/recipes',
      heading: 'Recipes',
      selectors: [
        '.page-template-discovery',
        '.page-template-split',
        '.page-template-split-no-rail',
        '.page-template-main',
        '.page-header',
        '.recipe-library-workspace',
      ],
    },
    {
      pathname: '/ui/learn',
      heading: 'Guides & API',
      selectors: [
        '.page-template-discovery',
        '.page-template-split',
        '.page-template-main',
        '.page-template-rail',
        '.page-header',
        '.learn-api-workspace',
        '.learn-primary-layout',
      ],
    },
    {
      pathname: '/ui/events',
      heading: 'Event Inspector',
      selectors: [
        '.page-template-operations',
        '.page-header',
        '.runtime-inspector-workspace',
      ],
    },
  ])('keeps route $pathname on the shared alignment-grid wrappers', async ({ pathname, heading, selectors }) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await expectGuardrails(container, selectors);
  });

  it.each([
    {
      pathname: '/ui/channels',
      heading: 'Channels',
      selectors: [
        '.runtime-analytics-page',
        '.runtime-ops-strip',
        '.runtime-workspace-card.runtime-comparison-card.runtime-primary-workspace',
        '.runtime-ops-shell.channels-surface-grid',
        '.channel-surface-panel',
      ],
    },
    {
      pathname: '/ui/events',
      heading: 'Event Inspector',
      selectors: [
        '.runtime-analytics-page',
        '.runtime-ops-strip',
        '.runtime-workspace-card.runtime-inspector-card',
        '.runtime-inspector-workspace',
        '.runtime-surface-panel',
        '.runtime-inspector-sidebar-rail.runtime-ops-rail',
        '.runtime-event-list',
      ],
    },
    {
      pathname: '/ui/delivery',
      heading: 'Delivery & Controls',
      selectors: [
        '.runtime-analytics-page',
        '.runtime-ops-strip',
        '.runtime-workspace-card.runtime-delivery-card.runtime-primary-workspace',
        '.runtime-ops-shell.runtime-delivery-stack',
        '.delivery-channel-panel',
        '.runtime-table-inline',
      ],
    },
    {
      pathname: '/ui/spillover',
      heading: 'Spillover Ops',
      selectors: [
        '.runtime-analytics-page',
        '.runtime-ops-strip',
        '.runtime-workspace-card.runtime-spillover-card.runtime-primary-workspace',
        '.runtime-primary-layout.runtime-primary-layout-spillover',
        '.runtime-ops-rail.runtime-primary-rail',
      ],
    },
    {
      pathname: '/ui/metrics',
      heading: 'Metrics & Alerts',
      selectors: [
        '.runtime-analytics-page',
        '.runtime-ops-strip.runtime-ops-strip-metrics',
        '.runtime-workspace-card.runtime-metrics-card.runtime-primary-workspace',
        '.runtime-primary-layout.runtime-primary-layout-metrics',
        '.runtime-primary-main',
        '.runtime-ops-rail.runtime-primary-rail',
        '.runtime-endpoint-list',
      ],
    },
  ])('keeps runtime analytics route $pathname on the shared redesigned surface system', async ({ pathname, heading, selectors }) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await expectGuardrails(container, selectors);
  });

  it('keeps configuration review split into one dominant draft workspace with supporting evidence below', async () => {
    const { container } = renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });

    await expectGuardrails(container, [
      '.page-template-review-body.configuration-review-layout',
      '.authoring-focus-band',
      '.configuration-review-stage',
      '.authoring-section-stack',
      '.configuration-review-card',
      '.authoring-workspace-card.authoring-primary-workspace',
      '.authoring-sidebar-rail.authoring-support-rail',
      '.configuration-support-stack',
      '.configuration-interop-grid',
      '.configuration-interop-main',
      '.configuration-interop-rail',
      '.configuration-rules-layout',
      '.configuration-history-layout',
    ]);
  });

  it.each([
    {
      pathname: '/ui/outputs',
      heading: 'Outputs',
      selectors: [
        '.authoring-stat-strip',
        '.outputs-workflow-grid',
        '.authoring-workspace-card.authoring-primary-workspace',
        '.authoring-sidebar-rail.authoring-support-rail',
      ],
    },
    {
      pathname: '/ui/reuse',
      heading: 'Reusable Config',
      selectors: [
        '.authoring-workflow-grid',
        '.authoring-focus-band',
        '.reuse-draft-stage',
        '.authoring-library-shell',
        '.authoring-sidebar-rail.authoring-support-rail',
        '.authoring-workspace-card.authoring-primary-workspace',
      ],
    },
    {
      pathname: '/ui/processing',
      heading: 'Processing',
      selectors: [
        '.authoring-workflow-grid',
        '.authoring-focus-band',
        '.processing-draft-stage',
        '.authoring-library-shell',
        '.processing-preview-stage',
        '.authoring-sidebar-rail.authoring-support-rail',
        '.authoring-workspace-card.authoring-primary-workspace',
      ],
    },
  ])('keeps authoring route $pathname on the premium guided-surface system', async ({ pathname, heading, selectors }) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await expectGuardrails(container, selectors);
  });

  it.each([
    {
      pathname: '/ui/recipes',
      heading: 'Recipes',
      selectors: [
        '.discovery-stat-strip',
        '.discovery-primary-layout',
        '.recipe-library-workspace',
        '.recipe-collection-grid',
        '.recipe-selection-list',
        '.recipe-preview-panel',
        '.recipe-review-band',
        '.recipe-review-stage',
        '.recipe-guide-rail',
        '.recipe-guide-disclosure',
      ],
    },
    {
      pathname: '/ui/learn',
      heading: 'Guides & API',
      selectors: [
        '.discovery-stat-strip',
        '.discovery-primary-layout',
        '.learn-api-workspace',
        '.learn-workbench-grid',
        '.learn-question-stage',
        '.learn-endpoint-stage',
        '.learn-operation-stage',
        '.learn-guide-rail',
      ],
    },
    {
      pathname: '/ui/capabilities',
      heading: 'Capabilities',
      selectors: [
        '.discovery-stat-strip',
        '.discovery-primary-layout',
        '.capabilities-catalog-workspace',
        '.capabilities-catalog-overview',
        '.capabilities-category-grid',
        '.capabilities-category-card',
        '.capabilities-category-section',
        '.capabilities-category-sidebar',
        '.capabilities-guide-rail',
        '.capabilities-capability-row',
        '.capabilities-capability-context',
      ],
    },
  ])('keeps discovery route $pathname on the calmer overview/workflow layout', async ({ pathname, heading, selectors }) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await expectGuardrails(container, selectors);
  });

  it('keeps the simulator on the dominant-result workspace layout', async () => {
    const { container } = renderOperatorUiAt('/ui/simulator');

    await screen.findByRole('heading', { name: 'Payload Simulator' });
    await chooseComboboxOption('Recent event', /#103 POST \/checkout \[http.response\]/i);

    await expectGuardrails(container, [
      '.page-template-operations',
      '.simulator-page',
      '.simulator-layout',
      '.simulator-empty-workspace',
      '.simulator-empty-sequence',
      '.simulator-support-rail',
      '.simulator-input-card',
    ]);

    await chooseComboboxOption('Target output / template', /HTTP output: primary-http/i);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

    await expectGuardrails(container, [
      '.simulator-context-grid',
      '.simulator-evidence-stage',
      '.simulator-evidence-tab',
    ]);
  });
});
