import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ToastViewport } from './components/ui.js';
import { OperatorSseBridge } from './lib/sse-bridge.js';
import { OperatorUiStateProvider } from './lib/ui-state.js';
import { CapabilitiesPage } from './routes/capabilities-page.js';
import { ChannelsPage } from './routes/channels-page.js';
import { ConfigurationPage } from './routes/configuration-page.js';
import { DashboardPage } from './routes/dashboard-page.js';
import { DeliveryPage } from './routes/delivery-page.js';
import { EventsPage } from './routes/events-page.js';
import { MetricsPage } from './routes/metrics-page.js';
import { OutputsPage } from './routes/outputs-page.js';
import { ProcessingPage } from './routes/processing-page.js';
import { RecipesPage } from './routes/recipes-page.js';
import { ReusePage } from './routes/reuse-page.js';
import { LearnPage } from './routes/learn-page.js';
import { SetupPage } from './routes/setup-page.js';
import { SimulatorPage } from './routes/simulator-page.js';
import { SpilloverPage } from './routes/spillover-page.js';
import { AppShell } from './shell.js';

const CANONICAL_ROUTES = new Set([
  '/',
  '/capabilities',
  '/setup',
  '/recipes',
  '/learn',
  '/channels',
  '/outputs',
  '/events',
  '/simulator',
  '/delivery',
  '/spillover',
  '/metrics',
  '/reuse',
  '/processing',
  '/configuration',
  '/config',
]);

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
  if (!CANONICAL_ROUTES.has(targetRoute)) {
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
              <Route index element={<DashboardPage />} />
              <Route path="capabilities" element={<CapabilitiesPage />} />
              <Route path="setup" element={<SetupPage />} />
              <Route path="recipes" element={<RecipesPage />} />
              <Route path="learn" element={<LearnPage />} />
              <Route path="channels" element={<ChannelsPage />} />
              <Route path="outputs" element={<OutputsPage />} />
              <Route path="events" element={<EventsPage />} />
              <Route path="simulator" element={<SimulatorPage />} />
              <Route path="delivery" element={<DeliveryPage />} />
              <Route path="spillover" element={<SpilloverPage />} />
              <Route path="metrics" element={<MetricsPage />} />
              <Route path="reuse" element={<ReusePage />} />
              <Route path="processing" element={<ProcessingPage />} />
              <Route path="configuration" element={<ConfigurationPage />} />
              <Route path="config" element={<Navigate replace to="/configuration" />} />
              <Route path="*" element={<Navigate replace to="/" />} />
            </Route>
          </Routes>
        </BrowserRouter>
        <ToastViewport />
      </OperatorUiStateProvider>
    </QueryClientProvider>
  );
}
