import { describe, expectTypeOf, it } from 'vitest';
import type { components, operations } from '../../../src/generated/admin-api.js';
import type {
  LoggingPluginDetail,
  MetricsAlertsResponse,
  MetricsTransitionsQuery,
  PreflightRequest,
  RollbackConfigRequest,
  RuntimeActionRequest,
  RuleCreateResponse,
} from '../../../src/ui/react-app/src/types/api.js';

describe('react admin API type aliases', () => {
  it('tracks generated OpenAPI operation IDs and response codes', () => {
    expectTypeOf<LoggingPluginDetail>()
      .toEqualTypeOf<components['schemas']['LoggingPluginDetailResponse']>();
    expectTypeOf<MetricsAlertsResponse>()
      .toEqualTypeOf<operations['getMetricAlerts']['responses']['200']['content']['application/json']>();
    expectTypeOf<MetricsTransitionsQuery>()
      .toEqualTypeOf<NonNullable<operations['getMetricTransitions']['parameters']['query']>>();
    expectTypeOf<RuntimeActionRequest>()
      .toEqualTypeOf<
        NonNullable<operations['runPluginRuntimeAction']['requestBody']>['content']['application/json'] | undefined
      >();
    expectTypeOf<PreflightRequest>()
      .toEqualTypeOf<
        NonNullable<operations['runPluginPreflight']['requestBody']>['content']['application/json'] | undefined
      >();
    expectTypeOf<RollbackConfigRequest>()
      .toEqualTypeOf<
        NonNullable<operations['rollbackPluginConfigHistory']['requestBody']>['content']['application/json'] | undefined
      >();
    expectTypeOf<RuleCreateResponse>()
      .toEqualTypeOf<operations['createRule']['responses']['201']['content']['application/json']>();
  });
});
