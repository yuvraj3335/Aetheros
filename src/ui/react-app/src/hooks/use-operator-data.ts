import { useMutation, useQuery, useQueryClient, type UseMutationResult } from '@tanstack/react-query';
import {
  ApiError,
  alertsQueryOptions,
  applyLoggingConfigSafe,
  applyRecipeSafe,
  capabilitiesQueryOptions,
  configHistoryQueryOptions,
  configQueryOptions,
  createSyntheticApiErrorResponse,
  createRule,
  deleteRule,
  healthQueryOptions,
  metricsQueryOptions,
  openApiQueryOptions,
  OPERATOR_QUERY_KEYS,
  pluginQueryOptions,
  pluginsQueryOptions,
  recipesQueryOptions,
  rollbackLoggingConfig,
  rulesQueryOptions,
  setLoggingPluginEnabled,
  testRule,
  updateConfigSafe,
  updateRule,
} from '../lib/api.js';
import type {
  ApiErrorResponse,
  ApplyConfigRequest,
  ApplyConfigResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
  RecipeApplyResponse,
  RecipeApplyRequest,
  RollbackConfigRequest,
  RollbackConfigResponse,
  RuleCreateRequest,
  RuleCreateResponse,
  RuleDeleteResponse,
  PluginToggleResponse,
  RuleTestRequest,
  RuleTestResponse,
  RuleUpdateRequest,
  RuleUpdateResponse,
} from '../types/api.js';

export function useHealthQuery() {
  return useQuery(healthQueryOptions());
}

export function useConfigQuery() {
  return useQuery(configQueryOptions());
}

export function useRecipesQuery() {
  return useQuery(recipesQueryOptions());
}

export function useOpenApiQuery() {
  return useQuery(openApiQueryOptions());
}

export function usePluginsQuery() {
  return useQuery(pluginsQueryOptions());
}

export function useLoggingPluginQuery() {
  return useQuery(pluginQueryOptions());
}

export function useRulesQuery() {
  return useQuery(rulesQueryOptions());
}

export function useCapabilitiesQuery() {
  return useQuery(capabilitiesQueryOptions());
}

export function useMetricsQuery() {
  return useQuery(metricsQueryOptions());
}

export function useAlertsQuery() {
  return useQuery(alertsQueryOptions());
}

export function useConfigHistoryQuery() {
  return useQuery(configHistoryQueryOptions());
}

type ApiSafeMutationResponse<TBody> = {
  ok: boolean;
  status: number;
  body: TBody | ApiErrorResponse | null;
};

export function useApplyLoggingConfigMutation(): UseMutationResult<
  ApiSafeMutationResponse<ApplyConfigResponse>,
  Error,
  ApplyConfigRequest
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: ApplyConfigRequest) => applyLoggingConfigSafe(payload),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
      ]);
    },
  });
}

export function useApplyRecipeMutation(): UseMutationResult<
  ApiSafeMutationResponse<RecipeApplyResponse>,
  Error,
  RecipeApplyRequest
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: RecipeApplyRequest) => applyRecipeSafe(payload),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
      ]);
    },
  });
}

type SafeMutationResponse<TBody> =
  | {
      ok: true;
      status: number;
      body: TBody;
    }
  | {
      ok: false;
      status: number;
      body: ApiErrorResponse | null;
    };

async function asSafeMutationResponse<TBody>(
  operation: () => Promise<TBody>,
): Promise<SafeMutationResponse<TBody>> {
  try {
    const body = await operation();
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

async function invalidateLoggingConfigQueries(queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
  ]);
}

async function invalidateLoggingPluginQueries(queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  await Promise.all([
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
    queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.alerts }),
  ]);
}

async function invalidateGlobalConfigQueries(queryClient: ReturnType<typeof useQueryClient>): Promise<void> {
  await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config });
}

export function useRollbackLoggingConfigMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { revisionId: string; body: RollbackConfigRequest }) => (
      asSafeMutationResponse<RollbackConfigResponse>(() => rollbackLoggingConfig(payload.revisionId, payload.body))
    ),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await invalidateLoggingConfigQueries(queryClient);
    },
  });
}

export function useUpdateGlobalConfigMutation(): UseMutationResult<
  ApiSafeMutationResponse<ConfigUpdateResponse>,
  Error,
  ConfigUpdateRequest
> {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: ConfigUpdateRequest) => updateConfigSafe(payload),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await invalidateGlobalConfigQueries(queryClient);
    },
  });
}

export function useSetLoggingPluginEnabledMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (enabled: boolean) => (
      asSafeMutationResponse<PluginToggleResponse>(() => setLoggingPluginEnabled(enabled))
    ),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await invalidateLoggingPluginQueries(queryClient);
    },
  });
}

export function useCreateRuleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: RuleCreateRequest) => (
      asSafeMutationResponse<RuleCreateResponse>(() => createRule(payload))
    ),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.rules });
    },
  });
}

export function useUpdateRuleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (payload: { id: string; body: RuleUpdateRequest }) => (
      asSafeMutationResponse<RuleUpdateResponse>(() => updateRule(payload.id, payload.body))
    ),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.rules });
    },
  });
}

export function useDeleteRuleMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (id: string) => (
      asSafeMutationResponse<RuleDeleteResponse>(() => deleteRule(id))
    ),
    onSuccess: async (response) => {
      if (!response.ok) {
        return;
      }

      await queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.rules });
    },
  });
}

export function useTestRuleMutation() {
  return useMutation({
    mutationFn: async (payload: RuleTestRequest) => (
      asSafeMutationResponse<RuleTestResponse>(() => testRule(payload))
    ),
  });
}
