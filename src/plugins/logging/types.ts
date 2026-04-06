import type { PluginConfig } from '../plugin.interface.js';
import type { MaskingConfig } from './masking.js';
import type {
  LoggingRemoteDefaultsConfig,
  LoggingTemplatesConfig,
} from './template-resolution.js';
import type {
  CompressionFormat,
  DeliveryConfig,
  HttpOutputFormat,
  OutputConfig,
  OutputRoutingConfig,
  TransportAuthConfig,
  TransportTlsConfig,
} from './transports.js';
import type {
  LoggingProcessorConfig,
  LoggingProcessorEntryConfig,
  LoggingProcessorRuntimeState,
} from './processors.js';
import type { ResolvableEnrichmentConfig, ScalarFieldValue } from './enrichment-resolution.js';
import type { MaskingAssignmentConfig } from './privacy-profiles.js';
import type { InspectorConfig } from './event-inspector.js';
import type { HttpDeliveryManager } from './http-delivery.js';
import type { OtlpDeliveryManager } from './otlp-delivery.js';
import type { CompiledLoggingSink, LoggingSinkEvent } from './sinks.js';

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';
export type LoggingPreset = 'dev' | 'service' | 'high-volume' | 'compliance';
export type SchemaProfile = 'aetheros' | 'ecs' | 'otel-flat';
export type RedactionProfile = 'default' | 'strict';

export interface ServiceConfig {
  name?: string;
  version?: string;
  environment?: string;
  hostname?: string;
}

export interface CaptureEventConfig {
  enabled?: boolean;
  headers?: boolean;
  body?: boolean;
}

export interface CaptureErrorConfig {
  enabled?: boolean;
  includeStack?: boolean;
}

export interface BodyCaptureConfig {
  maxSize?: number;
  excludeContentTypes?: string[];
}

export interface CaptureConfig {
  request?: CaptureEventConfig;
  response?: CaptureEventConfig;
  error?: CaptureErrorConfig;
  body?: BodyCaptureConfig;
}

export interface SlowRequestSamplingConfig {
  thresholdMs?: number;
  rate?: number;
  level?: 'warn' | 'error';
}

export interface SamplingConfig {
  successRate?: number;
  errorRate?: number;
  slowRequests?: SlowRequestSamplingConfig;
}

export interface RedactionConfig {
  profile?: RedactionProfile;
  template?: string;
  headers?: string[];
  queryParams?: string[];
  bodyFields?: string[];
  masking?: MaskingAssignmentConfig;
}

export interface TraceConfig {
  headerPriority?: string[];
}

export type EnrichmentConfig = ResolvableEnrichmentConfig;

export interface AuditIncludeConfig {
  request?: boolean;
  response?: boolean;
  error?: boolean;
}

export interface AuditConfig extends PluginConfig {
  enabled?: boolean;
  include?: AuditIncludeConfig;
  preset?: LoggingPreset;
  level?: LogLevel;
  schemaProfile?: SchemaProfile;
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  remoteDefaults?: LoggingRemoteDefaultsConfig;
  templates?: LoggingTemplatesConfig;
  capture?: CaptureConfig;
  sampling?: SamplingConfig;
  redaction?: RedactionConfig;
  trace?: TraceConfig;
  service?: ServiceConfig;
  enrichment?: EnrichmentConfig;
  processors?: LoggingProcessorEntryConfig[];
}

export interface LoggingConfig extends PluginConfig {
  preset?: LoggingPreset;
  level?: LogLevel;
  schemaProfile?: SchemaProfile;
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  remoteDefaults?: LoggingRemoteDefaultsConfig;
  templates?: LoggingTemplatesConfig;
  capture?: CaptureConfig;
  sampling?: SamplingConfig;
  redaction?: RedactionConfig;
  trace?: TraceConfig;
  service?: ServiceConfig;
  enrichment?: EnrichmentConfig;
  processors?: LoggingProcessorEntryConfig[];
  audit?: AuditConfig;
  inspector?: InspectorConfig;
}

