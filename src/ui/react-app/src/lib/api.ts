import type { QueryFunctionContext, UseQueryOptions } from '@tanstack/react-query';
import type {
  AggregateEventsQuery,
  AggregateEventsResponse,
  AdminKeyCreateRequest,
  AdminKeyCreateResponse,
  AdminKeyRevokeResponse,
  AdminKeyRotateResponse,
  AdminKeysListResponse,
  ApiErrorResponse,
  AuditEntriesQuery,
  AuditEntriesResponse,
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
  ConfigSnapshotResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
  ConfigValidateRequest,
  ConfigValidationResponse,
  ConfigResponse,
  HealthResponse,
  HubConfigPushRequest,
  HubConfigPushResponse,
  HubInstancesResponse,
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
import { buildAdminAuthHeaders, reportAdminAuthFailure } from './admin-auth.js';
import { queryKeys } from './query-keys.js';

const LIVE_REFETCH_MS = 15_000;
const SLOW_REFETCH_MS = 60_000;
export const REQUEST_TIMEOUT_MS = 30_000;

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
  auditEntries: queryKeys.auditEntries,
  adminKeys: queryKeys.adminKeys,
  hubInstances: queryKeys.hubInstances,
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
type AuditEntriesQueryKey = readonly [...typeof OPERATOR_QUERY_KEYS.auditEntries, string];
type MetricsTransitionsQueryKey = readonly [...typeof OPERATOR_QUERY_KEYS.metricsTransitions, string];
type AdminKeysQueryKey = typeof OPERATOR_QUERY_KEYS.adminKeys;
type HubInstancesQueryKey = typeof OPERATOR_QUERY_KEYS.hubInstances;

export class ApiError extends Error {
  readonly status: number;
  readonly body: ApiErrorResponse | null;

  constructor(path: string, status: number, body: ApiErrorResponse | null) {
    super(readApiErrorMessage(body) ?? `Request to ${path} failed with status ${status}`);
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

interface RequestJsonOptions extends RequestInit {
  timeoutMs?: number;
}

class RequestTimeoutError extends Error {
  constructor(path: string, timeoutMs: number) {
    super(`Request to ${path} timed out after ${Math.floor(timeoutMs / 1000)}s`);
    this.name = 'RequestTimeoutError';
  }
}

function createRequestSignal(
  path: string,
  init?: RequestJsonOptions,
): {
  signal: AbortSignal | undefined;
  timeoutError: RequestTimeoutError;
  didTimeout(): boolean;
  cleanup(): void;
} {
  const timeoutMs = init?.timeoutMs ?? REQUEST_TIMEOUT_MS;
  const parentSignal = init?.signal;
  const timeoutError = new RequestTimeoutError(path, timeoutMs);

  if (parentSignal?.aborted) {
    return {
      signal: parentSignal,
      timeoutError,
      didTimeout: () => false,
      cleanup: () => {},
    };
  }

  const controller = new AbortController();
  let timedOut = false;

  const abort = (reason?: unknown) => {
    if (!controller.signal.aborted) {
      controller.abort(reason);
    }
  };

  const handleParentAbort = () => {
    abort(parentSignal?.reason);
  };

  const timeoutId = globalThis.setTimeout(() => {
    timedOut = true;
    abort(timeoutError);
  }, timeoutMs);

  controller.signal.addEventListener('abort', () => {
    globalThis.clearTimeout(timeoutId);
  }, { once: true });

  parentSignal?.addEventListener('abort', handleParentAbort, { once: true });

  return {
    signal: controller.signal,
    timeoutError,
    didTimeout: () => timedOut,
    cleanup() {
      globalThis.clearTimeout(timeoutId);
      parentSignal?.removeEventListener('abort', handleParentAbort);
    },
  };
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

function buildAdminKeyPath(id?: string, suffix = ''): string {
  return id
    ? `/admin/keys/${encodeURIComponent(id)}${suffix}`
    : '/admin/keys';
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
  init?: RequestJsonOptions,
): Promise<TResponse> {
  const requestSignal = createRequestSignal(path, init);
  let response: Response;

  try {
    response = await fetch(path, {
      ...init,
      headers: buildRequestHeaders(init),
      signal: requestSignal.signal,
    });
  } catch (error) {
    if (requestSignal.didTimeout() || requestSignal.signal?.reason === requestSignal.timeoutError) {
      throw requestSignal.timeoutError;
    }

    throw error;
  } finally {
    requestSignal.cleanup();
  }

  const contentType = response.headers.get('content-type') ?? '';
  const isJson = contentType.includes('application/json');
  const body = isJson
    ? await response.json().catch(() => null) as ApiErrorResponse | TResponse | null
    : null;

  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      reportAdminAuthFailure({
        message: readApiErrorMessage(body),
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
      body: createSyntheticApiErrorResponse(error instanceof Error ? error.message : 'Request failed'),
    };
  }
}

export function createSyntheticApiErrorResponse(message: string): ApiErrorResponse {
  return {
    error: {
      code: 'internal_error',
      message,
      requestId: 'client',
    },
  };
}

export function readApiErrorMessage(body: unknown): string | null {
  if (!body || typeof body !== 'object' || !('error' in body)) {
    return null;
  }

  const errorValue = body.error;
  if (typeof errorValue === 'string') {
    return errorValue;
  }

  if (!errorValue || typeof errorValue !== 'object') {
    return null;
  }

  const errorRecord = errorValue as { message?: unknown };
  return typeof errorRecord.message === 'string' ? errorRecord.message : null;
}

export function asConfigSnapshot(config: ConfigResponse | null | undefined): ConfigSnapshotResponse | null {
  if (!config || typeof config !== 'object') {
    return null;
  }
  if ('plugins' in config) {
    return config as ConfigSnapshotResponse;
  }
  return null;
}

export const api = {
  getHealth(requestInit?: RequestInit): Promise<HealthResponse> {
    return requestJson<HealthResponse>('/health', requestInit);
  },

  getConfig(requestInit?: RequestInit): Promise<ConfigResponse> {
    return requestJson<ConfigResponse>('/config', requestInit);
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

  getRecipes(requestInit?: RequestInit): Promise<RecipesResponse> {
    return requestJson<RecipesResponse>('/recipes', requestInit);
  },

  getOpenApiDocument(requestInit?: RequestInit): Promise<OpenApiDocument> {
    return requestJson<OpenApiDocument>('/api-docs/json', requestInit);
  },

  getPlugins(requestInit?: RequestInit): Promise<PluginsListResponse> {
    return requestJson<PluginsListResponse>('/plugins', requestInit);
  },

  getPlugin(name: string, requestInit?: RequestInit): Promise<PluginDetail> {
    return requestJson<PluginDetail>(buildPluginPath(name), requestInit);
  },

  getLoggingPlugin(requestInit?: RequestInit): Promise<LoggingPluginDetail> {
    return api.getPlugin('logging', requestInit) as Promise<LoggingPluginDetail>;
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

  getRules(requestInit?: RequestInit): Promise<RulesResponse> {
    return requestJson<RulesResponse>('/rules', requestInit);
  },

  getCapabilities(requestInit?: RequestInit): Promise<CapabilitiesResponse> {
    return requestJson<CapabilitiesResponse>('/capabilities', requestInit);
  },

  getMetricsJson(requestInit?: RequestInit): Promise<MetricsJsonResponse> {
    return requestJson<MetricsJsonResponse>('/metrics/json', requestInit);
  },

  getMetricsAlerts(requestInit?: RequestInit): Promise<MetricsAlertsResponse> {
    return requestJson<MetricsAlertsResponse>('/metrics/alerts', requestInit);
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

  getMetricsTransitions(
    params: MetricsTransitionsQuery = {},
    requestInit?: RequestInit,
  ): Promise<MetricsTransitionsResponse> {
    return requestJson<MetricsTransitionsResponse>(`/metrics/transitions${buildQueryString(params)}`, requestInit);
  },

  getPluginConfigHistory(name: string, requestInit?: RequestInit): Promise<PluginConfigHistoryListResponse> {
    return requestJson<PluginConfigHistoryListResponse>(buildPluginPath(name, '/config/history'), requestInit);
  },

  getConfigHistory(requestInit?: RequestInit): Promise<ConfigHistoryListResponse> {
    return api.getPluginConfigHistory('logging', requestInit);
  },

  getPluginConfigRevision(
    name: string,
    revisionId: string,
    requestInit?: RequestInit,
  ): Promise<ConfigHistoryRevisionResponse> {
    return requestJson<ConfigHistoryRevisionResponse>(
      buildPluginPath(name, `/config/history/${encodeURIComponent(revisionId)}`),
      requestInit,
    );
  },

  getConfigRevision(revisionId: string, requestInit?: RequestInit): Promise<ConfigHistoryRevisionResponse> {
    return api.getPluginConfigRevision('logging', revisionId, requestInit);
  },

  getPluginConfigDiff(
    name: string,
    from: string,
    to: string,
    requestInit?: RequestInit,
  ): Promise<ConfigHistoryDiffResponse> {
    return requestJson<ConfigHistoryDiffResponse>(
      `${buildPluginPath(name, '/config/history/diff')}${buildQueryString({ from, to })}`,
      requestInit,
    );
  },

  getConfigDiff(from: string, to: string, requestInit?: RequestInit): Promise<ConfigHistoryDiffResponse> {
    return api.getPluginConfigDiff('logging', from, to, requestInit);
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

  getRecentEvents(params: RecentEventsQuery, requestInit?: RequestInit): Promise<RecentEventsResponse> {
    return requestJson<RecentEventsResponse>(`/events/recent${buildQueryString(params)}`, requestInit);
  },

  getAggregateEvents(params: AggregateEventsQuery, requestInit?: RequestInit): Promise<AggregateEventsResponse> {
    return requestJson<AggregateEventsResponse>(`/events/aggregate${buildQueryString(params)}`, requestInit);
  },

  getAuditEntries(params: AuditEntriesQuery = {}, requestInit?: RequestInit): Promise<AuditEntriesResponse> {
    return requestJson<AuditEntriesResponse>(`/audit${buildQueryString(params)}`, requestInit);
  },

  getAdminKeys(requestInit?: RequestInit): Promise<AdminKeysListResponse> {
    return requestJson<AdminKeysListResponse>(buildAdminKeyPath(), requestInit);
  },

  getHubInstances(requestInit?: RequestInit): Promise<HubInstancesResponse> {
    return requestJson<HubInstancesResponse>('/hub/instances', requestInit);
  },

  pushHubConfig(payload: HubConfigPushRequest): Promise<HubConfigPushResponse> {
    return requestJson<HubConfigPushResponse>('/hub/push-config', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  createAdminKey(payload: AdminKeyCreateRequest): Promise<AdminKeyCreateResponse> {
    return requestJson<AdminKeyCreateResponse>(buildAdminKeyPath(), {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  },

  rotateAdminKey(id: string): Promise<AdminKeyRotateResponse> {
    return requestJson<AdminKeyRotateResponse>(buildAdminKeyPath(id, '/rotate'), {
      method: 'POST',
    });
  },

  revokeAdminKey(id: string): Promise<AdminKeyRevokeResponse> {
    return requestJson<AdminKeyRevokeResponse>(buildAdminKeyPath(id), {
      method: 'DELETE',
    });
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

  previewPrivacy(payload: PrivacyPreviewRequest, requestInit?: RequestInit): Promise<PrivacyPreviewResponse> {
    return requestJson<PrivacyPreviewResponse>('/events/privacy-preview', {
      ...requestInit,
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
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.health>) => api.getHealth({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function configQueryOptions(): OperatorQueryOptions<ConfigResponse, typeof OPERATOR_QUERY_KEYS.config> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.config,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.config>) => api.getConfig({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function recipesQueryOptions(): OperatorQueryOptions<RecipesResponse, typeof OPERATOR_QUERY_KEYS.recipes> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.recipes,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.recipes>) => api.getRecipes({ signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginsQueryOptions(): OperatorQueryOptions<PluginsListResponse, typeof OPERATOR_QUERY_KEYS.plugins> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.plugins,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.plugins>) => api.getPlugins({ signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginDetailQueryOptions(name: string): OperatorQueryOptions<PluginDetail, PluginDetailQueryKey> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.pluginByName(name),
    queryFn: ({ signal }: QueryFunctionContext<PluginDetailQueryKey>) => api.getPlugin(name, { signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginQueryOptions(): OperatorQueryOptions<LoggingPluginDetail, typeof OPERATOR_QUERY_KEYS.plugin> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.plugin,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.plugin>) => api.getLoggingPlugin({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function openApiQueryOptions(): OperatorQueryOptions<OpenApiDocument, typeof OPERATOR_QUERY_KEYS.openApi> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.openApi,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.openApi>) => api.getOpenApiDocument({ signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function rulesQueryOptions(): OperatorQueryOptions<RulesResponse, typeof OPERATOR_QUERY_KEYS.rules> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.rules,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.rules>) => api.getRules({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function capabilitiesQueryOptions(): OperatorQueryOptions<CapabilitiesResponse, typeof OPERATOR_QUERY_KEYS.capabilities> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.capabilities,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.capabilities>) => api.getCapabilities({ signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function metricsQueryOptions(): OperatorQueryOptions<MetricsJsonResponse, typeof OPERATOR_QUERY_KEYS.metricsJson> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.metricsJson,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.metricsJson>) => api.getMetricsJson({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function alertsQueryOptions(): OperatorQueryOptions<MetricsAlertsResponse, typeof OPERATOR_QUERY_KEYS.alerts> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.alerts,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.alerts>) => api.getMetricsAlerts({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function metricsTransitionsQueryOptions(
  since?: string,
): OperatorQueryOptions<MetricsTransitionsResponse, MetricsTransitionsQueryKey> {
  return {
    queryKey: [...OPERATOR_QUERY_KEYS.metricsTransitions, since ?? 'all'] as const,
    queryFn: ({ signal }: QueryFunctionContext<MetricsTransitionsQueryKey>) => (
      api.getMetricsTransitions(since ? { since } : {}, { signal })
    ),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function configHistoryQueryOptions(): OperatorQueryOptions<ConfigHistoryListResponse, typeof OPERATOR_QUERY_KEYS.configHistory> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.configHistory,
    queryFn: ({ signal }: QueryFunctionContext<typeof OPERATOR_QUERY_KEYS.configHistory>) => api.getConfigHistory({ signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function pluginConfigHistoryQueryOptions(
  name: string,
): OperatorQueryOptions<PluginConfigHistoryListResponse, PluginConfigHistoryQueryKey> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.pluginConfigHistory(name),
    queryFn: ({ signal }: QueryFunctionContext<PluginConfigHistoryQueryKey>) => (
      api.getPluginConfigHistory(name, { signal })
    ),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function recentEventsQueryOptions(limit = 120): OperatorQueryOptions<RecentEventsResponse, RecentEventsQueryKey> {
  return {
    queryKey: [...OPERATOR_QUERY_KEYS.recentEvents, limit] as const,
    queryFn: ({ signal }: QueryFunctionContext<RecentEventsQueryKey>) => (
      api.getRecentEvents({ limit: String(limit) }, { signal })
    ),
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
    queryFn: ({ signal }: QueryFunctionContext<AggregateEventsQueryKey>) => api.getAggregateEvents(params, { signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function auditEntriesQueryOptions(
  params: AuditEntriesQuery = {},
): OperatorQueryOptions<AuditEntriesResponse, AuditEntriesQueryKey> {
  const queryString = buildQueryString(params);

  return {
    queryKey: [...OPERATOR_QUERY_KEYS.auditEntries, queryString || 'all'] as const,
    queryFn: ({ signal }: QueryFunctionContext<AuditEntriesQueryKey>) => api.getAuditEntries(params, { signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function adminKeysQueryOptions(): OperatorQueryOptions<AdminKeysListResponse, AdminKeysQueryKey> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.adminKeys,
    queryFn: ({ signal }: QueryFunctionContext<AdminKeysQueryKey>) => api.getAdminKeys({ signal }),
    refetchInterval: SLOW_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export function hubInstancesQueryOptions(): OperatorQueryOptions<HubInstancesResponse, HubInstancesQueryKey> {
  return {
    queryKey: OPERATOR_QUERY_KEYS.hubInstances,
    queryFn: ({ signal }: QueryFunctionContext<HubInstancesQueryKey>) => api.getHubInstances({ signal }),
    refetchInterval: LIVE_REFETCH_MS,
    refetchOnWindowFocus: false,
  };
}

export async function runRuntimeAction(
  action: string,
  payload?: RuntimeActionRequest,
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

export async function createAdminKeySafe(
  payload: AdminKeyCreateRequest,
): Promise<SafeResponse<AdminKeyCreateResponse>> {
  return safeRequestJson<AdminKeyCreateResponse>(buildAdminKeyPath(), {
    method: 'POST',
    body: JSON.stringify(payload),
    headers: {
      'content-type': 'application/json',
    },
  });
}

export async function rotateAdminKeySafe(
  id: string,
): Promise<SafeResponse<AdminKeyRotateResponse>> {
  return safeRequestJson<AdminKeyRotateResponse>(buildAdminKeyPath(id, '/rotate'), {
    method: 'POST',
  });
}

export async function revokeAdminKeySafe(
  id: string,
): Promise<SafeResponse<AdminKeyRevokeResponse>> {
  return safeRequestJson<AdminKeyRevokeResponse>(buildAdminKeyPath(id), {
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

export async function previewPrivacy(
  payload: PrivacyPreviewRequest,
  requestInit?: RequestInit,
): Promise<PrivacyPreviewResponse> {
  return api.previewPrivacy(payload, requestInit);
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
