export type OutputFormat = 'json' | 'pretty';
export type HttpOutputFormat = 'json-array' | 'ndjson';
export type BuiltinHttpOutputProfile = 'generic' | 'datadog';
export type HttpOutputProfile = BuiltinHttpOutputProfile | (string & {});
export type OtlpProtocol = 'http/json';
export type CompressionFormat = 'none' | 'gzip';
export type OverflowPolicy = 'drop-oldest' | 'drop-newest' | 'block';
export type TelemetryValue = string | number | boolean;

export interface FileOutputConfig {
  enabled?: boolean;
  path: string;
  level?: string;
  frequency?: 'daily' | 'hourly';
  maxFiles?: number;
  maxSize?: string;
  compress?: boolean;
}

export interface ErrorFileOutputConfig {
  enabled?: boolean;
  path: string;
  level?: string;
  frequency?: 'daily' | 'hourly';
  maxFiles?: number;
  maxSize?: string;
  compress?: boolean;
}

export interface StdoutOutputConfig {
  enabled?: boolean;
  level?: string;
  format?: OutputFormat;
}

export interface DatadogOutputConfig {
  site?: string;
  apiKey?: string;
  apiKeyEnv?: string;
  source?: string;
  service?: string;
  host?: string;
  tags?: string[];
}

export interface HttpOutputConfig {
  id?: string;
  enabled?: boolean;
  profile?: HttpOutputProfile;
  url?: string;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  timeoutMs?: number;
  compression?: CompressionFormat;
  datadog?: DatadogOutputConfig;
}

export interface OtlpOutputConfig {
  id?: string;
  enabled?: boolean;
  protocol?: OtlpProtocol;
  url?: string;
  headers?: Record<string, string>;
  timeoutMs?: number;
  compression?: CompressionFormat;
  resourceAttributes?: Record<string, TelemetryValue>;
  scopeName?: string;
  scopeVersion?: string;
}

export interface SinkOutputConfig {
  id?: string;
  enabled?: boolean;
  type: string;
  profile?: string;
  config?: Record<string, unknown>;
}

export interface QueueDeliveryConfig {
  maxItems?: number;
  maxBytes?: number;
  overflow?: OverflowPolicy;
  blockTimeoutMs?: number;
}

export interface BatchDeliveryConfig {
  maxItems?: number;
  maxBytes?: number;
  flushIntervalMs?: number;
}

export interface RetryDeliveryConfig {
  maxAttempts?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  statusCodes?: number[];
}

export interface DeliveryConfig {
  queue?: QueueDeliveryConfig;
  batch?: BatchDeliveryConfig;
  retry?: RetryDeliveryConfig;
}

export interface OutputConfig {
  stdout?: StdoutOutputConfig;
  file?: FileOutputConfig;
  errorFile?: ErrorFileOutputConfig;
  http?: HttpOutputConfig[];
  otlp?: OtlpOutputConfig[];
  sinks?: SinkOutputConfig[];
}

export interface PinoTransportTarget {
  target: string;
  level?: string;
  options?: Record<string, unknown>;
}

export interface PinoTransportConfig {
  targets: PinoTransportTarget[];
}

export function buildTransportConfig(config: OutputConfig): PinoTransportConfig | null {
  const targets: PinoTransportTarget[] = [];

  // Stdout transport (enabled by default)
  const stdout = config.stdout ?? {};
  if (stdout.enabled !== false) {
    const target: PinoTransportTarget = stdout.format === 'pretty'
      ? {
        target: 'pino-pretty',
        options: { colorize: true },
      }
      : {
        target: 'pino/file',
        options: { destination: 1 }, // fd 1 = stdout
      };
    if (stdout.level) {
      target.level = stdout.level;
    }
    targets.push(target);
  }

  // File transport
  if (config.file?.enabled) {
    targets.push({
      target: 'pino-roll',
      level: config.file.level,
      options: {
        file: config.file.path,
        frequency: config.file.frequency ?? 'daily',
        limit: config.file.maxFiles ? { count: config.file.maxFiles } : undefined,
        size: config.file.maxSize,
        compress: config.file.compress ?? false,
      },
    });
  }

  // Error file transport
  if (config.errorFile?.enabled) {
    targets.push({
      target: 'pino-roll',
      level: config.errorFile.level ?? 'error',
      options: {
        file: config.errorFile.path,
        frequency: config.errorFile.frequency ?? 'daily',
        limit: config.errorFile.maxFiles ? { count: config.errorFile.maxFiles } : undefined,
        size: config.errorFile.maxSize,
        compress: config.errorFile.compress ?? false,
      },
    });
  }

  if (targets.length === 0) {
    return null;
  }

  return { targets };
}

export function hasEnabledLocalOutputs(config: OutputConfig): boolean {
  return config.stdout?.enabled !== false || config.file?.enabled === true || config.errorFile?.enabled === true;
}

export function hasEnabledRemoteOutputs(config: OutputConfig): boolean {
  return (Array.isArray(config.http) && config.http.some((output) => output.enabled !== false))
    || (Array.isArray(config.otlp) && config.otlp.some((output) => output.enabled !== false))
    || (Array.isArray(config.sinks) && config.sinks.some((sink) => sink.enabled !== false));
}
