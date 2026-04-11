import { describe, expectTypeOf, it } from 'vitest';
import type {
  CapturedEvent as SharedCapturedEvent,
  ConfigGetResponse,
  ConfigResponse,
  ConfigSnapshotResponse,
  HealthResponse,
  LoggingConfig as SharedLoggingConfig,
  LoggingPluginDetailResponse,
  OperatorUiBootstrapResponseMap,
  OperatorUiSseEventMap,
} from '../../../src/shared/api-types.js';
import type { CapturedEvent as RuntimeCapturedEvent } from '../../../src/plugins/logging/event-inspector.js';
import type { LoggingConfig as RuntimeLoggingConfig } from '../../../src/plugins/logging/types.js';

describe('shared admin/ui API contract', () => {
  it('keeps the operator UI bootstrap response map aligned with typed admin data', () => {
    expectTypeOf<OperatorUiBootstrapResponseMap['health']>().toEqualTypeOf<HealthResponse>();
    expectTypeOf<OperatorUiBootstrapResponseMap['health']['upstreamReachable']>()
      .toEqualTypeOf<boolean | null>();
    expectTypeOf<ConfigResponse>().toEqualTypeOf<ConfigGetResponse>();
    expectTypeOf<Extract<OperatorUiBootstrapResponseMap['config'], ConfigSnapshotResponse>['proxy']['target']>()
      .toEqualTypeOf<string>();
    expectTypeOf<OperatorUiBootstrapResponseMap['plugin']>().toEqualTypeOf<LoggingPluginDetailResponse>();
    expectTypeOf<SharedLoggingConfig>().toEqualTypeOf<RuntimeLoggingConfig>();
    expectTypeOf<SharedCapturedEvent>().toEqualTypeOf<RuntimeCapturedEvent>();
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
