// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createFirstRunOperatorUiFixtures,
  getLatestEventSource,
  installOperatorUiMocks,
  renderOperatorUiAt,
  resetOperatorUiTestState,
} from './test-helpers.js';

describe('React operator UI shell', () => {
  beforeEach(() => {
    installOperatorUiMocks();
  });

  afterEach(() => {
    cleanup();
    resetOperatorUiTestState();
  });

  it('renders the React shell and keeps the compatibility alias visible', async () => {
    renderOperatorUiAt('/ui/');

    expect(screen.getByRole('heading', { name: 'Operator UI' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Recipes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Learn' })).toBeInTheDocument();
    expect(screen.getByText(/\/ui-legacy/i).closest('.sidebar-footnote')).not.toBeNull();

    await screen.findByRole('heading', { name: 'Dashboard' });
    await screen.findByText('Quick paths');
    await waitFor(() => {
      const sidebarSetupLine = document.querySelector('.sidebar-setup-line');
      expect(sidebarSetupLine).not.toBeNull();
      expect(within(sidebarSetupLine as HTMLElement).getByText(/Setup:\s*5\/5/i)).toHaveClass('sidebar-setup-label');
      expect(within(sidebarSetupLine as HTMLElement).getByRole('link', { name: 'Setup wizard' })).toHaveAttribute('href', '/ui/setup');
      expect(screen.getByText('Logging active')).toHaveClass('topbar-status-item');
    });
  });

  it('opens and dismisses the mobile navigation overlay from the menu button', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    const sidebar = screen.getByLabelText('Primary');
    const menuButton = screen.getByRole('button', { name: 'Open navigation' });

    expect(sidebar).not.toHaveClass('sidebar-open');
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuButton);

    expect(sidebar).toHaveClass('sidebar-open');
    expect(document.body.style.overflow).toBe('hidden');
    expect(screen.getByRole('button', { name: 'Dismiss navigation overlay' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Close navigation' })).toHaveAttribute('aria-expanded', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss navigation overlay' }));

    await waitFor(() => {
      expect(sidebar).not.toHaveClass('sidebar-open');
      expect(document.body.style.overflow).toBe('');
      expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('closes the mobile navigation overlay with Escape and returns focus to the menu button', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    const sidebar = screen.getByLabelText('Primary');
    const menuButton = screen.getByRole('button', { name: 'Open navigation' });

    fireEvent.click(menuButton);
    expect(sidebar).toHaveClass('sidebar-open');
    expect(document.body.style.overflow).toBe('hidden');

    fireEvent.keyDown(window, { key: 'Escape' });

    await waitFor(() => {
      expect(sidebar).not.toHaveClass('sidebar-open');
      expect(document.body.style.overflow).toBe('');
      expect(menuButton).toHaveFocus();
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('shows contextual Learn and API links for the active page', async () => {
    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Event Inspector' });
    expect(await screen.findByRole('link', { name: /Guide: Local Dev/i })).toHaveAttribute('href', '/ui/learn#tutorial-local-dev');
    expect(await screen.findByRole('link', { name: 'API reference' })).toHaveAttribute('href', '/ui/learn#api-getRecentEvents');
  });

  it('shows incomplete setup progress with links to the missing workflow', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    await waitFor(() => {
      const sidebarSetupLine = document.querySelector('.sidebar-setup-line');
      expect(sidebarSetupLine).not.toBeNull();
      expect(within(sidebarSetupLine as HTMLElement).getByText(/Setup:\s*4\/5/i)).toHaveClass('sidebar-setup-label');
      expect(within(sidebarSetupLine as HTMLElement).getByRole('link', { name: 'Setup wizard' })).toHaveAttribute(
        'href',
        '/ui/setup',
      );
    });
  });

  it.each([
    ['/ui/', 'Dashboard'],
    ['/ui/capabilities', 'Capabilities'],
    ['/ui/setup', 'Setup'],
    ['/ui/recipes', 'Recipes'],
    ['/ui/learn', 'Learn'],
    ['/ui/channels', 'Channels'],
    ['/ui/outputs', 'Outputs'],
    ['/ui/events', 'Event Inspector'],
    ['/ui/simulator', 'Payload Simulator'],
    ['/ui/delivery', 'Delivery & Controls'],
    ['/ui/spillover', 'Spillover Ops'],
    ['/ui/metrics', 'Metrics & Alerts'],
    ['/ui/reuse', 'Reusable Config'],
    ['/ui/processing', 'Processing'],
    ['/ui/configuration', 'Configuration'],
  ])('marks %s as the active navigation destination', async (pathname, label) => {
    renderOperatorUiAt(pathname);

    await waitFor(() => {
      expect(screen.getByRole('link', { name: label })).toHaveAttribute('aria-current', 'page');
    });
  });

  it('redirects the legacy configuration alias to the canonical configuration route', async () => {
    renderOperatorUiAt('/ui/config');

    await waitFor(() => {
      expect(window.location.pathname).toBe('/ui/configuration');
    });
    expect(screen.getByRole('link', { name: 'Configuration' })).toHaveAttribute('aria-current', 'page');
  });

  it('supports deep links under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    await screen.findByText('Create or update processing assets');
  });

  it('keeps discovery routes working under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/learn');

    await screen.findByRole('heading', { name: 'Learn' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    expect(screen.getByRole('heading', { name: 'Interactive API explorer' })).toBeInTheDocument();
  });

  it('applies SSE health updates through the TanStack Query cache', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Dashboard' });

    const source = getLatestEventSource();
    source.emit('health', {
      health: {
        status: 'ok',
        uptime: 3_600_000,
        plugins: 3,
      },
    });

    await waitFor(() => {
      expect(screen.getByText('3 plugin(s), up 1h 0m')).toBeInTheDocument();
    });
  });

  it('surfaces SSE reconnect state and resyncs live queries after the stream opens again', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Dashboard' });
    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
    });

    const fetchSpy = vi.mocked(fetch);
    const fetchCallsBeforeReconnect = fetchSpy.mock.calls.length;
    const source = getLatestEventSource();

    act(() => {
      source.emit('error', { message: 'connection lost' });
    });
    await waitFor(() => {
      expect(screen.getByText('Live updates reconnecting. Polling continues.')).toBeInTheDocument();
    });

    act(() => {
      source.emit('open', {});
    });
    await waitFor(() => {
      expect(screen.queryByText('Live updates reconnecting. Polling continues.')).not.toBeInTheDocument();
    });
    await waitFor(() => {
      const reconnectPaths = fetchSpy.mock.calls
        .slice(fetchCallsBeforeReconnect)
        .map(([input]) => new URL(String(input), 'http://localhost').pathname);

      expect(reconnectPaths).toEqual(expect.arrayContaining([
        '/health',
        '/config',
        '/plugins/logging',
        '/rules',
      ]));
    });
  });

  it('shows unavailable status copy when topbar queries fail instead of implying logging is disabled', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => (
      new Response(JSON.stringify({ error: 'admin offline' }), {
        status: 503,
        headers: {
          'content-type': 'application/json',
        },
      })
    )) as typeof fetch);

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    await waitFor(() => {
      expect(screen.getByText('Admin API unavailable')).toBeInTheDocument();
      expect(screen.getByText('Logging status unavailable')).toBeInTheDocument();
    }, { timeout: 4_000 });
    expect(screen.queryByText('Logging disabled')).not.toBeInTheDocument();
  });
});
