import { describe, expectTypeOf, it } from 'vitest';
import type { operations } from '../../../src/generated/admin-api.js';
import type {
  LoggingPluginDetailResponse,
  MetricsAlertsResponse as SharedMetricsAlertsResponse,
  MetricsTransitionsQuery as SharedMetricsTransitionsQuery,
  PluginConfigRollbackRequest,
  PluginPreflightRequest,
  PluginRuntimeActionRequest,
} from '../../../src/shared/api-types.js';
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
  it('tracks shared admin contracts plus generated operation params and responses', () => {
    expectTypeOf<LoggingPluginDetail>()
      .toEqualTypeOf<LoggingPluginDetailResponse>();
    expectTypeOf<MetricsAlertsResponse>()
      .toEqualTypeOf<SharedMetricsAlertsResponse>();
    expectTypeOf<MetricsTransitionsQuery>()
      .toEqualTypeOf<SharedMetricsTransitionsQuery>();
    expectTypeOf<MetricsTransitionsQuery>()
      .toEqualTypeOf<NonNullable<operations['getMetricTransitions']['parameters']['query']>>();
    expectTypeOf<Exclude<RuntimeActionRequest, undefined>>()
      .toEqualTypeOf<PluginRuntimeActionRequest>();
    expectTypeOf<Extract<RuntimeActionRequest, undefined>>()
      .toEqualTypeOf<undefined>();
    expectTypeOf<Exclude<PreflightRequest, undefined>>()
      .toEqualTypeOf<PluginPreflightRequest>();
    expectTypeOf<Extract<PreflightRequest, undefined>>()
      .toEqualTypeOf<undefined>();
    expectTypeOf<Exclude<RollbackConfigRequest, undefined>>()
      .toEqualTypeOf<PluginConfigRollbackRequest>();
    expectTypeOf<Extract<RollbackConfigRequest, undefined>>()
      .toEqualTypeOf<undefined>();
    expectTypeOf<RuleCreateResponse>()
      .toEqualTypeOf<operations['createRule']['responses']['201']['content']['application/json']>();
  });
});
