import type { components, operations } from '../generated/admin-api.js';
import type {
  AetherosConfig,
  PluginEntry,
  RuleConfig,
  RuleDeliveryChannel,
  RuleDeliveryTransport,
  RuleMatch,
} from '../config/schema.js';
import type { ConfigDiffEntry, ConfigDiffSummary } from '../admin/config-history.js';
import type { ConfigExportFormat, ConfigImportFormat } from '../config/interop.js';
import type { PluginConfigRevision } from '../plugins/config-revision-types.js';
import type {
  DeliveryControlAction,
  DeliveryManagerControlResponse,
  DeliveryManagerRuntimeState,
} from '../plugins/logging/delivery-controls.js';
import type {
  AlertRecommendation,
  ChannelSamplingSnapshot,
  DeliveryMetricsSnapshot,
  HealthTransition,
} from '../plugins/logging/delivery-metrics.js';
import type { DeliveryThresholdEvaluation } from '../plugins/logging/delivery-thresholds.js';
import type {
  CapturedEvent,
  EventAggregationSummary,
  EventBufferStats,
} from '../plugins/logging/event-inspector.js';
import type {
  ResolvedDeliveryConfig,
  HttpOutputRuntimeState,
} from '../plugins/logging/http-delivery.js';
import type { OtlpOutputRuntimeState } from '../plugins/logging/otlp-delivery.js';
import type {
  LoggingPreflightRequest as LoggingPluginPreflightPayload,
  LoggingPreflightResult as LoggingPluginPreflightResult,
} from '../plugins/logging/preflight.js';
import type {
  LoggingProcessorRuntimeState,
} from '../plugins/logging/processors.js';
import type {
  DeliveryChannelSummary,
  LoggingDeliveryHealthSummary,
} from '../plugins/logging/runtime-health.js';
import type {
  RuleDeliverySummary,
} from '../plugins/logging/rule-delivery-intent.js';
import type {
  SecretPostureCollectionSummaryRuntimeState,
  SecretPostureRuntimeState,
} from '../plugins/logging/secret-posture.js';
import type { LoggingSinkRuntimeState } from '../plugins/logging/sinks.js';
import type { buildLoggingSimulatorState, runLoggingPrivacyPreview, runLoggingSimulationPreview } from '../plugins/logging/simulation.js';
import type { buildLoggingSpilloverOperationsState } from '../plugins/logging/spillover-operations.js';
import type {
  LoggingConfig,
  LoggingSimulationPayload,
  RuntimeAuditPolicy,
  RuntimeChannelPolicy,
} from '../plugins/logging/types.js';
import type { CapabilityCatalog } from '../ui/capabilities.js';

export type { CapturedEvent } from '../plugins/logging/event-inspector.js';
export type { LoggingConfig } from '../plugins/logging/types.js';

type Generated = components['schemas'];

type AssertTrue<T extends true> = T;
type IsAssignable<Left, Right> = [Left] extends [Right] ? true : false;

export type ApiErrorCode = Generated['ApiErrorCode'];

export interface ApiErrorDetail {
  code: ApiErrorCode;
  message: string;
  requestId: string;
}

export interface ApiErrorResponse {
  error: ApiErrorDetail;
}

