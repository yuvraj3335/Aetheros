import type { JSX } from 'react';
import { AdminKeysPage } from './routes/admin-keys-page.js';
import { CapabilitiesPage } from './routes/capabilities-page.js';
import { AuditPage } from './routes/audit-page.js';
import { ChannelsPage } from './routes/channels-page.js';
import { ConfigurationPage } from './routes/configuration-page.js';
import { DashboardPage } from './routes/dashboard-page.js';
import { DeliveryPage } from './routes/delivery-page.js';
import { EventsPage } from './routes/events-page.js';
import { FleetPage } from './routes/fleet-page.js';
import { LearnPage } from './routes/learn-page.js';
import { MetricsPage } from './routes/metrics-page.js';
import { OutputsPage } from './routes/outputs-page.js';
import { PluginsPage } from './routes/plugins-page.js';
import { ProcessingPage } from './routes/processing-page.js';
import { RecipesPage } from './routes/recipes-page.js';
import { RulesPage } from './routes/rules-page.js';
import { ReusePage } from './routes/reuse-page.js';
import { SetupPage } from './routes/setup-page.js';
import { SimulatorPage } from './routes/simulator-page.js';
import { SpilloverPage } from './routes/spillover-page.js';
import { OPERATOR_NAV_ITEMS, type OperatorNavItemDefinition } from './navigation-model.js';

export interface OperatorRouteDefinition {
  path: OperatorNavItemDefinition['path'];
  navLabel: OperatorNavItemDefinition['navLabel'];
  group: OperatorNavItemDefinition['group'];
  element: JSX.Element;
  end?: boolean;
}

const ROUTE_ELEMENTS: Record<OperatorRouteDefinition['path'], JSX.Element> = {
  '/': <DashboardPage />,
  '/capabilities': <CapabilitiesPage />,
  '/audit': <AuditPage />,
  '/admin/keys': <AdminKeysPage />,
  '/setup': <SetupPage />,
  '/recipes': <RecipesPage />,
  '/learn': <LearnPage />,
  '/channels': <ChannelsPage />,
  '/outputs': <OutputsPage />,
  '/events': <EventsPage />,
  '/simulator': <SimulatorPage />,
  '/delivery': <DeliveryPage />,
  '/spillover': <SpilloverPage />,
  '/metrics': <MetricsPage />,
  '/reuse': <ReusePage />,
  '/processing': <ProcessingPage />,
  '/rules': <RulesPage />,
  '/configuration': <ConfigurationPage />,
  '/fleet': <FleetPage />,
  '/plugins': <PluginsPage />,
};

export const OPERATOR_ROUTE_DEFINITIONS: OperatorRouteDefinition[] = OPERATOR_NAV_ITEMS.map((route) => ({
  ...route,
  element: ROUTE_ELEMENTS[route.path],
}));
