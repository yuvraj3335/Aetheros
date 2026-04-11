import type { operations } from '../../../../generated/admin-api.js';
import type * as Shared from '../../../../shared/api-types.js';

export type ApiErrorResponse = Shared.ApiErrorResponse;

type RequestJsonBody<TOperation extends keyof operations> =
  NonNullable<operations[TOperation]['requestBody']>['content']['application/json'];

export type HealthResponse = Shared.HealthResponse;

export type ConfigSnapshotResponse = Shared.ConfigSnapshotResponse;

export type ConfigResponse = Shared.ConfigResponse;

export type ConfigImportRequest = Shared.ConfigImportRequest;

export type ConfigImportResponse = Shared.ConfigImportResponse;

export type ConfigUpdateRequest = Shared.ConfigUpdateRequest;

export type ConfigUpdateResponse = Shared.ConfigUpdateResponse;

export type ConfigValidateRequest = Shared.ConfigValidateRequest;

export type ConfigValidationResponse = Shared.ConfigValidationResponse;

export type ConfigExportResponse = Shared.ConfigExportResponse;

export type RecipesResponse = Shared.RecipesListResponse;

export type PluginsListResponse = Shared.PluginsListResponse;

export type PluginListItem =
  Shared.PluginListItemResponse;

export type PluginDetail = Shared.AnyPluginDetailResponse;

export type LoggingPluginDetail = Shared.LoggingPluginDetailResponse;

export type RulesResponse = Shared.RulesListResponse;

export type CapabilitiesResponse = Shared.CapabilitiesResponse;

export type LoggingConfig = Shared.LoggingConfig;

export type CapturedEvent = Shared.CapturedEvent;

export interface OpenApiReference {
  $ref: string;
}

export interface OpenApiSchemaObject {
  type?: string;
  format?: string;
  description?: string;
  default?: unknown;
  const?: unknown;
  enum?: unknown[];
  example?: unknown;
  examples?: unknown[];
  properties?: Record<string, OpenApiSchema>;
  items?: OpenApiSchema;
  required?: string[];
  oneOf?: OpenApiSchema[];
  anyOf?: OpenApiSchema[];
  allOf?: OpenApiSchema[];
  additionalProperties?: boolean | OpenApiSchema;
}

export type OpenApiSchema = OpenApiSchemaObject | OpenApiReference;

export interface OpenApiParameter {
  name: string;
  in: 'path' | 'query' | 'header' | 'cookie';
  required?: boolean;
  description?: string;
  schema?: OpenApiSchema;
}

export interface OpenApiMediaType {
  schema?: OpenApiSchema;
}