export type GeneratedContractAssertions = [
  AssertTrue<IsAssignable<Generated['ApiErrorCode'], ApiErrorCode>>,
  AssertTrue<IsAssignable<Generated['ApiErrorDetail'], ApiErrorDetail>>,
  AssertTrue<IsAssignable<Generated['ApiErrorResponse'], ApiErrorResponse>>,
  AssertTrue<IsAssignable<Generated['HealthResponse'], HealthResponse>>,
  AssertTrue<IsAssignable<Generated['AdminHubHeartbeatPayload'], AdminHubHeartbeatPayload>>,
  AssertTrue<IsAssignable<Generated['HubInstanceHealthSummary'], HubInstanceHealthSummary>>,
  AssertTrue<IsAssignable<Generated['HubInstanceSummary'], HubInstanceSummary>>,
  AssertTrue<IsAssignable<Generated['HubInstancesResponse'], HubInstancesResponse>>,
  AssertTrue<IsAssignable<Generated['HubInstanceHealthResponse'], HubInstanceHealthResponse>>,
  AssertTrue<IsAssignable<Generated['HubConfigPushRequest'], HubConfigPushRequest>>,
  AssertTrue<IsAssignable<Generated['HubConfigPushSummary'], HubConfigPushSummary>>,
  AssertTrue<IsAssignable<Generated['HubConfigPushResult'], HubConfigPushResult>>,
  AssertTrue<IsAssignable<Generated['HubConfigPushResponse'], HubConfigPushResponse>>,
  AssertTrue<IsAssignable<Generated['HealthTransition'], HealthTransition>>,
  AssertTrue<IsAssignable<Generated['MetricsJsonResponse'], DeliveryMetricsSnapshot>>,
  AssertTrue<IsAssignable<Generated['LoggingChannelSamplingResponse'], ChannelSamplingSnapshot>>,
  AssertTrue<IsAssignable<Generated['ConfigRecipeResponse'], ConfigRecipeResponse>>,
  AssertTrue<IsAssignable<Generated['RecipesListResponse'], RecipesListResponse>>,
  AssertTrue<IsAssignable<Generated['RecipeApplyResponse'], RecipeApplyResponse>>,
  AssertTrue<IsAssignable<
    Generated['MetricsAlertsResponse'],
    DeliveryThresholdEvaluation & { recommendations: AlertRecommendation[] }
  >>,
  AssertTrue<IsAssignable<Generated['EventBufferStats'], EventBufferStats>>,
  AssertTrue<IsAssignable<Generated['EventAggregationSummary'], EventAggregationSummary>>,
  AssertTrue<IsAssignable<Generated['CapabilitiesResponse'], CapabilityCatalog>>,
  AssertTrue<IsAssignable<Generated['AnyPluginDetailResponse'], AnyPluginDetailResponse>>,
  AssertTrue<IsAssignable<Generated['PluginRuntimeActionRequest'], PluginRuntimeActionRequest>>,
  AssertTrue<IsAssignable<Generated['PluginRuntimeActionResponse'], PluginRuntimeActionResponse>>,
  AssertTrue<IsAssignable<Generated['PluginPreflightRequest'], PluginPreflightRequest>>,
  AssertTrue<IsAssignable<Generated['PluginPreflightResponse'], PluginPreflightResponse>>,
  AssertTrue<IsAssignable<Generated['PluginConfigHistoryApplyRequest'], PluginConfigHistoryApplyRequest>>,
  AssertTrue<IsAssignable<ConfigValidateRequest, Generated['ConfigValidateRequest']>>,
  AssertTrue<IsAssignable<ConfigValidationResponse, Generated['ConfigValidationResponse']>>,
  AssertTrue<IsAssignable<ConfigImportRequest, Generated['ConfigImportRequest']>>,
  AssertTrue<IsAssignable<ConfigImportResponse, Generated['ConfigImportResponse']>>,
  AssertTrue<IsAssignable<ConfigExportResponse, Generated['ConfigExportResponse']>>,
  AssertTrue<IsAssignable<AuditEntriesResponse, Generated['AuditEntriesResponse']>>,
  AssertTrue<IsAssignable<AdminKeysListResponse, Generated['AdminKeysListResponse']>>,
];

export interface HealthResponse {
  status: 'ok';
  uptime: number;
  plugins: number;
  upstreamReachable: boolean | null;
}

export interface AdminHubHeartbeatPayload {
  instanceId: string;
  adminUrl: string;
  version: string;
  startedAt: string;
  heartbeatIntervalMs: number;
  configVersion?: string;
}

