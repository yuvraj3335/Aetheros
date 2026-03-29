import type { operations } from '../../../../generated/admin-api.js';

export type ApiErrorResponse =
  operations['getHealth']['responses']['default']['content']['application/json'];

export type HealthResponse =
  operations['getHealth']['responses']['200']['content']['application/json'];

export type ConfigResponse =
  operations['getConfig']['responses']['200']['content']['application/json'];

export type ConfigImportRequest =
  operations['importConfig']['requestBody']['content']['application/json'];

export type ConfigImportResponse =
  operations['importConfig']['responses']['200']['content']['application/json'];

export type ConfigValidateRequest =
  operations['validateConfigDraft']['requestBody']['content']['application/json'];

export type ConfigValidationResponse =
  operations['validateConfigDraft']['responses']['200']['content']['application/json'];

export type ConfigExportResponse =
  operations['exportConfig']['responses']['200']['content']['application/json'];

export type RecipesResponse =
  operations['listRecipes']['responses']['200']['content']['application/json'];

export type LoggingPluginDetail =
  operations['getPluginDetail']['responses']['200']['content']['application/json'];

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
  operations['getMetricsAlerts']['responses']['200']['content']['application/json'];

export type MetricsTransitionsResponse =
  operations['getMetricTransitions']['responses']['200']['content']['application/json'];

export type ConfigHistoryListResponse =
  operations['listPluginConfigHistory']['responses']['200']['content']['application/json'];

export type ConfigHistoryDiffResponse =
  operations['diffPluginConfigHistory']['responses']['200']['content']['application/json'];

export type ConfigHistoryRevisionResponse =
  operations['getPluginConfigHistoryRevision']['responses']['200']['content']['application/json'];

export type RuntimeActionRequest =
  operations['runPluginRuntimeAction']['requestBody']['content']['application/json'];

export type RuntimeActionResponse =
  operations['runPluginRuntimeAction']['responses']['200']['content']['application/json'];

export type PreflightRequest =
  operations['runPluginPreflight']['requestBody']['content']['application/json'];

export type PreflightResponse =
  operations['runPluginPreflight']['responses']['200']['content']['application/json'];

export type ApplyConfigRequest =
  operations['applyPluginConfigHistory']['requestBody']['content']['application/json'];

export type ApplyConfigResponse =
  operations['applyPluginConfigHistory']['responses']['200']['content']['application/json'];

export type RecipeApplyRequest =
  operations['applyRecipe']['requestBody']['content']['application/json'];

export type RecipeApplyResponse =
  operations['applyRecipe']['responses']['200']['content']['application/json'];

export type RollbackConfigRequest =
  operations['rollbackPluginConfigHistory']['requestBody']['content']['application/json'];

export type RollbackConfigResponse =
  operations['rollbackPluginConfigHistory']['responses']['200']['content']['application/json'];

export type UpdatePluginConfigRequest =
  operations['updatePluginConfig']['requestBody']['content']['application/json'];

export type UpdatePluginConfigResponse =
  operations['updatePluginConfig']['responses']['200']['content']['application/json'];

export type RuleCreateRequest =
  operations['createRule']['requestBody']['content']['application/json'];

export type RuleCreateResponse =
  operations['createRule']['responses']['200']['content']['application/json'];

export type RuleUpdateRequest =
  operations['updateRule']['requestBody']['content']['application/json'];

export type RuleUpdateResponse =
  operations['updateRule']['responses']['200']['content']['application/json'];

export type RuleDeleteResponse =
  operations['deleteRule']['responses']['200']['content']['application/json'];

export type RuleTestRequest =
  operations['testRule']['requestBody']['content']['application/json'];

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

export type ClearEventsResponse =
  operations['clearRecentEvents']['responses']['200']['content']['application/json'];

export type SimulateRequest =
  operations['simulateEvent']['requestBody']['content']['application/json'];

export type SimulateResponse =
  operations['simulateEvent']['responses']['200']['content']['application/json'];

export type PrivacyPreviewRequest =
  operations['previewPrivacy']['requestBody']['content']['application/json'];

export type PrivacyPreviewResponse =
  operations['previewPrivacy']['responses']['200']['content']['application/json'];
