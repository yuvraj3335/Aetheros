// @vitest-environment jsdom

import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createFirstRunOperatorUiFixtures,
  createFirstRunNoTrafficOperatorUiFixtures,
  createOperatorUiFixtures,
  getLatestEventSource,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

function apiErrorResponse(message: string, status = 503): Response {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'content-type': 'application/json',
    },
  });
}

const ASYNC_RETRY_TIMEOUT_MS = 4_000;

function expandDisclosure(name: string | RegExp, scope?: HTMLElement): void {
  const queries = scope ? within(scope) : screen;
  const button = queries.queryByRole('button', { name });
  if (button && button.getAttribute('aria-expanded') === 'false') {
    fireEvent.click(button);
  }
}

function expectComboboxSelection(name: string | RegExp, text: string | RegExp, scope?: HTMLElement): void {
  const queries = scope ? within(scope) : screen;
  expect(queries.getByRole('combobox', { name })).toHaveTextContent(text);
}

async function chooseComboboxOption(
  name: string | RegExp,
  optionName: string | RegExp,
  scope?: HTMLElement,
): Promise<void> {
  const queries = scope ? within(scope) : screen;
  const combobox = queries.getByRole('combobox', { name });
  await waitFor(() => expect(combobox).toBeEnabled());
  fireEvent.pointerDown(combobox, { button: 0, ctrlKey: false, pointerId: 1, pointerType: 'mouse' });
  fireEvent.click(await screen.findByRole('option', { name: optionName }));
}

