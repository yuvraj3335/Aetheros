// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_API_KEY_STORAGE_KEY } from '../../../src/ui/react-app/src/lib/admin-auth.js';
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

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: {
      'content-type': 'application/json',
    },
  });
}

const ASYNC_RETRY_TIMEOUT_MS = 10_000;
const QUERY_RETRY_SETTLE_MS = 8_000;
const SETUP_DRAFT_HEADING = /Build a safe logging draft|Review the partner path before applying/i;

async function advanceOperatorQueryRetries(): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(QUERY_RETRY_SETTLE_MS);
  });
}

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

async function confirmDialogAction(
  dialogName: string | RegExp,
  buttonName: string | RegExp,
): Promise<void> {
  const dialog = await screen.findByRole('dialog', { name: dialogName });
  fireEvent.click(within(dialog).getByRole('button', { name: buttonName }));
}

function openDashboardContext(): void {
  fireEvent.click(screen.getByRole('button', { name: 'Open supporting context' }));
}

function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  const pad = (input: number): string => String(input).padStart(2, '0');

  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-') + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function goToSetupReview(): void {
  fireEvent.click(screen.getByRole('button', { name: /Step 7 of 7: Review/i }));
}

function getCapabilityRow(name: string): HTMLElement {
  const heading = screen.getByRole('heading', { name });
  const row = heading.closest('[data-slot="capability-row"]');
  expect(row).not.toBeNull();
  return row as HTMLElement;
}

function getTableRowByText(text: string): HTMLTableRowElement {
  const row = screen.getByText(text).closest('tr');
  expect(row).not.toBeNull();
  return row as HTMLTableRowElement;
}

function setDeliveryManagersPaused(
  fixtures: ReturnType<typeof createOperatorUiFixtures>,
  paused: boolean,
): void {
  fixtures.plugin.runtime.deliveryHealth = {
    ...fixtures.plugin.runtime.deliveryHealth,
    overallHealth: paused ? 'paused' : 'healthy',
    pressure: paused ? 'idle' : 'nominal',
  };

  const defaultChannel = fixtures.plugin.runtime.channels.default as {
    remote: {
      summary: {
        overallHealth: string;
        pressure: string;
      };
      http: {
        destinations: Array<Record<string, unknown>>;
      };
      otlp: {
        destinations: Array<Record<string, unknown>>;
      };
      sinks: Array<{
        destinations: Array<Record<string, unknown>>;
      }>;
    };
  };

  defaultChannel.remote.summary = {
    ...defaultChannel.remote.summary,
    overallHealth: paused ? 'paused' : 'healthy',
    pressure: paused ? 'idle' : 'nominal',
  };

  [
    ...defaultChannel.remote.http.destinations,
    ...defaultChannel.remote.otlp.destinations,
    ...defaultChannel.remote.sinks.flatMap((sink) => sink.destinations),
  ].forEach((destination) => {
    destination.paused = paused;
    destination.health = paused ? 'paused' : 'healthy';
  });
}

function buildRecentEvents(total: number) {
  return Array.from({ length: total }, (_, index) => {
    const seq = total - index;

    return {
      seq,
      capturedAt: '2026-03-29T10:27:00.000Z',
      channel: seq % 2 === 0 ? 'default' : 'audit',
      eventType: seq % 3 === 0 ? 'http.error' : 'http.response',
      level: seq % 3 === 0 ? 'error' : 'info',
      method: 'GET',
      path: `/orders/${seq}`,
      statusCode: seq % 3 === 0 ? 502 : 200,
      durationMs: 20 + (seq % 10),
      event: { message: `order ${seq}` },
    };
  });
}

const PREFLIGHT_SUCCESS_RESPONSE = {
  ok: true,
  scope: 'draft',
  checkedAt: '2026-04-12T10:30:00.000Z',
  summary: {
    totalChecks: 1,
    passed: 1,
    failed: 0,
    warnings: 0,
    skipped: 0,
    destinationChecks: 0,
    reusableChecks: 0,
    connectivityChecksRun: 0,
    connectivityChecksSkipped: 0,
  },
  limits: {
    maxConnectivityChecks: 10,
  },
  categories: {
    validation: {
      status: 'pass',
      summary: '1 passed',
      checks: [
        {
          id: 'validation-ok',
          status: 'pass',
          label: 'Logging configuration validation',
          summary: 'The logging config resolved successfully and is safe to preflight.',
          details: ['Config validated successfully.'],
          remediation: [],
          target: { kind: 'config' },
        },
      ],
    },
    reusable: {
      status: 'skip',
      summary: 'No checks ran',
      checks: [],
    },
    secrets: {
      status: 'skip',
      summary: 'No checks ran',
      checks: [],
    },
    spillover: {
      status: 'skip',
      summary: 'No checks ran',
      checks: [],
    },
    connectivity: {
      status: 'skip',
      summary: 'No checks ran',
      checks: [],
    },
  },
};

function syncAlertFixtureSummary(
  fixtures: ReturnType<typeof createOperatorUiFixtures>,
): void {
  const defaultAlerts = fixtures.alerts.channels.default.alerts;
  const auditAlerts = fixtures.alerts.channels.audit.alerts;
  const allAlerts = [...defaultAlerts, ...auditAlerts];
  const warningAlerts = allAlerts.filter((alert) => alert.severity === 'warning').length;
  const criticalAlerts = allAlerts.filter((alert) => alert.severity === 'critical').length;
  const status = criticalAlerts > 0
    ? 'critical'
    : warningAlerts > 0
      ? 'warning'
      : 'healthy';
  const defaultStatus = defaultAlerts.some((alert) => alert.severity === 'critical')
    ? 'critical'
    : defaultAlerts.some((alert) => alert.severity === 'warning')
      ? 'warning'
      : 'healthy';
  const auditStatus = auditAlerts.some((alert) => alert.severity === 'critical')
    ? 'critical'
    : auditAlerts.some((alert) => alert.severity === 'warning')
      ? 'warning'
      : 'healthy';

  fixtures.alerts.channels.default = {
    ...fixtures.alerts.channels.default,
    activeAlerts: defaultAlerts.length,
    warningAlerts: defaultAlerts.filter((alert) => alert.severity === 'warning').length,
    criticalAlerts: defaultAlerts.filter((alert) => alert.severity === 'critical').length,
    status: defaultStatus,
    guidance: defaultAlerts.length > 0 ? [defaultAlerts[0].guidance] : ['No delivery thresholds are currently breached in this channel.'],
  };
  fixtures.alerts.channels.audit = {
    ...fixtures.alerts.channels.audit,
    activeAlerts: auditAlerts.length,
    warningAlerts: auditAlerts.filter((alert) => alert.severity === 'warning').length,
    criticalAlerts: auditAlerts.filter((alert) => alert.severity === 'critical').length,
    status: auditStatus,
    guidance: auditAlerts.length > 0 ? [auditAlerts[0].guidance] : [],
  };
  fixtures.alerts.alerts = allAlerts;
  fixtures.alerts.summary = {
    ...fixtures.alerts.summary,
    activeAlerts: allAlerts.length,
    warningAlerts,
    criticalAlerts,
    status,
    guidance: allAlerts.length > 0
      ? ['Review queue depth before enabling more outputs.']
      : ['No delivery thresholds are currently breached.'],
  };
}

function muteFixtureAlert(
  fixtures: ReturnType<typeof createOperatorUiFixtures>,
  alertId: string,
): void {
  fixtures.alerts.channels.default.alerts = fixtures.alerts.channels.default.alerts.filter((alert) => alert.id !== alertId);
  fixtures.alerts.channels.audit.alerts = fixtures.alerts.channels.audit.alerts.filter((alert) => alert.id !== alertId);
  syncAlertFixtureSummary(fixtures);
}

function updateFixtureAlertThreshold(
  fixtures: ReturnType<typeof createOperatorUiFixtures>,
  alertId: string,
  value: number,
): void {
  fixtures.alerts.channels.default.alerts = fixtures.alerts.channels.default.alerts.map((alert) => (
    alert.id === alertId
      ? { ...alert, threshold: value }
      : alert
  ));
  fixtures.alerts.channels.audit.alerts = fixtures.alerts.channels.audit.alerts.map((alert) => (
    alert.id === alertId
      ? { ...alert, threshold: value }
      : alert
  ));
  fixtures.alerts.policy.channels.default.queueDepthPct.warning = value;
  syncAlertFixtureSummary(fixtures);
}