export interface HubInstanceHealthSummary {
  ok: boolean;
  status: HealthResponse['status'] | 'unavailable';
  uptime: number | null;
  plugins: number | null;
  upstreamReachable: boolean | null;
  checkedAt: string;
  error?: string;
}

export interface HubInstanceSummary {
  instanceId: string;
  instanceName: string;
  adminUrl: string;
  version: string;
  startedAt: string;
  lastHeartbeatAt: string;
  heartbeatIntervalMs: number;
  expiresAt: string;
  configVersion: string | null;
  health: HubInstanceHealthSummary;
}

export interface HubInstancesResponse {
  instances: HubInstanceSummary[];
}

export interface HubInstanceHealthResponse {
  instance: Omit<HubInstanceSummary, 'health'>;
  health: HubInstanceHealthSummary;
}

export type HubConfigPushFormat = 'yaml' | 'json';

export interface HubConfigPushRequest {
  format: HubConfigPushFormat;
  content: string;
  actor?: string;
  changeSummary?: string;
}

export interface HubConfigPushSummary {
  total: number;
  succeeded: number;
  failed: number;
}

export interface HubConfigPushResult {
  instanceId: string;
  instanceName: string;
  url: string;
  status: 'ok' | 'error';
  revisionId: string | null;
  error?: string;
}

export interface HubConfigPushResponse {
  ok: true;
  summary: HubConfigPushSummary;
  results: HubConfigPushResult[];
}

export interface ConfigUnavailableResponse {
  message: string;
}

export interface ConfigSnapshotResponse {
  server: AetherosConfig['server'];
  proxy: Pick<AetherosConfig['proxy'], 'target' | 'timeout' | 'changeOrigin' | 'xfwd'> & {
    allowInternalTargets?: boolean;
  };
  admin: AetherosConfig['admin'];
  plugins: Record<string, PluginEntry>;
  rules: RuleConfig[];
}

export type ConfigGetResponse = ConfigSnapshotResponse | ConfigUnavailableResponse;
export type ConfigResponse = ConfigGetResponse;

export interface ConfigUpdateRequest {
  proxy?: {
    timeout?: number;
  };
}

export interface ConfigUpdateResponse {
  ok: true;
  config: {
    proxy: {
      timeout: number;
    };
  };
}

export type ConfigValidateScope = Generated['ConfigValidateScope'];

export interface ConfigValidateRequest {
  scope: ConfigValidateScope;
  config: Record<string, unknown>;
}

export type ConfigValidationSeverity = Generated['ConfigValidationSeverity'];

export interface ConfigDiagnostic {
  severity: ConfigValidationSeverity;
  code: string;
  path: string;
  location: string;
  message: string;
  suggestion?: string;
  groupId: string;
  groupTitle: string;
}

export interface ConfigDiagnosticGroup {
  id: string;
  title: string;
  severity: ConfigValidationSeverity;
  errorCount: number;
  warningCount: number;
  diagnostics: ConfigDiagnostic[];
}

export interface ConfigValidationSummary {
  errorCount: number;
  warningCount: number;
  totalCount: number;
  groupCount: number;
}

export interface ConfigValidationResponse {
  scope: ConfigValidateScope;
  valid: boolean;
  summary: ConfigValidationSummary;
  diagnostics: ConfigDiagnostic[];
  groups: ConfigDiagnosticGroup[];
}

export interface ConfigImportRequest {
  format: ConfigImportFormat;
  content: string;
}

export interface ConfigImportResponse {
  format: ConfigImportFormat;
  summary: string;
  warnings: string[];
  config: LoggingConfig;
}

export interface ConfigExportResponse {
  format: ConfigExportFormat;
  warnings: string[];
  fileName: string;
  mediaType: string;
  content: string;
}

export type RecipeId = Generated['RecipeId'];

export interface ConfigRecipeResponse {
  id: RecipeId;
  name: string;
  description: string;
  enables: string[];
  config: LoggingConfig;
}

export interface RecipesListResponse {
  recipes: ConfigRecipeResponse[];
}

