import type { JSX } from 'react';
import { OPERATOR_NAV_ITEMS, type OperatorNavItemDefinition } from './navigation-model.js';

export interface OperatorRouteDefinition {
  path: OperatorNavItemDefinition['path'];
  navLabel: OperatorNavItemDefinition['navLabel'];
  group: OperatorNavItemDefinition['group'];
  element: JSX.Element;
  end?: boolean;
}

export function createOperatorRouteDefinitions(
  routeElements: Record<OperatorRouteDefinition['path'], JSX.Element>,
): OperatorRouteDefinition[] {
  return OPERATOR_NAV_ITEMS.map((route) => ({
    ...route,
    element: routeElements[route.path],
  }));
}
