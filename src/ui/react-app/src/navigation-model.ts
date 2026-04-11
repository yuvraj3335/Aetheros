export type OperatorNavGroupKey = 'start' | 'inspect' | 'ship' | 'build' | 'reference';
export type OperatorTemplateFamily = 'overview' | 'operations' | 'discovery' | 'authoring' | 'review';
export type OperatorContextualNavKey = 'delivery-workspace' | 'configuration-workspace';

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
  primary: boolean;
  primaryPath?: string;
  contextualNav?: OperatorContextualNavKey;
  end?: boolean;
}

export interface OperatorContextualNavDefinition {
  key: OperatorContextualNavKey;
  label: string;
  ariaLabel: string;
}

export const OPERATOR_NAV_GROUPS: OperatorNavGroupDefinition[] = [
  { key: 'start', label: 'Start Here' },
  { key: 'inspect', label: 'Inspect' },
  { key: 'ship', label: 'Ship' },
  { key: 'build', label: 'Build' },
  { key: 'reference', label: 'Reference' },
];

export const OPERATOR_NAV_ITEMS: OperatorNavItemDefinition[] = [
  { path: '/', navLabel: 'Dashboard', group: 'start', purpose: 'Confirm first evidence', template: 'overview', primary: true, end: true },
  { path: '/setup', navLabel: 'Setup', group: 'start', purpose: 'Build a safe logging draft', template: 'authoring', primary: true },
  { path: '/recipes', navLabel: 'Starter recipes', group: 'start', purpose: 'Apply a scenario-backed starting point', template: 'discovery', primary: true },
  { path: '/events', navLabel: 'Live events', group: 'inspect', purpose: 'Verify captured traffic', template: 'operations', primary: true },
  { path: '/simulator', navLabel: 'Payload tests', group: 'inspect', purpose: 'Compare payload outcomes', template: 'operations', primary: true },
  {
    path: '/channels',
    navLabel: 'Channel policy',
    group: 'inspect',
    purpose: 'Compare default and audit policy',
    template: 'operations',
    primary: false,
    primaryPath: '/delivery',
    contextualNav: 'delivery-workspace',
  },
  {
    path: '/metrics',
    navLabel: 'Metrics',
    group: 'inspect',
    purpose: 'Read delivery telemetry',
    template: 'operations',
    primary: false,
    primaryPath: '/delivery',
    contextualNav: 'delivery-workspace',
  },
  {
    path: '/outputs',
    navLabel: 'Destinations',
    group: 'ship',
    purpose: 'Add and review remote outputs',
    template: 'authoring',
    primary: true,
    contextualNav: 'configuration-workspace',
  },
  {
    path: '/delivery',
    navLabel: 'Delivery',
    group: 'ship',
    purpose: 'Inspect live delivery posture',
    template: 'operations',
    primary: true,
    contextualNav: 'delivery-workspace',
  },
  {
    path: '/spillover',
    navLabel: 'Recovery queue',
    group: 'ship',
    purpose: 'Recover queued backlog safely',
    template: 'operations',
    primary: false,
    primaryPath: '/delivery',
    contextualNav: 'delivery-workspace',
  },
  {
    path: '/reuse',
    navLabel: 'Shared templates',
    group: 'build',
    purpose: 'Reuse delivery defaults',
    template: 'authoring',
    primary: false,
    primaryPath: '/outputs',
    contextualNav: 'configuration-workspace',
  },
  {
    path: '/processing',
    navLabel: 'Processing',
    group: 'build',
    purpose: 'Shape events before delivery',
    template: 'authoring',
    primary: false,
    primaryPath: '/outputs',
    contextualNav: 'configuration-workspace',
  },
  {
    path: '/rules',
    navLabel: 'Rules',
    group: 'build',
    purpose: 'Tune route-specific logging behavior',
    template: 'operations',
    primary: true,
    contextualNav: 'configuration-workspace',
  },
  {
    path: '/configuration',
    navLabel: 'Advanced config',
    group: 'build',
    purpose: 'Review the full logging config',
    template: 'review',
    primary: false,
    primaryPath: '/outputs',
    contextualNav: 'configuration-workspace',
  },
  { path: '/capabilities', navLabel: 'Catalog', group: 'reference', purpose: 'Browse Aetheros capabilities', template: 'discovery', primary: true },
  { path: '/fleet', navLabel: 'Fleet', group: 'reference', purpose: 'Review registered hub instances', template: 'discovery', primary: true },
  { path: '/plugins', navLabel: 'Plugins', group: 'reference', purpose: 'Manage installed plugins', template: 'discovery', primary: true },
  { path: '/audit', navLabel: 'Audit log', group: 'reference', purpose: 'Review durable admin mutation history', template: 'discovery', primary: true },
  { path: '/admin/keys', navLabel: 'API keys', group: 'reference', purpose: 'Create and rotate scoped admin credentials', template: 'discovery', primary: true },
  { path: '/learn', navLabel: 'Guides & API', group: 'reference', purpose: 'Route questions into the live admin API', template: 'discovery', primary: true },
];

export const OPERATOR_PRIMARY_NAV_ITEMS = OPERATOR_NAV_ITEMS.filter((item) => item.primary);

export const OPERATOR_CONTEXTUAL_NAVS: OperatorContextualNavDefinition[] = [
  {
    key: 'delivery-workspace',
    label: 'Operate delivery',
    ariaLabel: 'Delivery workspace navigation',
  },
  {
    key: 'configuration-workspace',
    label: 'Configure delivery',
    ariaLabel: 'Configuration workspace navigation',
  },
];

const ROUTE_LABELS = new Map(
  OPERATOR_NAV_ITEMS.map((route) => [route.path, route.navLabel] as const),
);

export const CANONICAL_OPERATOR_ROUTE_PATHS = new Set([
  ...OPERATOR_NAV_ITEMS.map((route) => route.path),
  '/config',
]);

export function normalizeOperatorRoutePath(pathname: string): string {
  return pathname === '/config' ? '/configuration' : pathname;
}

function getOperatorPrimaryPath(route: OperatorNavItemDefinition): string {
  return route.primaryPath ?? route.path;
}

export function getOperatorRouteLabel(pathname: string, fallback?: string): string {
  const normalizedPath = normalizeOperatorRoutePath(pathname);
  return ROUTE_LABELS.get(normalizedPath) ?? fallback ?? pathname;
}

export function getOperatorRouteDefinition(pathname: string): OperatorNavItemDefinition | undefined {
  const normalizedPath = normalizeOperatorRoutePath(pathname);
  return OPERATOR_NAV_ITEMS.find((route) => route.path === normalizedPath);
}

export function getOperatorPrimaryNavDefinition(pathname: string): OperatorNavItemDefinition | undefined {
  const route = getOperatorRouteDefinition(pathname);
  if (!route) {
    return undefined;
  }

  const primaryPath = getOperatorPrimaryPath(route);
  return OPERATOR_PRIMARY_NAV_ITEMS.find((item) => item.path === primaryPath);
}

export function getOperatorContextualNav(pathname: string): {
  definition: OperatorContextualNavDefinition;
  items: OperatorNavItemDefinition[];
} | null {
  const route = getOperatorRouteDefinition(pathname);
  if (!route?.contextualNav) {
    return null;
  }

  const definition = OPERATOR_CONTEXTUAL_NAVS.find((item) => item.key === route.contextualNav);
  if (!definition) {
    return null;
  }

  const items = OPERATOR_NAV_ITEMS.filter((item) => item.contextualNav === route.contextualNav);
  if (items.length <= 1) {
    return null;
  }

  return {
    definition,
    items,
  };
}
