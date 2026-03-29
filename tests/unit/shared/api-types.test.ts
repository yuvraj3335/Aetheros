import { describe, expect, expectTypeOf, it } from 'vitest';
import type {
  ConfigSnapshotResponse,
  HealthResponse,
  LoggingPluginDetailResponse,
  OperatorUiBootstrapResponseMap,
  OperatorUiSseEventMap,
} from '../../../src/shared/api-types.js';
import { OPERATOR_UI_BOOTSTRAP_ENDPOINTS } from '../../../src/ui/operator-ui/script/api.js';
import type { OperatorUiState } from '../../../src/ui/operator-ui/script/state.js';

describe('shared admin/ui API contract', () => {
  it('keeps the operator UI bootstrap endpoints aligned with typed state', () => {
    expect(Object.keys(OPERATOR_UI_BOOTSTRAP_ENDPOINTS)).toEqual([
      'health',
      'plugin',
      'config',
      'rules',
      'caps',
      'metricsJson',
      'alerts',
      'configHistory',
    ]);

    expectTypeOf(OPERATOR_UI_BOOTSTRAP_ENDPOINTS).toMatchTypeOf<Record<keyof OperatorUiBootstrapResponseMap, string>>();
    expectTypeOf<OperatorUiState['health']>().toEqualTypeOf<HealthResponse | null>();
    expectTypeOf<OperatorUiState['plugin']>().toEqualTypeOf<LoggingPluginDetailResponse | null>();
    expectTypeOf<OperatorUiState['rules']>().toEqualTypeOf<OperatorUiBootstrapResponseMap['rules'] | null>();
    expectTypeOf<OperatorUiState['caps']>().toEqualTypeOf<OperatorUiBootstrapResponseMap['caps'] | null>();
    expectTypeOf<OperatorUiState['metricsJson']>().toEqualTypeOf<OperatorUiBootstrapResponseMap['metricsJson'] | null>();
    expectTypeOf<OperatorUiState['alerts']>().toEqualTypeOf<OperatorUiBootstrapResponseMap['alerts'] | null>();
    expectTypeOf<OperatorUiState['configHistory']>().toEqualTypeOf<OperatorUiBootstrapResponseMap['configHistory'] | null>();
    expectTypeOf<NonNullable<OperatorUiState['plugin']>['runtime']['deliveryHealth']['overallHealth']>()
      .toEqualTypeOf<LoggingPluginDetailResponse['runtime']['deliveryHealth']['overallHealth']>();
    expectTypeOf<Extract<NonNullable<OperatorUiState['config']>, ConfigSnapshotResponse>['proxy']['target']>()
      .toEqualTypeOf<string>();
    expectTypeOf<NonNullable<OperatorUiState['alerts']>['summary']['status']>()
      .toEqualTypeOf<OperatorUiBootstrapResponseMap['alerts']['summary']['status']>();
    expectTypeOf<NonNullable<OperatorUiState['configHistory']>['revisions'][number]['diffSummary']['total']>()
      .toEqualTypeOf<number>();
    expectTypeOf<OperatorUiSseEventMap['ready']['retryMs']>().toEqualTypeOf<number>();
    expectTypeOf<OperatorUiSseEventMap['delivery-health']['plugin']['runtime']['deliveryHealth']['overallHealth']>()
      .toEqualTypeOf<LoggingPluginDetailResponse['runtime']['deliveryHealth']['overallHealth']>();
    expectTypeOf<OperatorUiSseEventMap['rules-stats']['rules'][number]['stats']['totalMatches']>()
      .toEqualTypeOf<number>();
  });
});
