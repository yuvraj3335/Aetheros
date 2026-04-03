export type OperatorNavGroupKey = 'start' | 'inspect' | 'ship' | 'build' | 'reference';

export interface OperatorNavGroupDefinition {
  key: OperatorNavGroupKey;
  label: string;
}

export interface OperatorNavItemDefinition {
  path: string;
  navLabel: string;
  group: OperatorNavGroupKey;
  purpose: string;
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
  { path: '/', navLabel: 'Dashboard', group: 'start', purpose: 'Confirm first evidence', end: true },
  { path: '/setup', navLabel: 'Setup', group: 'start', purpose: 'Build a safe logging draft' },
  { path: '/recipes', navLabel: 'Starter recipes', group: 'start', purpose: 'Apply a scenario-backed starting point' },
  { path: '/events', navLabel: 'Live events', group: 'inspect', purpose: 'Verify captured traffic' },
  { path: '/simulator', navLabel: 'Payload tests', group: 'inspect', purpose: 'Compare payload outcomes' },
  { path: '/channels', navLabel: 'Channel policy', group: 'inspect', purpose: 'Compare default and audit policy' },
  { path: '/metrics', navLabel: 'Metrics', group: 'inspect', purpose: 'Read delivery telemetry' },
  { path: '/outputs', navLabel: 'Destinations', group: 'ship', purpose: 'Add and review remote outputs' },
  { path: '/delivery', navLabel: 'Delivery', group: 'ship', purpose: 'Inspect live delivery posture' },
  { path: '/spillover', navLabel: 'Recovery queue', group: 'ship', purpose: 'Recover queued backlog safely' },
  { path: '/reuse', navLabel: 'Shared templates', group: 'build', purpose: 'Reuse delivery defaults' },
  { path: '/processing', navLabel: 'Processing', group: 'build', purpose: 'Shape events before delivery' },
  { path: '/configuration', navLabel: 'Advanced config', group: 'build', purpose: 'Review the full logging config' },
  { path: '/capabilities', navLabel: 'Catalog', group: 'reference', purpose: 'Browse PlugCore capabilities' },
  { path: '/learn', navLabel: 'Guides & API', group: 'reference', purpose: 'Get guidance and API details' },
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

export function getOperatorRouteDefinition(pathname: string): OperatorNavItemDefinition | undefined {
  const normalizedPath = pathname === '/config' ? '/configuration' : pathname;
  return OPERATOR_NAV_ITEMS.find((route) => route.path === normalizedPath);
}