export interface PluginListItemResponse {
  name: string;
  version: string;
  description: string;
  priority: number;
  enabled: boolean;
}

export type PluginsListResponse = PluginListItemResponse[];

export interface PluginConfigHistorySummaryResponse {
  currentRevisionId: string | null;
  totalRevisions: number;
  lastUpdatedAt: string | null;
  maxRevisions: number;
}

export interface PluginConfigRevisionSummaryResponse {
  id: PluginConfigRevision['id'];
  sequence: PluginConfigRevision['sequence'];
  createdAt: PluginConfigRevision['createdAt'];
  source: PluginConfigRevision['source'];
  actor: PluginConfigRevision['actor'];
  changeSummary: PluginConfigRevision['changeSummary'];
  baseRevisionId: PluginConfigRevision['baseRevisionId'];
  rollbackTargetId: PluginConfigRevision['rollbackTargetId'];
  isCurrent: boolean;
  diffSummary: ConfigDiffSummary;
  samplePaths: string[];
}

export interface PluginDetailResponse<
  TRuntime = Record<string, unknown>,
  TConfig = Record<string, unknown>,
> {
  name: string;
  version: string;
  description: string;
  priority: number;
  enabled: boolean;
  config: TConfig;
  runtime?: TRuntime | null;
  configHistory: PluginConfigHistorySummaryResponse;
}

export interface LoggingSecretReferenceHealthResponse {
  summary: SecretPostureCollectionSummaryRuntimeState;
  destinations: {
    summary: SecretPostureCollectionSummaryRuntimeState;
  };
  reusable: {
    summary: SecretPostureCollectionSummaryRuntimeState;
    remoteDefaults: {
      http?: SecretPostureRuntimeState;
      otlp?: SecretPostureRuntimeState;
      sinks: Record<string, SecretPostureRuntimeState | undefined>;
    };
    templates: {
      outputs: {
        http: Record<string, SecretPostureRuntimeState | undefined>;
        otlp: Record<string, SecretPostureRuntimeState | undefined>;
        sinks: Record<string, SecretPostureRuntimeState | undefined>;
      };
    };
  };
}

export interface LoggingChannelPrivacyResponse {
  redaction: {
    profile: RuntimeChannelPolicy['redaction']['profile'];
    template?: string;
    headers: string[];
    queryParams: string[];
    bodyFields: string[];
  };
  masking: {
    enabled: boolean;
    template?: string;
    builtinPatterns: unknown[];
    customPatterns: string[];
    maskFields: string[];
    replacement: string;
  };
}

export interface LoggingChannelEnrichmentResponse {
  profiles: string[];
  processorTemplates: string[];
  staticFields: Record<string, unknown>;
}

export interface LoggingChannelSamplingResponse {
  policy: RuntimeChannelPolicy['sampling'];
  counters: {
    totalRequests: number;
    sampledResponses: number;
    droppedBySuccessRate: number;
    droppedByErrorRate: number;
    droppedBySlowRate: number;
  };
}

export interface LoggingChannelDeliveryConfigResponse {
  template?: string;
  queue: ResolvedDeliveryConfig['queue'];
  batch: ResolvedDeliveryConfig['batch'];
  shutdownFlushTimeoutMs: ResolvedDeliveryConfig['shutdownFlushTimeoutMs'];
  retry: ResolvedDeliveryConfig['retry'];
  spillover: ResolvedDeliveryConfig['spillover'];
}

export interface LoggingChannelRemoteResponse {
  summary: DeliveryChannelSummary;
  http: DeliveryManagerRuntimeState<HttpOutputRuntimeState>;
  otlp: DeliveryManagerRuntimeState<OtlpOutputRuntimeState>;
  sinks: LoggingSinkRuntimeState[];
}

