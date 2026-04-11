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
    expectTypeOf<MetricsTransitionsQuery['since']>()
      .toEqualTypeOf<SharedMetricsTransitionsQuery['since']>();
    expectTypeOf<MetricsTransitionsQuery['since']>()
      .toEqualTypeOf<NonNullable<operations['getMetricTransitions']['parameters']['query']>['since']>();
    expectTypeOf<RuntimeActionRequest>()
      .toEqualTypeOf<PluginRuntimeActionRequest | undefined>();
    expectTypeOf<PreflightRequest>()
      .toEqualTypeOf<PluginPreflightRequest | undefined>();
    expectTypeOf<RollbackConfigRequest>()
      .toEqualTypeOf<PluginConfigRollbackRequest | undefined>();
    expectTypeOf<RuleCreateResponse>()
      .toEqualTypeOf<operations['createRule']['responses']['201']['content']['application/json']>();
  });
});
