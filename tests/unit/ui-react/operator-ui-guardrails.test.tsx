// @vitest-environment jsdom

import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createFirstRunNoTrafficOperatorUiFixtures,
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

const routeGuardrailContracts = [
  {
    pathname: '/ui/',
    heading: 'Dashboard',
    selectors: [
      '[data-slot="page-template-overview"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
    ],
  },
  {
    pathname: '/ui/setup',
    heading: 'Setup',
    selectors: [
      '[data-slot="page-template-authoring"][data-has-rail="false"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-header"]',
      'button[aria-current="step"]',
      '[data-slot="disclosure-section"]',
    ],
  },
  {
    pathname: '/ui/configuration',
    heading: 'Configuration',
    selectors: [
      '.contextual-subnav-shell',
      '[data-slot="contextual-subnav"]',
      '[data-slot="page-template-review"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-template-rail"]',
      '[data-slot="page-header"]',
      '[data-slot="table-container"]',
      '[data-slot="code-block"]',
    ],
  },
  {
    pathname: '/ui/channels',
    heading: 'Channels',
    selectors: [
      '.contextual-subnav-shell',
      '[data-slot="contextual-subnav"]',
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
      '[data-slot="surface-card"]',
    ],
  },
  {
    pathname: '/ui/outputs',
    heading: 'Outputs',
    selectors: [
      '.contextual-subnav-shell',
      '[data-slot="contextual-subnav"]',
      '[data-slot="page-template-authoring"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-template-rail"]',
      '[data-slot="page-header"]',
      '[data-slot="workflow-handoff"]',
    ],
  },
  {
    pathname: '/ui/capabilities',
    heading: 'Capabilities',
    selectors: [
      '[data-slot="page-template-discovery"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-template-rail"]',
      '[data-slot="page-header"]',
      'section[aria-label="Capability category navigator"]',
    ],
  },
  {
    pathname: '/ui/recipes',
    heading: 'Recipes',
    selectors: [
      '[data-slot="page-template-discovery"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-header"]',
      'section[aria-label="Recipe comparison collections"]',
    ],
  },
  {
    pathname: '/ui/learn',
    heading: 'Guides & API',
    selectors: [
      '[data-slot="page-template-discovery"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-template-rail"]',
      '[data-slot="page-header"]',
      '#api-explorer',
    ],
  },
  {
    pathname: '/ui/events',
    heading: 'Event Inspector',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="workflow-handoff"]',
      '[data-slot="metric-grid"]',
      '[data-slot="disclosure-section"]',
      '[data-slot="surface-card"]',
    ],
  },
  {
    pathname: '/ui/delivery',
    heading: 'Delivery & Controls',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
      '[data-slot="surface-card"]',
      '[data-slot="table-container"]',
    ],
  },
  {
    pathname: '/ui/spillover',
    heading: 'Spillover Ops',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
      '[data-slot="surface-card"]',
      '[data-slot="table-container"]',
    ],
  },
  {
    pathname: '/ui/metrics',
    heading: 'Metrics & Alerts',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
      '[data-slot="table-container"]',
      '[data-slot="disclosure-section"]',
    ],
  },
  {
    pathname: '/ui/reuse',
    heading: 'Reusable Config',
    selectors: [
      '[data-slot="page-template-authoring"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-template-rail"]',
      '[data-slot="page-header"]',
      '[data-slot="surface-card"]',
      '[data-slot="disclosure-section"]',
    ],
  },
  {
    pathname: '/ui/processing',
    heading: 'Processing',
    selectors: [
      '[data-slot="page-template-authoring"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-template-rail"]',
      '[data-slot="page-header"]',
      '[data-slot="surface-card"]',
      '[data-slot="disclosure-section"]',
    ],
  },
  {
    pathname: '/ui/simulator',
    heading: 'Payload Simulator',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
      '[data-slot="surface-card"]',
      '[data-slot="disclosure-section"]',
    ],
  },
] as const;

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
      '[data-slot="app-shell"]',
      '[data-slot="primary-sidebar"]',
      '.main-shell',
      '[data-slot="shell-topbar"]',
      '[data-route-template="overview"]',
      '.sidebar-nav-section[data-nav-group="start"]',
      '.sidebar-nav-section[data-nav-group="reference"]',
      '.nav-link-meta',
      '.topbar-status-list',
      '.topbar-status-item',
    ]);
  });

  it('keeps the first-run dashboard hero and quieter operator rail layout hooks', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures());

    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    await screen.findByRole('button', { name: 'Show partner presets' });

    await expectGuardrails(container, [
      '[data-slot="page-template-overview"]',
      'button[aria-label="Dismiss welcome"]',
      'section[aria-labelledby="dashboard-first-log-title"]',
      'button[aria-expanded="false"][aria-controls]',
      '[data-slot="metric-grid"]',
    ]);
  });

  it('keeps the configured dashboard runtime story and evidence layout hooks', async () => {
    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    await expectGuardrails(container, [
      '[data-slot="page-template-overview"]',
      'section[aria-labelledby="dashboard-latest-evidence-title"]',
      '[data-slot="metric-grid"]',
      '[data-slot="metric-card"]',
      '[data-slot="disclosure-section"]',
    ]);
  });

  it('keeps the guided setup on the single-column workflow layout', async () => {
    const { container } = renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });

    await expectGuardrails(container, [
      '[data-slot="page-template-authoring"][data-has-rail="false"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="disclosure-section"]',
      'button[aria-current="step"]',
    ]);
  });

  it.each(routeGuardrailContracts)('keeps route $pathname on stable migrated layout hooks', async ({ pathname, heading, selectors }) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await expectGuardrails(container, selectors);
  });

  it('keeps the simulator on the dominant-result workspace layout', async () => {
    const { container } = renderOperatorUiAt('/ui/simulator');

    await screen.findByRole('heading', { name: 'Payload Simulator' });
    await chooseComboboxOption('Recent event', /#103 POST \/checkout \[http.response\]/i);

    await expectGuardrails(container, [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="metric-grid"]',
      '[data-slot="disclosure-section"]',
    ]);

    await chooseComboboxOption('Target output / template', /HTTP output: primary-http/i);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

    await expectGuardrails(container, [
      '[role="tabpanel"]',
      '[role="tab"]',
      '[data-slot="code-block"]',
    ]);
  });
});