export interface OpenApiRequestBody {
  required?: boolean;
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiResponseObject {
  description?: string;
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiOperation {
  operationId?: string;
  tags?: string[];
  summary?: string;
  description?: string;
  parameters?: Array<OpenApiParameter | OpenApiReference>;
  requestBody?: OpenApiRequestBody | OpenApiReference;
  responses?: Record<string, OpenApiResponseObject | OpenApiReference>;
  security?: Array<Record<string, string[]>>;
}

export interface OpenApiPathItem {
  parameters?: Array<OpenApiParameter | OpenApiReference>;
  get?: OpenApiOperation;
  put?: OpenApiOperation;
  post?: OpenApiOperation;
  delete?: OpenApiOperation;
  patch?: OpenApiOperation;
  head?: OpenApiOperation;
  options?: OpenApiOperation;
}

export interface OpenApiDocument {
  openapi: string;
  info?: {
    title?: string;
    version?: string;
    description?: string;
  };
  paths: Record<string, OpenApiPathItem>;
  components?: {
    schemas?: Record<string, OpenApiSchema>;
    parameters?: Record<string, OpenApiParameter>;
    requestBodies?: Record<string, OpenApiRequestBody>;
    responses?: Record<string, OpenApiResponseObject>;
  };
}

export type MetricsJsonResponse = Shared.MetricsJsonResponse;

export type MetricsAlertsResponse = Shared.MetricsAlertsResponse;

export type MetricsTransitionsResponse = Shared.MetricsTransitionsResponse;

export type MetricsTransitionsQuery = Shared.MetricsTransitionsQuery;

export type MetricsAlertMuteRequest = Shared.MetricsAlertMuteRequest;

export type MetricsAlertThresholdUpdateRequest = Shared.MetricsAlertThresholdUpdateRequest;

export type PluginConfigHistoryListResponse = Shared.PluginConfigHistoryListResponse;

export type ConfigHistoryListResponse =
  PluginConfigHistoryListResponse;

export type PluginConfigHistoryDiffResponse = Shared.PluginConfigHistoryDiffResponse;

export type ConfigHistoryDiffResponse =
  PluginConfigHistoryDiffResponse;

export type PluginConfigHistoryRevisionResponse = Shared.PluginConfigHistoryRevisionResponse;

export type ConfigHistoryRevisionResponse =
  PluginConfigHistoryRevisionResponse;

export type RuntimeActionRequest = Shared.LoggingPluginRuntimeActionRequest | undefined;

export type RuntimeActionResponse = Shared.LoggingRuntimeActionResponse;

export type PreflightRequest = Shared.LoggingPluginPreflightRequest | undefined;

export type PreflightResponse = Shared.LoggingPluginPreflightResponse;

export type PluginConfigApplyRequest = Shared.PluginConfigHistoryApplyRequest;

export type ApplyConfigRequest =
  PluginConfigApplyRequest;

export type PluginConfigApplyResponse = Shared.PluginConfigMutationResponse;

export type ApplyConfigResponse =
  PluginConfigApplyResponse;

export type RecipeApplyRequest = Shared.RecipeApplyRequest;

export type RecipeApplyResponse = Shared.RecipeApplyResponse;

export type RollbackConfigRequest = Shared.PluginConfigRollbackRequest | undefined;

export type RollbackConfigResponse = Shared.PluginConfigRollbackResponse;

export type UpdatePluginConfigRequest = Shared.PluginConfigUpdateRequest;

export type UpdatePluginConfigResponse = Shared.PluginConfigMutationResponse;

export type PluginToggleResponse = Shared.PluginToggleResponse;

export type RuleCreateRequest =
  RequestJsonBody<'createRule'>;

export type RuleCreateResponse =
  operations['createRule']['responses']['201']['content']['application/json'];

export type RuleUpdateRequest =
  RequestJsonBody<'updateRule'>;

export type RuleUpdateResponse =
  operations['updateRule']['responses']['200']['content']['application/json'];

export type RuleDeleteResponse =
  operations['deleteRule']['responses']['200']['content']['application/json'];

export type RuleTestRequest = Shared.RuleTestRequest;

export type RuleTestResponse = Shared.RuleTestResponse;

export type RecentEventsQuery = Shared.EventsRecentQuery;

export type RecentEventsResponse = Shared.EventsRecentResponse;

export type AggregateEventsQuery = Shared.EventsAggregateQuery;

export type AggregateEventsResponse = Shared.EventsAggregateResponse;

export type AuditEntriesQuery = Shared.AuditEntriesQuery;

export type AuditEntriesResponse = Shared.AuditEntriesResponse;

export type AdminKeyResponse = Shared.AdminKeyResponse;

export type AdminKeysListResponse = Shared.AdminKeysListResponse;

export type AdminKeyCreateRequest = Shared.AdminKeyCreateRequest;

export type AdminKeyCreateResponse = Shared.AdminKeyCreateResponse;

export type AdminKeyRotateResponse = Shared.AdminKeyRotateResponse;

export type AdminKeyRevokeResponse = Shared.AdminKeyRevokeResponse;

export type HubInstanceHealthSummary = Shared.HubInstanceHealthSummary;

export type HubInstanceSummary = Shared.HubInstanceSummary;

export type HubInstancesResponse = Shared.HubInstancesResponse;

export type HubInstanceHealthResponse = Shared.HubInstanceHealthResponse;

export type HubConfigPushRequest = Shared.HubConfigPushRequest;

export type HubConfigPushSummary = Shared.HubConfigPushSummary;

export type HubConfigPushResult = Shared.HubConfigPushResult;

export type HubConfigPushResponse = Shared.HubConfigPushResponse;

export type ClearEventsResponse = Shared.EventsClearResponse;

export type SimulateRequest = Shared.EventsSimulateRequest;

export type SimulateResponse = Shared.EventsSimulateResponse;

export type PrivacyPreviewRequest = Shared.EventsPrivacyPreviewRequest;

export type PrivacyPreviewResponse = Shared.EventsPrivacyPreviewResponse;
