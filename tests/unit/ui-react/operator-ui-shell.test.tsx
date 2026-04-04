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

  it('renders the React shell with job-based nav groups and inline setup progress', async () => {
    renderOperatorUiAt('/ui/');

    expect(screen.getByRole('heading', { name: 'Operator UI' })).toBeInTheDocument();
    expect(screen.getAllByText('Start Here')[0]).toBeInTheDocument();
    expect(screen.getByText('Inspect')).toBeInTheDocument();
    expect(screen.getByText('Ship')).toBeInTheDocument();
    expect(screen.getByText('Build')).toBeInTheDocument();
    expect(screen.getByText('Reference')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Starter recipes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Guides & API' })).toBeInTheDocument();
    expect(screen.queryByText(/\/ui-legacy/i)).not.toBeInTheDocument();

    await screen.findByRole('heading', { name: 'Dashboard' });
    await screen.findByText('Quick paths');
    await waitFor(() => {
      const setupLink = screen.getByRole('link', { name: 'Setup' });
      expect(setupLink).toHaveAttribute('href', '/ui/setup');
      expect(within(setupLink).getByText('Complete')).toHaveClass('nav-link-meta');
      expect(screen.getByText('Logging active')).toHaveClass('topbar-status-item');
      expect(screen.getByText('Confirm first evidence')).toBeInTheDocument();
    });
  });

  it('opens and dismisses the mobile navigation overlay from the menu button', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });

    const sidebar = screen.getByLabelText('Primary navigation');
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

    const sidebar = screen.getByLabelText('Primary navigation');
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
    expect(await screen.findByText('Verify captured traffic')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Open help' })).toHaveAttribute('href', '/ui/learn#question-index');
    expect(await screen.findByRole('link', { name: 'API docs' })).toHaveAttribute('href', '/api-docs');
  });

  it('shows incomplete setup progress on the setup nav destination', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Dashboard' });
    await waitFor(() => {
      const setupLink = screen.getByRole('link', { name: 'Setup' });
      expect(setupLink).toHaveAttribute('href', '/ui/setup');
      expect(within(setupLink).getByText('4/5 complete')).toHaveClass('nav-link-meta');
    });
  });

  it.each([
    ['/ui/', 'Dashboard', 'overview'],
    ['/ui/events', 'Event Inspector', 'operations'],
    ['/ui/recipes', 'Recipes', 'discovery'],
    ['/ui/setup', 'Setup', 'authoring'],
    ['/ui/configuration', 'Configuration', 'review'],
  ])('exposes the active route template on the shared shell for %s', async (pathname, heading, template) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await waitFor(() => {
      expect(container.querySelector('.page-shell')).toHaveAttribute('data-route-template', template);
    });
  });

  it.each([
    ['/ui/', 'Dashboard'],
    ['/ui/capabilities', 'Catalog'],
    ['/ui/setup', 'Setup'],
    ['/ui/recipes', 'Starter recipes'],
    ['/ui/learn', 'Guides & API'],
    ['/ui/channels', 'Channel policy'],
    ['/ui/outputs', 'Destinations'],
    ['/ui/events', 'Live events'],
    ['/ui/simulator', 'Payload tests'],
    ['/ui/delivery', 'Delivery'],
    ['/ui/spillover', 'Recovery queue'],
    ['/ui/metrics', 'Metrics'],
    ['/ui/reuse', 'Shared templates'],
    ['/ui/processing', 'Processing'],
    ['/ui/configuration', 'Advanced config'],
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
    expect(screen.getByRole('link', { name: 'Advanced config' })).toHaveAttribute('aria-current', 'page');
  });

  it('supports deep links under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    await screen.findByText('Create or update processing assets');
  });

  it('keeps discovery routes working under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/learn');

    await screen.findByRole('heading', { name: 'Guides & API' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    expect(screen.getByRole('heading', { name: 'Start from the operator question' })).toBeInTheDocument();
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
      expect(screen.getByText('Live updates reconnecting')).toBeInTheDocument();
    });

    act(() => {
      source.emit('open', {});
    });
    await waitFor(() => {
      expect(screen.queryByText('Live updates reconnecting')).not.toBeInTheDocument();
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
      expect(screen.getByText('Admin unavailable')).toBeInTheDocument();
      expect(screen.getByText('Logging unavailable')).toBeInTheDocument();
    }, { timeout: 4_000 });
    expect(screen.queryByText('Logging disabled')).not.toBeInTheDocument();
  });
});
