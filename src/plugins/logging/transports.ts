export type OutputFormat = 'json' | 'pretty';
export type HttpOutputFormat = 'json' | 'json-array' | 'ndjson';
export type BuiltinHttpOutputProfile = 'generic' | 'datadog' | 'splunk-hec' | 'elastic' | 'loki';
export type HttpOutputProfile = BuiltinHttpOutputProfile | (string & {});
export type OtlpProtocol = 'http/json';
export type CompressionFormat = 'none' | 'gzip';
export type OverflowPolicy = 'drop-oldest' | 'drop-newest' | 'block';
export type TelemetryValue = string | number | boolean;
export type OutputRoutingChannel = 'http' | 'audit';
export type OutputRoutingEvent = 'http.request' | 'http.response' | 'http.error';
export type OutputRoutingLevel = 'debug' | 'info' | 'warn' | 'error';
export type OutputRoutingOutcome = 'received' | 'success' | 'failure';

export interface TemplateResolutionSource {
  template?: string;
  defaultsApplied?: boolean;
}

export interface OutputRoutingConfig {
  channels?: OutputRoutingChannel[];
  events?: OutputRoutingEvent[];
  levels?: OutputRoutingLevel[];
  outcomes?: OutputRoutingOutcome[];
}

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

export interface BearerTransportAuthConfig {
  type: 'bearer';
  header?: string;
  scheme?: string;
  token?: string;
  tokenEnv?: string;
}

export interface BasicTransportAuthConfig {
  type: 'basic';
  header?: string;
  username?: string;
  usernameEnv?: string;
  password?: string;
  passwordEnv?: string;
}

export interface HeaderTransportAuthConfig {
  type: 'header';
  header: string;
  scheme?: string;
  value?: string;
  valueEnv?: string;
}

export type TransportAuthConfig =
  | BearerTransportAuthConfig
  | BasicTransportAuthConfig
  | HeaderTransportAuthConfig;

export interface TransportTlsConfig {
  verify?: boolean;
  serverName?: string;
  ca?: string;
  caEnv?: string;
  caFile?: string;
  cert?: string;
  certEnv?: string;
  certFile?: string;
  key?: string;
  keyEnv?: string;
  keyFile?: string;
  passphrase?: string;
  passphraseEnv?: string;
  passphraseFile?: string;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readOptionalString(value: unknown): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export function readTransportAuthConfig(value: unknown): TransportAuthConfig | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  if (value.type === 'bearer') {
    return {
      type: 'bearer',
      ...(readOptionalString(value.header) !== undefined ? { header: readOptionalString(value.header) } : {}),
      ...(readOptionalString(value.scheme) !== undefined ? { scheme: readOptionalString(value.scheme) } : {}),
      ...(readOptionalString(value.token) !== undefined ? { token: readOptionalString(value.token) } : {}),
      ...(readOptionalString(value.tokenEnv) !== undefined ? { tokenEnv: readOptionalString(value.tokenEnv) } : {}),
    };
  }

  if (value.type === 'basic') {
    return {
      type: 'basic',
      ...(readOptionalString(value.header) !== undefined ? { header: readOptionalString(value.header) } : {}),
      ...(readOptionalString(value.username) !== undefined ? { username: readOptionalString(value.username) } : {}),
      ...(readOptionalString(value.usernameEnv) !== undefined ? { usernameEnv: readOptionalString(value.usernameEnv) } : {}),
      ...(readOptionalString(value.password) !== undefined ? { password: readOptionalString(value.password) } : {}),
      ...(readOptionalString(value.passwordEnv) !== undefined ? { passwordEnv: readOptionalString(value.passwordEnv) } : {}),
    };
  }

  if (value.type === 'header') {
    const header = readOptionalString(value.header);
    if (!header) {
      return undefined;
    }

    return {
      type: 'header',
      header,
      ...(readOptionalString(value.scheme) !== undefined ? { scheme: readOptionalString(value.scheme) } : {}),
      ...(readOptionalString(value.value) !== undefined ? { value: readOptionalString(value.value) } : {}),
      ...(readOptionalString(value.valueEnv) !== undefined ? { valueEnv: readOptionalString(value.valueEnv) } : {}),
    };
  }

  return undefined;
}

