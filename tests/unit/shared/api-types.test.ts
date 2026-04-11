import { describe, expectTypeOf, it } from 'vitest';
import type {
  AnyPluginDetailResponse,
  CapturedEvent as SharedCapturedEvent,
  ConfigGetResponse,
  ConfigResponse,
  ConfigSnapshotResponse,
  HealthResponse,
  LoggingConfig as SharedLoggingConfig,
  LoggingPluginPreflightRequest,
  LoggingPluginPreflightResponse,
  LoggingPluginDetailResponse,
  LoggingPluginRuntimeActionRequest,
  OperatorUiBootstrapResponseMap,
  OperatorUiSseEventMap,
  PluginConfigHistoryApplyRequest,
  PluginListItemResponse,
  PluginPreflightRequest,
  PluginPreflightResponse,
  PluginRuntimeActionRequest,
  PluginRuntimeActionResponse,
} from '../../../src/shared/api-types.js';
import type { CapturedEvent as RuntimeCapturedEvent } from '../../../src/plugins/logging/event-inspector.js';
import type {
  LoggingPreflightRequest as RuntimeLoggingPreflightRequest,
  LoggingPreflightResult as RuntimeLoggingPreflightResult,
} from '../../../src/plugins/logging/preflight.js';
import type { LoggingConfig as RuntimeLoggingConfig } from '../../../src/plugins/logging/types.js';
import type { PluginMetadata } from '../../../src/plugins/plugin.interface.js';

describe('shared admin/ui API contract', () => {
  it('keeps the operator UI bootstrap response map aligned with typed admin data', () => {
    expectTypeOf<OperatorUiBootstrapResponseMap['health']>().toEqualTypeOf<HealthResponse>();
    expectTypeOf<OperatorUiBootstrapResponseMap['health']['upstreamReachable']>()
      .toEqualTypeOf<boolean | null>();
    expectTypeOf<ConfigResponse>().toEqualTypeOf<ConfigGetResponse>();
    expectTypeOf<Extract<OperatorUiBootstrapResponseMap['config'], ConfigSnapshotResponse>['proxy']['target']>()
      .toEqualTypeOf<string>();
    expectTypeOf<OperatorUiBootstrapResponseMap['plugin']>().toEqualTypeOf<LoggingPluginDetailResponse>();
    expectTypeOf<AnyPluginDetailResponse['runtime']>().toEqualTypeOf<Record<string, unknown> | null | undefined>();
    expectTypeOf<PluginRuntimeActionRequest>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<PluginRuntimeActionResponse>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<PluginPreflightRequest>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<PluginPreflightResponse>().toEqualTypeOf<Record<string, unknown>>();
    expectTypeOf<PluginConfigHistoryApplyRequest>().toEqualTypeOf<{
      config: Record<string, unknown>;
      actor?: string;
      changeSummary?: string;
    }>();
    expectTypeOf<LoggingPluginRuntimeActionRequest['channel']>().toEqualTypeOf<'default' | 'audit' | undefined>();
    expectTypeOf<LoggingPluginPreflightRequest>().toEqualTypeOf<RuntimeLoggingPreflightRequest>();
    expectTypeOf<LoggingPluginPreflightResponse>().toEqualTypeOf<RuntimeLoggingPreflightResult>();
    expectTypeOf<PluginListItemResponse['priority']>().toEqualTypeOf<PluginMetadata['priority']>();
    expectTypeOf<LoggingPluginDetailResponse['priority']>().toEqualTypeOf<PluginMetadata['priority']>();
    expectTypeOf<SharedLoggingConfig>().toEqualTypeOf<RuntimeLoggingConfig>();
    expectTypeOf<SharedCapturedEvent>().toEqualTypeOf<RuntimeCapturedEvent>();
    expectTypeOf<OperatorUiBootstrapResponseMap['rules'][number]['stats']['totalMatches']>()
      .toEqualTypeOf<number>();
    expectTypeOf<OperatorUiBootstrapResponseMap['caps']['categories'][number]['id']>()
      .toEqualTypeOf<string>();
    expectTypeOf<OperatorUiBootstrapResponseMap['caps']['categories'][number]['capabilities'][number]['configHint']>()
      .toEqualTypeOf<string | undefined>();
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
