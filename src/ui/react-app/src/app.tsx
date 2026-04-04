import '@fontsource/public-sans/latin-400.css';
import '@fontsource/public-sans/latin-500.css';
import '@fontsource/public-sans/latin-600.css';
import '@fontsource/public-sans/latin-700.css';
import '@fontsource/ibm-plex-mono/latin-400.css';
import '@fontsource/ibm-plex-mono/latin-500.css';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { AdminAuthPrompt } from './components/admin-auth.js';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastViewport } from './components/ui.js';
import { OperatorSseBridge } from './lib/sse-bridge.js';
import { OperatorUiStateProvider } from './lib/ui-state.js';
import { CANONICAL_OPERATOR_ROUTE_PATHS } from './navigation-model.js';
import { OPERATOR_ROUTE_DEFINITIONS } from './route-manifest.js';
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

function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 1,
        staleTime: 15_000,
        refetchOnWindowFocus: false,
      },
    },
  });
}

export function OperatorUiApp(): JSX.Element {
  const [queryClient] = useState(() => createQueryClient());
  const basename = getRouterBasename();

  return (
    <QueryClientProvider client={queryClient}>
      <OperatorUiStateProvider>
        <OperatorSseBridge />
        <BrowserRouter basename={basename}>
          <Routes>
            <Route path="/" element={<AppShell />}>
              {OPERATOR_ROUTE_DEFINITIONS.map((route) => (
                route.path === '/'
                  ? <Route key={route.path} index element={route.element} />
                  : <Route key={route.path} path={route.path.slice(1)} element={route.element} />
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
