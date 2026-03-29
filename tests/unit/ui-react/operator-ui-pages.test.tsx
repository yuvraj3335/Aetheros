// @vitest-environment jsdom

import { cleanup, fireEvent, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createFirstRunOperatorUiFixtures,
  createOperatorUiFixtures,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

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
    await screen.findByText('Quick paths');
    expect(screen.getByRole('heading', { name: "What's Next" })).toBeInTheDocument();
    expect(screen.getByText('Event Buffer')).toBeInTheDocument();
  });

  it('renders the first-run welcome when only local defaults are configured', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    expect(await screen.findByRole('heading', { name: 'Get Started' })).toBeInTheDocument();
    const recommendationCard = screen.getByRole('heading', { name: "What's Next" }).closest('section');
    expect(recommendationCard).not.toBeNull();
    expect(within(recommendationCard as HTMLElement).getByText('Remote destinations')).toBeInTheDocument();
    expect(within(recommendationCard as HTMLElement).getByText('You have no remote destinations yet. Set one up to ship logs to your monitoring stack.')).toBeInTheDocument();
    expect(within(recommendationCard as HTMLElement).getByRole('link', { name: 'Open recommended workflow' })).toHaveAttribute('href', '/ui/outputs');
    expect(screen.getByRole('link', { name: /Send to Datadog/i })).toHaveAttribute('href', '/ui/setup?welcome=datadog');
    expect(screen.getByText(/Target:/)).toHaveTextContent('http://127.0.0.1:8080');
    expect(screen.getByRole('heading', { name: 'Your first log' })).toBeInTheDocument();
  });

  it('dismisses the first-run welcome and keeps it hidden after rerender', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Get Started' });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss welcome' }));
    expect(screen.queryByRole('heading', { name: 'Get Started' })).not.toBeInTheDocument();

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
    await screen.findByRole('heading', { name: 'Guided Workflows' });
    await screen.findByRole('heading', { name: 'HTTP Logging' });
    expect(screen.getByText(/Guided setup keeps the five-minute promise/i)).toBeInTheDocument();
    expect(screen.getByText('event-inspector')).toBeInTheDocument();
  });

  it('renders the setup route', async () => {
    renderOperatorUiAt('/ui/setup');
    await screen.findByRole('heading', { name: 'Setup' });
    expect(screen.getByText('Wizard Progress')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expect(screen.getByLabelText('File path')).toBeInTheDocument();
  });

  it('renders contextual help for setup fields with learn-more links', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));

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

  it('renders the recipes route with scenario cards and a preview panel', async () => {
    renderOperatorUiAt('/ui/recipes');

    await screen.findByRole('heading', { name: 'Recipes' });
    expect(await screen.findByRole('heading', { name: 'Local Dev' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Send to Datadog' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Preview: Local Dev' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customize before applying' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Apply Local Dev' })).toBeInTheDocument();
  });

  it('renders the Learn route with generated tutorials and previews expected output', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'Learn' });
    expect(screen.getByRole('heading', { name: 'Five-minute guided paths' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Send to Datadog' })).toBeInTheDocument();
    expect(screen.getAllByText('Env-var example').length).toBeGreaterThan(0);
    expect(screen.getAllByText('YAML example').length).toBeGreaterThan(0);

    fireEvent.click(screen.getByRole('button', { name: 'Preview Send to Datadog expected output' }));

    expect(await screen.findByText(/checkout completed/i)).toBeInTheDocument();
  });

  it('filters the Learn how-to index and executes a Try It request from the API explorer', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'Learn' });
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

  it('applies a recipe from the recipes route', async () => {
    renderOperatorUiAt('/ui/recipes');

    await screen.findByRole('heading', { name: 'Recipes' });
    fireEvent.click(await screen.findByRole('button', { name: 'Apply Send to Datadog' }));

    expect(await screen.findByRole('button', { name: 'Send to Datadog recipe applied.' })).toBeInTheDocument();
  });

  it('prefills the setup wizard when opened from a first-run Datadog path', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/setup?welcome=datadog');

    await screen.findByRole('heading', { name: 'Setup' });
    expect(await screen.findByText(/Datadog path loaded/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Destination type')).toHaveValue('http');
    expect(screen.getByLabelText('Destination URL')).toHaveValue('https://http-intake.logs.datadoghq.com/api/v2/logs');
    expect(screen.getByDisplayValue('datadog')).toBeInTheDocument();
    expect(screen.getByDisplayValue('dd-api-key')).toBeInTheDocument();
    expect(screen.getByDisplayValue('DD_API_KEY')).toBeInTheDocument();
  });

  it('renders the channels route', async () => {
    renderOperatorUiAt('/ui/channels');
    await screen.findByRole('heading', { name: 'Channels' });
    await screen.findByText('Default channel');
    expect((await screen.findAllByText('Sampling')).length).toBeGreaterThan(0);
  });

  it('renders the outputs route', async () => {
    renderOperatorUiAt('/ui/outputs');
    await screen.findByRole('heading', { name: 'Outputs' });
    expect(screen.getByText('Current destinations')).toBeInTheDocument();
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
  });

  it('renders the event inspector route', async () => {
    renderOperatorUiAt('/ui/events');
    await screen.findByRole('heading', { name: 'Event Inspector' });
    expect(screen.getByText('Matched Events')).toBeInTheDocument();
    await screen.findByRole('button', { name: /#103/i });
    fireEvent.change(screen.getByPlaceholderText('status 500 checkout auth'), { target: { value: 'timeout' } });
    expect(await screen.findByRole('button', { name: /#102/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /#103/i })).not.toBeInTheDocument();
  });

  it('renders the payload simulator route', async () => {
    renderOperatorUiAt('/ui/simulator');
    await screen.findByRole('heading', { name: 'Payload Simulator' });
    expect(screen.getByText('Simulator input')).toBeInTheDocument();
    expect(await screen.findByRole('option', { name: /HTTP output: primary-http/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument();
  });

  it('renders the delivery route', async () => {
    renderOperatorUiAt('/ui/delivery');
    await screen.findByRole('heading', { name: 'Delivery & Controls' });
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Pause all' })).toBeInTheDocument();
  });

  it('renders the spillover route', async () => {
    renderOperatorUiAt('/ui/spillover');
    await screen.findByRole('heading', { name: 'Spillover Ops' });
    await screen.findByText('Destination posture');
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
  });

  it('renders the spillover route when compatibility destinations are absent', async () => {
    const fixtures = createOperatorUiFixtures();
    delete (fixtures.plugin.runtime.spilloverOperations as { destinations?: unknown[] }).destinations;

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/spillover');

    await screen.findByRole('heading', { name: 'Spillover Ops' });
    expect(await screen.findByText('Spillover summary')).toBeInTheDocument();
    expect(await screen.findByText('Destination posture')).toBeInTheDocument();
  });

  it('renders the metrics route', async () => {
    renderOperatorUiAt('/ui/metrics');
    await screen.findByRole('heading', { name: 'Metrics & Alerts' });
    await screen.findByText('Per-Destination Telemetry');
    expect(screen.getByText('Queue depth warning')).toBeInTheDocument();
  });

  it('renders the reusable config route', async () => {
    renderOperatorUiAt('/ui/reuse');
    await screen.findByRole('heading', { name: 'Reusable Config' });
    await screen.findByText('Create or update reusable config');
    expect(screen.getByText('Quick deletes')).toBeInTheDocument();
  });

  it('renders the processing route', async () => {
    renderOperatorUiAt('/ui/processing');
    await screen.findByRole('heading', { name: 'Processing' });
    await screen.findByText('Create or update processing assets');
    expect(screen.getByText('Privacy preview')).toBeInTheDocument();
  });

  it('renders the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');
    await screen.findByRole('heading', { name: 'Configuration' });
    expect(screen.getByText('Logging config editor')).toBeInTheDocument();
    expect((await screen.findAllByText('rule-checkout')).length).toBeGreaterThan(0);
    expect(await screen.findByText('logging-cfg-3')).toBeInTheDocument();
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
    fireEvent.change(within(exportSection as HTMLElement).getByRole('combobox'), {
      target: {
        value: 'json',
      },
    });
    expect(await within(exportSection as HTMLElement).findByText(/"preset": "service"/)).toBeInTheDocument();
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
});