describe('React operator UI pages', () => {
  beforeEach(() => {
    installOperatorUiMocks();
  });

  afterEach(() => {
    cleanup();
    resetOperatorUiTestState();
  });

  it('renders the dashboard route', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Dashboard' });
    await screen.findByRole('heading', { name: 'Quick paths' });
    expect(screen.getByRole('heading', { name: 'Traffic is flowing through PlugCore' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Latest captured event' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Core onboarding is complete' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Live events' })).toHaveAttribute('href', '/ui/events');
    expect(screen.getByText('Event Buffer')).toBeInTheDocument();
  });

  it('renders the first-run welcome when only local defaults are configured', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    expect(await screen.findByRole('heading', { name: 'Get Started' })).toBeInTheDocument();
    expect(screen.getByText('Upstream target')).toBeInTheDocument();
    expect(screen.getByText('http://127.0.0.1:8080')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Your first log' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show partner presets' })).toBeInTheDocument();
    expandDisclosure('Show partner presets');
    expect(screen.getByRole('link', { name: /Send to Datadog/i })).toHaveAttribute('href', '/ui/setup?welcome=datadog');
    expect(screen.getByRole('link', { name: 'Open Setup' })).toHaveAttribute('href', '/ui/setup');
  });

  it('keeps first evidence in focus when the newest captured event is still failing', async () => {
    const fixtures = createFirstRunOperatorUiFixtures();
    fixtures.recentEvents.events = [
      {
        ...fixtures.recentEvents.events[1],
        seq: 104,
        capturedAt: '2026-03-29T10:28:00.000Z',
      },
      fixtures.recentEvents.events[0],
      fixtures.recentEvents.events[2],
    ];

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Traffic is flowing through PlugCore' });

    const evidencePanel = screen.getByRole('heading', { name: 'Latest captured event' }).closest('section');
    expect(evidencePanel).not.toBeNull();
    expect(within(evidencePanel as HTMLElement).getByText(/POST \/checkout -> 502 \(http.error\)/i)).toBeInTheDocument();
    expect(within(evidencePanel as HTMLElement).getByText('http.error')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Open Setup' }).every((link) => link.getAttribute('href') === '/ui/setup')).toBe(true);
  });

  it('dismisses the first-run welcome and keeps it hidden after rerender', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Get Started' });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss welcome' }));
    expect(screen.queryByRole('heading', { name: 'Get Started' })).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Shipping is configured. Confirm live traffic next' })).toBeInTheDocument();

    cleanup();
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Dashboard' });
    expect(screen.queryByRole('heading', { name: 'Get Started' })).not.toBeInTheDocument();
  });

  it('hides the first-run welcome when remote destinations are already configured', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    expect(screen.queryByRole('heading', { name: 'Get Started' })).not.toBeInTheDocument();
  });

  it('renders the capabilities route', async () => {
    renderOperatorUiAt('/ui/capabilities');
    await screen.findByRole('heading', { name: 'Capabilities' });
    expect(await screen.findByRole('heading', { name: 'Browse by product area instead of reading the whole catalog top to bottom.' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Choose one route family, then scan its shipped rows.' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Guided Workflows' })).toBeInTheDocument();
    const categoryNavigator = screen.getByLabelText('Capability category navigator');
    const currentCategoryLink = within(categoryNavigator).getAllByRole('link').find((link) => link.getAttribute('aria-current') === 'location');
    expect(currentCategoryLink).not.toBeUndefined();
    expect(currentCategoryLink).toHaveAttribute('href', '/ui/capabilities#category-guided-workflows');
    expect(screen.getAllByRole('link', { name: 'Open Setup' }).every((link) => link.getAttribute('href') === '/ui/setup')).toBe(true);
    expect(screen.getAllByRole('link', { name: 'Browse Starter recipes' }).every((link) => link.getAttribute('href') === '/ui/recipes')).toBe(true);
    expect(screen.getAllByRole('link', { name: 'Open Guides & API' }).every((link) => link.getAttribute('href') === '/ui/learn')).toBe(true);
    expect(screen.getByText(/Guided setup keeps the five-minute promise/i)).toBeInTheDocument();
    expect(screen.getByText('Most dense area')).toBeInTheDocument();
    expect(screen.getByText('Why this area exists')).toBeInTheDocument();
  });

  it('keeps capability hash links mapped to the owning selected category', async () => {
    renderOperatorUiAt('/ui/capabilities#capability-file-outputs');

    await screen.findByRole('heading', { name: 'Capabilities' });
    expect(await screen.findByRole('heading', { name: 'Local Outputs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rolling File Outputs' })).toBeInTheDocument();
    const categoryNavigator = screen.getByLabelText('Capability category navigator');
    const activeCategoryLink = within(categoryNavigator).getAllByRole('link').find((link) => link.getAttribute('aria-current') === 'location');
    expect(activeCategoryLink).not.toBeUndefined();
    expect(activeCategoryLink).toHaveAttribute('href', '/ui/capabilities#category-local-outputs');
  });

  it('shows a retryable unavailable state on the capabilities route when the catalog request fails', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/capabilities' && method === 'GET'
        ? apiErrorResponse('capabilities unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/capabilities');

    await screen.findByRole('heading', { name: 'Capabilities' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Capability catalog unavailable.' })).toBeInTheDocument();
    });
    expect(screen.getByText(/could not load the capability catalog/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading capabilities' })).toBeInTheDocument();
  });

  it('renders the setup route', async () => {
    const { container } = renderOperatorUiAt('/ui/setup');
    await screen.findByRole('heading', { name: 'Setup' });
    expect(await screen.findByText('Move one safe draft from posture to review')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Current workflow' })).toBeInTheDocument();
    expect(container.querySelector('[data-slot="page-template-rail"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expandDisclosure('Show file fallback');
    expect(screen.getByLabelText('File path')).toBeInTheDocument();
  });

  it('hydrates the setup wizard from the live config and avoids duplicating the selected destination in preview', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });

    fireEvent.click(screen.getByRole('button', { name: /Remote Destination/i }));
    expectComboboxSelection('Destination type', 'HTTP');
    expect(screen.getByLabelText('Destination id')).toHaveValue('primary-http');
    expect(screen.getByLabelText('Destination URL')).toHaveValue('https://logs.example.com/v1/input');

    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    expandDisclosure('Show JSON preview');

    const jsonPreview = screen.getByRole('heading', { name: 'JSON Preview' }).closest('section');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview?.textContent?.match(/"id": "primary-http"/g) ?? []).toHaveLength(1);
  });

  it('keeps the setup review summary ahead of raw config evidence', async () => {
    renderOperatorUiAt('/ui/setup?welcome=datadog');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });

    fireEvent.click(screen.getByRole('button', { name: /Review/i }));

    const applySummaryHeading = await screen.findByRole('heading', { name: 'Apply summary' });
    const jsonPreviewHeading = await screen.findByRole('heading', { name: 'JSON Preview' });
    expect(applySummaryHeading.compareDocumentPosition(jsonPreviewHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('[data-slot="page-template-authoring"]')).toHaveAttribute('data-has-rail', 'false');
  });

  it('keeps keyboard focus on the active wizard step when moving through the setup flow', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });

    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Step 2 of 7: Local Outputs/i })).toHaveFocus();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Step 1 of 7: Basics/i })).toHaveFocus();
    });
  });

  it('supports arrow-key navigation across setup wizard steps', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    const firstStep = await screen.findByRole('button', { name: /Step 1 of 7: Basics/i });

    firstStep.focus();
    fireEvent.keyDown(firstStep, { key: 'ArrowRight' });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Step 2 of 7: Local Outputs/i })).toHaveFocus();
    });
    expandDisclosure('Show file fallback');
    expect(screen.getByLabelText('File path')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /Step 2 of 7: Local Outputs/i }), { key: 'End' });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Step 7 of 7: Review/i })).toHaveFocus();
      expect(screen.getByRole('heading', { name: 'JSON Preview' })).toBeInTheDocument();
      expect(screen.getByRole('heading', { name: 'Apply summary' })).toBeInTheDocument();
    });
  });

  it('keeps a persistent next-step handoff after the setup draft is applied', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });
    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply Setup' }));

    expect(await screen.findByRole('button', { name: 'Guided setup applied successfully' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Send one request through PlugCore now' })).toBeInTheDocument();
    expect(screen.getByText('curl -i http://127.0.0.1:3000/')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Live events' })).toHaveAttribute('href', '/ui/events');
  });

  it('blocks the setup wizard until the current config is available', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/config' && method === 'GET'
        ? apiErrorResponse('config unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    expect(await screen.findByRole('heading', { name: 'Current config unavailable' }, { timeout: 4_000 })).toBeInTheDocument();
    expect(screen.getByText(/guided setup waits for the live config/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading config' })).toBeInTheDocument();
    expect(screen.queryByText('Current workflow')).not.toBeInTheDocument();
  });

  it('renders contextual help for setup fields with learn-more links', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expandDisclosure('Show file fallback');

    fireEvent.click(screen.getByRole('button', { name: 'Help for File path' }));

    const helpPopover = screen.getByRole('note');
    expect(within(helpPopover).getByText('Local Outputs')).toBeInTheDocument();
    expect(within(helpPopover).getByText('Rolling File Outputs')).toBeInTheDocument();
    expect(within(helpPopover).getByText(/File outputs give operators a local safety net/i)).toBeInTheDocument();
    expect(within(helpPopover).getByRole('link', { name: 'Learn more' })).toHaveAttribute(
      'href',
      '/ui/capabilities#capability-file-outputs',
    );
  });

  it('lets keyboard users dismiss setup help popovers with Escape and restores focus to the trigger', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expandDisclosure('Show file fallback');

    const helpButton = screen.getByRole('button', { name: 'Help for File path' });
    fireEvent.click(helpButton);

    const helpLink = within(screen.getByRole('note')).getByRole('link', { name: 'Learn more' });
    helpLink.focus();
    fireEvent.keyDown(helpLink, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('note')).not.toBeInTheDocument();
      expect(helpButton).toHaveFocus();
    });
  });

  it('writes audit preview fields the runtime actually uses', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });
    fireEvent.click(screen.getByRole('button', { name: /Audit/i }));
    expandDisclosure('Show capture posture');

    await chooseComboboxOption('Audit channel enabled', 'yes');
    await chooseComboboxOption('Capture response bodies', 'yes');
    await chooseComboboxOption('Capture error details', 'no');

    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    expandDisclosure('Show JSON preview');

    const jsonPreview = screen.getByRole('heading', { name: 'JSON Preview' }).closest('section');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview).toHaveTextContent(/"audit"/);
    expect(jsonPreview).toHaveTextContent(/"enabled": true/);
    expect(jsonPreview).toHaveTextContent(/"response": \{\s*"enabled": true,\s*"body": true/s);
    expect(jsonPreview).toHaveTextContent(/"error": \{\s*"enabled": false/s);
    expect(jsonPreview).not.toHaveTextContent(/"errors"/);
  });

  it('disables inherited file output in the setup preview when file logging is turned off', async () => {
    const fixtures = createOperatorUiFixtures();
    fixtures.config.plugins.logging.config.outputs.file = {
      enabled: true,
      path: './logs/inherited.log',
      frequency: 'hourly',
      maxFiles: 7,
    };
    fixtures.plugin.config.outputs.file = {
      enabled: true,
      path: './logs/inherited.log',
      frequency: 'hourly',
      maxFiles: 7,
    };

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    await chooseComboboxOption('File logging enabled', 'no');
    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    expandDisclosure('Show JSON preview');

    const jsonPreview = screen.getByRole('heading', { name: 'JSON Preview' }).closest('section');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview).toHaveTextContent(/"file"/);
    expect(jsonPreview).toHaveTextContent(/"enabled": false/);
    expect(jsonPreview).toHaveTextContent(/"path": "\.\/logs\/inherited\.log"/);
  });

  it('disables inherited audit config in the setup preview when audit is turned off', async () => {
    const fixtures = createOperatorUiFixtures();
    fixtures.config.plugins.logging.config.audit = {
      enabled: true,
      preset: 'compliance',
      capture: {
        response: {
          enabled: true,
          body: true,
        },
        error: {
          enabled: true,
        },
      },
    };
    fixtures.plugin.config.audit = {
      enabled: true,
      preset: 'compliance',
      capture: {
        response: {
          enabled: true,
          body: true,
        },
        error: {
          enabled: true,
        },
      },
    };

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: 'Current workflow' });
    fireEvent.click(screen.getByRole('button', { name: /Audit/i }));
    await chooseComboboxOption('Audit channel enabled', 'no');
    fireEvent.click(screen.getByRole('button', { name: /Review/i }));
    expandDisclosure('Show JSON preview');

    const jsonPreview = screen.getByRole('heading', { name: 'JSON Preview' }).closest('section');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview).toHaveTextContent(/"audit"/);
    expect(jsonPreview).toHaveTextContent(/"enabled": false/);
    expect(jsonPreview).toHaveTextContent(/"preset": "compliance"/);
  });

  it('renders the recipes route with category-led comparison and one review workspace', async () => {
    renderOperatorUiAt('/ui/recipes');

    await screen.findByRole('heading', { name: 'Recipes' });
    expect(await screen.findByRole('heading', { name: 'Pick the job before you inspect the JSON' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Compare the shortlist before you apply' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reviewing now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customize JSON before applying' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Review and apply' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Open API & help' }).every((link) => link.getAttribute('href') === '/ui/learn#question-index')).toBe(true);
  });

  it('renders the Learn route as a single-purpose question desk with one live API workspace', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'Guides & API' });
    expect(screen.getByRole('heading', { name: 'Start with the question, stay with the live route' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Start from the operator question' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Inspect the live admin endpoint' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open question index' })).toHaveAttribute('href', '/ui/learn#question-index');
    expect(await screen.findByText(/how do i call get \/health\?/i)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Five-minute guided paths' })).not.toBeInTheDocument();
    expect(screen.queryByText('Env-var example')).not.toBeInTheDocument();
    expect(screen.queryByText('YAML example')).not.toBeInTheDocument();
  });

  it('focuses a hashed Learn endpoint inside the subordinate API workspace', async () => {
    renderOperatorUiAt('/ui/learn#api-listRecipes');

    await screen.findByRole('heading', { name: 'Guides & API' });
    expect(await screen.findByRole('heading', { name: 'GET /recipes' })).toBeInTheDocument();
    expect(screen.getAllByText(/GET \/recipes/).length).toBeGreaterThan(0);
  });

  it('filters the Learn how-to index and executes a Try It request from the API explorer', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'Guides & API' });
    fireEvent.change(screen.getByPlaceholderText('datadog audit recent events simulate'), {
      target: { value: 'audit' },
    });

    expect(await screen.findByText(/enable compliance audit logging/i)).toBeInTheDocument();
    expect(screen.queryByText(/ship logs to Datadog/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('health metrics events rules'), {
      target: { value: 'health' },
    });

    expect(await screen.findByRole('button', { name: /GET \/health/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /GET \/health/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Try GET /health' }));

    expect(await screen.findByText(/Last response:/i)).toHaveTextContent('200');
    expect(screen.getAllByText(/"status": "ok"/).length).toBeGreaterThan(0);
  });

  it('shows a no-results state in the Learn API explorer instead of stale endpoint details', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'Guides & API' });
    expect((await screen.findAllByText('Open Swagger UI')).length).toBeGreaterThan(0);
    fireEvent.change(screen.getByPlaceholderText('health metrics events rules'), {
      target: { value: 'no-such-endpoint' },
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'No matching endpoints' })).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Filter hides every endpoint' })).toBeInTheDocument();
    expect(screen.getByText(/clear the endpoint filter to restore the live request preview and try it controls/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Try / })).not.toBeInTheDocument();
  });

  it('shows a retryable unavailable state in the Learn API explorer when the OpenAPI contract cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/api-docs/json' && method === 'GET'
        ? apiErrorResponse('openapi unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'Guides & API' });
    expect(await screen.findByRole('heading', { name: 'Live API metadata unavailable' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry loading API endpoints' })).toHaveLength(1);
  });

  it('applies a recipe from the recipes route', async () => {
    renderOperatorUiAt('/ui/recipes');

    await screen.findByRole('heading', { name: 'Recipes' });
    fireEvent.click(await screen.findByRole('button', { name: /Ship to a destination/i }));
    fireEvent.click(await screen.findByRole('button', { name: 'Apply Send to Datadog' }));

    expect(await screen.findByRole('button', { name: 'Send to Datadog recipe applied.' })).toBeInTheDocument();
  });

  it('prefills the setup wizard when opened from a first-run Datadog path', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/setup?welcome=datadog');

    await screen.findByRole('heading', { name: 'Setup' });
    expect(await screen.findByRole('heading', { name: 'Datadog path loaded' })).toBeInTheDocument();
    expect(screen.getAllByText(/remote-destination step is prefilled with the Datadog profile/i)[0]).toBeInTheDocument();
    expect(screen.getAllByText('Step 3 of 7')[0]).toBeInTheDocument();
    expectComboboxSelection('Destination type', 'HTTP');
    expect(screen.getByLabelText('Destination URL')).toHaveValue('https://http-intake.logs.datadoghq.com/api/v2/logs');
    expect(screen.getByDisplayValue('datadog')).toBeInTheDocument();
    expect(screen.getByDisplayValue('dd-api-key')).toBeInTheDocument();
    expect(screen.getByDisplayValue('DD_API_KEY')).toBeInTheDocument();
  });

  it('shows operator-friendly dashboard fallback states when logging runtime requests fail', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    expect(await screen.findByRole('heading', { name: 'Channel posture' })).toBeInTheDocument();
    expandDisclosure('Show channel posture');
    expect(await screen.findByText(/could not load default and audit channel posture/i, {}, { timeout: 4_000 })).toBeInTheDocument();

    const loggingMetric = screen.getByText('Logging Plugin').closest('article');
    expect(loggingMetric).not.toBeNull();
    expect(within(loggingMetric as HTMLElement).getByText('Unavailable')).toBeInTheDocument();
    expect(within(loggingMetric as HTMLElement).getByText(/runtime detail unavailable/i)).toBeInTheDocument();
  });

  it('shows a clear recent-event error state in the first-run welcome when the buffer request fails', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events/recent' && method === 'GET'
        ? apiErrorResponse('recent events unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Get Started' });

    const firstLogPanel = screen.getByRole('heading', { name: 'Your first log' }).closest('section');
    expect(firstLogPanel).not.toBeNull();
    expect(await within(firstLogPanel as HTMLElement).findByText('Recent events unavailable')).toBeInTheDocument();
    expect(within(firstLogPanel as HTMLElement).getByText('Attention needed')).toBeInTheDocument();
    expect(within(firstLogPanel as HTMLElement).getByRole('button', { name: 'Retry loading preview' })).toBeInTheDocument();
  });

  it('renders the channels route', async () => {
    renderOperatorUiAt('/ui/channels');
    await screen.findByRole('heading', { name: 'Channels' });
    expect(await screen.findByRole('heading', { name: 'Channel comparison' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Default' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Audit' })).toBeInTheDocument();
    expect(screen.getByText('Delivery health')).toBeInTheDocument();
    expect(screen.getByText(/Remote destinations/i)).toBeInTheDocument();
    expect(screen.getByText('Sampling policy')).toBeInTheDocument();
  });

  it('shows a retryable unavailable state on the channels route when runtime data cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/channels');

    await screen.findByRole('heading', { name: 'Channels' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Channel runtime unavailable.' })).toBeInTheDocument();
    });
    expect(screen.getByText(/could not load live channel posture/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading channels' })).toBeInTheDocument();
  });

  it('renders the outputs route', async () => {
    const { container } = renderOperatorUiAt('/ui/outputs');
    await screen.findByRole('heading', { name: 'Outputs' });
    expect(await screen.findByRole('heading', { name: 'Inspect live destinations before you change routing' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add destination' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add destination draft' })).not.toBeInTheDocument();
    expect(screen.getByText('Live destination inventory')).toBeInTheDocument();
    expect(container.querySelector('[data-slot="page-template-rail"]')).toBeNull();
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
    expect(container.querySelector('[data-slot="table-container"]')).not.toBeNull();
  });

  it('shows a clear unavailable state on the outputs route when runtime data cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/outputs');

    await screen.findByRole('heading', { name: 'Outputs' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Destination runtime unavailable.' })).toBeInTheDocument();
    }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: 'Retry loading destinations' })).toBeInTheDocument();
    expect(screen.queryByText('No remote outputs configured.')).not.toBeInTheDocument();
  });

  it('offers empty-state quick starts on the outputs route when no remote destinations exist', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/outputs');

    await screen.findByRole('heading', { name: 'Outputs' });
    expect(await screen.findByRole('heading', { name: 'Create the first remote destination' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Add destination' })).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'No remote outputs configured.' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add first destination' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add first destination' }));

    expect(await screen.findByRole('heading', { name: 'Add destination draft' })).toBeInTheDocument();
    expectComboboxSelection('Destination type', 'HTTP destination');
  });

  it('applies a destination draft from the outputs route', async () => {
    renderOperatorUiAt('/ui/outputs');

    await screen.findByRole('heading', { name: 'Outputs' });
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Loading config...' })).not.toBeInTheDocument();
    });

    const addDestinationButton = screen.queryByRole('button', { name: 'Add destination' });
    if (addDestinationButton) {
      await waitFor(() => {
        expect(addDestinationButton).toBeEnabled();
      });
      fireEvent.click(addDestinationButton);
    } else {
      const addFirstDestinationButton = screen.queryByRole('button', { name: 'Add first destination' });
      if (addFirstDestinationButton) {
        fireEvent.click(addFirstDestinationButton);
      } else {
        throw new Error('Expected an Outputs draft CTA to be available');
      }
    }

    await screen.findByRole('heading', { name: 'Add destination draft' });
    fireEvent.change(screen.getByLabelText('Destination ID'), {
      target: {
        value: 'backup-http',
      },
    });
    fireEvent.change(screen.getByLabelText('Destination URL'), {
      target: {
        value: 'https://backup.example.com/v1/input',
      },
    });

    const previewCard = (await screen.findByRole('heading', { name: 'Review the merged config' })).closest('[data-slot="disclosure-section"]');
    expect(previewCard).not.toBeNull();
    expandDisclosure('Show merged config preview', previewCard as HTMLElement);
    expect(previewCard).toHaveTextContent(/backup-http/);
    expect(previewCard).toHaveTextContent(/backup\.example\.com/);
    expect(previewCard?.querySelector('[data-slot="code-block"]')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Apply destination' }));

    expect(await screen.findByRole('button', { name: 'Destination applied.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add destination draft' })).not.toBeInTheDocument();
    });
  });

  it('renders the event inspector route', async () => {
    renderOperatorUiAt('/ui/events');
    await screen.findByRole('heading', { name: 'Event Inspector' });
    expect(await screen.findByRole('heading', { name: 'Traffic is flowing. Review destinations next' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Destinations' })).toHaveAttribute('href', '/ui/outputs');
    expect(screen.getByRole('heading', { name: 'Evidence workspace' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recent evidence' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Selected payload' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Show advanced filters' })).toBeInTheDocument();
    await screen.findByRole('button', { name: /Inspect event #103 POST \/checkout/i });
    fireEvent.change(screen.getByPlaceholderText('status 500 checkout auth'), { target: { value: 'timeout' } });
    expect(await screen.findByRole('button', { name: /Inspect event #102 POST \/checkout/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Inspect event #103 POST \/checkout/i })).not.toBeInTheDocument();
  });

  it('renders the selected payload preview for matched events', async () => {
    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Event Inspector' });
    const eventButton = await screen.findByRole('button', { name: /Inspect event #102 POST \/checkout/i });
    fireEvent.click(eventButton);

    expect(eventButton).toHaveAttribute('aria-pressed', 'true');
    const selectedPayloadPanel = screen.getByRole('heading', { name: 'Selected payload' }).closest('section');
    expect(selectedPayloadPanel).not.toBeNull();
    expect(within(selectedPayloadPanel as HTMLElement).getByText(/Event #102 in the current matched slice/i)).toBeInTheDocument();
    expect(within(selectedPayloadPanel as HTMLElement).getByText('/checkout')).toBeInTheDocument();
    expect(within(selectedPayloadPanel as HTMLElement).getByText(/upstream timeout/i)).toBeInTheDocument();
    expect(within(selectedPayloadPanel as HTMLElement).getByText('Stored exactly as emitted')).toBeInTheDocument();
    expect((selectedPayloadPanel as HTMLElement).querySelector('[data-slot="code-block"]')).not.toBeNull();
  });

  it('renders the payload simulator route', async () => {
    renderOperatorUiAt('/ui/simulator');
    await screen.findByRole('heading', { name: 'Payload Simulator' });
    expect(screen.getByText('Simulator input')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Replay live traffic or shape a guided sample' })).toBeInTheDocument();
    expectComboboxSelection('Target output / template', /Routing summary only/i);
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument();
  });

  it('updates the simulator recent-event picker from live SSE traffic', async () => {
    renderOperatorUiAt('/ui/simulator');
    await screen.findByRole('heading', { name: 'Payload Simulator' });

    const source = getLatestEventSource();
    source.emit('events', {
      snapshot: false,
      recent: {
        ok: true,
        events: [
          {
            seq: 104,
            capturedAt: '2026-03-29T10:28:00.000Z',
            channel: 'default',
            eventType: 'http.response',
            level: 'info',
            method: 'GET',
            path: '/orders',
            statusCode: 201,
            durationMs: 24,
            event: { message: 'order created', tenant: 'acme' },
          },
        ],
        stats: {
          enabled: true,
          bufferSize: 120,
          currentCount: 4,
          totalCaptured: 19,
          oldestSeq: 101,
          newestSeq: 104,
        },
      },
    });

    const recentEventCombobox = screen.getByRole('combobox', { name: 'Recent event' });
    await waitFor(() => expect(recentEventCombobox).toBeEnabled());
    fireEvent.pointerDown(recentEventCombobox, { button: 0, ctrlKey: false, pointerId: 1, pointerType: 'mouse' });
    await waitFor(() => {
      expect(screen.getByRole('option', { name: /#104 GET \/orders \[http.response\]/i })).toBeInTheDocument();
    });
  });

  it('renders simulator previews from the runtime response payload', async () => {
    renderOperatorUiAt('/ui/simulator');
    await screen.findByRole('heading', { name: 'Payload Simulator' });
    await chooseComboboxOption('Recent event', /#103 POST \/checkout \[http.response\]/i);
    await chooseComboboxOption('Target output / template', /HTTP output: primary-http/i);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

    expect(await screen.findByRole('heading', { name: 'Run facts' })).toBeInTheDocument();

    const tabPanel = await screen.findByRole('tabpanel');
    expect(screen.getByRole('tab', { name: /Destination payload/i })).toHaveAttribute('aria-selected', 'true');
    expect(tabPanel).toHaveTextContent(/primary-http/);

    fireEvent.click(screen.getByRole('tab', { name: /Canonical event/i }));
    expect(await screen.findByRole('heading', { name: 'Canonical event preview' })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveTextContent(/"message": "checkout completed"/);

    fireEvent.click(screen.getByRole('tab', { name: /Schema-shaped event/i }));
    expect(await screen.findByRole('heading', { name: 'Schema-shaped preview' })).toBeInTheDocument();
    expect(screen.getByRole('tabpanel')).toHaveTextContent(/"request": \{/);
  });

  it('surfaces clear-buffer failures on the event inspector instead of showing a success toast', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events' && method === 'DELETE'
        ? apiErrorResponse('clear failed')
        : null
    ));

    renderOperatorUiAt('/ui/events');
    await screen.findByRole('heading', { name: 'Event Inspector' });

    fireEvent.click(screen.getByRole('button', { name: 'Clear Buffer' }));

    expect(await screen.findByRole('button', { name: 'clear failed' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recent events cleared' })).not.toBeInTheDocument();
  });

  it('shows retry actions inline when the event inspector cannot load the recent-event buffer', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events/recent' && method === 'GET'
        ? apiErrorResponse('recent events unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Event Inspector' });
    expect(await screen.findByRole('heading', { name: 'Recent events unavailable' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).toBeInTheDocument();
    expect(await screen.findAllByRole('button', { name: 'Retry loading events' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).not.toHaveLength(0);
  });

  it('renders the delivery route', async () => {
    renderOperatorUiAt('/ui/delivery');
    await screen.findByRole('heading', { name: 'Delivery & Controls' });
    expect(await screen.findByText('Tracked Destinations')).toBeInTheDocument();
    expect(screen.getByText('Retrying Or Degraded')).toBeInTheDocument();
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Pause all' })).toBeInTheDocument();
    expect(document.querySelector('[data-slot="metric-card"]')).not.toBeNull();
  });

  it('fans out delivery bulk actions to valid transport and sink payloads', async () => {
    const actionBodies: Record<string, unknown>[] = [];
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging/runtime/actions/pause' && method === 'POST' && typeof init?.body === 'string') {
        actionBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return null;
    });

    renderOperatorUiAt('/ui/delivery');

    await screen.findByRole('heading', { name: 'Delivery & Controls' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pause all' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pause all' }));

    await waitFor(() => {
      expect(actionBodies).toHaveLength(3);
    });
    expect(actionBodies).toEqual(expect.arrayContaining([
      { channel: 'default', transport: 'http' },
      { channel: 'default', transport: 'otlp' },
      { channel: 'default', sinkId: 'buffered-sink' },
    ]));
  });

  it('shows a clear unavailable state on the delivery route when runtime data cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/delivery');

    await screen.findByRole('heading', { name: 'Delivery & Controls' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Delivery runtime unavailable.' })).toBeInTheDocument();
    }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: 'Retry loading delivery' })).toBeInTheDocument();
  });

  it('renders the spillover route', async () => {
    renderOperatorUiAt('/ui/spillover');
    await screen.findByRole('heading', { name: 'Spillover Ops' });
    await screen.findByText('Destination posture');
    expect(screen.getByText('Backlog Items')).toBeInTheDocument();
    expect(screen.getByText('Recovery posture')).toBeInTheDocument();
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
  });

  it('renders the spillover route when compatibility destinations are absent', async () => {
    const fixtures = createOperatorUiFixtures();
    delete (fixtures.plugin.runtime.spilloverOperations as { destinations?: unknown[] }).destinations;

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/spillover');

    await screen.findByRole('heading', { name: 'Spillover Ops' });
    expect(await screen.findByText('Recovery posture')).toBeInTheDocument();
    expect(await screen.findByText('Destination posture')).toBeInTheDocument();
  });

  it('targets spillover sink actions with sink ids instead of invalid sink transport payloads', async () => {
    const fixtures = createOperatorUiFixtures();
    const actionBodies: Record<string, unknown>[] = [];
    fixtures.plugin.runtime.spilloverOperations.destinations.push({
      id: 'buffered-destination',
      destinationId: 'buffered-destination',
      channel: 'default',
      transport: 'sinks',
      sinkId: 'buffered-sink',
      spilloverEnabled: true,
      spilloverItems: 3,
      spilloverBytes: 1024,
      status: 'backlogged',
    });

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging/runtime/actions/replay' && method === 'POST' && typeof init?.body === 'string') {
        actionBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }
      return null;
    });
    renderOperatorUiAt('/ui/spillover');

    await screen.findByRole('heading', { name: 'Spillover Ops' });
    const sinkRowCell = (await screen.findAllByText('buffered-destination')).find((node) => node.closest('tr'));
    expect(sinkRowCell).not.toBeUndefined();
    const sinkRow = sinkRowCell?.closest('tr');
    expect(sinkRow).not.toBeNull();

    fireEvent.click(within(sinkRow as HTMLElement).getByRole('button', { name: 'Replay' }));

    await waitFor(() => {
      expect(actionBodies).toEqual(expect.arrayContaining([
        { channel: 'default', sinkId: 'buffered-sink', destinationId: 'buffered-destination' },
      ]));
    });
  });

  it('renders the metrics route', async () => {
    renderOperatorUiAt('/ui/metrics');
    await screen.findByRole('heading', { name: 'Metrics & Alerts' });
    await screen.findByText('Per-Destination Telemetry');
    expect(screen.getByText('Needs Attention')).toBeInTheDocument();
    expect(screen.getByText('Scrape Endpoints')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show PromQL rules' }));
    expect(screen.getByText('Queue depth warning')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="table-container"]')).not.toBeNull();
    expect(screen.getAllByText('GET /metrics').length).toBeGreaterThan(0);
  });

  it('shows a retryable metrics unavailable state when telemetry cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/metrics/json' && method === 'GET'
        ? apiErrorResponse('metrics unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics & Alerts' });
    expect(await screen.findByRole('heading', { name: 'Metrics unavailable.' })).toBeInTheDocument();
    expect(screen.getByText(/could not load delivery telemetry/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading metrics' })).toBeInTheDocument();
  });

  it('surfaces alert posture outages separately from the metrics snapshot', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/metrics/alerts' && method === 'GET'
        ? apiErrorResponse('alerts unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics & Alerts' });
    expect(await screen.findByRole('heading', { name: 'Alert posture unavailable' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).toBeInTheDocument();
    expect(screen.getByText(/could not load threshold guidance for this metrics snapshot/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading alerts' })).toBeInTheDocument();
  });

  it('renders the reusable config route', async () => {
    renderOperatorUiAt('/ui/reuse');
    await screen.findByRole('heading', { name: 'Reusable Config' });
    await screen.findByRole('heading', { name: 'Reusable library' });
    expect(await screen.findByRole('button', { name: 'Create reusable asset' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Reusable library' })).toBeInTheDocument();
    expect(screen.queryByText('Create or update reusable config')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply reusable config' })).not.toBeInTheDocument();
  });

  it('keeps reusable-config apply actions disabled until the draft has a valid name and JSON body', async () => {
    renderOperatorUiAt('/ui/reuse');

    await screen.findByRole('heading', { name: 'Reusable Config' });
    fireEvent.click(await screen.findByRole('button', { name: 'Create reusable asset' }));

    await screen.findByText('Create or update reusable config');
    expect(screen.getByRole('button', { name: 'Apply reusable config' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Reusable config JSON'), {
      target: { value: '{"headers":{"x-env":"prod"}}' },
    });

    expect(
      await screen.findAllByText(/provide a name or sink type before previewing this reusable config/i),
    ).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Apply reusable config' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name / type'), {
      target: { value: 'datadog-shared' },
    });

    expect(screen.getByRole('button', { name: 'Apply reusable config' })).toBeEnabled();
  });

  it('opens reusable JSON review only when requested', async () => {
    renderOperatorUiAt('/ui/reuse');

    await screen.findByRole('heading', { name: 'Reusable Config' });
    expect(screen.queryByText('Review reusable JSON')).not.toBeInTheDocument();

    fireEvent.click((await screen.findAllByRole('button', { name: 'Review JSON' }))[0]);

    expect(await screen.findByText('Review reusable JSON')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Back to library' }));
    expect(screen.queryByText('Review reusable JSON')).not.toBeInTheDocument();
  });

  it('shows a retryable unavailable state on the reusable-config route when the live config cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/reuse');

    await screen.findByRole('heading', { name: 'Reusable Config' });
    expect(await screen.findByRole('heading', { name: 'Logging config unavailable.' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading reusable config' })).toBeInTheDocument();
  });

  it('renders the processing route', async () => {
    renderOperatorUiAt('/ui/processing');
    await screen.findByRole('heading', { name: 'Processing' });
    expect(await screen.findByRole('button', { name: 'Create processing asset' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Open privacy preview' })).toBeInTheDocument();
    expect(await screen.findByText('Processing library')).toBeInTheDocument();
    expect(screen.queryByText('Create or update processing assets')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Privacy preview' })).not.toBeInTheDocument();
  });

  it('keeps processing apply actions disabled until the draft has a valid name and JSON body', async () => {
    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    fireEvent.click(await screen.findByRole('button', { name: 'Create processing asset' }));

    await screen.findByText('Create or update processing assets');
    expect(screen.getByRole('button', { name: 'Apply processing config' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Template / profile JSON'), {
      target: { value: '{"staticFields":{"team":"payments"}}' },
    });

    expect(
      await screen.findAllByText(/provide a profile or template name before previewing this processing config/i),
    ).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Apply processing config' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'payments-enrichment' },
    });

    expect(screen.getByRole('button', { name: 'Apply processing config' })).toBeEnabled();
  });

  it('opens privacy preview only when requested on the processing route', async () => {
    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(screen.queryByRole('heading', { name: 'Privacy preview' })).not.toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Open privacy preview' }));

    expect(await screen.findAllByRole('heading', { name: 'Privacy preview' })).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Hide preview' })).toBeInTheDocument();
  });

  it('shows a retryable unavailable state on the processing route when the live config cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(await screen.findByRole('heading', { name: 'Logging config unavailable.' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading processing config' })).toBeInTheDocument();
  });

  it('renders the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');
    await screen.findByRole('heading', { name: 'Configuration' });
    expect(screen.getByText('Validate, apply, or export from one rail')).toBeInTheDocument();
    expect(screen.getByText('Logging config draft')).toBeInTheDocument();
    expect(screen.getByText(/The rail stays focused on the live revision decision/i)).toBeInTheDocument();
    expect((await screen.findAllByText('rule-checkout')).length).toBeGreaterThan(0);
    expect((await screen.findAllByText('logging-cfg-3')).length).toBeGreaterThan(0);
    expect(screen.getByText('Revision controls')).toBeInTheDocument();
  });

  it('previews config imports and exports on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    const importFile = new File(['[OUTPUT]\n  Name datadog\n'], 'fluentbit.conf', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Import config file'), {
      target: {
        files: [importFile],
      },
    });

    expect(await screen.findByDisplayValue(/\[OUTPUT\]/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Translate config' }));

    expect(await screen.findByText(/imported-fluentbit/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Load into editor' }));
    expect((await screen.findAllByDisplayValue(/imported-fluentbit/i)).length).toBeGreaterThan(0);

    expect(await screen.findByText(/datadog\/primary-http/i)).toBeInTheDocument();
    expect(await screen.findByText(/Generic HTTP outputs were skipped/i)).toBeInTheDocument();

    const exportSection = screen.getByRole('heading', { name: 'Export preview' }).closest('section');
    expect(exportSection).not.toBeNull();
    expandDisclosure('Show export details', exportSection as HTMLElement);
    await chooseComboboxOption('Export format', 'PlugCore JSON', exportSection as HTMLElement);
    expect(await within(exportSection as HTMLElement).findByText(/"preset": "service"/)).toBeInTheDocument();
    expect(exportSection?.querySelector('[data-slot="code-block"]')).not.toBeNull();
  });

  it('does not request unsupported OTel export previews when the current config has no exportable outputs', async () => {
    const fixtures = createFirstRunOperatorUiFixtures();
    let otelExportRequests = 0;

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/config/export/otel' && method === 'GET') {
        otelExportRequests += 1;
        return apiErrorResponse('OTel export unavailable');
      }

      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    expect(await screen.findByText(/OTel export preview needs at least one enabled OTLP destination/i)).toBeInTheDocument();
    expect(otelExportRequests).toBe(0);
    expect(screen.queryByRole('button', { name: 'OTel export unavailable' })).not.toBeInTheDocument();
  });

  it('shows grouped validation diagnostics on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    fireEvent.change(screen.getByLabelText('Logging config JSON'), {
      target: {
        value: JSON.stringify({
          preset: 'service',
          outputs: {
            http: [
              {
                profile: 'splunk_hec',
                url: 'logs.example.com/intake',
              },
            ],
          },
        }, null, 2),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Validate config' }));

    const diagnosticGroup = (await screen.findByRole('heading', { name: 'HTTP output #1' })).closest('section');
    expect(diagnosticGroup).not.toBeNull();
    expect(diagnosticGroup).toHaveTextContent(/error/i);
    expect(diagnosticGroup).toHaveTextContent(/warning/i);
  });

  it('applies logging config changes from the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    fireEvent.change(screen.getByLabelText('Change summary'), {
      target: {
        value: 'Raise log level',
      },
    });
    fireEvent.change(screen.getByLabelText('Logging config JSON'), {
      target: {
        value: JSON.stringify({
          preset: 'service',
          level: 'debug',
          outputs: {
            http: [],
          },
        }, null, 2),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Apply config' }));

    expect(await screen.findByRole('button', { name: 'Logging config applied.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Raise log level')).toBeInTheDocument();
    });
  });

  it('rehydrates the configuration editor from the persisted apply result instead of leaving a stale draft visible', async () => {
    const fixtures = createOperatorUiFixtures();
    const appliedConfig = {
      ...fixtures.plugin.config,
      level: 'warn',
      outputs: {
        ...fixtures.plugin.config.outputs,
        http: [],
      },
    };

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST') {
        fixtures.plugin.config = appliedConfig;
        fixtures.config.plugins.logging.config = appliedConfig;
        fixtures.plugin.configHistory = {
          ...fixtures.plugin.configHistory,
          currentRevisionId: 'logging-cfg-4',
          totalRevisions: 4,
          lastUpdatedAt: '2026-03-29T11:00:00.000Z',
        };
        fixtures.configHistory = {
          ...fixtures.configHistory,
          currentRevisionId: 'logging-cfg-4',
          totalRevisions: 4,
          revisions: [
            {
              id: 'logging-cfg-4',
              sequence: 4,
              createdAt: '2026-03-29T11:00:00.000Z',
              source: 'operator-ui',
              actor: 'operator-ui',
              changeSummary: 'Applied normalized config',
              baseRevisionId: 'logging-cfg-3',
              rollbackTargetId: null,
              isCurrent: true,
              diffSummary: { total: 1, added: 0, removed: 0, changed: 1 },
              samplePaths: ['level'],
            },
            ...fixtures.configHistory.revisions.map((revision) => ({
              ...revision,
              isCurrent: false,
            })),
          ],
        };

        return new Response(JSON.stringify({
          ok: true,
          name: 'logging',
          config: appliedConfig,
          revision: fixtures.configHistory.revisions[0],
          configHistory: fixtures.plugin.configHistory,
        }), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    fireEvent.change(screen.getByLabelText('Logging config JSON'), {
      target: {
        value: JSON.stringify({
          preset: 'service',
          level: 'debug',
          outputs: {
            http: [],
          },
        }, null, 2),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Apply config' }));

    expect(await screen.findByRole('button', { name: 'Logging config applied.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Logging config JSON')).toHaveValue(JSON.stringify(appliedConfig, null, 2));
    });
    expect(screen.getByRole('button', { name: 'Reset to saved config' })).toBeDisabled();
  });

  it('rehydrates the configuration editor from the persisted rollback result instead of keeping unsaved edits onscreen', async () => {
    const fixtures = createOperatorUiFixtures();
    const rolledBackConfig = {
      ...fixtures.plugin.config,
      level: 'error',
      outputs: {
        ...fixtures.plugin.config.outputs,
        stdout: {
          enabled: true,
          format: 'pretty',
        },
      },
    };

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/plugins/logging/config/history/logging-cfg-2/rollback' && method === 'POST') {
        fixtures.plugin.config = rolledBackConfig;
        fixtures.config.plugins.logging.config = rolledBackConfig;
        fixtures.plugin.configHistory = {
          ...fixtures.plugin.configHistory,
          currentRevisionId: 'logging-cfg-4',
          totalRevisions: 4,
          lastUpdatedAt: '2026-03-29T11:10:00.000Z',
        };
        fixtures.configHistory = {
          ...fixtures.configHistory,
          currentRevisionId: 'logging-cfg-4',
          totalRevisions: 4,
          revisions: [
            {
              id: 'logging-cfg-4',
              sequence: 4,
              createdAt: '2026-03-29T11:10:00.000Z',
              source: 'rollback',
              actor: 'operator-ui',
              changeSummary: 'Rolled back to logging-cfg-2',
              baseRevisionId: 'logging-cfg-3',
              rollbackTargetId: 'logging-cfg-2',
              isCurrent: true,
              diffSummary: { total: 2, added: 0, removed: 0, changed: 2 },
              samplePaths: ['level', 'outputs.stdout.format'],
            },
            ...fixtures.configHistory.revisions.map((revision) => ({
              ...revision,
              isCurrent: false,
            })),
          ],
        };

        return new Response(JSON.stringify({
          ok: true,
          name: 'logging',
          rolledBackToRevisionId: 'logging-cfg-2',
          config: rolledBackConfig,
          revision: fixtures.configHistory.revisions[0],
          configHistory: fixtures.plugin.configHistory,
        }), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    fireEvent.change(screen.getByLabelText('Logging config JSON'), {
      target: {
        value: JSON.stringify({
          preset: 'service',
          level: 'debug',
          outputs: {
            http: [],
          },
        }, null, 2),
      },
    });
    await chooseComboboxOption('Selected revision', /#2 logging-cfg-2/i);

    fireEvent.click(screen.getByRole('button', { name: 'Roll back' }));

    expect(await screen.findByRole('button', { name: 'Rollback applied.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByLabelText('Logging config JSON')).toHaveValue(JSON.stringify(rolledBackConfig, null, 2));
    });
    expect(screen.getByRole('button', { name: 'Reset to saved config' })).toBeDisabled();
  });

  it('blocks update mode until a rule ID is present on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    await chooseComboboxOption('Mode', 'Update');

    expect(screen.getByText('Update mode needs a Rule ID before PlugCore can send the request.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Update rule' })).toBeDisabled();
  });

  it('surfaces rule test failures on the configuration route instead of failing silently', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/rules/test' && method === 'POST'
        ? apiErrorResponse('rule test unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    fireEvent.click(await screen.findByRole('button', { name: 'Test' }));

    expect(await screen.findByRole('button', { name: 'rule test unavailable' })).toBeInTheDocument();
  });

  it('shows config history preview failures inline on the configuration route', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging/config/history/logging-cfg-3' && method === 'GET'
        ? apiErrorResponse('revision preview unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    await chooseComboboxOption('Selected revision', /#3 logging-cfg-3 \(current\)/i);
    fireEvent.click(screen.getByRole('button', { name: 'View revision' }));

    expect(await screen.findByText('revision preview unavailable. Choose another revision or retry once the admin API responds again.')).toBeInTheDocument();
  });

  it('keeps configuration history summaries ahead of raw payload evidence', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Configuration' });
    await waitFor(() => {
      const historyCard = screen.getByRole('heading', { name: 'Config history' }).closest('[data-slot="card"]');
      expect(historyCard?.querySelector('[data-slot="table-container"]')).not.toBeNull();
    });

    await chooseComboboxOption('Selected revision', /#3 logging-cfg-3 \(current\)/i);
    fireEvent.click(screen.getByRole('button', { name: 'View revision' }));

    const summaryHeading = await screen.findByRole('heading', { name: 'Stored revision logging-cfg-3' });
    const rawPayloadButton = screen.getByRole('button', { name: 'Show raw payload' });
    const previewSection = screen.getByRole('heading', { name: 'Selected history payload' }).closest('section');

    expect(summaryHeading.compareDocumentPosition(rawPayloadButton) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(previewSection?.querySelector('[data-slot="code-block"]')).toBeNull();

    fireEvent.click(rawPayloadButton);

    await waitFor(() => {
      expect(previewSection?.querySelector('[data-slot="code-block"]')).not.toBeNull();
    });
  });
});
