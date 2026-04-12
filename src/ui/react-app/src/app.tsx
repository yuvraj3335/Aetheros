import '@fontsource/geist-sans/latin-400.css';
import '@fontsource/geist-sans/latin-500.css';
import '@fontsource/geist-sans/latin-600.css';
import '@fontsource/geist-sans/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Component, Fragment, Suspense, type JSX, type ReactNode, useLayoutEffect, useState } from 'react';
import { AdminAuthPrompt } from './components/admin-auth.js';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { Button, ButtonLink, EmptyState, ToastViewport } from './components/ui.js';
import { OperatorSseBridge } from './lib/sse-bridge.js';
import { OperatorUiStateProvider } from './lib/ui-state.js';
import { CANONICAL_OPERATOR_ROUTE_PATHS } from './navigation-model.js';
import { OPERATOR_ROUTE_DEFINITIONS } from '@operator-route-manifest';
import { AppShell } from './shell.js';

function normalizeLegacyHashRoute(): void {
  if (typeof window === 'undefined' || !window.location.pathname.startsWith('/ui-legacy')) {
    return;
  }

  const rawHash = window.location.hash.replace(/^#/, '').trim();
  if (!rawHash) {
    return;
  }

  const normalizedRoute = rawHash.startsWith('/') ? rawHash : `/${rawHash}`;
  const targetRoute = normalizedRoute === '/config' ? '/configuration' : normalizedRoute;
  if (!CANONICAL_OPERATOR_ROUTE_PATHS.has(targetRoute)) {
    return;
  }

  window.history.replaceState(window.history.state, '', `/ui-legacy${targetRoute}`);
}

function getRouterBasename(): '/ui' | '/ui-legacy' {
  if (typeof window !== 'undefined' && window.location.pathname.startsWith('/ui-legacy')) {
    return '/ui-legacy';
  }

  return '/ui';
}

normalizeLegacyHashRoute();

export const OPERATOR_QUERY_MAX_RETRIES = 3;

export function getOperatorQueryRetryDelay(failureCount: number): number {
  return Math.min(1000 * 2 ** failureCount, 30_000);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: OPERATOR_QUERY_MAX_RETRIES,
        retryDelay: getOperatorQueryRetryDelay,
        staleTime: 15_000,
        refetchOnWindowFocus: false,
      },
    },
  });
}

const HTML_CHROME_CLASSES = [
  'scroll-pt-24',
  '[color-scheme:light]',
] as const;

const BODY_CHROME_CLASSES = [
  'm-0',
  'min-h-screen',
  'bg-[linear-gradient(180deg,hsl(0_0%_100%)_0%,var(--bg)_100%)]',
  'text-[var(--text)]',
  '[font-family:var(--font-family-sans)]',
  'antialiased',
  '[font-synthesis:none]',
  '[font-kerning:normal]',
  '[text-rendering:optimizeLegibility]',
] as const;

function OperatorUiDocumentChrome(): null {
  useLayoutEffect(() => {
    document.documentElement.classList.add(...HTML_CHROME_CLASSES);
    document.body.classList.add(...BODY_CHROME_CLASSES);

    return () => {
      document.documentElement.classList.remove(...HTML_CHROME_CLASSES);
      document.body.classList.remove(...BODY_CHROME_CLASSES);
    };
  }, []);

  return null;
}

interface OperatorRouteBoundaryState {
  error: Error | null;
  retryNonce: number;
}

class OperatorRouteBoundaryImpl extends Component<{
  children: ReactNode;
  resetKey: string;
  routeLabel: string;
}, OperatorRouteBoundaryState> {
  state: OperatorRouteBoundaryState = {
    error: null,
    retryNonce: 0,
  };

  static getDerivedStateFromError(error: Error): Partial<OperatorRouteBoundaryState> {
    return { error };
  }

  componentDidUpdate(prevProps: Readonly<{ children: ReactNode; resetKey: string; routeLabel: string }>): void {
    if (prevProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({
        error: null,
        retryNonce: 0,
      });
    }
  }

  private handleRetry = (): void => {
    this.setState((state) => ({
      error: null,
      retryNonce: state.retryNonce + 1,
    }));
  };

  render(): JSX.Element {
    if (this.state.error) {
      return (
        <div className="grid min-w-0 gap-4">
          <EmptyState
            title={`${this.props.routeLabel} hit an unexpected error`}
            message="Aetheros could not finish rendering this route. Retry the view or return to the dashboard while the rest of the operator UI stays available."
            tone="error"
            actions={(
              <>
                <Button onClick={this.handleRetry}>Retry route</Button>
                <ButtonLink tone="outline" to="/">Open dashboard</ButtonLink>
              </>
            )}
          />
        </div>
      );
    }

    return <Fragment key={this.state.retryNonce}>{this.props.children}</Fragment>;
  }
}

export function OperatorRouteBoundary({
  children,
  routeLabel,
}: {
  children: ReactNode;
  routeLabel: string;
}): JSX.Element {
  const location = useLocation();
  const resetKey = `${location.pathname}${location.search}${location.hash}`;

  return (
    <OperatorRouteBoundaryImpl resetKey={resetKey} routeLabel={routeLabel}>
      {children}
    </OperatorRouteBoundaryImpl>
  );
}

function OperatorRouteLoadingFallback({ routeLabel }: { routeLabel: string }): JSX.Element {
  return (
    <div className="min-h-24" aria-busy="true" aria-live="polite">
      <span className="sr-only">{`Loading ${routeLabel}`}</span>
    </div>
  );
}

export function OperatorUiApp(): JSX.Element {
  const [queryClient] = useState(() => createQueryClient());
  const basename = getRouterBasename();

  return (
    <QueryClientProvider client={queryClient}>
      <OperatorUiStateProvider>
        <OperatorUiDocumentChrome />
        <OperatorSseBridge />
        <BrowserRouter basename={basename}>
          <Routes>
            <Route path="/" element={<AppShell />}>
              {OPERATOR_ROUTE_DEFINITIONS.map((route) => (
                route.path === '/'
                  ? (
                    <Route
                      key={route.path}
                      index
                      element={(
                        <OperatorRouteBoundary routeLabel={route.navLabel}>
                          <Suspense fallback={<OperatorRouteLoadingFallback routeLabel={route.navLabel} />}>
                            {route.element}
                          </Suspense>
                        </OperatorRouteBoundary>
                      )}
                    />
                  )
                  : (
                    <Route
                      key={route.path}
                      path={route.path.slice(1)}
                      element={(
                        <OperatorRouteBoundary routeLabel={route.navLabel}>
                          <Suspense fallback={<OperatorRouteLoadingFallback routeLabel={route.navLabel} />}>
                            {route.element}
                          </Suspense>
                        </OperatorRouteBoundary>
                      )}
                    />
                  )
              ))}
              <Route path="config" element={<Navigate replace to="/configuration" />} />
              <Route path="*" element={<Navigate replace to="/" />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <AdminAuthPrompt />
        <ToastViewport />
      </OperatorUiStateProvider>
    </QueryClientProvider>
  );
}
