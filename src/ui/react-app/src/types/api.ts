import type { components, operations } from '../../../../generated/admin-api.js';

export type ApiErrorResponse =
  operations['getHealth']['responses']['default']['content']['application/json'];

type RequestJsonBody<TOperation extends keyof operations> =
  NonNullable<operations[TOperation]['requestBody']>['content']['application/json'];

type OptionalRequestJsonBody<TOperation extends keyof operations> =
  RequestJsonBody<TOperation> | undefined;

export type HealthResponse =
  operations['getHealth']['responses']['200']['content']['application/json'];

export type ConfigResponse =
  operations['getConfig']['responses']['200']['content']['application/json'];

export type ConfigImportRequest =
  operations['importConfig']['requestBody']['content']['application/json'];

export type ConfigImportResponse =
  operations['importConfig']['responses']['200']['content']['application/json'];

export type ConfigUpdateRequest =
  operations['updateConfig']['requestBody']['content']['application/json'];

export type ConfigUpdateResponse =
  operations['updateConfig']['responses']['200']['content']['application/json'];

export type ConfigValidateRequest =
  operations['validateConfigDraft']['requestBody']['content']['application/json'];

export type ConfigValidationResponse =
  operations['validateConfigDraft']['responses']['200']['content']['application/json'];

export type ConfigExportResponse =
  operations['exportConfig']['responses']['200']['content']['application/json'];

export type RecipesResponse =
  operations['listRecipes']['responses']['200']['content']['application/json'];

export type PluginsListResponse =
  operations['listPlugins']['responses']['200']['content']['application/json'];

export type PluginListItem =
  PluginsListResponse[number];

export type PluginDetail =
  components['schemas']['AnyPluginDetailResponse'];

export type LoggingPluginDetail =
  components['schemas']['LoggingPluginDetailResponse'];

export type RulesResponse =
  operations['listRules']['responses']['200']['content']['application/json'];

export type CapabilitiesResponse =
  operations['getCapabilities']['responses']['200']['content']['application/json'];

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

export type MetricsJsonResponse =
  operations['getMetricsJson']['responses']['200']['content']['application/json'];

export type MetricsAlertsResponse =
  operations['getMetricAlerts']['responses']['200']['content']['application/json'];

export type MetricsTransitionsResponse =
  operations['getMetricTransitions']['responses']['200']['content']['application/json'];

export type MetricsTransitionsQuery =
  NonNullable<operations['getMetricTransitions']['parameters']['query']>;

export type MetricsAlertMuteRequest =
  operations['muteMetricAlert']['requestBody']['content']['application/json'];

export type MetricsAlertThresholdUpdateRequest =
  operations['updateMetricAlertThreshold']['requestBody']['content']['application/json'];

export type PluginConfigHistoryListResponse =
  operations['listPluginConfigHistory']['responses']['200']['content']['application/json'];

export type ConfigHistoryListResponse =
  PluginConfigHistoryListResponse;

export type PluginConfigHistoryDiffResponse =
  operations['diffPluginConfigHistory']['responses']['200']['content']['application/json'];

export type ConfigHistoryDiffResponse =
  PluginConfigHistoryDiffResponse;

export type PluginConfigHistoryRevisionResponse =
  operations['getPluginConfigHistoryRevision']['responses']['200']['content']['application/json'];

export type ConfigHistoryRevisionResponse =
  PluginConfigHistoryRevisionResponse;

export type RuntimeActionRequest =
  OptionalRequestJsonBody<'runPluginRuntimeAction'>;

export type RuntimeActionResponse =
  operations['runPluginRuntimeAction']['responses']['200']['content']['application/json'];

export type PreflightRequest =
  OptionalRequestJsonBody<'runPluginPreflight'>;

export type PreflightResponse =
  operations['runPluginPreflight']['responses']['200']['content']['application/json'];

export type PluginConfigApplyRequest =
  RequestJsonBody<'applyPluginConfigHistory'>;

export type ApplyConfigRequest =
  PluginConfigApplyRequest;

export type PluginConfigApplyResponse =
  operations['applyPluginConfigHistory']['responses']['200']['content']['application/json'];

export type ApplyConfigResponse =
  PluginConfigApplyResponse;

export type RecipeApplyRequest =
  RequestJsonBody<'applyRecipe'>;

export type RecipeApplyResponse =
  operations['applyRecipe']['responses']['200']['content']['application/json'];

export type RollbackConfigRequest =
  OptionalRequestJsonBody<'rollbackPluginConfigHistory'>;

export type RollbackConfigResponse =
  operations['rollbackPluginConfigHistory']['responses']['200']['content']['application/json'];

export type UpdatePluginConfigRequest =
  RequestJsonBody<'updatePluginConfig'>;

export type UpdatePluginConfigResponse =
  operations['updatePluginConfig']['responses']['200']['content']['application/json'];

export type PluginToggleResponse =
  operations['enablePlugin']['responses']['200']['content']['application/json'];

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

export type RuleTestRequest =
  RequestJsonBody<'testRule'>;

export type RuleTestResponse =
  operations['testRule']['responses']['200']['content']['application/json'];

export type RecentEventsQuery =
  NonNullable<operations['getRecentEvents']['parameters']['query']>;

export type RecentEventsResponse =
  operations['getRecentEvents']['responses']['200']['content']['application/json'];

export type AggregateEventsQuery =
  NonNullable<operations['getAggregateEvents']['parameters']['query']>;

export type AggregateEventsResponse =
  operations['getAggregateEvents']['responses']['200']['content']['application/json'];

export type AuditEntriesQuery =
  NonNullable<operations['getAuditEntries']['parameters']['query']>;

export type AuditEntriesResponse =
  operations['getAuditEntries']['responses']['200']['content']['application/json'];

export type ClearEventsResponse =
  operations['clearRecentEvents']['responses']['200']['content']['application/json'];

export type SimulateRequest =
  RequestJsonBody<'simulateEvent'>;

export type SimulateResponse =
  operations['simulateEvent']['responses']['200']['content']['application/json'];

export type PrivacyPreviewRequest =
  RequestJsonBody<'previewPrivacy'>;

export type PrivacyPreviewResponse =
  operations['previewPrivacy']['responses']['200']['content']['application/json'];
