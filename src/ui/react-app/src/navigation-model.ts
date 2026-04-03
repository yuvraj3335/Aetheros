export type OperatorNavGroupKey = 'start' | 'inspect' | 'ship' | 'build' | 'reference';

export interface OperatorNavGroupDefinition {
  key: OperatorNavGroupKey;
  label: string;
}

export interface OperatorNavItemDefinition {
  path: string;
  navLabel: string;
  group: OperatorNavGroupKey;
  end?: boolean;
}

export const OPERATOR_NAV_GROUPS: OperatorNavGroupDefinition[] = [
  { key: 'start', label: 'Start Here' },
  { key: 'inspect', label: 'Inspect' },
  { key: 'ship', label: 'Ship' },
  { key: 'build', label: 'Build' },
  { key: 'reference', label: 'Reference' },
];

export const OPERATOR_NAV_ITEMS: OperatorNavItemDefinition[] = [
  { path: '/', navLabel: 'Dashboard', group: 'start', end: true },
  { path: '/setup', navLabel: 'Setup', group: 'start' },
  { path: '/recipes', navLabel: 'Starter recipes', group: 'start' },
  { path: '/events', navLabel: 'Live events', group: 'inspect' },
  { path: '/simulator', navLabel: 'Payload tests', group: 'inspect' },
  { path: '/channels', navLabel: 'Channel policy', group: 'inspect' },
  { path: '/metrics', navLabel: 'Metrics', group: 'inspect' },
  { path: '/outputs', navLabel: 'Destinations', group: 'ship' },
  { path: '/delivery', navLabel: 'Delivery', group: 'ship' },
  { path: '/spillover', navLabel: 'Recovery queue', group: 'ship' },
  { path: '/reuse', navLabel: 'Shared templates', group: 'build' },
  { path: '/processing', navLabel: 'Processing', group: 'build' },
  { path: '/configuration', navLabel: 'Advanced config', group: 'build' },
  { path: '/capabilities', navLabel: 'Catalog', group: 'reference' },
  { path: '/learn', navLabel: 'Guides & API', group: 'reference' },
];

const ROUTE_LABELS = new Map(
  OPERATOR_NAV_ITEMS.map((route) => [route.path, route.navLabel] as const),
);

export const CANONICAL_OPERATOR_ROUTE_PATHS = new Set([
  ...OPERATOR_NAV_ITEMS.map((route) => route.path),
  '/config',
]);

export function getOperatorRouteLabel(pathname: string, fallback?: string): string {
  const normalizedPath = pathname === '/config' ? '/configuration' : pathname;
  return ROUTE_LABELS.get(normalizedPath) ?? fallback ?? pathname;
}