export interface SharedLoggingConfigShape {
  preset?: LoggingPreset;
  level?: LogLevel;
  schemaProfile?: SchemaProfile;
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  remoteDefaults?: LoggingRemoteDefaultsConfig;
  templates?: LoggingTemplatesConfig;
  capture?: CaptureConfig;
  sampling?: SamplingConfig;
  redaction?: RedactionConfig;
  trace?: TraceConfig;
  service?: ServiceConfig;
  enrichment?: EnrichmentConfig;
  processors?: LoggingProcessorEntryConfig[];
}

export interface ResolvedCaptureEventPolicy {
  enabled: boolean;
  headers: boolean;
  body: boolean;
}

export interface ResolvedCaptureErrorPolicy {
  enabled: boolean;
  includeStack: boolean;
}

export interface ResolvedBodyCapturePolicy {
  maxSize: number;
  excludeContentTypes: string[];
}

export interface ResolvedCapturePolicy {
  request: ResolvedCaptureEventPolicy;
  response: ResolvedCaptureEventPolicy;
  error: ResolvedCaptureErrorPolicy;
  body: ResolvedBodyCapturePolicy;
}

export interface ResolvedSlowRequestSamplingPolicy {
  thresholdMs: number;
  rate: number;
  level: 'warn' | 'error';
}

export interface ResolvedSamplingPolicy {
  successRate: number;
  errorRate: number;
  slowRequests: ResolvedSlowRequestSamplingPolicy;
}

export interface ResolvedRedactionPolicy {
  profile: RedactionProfile;
  template?: string;
  headers: string[];
  queryParams: string[];
  bodyFields: string[];
  masking?: MaskingConfig;
  maskingTemplate?: string;
}

export interface RuntimeChannelPolicy {
  preset: LoggingPreset;
  level: LogLevel;
  schemaProfile: SchemaProfile;
  outputs: OutputConfig;
  delivery: import('./http-delivery.js').ResolvedDeliveryConfig;
  deliveryTemplate?: string;
  outputsMuted: boolean;
  localOutputsEnabled: boolean;
  remoteHttpEnabled: boolean;
  remoteOtlpEnabled: boolean;
  remoteOutputsEnabled: boolean;
  capture: ResolvedCapturePolicy;
  sampling: ResolvedSamplingPolicy;
  redaction: ResolvedRedactionPolicy;
  traceHeaderPriority: string[];
  service: ServiceConfig | undefined;
  enrichmentProfiles: string[];
  processorTemplates: string[];
  staticFields: Record<string, ScalarFieldValue>;
  processors: LoggingProcessorConfig[];
}

export interface RuntimeAuditPolicy extends RuntimeChannelPolicy {
  enabled: boolean;
  include: {
    request: boolean;
    response: boolean;
    error: boolean;
  };
}

export interface RuntimePolicy extends RuntimeChannelPolicy {
  audit: RuntimeAuditPolicy;
}

export interface OmittedBodyState {
  kind: 'too-large';
  bytes: number;
  maxBytes: number;
  source?: 'buffer-limit' | 'capture-limit';
}

export type OmittedRequestBodyState = OmittedBodyState;
export type OmittedResponseBodyState = OmittedBodyState;

export type EventType = 'http.request' | 'http.response' | 'http.error';
export type EventOutcome = 'received' | 'success' | 'failure';
export type LogEvent = Record<string, unknown>;

export interface ChannelRuntime {
  logger: import('pino').Logger | null;
  httpDeliveryManager: HttpDeliveryManager<LoggingSinkEvent> | null;
  otlpDeliveryManager: OtlpDeliveryManager | null;
  sinks: CompiledLoggingSink[];
}