export interface LoggingChannelRuntimeResponse {
  enabled: boolean;
  privacy: LoggingChannelPrivacyResponse;
  enrichment: LoggingChannelEnrichmentResponse;
  processors: LoggingProcessorRuntimeState[];
  sampling: LoggingChannelSamplingResponse;
  local: {
    enabled: boolean;
    mode: 'dedicated' | 'shared-request-logger' | 'disabled';
  };
  delivery: LoggingChannelDeliveryConfigResponse;
  remote: LoggingChannelRemoteResponse;
}

export interface LoggingAuditChannelRuntimeResponse extends LoggingChannelRuntimeResponse {
  include: RuntimeAuditPolicy['include'];
}

export interface LoggingPluginRuntimeState {
  [key: string]: unknown;
  processorRegistry: {
    builtIn: string[];
    custom: string[];
  };
  sinkRegistry: {
    builtIn: string[];
    custom: string[];
  };
  vendorProfileRegistry: {
    builtIn: string[];
    custom: string[];
  };
  secretReferenceHealth: Record<string, unknown>;
  deliveryHealth: LoggingDeliveryHealthSummary;
  deliveryThresholds: DeliveryThresholdEvaluation;
  spilloverOperations: ReturnType<typeof buildLoggingSpilloverOperationsState>;
  channels: {
    default: LoggingChannelRuntimeResponse;
    audit: LoggingAuditChannelRuntimeResponse;
  };
  simulator: ReturnType<typeof buildLoggingSimulatorState>;
  inspector: EventBufferStats;
}

export interface LoggingPluginDetailResponse extends PluginDetailResponse<LoggingPluginRuntimeState, LoggingConfig> {
  runtime: LoggingPluginRuntimeState;
}

export type AnyPluginDetailResponse = PluginDetailResponse<Record<string, unknown>, Record<string, unknown>>;

export interface PluginConfigHistoryListResponse {
  currentRevisionId: string | null;
  totalRevisions: number;
  maxRevisions: number;
  revisions: PluginConfigRevisionSummaryResponse[];
}

export type PluginConfigHistoryDiffQuery = NonNullable<operations['diffPluginConfigHistory']['parameters']['query']>;

export interface PluginConfigHistoryDiffResponse {
  from: PluginConfigRevisionSummaryResponse;
  to: PluginConfigRevisionSummaryResponse;
  summary: ConfigDiffSummary;
  entries: ConfigDiffEntry[];
  truncated: boolean;
  beforeConfig: Record<string, unknown>;
  afterConfig: Record<string, unknown>;
}

export interface PluginConfigHistoryRevisionResponse {
  revision: PluginConfigRevisionSummaryResponse & {
    config: Record<string, unknown>;
  };
}

export type PluginRuntimeActionParams = operations['runPluginRuntimeAction']['parameters']['path'];
export type PluginNameParams = operations['getPluginDetail']['parameters']['path'];
export type PluginConfigHistoryRevisionParams = operations['getPluginConfigHistoryRevision']['parameters']['path'];

export type PluginRuntimeActionRequest = Generated['PluginRuntimeActionRequest'];

export interface LoggingPluginRuntimeActionRequest {
  channel?: 'default' | 'audit';
  transport?: 'http' | 'otlp';
  sinkId?: string;
  destinationId?: string;
  confirmPurge?: boolean;
  confirmAll?: boolean;
}

export type PluginRuntimeActionResponse = Generated['PluginRuntimeActionResponse'];

export interface LoggingRuntimeActionResponse {
  ok: boolean;
  action: DeliveryControlAction;
  channel: 'default' | 'audit';
  transport?: 'http' | 'otlp';
  sinkId?: string;
  destinationId?: string;
  result: DeliveryManagerControlResponse<Record<string, unknown>>;
  runtime: LoggingPluginRuntimeState;
}

export type PluginPreflightRequest = Generated['PluginPreflightRequest'];
export type PluginPreflightResponse = Generated['PluginPreflightResponse'];
export type LoggingPluginPreflightRequest = LoggingPluginPreflightPayload;
export type LoggingPluginPreflightResponse = LoggingPluginPreflightResult;
export type PluginConfigUpdateRequest = Generated['PluginConfigUpdateRequest'];

