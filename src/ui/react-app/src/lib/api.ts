import type { UseQueryOptions } from '@tanstack/react-query';
import type {
  AggregateEventsQuery,
  AggregateEventsResponse,
  ApiErrorResponse,
  ApplyConfigRequest,
  ApplyConfigResponse,
  RecipeApplyRequest,
  RecipeApplyResponse,
  CapabilitiesResponse,
  ClearEventsResponse,
  ConfigHistoryDiffResponse,
  ConfigHistoryListResponse,
  ConfigHistoryRevisionResponse,
  ConfigExportResponse,
  ConfigImportRequest,
  ConfigImportResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
  ConfigValidateRequest,
  ConfigValidationResponse,
  ConfigResponse,
  HealthResponse,
  LoggingPluginDetail,
  MetricsAlertMuteRequest,
  MetricsAlertThresholdUpdateRequest,
  MetricsAlertsResponse,
  MetricsJsonResponse,
  MetricsTransitionsQuery,
  MetricsTransitionsResponse,
  OpenApiDocument,
  PluginConfigApplyRequest,
  PluginConfigApplyResponse,
  PluginConfigHistoryListResponse,
  PluginToggleResponse,
  PluginDetail,
  PluginsListResponse,
  PreflightRequest,
  PreflightResponse,
  PrivacyPreviewRequest,
  PrivacyPreviewResponse,
  RecipesResponse,
  RecentEventsQuery,
  RecentEventsResponse,
  RollbackConfigRequest,
  RollbackConfigResponse,
  RuleCreateRequest,
  RuleCreateResponse,
  RuleDeleteResponse,
  RuleTestRequest,
  RuleTestResponse,
  RulesResponse,
  RuleUpdateRequest,
  RuleUpdateResponse,
  RuntimeActionRequest,
  RuntimeActionResponse,
  SimulateRequest,
  SimulateResponse,
} from '../types/api.js';
import { buildAdminAuthHeaders, openAdminAuthPrompt } from './admin-auth.js';
import { queryKeys } from './query-keys.js';

const LIVE_REFETCH_MS = 15_000;
const SLOW_REFETCH_MS = 60_000;

export const OPERATOR_QUERY_KEYS = {
  health: queryKeys.health,
  config: queryKeys.config,
  recipes: queryKeys.recipes,
  openApi: queryKeys.openApi,
  plugins: queryKeys.plugins,
  plugin: queryKeys.plugin,
  pluginByName: queryKeys.pluginByName,
  rules: queryKeys.rules,
  capabilities: queryKeys.capabilities,
  metricsJson: queryKeys.metrics,
  alerts: queryKeys.alerts,
  metricsTransitions: queryKeys.metricsTransitions,
  configHistory: queryKeys.configHistory,
  pluginConfigHistory: queryKeys.pluginConfigHistory,
  recentEvents: queryKeys.recentEvents,
  aggregateEvents: queryKeys.aggregateEvents,
  eventsRoot: queryKeys.eventsRoot,
} as const;

type OperatorQueryOptions<TData, TQueryKey extends readonly unknown[]> = UseQueryOptions<
  TData,
  Error,
  TData,
  TQueryKey
>;

type PluginDetailQueryKey = ReturnType<typeof OPERATOR_QUERY_KEYS.pluginByName>;
type PluginConfigHistoryQueryKey = ReturnType<typeof OPERATOR_QUERY_KEYS.pluginConfigHistory>;
type RecentEventsQueryKey = readonly [...typeof OPERATOR_QUERY_KEYS.recentEvents, number];
type AggregateEventsQueryKey = readonly [...typeof OPERATOR_QUERY_KEYS.aggregateEvents, string];
type MetricsTransitionsQueryKey = readonly [...typeof OPERATOR_QUERY_KEYS.metricsTransitions, string];

export class ApiError extends Error {
  readonly status: number;
  readonly body: ApiErrorResponse | null;

  constructor(path: string, status: number, body: ApiErrorResponse | null) {
    super(body?.error ?? `Request to ${path} failed with status ${status}`);
    this.name = 'ApiError';
    this.status = status;
    this.body = body;
  }
}

interface SafeResponse<TBody> {
  ok: boolean;
  status: number;
  body: TBody | ApiErrorResponse | null;
}

function buildQueryString(params: Record<string, string | number | null | undefined>): string {
  const searchParams = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === '') {
      return;
    }
    searchParams.set(key, String(value));
  });
  const query = searchParams.toString();
  return query ? `?${query}` : '';
}

