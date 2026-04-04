export type OperatorNavGroupKey = 'start' | 'inspect' | 'ship' | 'build' | 'reference';
export type OperatorTemplateFamily = 'overview' | 'operations' | 'discovery' | 'authoring' | 'review';

export interface OperatorNavGroupDefinition {
  key: OperatorNavGroupKey;
  label: string;
}

export interface OperatorNavItemDefinition {
  path: string;
  navLabel: string;
  group: OperatorNavGroupKey;
  purpose: string;
  template: OperatorTemplateFamily;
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
  { path: '/', navLabel: 'Dashboard', group: 'start', purpose: 'Confirm first evidence', template: 'overview', end: true },
  { path: '/setup', navLabel: 'Setup', group: 'start', purpose: 'Build a safe logging draft', template: 'authoring' },
  { path: '/recipes', navLabel: 'Starter recipes', group: 'start', purpose: 'Apply a scenario-backed starting point', template: 'discovery' },
  { path: '/events', navLabel: 'Live events', group: 'inspect', purpose: 'Verify captured traffic', template: 'operations' },
  { path: '/simulator', navLabel: 'Payload tests', group: 'inspect', purpose: 'Compare payload outcomes', template: 'operations' },
  { path: '/channels', navLabel: 'Channel policy', group: 'inspect', purpose: 'Compare default and audit policy', template: 'operations' },
  { path: '/metrics', navLabel: 'Metrics', group: 'inspect', purpose: 'Read delivery telemetry', template: 'operations' },
  { path: '/outputs', navLabel: 'Destinations', group: 'ship', purpose: 'Add and review remote outputs', template: 'authoring' },
  { path: '/delivery', navLabel: 'Delivery', group: 'ship', purpose: 'Inspect live delivery posture', template: 'operations' },
  { path: '/spillover', navLabel: 'Recovery queue', group: 'ship', purpose: 'Recover queued backlog safely', template: 'operations' },
  { path: '/reuse', navLabel: 'Shared templates', group: 'build', purpose: 'Reuse delivery defaults', template: 'authoring' },
  { path: '/processing', navLabel: 'Processing', group: 'build', purpose: 'Shape events before delivery', template: 'authoring' },
  { path: '/configuration', navLabel: 'Advanced config', group: 'build', purpose: 'Review the full logging config', template: 'review' },
  { path: '/capabilities', navLabel: 'Catalog', group: 'reference', purpose: 'Browse PlugCore capabilities', template: 'discovery' },
  { path: '/learn', navLabel: 'Guides & API', group: 'reference', purpose: 'Route questions into the live admin API', template: 'discovery' },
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
