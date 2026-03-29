import { describe, expectTypeOf, it } from 'vitest';
import type {
  ConfigSnapshotResponse,
  HealthResponse,
  LoggingPluginDetailResponse,
  OperatorUiBootstrapResponseMap,
  OperatorUiSseEventMap,
} from '../../../src/shared/api-types.js';

describe('shared admin/ui API contract', () => {
  it('keeps the operator UI bootstrap response map aligned with typed admin data', () => {
    expectTypeOf<OperatorUiBootstrapResponseMap['health']>().toEqualTypeOf<HealthResponse>();
    expectTypeOf<Extract<OperatorUiBootstrapResponseMap['config'], ConfigSnapshotResponse>['proxy']['target']>()
      .toEqualTypeOf<string>();
    expectTypeOf<OperatorUiBootstrapResponseMap['plugin']>().toEqualTypeOf<LoggingPluginDetailResponse>();
    expectTypeOf<OperatorUiBootstrapResponseMap['rules'][number]['stats']['totalMatches']>()
      .toEqualTypeOf<number>();
    expectTypeOf<OperatorUiBootstrapResponseMap['caps']['categories'][number]['id']>()
      .toEqualTypeOf<string>();
    expectTypeOf<OperatorUiBootstrapResponseMap['metricsJson']['overallHealth']>()
      .toEqualTypeOf<LoggingPluginDetailResponse['runtime']['deliveryHealth']['overallHealth']>();
    expectTypeOf<OperatorUiBootstrapResponseMap['alerts']['summary']['status']>()
      .toEqualTypeOf<OperatorUiSseEventMap['metrics-snapshot']['alerts']['summary']['status']>();
    expectTypeOf<OperatorUiBootstrapResponseMap['configHistory']['revisions'][number]['diffSummary']['total']>()
      .toEqualTypeOf<number>();
    expectTypeOf<OperatorUiSseEventMap['ready']['retryMs']>().toEqualTypeOf<number>();
    expectTypeOf<OperatorUiSseEventMap['delivery-health']['plugin']['runtime']['deliveryHealth']['overallHealth']>()
      .toEqualTypeOf<LoggingPluginDetailResponse['runtime']['deliveryHealth']['overallHealth']>();
    expectTypeOf<OperatorUiSseEventMap['rules-stats']['rules'][number]['stats']['totalMatches']>()
      .toEqualTypeOf<number>();
  });
});