export type LoggingRuntimeChannelName = 'default' | 'audit';
export type LoggingRuntimeTransportName = 'http' | 'otlp';
export type SimulationTargetTransport = 'http' | 'otlp' | 'sink';

export interface LoggingSimulationSamplePayload {
  eventType?: EventType;
  channel?: CanonicalLogEvent['channel'];
  level?: LogLevel;
  message?: string;
  outcome?: EventOutcome;
  timestamp?: string;
  request?: {
    id?: string;
    correlationId?: string;
    traceId?: string;
    spanId?: string;
    method?: string;
    url?: string;
    path?: string;
    query?: Record<string, string | string[]>;
    headers?: Record<string, string>;
    clientIp?: string;
    body?: string;
  };
  response?: {
    statusCode?: number;
    headers?: Record<string, string>;
    body?: string;
  };
  error?: {
    name?: string;
    message?: string;
    stack?: string;
  };
  timing?: {
    proxyDurationMs?: number;
    totalDurationMs?: number;
    pluginDurations?: Record<string, number>;
  };
  state?: Record<string, unknown>;
}

export interface LoggingSimulationTarget {
  kind: 'output' | 'template';
  transport: SimulationTargetTransport;
  id?: string;
  name?: string;
  sinkType?: string;
}

export interface LoggingSimulationPayload {
  source:
    | {
      type: 'recent';
      seq: number;
    }
    | {
      type: 'sample';
      sample: LoggingSimulationSamplePayload;
    };
  target?: LoggingSimulationTarget;
  configOverride?: LoggingConfig;
}

export interface LoggingSimulationPolicyInfo {
  schemaProfile: SchemaProfile;
  enrichmentProfiles: string[];
  processorTemplates: string[];
  processors: LoggingProcessorRuntimeState[];
  privacy: {
    redaction: {
      profile: RedactionProfile;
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
  };
}

export interface LoggingSimulationRoutingResult {
  kind: 'output' | 'template';
  transport: SimulationTargetTransport;
  id: string;
  label: string;
  matched: boolean;
  profile?: string;
  template?: string;
  defaultsApplied?: boolean;
  sinkType?: string;
  routing?: OutputRoutingConfig;
}

export interface LoggingSimulationTargetPreview extends LoggingSimulationRoutingResult {
  request: {
    headers: Record<string, string>;
    contentType?: string;
    compression?: CompressionFormat;
    body: string;
    truncated: boolean;
  };
}

export interface CanonicalLogEvent {
  eventType: EventType;
  channel: 'http' | 'audit';
  outcome: EventOutcome;
  message: string;
  level: LogLevel;
  timestamp: string;
  requestId: string;
  correlationId: string;
  traceId?: string;
  spanId?: string;
  method: string;
  path: string;
  url: string;
  clientIp: string;
  userAgent?: string;
  statusCode?: number;
  durationMs?: number;
  query?: Record<string, string | string[]>;
  requestHeaders?: Record<string, string | string[]>;
  responseHeaders?: Record<string, string | string[]>;
  requestBody?: string;
  responseBody?: string;
  service: Record<string, string>;
  error?: {
    name: string;
    message: string;
    stack?: string;
  };
  timing?: {
    proxyDurationMs: number;
    totalDurationMs: number;
    pluginDurations: Record<string, number>;
  };
  slow?: boolean;
  enrichments?: Record<string, unknown>;
  staticFields?: Record<string, ScalarFieldValue>;
}

export type SamplingTier = 'slow' | 'error' | 'success';

export interface ResolvedHttpLikeOutputPreview {
  id: string;
  enabled: boolean;
  profile?: string;
  template?: string;
  routing?: OutputRoutingConfig;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
  profileConfig?: unknown;
  timeoutMs?: number;
  compression?: CompressionFormat;
  format?: HttpOutputFormat;
  defaultsApplied?: boolean;
  datadog?: {
    apiKey?: string;
    apiKeyEnv?: string;
    tags?: string[];
  };
}
