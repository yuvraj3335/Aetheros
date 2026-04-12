import { lazy, type ComponentType, type JSX, type LazyExoticComponent } from 'react';
import { createOperatorRouteDefinitions, type OperatorRouteDefinition } from './route-manifest.shared.js';

type RouteComponent = ComponentType<Record<string, never>>;

function lazyNamedRoute<TModule extends Record<string, unknown>>(
  loader: () => Promise<TModule>,
  exportName: keyof TModule,
): LazyExoticComponent<RouteComponent> {
  return lazy(async () => {
    const module = await loader();
    const routeComponent = module[exportName];

    if (typeof routeComponent !== 'function') {
      throw new TypeError(`Expected ${String(exportName)} to export a route component.`);
    }

    return {
      default: routeComponent as RouteComponent,
    };
  });
}

const DashboardPage = lazyNamedRoute(() => import('./routes/dashboard-page.js'), 'DashboardPage');
const CapabilitiesPage = lazyNamedRoute(() => import('./routes/capabilities-page.js'), 'CapabilitiesPage');
const AuditPage = lazyNamedRoute(() => import('./routes/audit-page.js'), 'AuditPage');
const AdminKeysPage = lazyNamedRoute(() => import('./routes/admin-keys-page.js'), 'AdminKeysPage');
const SetupPage = lazyNamedRoute(() => import('./routes/setup-page.js'), 'SetupPage');
const RecipesPage = lazyNamedRoute(() => import('./routes/recipes-page.js'), 'RecipesPage');
const LearnPage = lazyNamedRoute(() => import('./routes/learn-page.js'), 'LearnPage');
const ChannelsPage = lazyNamedRoute(() => import('./routes/channels-page.js'), 'ChannelsPage');
const OutputsPage = lazyNamedRoute(() => import('./routes/outputs-page.js'), 'OutputsPage');
const EventsPage = lazyNamedRoute(() => import('./routes/events-page.js'), 'EventsPage');
const SimulatorPage = lazyNamedRoute(() => import('./routes/simulator-page.js'), 'SimulatorPage');
const DeliveryPage = lazyNamedRoute(() => import('./routes/delivery-page.js'), 'DeliveryPage');
const SpilloverPage = lazyNamedRoute(() => import('./routes/spillover-page.js'), 'SpilloverPage');
const MetricsPage = lazyNamedRoute(() => import('./routes/metrics-page.js'), 'MetricsPage');
const ReusePage = lazyNamedRoute(() => import('./routes/reuse-page.js'), 'ReusePage');
const ProcessingPage = lazyNamedRoute(() => import('./routes/processing-page.js'), 'ProcessingPage');
const RulesPage = lazyNamedRoute(() => import('./routes/rules-page.js'), 'RulesPage');
const ConfigurationPage = lazyNamedRoute(() => import('./routes/configuration-page.js'), 'ConfigurationPage');
const FleetPage = lazyNamedRoute(() => import('./routes/fleet-page.js'), 'FleetPage');
const PluginsPage = lazyNamedRoute(() => import('./routes/plugins-page.js'), 'PluginsPage');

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

export const OPERATOR_ROUTE_DEFINITIONS = createOperatorRouteDefinitions(ROUTE_ELEMENTS);