export interface PluginConfigMutationResponse {
  ok: true;
  name: string;
  config: Record<string, unknown>;
  revision: PluginConfigRevisionSummaryResponse;
  configHistory: PluginConfigHistorySummaryResponse;
}

export interface RecipeApplyRequest {
  recipeId: RecipeId;
  config?: Record<string, unknown>;
  actor?: string;
  changeSummary?: string;
}

export interface RecipeApplyResponse extends PluginConfigMutationResponse {
  recipe: Pick<ConfigRecipeResponse, 'id' | 'name'>;
}

export type PluginConfigHistoryApplyRequest = Generated['PluginConfigHistoryApplyRequest'];

export interface PluginConfigRollbackRequest {
  actor?: string;
  changeSummary?: string;
}

export interface PluginConfigRollbackResponse extends PluginConfigMutationResponse {
  rolledBackToRevisionId: string;
}

export interface PluginToggleResponse {
  ok: true;
  name: string;
  enabled: boolean;
}

export interface RuleStatsResponse {
  totalMatches: number;
  lastMatchAt: number | null;
}

export interface RuleViewResponse extends RuleConfig {
  stats: RuleStatsResponse;
  deliverySummary: RuleDeliverySummary;
}

export type RulesListResponse = RuleViewResponse[];

export interface RuleTestRequest {
  id?: string;
  match?: RuleMatch;
  config?: RuleConfig['config'];
  delivery?: RuleConfig['delivery'];
  enabled?: boolean;
}

export interface RuleCreateRequest {
  id?: string;
  plugin?: string;
  match?: RuleMatch;
  config?: RuleConfig['config'];
  delivery?: RuleConfig['delivery'];
  enabled?: boolean;
}

export interface RuleUpdateRequest {
  plugin?: string;
  match?: RuleMatch;
  config?: RuleConfig['config'];
  delivery?: RuleConfig['delivery'];
  enabled?: boolean;
}

export type RuleIdParams = operations['updateRule']['parameters']['path'];

export interface RuleTestMatchedOutputResponse {
  key: string;
  transport: RuleDeliveryTransport;
  channel: RuleDeliveryChannel;
  displayName: string;
  destinationId: string | null;
  template: string | null;
}

export interface RuleTestOutputMatchResponse {
  key: string;
  channel: RuleDeliveryChannel;
  transport: RuleDeliveryTransport;
  destinationId: string | null;
  template: string | null;
  displayName: string;
  matchCount: number;
}

export interface RuleTestResponse {
  matchedEvents: Array<CapturedEvent & { matchedOutputs: RuleTestMatchedOutputResponse[] }>;
  totalTested: number;
  deliverySummary?: RuleDeliverySummary;
  outputMatches?: RuleTestOutputMatchResponse[];
}

export interface RuleDeleteResponse {
  ok: true;
  id: string;
}

export type EventsRecentQuery = NonNullable<operations['getRecentEvents']['parameters']['query']>;
export type EventsAggregateQuery = NonNullable<operations['getAggregateEvents']['parameters']['query']>;
export type AuditEntriesQuery = NonNullable<operations['getAuditEntries']['parameters']['query']>;
export type AdminKeyIdParams = operations['rotateAdminKey']['parameters']['path'];
export type AdminKeyCreateRequest =
  NonNullable<operations['createAdminKey']['requestBody']>['content']['application/json'];

export interface EventsRecentResponse {
  ok: true;
  events: CapturedEvent[];
  stats: EventBufferStats;
}

export interface EventsAggregateResponse {
  ok: true;
  summary: EventAggregationSummary;
  stats: EventBufferStats;
}

export interface EventsClearResponse {
  ok: true;
  stats: EventBufferStats;
}

export interface AuditEntryResponse {
  timestamp: string;
  actor: string;
  action: string;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  sourceIp: string;
  hmac: string;
}

