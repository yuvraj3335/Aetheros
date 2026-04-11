import type { UseQueryOptions } from '@tanstack/react-query';
import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  alertsQueryOptions,
  capabilitiesQueryOptions,
  configHistoryQueryOptions,
  configQueryOptions,
  healthQueryOptions,
  metricsQueryOptions,
  openApiQueryOptions,
  OPERATOR_QUERY_KEYS,
  pluginDetailQueryOptions,
  pluginQueryOptions,
  pluginsQueryOptions,
  recentEventsQueryOptions,
  recipesQueryOptions,
  rulesQueryOptions,
} from '../../../src/ui/react-app/src/lib/api.js';
import type {
  CapabilitiesResponse,
  ConfigHistoryListResponse,
  ConfigResponse,
  HealthResponse,
  PluginDetail,
  LoggingPluginDetail,
  MetricsAlertsResponse,
  MetricsJsonResponse,
  OpenApiDocument,
  PluginsListResponse,
  RecentEventsResponse,
  RecipesResponse,
  RulesResponse,
} from '../../../src/ui/react-app/src/types/api.js';

type OperatorQueryOptions<TData, TQueryKey extends readonly unknown[]> = UseQueryOptions<
  TData,
  Error,
  TData,
  TQueryKey
>;

type RecentEventsQueryKey = readonly [...typeof OPERATOR_QUERY_KEYS.recentEvents, number];
type PluginDetailQueryKey = ReturnType<typeof OPERATOR_QUERY_KEYS.pluginByName>;

describe('operator query option helpers', () => {
  it('returns React Query observer options for every shared operator query helper', () => {
    expectTypeOf<ReturnType<typeof healthQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<HealthResponse, typeof OPERATOR_QUERY_KEYS.health>
    >();
    expectTypeOf<ReturnType<typeof configQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<ConfigResponse, typeof OPERATOR_QUERY_KEYS.config>
    >();
    expectTypeOf<ReturnType<typeof recipesQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<RecipesResponse, typeof OPERATOR_QUERY_KEYS.recipes>
    >();
    expectTypeOf<ReturnType<typeof pluginsQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<PluginsListResponse, typeof OPERATOR_QUERY_KEYS.plugins>
    >();
    expectTypeOf<ReturnType<typeof pluginDetailQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<PluginDetail, PluginDetailQueryKey>
    >();
    expectTypeOf<ReturnType<typeof pluginQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<LoggingPluginDetail, typeof OPERATOR_QUERY_KEYS.plugin>
    >();
    expectTypeOf<ReturnType<typeof openApiQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<OpenApiDocument, typeof OPERATOR_QUERY_KEYS.openApi>
    >();
    expectTypeOf<ReturnType<typeof rulesQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<RulesResponse, typeof OPERATOR_QUERY_KEYS.rules>
    >();
    expectTypeOf<ReturnType<typeof capabilitiesQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<CapabilitiesResponse, typeof OPERATOR_QUERY_KEYS.capabilities>
    >();
    expectTypeOf<ReturnType<typeof metricsQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<MetricsJsonResponse, typeof OPERATOR_QUERY_KEYS.metricsJson>
    >();
    expectTypeOf<ReturnType<typeof alertsQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<MetricsAlertsResponse, typeof OPERATOR_QUERY_KEYS.alerts>
    >();
    expectTypeOf<ReturnType<typeof configHistoryQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<ConfigHistoryListResponse, typeof OPERATOR_QUERY_KEYS.configHistory>
    >();
    expectTypeOf<ReturnType<typeof recentEventsQueryOptions>>().toEqualTypeOf<
      OperatorQueryOptions<RecentEventsResponse, RecentEventsQueryKey>
    >();
  });

  it('preserves the existing polling cadence and keyed-by-limit cache behavior', () => {
    expect(healthQueryOptions().refetchInterval).toBe(15_000);
    expect(configQueryOptions().refetchInterval).toBe(15_000);
    expect(recipesQueryOptions().refetchInterval).toBe(60_000);
    expect(pluginsQueryOptions().refetchInterval).toBe(60_000);
    expect(recentEventsQueryOptions(40).queryKey).toEqual([
      ...OPERATOR_QUERY_KEYS.recentEvents,
      40,
    ]);
    expect(healthQueryOptions().refetchOnWindowFocus).toBe(false);
    expect(recentEventsQueryOptions(40).refetchOnWindowFocus).toBe(false);
  });
});
