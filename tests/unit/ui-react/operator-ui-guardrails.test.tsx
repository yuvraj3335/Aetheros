// @vitest-environment jsdom

import { cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createFirstRunNoTrafficOperatorUiFixtures,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

async function expectGuardrails(container: HTMLElement, selectors: readonly string[]): Promise<void> {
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
    heading: 'Overview',
    selectors: [
      '[data-slot="page-template-overview"]',
      '[data-slot="page-header"]',
      'section[aria-labelledby="dashboard-latest-evidence-title"]',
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
    heading: 'Advanced config',
    selectors: [
      '.contextual-subnav-shell',
      '[data-slot="contextual-subnav"]',
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="textarea"]',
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
    heading: 'Destinations',
    selectors: [
      '.contextual-subnav-shell',
      '[data-slot="contextual-subnav"]',
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[data-slot="table-container"]',
    ],
  },
  {
    pathname: '/ui/capabilities',
    heading: 'Capabilities',
    selectors: [
      '[data-slot="page-template-discovery"][data-has-lead="true"][data-has-rail="false"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-header"]',
      '[data-slot="capability-category-nav"]',
      '[data-slot="capability-workspace"]',
      '[data-slot="capability-row"]',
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
    heading: 'API reference',
    selectors: [
      '[data-slot="page-template-discovery"][data-has-rail="false"]',
      '[data-slot="page-template-body"]',
      '[data-slot="page-template-main"]',
      '[data-slot="page-header"]',
      '#api-explorer',
    ],
  },
  {
    pathname: '/ui/events',
    heading: 'Live events',
    selectors: [
      '[data-slot="events-page"]',
      '[data-slot="page-header"]',
      'input[aria-label="Search events"]',
      'button[aria-label^="Inspect event #"]',
    ],
  },
  {
    pathname: '/ui/delivery',
    heading: 'Delivery',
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
    heading: 'Spillover',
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
    heading: 'Metrics',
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
    heading: 'Shared templates',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
    ],
  },
  {
    pathname: '/ui/processing',
    heading: 'Processing',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
    ],
  },
  {
    pathname: '/ui/simulator',
    heading: 'Payload simulator',
    selectors: [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[aria-label="Target output / template"]',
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

    await screen.findByRole('heading', { name: 'Overview' });

    await expectGuardrails(container, [
      '[data-slot="app-shell"]',
      '[data-slot="primary-sidebar"]',
      '.main-shell',
      '[data-slot="shell-topbar"]',
      '[data-route-template="overview"]',
      '.sidebar-nav-section[data-nav-group="start"]',
      '.sidebar-nav-section[data-nav-group="reference"]',
      'button[aria-label="Open navigation"]',
    ]);
  });

  it('keeps the first-run dashboard hero and quieter operator rail layout hooks', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures());

    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    await screen.findByRole('heading', { name: 'Get started' });

    await expectGuardrails(container, [
      '[data-slot="page-template-overview"]',
      'button[aria-label="Dismiss welcome"]',
      'section[aria-labelledby="dashboard-first-log-title"]',
      'button[aria-label="Open supporting context"]',
    ]);
  });

  it('keeps the configured dashboard runtime story and evidence layout hooks', async () => {
    const { container } = renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });

    await expectGuardrails(container, [
      '[data-slot="page-template-overview"]',
      'section[aria-labelledby="dashboard-latest-evidence-title"]',
      '[data-slot="config-viewer"]',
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

    await screen.findByRole('heading', { name: 'Payload simulator' });
    await chooseComboboxOption('Recent event', /#103 POST \/checkout \[http.response\]/i);

    await expectGuardrails(container, [
      '[data-slot="page-template-operations"]',
      '[data-slot="page-header"]',
      '[aria-label="Target output / template"]',
    ]);

    await chooseComboboxOption('Target output / template', /HTTP output: primary-http/i);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

    await expectGuardrails(container, [
      '[role="tabpanel"]',
      '[role="tab"]',
      '[data-slot="config-viewer"]',
    ]);
  });
});