export interface AuditEntriesResponse {
  entries: AuditEntryResponse[];
  page: {
    limit: number;
    returned: number;
    totalMatched: number;
    hasMore: boolean;
    nextUntil: string | null;
  };
}

export type AdminKeyResponse = Generated['AdminKeyResponse'];
export type AdminKeysListResponse = Generated['AdminKeysListResponse'];
export type AdminKeyCreateResponse = Generated['AdminKeyCreateResponse'];
export type AdminKeyRotateResponse =
  operations['rotateAdminKey']['responses']['201']['content']['application/json'];
export type AdminKeyRevokeResponse = Generated['AdminKeyRevokeResponse'];

export type EventsSimulateRequest = LoggingSimulationPayload;
export type EventsSimulateResponse = Awaited<ReturnType<typeof runLoggingSimulationPreview>>;
export type EventsPrivacyPreviewRequest = LoggingSimulationPayload;
export type EventsPrivacyPreviewResponse = ReturnType<typeof runLoggingPrivacyPreview>;

export type MetricsPrometheusResponse = string;
export type MetricsJsonResponse = DeliveryMetricsSnapshot;
export type MetricsTransitionsQuery = NonNullable<operations['getMetricTransitions']['parameters']['query']>;
export type MetricsAlertMuteRequest = NonNullable<operations['muteMetricAlert']['requestBody']>['content']['application/json'];
export type MetricsAlertThresholdUpdateRequest =
  NonNullable<operations['updateMetricAlertThreshold']['requestBody']>['content']['application/json'];

export interface MetricsTransitionsResponse {
  transitions: HealthTransition[];
}

export type MetricsAlertsResponse = {
  recommendations: AlertRecommendation[];
} & DeliveryThresholdEvaluation;

export type CapabilitiesResponse = CapabilityCatalog;
export type OperatorUiHtmlResponse = string;

export interface OperatorUiSseReadyEvent {
  connectedAt: string;
  retryMs: number;
  fallbackPollMs: number;
}

export interface OperatorUiSseHealthEvent {
  health: HealthResponse;
}

export interface OperatorUiSseDeliveryHealthEvent {
  plugin: {
    enabled: boolean;
    runtime: Pick<LoggingPluginRuntimeState, 'deliveryHealth' | 'channels' | 'spilloverOperations' | 'inspector'>;
  };
}

export interface OperatorUiSseMetricsSnapshotEvent {
  metrics: MetricsJsonResponse;
  alerts: MetricsAlertsResponse;
}

export interface OperatorUiSseEventsEvent {
  snapshot: boolean;
  recent: EventsRecentResponse;
}

export interface OperatorUiSseRuleStatsEvent {
  rules: RulesListResponse;
}

export interface OperatorUiSseHealthTransitionsEvent {
  transitions: HealthTransition[];
}

export interface OperatorUiSseEventMap {
  ready: OperatorUiSseReadyEvent;
  health: OperatorUiSseHealthEvent;
  'delivery-health': OperatorUiSseDeliveryHealthEvent;
  'metrics-snapshot': OperatorUiSseMetricsSnapshotEvent;
  events: OperatorUiSseEventsEvent;
  'rules-stats': OperatorUiSseRuleStatsEvent;
  'health-transitions': OperatorUiSseHealthTransitionsEvent;
}

export type OperatorUiSseEventName = keyof OperatorUiSseEventMap;

export interface OperatorUiSseEventEnvelope<TEvent extends OperatorUiSseEventName = OperatorUiSseEventName> {
  event: TEvent;
  data: OperatorUiSseEventMap[TEvent];
}

export interface OperatorUiBootstrapResponseMap {
  health: HealthResponse;
  plugin: LoggingPluginDetailResponse;
  config: ConfigGetResponse;
  rules: RulesListResponse;
  caps: CapabilitiesResponse;
  metricsJson: MetricsJsonResponse;
  alerts: MetricsAlertsResponse;
  configHistory: PluginConfigHistoryListResponse;
}
