// @vitest-environment jsdom

import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { JSX } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import {
  createQueryClient,
  getOperatorQueryRetryDelay,
  OPERATOR_QUERY_MAX_RETRIES,
  OperatorRouteBoundary,
} from '../../../src/ui/react-app/src/app.js';
import { api, healthQueryOptions, REQUEST_TIMEOUT_MS } from '../../../src/ui/react-app/src/lib/api.js';

function HealthQueryProbe(): null {
  useQuery(healthQueryOptions());
  return null;
}

describe('operator UI app runtime guards', () => {
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  it('contains route render failures inside a retryable route boundary', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let shouldThrow = true;

    function FlakyRoute(): JSX.Element {
      if (shouldThrow) {
        throw new Error('render boom');
      }

      return <div>Recovered route content</div>;
    }

    render(
      <MemoryRouter>
        <OperatorRouteBoundary routeLabel="Overview">
          <FlakyRoute />
        </OperatorRouteBoundary>
      </MemoryRouter>,
    );

    expect(await screen.findByRole('heading', { name: 'Overview hit an unexpected error' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open dashboard' })).toHaveAttribute('href', '/');

    shouldThrow = false;
    fireEvent.click(screen.getByRole('button', { name: 'Retry route' }));

    expect(await screen.findByText('Recovered route content')).toBeInTheDocument();
    consoleErrorSpy.mockRestore();
  });

  it('aborts in-flight React Query requests when the route observer unmounts', async () => {
    let requestSignal: AbortSignal | undefined;

    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        requestSignal = init?.signal ?? undefined;
        requestSignal?.addEventListener('abort', () => {
          reject(requestSignal?.reason ?? new DOMException('Aborted', 'AbortError'));
        }, { once: true });
      })
    )) as typeof fetch);

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: {
          retry: false,
        },
      },
    });

    const view = render(
      <QueryClientProvider client={queryClient}>
        <HealthQueryProbe />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(requestSignal).toBeDefined());
    expect(requestSignal?.aborted).toBe(false);

    view.unmount();

    await waitFor(() => expect(requestSignal?.aborted).toBe(true));
    queryClient.clear();
  });

  it('preserves parent abort reasons for requestJson-backed calls', async () => {
    const cancellation = new Error('preview superseded');

    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        signal?.addEventListener('abort', () => {
          reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        }, { once: true });
      })
    )) as typeof fetch);

    const controller = new AbortController();
    const request = api.getHealth({ signal: controller.signal });

    controller.abort(cancellation);

    await expect(request).rejects.toBe(cancellation);
  });

  it('times out requestJson-backed calls after 30 seconds', async () => {
    vi.useFakeTimers();

    vi.stubGlobal('fetch', vi.fn((_input: RequestInfo | URL, init?: RequestInit) => (
      new Promise<Response>((_resolve, reject) => {
        const signal = init?.signal;
        signal?.addEventListener('abort', () => {
          reject(signal.reason ?? new DOMException('Aborted', 'AbortError'));
        }, { once: true });
      })
    )) as typeof fetch);

    const request = expect(api.getHealth()).rejects.toThrow('Request to /health timed out after 30s');

    await vi.advanceTimersByTimeAsync(REQUEST_TIMEOUT_MS);

    await request;
  });

  it('uses shared React Query retries with exponential backoff', () => {
    const queryClient = createQueryClient();
    const queries = queryClient.getDefaultOptions().queries;

    expect(queries?.retry).toBe(OPERATOR_QUERY_MAX_RETRIES);
    expect(queries?.retryDelay).toBe(getOperatorQueryRetryDelay);
    expect(getOperatorQueryRetryDelay(0)).toBe(1000);
    expect(getOperatorQueryRetryDelay(1)).toBe(2000);
    expect(getOperatorQueryRetryDelay(2)).toBe(4000);
  });
});
