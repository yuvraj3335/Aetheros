// @vitest-environment jsdom

import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_API_KEY_STORAGE_KEY } from '../../../src/ui/react-app/src/lib/admin-auth.js';
import {
  createOperatorUiFixtures,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

const SETUP_DRAFT_HEADING = /Build a safe logging draft|Review the partner path before applying/i;

function apiErrorResponse(message: string, status = 401): Response {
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

function requireBrowserAdminKey(request: RequestInit | undefined, expectedKey: string): Response | null {
  const headers = new Headers(request?.headers);
  if (headers.get('x-api-key') === expectedKey) {
    return null;
  }

  return apiErrorResponse('Admin API authentication required via API key');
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

function muteFixtureAlert(
  fixtures: ReturnType<typeof createOperatorUiFixtures>,
  alertId: string,
): void {
  fixtures.alerts.channels.default.alerts = fixtures.alerts.channels.default.alerts.filter((alert) => alert.id !== alertId);
  fixtures.alerts.alerts = fixtures.alerts.channels.default.alerts;
  fixtures.alerts.channels.default.activeAlerts = fixtures.alerts.channels.default.alerts.length;
  fixtures.alerts.channels.default.warningAlerts = fixtures.alerts.channels.default.alerts.filter((alert) => alert.severity === 'warning').length;
  fixtures.alerts.channels.default.criticalAlerts = fixtures.alerts.channels.default.alerts.filter((alert) => alert.severity === 'critical').length;
  fixtures.alerts.channels.default.status = fixtures.alerts.channels.default.activeAlerts > 0 ? 'warning' : 'healthy';
  fixtures.alerts.summary.activeAlerts = fixtures.alerts.alerts.length;
  fixtures.alerts.summary.warningAlerts = fixtures.alerts.alerts.filter((alert) => alert.severity === 'warning').length;
  fixtures.alerts.summary.criticalAlerts = fixtures.alerts.alerts.filter((alert) => alert.severity === 'critical').length;
  fixtures.alerts.summary.status = fixtures.alerts.summary.activeAlerts > 0 ? 'warning' : 'healthy';
}

describe('React operator UI admin auth', () => {
  beforeEach(() => {
    installOperatorUiMocks();
  });

  afterEach(() => {
    cleanup();
    resetOperatorUiTestState();
  });

  it('attaches a saved browser key to operator API requests', async () => {
    window.sessionStorage.setItem(ADMIN_API_KEY_STORAGE_KEY, 'browser-admin-key');

    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });

    const fetchSpy = vi.mocked(fetch);
    await waitFor(() => {
      const authenticatedHealthRequest = fetchSpy.mock.calls.some(([input, init]) => (
        new URL(String(input), 'http://localhost').pathname === '/health'
        && new Headers(init?.headers).get('x-api-key') === 'browser-admin-key'
      ));

      expect(authenticatedHealthRequest).toBe(true);
    });
  });

  it('lets operators save a valid admin key before secured mutation flows', async () => {
    installOperatorUiMocks(undefined, (requestUrl, method, init) => (
      requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST'
        ? requireBrowserAdminKey(init, 'browser-admin-key')
        : null
    ));

    renderOperatorUiAt('/ui/setup');
    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

    fireEvent.click(screen.getByRole('button', { name: /Admin auth|Admin key saved/i }));
    await screen.findByRole('dialog', { name: 'Admin authentication' });
    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'browser-admin-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('browser-admin-key');
    });

    fireEvent.click(screen.getByRole('button', { name: /Step 7 of 7: Review/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply setup' }));

    expect(await screen.findByRole('button', { name: 'Guided setup applied successfully' })).toBeInTheDocument();
  });

  it('resets the admin auth draft when the prompt closes and reopens', async () => {
    renderOperatorUiAt('/ui/setup');
    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

    fireEvent.click(screen.getByRole('button', { name: /Admin auth|Admin key saved/i }));

    const firstDialog = await screen.findByRole('dialog', { name: 'Admin authentication' });
    const firstInput = within(firstDialog).getByLabelText('Admin API key');
    await waitFor(() => {
      expect(firstInput).toHaveFocus();
    });

    fireEvent.change(firstInput, {
      target: { value: 'temporary-admin-key' },
    });
    fireEvent.click(within(firstDialog).getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Admin authentication' })).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Admin auth|Admin key saved/i }));

    const reopenedDialog = await screen.findByRole('dialog', { name: 'Admin authentication' });
    const reopenedInput = within(reopenedDialog).getByLabelText('Admin API key');
    await waitFor(() => {
      expect(reopenedInput).toHaveFocus();
    });
    expect(reopenedInput).toHaveValue('');
    expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBeNull();
  });

  it('prompts for credentials on 401 and recovers once a valid key is saved', async () => {
    installOperatorUiMocks(undefined, (requestUrl, method, init) => (
      requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST'
        ? requireBrowserAdminKey(init, 'rotated-browser-key')
        : null
    ));

    renderOperatorUiAt('/ui/setup');
    await screen.findByRole('heading', { name: 'Setup' });
    await screen.findByRole('heading', { name: SETUP_DRAFT_HEADING });

    fireEvent.click(screen.getByRole('button', { name: /Step 7 of 7: Review/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Apply setup' }));

    const dialog = await screen.findByRole('dialog', { name: 'Authentication required' });
    expect(dialog).toBeInTheDocument();
    expect(within(dialog).getByText('Admin API authentication required via API key')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'rotated-browser-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('rotated-browser-key');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Apply setup' }));
    expect(await screen.findByRole('button', { name: 'Guided setup applied successfully' })).toBeInTheDocument();
  });

  it('requires auth before toggling the logging plugin state and succeeds after a valid key is saved', async () => {
    installOperatorUiMocks(undefined, (requestUrl, method, init) => (
      requestUrl.pathname === '/plugins/logging/disable' && method === 'POST'
        ? requireBrowserAdminKey(init, 'browser-admin-key')
        : null
    ));

    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });

    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Disable logging' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Disable logging' }));

    const dialog = await screen.findByRole('dialog', { name: 'Authentication required' });
    expect(within(dialog).getByText('Admin API authentication required via API key')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'browser-admin-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('browser-admin-key');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Disable logging' }));

    await waitFor(() => {
      expect(screen.getByText('Logging disabled')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Enable logging' })).toBeInTheDocument();
    });
  });

  it('requires auth before toggling a plugin from the plugin management route and succeeds after a valid key is saved', async () => {
    installOperatorUiMocks(undefined, (requestUrl, method, init) => (
      requestUrl.pathname === '/plugins/logging/disable' && method === 'POST'
        ? requireBrowserAdminKey(init, 'browser-admin-key')
        : null
    ));

    renderOperatorUiAt('/ui/plugins?plugin=logging');
    await screen.findByRole('heading', { name: 'Plugins' });
    await screen.findByRole('button', { name: 'Disable logging plugin' });

    fireEvent.click(screen.getByRole('button', { name: 'Disable logging plugin' }));

    const dialog = await screen.findByRole('dialog', { name: 'Authentication required' });
    expect(within(dialog).getByText('Admin API authentication required via API key')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'browser-admin-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('browser-admin-key');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Disable logging plugin' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Enable logging plugin' })).toBeInTheDocument();
    });
  });

  it('requires auth before toggling a capability-backed logging config flag and succeeds after a valid key is saved', async () => {
    installOperatorUiMocks(undefined, (requestUrl, method, init) => (
      requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST'
        ? requireBrowserAdminKey(init, 'browser-admin-key')
        : null
    ));

    renderOperatorUiAt('/ui/capabilities#capability-stdout');
    await screen.findByRole('heading', { name: 'Capabilities' });
    await screen.findByRole(
      'button',
      { name: 'Disable Stdout Logging' },
      { timeout: 4_000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Disable Stdout Logging' }));

    const dialog = await screen.findByRole('dialog', { name: 'Authentication required' });
    expect(within(dialog).getByText('Admin API authentication required via API key')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'browser-admin-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('browser-admin-key');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Disable Stdout Logging' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Enable Stdout Logging' })).toBeInTheDocument();
    });
  });

  it('requires auth before pausing delivery and succeeds after a valid key is saved', async () => {
    const fixtures = createOperatorUiFixtures();
    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/plugins/logging/runtime/actions/pause' && method === 'POST') {
        const authFailure = requireBrowserAdminKey(init, 'browser-admin-key');
        if (authFailure) {
          return authFailure;
        }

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
    const pauseDialog = await screen.findByRole('dialog', { name: /pause delivery/i });
    fireEvent.click(within(pauseDialog).getByRole('button', { name: 'Pause all' }));

    const dialog = await screen.findByRole('dialog', { name: 'Authentication required' });
    expect(within(dialog).getByText('Admin API authentication required via API key')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'browser-admin-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('browser-admin-key');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Pause all' }));
    const retryPauseDialog = await screen.findByRole('dialog', { name: /pause delivery/i });
    fireEvent.click(within(retryPauseDialog).getByRole('button', { name: 'Pause all' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Resume' })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Pause all' })).toBeDisabled();
    });
  });

  it('requires auth before muting metric alerts and succeeds after a valid key is saved', async () => {
    const fixtures = createOperatorUiFixtures();
    let authenticatedMuteRequests = 0;

    installOperatorUiMocks(fixtures, (requestUrl, method, init) => {
      if (requestUrl.pathname === '/metrics/alerts/default-http-primary-http-queue-depth/mute' && method === 'POST') {
        const authFailure = requireBrowserAdminKey(init, 'browser-admin-key');
        if (authFailure) {
          return authFailure;
        }

        authenticatedMuteRequests += 1;
        muteFixtureAlert(fixtures, 'default-http-primary-http-queue-depth');
        return jsonResponse(fixtures.alerts);
      }

      return null;
    });

    renderOperatorUiAt('/ui/metrics');
    await screen.findByRole('heading', { name: 'Metrics' });
    const alertRowLabel = await screen.findByText('Default HTTP primary-http');
    const alertRow = alertRowLabel.closest('tr');
    expect(alertRow).not.toBeNull();

    fireEvent.click(within(alertRow as HTMLElement).getByRole('button', { name: 'Mute for 1h' }));

    const dialog = await screen.findByRole('dialog', { name: 'Authentication required' });
    expect(within(dialog).getByText('Admin API authentication required via API key')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Admin API key'), {
      target: { value: 'browser-admin-key' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save key' }));

    await waitFor(() => {
      expect(window.sessionStorage.getItem(ADMIN_API_KEY_STORAGE_KEY)).toBe('browser-admin-key');
    });

    const refreshedAlertRowLabel = await screen.findByText('Default HTTP primary-http');
    const refreshedAlertRow = refreshedAlertRowLabel.closest('tr');
    expect(refreshedAlertRow).not.toBeNull();

    fireEvent.click(within(refreshedAlertRow as HTMLElement).getByRole('button', { name: 'Mute for 1h' }));

    await waitFor(() => {
      expect(authenticatedMuteRequests).toBe(1);
    });
  });

  it('clears cached operator data after a 403 response so privileged state is not left on screen', async () => {
    window.sessionStorage.setItem(ADMIN_API_KEY_STORAGE_KEY, 'viewer-key');
    let pluginReadRequests = 0;

    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname === '/plugins/logging' && method === 'GET') {
        pluginReadRequests += 1;
        return null;
      }

      if (requestUrl.pathname === '/plugins/logging/disable' && method === 'POST') {
        return apiErrorResponse('Viewer role cannot disable logging.', 403);
      }

      return null;
    });

    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Disable logging' })).toBeInTheDocument();
    });
    const initialPluginReadRequests = pluginReadRequests;

    fireEvent.click(screen.getByRole('button', { name: 'Disable logging' }));

    const dialog = await screen.findByRole('dialog', { name: 'Session expired' });
    expect(within(dialog).getByText('Viewer role cannot disable logging.')).toBeInTheDocument();
    await waitFor(() => {
      expect(pluginReadRequests).toBeGreaterThan(initialPluginReadRequests);
    });
  });
});
