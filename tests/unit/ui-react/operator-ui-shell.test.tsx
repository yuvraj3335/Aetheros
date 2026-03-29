// @vitest-environment jsdom

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OperatorUiApp } from '../../../src/ui/react-app/src/app.js';

describe('React operator UI shell', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);

      if (url === '/health') {
        return new Response(JSON.stringify({
          status: 'ok',
          uptime: 1200,
          plugins: 1,
        }), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (url === '/capabilities') {
        return new Response(JSON.stringify({
          product: {
            name: 'PlugCore',
            tagline: 'See what you are doing in minutes.',
            description: 'Capability catalog',
          },
          categories: [
            {
              id: 'logging',
              name: 'Logging',
              description: 'Structured logging',
              capabilities: [
                {
                  id: 'event-inspector',
                  name: 'Event Inspector',
                  summary: 'Live visibility',
                  details: ['Realtime log inspection'],
                },
              ],
            },
          ],
        }), {
          status: 200,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      return new Response('not found', { status: 404 });
    }) as typeof fetch);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    window.history.replaceState({}, '', '/ui/');
  });

  it('renders the React shell and typed dashboard data', async () => {
    window.history.replaceState({}, '', '/ui/');

    render(<OperatorUiApp />);

    expect(screen.getByRole('heading', { name: 'React + Vite Shell' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Dashboard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open legacy operator UI' })).toHaveAttribute('href', '/ui-legacy');

    await screen.findByRole('heading', { name: 'Dashboard' });
    await waitFor(() => {
      expect(screen.getByText('ok')).toBeInTheDocument();
      expect(screen.getByText('1 catalog sections')).toBeInTheDocument();
    });
  });
});