function buildPluginPath(name: string, suffix = ''): string {
  return `/plugins/${encodeURIComponent(name)}${suffix}`;
}

function buildMetricAlertPath(id: string, suffix = ''): string {
  return `/metrics/alerts/${encodeURIComponent(id)}${suffix}`;
}

function buildRequestHeaders(init?: RequestInit): Headers {
  const headers = new Headers(init?.headers);
  headers.set('accept', 'application/json');

  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  buildAdminAuthHeaders().forEach((value, key) => {
    if (!headers.has(key)) {
      headers.set(key, value);
    }
  });

  return headers;
}

async function requestJson<TResponse>(
  path: string,
  init?: RequestInit,
): Promise<TResponse> {
  const response = await fetch(path, {
    ...init,
    headers: buildRequestHeaders(init),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const body = isJson
    ? await response.json().catch(() => null) as ApiErrorResponse | TResponse | null
    : null;

  if (!response.ok) {
    if (response.status === 401) {
      openAdminAuthPrompt({
        message: (body as ApiErrorResponse | null)?.error ?? null,
      });
    }
    throw new ApiError(path, response.status, body as ApiErrorResponse | null);
  }

  return body as TResponse;
}

async function safeRequestJson<TResponse>(path: string, init?: RequestInit): Promise<SafeResponse<TResponse>> {
  try {
    const body = await requestJson<TResponse>(path, init);
    return {
      ok: true,
      status: 200,
      body,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        status: error.status,
        body: error.body,
      };
    }
    return {
      ok: false,
      status: 0,
      body: { error: error instanceof Error ? error.message : 'Request failed' },
    };
  }
}

export function asConfigSnapshot(config: ConfigResponse | null | undefined): ConfigResponse | null {
  if (!config || typeof config !== 'object') {
    return null;
  }
  if ('plugins' in config) {
    return config;
  }
  return null;
}

export const api = {
  getHealth(): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/health');
  },

  getConfig(): Promise<ConfigResponse> {
    return requestJson<ConfigResponse>('/config');
  },

  updateConfig(payload: ConfigUpdateRequest): Promise<ConfigUpdateResponse> {
    return requestJson<ConfigUpdateResponse>('/config', {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  importConfig(payload: ConfigImportRequest): Promise<ConfigImportResponse> {
    return requestJson<ConfigImportResponse>('/config/import', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  validateConfig(payload: ConfigValidateRequest): Promise<ConfigValidationResponse> {
    return requestJson<ConfigValidationResponse>('/config/validate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  exportConfig(format: ConfigExportResponse['format']): Promise<ConfigExportResponse> {
    return requestJson<ConfigExportResponse>(
      `/config/export/${encodeURIComponent(format)}`,
    );
  },

  getRecipes(): Promise<RecipesResponse> {
    return requestJson<RecipesResponse>('/recipes');
  },

  getOpenApiDocument(): Promise<OpenApiDocument> {
    return requestJson<OpenApiDocument>('/api-docs/json');
  },

  getPlugins(): Promise<PluginsListResponse> {
    return requestJson<PluginsListResponse>('/plugins');
  },

  getPlugin(name: string): Promise<PluginDetail> {
    return requestJson<PluginDetail>(buildPluginPath(name));
  },

  getLoggingPlugin(): Promise<LoggingPluginDetail> {
    return api.getPlugin('logging') as Promise<LoggingPluginDetail>;
  },

  enablePlugin(name: string): Promise<PluginToggleResponse> {
    return requestJson<PluginToggleResponse>(buildPluginPath(name, '/enable'), {
      method: 'POST',
    });
  },

  disablePlugin(name: string): Promise<PluginToggleResponse> {
    return requestJson<PluginToggleResponse>(buildPluginPath(name, '/disable'), {
      method: 'POST',
    });
  },

  enableLoggingPlugin(): Promise<PluginToggleResponse> {
    return api.enablePlugin('logging');
  },

  disableLoggingPlugin(): Promise<PluginToggleResponse> {
    return api.disablePlugin('logging');
  },

  getRules(): Promise<RulesResponse> {
    return requestJson<RulesResponse>('/rules');
  },

  getCapabilities(): Promise<CapabilitiesResponse> {
    return requestJson<CapabilitiesResponse>('/capabilities');
  },

  getMetricsJson(): Promise<MetricsJsonResponse> {
    return requestJson<MetricsJsonResponse>('/metrics/json');
  },

  getMetricsAlerts(): Promise<MetricsAlertsResponse> {
    return requestJson<MetricsAlertsResponse>('/metrics/alerts');
  },

  muteMetricAlert(id: string, payload: MetricsAlertMuteRequest): Promise<MetricsAlertsResponse> {
    return requestJson<MetricsAlertsResponse>(buildMetricAlertPath(id, '/mute'), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateMetricAlertThreshold(
    id: string,
    payload: MetricsAlertThresholdUpdateRequest,
  ): Promise<MetricsAlertsResponse> {
    return requestJson<MetricsAlertsResponse>(buildMetricAlertPath(id, '/threshold'), {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  },

  getMetricsTransitions(params: MetricsTransitionsQuery = {}): Promise<MetricsTransitionsResponse> {
    return requestJson<MetricsTransitionsResponse>(`/metrics/transitions${buildQueryString(params)}`);
  },

  getPluginConfigHistory(name: string): Promise<PluginConfigHistoryListResponse> {
    return requestJson<PluginConfigHistoryListResponse>(buildPluginPath(name, '/config/history'));
  },

  getConfigHistory(): Promise<ConfigHistoryListResponse> {
    return api.getPluginConfigHistory('logging');
  },

  getPluginConfigRevision(name: string, revisionId: string): Promise<ConfigHistoryRevisionResponse> {
    return requestJson<ConfigHistoryRevisionResponse>(
      buildPluginPath(name, `/config/history/${encodeURIComponent(revisionId)}`),
    );
  },

  getConfigRevision(revisionId: string): Promise<ConfigHistoryRevisionResponse> {
    return api.getPluginConfigRevision('logging', revisionId);
  },

  getPluginConfigDiff(name: string, from: string, to: string): Promise<ConfigHistoryDiffResponse> {
    return requestJson<ConfigHistoryDiffResponse>(
      `${buildPluginPath(name, '/config/history/diff')}${buildQueryString({ from, to })}`,
    );
  },

  getConfigDiff(from: string, to: string): Promise<ConfigHistoryDiffResponse> {
    return api.getPluginConfigDiff('logging', from, to);
  },

  applyPluginConfig(name: string, payload: PluginConfigApplyRequest): Promise<PluginConfigApplyResponse> {
    return requestJson<PluginConfigApplyResponse>(buildPluginPath(name, '/config/history/apply'), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  applyConfig(payload: ApplyConfigRequest): Promise<ApplyConfigResponse> {
    return api.applyPluginConfig('logging', payload);
  },

  applyRecipe(payload: RecipeApplyRequest): Promise<RecipeApplyResponse> {
    return requestJson<RecipeApplyResponse>('/recipes/apply', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  rollbackConfig(revisionId: string, payload?: RollbackConfigRequest): Promise<RollbackConfigResponse> {
    return requestJson<RollbackConfigResponse>(
      `/plugins/logging/config/history/${encodeURIComponent(revisionId)}/rollback`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  runRuntimeAction(action: string, payload: RuntimeActionRequest = {}): Promise<RuntimeActionResponse> {
    return requestJson<RuntimeActionResponse>(
      `/plugins/logging/runtime/actions/${encodeURIComponent(action)}`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    );
  },

  runPreflight(payload?: PreflightRequest): Promise<PreflightResponse> {
    return requestJson<PreflightResponse>('/plugins/logging/preflight', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  getRecentEvents(params: RecentEventsQuery): Promise<RecentEventsResponse> {
    return requestJson<RecentEventsResponse>(`/events/recent${buildQueryString(params)}`);
  },

  getAggregateEvents(params: AggregateEventsQuery): Promise<AggregateEventsResponse> {
    return requestJson<AggregateEventsResponse>(`/events/aggregate${buildQueryString(params)}`);
  },

  clearEvents(): Promise<ClearEventsResponse> {
    return requestJson<ClearEventsResponse>('/events', {
      method: 'DELETE',
    });
  },

  simulateEvent(payload: SimulateRequest): Promise<SimulateResponse> {
    return requestJson<SimulateResponse>('/events/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  previewPrivacy(payload: PrivacyPreviewRequest): Promise<PrivacyPreviewResponse> {
    return requestJson<PrivacyPreviewResponse>('/events/privacy-preview', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createRule(payload: RuleCreateRequest): Promise<RuleCreateResponse> {
    return requestJson<RuleCreateResponse>('/rules', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  updateRule(id: string, payload: RuleUpdateRequest): Promise<RuleUpdateResponse> {
    return requestJson<RuleUpdateResponse>(`/rules/${encodeURIComponent(id)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    });
  },

  deleteRule(id: string): Promise<RuleDeleteResponse> {
    return requestJson<RuleDeleteResponse>(`/rules/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
  },

  testRule(payload: RuleTestRequest): Promise<RuleTestResponse> {
    return requestJson<RuleTestResponse>('/rules/test', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },
};

export function healthQueryOptions(): OperatorQueryOptions<HealthResponse, typeof OPERATOR_QUERY_KEYS.health> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.health,
    queryFn: api.getHealth,
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function configQueryOptions(): OperatorQueryOptions<ConfigResponse, typeof OPERATOR_QUERY_KEYS.config> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.config,
    queryFn: api.getConfig,
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function recipesQueryOptions(): OperatorQueryOptions<RecipesResponse, typeof OPERATOR_QUERY_KEYS.recipes> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.recipes,
    queryFn: api.getRecipes,
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginsQueryOptions(): OperatorQueryOptions<PluginsListResponse, typeof OPERATOR_QUERY_KEYS.plugins> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.plugins,
    queryFn: api.getPlugins,
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginDetailQueryOptions(name: string): OperatorQueryOptions<PluginDetail, PluginDetailQueryKey> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.pluginByName(name),
    queryFn: () => api.getPlugin(name),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginQueryOptions(): OperatorQueryOptions<LoggingPluginDetail, typeof OPERATOR_QUERY_KEYS.plugin> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.plugin,
    queryFn: api.getLoggingPlugin,
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function openApiQueryOptions(): OperatorQueryOptions<OpenApiDocument, typeof OPERATOR_QUERY_KEYS.openApi> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.openApi,
    queryFn: api.getOpenApiDocument,
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function rulesQueryOptions(): OperatorQueryOptions<RulesResponse, typeof OPERATOR_QUERY_KEYS.rules> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.rules,
    queryFn: api.getRules,
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function capabilitiesQueryOptions(): OperatorQueryOptions<CapabilitiesResponse, typeof OPERATOR_QUERY_KEYS.capabilities> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.capabilities,
    queryFn: api.getCapabilities,
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function metricsQueryOptions(): OperatorQueryOptions<MetricsJsonResponse, typeof OPERATOR_QUERY_KEYS.metricsJson> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.metricsJson,
    queryFn: api.getMetricsJson,
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function alertsQueryOptions(): OperatorQueryOptions<MetricsAlertsResponse, typeof OPERATOR_QUERY_KEYS.alerts> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.alerts,
    queryFn: api.getMetricsAlerts,
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function metricsTransitionsQueryOptions(
  since?: string,
): OperatorQueryOptions<MetricsTransitionsResponse, MetricsTransitionsQueryKey> {
  return {
    queryKey: [...OPERATOR_QUERY_KEYS.metricsTransitions, since ?? 'all'] as const,
    queryFn: () => api.getMetricsTransitions(since ? { since } : {}),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function configHistoryQueryOptions(): OperatorQueryOptions<ConfigHistoryListResponse, typeof OPERATOR_QUERY_KEYS.configHistory> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.configHistory,
    queryFn: api.getConfigHistory,
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginConfigHistoryQueryOptions(
  name: string,
): OperatorQueryOptions<PluginConfigHistoryListResponse, PluginConfigHistoryQueryKey> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.pluginConfigHistory(name),
    queryFn: () => api.getPluginConfigHistory(name),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function recentEventsQueryOptions(limit = 120): OperatorQueryOptions<RecentEventsResponse, RecentEventsQueryKey> {
  return {
    queryKey: [...OPERATOR_QUERY_KEYS.recentEvents, limit] as const,
    queryFn: () => api.getRecentEvents({ limit: String(limit) }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function aggregateEventsQueryOptions(
  params: AggregateEventsQuery = {},
): OperatorQueryOptions<AggregateEventsResponse, AggregateEventsQueryKey> {
  const queryString = buildQueryString(params);

  return {
    queryKey: [...OPERATOR_QUERY_KEYS.aggregateEvents, queryString || 'all'] as const,
    queryFn: () => api.getAggregateEvents(params),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export async function runRuntimeAction(
  action: string,
  payload?: Record<string, unknown>,
): Promise<SafeResponse<RuntimeActionResponse>> {
  return safeRequestJson<RuntimeActionResponse>(
    `/plugins/logging/runtime/actions/${encodeURIComponent(action)}`,
    {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
      headers: {
        'content-type': 'application/json',
      },
    },
  );
}

export async function muteMetricAlertSafe(
  id: string,
  payload: MetricsAlertMuteRequest,
): Promise<SafeResponse<MetricsAlertsResponse>> {
  return safeRequestJson<MetricsAlertsResponse>(buildMetricAlertPath(id, '/mute'), {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
    },
  });
}

export async function updateMetricAlertThresholdSafe(
  id: string,
  payload: MetricsAlertThresholdUpdateRequest,
): Promise<SafeResponse<MetricsAlertsResponse>> {
  return safeRequestJson<MetricsAlertsResponse>(buildMetricAlertPath(id, '/threshold'), {
    method: 'PATCH',
    body: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
    },
  });
}

export async function clearRecentEvents(): Promise<SafeResponse<ClearEventsResponse>> {
  return safeRequestJson<ClearEventsResponse>('/events', {
    method: 'DELETE',
  });
}

export async function applyPluginConfigSafe(
  name: string,
  payload: PluginConfigApplyRequest,
): Promise<SafeResponse<PluginConfigApplyResponse>> {
  return safeRequestJson<PluginConfigApplyResponse>(buildPluginPath(name, '/config/history/apply'), {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
    },
  });
}

export async function applyLoggingConfigSafe(
  payload: ApplyConfigRequest,
): Promise<SafeResponse<ApplyConfigResponse>> {
  return applyPluginConfigSafe('logging', payload);
}

export async function applyLoggingConfig(payload: ApplyConfigRequest): Promise<ApplyConfigResponse> {
  return api.applyConfig(payload);
}

export async function applyRecipeSafe(
  payload: RecipeApplyRequest,
): Promise<SafeResponse<RecipeApplyResponse>> {
  return safeRequestJson<RecipeApplyResponse>('/recipes/apply', {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
    },
  });
}

export async function updateConfigSafe(
  payload: ConfigUpdateRequest,
): Promise<SafeResponse<ConfigUpdateResponse>> {
  return safeRequestJson<ConfigUpdateResponse>('/config', {
    method: 'PUT',
    body: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
    },
  });
}

export async function rollbackLoggingConfig(
  revisionId: string,
  payload?: RollbackConfigRequest,
): Promise<RollbackConfigResponse> {
  return api.rollbackConfig(revisionId, payload);
}

export async function setPluginEnabled(name: string, enabled: boolean): Promise<PluginToggleResponse> {
  return enabled
    ? api.enablePlugin(name)
    : api.disablePlugin(name);
}

export async function setLoggingPluginEnabled(enabled: boolean): Promise<PluginToggleResponse> {
  return setPluginEnabled('logging', enabled);
}

export async function runPreflight(payload?: PreflightRequest): Promise<PreflightResponse> {
  return api.runPreflight(payload);
}

export async function simulateEvent(payload: SimulateRequest): Promise<SimulateResponse> {
  return api.simulateEvent(payload);
}

export async function previewPrivacy(payload: PrivacyPreviewRequest): Promise<PrivacyPreviewResponse> {
  return api.previewPrivacy(payload);
}

export async function createRule(payload: RuleCreateRequest): Promise<RuleCreateResponse> {
  return api.createRule(payload);
}

export async function updateRule(
  id: string,
  payload: RuleUpdateRequest,
): Promise<RuleUpdateResponse> {
  return api.updateRule(id, payload);
}

export async function deleteRule(id: string): Promise<RuleDeleteResponse> {
  return api.deleteRule(id);
}

export async function testRule(payload: RuleTestRequest): Promise<RuleTestResponse> {
  return api.testRule(payload);
}

export async function getConfigHistoryRevision(
  revisionId: string,
): Promise<ConfigHistoryRevisionResponse> {
  return api.getConfigRevision(revisionId);
}

export async function getPluginConfigHistoryRevision(
  name: string,
  revisionId: string,
): Promise<ConfigHistoryRevisionResponse> {
  return api.getPluginConfigRevision(name, revisionId);
}

export async function getConfigHistoryDiff(
  from: string,
  to: string,
): Promise<ConfigHistoryDiffResponse> {
  return api.getConfigDiff(from, to);
}

export async function getPluginConfigHistoryDiff(
  name: string,
  from: string,
  to: string,
): Promise<ConfigHistoryDiffResponse> {
  return api.getPluginConfigDiff(name, from, to);
}