export function readTransportTlsConfig(value: unknown): TransportTlsConfig | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  return {
    ...(typeof value.verify === 'boolean' ? { verify: value.verify } : {}),
    ...(readOptionalString(value.serverName) !== undefined ? { serverName: readOptionalString(value.serverName) } : {}),
    ...(readOptionalString(value.ca) !== undefined ? { ca: readOptionalString(value.ca) } : {}),
    ...(readOptionalString(value.caEnv) !== undefined ? { caEnv: readOptionalString(value.caEnv) } : {}),
    ...(readOptionalString(value.caFile) !== undefined ? { caFile: readOptionalString(value.caFile) } : {}),
    ...(readOptionalString(value.cert) !== undefined ? { cert: readOptionalString(value.cert) } : {}),
    ...(readOptionalString(value.certEnv) !== undefined ? { certEnv: readOptionalString(value.certEnv) } : {}),
    ...(readOptionalString(value.certFile) !== undefined ? { certFile: readOptionalString(value.certFile) } : {}),
    ...(readOptionalString(value.key) !== undefined ? { key: readOptionalString(value.key) } : {}),
    ...(readOptionalString(value.keyEnv) !== undefined ? { keyEnv: readOptionalString(value.keyEnv) } : {}),
    ...(readOptionalString(value.keyFile) !== undefined ? { keyFile: readOptionalString(value.keyFile) } : {}),
    ...(readOptionalString(value.passphrase) !== undefined ? { passphrase: readOptionalString(value.passphrase) } : {}),
    ...(readOptionalString(value.passphraseEnv) !== undefined ? { passphraseEnv: readOptionalString(value.passphraseEnv) } : {}),
    ...(readOptionalString(value.passphraseFile) !== undefined ? { passphraseFile: readOptionalString(value.passphraseFile) } : {}),
  };
}

export interface HttpOutputConfig {
  id?: string;
  enabled?: boolean;
  template?: string;
  __ruleOnly?: boolean;
  profile?: HttpOutputProfile;
  routing?: OutputRoutingConfig;
  url?: string;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
  allowInternalTargets?: boolean;
  profileConfig?: Record<string, unknown>;
  timeoutMs?: number;
  compression?: CompressionFormat;
  datadog?: DatadogOutputConfig;
  __resolvedFrom?: TemplateResolutionSource;
}

export interface OtlpOutputConfig {
  id?: string;
  enabled?: boolean;
  template?: string;
  __ruleOnly?: boolean;
  routing?: OutputRoutingConfig;
  protocol?: OtlpProtocol;
  url?: string;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
  allowInternalTargets?: boolean;
  timeoutMs?: number;
  compression?: CompressionFormat;
  resourceAttributes?: Record<string, TelemetryValue>;
  scopeName?: string;
  scopeVersion?: string;
  __resolvedFrom?: TemplateResolutionSource;
}

export interface SinkOutputConfig {
  id?: string;
  enabled?: boolean;
  template?: string;
  __ruleOnly?: boolean;
  type?: string;
  profile?: string;
  routing?: OutputRoutingConfig;
  config?: Record<string, unknown>;
  __resolvedFrom?: TemplateResolutionSource;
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
  maxFailures?: number;
  initialDelayMs?: number;
  maxDelayMs?: number;
  statusCodes?: number[];
}

export interface SpilloverDeliveryConfig {
  enabled?: boolean;
  path?: string;
  maxItems?: number;
  maxBytes?: number;
  purgeOnStartup?: boolean;
}

export interface SeverityThresholdConfig {
  warning?: number;
  critical?: number;
}

export interface DropRateThresholdConfig extends SeverityThresholdConfig {
  minEvents?: number;
}

export interface DeliveryThresholdsConfig {
  queueDepthPct?: SeverityThresholdConfig;
  spilloverDepthPct?: SeverityThresholdConfig;
  consecutiveFailures?: SeverityThresholdConfig;
  dropRatePct?: DropRateThresholdConfig;
  replayLagMs?: SeverityThresholdConfig;
  degradedDestinations?: SeverityThresholdConfig;
}

export interface DeliveryConfig {
  template?: string;
  queue?: QueueDeliveryConfig;
  batch?: BatchDeliveryConfig;
  shutdownFlushTimeoutMs?: number;
  retry?: RetryDeliveryConfig;
  spillover?: SpilloverDeliveryConfig;
  thresholds?: DeliveryThresholdsConfig;
  __resolvedFrom?: {
    template?: string;
  };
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