describe('React operator UI pages', () => {
  beforeEach(() => {
    installOperatorUiMocks();
  });

  afterEach(() => {
    cleanup();
    resetOperatorUiTestState();
    vi.useRealTimers();
  });

  it('renders the dashboard route', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });
    openDashboardContext();
    await screen.findByText('Quick paths');
    expect(screen.getByRole('heading', { name: 'Traffic is flowing through Aetheros' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Latest event' })).toBeInTheDocument();
    expect(screen.getByText('Core onboarding complete')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Live events' })).toHaveAttribute('href', '/ui/events');
    expect(screen.getByText('Event buffer')).toBeInTheDocument();
  });

  it('keeps the dashboard route mounted when capability and transition arrays are missing', async () => {
    const fixtures = createOperatorUiFixtures();

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/capabilities' && method === 'GET') {
        return jsonResponse({
          ok: true,
        });
      }

      if (requestUrl.pathname === '/metrics/json' && method === 'GET') {
        return jsonResponse({
          ...fixtures.metricsJson,
          recentTransitions: undefined,
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    expect(screen.queryByRole('heading', { name: 'Overview hit an unexpected error' })).not.toBeInTheDocument();
  });

  it('renders the first-run welcome when only local defaults are configured', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    expect(await screen.findByRole('heading', { name: 'Get started' })).toBeInTheDocument();
    expect(screen.getByText('Upstream target')).toBeInTheDocument();
    expect(screen.getByText('http://127.0.0.1:8080')).toBeInTheDocument();
    expect(screen.getByText('Send any request through Aetheros to confirm the upstream target.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Live preview' })).toBeInTheDocument();
    openDashboardContext();
    expect(await screen.findByText('Partner presets')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Send to Datadog/i })).toHaveAttribute('href', '/ui/setup?welcome=datadog');
    expect(screen.getAllByText('Open Setup').length).toBeGreaterThan(0);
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

    await screen.findByRole('heading', { name: 'Traffic is flowing through Aetheros' });

    const evidencePanel = screen.getByRole('heading', { name: 'Latest event' }).closest('section');
    expect(evidencePanel).not.toBeNull();
    expect(within(evidencePanel as HTMLElement).getByText(/POST \/checkout.*502.*http\.error/i)).toBeInTheDocument();
    expect(within(evidencePanel as HTMLElement).getByText('http.error')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Open Setup' }).every((link) => link.getAttribute('href') === '/ui/setup')).toBe(true);
  });

  it('shows the health-reported upstream failure state before recent-event evidence is available', async () => {
    const fixtures = createFirstRunNoTrafficOperatorUiFixtures();
    fixtures.health.upstreamReachable = false;

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    expect(await screen.findByText('Upstream unreachable')).toBeInTheDocument();
    expect(screen.getByText(/recently failed to reach the upstream target/i)).toBeInTheDocument();
  });

  it('dismisses the first-run welcome and keeps it hidden after rerender', async () => {
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Get started' });
    fireEvent.click(screen.getByRole('button', { name: 'Dismiss welcome' }));
    expect(screen.queryByRole('heading', { name: 'Get started' })).not.toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /Shipping is configured.*confirm live traffic next/i })).toBeInTheDocument();

    cleanup();
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });
    expect(screen.queryByRole('heading', { name: 'Get started' })).not.toBeInTheDocument();
  });

  it('hides the first-run welcome when remote destinations are already configured', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    expect(screen.queryByRole('heading', { name: 'Get started' })).not.toBeInTheDocument();
  });

  it('renders the capabilities route', async () => {
    renderOperatorUiAt('/ui/capabilities');
    await screen.findByRole('heading', { name: 'Capabilities' });
    expect(await screen.findAllByText('Product areas')).not.toHaveLength(0);
    expect(await screen.findByRole('heading', { name: 'Guided Workflows' })).toBeInTheDocument();
    const categoryNavigator = screen.getByLabelText('Capability category navigator');
    await waitFor(() => {
      expect(within(categoryNavigator).getAllByRole('listitem').length).toBeGreaterThan(0);
    });
    const currentCategoryLink = within(categoryNavigator).getAllByRole('listitem').find((link) => link.getAttribute('aria-current') === 'location');
    expect(currentCategoryLink).not.toBeUndefined();
    expect(currentCategoryLink).toHaveAttribute('href', '/ui/capabilities#category-guided-workflows');
    expect(screen.getAllByRole('link', { name: 'Open Setup' }).every((link) => link.getAttribute('href') === '/ui/setup')).toBe(true);
    expect(screen.getAllByRole('link', { name: 'Browse Starter recipes' }).every((link) => link.getAttribute('href') === '/ui/recipes')).toBe(true);
    expect(screen.getByText(/Guided setup keeps the five-minute promise/i)).toBeInTheDocument();
  });

  it('renders the fleet overview route with instance health, config versions, and uptime details', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-04-12T12:00:00.000Z'));

    const fixtures = createOperatorUiFixtures();
    fixtures.hubAvailable = true;
    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/fleet');

    await screen.findByRole('heading', { name: 'Fleet overview' });
    const table = await screen.findByRole('table');

    expect(within(table).getByRole('columnheader', { name: 'Instance' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Admin URL' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Health' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Config version' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Uptime' })).toBeInTheDocument();

    const healthyRow = getTableRowByText('Edge us-east-1');
    const fallbackNameRow = getTableRowByText('hub-west-2.example.internal:9090');

    expect(within(healthyRow).getByText('instance-use1 · v1.5.0')).toBeInTheDocument();
    expect(within(healthyRow).getByText('https://hub-use1.example.internal:9090')).toBeInTheDocument();
    expect(within(healthyRow).getByText('Healthy')).toBeInTheDocument();
    expect(within(healthyRow).getByText('cfg-2026-04-12-01')).toBeInTheDocument();
    expect(within(healthyRow).getByText('3h 12m')).toBeInTheDocument();

    expect(within(fallbackNameRow).getByText('instance-west-2 · v1.4.8')).toBeInTheDocument();
    expect(within(fallbackNameRow).getByText('https://hub-west-2.example.internal:9090')).toBeInTheDocument();
    expect(within(fallbackNameRow).getByText('Unavailable')).toBeInTheDocument();
    expect(within(fallbackNameRow).getByText('Connection refused')).toBeInTheDocument();
    expect(within(fallbackNameRow).getByText('Not reported')).toBeInTheDocument();
    expect(within(fallbackNameRow).getByText('2h 0m')).toBeInTheDocument();
  });

  it('keeps capability hash links mapped to the owning selected category', async () => {
    renderOperatorUiAt('/ui/capabilities#capability-file-outputs');

    await screen.findByRole('heading', { name: 'Capabilities' });
    expect(await screen.findByRole('heading', { name: 'Local Outputs' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Rolling File Outputs' })).toBeInTheDocument();
    const categoryNavigator = screen.getByLabelText('Capability category navigator');
    await waitFor(() => {
      expect(within(categoryNavigator).getAllByRole('listitem').length).toBeGreaterThan(0);
    });
    const activeCategoryLink = within(categoryNavigator).getAllByRole('listitem').find((link) => link.getAttribute('aria-current') === 'location');
    expect(activeCategoryLink).not.toBeUndefined();
    expect(activeCategoryLink).toHaveAttribute('href', '/ui/capabilities#category-local-outputs');
  });

  it('renders live capability toggles, updates stdout from the catalog, and keeps unconfigured file outputs read-only', async () => {
    renderOperatorUiAt('/ui/capabilities#capability-stdout');

    await screen.findByRole('heading', { name: 'Capabilities' });
    await screen.findByRole(
      'heading',
      { name: 'Stdout Logging' },
      { timeout: ASYNC_RETRY_TIMEOUT_MS },
    );

    const stdoutCapabilityRow = getCapabilityRow('Stdout Logging');
    expect(within(stdoutCapabilityRow).getByText('Enabled')).toBeInTheDocument();
    fireEvent.click(within(stdoutCapabilityRow).getByRole('button', { name: 'Disable Stdout Logging' }));

    await waitFor(() => {
      expect(within(stdoutCapabilityRow).getByRole('button', { name: 'Enable Stdout Logging' })).toBeInTheDocument();
    });
    expect(within(stdoutCapabilityRow).getByText('Disabled')).toBeInTheDocument();

    const fileOutputsRow = getCapabilityRow('Rolling File Outputs');
    expect(within(fileOutputsRow).getByText('Read-only')).toBeInTheDocument();
    expect(within(fileOutputsRow).getByText(/configure a file or error-file path first/i)).toBeInTheDocument();
    expect(within(fileOutputsRow).queryByRole('button', { name: /Rolling File Outputs/i })).toBeNull();
  });

  it('enables file outputs from the capability catalog once a file path is configured', async () => {
    const fixtures = createOperatorUiFixtures();
    (fixtures.config.plugins.logging.config.outputs ??= {}).file = {
      enabled: false,
      path: './logs/application.log',
      frequency: 'daily',
      maxFiles: 7,
    };
    (fixtures.plugin.config.outputs ??= {}).file = {
      enabled: false,
      path: './logs/application.log',
      frequency: 'daily',
      maxFiles: 7,
    };

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/capabilities#capability-file-outputs');

    await screen.findByRole('heading', { name: 'Capabilities' });
    await screen.findByRole(
      'heading',
      { name: 'Rolling File Outputs' },
      { timeout: ASYNC_RETRY_TIMEOUT_MS },
    );
    const fileOutputsRow = getCapabilityRow('Rolling File Outputs');
    expect(within(fileOutputsRow).getByText('Disabled')).toBeInTheDocument();

    fireEvent.click(within(fileOutputsRow).getByRole('button', { name: 'Enable Rolling File Outputs' }));

    await waitFor(() => {
      expect(within(fileOutputsRow).getByRole('button', { name: 'Disable Rolling File Outputs' })).toBeInTheDocument();
    });
    expect(within(fileOutputsRow).getByText('Enabled')).toBeInTheDocument();
  });

  it('renders the plugin management route with detail and history links for the selected plugin', async () => {
    renderOperatorUiAt('/ui/plugins');

    await screen.findByRole('heading', { name: 'Plugins' });
    await screen.findByRole('link', { name: 'View details' });
    expect(screen.getByRole('heading', { name: 'Installed plugins' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View details' })).toHaveAttribute('href', '/ui/plugins?plugin=logging#plugin-detail');
    expect(screen.getByRole('link', { name: 'View history' })).toHaveAttribute('href', '/ui/plugins?plugin=logging#plugin-history');
    expect((screen.getByLabelText('Plugin config JSON') as HTMLTextAreaElement).value).toContain('"preset": "service"');
    expect(screen.getAllByText('Structured delivery runtime').length).toBeGreaterThan(0);
  });

  it('keeps the configuration and plugin routes stable while logging detail is still seeded without config history', async () => {
    const fixtures = createOperatorUiFixtures();
    const partialLoggingPlugin = {
      ...fixtures.plugin,
    };
    delete (partialLoggingPlugin as Partial<typeof partialLoggingPlugin>).configHistory;
    fixtures.plugin = partialLoggingPlugin;

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByText('Revision: none')).toBeInTheDocument();

    cleanup();

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/plugins');

    await screen.findByRole('heading', { name: 'Plugins' });
    expect(screen.queryByRole('heading', { name: /unexpected error/i })).not.toBeInTheDocument();
    expect(await screen.findByText('Structured delivery runtime')).toBeInTheDocument();
  });

  it('uses the generic plugin endpoints for non-logging plugin detail, history, and config apply flows', async () => {
    let detailRequested = false;
    let historyRequested = false;
    let applyRequestBody: Record<string, unknown> | null = null;

    const metricsPlugin = {
      name: 'metrics-helper',
      version: '0.4.0',
      description: 'Metrics enrichment plugin',
      priority: 40,
      enabled: false,
      config: {
        sampleRate: 0.5,
        labels: {
          team: 'ops',
        },
      },
      runtime: {
        workers: 2,
        mode: 'standby',
      },
      configHistory: {
        currentRevisionId: 'metrics-helper-cfg-2',
        totalRevisions: 2,
        lastUpdatedAt: '2026-03-29T10:40:00.000Z',
        maxRevisions: 10,
      },
    };
    const metricsHistory = {
      currentRevisionId: 'metrics-helper-cfg-2',
      totalRevisions: 2,
      maxRevisions: 10,
      revisions: [
        {
          id: 'metrics-helper-cfg-2',
          sequence: 2,
          createdAt: '2026-03-29T10:40:00.000Z',
          source: 'operator-ui',
          actor: 'operator-ui',
          changeSummary: 'Adjusted sample rate',
          baseRevisionId: 'metrics-helper-cfg-1',
          rollbackTargetId: null,
          isCurrent: true,
          diffSummary: { total: 1, added: 0, removed: 0, changed: 1 },
          samplePaths: ['sampleRate'],
        },
      ],
    };

    installOperatorUiMocks(undefined, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins' && method === 'GET') {
        return jsonResponse([
          {
            name: 'metrics-helper',
            version: metricsPlugin.version,
            description: metricsPlugin.description,
            priority: metricsPlugin.priority,
            enabled: metricsPlugin.enabled,
          },
          {
            name: 'logging',
            version: '1.2.3',
            description: 'Structured delivery runtime',
            priority: 90,
            enabled: true,
          },
        ]);
      }

      if (requestUrl.pathname === '/plugins/metrics-helper' && method === 'GET') {
        detailRequested = true;
        return jsonResponse(metricsPlugin);
      }

      if (requestUrl.pathname === '/plugins/metrics-helper/config/history' && method === 'GET') {
        historyRequested = true;
        return jsonResponse(metricsHistory);
      }

      if (requestUrl.pathname === '/plugins/metrics-helper/config/history/apply' && method === 'POST') {
        applyRequestBody = typeof init?.body === 'string'
          ? JSON.parse(init.body) as Record<string, unknown>
          : null;
        metricsPlugin.config = (applyRequestBody?.config as typeof metricsPlugin.config) ?? metricsPlugin.config;
        metricsPlugin.configHistory = {
          ...metricsPlugin.configHistory,
          currentRevisionId: 'metrics-helper-cfg-3',
          totalRevisions: 3,
          lastUpdatedAt: '2026-03-29T11:05:00.000Z',
        };
        metricsHistory.currentRevisionId = 'metrics-helper-cfg-3';
        metricsHistory.totalRevisions = 3;
        metricsHistory.revisions.unshift({
          id: 'metrics-helper-cfg-3',
          sequence: 3,
          createdAt: '2026-03-29T11:05:00.000Z',
          source: 'operator-ui',
          actor: 'operator-ui',
          changeSummary: String(applyRequestBody?.changeSummary ?? 'Updated metrics helper config'),
          baseRevisionId: 'metrics-helper-cfg-2',
          rollbackTargetId: null,
          isCurrent: true,
          diffSummary: { total: 1, added: 0, removed: 0, changed: 1 },
          samplePaths: ['sampleRate'],
        });
        metricsHistory.revisions[1].isCurrent = false;

        return jsonResponse({
          ok: true,
          name: metricsPlugin.name,
          config: metricsPlugin.config,
          revision: {
            id: 'metrics-helper-cfg-3',
            sequence: 3,
            createdAt: '2026-03-29T11:05:00.000Z',
            source: 'operator-ui',
            actor: 'operator-ui',
            changeSummary: applyRequestBody?.changeSummary ?? 'Updated metrics helper config',
            baseRevisionId: 'metrics-helper-cfg-2',
            rollbackTargetId: null,
            isCurrent: true,
            diffSummary: { total: 1, added: 0, removed: 0, changed: 1 },
            samplePaths: ['sampleRate'],
          },
          configHistory: metricsPlugin.configHistory,
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/plugins?plugin=metrics-helper');

    await screen.findByRole('heading', { name: 'Plugins' });
    await waitFor(() => {
      expect(detailRequested).toBe(true);
      expect(historyRequested).toBe(true);
    });

    expect(screen.getByRole('heading', { name: 'metrics-helper' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Plugin config JSON'), {
      target: {
        value: JSON.stringify({
          sampleRate: 1,
          labels: {
            team: 'ops',
          },
        }, null, 2),
      },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply config' }));

    await waitFor(() => {
      expect(applyRequestBody).toMatchObject({
        actor: 'operator-ui',
        changeSummary: 'Updated metrics-helper config from the Plugins page',
        config: {
          sampleRate: 1,
          labels: {
            team: 'ops',
          },
        },
      });
    });
    await waitFor(() => {
      expect((screen.getByLabelText('Plugin config JSON') as HTMLTextAreaElement).value).toContain('"sampleRate": 1');
      expect(screen.getAllByText('metrics-helper-cfg-3').length).toBeGreaterThan(0);
    });
  });

  it('renders the API keys route with status-aware rows and scoped admin actions', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-04-12T12:00:00.000Z'));

    renderOperatorUiAt('/ui/admin/keys');

    await screen.findByRole('heading', { name: 'API keys' });
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Name' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Role' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Scopes' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Created' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Expires' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Last used' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Status' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Actions' })).toBeInTheDocument();

    const activeRow = getTableRowByText('ops-primary');
    const expiringRow = getTableRowByText('ci-viewer');
    const expiredRow = getTableRowByText('expired-bot');
    const revokedRow = getTableRowByText('retired-viewer');

    expect(within(activeRow).getByText('Active')).toBeInTheDocument();
    expect(within(expiringRow).getByText('Expiring')).toBeInTheDocument();
    expect(within(expiredRow).getByText('Expired')).toBeInTheDocument();
    expect(within(revokedRow).getByText('Revoked')).toBeInTheDocument();
    expect(within(expiringRow).getByRole('button', { name: 'Rotate ci-viewer' })).toBeEnabled();
    expect(within(expiredRow).getByRole('button', { name: 'Rotate expired-bot' })).toBeDisabled();
    expect(within(revokedRow).getByRole('button', { name: 'Revoke retired-viewer' })).toBeDisabled();
  });

  it('creates, rotates, and revokes API keys while only revealing plaintext once per response', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    vi.setSystemTime(new Date('2026-04-12T12:00:00.000Z'));

    renderOperatorUiAt('/ui/admin/keys');

    await screen.findByRole('heading', { name: 'API keys' });

    fireEvent.click(screen.getByRole('button', { name: 'Create key' }));
    const createDialog = await screen.findByRole('dialog', { name: 'Create API key' });

    fireEvent.change(within(createDialog).getByLabelText('Name'), {
      target: { value: 'automation-bot' },
    });
    await chooseComboboxOption('Role', 'viewer', createDialog);
    fireEvent.change(within(createDialog).getByLabelText('Scopes'), {
      target: { value: 'manage:keys, write:*' },
    });
    fireEvent.change(within(createDialog).getByLabelText('Expiry'), {
      target: { value: toLocalDateTimeInput('2026-04-14T12:00:00.000Z') },
    });
    fireEvent.click(within(createDialog).getByRole('button', { name: 'Create key' }));

    const createdKeyDialog = await screen.findByRole('dialog', { name: 'Copy the new API key now' });
    expect(within(createdKeyDialog).getByText(/shown once after creation/i)).toBeInTheDocument();
    expect(within(createdKeyDialog).getByText('plaintext-managed-key-5-secret-value')).toBeInTheDocument();
    expect(within(createdKeyDialog).getByRole('button', { name: 'Copy' })).toBeInTheDocument();
    fireEvent.click(within(createdKeyDialog).getByRole('button', { name: 'Done' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Copy the new API key now' })).not.toBeInTheDocument();
    });
    expect(screen.queryByText('plaintext-managed-key-5-secret-value')).not.toBeInTheDocument();

    const createdRow = getTableRowByText('managed-key-5');
    expect(within(createdRow).getByText('automation-bot')).toBeInTheDocument();
    expect(within(createdRow).getByText('viewer')).toBeInTheDocument();

    fireEvent.click(within(createdRow).getByRole('button', { name: 'Rotate automation-bot' }));

    const rotatedKeyDialog = await screen.findByRole('dialog', { name: 'Copy the rotated API key now' });
    expect(within(rotatedKeyDialog).getByText(/shown once here after rotation/i)).toBeInTheDocument();
    expect(within(rotatedKeyDialog).getByText('plaintext-managed-key-6-secret-value')).toBeInTheDocument();
    fireEvent.click(within(rotatedKeyDialog).getByRole('button', { name: 'Done' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Copy the rotated API key now' })).not.toBeInTheDocument();
    });

    const rotatedRow = getTableRowByText('managed-key-6');
    const previousRow = getTableRowByText('managed-key-5');
    expect(within(rotatedRow).getByText('Active')).toBeInTheDocument();
    expect(within(previousRow).getByText('Expiring')).toBeInTheDocument();

    fireEvent.click(within(rotatedRow).getByRole('button', { name: 'Revoke automation-bot' }));
    await confirmDialogAction(/revoke this api key/i, 'Revoke key');

    await waitFor(() => {
      expect(within(getTableRowByText('managed-key-6')).getByText('Revoked')).toBeInTheDocument();
    });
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
    expect(await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING })).toBeInTheDocument();
    expect(screen.getByLabelText('Upstream target')).toHaveValue('http://127.0.0.1:8080');
    expect(screen.getByLabelText('Upstream target')).toHaveAttribute('readonly');
    expect(screen.queryByText(/No upstream target is configured yet/i)).not.toBeInTheDocument();
    expect(container.querySelector('[data-slot="page-template-rail"]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expandDisclosure('Configure file output');
    expect(screen.getByLabelText('File path')).toBeInTheDocument();
  });

  it('warns when the setup route has no upstream target configured', async () => {
    const fixtures = createOperatorUiFixtures();
    fixtures.config.proxy.target = '';

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    expect(screen.getByLabelText('Upstream target')).toHaveValue('');
    expect(screen.getByLabelText('Upstream target')).toHaveAttribute('placeholder', 'Not configured');
    expect(screen.getByText(/No upstream target is configured yet/i)).toBeInTheDocument();
    expect(screen.getByText(/start Aetheros with/i)).toBeInTheDocument();
  });

  it('hydrates the setup wizard from the live config and avoids duplicating the selected destination in preview', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

    fireEvent.click(screen.getByRole('button', { name: /Remote Destination/i }));
    expectComboboxSelection('Destination type', 'HTTP');
    expect(screen.getByLabelText('Destination id')).toHaveValue('primary-http');
    expect(screen.getByLabelText('Destination URL')).toHaveValue('https://logs.example.com/v1/input');

    goToSetupReview();

    const jsonPreview = screen.getByText('JSON preview').closest('[data-slot="config-viewer"]');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview?.textContent?.match(/"id": "primary-http"/g) ?? []).toHaveLength(1);
  });

  it('keeps the setup review summary ahead of raw config evidence', async () => {
    renderOperatorUiAt('/ui/setup?welcome=datadog');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

    goToSetupReview();

    const summaryLabel = await screen.findByText('Configuration summary');
    const jsonPreviewHeading = await screen.findByText('JSON preview');
    expect(summaryLabel.compareDocumentPosition(jsonPreviewHeading) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('[data-slot="page-template-authoring"]')).toHaveAttribute('data-has-rail', 'false');
  });

  it('keeps keyboard focus on the active wizard step when moving through the setup flow', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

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
    expandDisclosure('Configure file output');
    expect(screen.getByLabelText('File path')).toBeInTheDocument();

    fireEvent.keyDown(screen.getByRole('button', { name: /Step 2 of 7: Local Outputs/i }), { key: 'End' });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Step 7 of 7: Review/i })).toHaveFocus();
      expect(screen.getByText('JSON preview')).toBeInTheDocument();
      expect(screen.getByText('Configuration summary')).toBeInTheDocument();
    });
  });

  it('keeps a persistent next-step handoff after the setup draft is applied', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    goToSetupReview();
    fireEvent.click(screen.getByRole('button', { name: 'Apply setup' }));

    expect(await screen.findByRole('button', { name: 'Guided setup applied successfully' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'Send one request through Aetheros now' })).toBeInTheDocument();
    expect(screen.getByText('curl -i http://127.0.0.1:3000/')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Live events' })).toHaveAttribute('href', '/ui/events');
  });

  it('clears stale preflight evidence after the guided setup draft changes', async () => {
    installOperatorUiMocks(undefined, (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging/preflight' && method === 'POST'
        ? jsonResponse(PREFLIGHT_SUCCESS_RESPONSE)
        : null
    ));

    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    goToSetupReview();

    fireEvent.click(screen.getByRole('button', { name: 'Run preflight' }));

    expect(await screen.findByText('1/1 passed')).toBeInTheDocument();
    expect(screen.getByText('Preflight result')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Step 1 of 7: Basics/i }));
    await chooseComboboxOption('Log level', 'debug');
    goToSetupReview();

    await waitFor(() => {
      expect(screen.getByText(/Run preflight from the action row above/i)).toBeInTheDocument();
    });
    expect(screen.queryByText('1/1 passed')).not.toBeInTheDocument();
    expect(screen.queryByText('Preflight result')).not.toBeInTheDocument();
  });

  it('adds the internal-target opt-in when guided setup applies a loopback destination URL', async () => {
    const fixtures = createFirstRunOperatorUiFixtures();
    let appliedConfig: Record<string, unknown> | null = null;

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST') {
        appliedConfig = typeof init?.body === 'string'
          ? (JSON.parse(init.body) as { config?: Record<string, unknown> }).config ?? null
          : null;
      }
      return null;
    });

    renderOperatorUiAt('/ui/setup?welcome=datadog');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    fireEvent.change(screen.getByLabelText('Destination URL'), {
      target: { value: 'http://127.0.0.1:4318/v1/logs' },
    });

    goToSetupReview();
    fireEvent.click(screen.getByRole('button', { name: 'Apply setup' }));

    expect(await screen.findByRole('button', { name: 'Guided setup applied successfully' })).toBeInTheDocument();
    expect(appliedConfig).toMatchObject({
      outputs: {
        http: [
          expect.objectContaining({
            url: 'http://127.0.0.1:4318/v1/logs',
            allowInternalTargets: true,
          }),
        ],
      },
    });
  });

  it('nests sink destination runtime settings under sink config when guided setup applies a sink target', async () => {
    const fixtures = createFirstRunOperatorUiFixtures();
    let appliedConfig: Record<string, unknown> | null = null;

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST') {
        appliedConfig = typeof init?.body === 'string'
          ? (JSON.parse(init.body) as { config?: Record<string, unknown> }).config ?? null
          : null;
      }
      return null;
    });

    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

    fireEvent.click(screen.getByRole('button', { name: /Remote Destination/i }));
    await chooseComboboxOption('Destination type', 'Sink');
    fireEvent.change(screen.getByLabelText('Destination URL'), {
      target: { value: 'http://127.0.0.1:4318/v1/logs' },
    });
    fireEvent.change(screen.getByLabelText('Profile or sink type'), {
      target: { value: 'buffered-http' },
    });

    expandDisclosure('Configure authentication');
    await chooseComboboxOption('Auth type', 'bearer');
    fireEvent.change(await screen.findByLabelText('Token env var'), {
      target: { value: 'BUFFERED_HTTP_TOKEN' },
    });

    goToSetupReview();
    fireEvent.click(screen.getByRole('button', { name: 'Apply setup' }));

    expect(await screen.findByRole('button', { name: 'Guided setup applied successfully' })).toBeInTheDocument();
    expect(appliedConfig).toMatchObject({
      outputs: {
        sinks: [
          expect.objectContaining({
            type: 'buffered-http',
            config: expect.objectContaining({
              url: 'http://127.0.0.1:4318/v1/logs',
              allowInternalTargets: true,
              auth: expect.objectContaining({
                type: 'bearer',
                tokenEnv: 'BUFFERED_HTTP_TOKEN',
              }),
            }),
          }),
        ],
      },
    });
  });

  it('blocks the setup wizard until the current config is available', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/config' && method === 'GET'
        ? apiErrorResponse('config unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/setup');

    expect(screen.getByRole('heading', { name: 'Setup' })).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByRole('heading', { name: 'Current config unavailable' })).toBeInTheDocument();
    expect(screen.getByText(/guided setup waits for the live config/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading config' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: SETUP_DRAFT_HEADING })).not.toBeInTheDocument();
  });

  it('renders contextual help for setup fields with learn-more links', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expandDisclosure('Configure file output');

    fireEvent.click(screen.getByRole('button', { name: 'More info: File path' }));

    expect((await screen.findAllByText('Local Outputs')).length).toBeGreaterThan(0);
    expect(screen.getByText('Rolling File Outputs')).toBeInTheDocument();
    expect(screen.getByText(/File outputs give operators a local safety net/i)).toBeInTheDocument();
    const helpLink = (await screen.findAllByRole('link', { name: 'Learn more' }))
      .find((link) => link.getAttribute('href') === '/ui/capabilities#capability-file-outputs');
    expect(helpLink).toHaveAttribute(
      'href',
      '/ui/capabilities#capability-file-outputs',
    );
  });

  it('lets keyboard users dismiss setup help popovers with Escape and restores focus to the trigger', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    expandDisclosure('Configure file output');

    const helpButton = screen.getByRole('button', { name: 'More info: File path' });
    fireEvent.click(helpButton);

    const helpLink = (await screen.findAllByRole('link', { name: 'Learn more' }))
      .find((link) => link.getAttribute('href') === '/ui/capabilities#capability-file-outputs');
    expect(helpLink).toBeDefined();
    helpLink?.focus();
    fireEvent.keyDown(helpLink as HTMLAnchorElement, { key: 'Escape' });

    await waitFor(() => {
      expect(
        screen
          .queryAllByRole('link', { name: 'Learn more' })
          .filter((link) => link.getAttribute('href') === '/ui/capabilities#capability-file-outputs'),
      ).toHaveLength(0);
      expect(helpButton).toHaveFocus();
    });
  });

  it('renders the audit history table with expandable before and after payloads', async () => {
    renderOperatorUiAt('/ui/audit');

    await screen.findByRole('heading', { name: 'Audit log' });
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('columnheader', { name: 'Timestamp' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Actor' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Action' })).toBeInTheDocument();
    expect(within(table).getByRole('columnheader', { name: 'Source IP' })).toBeInTheDocument();
    expect(within(table).getByText('updateConfig')).toBeInTheDocument();
    expect(within(table).getByText('applyRecipe:compliance-audit')).toBeInTheDocument();

    fireEvent.click(within(table).getAllByRole('button', { name: 'Show change' })[0]);

    expect(await screen.findByText('Entry HMAC')).toBeInTheDocument();
    expect(screen.getByText('Before')).toBeInTheDocument();
    expect(screen.getByText('After')).toBeInTheDocument();
    expect(document.body).toHaveTextContent(/"timeout"\s*:\s*30000/);
    expect(document.body).toHaveTextContent(/"timeout"\s*:\s*5000/);
  });

  it('filters the audit history by actor and date window', async () => {
    renderOperatorUiAt('/ui/audit');

    await screen.findByRole('heading', { name: 'Audit log' });
    await screen.findByText('updateConfig');
    fireEvent.change(screen.getByLabelText('Actor'), {
      target: { value: 'ops-secondary' },
    });
    fireEvent.change(screen.getByLabelText('Since'), {
      target: { value: toLocalDateTimeInput('2026-04-11T09:50:00.000Z') },
    });
    fireEvent.change(screen.getByLabelText('Until'), {
      target: { value: toLocalDateTimeInput('2026-04-11T10:00:00.000Z') },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      expect(screen.getByText('applyRecipe:compliance-audit')).toBeInTheDocument();
      expect(screen.queryByText('updateConfig')).not.toBeInTheDocument();
      expect(screen.queryByText('muteMetricAlert:queue-depth')).not.toBeInTheDocument();
    });
    expect(screen.getByText('Showing 1 of 1 matched entries.')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => {
      expect(screen.getByText('updateConfig')).toBeInTheDocument();
      expect(screen.getByText('muteMetricAlert:queue-depth')).toBeInTheDocument();
      expect(screen.getByText('ops-secondary')).toBeInTheDocument();
    });
  });

  it('shows the audit empty state when filters narrow the history to zero matches and clears back to the full list', async () => {
    renderOperatorUiAt('/ui/audit');

    await screen.findByRole('heading', { name: 'Audit log' });
    await screen.findByText('updateConfig');

    fireEvent.change(screen.getByLabelText('Actor'), {
      target: { value: 'missing-actor' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    await waitFor(() => {
      const emptyState = screen.getByRole('heading', { name: 'No audit entries match these filters' }).closest('[data-slot="empty-state"]');
      expect(emptyState).not.toBeNull();
      expect(within(emptyState as HTMLElement).getByRole('button', { name: 'Clear filters' })).toBeEnabled();
    });
    expect(screen.getByText(/Adjust the actor or date window to widen the audit slice and try again./i)).toBeInTheDocument();

    const emptyState = screen.getByRole('heading', { name: 'No audit entries match these filters' }).closest('[data-slot="empty-state"]');
    expect(emptyState).not.toBeNull();
    fireEvent.click(within(emptyState as HTMLElement).getByRole('button', { name: 'Clear filters' }));

    await waitFor(() => {
      expect(screen.getByText('updateConfig')).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'No audit entries match these filters' })).not.toBeInTheDocument();
    });
  });

  it('writes audit preview fields the runtime actually uses', async () => {
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    fireEvent.click(screen.getByRole('button', { name: /Audit/i }));
    expandDisclosure('Configure capture');

    await chooseComboboxOption('Audit channel enabled', 'yes');
    await chooseComboboxOption('Capture response bodies', 'yes');
    await chooseComboboxOption('Capture error details', 'no');

    goToSetupReview();

    const jsonPreview = screen.getByText('JSON preview').closest('[data-slot="config-viewer"]');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview).toHaveTextContent(/"audit"/);
    expect(jsonPreview).toHaveTextContent(/"enabled": true/);
    expect(jsonPreview).toHaveTextContent(/"response": \{\s*"enabled": true,\s*"body": true/s);
    expect(jsonPreview).toHaveTextContent(/"error": \{\s*"enabled": false/s);
    expect(jsonPreview).not.toHaveTextContent(/"errors"/);
  });

  it('disables inherited file output in the setup preview when file logging is turned off', async () => {
    const fixtures = createOperatorUiFixtures();
    (fixtures.config.plugins.logging.config.outputs ??= {}).file = {
      enabled: true,
      path: './logs/inherited.log',
      frequency: 'hourly',
      maxFiles: 7,
    };
    (fixtures.plugin.config.outputs ??= {}).file = {
      enabled: true,
      path: './logs/inherited.log',
      frequency: 'hourly',
      maxFiles: 7,
    };

    installOperatorUiMocks(fixtures);
    renderOperatorUiAt('/ui/setup');

    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    fireEvent.click(screen.getByRole('button', { name: /Local Outputs/i }));
    await chooseComboboxOption('File logging enabled', 'no');
    goToSetupReview();

    const jsonPreview = screen.getByText('JSON preview').closest('[data-slot="config-viewer"]');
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
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    fireEvent.click(screen.getByRole('button', { name: /Audit/i }));
    await chooseComboboxOption('Audit channel enabled', 'no');
    goToSetupReview();

    const jsonPreview = screen.getByText('JSON preview').closest('[data-slot="config-viewer"]');
    expect(jsonPreview).not.toBeNull();
    expect(jsonPreview).toHaveTextContent(/"audit"/);
    expect(jsonPreview).toHaveTextContent(/"enabled": false/);
    expect(jsonPreview).toHaveTextContent(/"preset": "compliance"/);
  });

  it('renders the recipes route with category-led comparison and one review workspace', async () => {
    renderOperatorUiAt('/ui/recipes');

    await screen.findByRole('heading', { name: 'Recipes' });
    expect(await screen.findByText('Recipe library')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Reviewing now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Customize JSON before applying' })).toBeInTheDocument();
    expect(screen.getByLabelText('Recipe comparison and review studio')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: 'Open API & help' }).every((link) => link.getAttribute('href') === '/ui/learn#question-index')).toBe(true);
  });

  it('renders the Learn route as a single-purpose question desk with one live API workspace', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'API reference' });
    expect(screen.getByRole('heading', { name: /^Questions/ })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: /^Live endpoints/ })).toBeInTheDocument();
    expect((await screen.findAllByText(/how do i call get \//i)).length).toBeGreaterThan(0);
    expect(screen.queryByText('Env-var example')).not.toBeInTheDocument();
    expect(screen.queryByText('YAML example')).not.toBeInTheDocument();
  });

  it('focuses a hashed Learn endpoint inside the subordinate API workspace', async () => {
    renderOperatorUiAt('/ui/learn#api-listRecipes');

    await screen.findByRole('heading', { name: 'API reference' });
    expect(await screen.findAllByText(/GET \/recipes/)).not.toHaveLength(0);
    expect(screen.getAllByText(/GET \/recipes/).length).toBeGreaterThan(0);
  });

  it('filters the Learn how-to index and executes a Try It request from the API explorer', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'API reference' });
    fireEvent.change(screen.getByPlaceholderText('Search — datadog audit events simulate…'), {
      target: { value: 'audit' },
    });

    expect(await screen.findByText(/enable compliance audit logging/i)).toBeInTheDocument();
    expect(screen.queryByText(/ship logs to Datadog/i)).not.toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Filter — health metrics events rules…'), {
      target: { value: 'health' },
    });

    expect(await screen.findByRole('button', { name: /GET \/health/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /GET \/health/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Run GET /health' }));

    expect(await screen.findByText('200 OK')).toBeInTheDocument();
    expect(document.body).toHaveTextContent(/"status"\s*:\s*"ok"/);
  });

  it('uses the stored admin key when the Learn API explorer runs an auth-protected endpoint', async () => {
    const fixtures = createOperatorUiFixtures();
    window.sessionStorage.setItem(ADMIN_API_KEY_STORAGE_KEY, 'browser-admin-key');

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging' && method === 'GET') {
        const headers = new Headers(init?.headers);
        if (headers.get('x-api-key') !== 'browser-admin-key') {
          return apiErrorResponse('admin auth required', 401);
        }

        return jsonResponse(fixtures.plugin);
      }

      return null;
    });

    renderOperatorUiAt('/ui/learn#api-getPluginDetail');

    await screen.findByRole('heading', { name: 'API reference' });
    fireEvent.click(await screen.findByRole('button', { name: 'Run GET /plugins/{name}' }));

    expect(await screen.findByText('200 OK')).toBeInTheDocument();
    expect(screen.getAllByText(/"name": "logging"/).length).toBeGreaterThan(0);
  });

  it('opens the shared admin auth prompt when the Learn API explorer receives a 401', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('admin auth required', 401)
        : null
    ));

    renderOperatorUiAt('/ui/learn#api-getPluginDetail');

    await screen.findByRole('heading', { name: 'API reference' });
    fireEvent.click(await screen.findByRole('button', { name: 'Run GET /plugins/{name}' }));

    expect(await screen.findByRole('dialog', { name: 'Authentication required' })).toBeInTheDocument();
    expect(screen.getAllByText('admin auth required').length).toBeGreaterThan(0);
  });

  it('shows a no-results state in the Learn API explorer instead of stale endpoint details', async () => {
    renderOperatorUiAt('/ui/learn');

    await screen.findByRole('heading', { name: 'API reference' });
    fireEvent.change(screen.getByPlaceholderText('Filter — health metrics events rules…'), {
      target: { value: 'no-such-endpoint' },
    });

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'No matching endpoints' })).toBeInTheDocument();
    });
    expect(screen.getByText(/clear the filter or try health, metrics, events, or rules/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Run / })).not.toBeInTheDocument();
  });

  it('shows a retryable unavailable state in the Learn API explorer when the OpenAPI contract cannot load', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/api-docs/json' && method === 'GET'
        ? apiErrorResponse('openapi unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/learn');

    expect(screen.getByRole('heading', { name: 'API reference' })).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByRole('heading', { name: 'Live API metadata unavailable' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).toHaveLength(1);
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
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });
    expectComboboxSelection('Destination type', 'HTTP');
    expect(screen.getByLabelText('Destination URL')).toHaveValue('https://http-intake.logs.datadoghq.com/api/v2/logs');
    expect(screen.getByDisplayValue('datadog')).toBeInTheDocument();
    expect(screen.getByDisplayValue('dd-api-key')).toBeInTheDocument();
    expect(screen.getByDisplayValue('DD_API_KEY')).toBeInTheDocument();
  });

  it('shows operator-friendly dashboard fallback states when logging runtime requests fail', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/');

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    expect(screen.getByText('Logging plugin')).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByText(/Runtime detail unavailable\./i)).toBeInTheDocument();
  });

  it('shows a clear recent-event error state in the first-run welcome when the buffer request fails', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createFirstRunNoTrafficOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events/recent' && method === 'GET'
        ? apiErrorResponse('recent events unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/');

    await advanceOperatorQueryRetries();
    expect(screen.getByRole('heading', { name: 'Get started' })).toBeInTheDocument();

    const firstLogPanel = screen.getByRole('heading', { name: 'Live preview' }).closest('section');
    expect(firstLogPanel).not.toBeNull();
    expect(within(firstLogPanel as HTMLElement).getByText('Recent events unavailable')).toBeInTheDocument();
    expect(within(firstLogPanel as HTMLElement).getByText(/could not load the recent-event buffer/i)).toBeInTheDocument();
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
    await screen.findByRole('heading', { name: 'Destinations' });
    expect(screen.getByRole('button', { name: 'Add destination' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Add destination draft' })).not.toBeInTheDocument();
    expect(container.querySelector('[data-slot="page-template-rail"]')).toBeNull();
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
    expect(container.querySelector('[data-slot="table-container"]')).not.toBeNull();
  });

  it('shows a clear unavailable state on the outputs route when runtime data cannot load', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/outputs');

    expect(screen.getByRole('heading', { name: 'Destinations' })).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByRole('heading', { name: 'Destination runtime unavailable.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading destinations' })).toBeInTheDocument();
    expect(screen.queryByText('No remote outputs configured.')).not.toBeInTheDocument();
  });

  it('offers empty-state quick starts on the outputs route when no remote destinations exist', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/outputs');

    await screen.findByRole('heading', { name: 'Destinations' });
    expect(await screen.findByText('No destinations configured')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add destination' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add first destination' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Add first destination' }));

    expect(await screen.findByRole('heading', { name: 'HTTP destination' })).toBeInTheDocument();
    expectComboboxSelection('Destination type', 'HTTP destination');
  });

  it('applies a destination draft from the outputs route', async () => {
    renderOperatorUiAt('/ui/outputs');

    await screen.findByRole('heading', { name: 'Destinations' });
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

    await screen.findByRole('heading', { name: 'HTTP destination' });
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

    fireEvent.click(screen.getByRole('button', { name: 'Preview merged config' }));
    expect(await screen.findByText('Merged config')).toBeInTheDocument();
    const previewPanel = screen.getByText('Merged config').closest('[data-slot="config-viewer"]');
    expect(previewPanel).not.toBeNull();
    expect(previewPanel).toHaveTextContent(/backup-http/);
    expect(previewPanel).toHaveTextContent(/backup\.example\.com/);

    fireEvent.click(screen.getByRole('button', { name: 'Apply destination' }));

    expect(await screen.findByRole('button', { name: 'Destination applied.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.queryByRole('heading', { name: 'Add destination draft' })).not.toBeInTheDocument();
    });
  });

  it('renders the event inspector route', async () => {
    renderOperatorUiAt('/ui/events');
    await screen.findByRole('heading', { name: 'Live events' });
    expect(screen.getByRole('button', { name: 'Clear buffer' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Filters' })).toBeInTheDocument();
    expect(screen.getByLabelText('Search events')).toBeInTheDocument();
    await screen.findByLabelText(/Inspect event #103 POST \/checkout/i);
    fireEvent.change(screen.getByPlaceholderText('Search paths, status, payload…'), { target: { value: 'timeout' } });
    expect(await screen.findByLabelText(/Inspect event #102 POST \/checkout/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Inspect event #103 POST \/checkout/i)).not.toBeInTheDocument();
  });

  it('renders the selected payload preview for matched events', async () => {
    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Live events' });
    const eventButton = await screen.findByLabelText(/Inspect event #102 POST \/checkout/i);
    fireEvent.click(eventButton);

    expect(eventButton).toHaveAttribute('aria-pressed', 'true');
    const selectedPayloadPanel = screen.getByText('Shaped payload').closest('[data-slot="config-viewer"]');
    expect(selectedPayloadPanel).not.toBeNull();
    expect(within(selectedPayloadPanel as HTMLElement).getByText(/upstream timeout/i)).toBeInTheDocument();
    expect(selectedPayloadPanel as HTMLElement).toHaveTextContent(/"tenant"\s*:\s*"acme"/);
    expect((selectedPayloadPanel as HTMLElement).querySelector('pre code')).not.toBeNull();
    expect((selectedPayloadPanel as HTMLElement).querySelector('.hljs-attr')).not.toBeNull();
  });

  it('loads grouped event trends from the aggregate endpoint when the trends tab is opened', async () => {
    let aggregateRequests = 0;

    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname === '/events/aggregate' && method === 'GET') {
        aggregateRequests += 1;
      }

      return null;
    });

    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Live events' });
    expect(aggregateRequests).toBe(0);

    fireEvent.click(screen.getByRole('tab', { name: 'Trends' }));

    await waitFor(() => {
      expect(aggregateRequests).toBeGreaterThan(0);
    });

    const trendsPanel = await screen.findByRole('tabpanel');
    expect(within(trendsPanel).getByText('/checkout')).toBeInTheDocument();
    expect(within(trendsPanel).getByText('POST')).toBeInTheDocument();
    expect(within(trendsPanel).getByText('5xx')).toBeInTheDocument();
  });

  it('shows a retryable unavailable state when event trends cannot load', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events/aggregate' && method === 'GET'
        ? apiErrorResponse('aggregate events unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/events');

    expect(screen.getByRole('heading', { name: 'Live events' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: 'Trends' }));
    await advanceOperatorQueryRetries();

    expect(screen.getByRole('heading', { name: 'Trend summary unavailable' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('refreshes the trends summary after clearing the buffered events', async () => {
    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Live events' });
    fireEvent.click(screen.getByRole('tab', { name: 'Trends' }));

    const trendsPanel = await screen.findByRole('tabpanel');
    expect(await within(trendsPanel).findByText('/checkout')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear buffer' }));
    await confirmDialogAction(/clear event buffer/i, 'Clear buffer');

    expect(await screen.findByRole('button', { name: 'Recent events cleared' })).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: 'No trend data yet' })).toBeInTheDocument();
  });

  it('requires confirmation before clearing buffered events and can load more than 120 recent events', async () => {
    const fixtures = createOperatorUiFixtures();
    const requestedLimits: string[] = [];
    fixtures.recentEvents.events = buildRecentEvents(150);
    fixtures.recentEvents.stats = {
      enabled: true,
      bufferSize: 200,
      currentCount: 150,
      totalCaptured: 150,
      oldestSeq: 1,
      newestSeq: 150,
    };

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/events/recent' && method === 'GET') {
        requestedLimits.push(requestUrl.searchParams.get('limit') ?? '');
      }

      return null;
    });

    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Live events' });
    expect(await screen.findByLabelText(/Inspect event #150 GET \/orders\/150/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Inspect event #30 GET \/orders\/30/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Clear buffer' }));
    const clearDialog = await screen.findByRole('dialog', { name: /clear event buffer/i });
    fireEvent.click(within(clearDialog).getByRole('button', { name: 'Cancel' }));

    expect(screen.queryByRole('button', { name: 'Recent events cleared' })).not.toBeInTheDocument();
    expect(requestedLimits).toContain('120');

    fireEvent.click(screen.getByRole('button', { name: 'Load more' }));

    await waitFor(() => {
      expect(requestedLimits).toContain('150');
      expect(screen.getByLabelText(/Inspect event #30 GET \/orders\/30/i)).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Load more' })).not.toBeInTheDocument();
  });

  it('renders the payload simulator route', async () => {
    renderOperatorUiAt('/ui/simulator');
    await screen.findByRole('heading', { name: 'Payload simulator' });
    expectComboboxSelection('Target output / template', /Routing summary only/i);
    expect(screen.getByRole('button', { name: 'Run simulation' })).toBeInTheDocument();
  });

  it('updates the simulator recent-event picker from live SSE traffic', async () => {
    renderOperatorUiAt('/ui/simulator');
    await screen.findByRole('heading', { name: 'Payload simulator' });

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
    await screen.findByRole('heading', { name: 'Payload simulator' });
    await chooseComboboxOption('Recent event', /#103 POST \/checkout \[http.response\]/i);
    await chooseComboboxOption('Target output / template', /HTTP output: primary-http/i);
    fireEvent.click(screen.getByRole('button', { name: 'Run simulation' }));

    expect(await screen.findByText('Run facts')).toBeInTheDocument();

    const tabPanel = await screen.findByRole('tabpanel');
    expect(screen.getByRole('tab', { name: /Destination payload/i })).toHaveAttribute('aria-selected', 'true');
    expect(tabPanel).toHaveTextContent(/primary-http/);
    expect(tabPanel.querySelector('.hljs-attr')).not.toBeNull();

    fireEvent.click(screen.getByRole('tab', { name: /Canonical event/i }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Canonical event/i })).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.getByRole('tabpanel')).toHaveTextContent(/"message": "checkout completed"/);

    fireEvent.click(screen.getByRole('tab', { name: /Schema-shaped event/i }));
    await waitFor(() => {
      expect(screen.getByRole('tab', { name: /Schema-shaped event/i })).toHaveAttribute('aria-selected', 'true');
    });
    expect(screen.getByRole('tabpanel')).toHaveTextContent(/"request": \{/);
  });

  it('surfaces clear-buffer failures on the event inspector instead of showing a success toast', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events' && method === 'DELETE'
        ? apiErrorResponse('clear failed')
        : null
    ));

    renderOperatorUiAt('/ui/events');
    await screen.findByRole('heading', { name: 'Live events' });

    fireEvent.click(screen.getByRole('button', { name: 'Clear buffer' }));
    await confirmDialogAction(/clear event buffer/i, 'Clear buffer');

    expect(await screen.findByRole('button', { name: 'clear failed' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Recent events cleared' })).not.toBeInTheDocument();
  });

  it('shows retry actions inline when the event inspector cannot load the recent-event buffer', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/events/recent' && method === 'GET'
        ? apiErrorResponse('recent events unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/events');

    expect(screen.getByRole('heading', { name: 'Live events' })).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByText('Buffer unavailable')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' })).not.toHaveLength(0);
  });

  it('renders the delivery route', async () => {
    renderOperatorUiAt('/ui/delivery');
    await screen.findByRole('heading', { name: 'Delivery' });
    expect(await screen.findByText('Tracked Destinations')).toBeInTheDocument();
    expect(screen.getByText('Retrying Or Degraded')).toBeInTheDocument();
    expect((await screen.findAllByText('primary-http')).length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Pause all' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Resume' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Drain now' })).toBeEnabled();
    expect(screen.getByText('All managers active')).toBeInTheDocument();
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

    await screen.findByRole('heading', { name: 'Delivery' });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pause all' })).toBeEnabled();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pause all' }));
    await confirmDialogAction(/pause delivery/i, 'Pause all');

    await waitFor(() => {
      expect(actionBodies).toHaveLength(3);
    });
    expect(actionBodies).toEqual(expect.arrayContaining([
      { channel: 'default', transport: 'http' },
      { channel: 'default', transport: 'otlp' },
      { channel: 'default', sinkId: 'buffered-sink' },
    ]));
  });

  it('updates delivery header controls after a bulk pause changes runtime posture', async () => {
    const fixtures = createOperatorUiFixtures();
    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/plugins/logging/runtime/actions/pause' && method === 'POST') {
        setDeliveryManagersPaused(fixtures, true);
      }

      return null;
    });

    renderOperatorUiAt('/ui/delivery');
    await screen.findByRole('heading', { name: 'Delivery' });

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pause all' })).toBeEnabled();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pause all' }));
    await confirmDialogAction(/pause delivery/i, 'Pause all');

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pause all' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Drain now' })).toBeDisabled();
    });

    expect(screen.getByText('3 paused managers')).toBeInTheDocument();
  });

  it('shows a clear unavailable state on the delivery route when runtime data cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/delivery');

    await screen.findByRole('heading', { name: 'Delivery' });
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Delivery runtime unavailable.' })).toBeInTheDocument();
    }, { timeout: 5000 });
    expect(screen.getByRole('button', { name: 'Retry loading delivery' })).toBeInTheDocument();
  });

  it('renders the spillover route', async () => {
    renderOperatorUiAt('/ui/spillover');
    await screen.findByRole('heading', { name: 'Spillover' });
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

    await screen.findByRole('heading', { name: 'Spillover' });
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

    await screen.findByRole('heading', { name: 'Spillover' });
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

  it('requires confirmation before purging spillover backlog', async () => {
    const purgeBodies: Record<string, unknown>[] = [];

    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging/runtime/actions/purge' && method === 'POST' && typeof init?.body === 'string') {
        purgeBodies.push(JSON.parse(init.body) as Record<string, unknown>);
      }

      return null;
    });

    renderOperatorUiAt('/ui/spillover');

    await screen.findByRole('heading', { name: 'Spillover' });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Purge all' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Purge all' }));

    const purgeDialog = await screen.findByRole('dialog', { name: /purge spillover backlog/i });
    fireEvent.click(within(purgeDialog).getByRole('button', { name: 'Cancel' }));
    expect(purgeBodies).toHaveLength(0);

    await waitFor(() => expect(screen.getByRole('button', { name: 'Purge all' })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: 'Purge all' }));
    await confirmDialogAction(/purge spillover backlog/i, 'Purge backlog');

    await waitFor(() => {
      expect(purgeBodies.length).toBeGreaterThan(0);
    });
    expect(purgeBodies[0]).toMatchObject({
      channel: 'default',
      transport: 'http',
      confirmAll: true,
      confirmPurge: true,
    });
  });

  it('renders the metrics route', async () => {
    renderOperatorUiAt('/ui/metrics');
    await screen.findByRole('heading', { name: 'Metrics' });
    await screen.findByText('Per-Destination Telemetry');
    expect(screen.getByText('Needs Attention')).toBeInTheDocument();
    expect(screen.getByText('Scrape Endpoints')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Show PromQL rules' }));
    expect(screen.getByText('Queue depth warning')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="table-container"]')).not.toBeNull();
    expect(screen.getAllByText('GET /metrics').length).toBeGreaterThan(0);
  });

  it('mutes active metric alerts from the metrics route', async () => {
    const fixtures = createOperatorUiFixtures();
    const muteBodies: Array<Record<string, unknown>> = [];

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/metrics/alerts/default-http-primary-http-queue-depth/mute' && method === 'POST') {
        if (typeof init?.body === 'string') {
          muteBodies.push(JSON.parse(init.body) as Record<string, unknown>);
        }
        muteFixtureAlert(fixtures, 'default-http-primary-http-queue-depth');
        return jsonResponse(fixtures.alerts);
      }

      return null;
    });

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics' });
    expect(await screen.findByText('Default HTTP primary-http')).toBeInTheDocument();

    fireEvent.click(screen.getAllByRole('button', { name: 'Mute for 1h' })[0]);

    await waitFor(() => {
      expect(muteBodies).toContainEqual({ durationMs: 3600000 });
      expect(screen.queryByText('Default HTTP primary-http')).not.toBeInTheDocument();
      expect(screen.getByText('1 active')).toBeInTheDocument();
    });
  });

  it('adjusts active metric alert thresholds from the metrics route', async () => {
    const fixtures = createOperatorUiFixtures();
    const thresholdBodies: Array<Record<string, unknown>> = [];

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/metrics/alerts/default-http-primary-http-queue-depth/threshold' && method === 'PATCH') {
        if (typeof init?.body === 'string') {
          thresholdBodies.push(JSON.parse(init.body) as Record<string, unknown>);
        }
        updateFixtureAlertThreshold(fixtures, 'default-http-primary-http-queue-depth', 80);
        return jsonResponse(fixtures.alerts);
      }

      return null;
    });

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics' });
    await screen.findByText('Default HTTP primary-http');
    fireEvent.click(screen.getAllByRole('button', { name: 'Adjust threshold' })[0]);

    const dialog = await screen.findByRole('dialog', { name: 'Adjust threshold' });
    fireEvent.change(within(dialog).getByLabelText('Threshold value'), {
      target: { value: '80' },
    });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Save threshold' }));

    await waitFor(() => {
      expect(thresholdBodies).toContainEqual({ value: 80 });
      expect(screen.queryByRole('dialog', { name: 'Adjust threshold' })).not.toBeInTheDocument();
    });
    expect(screen.getAllByText('80.0%').length).toBeGreaterThan(0);
  });

  it('hydrates recent transitions from the dedicated endpoint using the latest snapshot timestamp as since', async () => {
    const fixtures = createOperatorUiFixtures();
    fixtures.metricsJson.recentTransitions = [
      {
        timestamp: '2026-03-29T10:20:00.000Z',
        channel: 'default',
        transport: 'http',
        destinationId: 'primary-http',
        from: 'healthy',
        to: 'degraded',
      },
    ];
    fixtures.metricsTransitions.transitions = [
      ...fixtures.metricsJson.recentTransitions,
      {
        timestamp: '2026-03-29T10:27:00.000Z',
        channel: 'default',
        transport: 'http',
        destinationId: 'recovered-http',
        from: 'degraded',
        to: 'healthy',
      },
    ];

    const requestedSince: string[] = [];
    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/metrics/transitions' && method === 'GET') {
        requestedSince.push(requestUrl.searchParams.get('since') ?? '');
      }
      return null;
    });

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics' });
    expect(await screen.findByText('recovered-http')).toBeInTheDocument();
    expect(screen.getByText('2 in view')).toBeInTheDocument();
    await waitFor(() => {
      expect(requestedSince).toContain('2026-03-29T10:20:00.000Z');
    });
  });

  it('shows a retryable metrics unavailable state when telemetry cannot load', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/metrics/json' && method === 'GET'
        ? apiErrorResponse('metrics unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics' });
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

    await screen.findByRole('heading', { name: 'Metrics' });
    expect(await screen.findByRole('heading', { name: 'Alert posture unavailable' }, { timeout: ASYNC_RETRY_TIMEOUT_MS })).toBeInTheDocument();
    expect(screen.getByText(/could not load threshold guidance for this metrics snapshot/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry loading alerts' })).toBeInTheDocument();
  });

  it('renders the reusable config route', async () => {
    renderOperatorUiAt('/ui/reuse');
    await screen.findByRole('heading', { name: 'Shared templates' });
    expect(screen.getByText('Template library')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Create asset' })).toBeInTheDocument();
    expect(screen.queryByText('Create or update reusable config')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply' })).not.toBeInTheDocument();
  });

  it('keeps reusable-config apply actions disabled until the draft has a valid name and JSON body', async () => {
    renderOperatorUiAt('/ui/reuse');

    await screen.findByRole('heading', { name: 'Shared templates' });
    fireEvent.click(await screen.findByRole('button', { name: 'Create asset' }));

    await screen.findByText('Draft');
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Config JSON'), {
      target: { value: '{"headers":{"x-env":"prod"}}' },
    });

    expect(
      await screen.findAllByText(/provide a name or sink type before previewing this reusable config/i),
    ).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name / type'), {
      target: { value: 'datadog-shared' },
    });

    expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
  });

  it('opens reusable JSON review only when requested', async () => {
    renderOperatorUiAt('/ui/reuse');

    await screen.findByRole('heading', { name: 'Shared templates' });
    expect(screen.queryByText('Review reusable JSON')).not.toBeInTheDocument();

    fireEvent.click((await screen.findAllByRole('button', { name: 'View JSON' }))[0]);

    expect(await screen.findByRole('button', { name: 'Close' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByText('Review reusable JSON')).not.toBeInTheDocument();
  });

  it('shows a retryable unavailable state on the reusable-config route when the live config cannot load', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/reuse');

    expect(screen.getByRole('heading', { name: 'Shared templates' })).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByRole('heading', { name: 'Config unavailable.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });

  it('renders the processing route', async () => {
    renderOperatorUiAt('/ui/processing');
    await screen.findByRole('heading', { name: 'Processing' });
    expect(await screen.findByRole('button', { name: 'Create asset' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Privacy preview' })).toBeInTheDocument();
    expect(await screen.findByText('Processing library')).toBeInTheDocument();
    expect(screen.queryByText('Create or update processing assets')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Privacy preview' })).not.toBeInTheDocument();
  });

  it('keeps processing apply actions disabled until the draft has a valid name and JSON body', async () => {
    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    fireEvent.click(await screen.findByRole('button', { name: 'Create asset' }));

    await screen.findByRole('button', { name: 'Apply' });
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Template / profile JSON'), {
      target: { value: '{"staticFields":{"team":"payments"}}' },
    });

    expect(
      await screen.findAllByText(/provide a profile or template name before previewing this processing config/i),
    ).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Apply' })).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'payments-enrichment' },
    });

    expect(screen.getByRole('button', { name: 'Apply' })).toBeEnabled();
  });

  it('opens privacy preview only when requested on the processing route', async () => {
    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(screen.queryByRole('button', { name: 'Hide privacy preview' })).not.toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Privacy preview' }));

    expect(await screen.findByText('Privacy preview')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Source' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Hide privacy preview' })).toBeInTheDocument();
  });

  it('auto-runs privacy preview after a 300ms debounce on processing changes', async () => {
    const previewRequests: Array<Record<string, unknown>> = [];
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method, init) => {
      if (requestUrl.pathname === '/events/privacy-preview' && method === 'POST') {
        const body = typeof init?.body === 'string'
          ? JSON.parse(init.body) as Record<string, unknown>
          : {};
        const requestBody = (
          body.source as {
            sample?: {
              request?: {
                body?: string;
              };
            };
          } | undefined
        )?.sample?.request?.body ?? '';

        previewRequests.push(body);

        return jsonResponse({
          ok: true,
          before: { request: { body: requestBody } },
          after: { request: { body: '[REDACTED]' } },
          changes: [
            {
              path: 'request.body',
              type: 'redacted',
              before: '[hidden 18 byte string]',
              after: '[REDACTED]',
            },
          ],
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Privacy preview' }));

    const requestBodyField = screen.getByLabelText('Request body');
    fireEvent.change(requestBodyField, { target: { value: '{"secret":"first"}' } });

    await act(async () => {
      await vi.advanceTimersByTimeAsync(150);
    });

    fireEvent.change(requestBodyField, { target: { value: '{"secret":"second"}' } });

    expect(previewRequests).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(299);
    });

    expect(previewRequests).toHaveLength(0);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(1);
    });

    expect(previewRequests).toHaveLength(1);
    expect(
      (
        previewRequests[0].source as {
          sample?: {
            request?: {
              body?: string;
            };
          };
        } | undefined
      )?.sample?.request?.body,
    ).toBe('{"secret":"second"}');

    const beforePreview = screen.getByText('Before');
    expect(beforePreview).toBeInTheDocument();
    const beforeViewer = beforePreview.closest('[data-slot="config-viewer"]');
    expect(beforeViewer).not.toBeNull();
    expect(beforeViewer).toHaveTextContent('second');
  });

  it('cancels an in-flight privacy preview request when newer processing input arrives', async () => {
    let previewRequestCount = 0;
    let firstRequestSignal: AbortSignal | undefined;
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method, init) => {
      if (requestUrl.pathname === '/events/privacy-preview' && method === 'POST') {
        previewRequestCount += 1;
        const body = typeof init?.body === 'string'
          ? JSON.parse(init.body) as Record<string, unknown>
          : {};
        const requestBody = (
          body.source as {
            sample?: {
              request?: {
                body?: string;
              };
            };
          } | undefined
        )?.sample?.request?.body ?? '';

        if (previewRequestCount === 1) {
          firstRequestSignal = init?.signal ?? undefined;

          return new Promise<Response>((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
            }, { once: true });
          });
        }

        return jsonResponse({
          ok: true,
          before: { request: { body: requestBody } },
          after: { request: { body: '[REDACTED]' } },
          changes: [
            {
              path: 'request.body',
              type: 'redacted',
              before: '[hidden 20 byte string]',
              after: '[REDACTED]',
            },
          ],
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    vi.useFakeTimers();
    fireEvent.click(screen.getByRole('button', { name: 'Privacy preview' }));
    const requestBodyField = screen.getByLabelText('Request body');

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(previewRequestCount).toBe(1);
    expect(firstRequestSignal?.aborted).toBe(false);

    fireEvent.change(requestBodyField, { target: { value: '{"secret":"latest"}' } });

    expect(firstRequestSignal?.aborted).toBe(true);

    await act(async () => {
      await vi.advanceTimersByTimeAsync(300);
    });

    expect(previewRequestCount).toBe(2);

    const beforePreview = screen.getByText('Before');
    const beforeViewer = beforePreview.closest('[data-slot="config-viewer"]');
    expect(beforeViewer).not.toBeNull();
    expect(beforeViewer).toHaveTextContent('latest');
  });

  it('shows a retryable unavailable state on the processing route when the live config cannot load', async () => {
    vi.useFakeTimers();
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/plugins/logging' && method === 'GET'
        ? apiErrorResponse('plugin offline')
        : null
    ));

    renderOperatorUiAt('/ui/processing');

    expect(screen.getByRole('heading', { name: 'Processing' })).toBeInTheDocument();
    await advanceOperatorQueryRetries();
    expect(screen.getByRole('heading', { name: 'Config unavailable.' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Retry' }).length).toBeGreaterThan(0);
  });

  it('renders the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');
    await screen.findByRole('heading', { name: 'Advanced config' });
    expect(screen.getByRole('heading', { name: 'Global settings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Editor' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'History' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Import / Export' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Rules/ })).toBeInTheDocument();
    expect(await screen.findByLabelText('Proxy timeout (ms)')).toBeInTheDocument();
    expect(screen.getByLabelText('Change summary')).toBeInTheDocument();
    expect(screen.getByLabelText('Logging config JSON')).toBeInTheDocument();
  });

  it('shows bootstrap-backed global settings and applies proxy timeout through /config', async () => {
    const fixtures = createOperatorUiFixtures();
    fixtures.config.admin.http = {
      bodyLimitBytes: 262144,
      cors: {
        allowedOrigins: ['https://ops.example.com'],
      },
    };
    fixtures.config.admin.rateLimit = {
      global: {
        enabled: true,
        windowMs: 120000,
        maxRequests: 1200,
      },
      authFailures: {
        enabled: false,
      },
    };

    let updateRequestBody: Record<string, unknown> | null = null;
    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/config' && method === 'PUT' && typeof init?.body === 'string') {
        updateRequestBody = JSON.parse(init.body) as Record<string, unknown>;
      }
      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    const globalSettingsSection = screen.getByRole('heading', { name: 'Global settings' }).closest('section');
    expect(globalSettingsSection).not.toBeNull();

    const globalSettingsQueries = within(globalSettingsSection as HTMLElement);
    await waitFor(() => {
      expect(globalSettingsQueries.getByLabelText('Proxy timeout (ms)')).toHaveValue(30000);
    });
    expect(globalSettingsQueries.getByText('256 KB (262,144 bytes)')).toBeInTheDocument();
    expect(globalSettingsQueries.getByText('https://ops.example.com')).toBeInTheDocument();
    expect(globalSettingsQueries.getByText('1,200 requests per 120.00 s')).toBeInTheDocument();
    expect(globalSettingsQueries.getByText('Disabled')).toBeInTheDocument();

    fireEvent.change(globalSettingsQueries.getByLabelText('Proxy timeout (ms)'), {
      target: {
        value: '45000',
      },
    });
    fireEvent.click(globalSettingsQueries.getByRole('button', { name: 'Apply timeout' }));

    await waitFor(() => {
      expect(updateRequestBody).toEqual({
        proxy: {
          timeout: 45000,
        },
      });
    });
    expect(await screen.findByRole('button', { name: 'Proxy timeout updated.' })).toBeInTheDocument();
    await waitFor(() => {
      expect(globalSettingsQueries.getByLabelText('Proxy timeout (ms)')).toHaveValue(45000);
    });
  });

  it('shows inline validation for invalid proxy timeout values on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    const globalSettingsSection = screen.getByRole('heading', { name: 'Global settings' }).closest('section');
    expect(globalSettingsSection).not.toBeNull();

    const globalSettingsQueries = within(globalSettingsSection as HTMLElement);
    await waitFor(() => {
      expect(globalSettingsQueries.getByLabelText('Proxy timeout (ms)')).toBeInTheDocument();
    });
    fireEvent.change(globalSettingsQueries.getByLabelText('Proxy timeout (ms)'), {
      target: {
        value: '-1',
      },
    });

    expect(globalSettingsQueries.getByText('Proxy timeout must be a non-negative integer in milliseconds.')).toBeInTheDocument();
    expect(globalSettingsQueries.getByLabelText('Proxy timeout (ms)')).toHaveAttribute('aria-invalid', 'true');
    expect(globalSettingsQueries.getByRole('button', { name: 'Apply timeout' })).toBeDisabled();
  });

  it('requires a JSON object before configuration validation or apply actions stay enabled', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.change(screen.getByLabelText('Logging config JSON'), {
      target: {
        value: '',
      },
    });

    expect(screen.getByText('Logging config JSON must be a JSON object.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply config' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Validate' })).toBeDisabled();
  });

  it('previews config imports and exports on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: 'Import / Export' }));
    const importFile = new File(['[OUTPUT]\n  Name datadog\n'], 'fluentbit.conf', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Import config file'), {
      target: {
        files: [importFile],
      },
    });

    expect(await screen.findByDisplayValue(/\[OUTPUT\]/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Translate' }));

    const canceledDialog = await screen.findByRole('dialog', { name: 'Review imported config diff' });
    expect(within(canceledDialog).getByText(/Translated fluentbit import/i)).toBeInTheDocument();
    expect(within(canceledDialog).getByText('service')).toBeInTheDocument();
    fireEvent.click(within(canceledDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Review imported config diff' })).not.toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: 'Load into editor' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
    const confirmedDialog = await screen.findByRole('dialog', { name: 'Review imported config diff' });
    expect(within(confirmedDialog).getByText(/Translated config draft/i)).toBeInTheDocument();
    fireEvent.click(within(confirmedDialog).getByRole('button', { name: 'Confirm import preview' }));

    await waitFor(() => {
      expect(document.body).toHaveTextContent(/imported-fluentbit/i);
    });
    expect(await screen.findByText(/Generic HTTP outputs were skipped/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Load into editor' })).toBeEnabled();

    await chooseComboboxOption('Export format', 'Aetheros JSON');
    await waitFor(() => {
      expect(document.body).toHaveTextContent(/"preset"\s*:\s*"service"/);
    });
    expect(document.querySelector('[data-slot="config-viewer"]')).not.toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Load into editor' }));
    fireEvent.click(screen.getByRole('button', { name: 'Editor' }));
    expect((screen.getByLabelText('Logging config JSON') as HTMLTextAreaElement).value).toContain('imported-fluentbit');
  });

  it('keeps the configuration import/export route mounted when warning arrays are missing', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname === '/config/import' && method === 'POST') {
        return jsonResponse({
          format: 'otel',
          summary: 'Translated import into a logging draft.',
          config: {
            preset: 'service',
            level: 'info',
            outputs: {
              stdout: {
                enabled: true,
                format: 'json',
              },
            },
          },
        });
      }

      if (requestUrl.pathname === '/config/export/json' && method === 'GET') {
        return jsonResponse({
          format: 'json',
          fileName: 'aetheros-logging-config.json',
          mediaType: 'application/json;charset=utf-8',
          content: '{"preset":"service"}',
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: 'Import / Export' }));
    const importFile = new File(['service:\n  pipelines: {}\n'], 'otel.yaml', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText('Import config file'), {
      target: {
        files: [importFile],
      },
    });

    expect(await screen.findByDisplayValue(/service:\s+pipelines:/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Translate' }));
    const dialog = await screen.findByRole('dialog', { name: 'Review imported config diff' });
    fireEvent.click(within(dialog).getByRole('button', { name: 'Confirm import preview' }));
    await waitFor(() => {
      expect(document.body).toHaveTextContent(/"preset"\s*:\s*"service"/);
    });

    await chooseComboboxOption('Export format', 'Aetheros JSON');
    await waitFor(() => {
      expect(document.body).toHaveTextContent(/\{"preset":"service"\}/);
    });
    expect(screen.queryByRole('heading', { name: 'Advanced config hit an unexpected error' })).not.toBeInTheDocument();
  });

  it('keeps the metrics route mounted when transition and alert guidance arrays are missing', async () => {
    const fixtures = createOperatorUiFixtures();

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/metrics/json' && method === 'GET') {
        return jsonResponse({
          ...fixtures.metricsJson,
          recentTransitions: undefined,
        });
      }

      if (requestUrl.pathname === '/metrics/alerts' && method === 'GET') {
        return jsonResponse({
          ...fixtures.alerts,
          summary: {
            ...fixtures.alerts.summary,
            guidance: undefined,
          },
          recommendations: undefined,
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/metrics');

    await screen.findByRole('heading', { name: 'Metrics' });
    expect(await screen.findByText('Threshold Posture')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Metrics hit an unexpected error' })).not.toBeInTheDocument();
  });

  it('downloads backend config exports from the configuration header', async () => {
    const exportRequests: string[] = [];
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname.startsWith('/config/export/') && method === 'GET') {
        exportRequests.push(requestUrl.pathname);
      }

      return null;
    });

    const clickedAnchors: HTMLAnchorElement[] = [];
    const createObjectUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:aetheros-config-export');
    const revokeObjectUrl = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click(this: HTMLAnchorElement) {
      clickedAnchors.push(this);
    });

    try {
      renderOperatorUiAt('/ui/configuration');

      await screen.findByRole('heading', { name: 'Advanced config' });
      await waitFor(() => expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled());

      const cases = [
        {
          optionLabel: 'OTel Collector YAML',
          path: '/config/export/otel',
          fileName: 'aetheros-otel-exporters.yaml',
          mediaType: 'text/yaml;charset=utf-8',
          contentNeedle: 'exporters:',
        },
        {
          optionLabel: 'Aetheros YAML',
          path: '/config/export/yaml',
          fileName: 'aetheros-logging-config.yaml',
          mediaType: 'text/yaml;charset=utf-8',
          contentNeedle: 'preset:',
        },
        {
          optionLabel: 'Aetheros JSON',
          path: '/config/export/json',
          fileName: 'aetheros-logging-config.json',
          mediaType: 'application/json;charset=utf-8',
          contentNeedle: '"preset":',
        },
      ] as const;

      for (const [index, exportCase] of cases.entries()) {
        if (index > 0) {
          await chooseComboboxOption('Quick export format', exportCase.optionLabel);
        }

        await waitFor(() => expect(screen.getByRole('button', { name: 'Export' })).toBeEnabled());
        fireEvent.click(screen.getByRole('button', { name: 'Export' }));

        await waitFor(() => expect(exportRequests.at(-1)).toBe(exportCase.path));
        await waitFor(() => expect(clickSpy).toHaveBeenCalledTimes(index + 1));

        const blob = createObjectUrl.mock.calls.at(-1)?.[0];
        expect(blob).toBeInstanceOf(Blob);
        expect((blob as Blob).type).toBe(exportCase.mediaType);
        expect(await (blob as Blob).text()).toContain(exportCase.contentNeedle);

        const anchor = clickedAnchors.at(-1);
        expect(anchor?.download).toBe(exportCase.fileName);
        expect(anchor?.href).toBe('blob:aetheros-config-export');
      }

      expect(revokeObjectUrl).toHaveBeenCalledTimes(cases.length);
    } finally {
      clickSpy.mockRestore();
      revokeObjectUrl.mockRestore();
      createObjectUrl.mockRestore();
    }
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

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: 'Import / Export' }));
    expect(await screen.findByText(/OTel export preview needs at least one enabled OTLP destination/i)).toBeInTheDocument();
    expect(otelExportRequests).toBe(0);
    expect(screen.queryByRole('button', { name: 'OTel export unavailable' })).not.toBeInTheDocument();
  });

  it('shows grouped validation diagnostics and gutter line annotations on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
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
    fireEvent.click(screen.getByRole('button', { name: 'Validate' }));

    const diagnosticGroup = (await screen.findByRole('heading', { name: 'HTTP output #1' })).closest('section');
    expect(diagnosticGroup).not.toBeNull();
    expect(diagnosticGroup).toHaveTextContent(/error/i);
    expect(diagnosticGroup).toHaveTextContent(/warning/i);
    expect(await screen.findByText('Line 6')).toBeInTheDocument();
    expect(document.querySelector('[data-slot="config-validation-gutter"] [data-line="6"]')).not.toBeNull();
  });

  it('applies logging config changes from the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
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
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('shows a hub push action on the configuration route and fans editor JSON out through the hub endpoint', async () => {
    const fixtures = createOperatorUiFixtures();
    fixtures.hubAvailable = true;

    let pushRequestBody: Record<string, unknown> | null = null;
    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/config' && method === 'GET') {
        return jsonResponse({
          message: 'Fleet hub mode does not expose a single sidecar config snapshot.',
        });
      }

      if (requestUrl.pathname === '/plugins/logging' && method === 'GET') {
        return apiErrorResponse('hub has no local logging plugin', 404);
      }

      if (requestUrl.pathname === '/plugins/logging/config/history' && method === 'GET') {
        return apiErrorResponse('hub has no local config history', 404);
      }

      if (requestUrl.pathname === '/hub/push-config' && method === 'POST') {
        pushRequestBody = typeof init?.body === 'string'
          ? JSON.parse(init.body) as Record<string, unknown>
          : null;

        return jsonResponse({
          ok: true,
          summary: {
            total: 2,
            succeeded: 1,
            failed: 1,
          },
          results: [
            {
              instanceId: 'instance-use1',
              instanceName: 'Edge us-east-1',
              url: 'https://hub-use1.example.internal:9090',
              status: 'ok',
              revisionId: 'logging-cfg-9',
            },
            {
              instanceId: 'instance-west-2',
              instanceName: '',
              url: 'https://hub-west-2.example.internal:9090',
              status: 'error',
              revisionId: null,
              error: 'Connection refused',
            },
          ],
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    expect(await screen.findByText(/Fleet hub mode is active/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Push to all' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Apply config' })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Change summary'), {
      target: {
        value: 'Promote the new fleet routing draft',
      },
    });
    fireEvent.change(screen.getByLabelText('Logging config JSON'), {
      target: {
        value: JSON.stringify({
          preset: 'service',
          level: 'warn',
          outputs: {
            http: [],
          },
        }, null, 2),
      },
    });

    fireEvent.click(screen.getByRole('button', { name: 'Push to all' }));

    await waitFor(() => {
      expect(pushRequestBody).toEqual({
        format: 'json',
        content: JSON.stringify({
          preset: 'service',
          level: 'warn',
          outputs: {
            http: [],
          },
        }, null, 2),
        actor: 'operator-ui',
        changeSummary: 'Promote the new fleet routing draft',
      });
    });

    expect(await screen.findByRole('button', { name: 'Pushed logging config to 1 of 2 registered instances.' })).toBeInTheDocument();
    expect(screen.getByText(/fleet push reached 1 of 2 registered instances/i)).toBeInTheDocument();
    expect(screen.getByText(/Connection refused/i)).toBeInTheDocument();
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

    await screen.findByRole('heading', { name: 'Advanced config' });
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
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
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

    await screen.findByRole('heading', { name: 'Advanced config' });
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
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await chooseComboboxOption('Selected revision', /#2 logging-cfg-2/i);

    fireEvent.click(screen.getByRole('button', { name: 'Roll back' }));
    await confirmDialogAction(/roll back to this revision/i, 'Roll back config');

    expect(await screen.findByRole('button', { name: 'Rollback applied.' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Editor' }));
    await waitFor(() => {
      expect(screen.getByLabelText('Logging config JSON')).toHaveValue(JSON.stringify(rolledBackConfig, null, 2));
    });
    expect(screen.getByRole('button', { name: 'Reset' })).toBeDisabled();
  });

  it('blocks update mode until a rule ID is present on the configuration route', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));
    await chooseComboboxOption('Mode', 'Update');

    expect(screen.getByText('Update mode needs a Rule ID.')).toBeInTheDocument();
    expect(screen.getByLabelText('Rule ID')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('button', { name: 'Update rule' })).toBeDisabled();
  });

  it('renders rules as a standalone route instead of hiding them behind the configuration tabs', async () => {
    renderOperatorUiAt('/ui/rules');

    await screen.findByRole('heading', { name: 'Rules' });

    expect(screen.queryByRole('heading', { name: 'Advanced config' })).not.toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Create rule' }).length).toBeGreaterThan(0);
    expect(await screen.findByText('rule-checkout')).toBeInTheDocument();
  });

  it('shows inline validation for invalid rule JSON and confirms before deleting rules', async () => {
    const deletedRuleIds: string[] = [];
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname.startsWith('/rules/') && method === 'DELETE') {
        deletedRuleIds.push(decodeURIComponent(requestUrl.pathname.split('/').at(-1) ?? ''));
      }

      return null;
    });

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));

    fireEvent.change(screen.getByLabelText('Headers JSON'), {
      target: {
        value: '{',
      },
    });

    expect(screen.getByText(/Rule headers JSON:/i)).toBeInTheDocument();
    expect(screen.getByLabelText('Headers JSON')).toHaveAttribute('aria-invalid', 'true');
    const createButtons = screen.getAllByRole('button', { name: 'Create rule' });
    expect(createButtons.at(-1)).toBeDisabled();

    fireEvent.change(screen.getByLabelText('Headers JSON'), {
      target: {
        value: '',
      },
    });

    fireEvent.click((await screen.findAllByRole('button', { name: 'Delete' }))[0]);
    const deleteDialog = await screen.findByRole('dialog', { name: /delete this rule/i });
    fireEvent.click(within(deleteDialog).getByRole('button', { name: 'Cancel' }));
    expect(deletedRuleIds).toHaveLength(0);

    fireEvent.click((await screen.findAllByRole('button', { name: 'Delete' }))[0]);
    await confirmDialogAction(/delete this rule/i, 'Delete rule');

    await waitFor(() => {
      expect(deletedRuleIds).toContain('rule-checkout');
    });
  });

  it('surfaces rule test failures on the configuration route instead of failing silently', async () => {
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => (
      requestUrl.pathname === '/rules/test' && method === 'POST'
        ? apiErrorResponse('rule test unavailable')
        : null
    ));

    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));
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

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await chooseComboboxOption('Selected revision', /#3 logging-cfg-3 \(current\)/i);
    fireEvent.click(screen.getByRole('button', { name: 'View revision' }));

    expect((await screen.findAllByText(/revision preview unavailable/i)).length).toBeGreaterThan(0);
  });

  it('keeps configuration history summaries ahead of raw payload evidence', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: 'History' }));
    await waitFor(() => {
      expect(document.querySelector('[data-slot="table-container"]')).not.toBeNull();
    });

    await chooseComboboxOption('Selected revision', /#3 logging-cfg-3 \(current\)/i);
    fireEvent.click(screen.getByRole('button', { name: 'View revision' }));

    const summaryHeading = await screen.findByRole('heading', { name: 'Stored revision logging-cfg-3' });
    const previewSection = screen.getByText('Raw revision payload').closest('[data-slot="config-viewer"]');

    expect(summaryHeading.compareDocumentPosition(previewSection as Node) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(previewSection).not.toBeNull();
    expect((previewSection as HTMLElement).querySelector('.hljs-attr')).not.toBeNull();
  });
});
