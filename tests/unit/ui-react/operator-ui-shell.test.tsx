// @vitest-environment jsdom

import { act, cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ADMIN_API_KEY_STORAGE_KEY } from '../../../src/ui/react-app/src/lib/admin-auth.js';
import { MAX_SSE_BUFFER } from '../../../src/ui/react-app/src/lib/sse-bridge.js';
import {
  createOperatorUiFixtures,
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
    vi.useRealTimers();
  });

  it('renders the React shell with job-based nav groups and inline setup progress', async () => {
    renderOperatorUiAt('/ui/');

    const primaryNav = screen.getByLabelText('Primary navigation');

    expect(screen.getAllByText('Start Here')[0]).toBeInTheDocument();
    expect(screen.getByText('Inspect')).toBeInTheDocument();
    expect(screen.getByText('Build')).toBeInTheDocument();
    expect(screen.getByText('Ship')).toBeInTheDocument();
    expect(screen.getByText('Reference')).toBeInTheDocument();
    expect(within(primaryNav).getAllByRole('link')).toHaveLength(14);
    expect(within(primaryNav).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Starter recipes' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Rules' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Fleet' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Plugins' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Audit log' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'API keys' })).toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Guides & API' })).toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: 'Channel policy' })).not.toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: 'Metrics' })).not.toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: 'Recovery queue' })).not.toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: 'Shared templates' })).not.toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: 'Processing' })).not.toBeInTheDocument();
    expect(within(primaryNav).queryByRole('link', { name: 'Advanced config' })).not.toBeInTheDocument();
    expect(screen.queryByText(/\/ui-legacy/i)).not.toBeInTheDocument();

    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => {
      const setupLink = within(primaryNav).getByRole('link', { name: 'Setup' });
      expect(setupLink).toHaveAttribute('href', '/ui/setup');
      expect(within(setupLink).getByText('Complete')).toBeInTheDocument();
      expect(screen.getByText('Logging active')).toBeInTheDocument();
      expect(screen.getByText('Confirm first evidence')).toBeInTheDocument();
    });
    expect(screen.getByRole('heading', { name: 'Traffic is flowing through Aetheros' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Open supporting context' }));
    expect(await screen.findByText('Quick paths')).toBeInTheDocument();
  });

  it('keeps the shared shell chrome on Tailwind utility classes after the shadcn migration', async () => {
    const { container } = renderOperatorUiAt('/ui/delivery');

    await screen.findByRole('heading', { name: 'Delivery' });
    const loggingStatus = await screen.findByText('Logging active');

    const shellRoot = container.querySelector('.app-shell');
    const topbar = container.querySelector('.topbar');
    const contextualSubnav = container.querySelector('.contextual-subnav-shell');
    const menuButton = screen.getByRole('button', { name: 'Open navigation' });
    const activePrimaryLink = within(screen.getByLabelText('Primary navigation')).getByRole('link', { name: 'Delivery' });

    expect(shellRoot?.className).toContain('lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]');
    expect(topbar?.className).toContain('h-12');
    expect(contextualSubnav?.className).toContain('h-11');
    expect(menuButton).toHaveAttribute('aria-label', 'Open navigation');
    expect(activePrimaryLink.className).toContain('nav-link-active');
    expect(loggingStatus).toBeInTheDocument();
  });

  it('applies document-level chrome through React now that styles.css is token-only', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });

    expect(document.documentElement.className).toContain('scroll-pt-24');
    expect(document.documentElement.className).toContain('[color-scheme:light]');
    expect(document.body.className).toContain('m-0');
    expect(document.body.className).toContain('text-[var(--text)]');
    expect(document.body.className).toContain('[font-family:var(--font-family-sans)]');
  });

  it('opens and dismisses the mobile navigation drawer from the sheet overlay', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });

    const menuButton = screen.getByRole('button', { name: 'Open navigation' });
    expect(screen.queryByRole('dialog', { name: 'Primary navigation' })).not.toBeInTheDocument();
    expect(menuButton).toHaveAttribute('aria-expanded', 'false');

    fireEvent.click(menuButton);

    const drawer = await screen.findByRole('dialog', { name: 'Primary navigation' });
    const mobileNav = within(drawer).getByLabelText('Mobile primary navigation');
    expect(within(mobileNav).getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(menuButton).toHaveAttribute('aria-expanded', 'true');

    const overlay = document.body.querySelector('[data-slot="sheet-overlay"]');
    expect(overlay).not.toBeNull();
    fireEvent.pointerDown(overlay as Element);
    fireEvent.click(overlay as Element);

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Primary navigation' })).not.toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Open navigation' })).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('closes the mobile navigation drawer with Escape and returns focus to the menu button', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });

    const menuButton = screen.getByRole('button', { name: 'Open navigation' });

    fireEvent.click(menuButton);
    const drawer = await screen.findByRole('dialog', { name: 'Primary navigation' });

    fireEvent.keyDown(drawer, { key: 'Escape' });

    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: 'Primary navigation' })).not.toBeInTheDocument();
      expect(menuButton).toHaveFocus();
      expect(menuButton).toHaveAttribute('aria-expanded', 'false');
    });
  });

  it('shows contextual Learn and API links for the active page', async () => {
    renderOperatorUiAt('/ui/events');

    await screen.findByRole('heading', { name: 'Live events' });
    expect(await screen.findByText('Verify captured traffic')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Help' })).toHaveAttribute('href', '/ui/learn#question-index');
    expect(await screen.findByRole('link', { name: 'Docs' })).toHaveAttribute('href', '/api-docs');
  });

  it('shows delivery contextual tabs while keeping Delivery active in the primary nav on secondary runtime routes', async () => {
    renderOperatorUiAt('/ui/channels');

    const primaryNav = screen.getByLabelText('Primary navigation');

    await screen.findByRole('heading', { name: 'Channels' });
    expect(within(primaryNav).queryByRole('link', { name: 'Channel policy' })).not.toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Delivery' })).toHaveAttribute('aria-current', 'page');

    const contextualNav = screen.getByRole('navigation', { name: 'Delivery workspace navigation' });
    expect(within(contextualNav).getByRole('link', { name: 'Delivery' })).toHaveAttribute('href', '/ui/delivery');
    expect(within(contextualNav).getByRole('link', { name: 'Channel policy' })).toHaveAttribute('aria-current', 'page');
    expect(within(contextualNav).getByRole('link', { name: 'Metrics' })).toHaveAttribute('href', '/ui/metrics');
    expect(within(contextualNav).getByRole('link', { name: 'Recovery queue' })).toHaveAttribute('href', '/ui/spillover');
  });

  it('shows configuration contextual tabs while keeping Destinations active in the primary nav on secondary authoring routes', async () => {
    renderOperatorUiAt('/ui/configuration');

    const primaryNav = screen.getByLabelText('Primary navigation');

    await screen.findByRole('heading', { name: 'Advanced config' });
    expect(within(primaryNav).queryByRole('link', { name: 'Advanced config' })).not.toBeInTheDocument();
    expect(within(primaryNav).getByRole('link', { name: 'Destinations' })).toHaveAttribute('aria-current', 'page');

    const contextualNav = screen.getByRole('navigation', { name: 'Configuration workspace navigation' });
    expect(within(contextualNav).getByRole('link', { name: 'Destinations' })).toHaveAttribute('href', '/ui/outputs');
    expect(within(contextualNav).getByRole('link', { name: 'Shared templates' })).toHaveAttribute('href', '/ui/reuse');
    expect(within(contextualNav).getByRole('link', { name: 'Processing' })).toHaveAttribute('href', '/ui/processing');
    expect(within(contextualNav).getByRole('link', { name: 'Rules' })).toHaveAttribute('href', '/ui/rules');
    expect(within(contextualNav).getByRole('link', { name: 'Advanced config' })).toHaveAttribute('aria-current', 'page');
  });

  it('shows incomplete setup progress on the setup nav destination', async () => {
    installOperatorUiMocks(createFirstRunOperatorUiFixtures());

    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => {
      const setupLink = within(screen.getByLabelText('Primary navigation')).getByRole('link', { name: 'Setup' });
      expect(setupLink).toHaveAttribute('href', '/ui/setup');
      expect(within(setupLink).getByText('4/5 complete')).toBeInTheDocument();
    });
  });

  it.each([
    ['/ui/', 'Overview', 'overview'],
    ['/ui/events', 'Live events', 'operations'],
    ['/ui/audit', 'Audit log', 'discovery'],
    ['/ui/admin/keys', 'API keys', 'discovery'],
    ['/ui/fleet', 'Fleet overview', 'discovery'],
    ['/ui/plugins', 'Plugins', 'discovery'],
    ['/ui/recipes', 'Recipes', 'discovery'],
    ['/ui/rules', 'Rules', 'operations'],
    ['/ui/setup', 'Setup', 'authoring'],
    ['/ui/configuration', 'Advanced config', 'review'],
  ])('exposes the active route template on the shared shell for %s', async (pathname, heading, template) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await waitFor(() => {
      expect(container.querySelector(`[data-route-template="${template}"]`)).not.toBeNull();
    });
  });

  it.each([
    { pathname: '/ui/setup', heading: 'Setup', selector: '[data-slot="page-template-authoring"]', attributes: { 'data-has-lead': 'true', 'data-has-rail': 'false', 'data-has-sections': 'false' } },
    { pathname: '/ui/configuration', heading: 'Advanced config', selector: '[data-slot="page-template-operations"]', attributes: { 'data-has-lead': 'false', 'data-has-summary': 'false' } },
    { pathname: '/ui/capabilities', heading: 'Capabilities', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'true', 'data-has-rail': 'false' } },
    { pathname: '/ui/audit', heading: 'Audit log', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'true', 'data-has-rail': 'true' } },
    { pathname: '/ui/admin/keys', heading: 'API keys', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'true', 'data-has-rail': 'true' } },
    { pathname: '/ui/fleet', heading: 'Fleet overview', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'true', 'data-has-rail': 'true' } },
    { pathname: '/ui/plugins', heading: 'Plugins', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'false', 'data-has-rail': 'true' } },
    { pathname: '/ui/recipes', heading: 'Recipes', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'false', 'data-has-rail': 'false' } },
    { pathname: '/ui/learn', heading: 'API reference', selector: '[data-slot="page-template-discovery"]', attributes: { 'data-has-lead': 'false', 'data-has-rail': 'false' } },
  ])('publishes template chrome metadata for %s', async ({ pathname, heading, selector, attributes }) => {
    const { container } = renderOperatorUiAt(pathname);

    await screen.findByRole('heading', { name: heading });

    await waitFor(() => {
      const templateRoot = container.querySelector(selector);
      expect(templateRoot).not.toBeNull();
      Object.entries(attributes).forEach(([attribute, value]) => {
        expect(templateRoot).toHaveAttribute(attribute, value);
      });
    });
  });

  it.each([
    { pathname: '/ui/', primaryLabel: 'Dashboard' },
    { pathname: '/ui/capabilities', primaryLabel: 'Catalog' },
    { pathname: '/ui/fleet', primaryLabel: 'Fleet' },
    { pathname: '/ui/audit', primaryLabel: 'Audit log' },
    { pathname: '/ui/admin/keys', primaryLabel: 'API keys' },
    { pathname: '/ui/plugins', primaryLabel: 'Plugins' },
    { pathname: '/ui/setup', primaryLabel: 'Setup' },
    { pathname: '/ui/recipes', primaryLabel: 'Starter recipes' },
    { pathname: '/ui/learn', primaryLabel: 'Guides & API' },
    { pathname: '/ui/outputs', primaryLabel: 'Destinations', contextualLabel: 'Destinations', contextualNavLabel: 'Configuration workspace navigation' },
    { pathname: '/ui/events', primaryLabel: 'Live events' },
    { pathname: '/ui/simulator', primaryLabel: 'Payload tests' },
    { pathname: '/ui/delivery', primaryLabel: 'Delivery', contextualLabel: 'Delivery', contextualNavLabel: 'Delivery workspace navigation' },
    { pathname: '/ui/channels', primaryLabel: 'Delivery', contextualLabel: 'Channel policy', contextualNavLabel: 'Delivery workspace navigation' },
    { pathname: '/ui/spillover', primaryLabel: 'Delivery', contextualLabel: 'Recovery queue', contextualNavLabel: 'Delivery workspace navigation' },
    { pathname: '/ui/metrics', primaryLabel: 'Delivery', contextualLabel: 'Metrics', contextualNavLabel: 'Delivery workspace navigation' },
    { pathname: '/ui/reuse', primaryLabel: 'Destinations', contextualLabel: 'Shared templates', contextualNavLabel: 'Configuration workspace navigation' },
    { pathname: '/ui/processing', primaryLabel: 'Destinations', contextualLabel: 'Processing', contextualNavLabel: 'Configuration workspace navigation' },
    { pathname: '/ui/rules', primaryLabel: 'Rules', contextualLabel: 'Rules', contextualNavLabel: 'Configuration workspace navigation' },
    { pathname: '/ui/configuration', primaryLabel: 'Destinations', contextualLabel: 'Advanced config', contextualNavLabel: 'Configuration workspace navigation' },
  ])('marks %s as the active navigation destination', async ({ pathname, primaryLabel, contextualLabel, contextualNavLabel }) => {
    renderOperatorUiAt(pathname);

    await waitFor(() => {
      expect(within(screen.getByLabelText('Primary navigation')).getByRole('link', { name: primaryLabel })).toHaveAttribute('aria-current', 'page');

      if (!contextualLabel || !contextualNavLabel) {
        return;
      }

      expect(
        within(screen.getByRole('navigation', { name: contextualNavLabel })).getByRole('link', { name: contextualLabel }),
      ).toHaveAttribute('aria-current', 'page');
    });
  });

  it('redirects the legacy configuration alias to the canonical configuration route', async () => {
    renderOperatorUiAt('/ui/config');

    await waitFor(() => {
      expect(window.location.pathname).toBe('/ui/configuration');
    });
    expect(within(screen.getByLabelText('Primary navigation')).getByRole('link', { name: 'Destinations' })).toHaveAttribute('aria-current', 'page');
    expect(
      within(screen.getByRole('navigation', { name: 'Configuration workspace navigation' })).getByRole('link', { name: 'Advanced config' }),
    ).toHaveAttribute('aria-current', 'page');
  });

  it('supports deep links under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/processing');

    await screen.findByRole('heading', { name: 'Processing' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    await screen.findByRole('button', { name: 'Create asset' });
  });

  it('keeps discovery routes working under the /ui-legacy compatibility basename', async () => {
    renderOperatorUiAt('/ui-legacy/learn');

    await screen.findByRole('heading', { name: 'API reference' });
    expect(screen.getByRole('link', { name: 'Dashboard' })).toHaveAttribute('href', '/ui-legacy');
    expect(screen.getByRole('heading', { name: /^Questions/ })).toBeInTheDocument();
  });

  it('applies SSE health updates through the TanStack Query cache', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });

    const source = getLatestEventSource();
    source.emit('health', {
      health: {
        status: 'ok',
        uptime: 3_600_000,
        plugins: 3,
        upstreamReachable: true,
      },
    });

    await waitFor(() => {
      expect(screen.getByText('3 plugin(s), up 1h 0m')).toBeInTheDocument();
    });
  });

  it('hydrates delivery health from SSE when the plugin detail query has not resolved yet', async () => {
    const fixtures = createOperatorUiFixtures();
    let resolvePluginResponse: ((response: Response) => void) | undefined;
    const pendingPluginResponse = new Promise<Response>((resolve) => {
      resolvePluginResponse = resolve;
    });

    installOperatorUiMocks(fixtures, (requestUrl, method) => {
      if (requestUrl.pathname === '/plugins/logging' && method === 'GET') {
        return pendingPluginResponse;
      }

      return null;
    });

    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });

    await waitFor(() => {
      expect(screen.getByText('Logging loading')).toBeInTheDocument();
    });

    const source = getLatestEventSource();
    act(() => {
      source.emit('delivery-health', {
        plugin: {
          enabled: true,
          runtime: {
            deliveryHealth: {
              ...fixtures.plugin.runtime.deliveryHealth,
              overallHealth: 'retrying',
            },
            channels: fixtures.plugin.runtime.channels,
            spilloverOperations: fixtures.plugin.runtime.spilloverOperations,
            inspector: fixtures.plugin.runtime.inspector,
          },
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
      expect(screen.getByText('retrying')).toBeInTheDocument();
    });

    fixtures.plugin.runtime.deliveryHealth = {
      ...fixtures.plugin.runtime.deliveryHealth,
      overallHealth: 'retrying',
    };
    resolvePluginResponse?.(new Response(JSON.stringify(fixtures.plugin), {
      status: 200,
      headers: {
        'content-type': 'application/json',
      },
    }));
  });

  it('keeps the cached rules list when a malformed rules-stats SSE payload omits rules', async () => {
    renderOperatorUiAt('/ui/configuration');

    await screen.findByRole('heading', { name: 'Advanced config' });
    fireEvent.click(screen.getByRole('button', { name: /^Rules/ }));

    await waitFor(() => {
      expect(screen.getByText('rule-checkout')).toBeInTheDocument();
    });

    const source = getLatestEventSource();
    act(() => {
      source.emit('rules-stats', {});
    });

    await waitFor(() => {
      expect(screen.getByText('rule-checkout')).toBeInTheDocument();
    });
    expect(screen.queryByText('No rules configured.')).not.toBeInTheDocument();
  });

  it('shows an operator toast when spillover rejections increase over the SSE delivery-health stream', async () => {
    const fixtures = createOperatorUiFixtures();
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
    });

    const source = getLatestEventSource();
    const nextRuntime = structuredClone(fixtures.plugin.runtime);
    const primaryHttpDestination = nextRuntime.channels.default.remote.http.destinations[0];
    if (!primaryHttpDestination) {
      throw new Error('Expected a primary HTTP destination in the fixture runtime');
    }

    const currentSpillover = 'spillover' in primaryHttpDestination
      && typeof primaryHttpDestination.spillover === 'object'
      && primaryHttpDestination.spillover !== null
      ? primaryHttpDestination.spillover
      : undefined;

    primaryHttpDestination.droppedEvents = 3;
    Object.assign(primaryHttpDestination, {
      spillover: {
        ...(currentSpillover ?? {}),
        rejectedEvents: 2,
        lastError: 'Spillover capacity exceeded while handling delivery queue overflow: spilled oldest',
      },
    });

    act(() => {
      source.emit('delivery-health', {
        plugin: {
          enabled: true,
          runtime: {
            deliveryHealth: nextRuntime.deliveryHealth,
            channels: nextRuntime.channels,
            spilloverOperations: nextRuntime.spilloverOperations,
            inspector: nextRuntime.inspector,
          },
        },
      });
    });

    await waitFor(() => {
      expect(screen.getByText(/Spillover dropped 2 events for primary-http/i)).toBeInTheDocument();
    });
  });

  it('surfaces SSE reconnect state and resyncs live queries after the stream opens again', async () => {
    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });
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

  it('stops authenticated SSE reconnect attempts after 20 consecutive failures', async () => {
    window.sessionStorage.setItem(ADMIN_API_KEY_STORAGE_KEY, 'browser-admin-key');

    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname === '/sse' && method === 'GET') {
        const encoder = new TextEncoder();
        return new Response(new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode('retry: 1\n'));
            controller.enqueue(encoder.encode('event: ready\n'));
            controller.enqueue(encoder.encode('data: {"retryMs":1}\n\n'));
            controller.close();
          },
        }), {
          headers: {
            'content-type': 'text/event-stream',
          },
        });
      }

      return null;
    });

    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });

    await waitFor(() => {
      expect(screen.getByText('Live updates reconnecting')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(screen.getByText('Live updates unavailable')).toBeInTheDocument();
    }, { timeout: 4_000 });

    const fetchSpy = vi.mocked(fetch);
    const sseCalls = fetchSpy.mock.calls.filter(([input]) => (
      new URL(String(input), 'http://localhost').pathname === '/sse'
    ));

    expect(sseCalls).toHaveLength(21);
  });

  it('drops oversized authenticated SSE buffers and reconnects instead of holding them in memory', async () => {
    window.sessionStorage.setItem(ADMIN_API_KEY_STORAGE_KEY, 'browser-admin-key');

    let sseRequestCount = 0;
    installOperatorUiMocks(createOperatorUiFixtures(), (requestUrl, method) => {
      if (requestUrl.pathname !== '/sse' || method !== 'GET') {
        return null;
      }

      sseRequestCount += 1;
      const encoder = new TextEncoder();

      if (sseRequestCount === 1) {
        return new Response(new ReadableStream({
          start(controller) {
            controller.enqueue(encoder.encode(
              `event: delivery-health\ndata: {"padding":"${'x'.repeat(MAX_SSE_BUFFER + 128)}`,
            ));
          },
        }), {
          headers: {
            'content-type': 'text/event-stream',
          },
        });
      }

      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode('retry: 1\n'));
          controller.enqueue(encoder.encode('event: ready\n'));
          controller.enqueue(encoder.encode('data: {"retryMs":1}\n\n'));
        },
      }), {
        headers: {
          'content-type': 'text/event-stream',
        },
      });
    });

    renderOperatorUiAt('/ui/');
    await screen.findByRole('heading', { name: 'Overview' });

    await waitFor(() => {
      expect(screen.getByText('Live updates reconnecting')).toBeInTheDocument();
    });

    await waitFor(() => {
      expect(sseRequestCount).toBe(2);
    }, { timeout: 4_000 });
    await waitFor(() => {
      expect(screen.queryByText('Live updates reconnecting')).not.toBeInTheDocument();
    }, { timeout: 4_000 });
  });

  it('shows unavailable status copy when topbar queries fail instead of implying logging is disabled', async () => {
    vi.useFakeTimers();
    vi.stubGlobal('fetch', vi.fn(async () => (
      new Response(JSON.stringify({ error: 'admin offline' }), {
        status: 503,
        headers: {
          'content-type': 'application/json',
        },
      })
    )) as typeof fetch);

    renderOperatorUiAt('/ui/');

    expect(screen.getByRole('heading', { name: 'Overview' })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(8_000);
    });

    expect(screen.getByText('Admin unavailable')).toBeInTheDocument();
    expect(screen.getByText('Logging unavailable')).toBeInTheDocument();
    expect(screen.queryByText('Logging disabled')).not.toBeInTheDocument();
  });

  it('toggles the logging plugin state from the shared topbar control and refreshes the shell status', async () => {
    renderOperatorUiAt('/ui/');

    await screen.findByRole('heading', { name: 'Overview' });
    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Disable logging' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Disable logging' }));

    await waitFor(() => {
      expect(screen.getByText('Logging disabled')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Enable logging' })).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Enable logging' }));

    await waitFor(() => {
      expect(screen.getByText('Logging active')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Disable logging' })).toBeInTheDocument();
    });
  });
});
