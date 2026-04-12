import fs from 'node:fs';
import path from 'node:path';
import { parse as parseYaml } from 'yaml';
import type {
  AdminAuditConfig,
  AdminAuditSiemConfig,
  AdminAuditSiemFacility,
  AdminAuthFailureRateLimitConfig,
  AdminConfig,
  AdminApiKeyConfig,
  AdminAuthConfig,
  AdminAuthRole,
  AdminCorsConfig,
  AdminGlobalRateLimitConfig,
  AdminHubConfig,
  AdminHttpConfig,
  AdminKeysConfig,
  AdminMtlsConfig,
  AdminOidcConfig,
  AdminSseConfig,
  AdminRateLimitConfig,
  AetherosConfig,
  PluginEntry,
  PluginsConfig,
  ProxyConfig,
  ServerConfig,
} from './schema.js';
import {
  DEFAULT_ADMIN,
  DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS,
  DEFAULT_PROXY,
  DEFAULT_SERVER,
} from './schema.js';
import type { RuntimeMetricsRecorder } from '../telemetry/runtime-metrics.js';

const ALLOWED_ENV_OVERRIDES = {
  server: new Set(['port', 'host', 'trustProxy', 'bufferRequestBody', 'maxRequestBodyBytes', 'maxRules']),
  proxy: new Set(['target', 'timeout', 'changeOrigin', 'xfwd', 'allowInternalTargets']),
  admin: new Set(['port', 'host', 'enabled']),
} as const;
const ENV_BOOTSTRAP_WARNING_CODE = 'AETHEROS_ENV_BOOTSTRAP';
const YAML_ALIAS_LIMIT = 50;
const ADMIN_MTLS_FILE_FIELDS = ['caFile', 'certFile', 'keyFile', 'passphraseFile'] as const;
const ADMIN_AUDIT_SIEM_FACILITIES = new Set<AdminAuditSiemFacility>([
  'kern',
  'user',
  'mail',
  'daemon',
  'auth',
  'syslog',
  'lpr',
  'news',
  'uucp',
  'cron',
  'authpriv',
  'ftp',
  'ntp',
  'security',
  'console',
  'solaris-cron',
  'local0',
  'local1',
  'local2',
  'local3',
  'local4',
  'local5',
  'local6',
  'local7',
]);

type LoggingOutputRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function mergeNormalizedObject<T extends object>(
  raw: unknown,
  normalized: T,
): T & Record<string, unknown> {
  if (!isPlainObject(raw)) {
    return { ...normalized } as T & Record<string, unknown>;
  }

  const merged: Record<string, unknown> = { ...raw };
  for (const [key, value] of Object.entries(normalized as Record<string, unknown>)) {
    const existing = merged[key];
    merged[key] = isPlainObject(existing) && isPlainObject(value)
      ? mergeNormalizedObject(existing, value)
      : value;
  }

  return merged as T & Record<string, unknown>;
}

function hasOnlyKnownKeys(
  raw: Record<string, unknown>,
  allowedKeys: readonly string[],
): boolean {
  return Object.keys(raw).every((key) => allowedKeys.includes(key));
}

function trimEnvValue(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function loadConfigFile(filePath: string): Record<string, unknown> {
  const resolvedFilePath = path.resolve(filePath);
  const content = fs.readFileSync(resolvedFilePath, 'utf-8');
  if (content.trim() === '') {
    return {};
  }

  let parsed: unknown;
  try {
    parsed = parseYaml(content, { maxAliasCount: YAML_ALIAS_LIMIT });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to parse configuration file "${filePath}": ${message}`, { cause: error });
  }

  if (parsed === undefined) {
    return {};
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Configuration root must be a YAML mapping/object');
  }

  normalizeBootstrapSecretFileReferences(parsed, resolvedFilePath);
  return parsed;
}

function normalizeBootstrapSecretFileReferences(
  raw: Record<string, unknown>,
  configFilePath: string,
): void {
  const admin = raw.admin;
  if (!isPlainObject(admin)) {
    return;
  }

  const audit = admin.audit;
  if (isPlainObject(audit) && typeof audit.filePath === 'string') {
    audit.filePath = resolveConfigRelativeFilePath(configFilePath, audit.filePath);
  }

  const keys = admin.keys;
  if (isPlainObject(keys) && typeof keys.storePath === 'string') {
    keys.storePath = resolveConfigRelativeFilePath(configFilePath, keys.storePath);
  }

  const auth = admin.auth;
  if (!isPlainObject(auth)) {
    return;
  }

  const apiKeys = auth.apiKeys;
  if (Array.isArray(apiKeys)) {
    for (const [index, candidate] of apiKeys.entries()) {
      if (!isPlainObject(candidate) || typeof candidate.valueFile !== 'string') {
        continue;
      }

      candidate.valueFile = normalizeConfigBoundFilePath(
        configFilePath,
        candidate.valueFile,
        `admin.auth.apiKeys[${index}].valueFile`,
      );
    }
  }

  const mtls = auth.mtls;
  if (!isPlainObject(mtls)) {
    return;
  }

  for (const field of ADMIN_MTLS_FILE_FIELDS) {
    if (typeof mtls[field] !== 'string') {
      continue;
    }

    mtls[field] = normalizeConfigBoundFilePath(
      configFilePath,
      mtls[field] as string,
      `admin.auth.mtls.${field}`,
    );
  }
}

function normalizeConfigBoundFilePath(
  configFilePath: string,
  configuredPath: string,
  label: string,
): string {
  const trimmed = configuredPath.trim();
  if (!trimmed) {
    return trimmed;
  }

  if (path.isAbsolute(trimmed)) {
    return path.normalize(trimmed);
  }

  const configDir = path.dirname(configFilePath);
  const resolvedPath = path.resolve(configDir, trimmed);
  const relativeToConfigDir = path.relative(configDir, resolvedPath);
  const escapesConfigDir = relativeToConfigDir === '..'
    || relativeToConfigDir.startsWith(`..${path.sep}`)
    || path.isAbsolute(relativeToConfigDir);

  if (escapesConfigDir) {
    throw new Error(
      `${label} path "${configuredPath}" must stay within the config directory "${configDir}"`,
    );
  }

  return resolvedPath;
}

function resolveConfigRelativeFilePath(
  configFilePath: string,
  configuredPath: string,
): string {
  const trimmed = configuredPath.trim();
  if (!trimmed) {
    return trimmed;
  }

  if (path.isAbsolute(trimmed)) {
    return path.normalize(trimmed);
  }

  return path.resolve(path.dirname(configFilePath), trimmed);
}

function getEnvOverrides(): Record<string, string> {
  const overrides: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      overrides[key] = value;
    }
  }
  return overrides;
}

function applyEnvOverrides(config: Record<string, unknown>, env: Record<string, string>): void {
  for (const [key, value] of Object.entries(env)) {
    if (!key.startsWith('AETHEROS_')) {
      continue;
    }

    const parts = key
      .slice('AETHEROS_'.length)
      .toLowerCase()
      .split('_')
      .filter(Boolean);

    if (parts.length < 2) {
      continue;
    }

    const [section, ...fieldParts] = parts;
    const field = fieldParts
      .map((part, index) => (index === 0 ? part : `${part[0].toUpperCase()}${part.slice(1)}`))
      .join('');

    if (!(section in ALLOWED_ENV_OVERRIDES) || !ALLOWED_ENV_OVERRIDES[section as keyof typeof ALLOWED_ENV_OVERRIDES].has(field)) {
      continue;
    }

    let currentSection = config[section];
    if (!isPlainObject(currentSection)) {
      currentSection = {};
      config[section] = currentSection;
    }

    (currentSection as Record<string, unknown>)[field] = parseEnvValue(value);
  }
}

function parseEnvValue(value: string): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  const num = Number(value);
  if (!Number.isNaN(num) && value.trim() !== '') return num;
  return value;
}

function resolveEnvValue(env: Record<string, string>, names: string[]): string | undefined {
  for (const name of names) {
    const value = trimEnvValue(env[name]);
    if (value) {
      return value;
    }
  }

  return undefined;
}

function resolveEnvName(env: Record<string, string>, names: string[]): string | undefined {
  for (const name of names) {
    if (trimEnvValue(env[name])) {
      return name;
    }
  }

  return undefined;
}

function emitEnvBootstrapWarning(message: string): void {
  process.emitWarning(message, { code: ENV_BOOTSTRAP_WARNING_CODE });
}

function resolveEnvTarget(env: Record<string, string>): string | undefined {
  return resolveEnvValue(env, ['AETHEROS_TARGET', 'AETHEROS_PROXY_TARGET']);
}

function resolveDatadogEnvUrl(env: Record<string, string>): string {
  const explicitUrl = resolveEnvValue(env, ['AETHEROS_DATADOG_URL', 'AETHEROS_DD_URL']);
  if (explicitUrl) {
    return explicitUrl;
  }

  const site = resolveEnvValue(env, ['AETHEROS_DD_SITE', 'DD_SITE']) ?? 'datadoghq.com';
  return `https://http-intake.logs.${site}/api/v2/logs`;
}

function cloneOutputArray(value: unknown): unknown[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((entry) => (isPlainObject(entry) ? { ...entry } : entry));
}

function mergeEnvironmentOutputs(
  existingOutputs: unknown,
  environmentOutputs: {
    http: LoggingOutputRecord[];
    otlp: LoggingOutputRecord[];
  },
): Record<string, unknown> {
  const mergedOutputs = isPlainObject(existingOutputs) ? { ...existingOutputs } : {};

  if (environmentOutputs.http.length > 0) {
    mergedOutputs.http = [
      ...cloneOutputArray(mergedOutputs.http),
      ...environmentOutputs.http.map((output) => ({ ...output })),
    ];
  }

  if (environmentOutputs.otlp.length > 0) {
    mergedOutputs.otlp = [
      ...cloneOutputArray(mergedOutputs.otlp),
      ...environmentOutputs.otlp.map((output) => ({ ...output })),
    ];
  }

  return mergedOutputs;
}

function buildEnvironmentOutputs(env: Record<string, string>): {
  http: LoggingOutputRecord[];
  otlp: LoggingOutputRecord[];
} {
  const http: LoggingOutputRecord[] = [];
  const otlp: LoggingOutputRecord[] = [];

  const datadogApiKeyEnv = resolveEnvName(env, ['AETHEROS_DD_API_KEY', 'AETHEROS_DATADOG_API_KEY', 'DD_API_KEY']);
  if (datadogApiKeyEnv) {
    http.push({
      id: 'datadog-main',
      profile: 'datadog',
      url: resolveDatadogEnvUrl(env),
      compression: 'gzip',
      datadog: {
        apiKeyEnv: datadogApiKeyEnv,
        source: 'aetheros',
      },
      routing: {
        channels: ['http'],
        events: ['http.response', 'http.error'],
        outcomes: ['success', 'failure'],
      },
    });
  }

  const splunkUrl = resolveEnvValue(env, ['AETHEROS_SPLUNK_URL', 'AETHEROS_SPLUNK_HEC_URL', 'SPLUNK_HEC_URL']);
  const splunkTokenEnv = resolveEnvName(env, ['AETHEROS_SPLUNK_HEC_TOKEN', 'SPLUNK_HEC_TOKEN']);
  if (splunkUrl && splunkTokenEnv) {
    http.push({
      id: 'splunk-main',
      profile: 'splunk-hec',
      url: splunkUrl,
      format: 'ndjson',
      compression: 'gzip',
      auth: {
        type: 'header',
        header: 'authorization',
        scheme: 'Splunk',
        valueEnv: splunkTokenEnv,
      },
      routing: {
        channels: ['http'],
        events: ['http.response', 'http.error'],
      },
    });
  } else if (splunkUrl || splunkTokenEnv) {
    emitEnvBootstrapWarning(
      'Skipping Splunk env bootstrap output because both AETHEROS_SPLUNK_URL (or SPLUNK_HEC_URL) and SPLUNK_HEC_TOKEN are required.',
    );
  }

  const elasticUrl = resolveEnvValue(env, ['AETHEROS_ELASTIC_URL', 'ELASTIC_URL']);
  if (elasticUrl) {
    const elasticOutput: LoggingOutputRecord = {
      id: 'elastic-main',
      profile: 'elastic',
      url: elasticUrl,
      compression: 'gzip',
      routing: {
        channels: ['http'],
        events: ['http.response', 'http.error'],
      },
    };

    const elasticUsernameEnv = resolveEnvName(env, ['AETHEROS_ELASTIC_USERNAME', 'ELASTIC_USERNAME']);
    const elasticPasswordEnv = resolveEnvName(env, ['AETHEROS_ELASTIC_PASSWORD', 'ELASTIC_PASSWORD']);
    if (elasticUsernameEnv && elasticPasswordEnv) {
      elasticOutput.auth = {
        type: 'basic',
        usernameEnv: elasticUsernameEnv,
        passwordEnv: elasticPasswordEnv,
      };
    } else if (elasticUsernameEnv || elasticPasswordEnv) {
      emitEnvBootstrapWarning(
        'Elastic env bootstrap auth requires both ELASTIC_USERNAME and ELASTIC_PASSWORD. Continuing with an unauthenticated Elastic output.',
      );
    }

    http.push(elasticOutput);
  }

  const lokiUrl = resolveEnvValue(env, ['AETHEROS_LOKI_URL', 'LOKI_URL']);
  if (lokiUrl) {
    http.push({
      id: 'loki-main',
      profile: 'loki',
      url: lokiUrl,
      compression: 'gzip',
      routing: {
        channels: ['http'],
        events: ['http.response', 'http.error'],
      },
    });
  }

  const otlpUrl = resolveEnvValue(env, ['AETHEROS_OTLP_URL', 'OTLP_URL']);
  if (otlpUrl) {
    const otlpOutput: LoggingOutputRecord = {
      id: 'otlp-main',
      url: otlpUrl,
      protocol: 'http/json',
      compression: 'gzip',
      routing: {
        channels: ['http'],
        events: ['http.response', 'http.error'],
      },
    };

    const otlpTokenEnv = resolveEnvName(env, ['AETHEROS_OTLP_TOKEN', 'OTLP_TOKEN']);
    if (otlpTokenEnv) {
      otlpOutput.auth = {
        type: 'bearer',
        tokenEnv: otlpTokenEnv,
      };
    }

    otlp.push(otlpOutput);
  }

  return { http, otlp };
}

function applyEnvironmentLoggingBootstrap(
  plugins: PluginsConfig,
  env: Record<string, string>,
): void {
  const target = resolveEnvTarget(env);
  const preset = trimEnvValue(env.AETHEROS_PRESET);
  const schemaProfile = trimEnvValue(env.AETHEROS_SCHEMA_PROFILE);
  const environmentOutputs = buildEnvironmentOutputs(env);
  const shouldBootstrap = Boolean(
    target
      || preset
      || schemaProfile
      || environmentOutputs.http.length > 0
      || environmentOutputs.otlp.length > 0,
  );

  if (!shouldBootstrap) {
    return;
  }

  const entry: PluginEntry = plugins.logging ?? {
    enabled: true,
    priority: 90,
    config: {},
  };
  const loggingConfig = isPlainObject(entry.config) ? { ...entry.config } : {};

  if (loggingConfig.preset === undefined) {
    loggingConfig.preset = preset ?? 'service';
  }

  if (schemaProfile && loggingConfig.schemaProfile === undefined) {
    loggingConfig.schemaProfile = schemaProfile;
  }

  if (
    environmentOutputs.http.length > 0
    || environmentOutputs.otlp.length > 0
    || loggingConfig.outputs !== undefined
  ) {
    loggingConfig.outputs = mergeEnvironmentOutputs(loggingConfig.outputs, environmentOutputs);
  }
  entry.config = loggingConfig;
  plugins.logging = entry;
}

export interface LoadConfigOptions {
  metrics?: RuntimeMetricsRecorder | null;
}

export function loadConfig(filePath?: string, options: LoadConfigOptions = {}): AetherosConfig {
  const startedAt = process.hrtime.bigint();

  try {
    let raw: Record<string, unknown> = {};

    if (filePath) {
      raw = loadConfigFile(filePath);
    }

    const env = getEnvOverrides();
    applyEnvOverrides(raw, env);

    const server: ServerConfig = {
      ...DEFAULT_SERVER,
      ...(raw.server as Partial<ServerConfig> | undefined),
    };

    const rawProxy = (raw.proxy ?? {}) as Partial<ProxyConfig>;
    const envTarget = filePath
      ? trimEnvValue(env.AETHEROS_PROXY_TARGET)
      : resolveEnvTarget(env);
    const proxy: ProxyConfig = {
      ...DEFAULT_PROXY,
      ...rawProxy,
      target: envTarget ?? rawProxy.target ?? 'http://localhost:8080',
    };

    const admin = normalizeAdminConfig(raw.admin, env);

    const plugins = normalizePlugins(raw.plugins);
    const rules = (raw.rules ?? []) as AetherosConfig['rules'];

    applyPluginEnvOverrides(plugins, env);
    if (!filePath) {
      applyEnvironmentLoggingBootstrap(plugins, env);
    }

    return { server, proxy, admin, plugins, rules };
  } finally {
    options.metrics?.recordConfigLoad(Number(process.hrtime.bigint() - startedAt) / 1e6);
  }
}

function normalizePlugins(rawPlugins: unknown): PluginsConfig {
  if (!isPlainObject(rawPlugins)) {
    return {};
  }

  const unsupportedPluginKeys = Object.keys(rawPlugins)
    .filter((pluginName) => pluginName !== 'logging')
    .sort();
  if (unsupportedPluginKeys.length > 0) {
    process.emitWarning(
      `Ignoring unsupported plugin configuration entries: ${unsupportedPluginKeys.join(', ')}. Aetheros currently supports only the logging plugin.`,
      {
        code: 'AETHEROS_UNSUPPORTED_PLUGIN_CONFIG',
      },
    );
  }

  const loggingEntry = rawPlugins.logging;
  if (!isPlainObject(loggingEntry)) {
    return {};
  }

  return {
    logging: mergeNormalizedObject(loggingEntry, {
      ...(loggingEntry.enabled === undefined
        ? { enabled: true }
        : typeof loggingEntry.enabled === 'boolean'
          ? { enabled: loggingEntry.enabled }
          : {}),
      ...(loggingEntry.priority === undefined
        ? { priority: 90 }
        : Number.isInteger(loggingEntry.priority)
          ? { priority: loggingEntry.priority as number }
          : {}),
      ...(loggingEntry.config === undefined
        ? { config: {} }
        : isPlainObject(loggingEntry.config)
          ? { config: { ...loggingEntry.config } }
          : {}),
    }) as unknown as PluginEntry,
  };
}

function normalizeAdminConfig(rawAdmin: unknown, env: Record<string, string>): AdminConfig {
  const adminRecord = isPlainObject(rawAdmin) ? rawAdmin : {};
  const auth = normalizeAdminAuthConfig(adminRecord.auth, env);
  const keys = normalizeAdminKeysConfig(adminRecord.keys);
  const hub = normalizeAdminHubConfig(adminRecord.hub);
  const audit = normalizeAdminAuditConfig(adminRecord.audit);
  const oidc = normalizeAdminOidcConfig(adminRecord.oidc);
  const http = normalizeAdminHttpConfig(adminRecord.http);
  const rateLimit = normalizeAdminRateLimitConfig(adminRecord.rateLimit);
  const normalizedAdmin: AdminConfig = {
    ...DEFAULT_ADMIN,
    ...(adminRecord as Partial<AdminConfig>),
  };

  const auditHmacSecret = typeof adminRecord.auditHmacSecret === 'string'
    ? adminRecord.auditHmacSecret.trim()
    : undefined;
  if (auditHmacSecret) {
    normalizedAdmin.auditHmacSecret = auditHmacSecret;
  } else if (typeof adminRecord.auditHmacSecret === 'string') {
    delete normalizedAdmin.auditHmacSecret;
  }

  if (auth) {
    normalizedAdmin.auth = mergeNormalizedObject(adminRecord.auth, auth) as unknown as AdminAuthConfig;
  } else if (shouldOmitEmptyAdminAuthConfig(adminRecord.auth)) {
    delete normalizedAdmin.auth;
  }

  if (keys) {
    normalizedAdmin.keys = mergeNormalizedObject(adminRecord.keys, keys) as unknown as AdminKeysConfig;
  } else if (shouldOmitEmptyAdminKeysConfig(adminRecord.keys)) {
    delete normalizedAdmin.keys;
  }

  if (hub) {
    normalizedAdmin.hub = mergeNormalizedObject(adminRecord.hub, hub) as unknown as AdminHubConfig;
  } else if (shouldOmitEmptyAdminHubConfig(adminRecord.hub)) {
    delete normalizedAdmin.hub;
  }

  if (audit) {
    normalizedAdmin.audit = mergeNormalizedObject(adminRecord.audit, audit) as unknown as AdminAuditConfig;
  } else if (shouldOmitEmptyAdminAuditConfig(adminRecord.audit)) {
    delete normalizedAdmin.audit;
  }

  if (oidc) {
    normalizedAdmin.oidc = mergeNormalizedObject(adminRecord.oidc, oidc) as unknown as AdminOidcConfig;
  } else if (shouldOmitEmptyAdminOidcConfig(adminRecord.oidc)) {
    delete normalizedAdmin.oidc;
  }

  if (http) {
    normalizedAdmin.http = mergeNormalizedObject(adminRecord.http, http) as unknown as AdminHttpConfig;
  } else if (shouldOmitEmptyAdminHttpConfig(adminRecord.http)) {
    delete normalizedAdmin.http;
  }

  if (rateLimit) {
    normalizedAdmin.rateLimit = mergeNormalizedObject(adminRecord.rateLimit, rateLimit) as unknown as AdminRateLimitConfig;
  } else if (shouldOmitEmptyAdminRateLimitConfig(adminRecord.rateLimit)) {
    delete normalizedAdmin.rateLimit;
  }

  return normalizedAdmin;
}

function normalizeAdminAuthConfig(rawAuth: unknown, env: Record<string, string>): AdminAuthConfig | undefined {
  const authRecord = isPlainObject(rawAuth) ? rawAuth : {};
  const apiKeys = normalizeAdminApiKeys(authRecord.apiKeys, env);
  const requireAuthForReads = authRecord.requireAuthForReads === true;
  const mtls = normalizeAdminMtlsConfig(authRecord.mtls);

  if (apiKeys.length === 0 && !requireAuthForReads && !mtls) {
    return undefined;
  }

  return {
    ...(apiKeys.length > 0 ? { apiKeys } : {}),
    ...(requireAuthForReads ? { requireAuthForReads: true } : {}),
    ...(mtls ? { mtls } : {}),
  };
}

function shouldOmitEmptyAdminAuthConfig(rawAuth: unknown): boolean {
  if (rawAuth === undefined) {
    return true;
  }

  if (!isPlainObject(rawAuth)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawAuth, ['apiKeys', 'requireAuthForReads', 'mtls'])) {
    return false;
  }

  const apiKeys = rawAuth.apiKeys;
  return (apiKeys === undefined || (Array.isArray(apiKeys) && apiKeys.length === 0))
    && (rawAuth.requireAuthForReads === undefined || rawAuth.requireAuthForReads === false)
    && rawAuth.mtls === undefined;
}

function normalizeAdminKeysConfig(rawKeys: unknown): AdminKeysConfig | undefined {
  if (!isPlainObject(rawKeys)) {
    return undefined;
  }

  const storePath = typeof rawKeys.storePath === 'string' ? rawKeys.storePath.trim() : '';
  const rotationGracePeriodMs = Number.isInteger(rawKeys.rotationGracePeriodMs)
    ? rawKeys.rotationGracePeriodMs as number
    : undefined;
  if (!storePath && rotationGracePeriodMs === undefined) {
    return undefined;
  }

  return {
    ...(storePath ? { storePath } : {}),
    ...(rotationGracePeriodMs !== undefined ? { rotationGracePeriodMs } : {}),
  };
}

function shouldOmitEmptyAdminKeysConfig(rawKeys: unknown): boolean {
  if (rawKeys === undefined) {
    return true;
  }

  if (!isPlainObject(rawKeys)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawKeys, ['storePath', 'rotationGracePeriodMs'])) {
    return false;
  }

  return rawKeys.storePath === undefined && rawKeys.rotationGracePeriodMs === undefined;
}

function normalizeAdminHubConfig(rawHub: unknown): AdminHubConfig | undefined {
  if (!isPlainObject(rawHub)) {
    return undefined;
  }

  const hasUrl = rawHub.url !== undefined;
  const url = typeof rawHub.url === 'string' ? rawHub.url.trim() : '';
  const hasHeartbeatIntervalMs = rawHub.heartbeatIntervalMs !== undefined;
  const heartbeatIntervalMs = Number.isInteger(rawHub.heartbeatIntervalMs)
    ? rawHub.heartbeatIntervalMs as number
    : undefined;

  if (!hasUrl && !hasHeartbeatIntervalMs) {
    return undefined;
  }

  if (!url) {
    return undefined;
  }

  if (hasHeartbeatIntervalMs && heartbeatIntervalMs === undefined) {
    return undefined;
  }

  return {
    url,
    heartbeatIntervalMs: heartbeatIntervalMs ?? DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS,
  };
}

function shouldOmitEmptyAdminHubConfig(rawHub: unknown): boolean {
  if (rawHub === undefined) {
    return true;
  }

  if (!isPlainObject(rawHub)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawHub, ['url', 'heartbeatIntervalMs'])) {
    return false;
  }

  return rawHub.url === undefined && rawHub.heartbeatIntervalMs === undefined;
}

function normalizeAdminAuditConfig(rawAudit: unknown): AdminAuditConfig | undefined {
  if (!isPlainObject(rawAudit)) {
    return undefined;
  }

  const filePath = typeof rawAudit.filePath === 'string' ? rawAudit.filePath.trim() : '';
  const maxSizeBytes = Number.isInteger(rawAudit.maxSizeBytes)
    ? rawAudit.maxSizeBytes as number
    : undefined;
  const siem = normalizeAdminAuditSiemConfig(rawAudit.siem);

  if (!filePath && maxSizeBytes === undefined && !siem) {
    return undefined;
  }

  return {
    ...(filePath ? { filePath } : {}),
    ...(maxSizeBytes !== undefined ? { maxSizeBytes } : {}),
    ...(siem ? { siem } : {}),
  };
}

function shouldOmitEmptyAdminAuditConfig(rawAudit: unknown): boolean {
  if (rawAudit === undefined) {
    return true;
  }

  if (!isPlainObject(rawAudit)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawAudit, ['filePath', 'maxSizeBytes', 'siem'])) {
    return false;
  }

  return rawAudit.filePath === undefined
    && rawAudit.maxSizeBytes === undefined
    && rawAudit.siem === undefined;
}

function normalizeAdminAuditSiemConfig(rawSiem: unknown): AdminAuditSiemConfig | undefined {
  if (!isPlainObject(rawSiem)) {
    return undefined;
  }

  const type = rawSiem.type === 'webhook' || rawSiem.type === 'syslog'
    ? rawSiem.type
    : undefined;
  const url = typeof rawSiem.url === 'string' ? rawSiem.url.trim() : '';
  const authHeader = typeof rawSiem.authHeader === 'string' ? rawSiem.authHeader.trim() : '';
  const facility = typeof rawSiem.facility === 'string'
    && ADMIN_AUDIT_SIEM_FACILITIES.has(rawSiem.facility as AdminAuditSiemFacility)
    ? rawSiem.facility as AdminAuditSiemFacility
    : undefined;

  if (!type && !url && !authHeader && !facility) {
    return undefined;
  }

  return {
    ...(type ? { type } : {}),
    ...(url ? { url } : {}),
    ...(authHeader ? { authHeader } : {}),
    ...(facility ? { facility } : {}),
  } as AdminAuditSiemConfig;
}

function normalizeAdminOidcConfig(rawOidc: unknown): AdminOidcConfig | undefined {
  if (!isPlainObject(rawOidc)) {
    return undefined;
  }

  const issuerUrl = typeof rawOidc.issuerUrl === 'string' ? rawOidc.issuerUrl.trim() : '';
  const clientId = typeof rawOidc.clientId === 'string' ? rawOidc.clientId.trim() : '';
  const clientSecret = typeof rawOidc.clientSecret === 'string' ? rawOidc.clientSecret : '';
  const redirectUri = typeof rawOidc.redirectUri === 'string' ? rawOidc.redirectUri.trim() : '';
  const jwksUri = typeof rawOidc.jwksUri === 'string' ? rawOidc.jwksUri.trim() : '';
  const sessionMaxAgeSec = Number.isInteger(rawOidc.sessionMaxAgeSec)
    ? rawOidc.sessionMaxAgeSec as number
    : undefined;
  const roleClaimPath = typeof rawOidc.roleClaimPath === 'string' ? rawOidc.roleClaimPath.trim() : '';
  const adminGroup = typeof rawOidc.adminGroup === 'string' ? rawOidc.adminGroup.trim() : '';
  const viewerGroup = typeof rawOidc.viewerGroup === 'string' ? rawOidc.viewerGroup.trim() : '';
  const scopes = Array.isArray(rawOidc.scopes)
    ? rawOidc.scopes
      .filter((scope): scope is string => typeof scope === 'string')
      .map((scope) => scope.trim())
      .filter((scope) => scope.length > 0)
    : [];

  if (
    !issuerUrl
    && !clientId
    && !clientSecret
    && !redirectUri
    && !jwksUri
    && sessionMaxAgeSec === undefined
    && !roleClaimPath
    && !adminGroup
    && !viewerGroup
    && scopes.length === 0
  ) {
    return undefined;
  }

  return {
    ...(issuerUrl ? { issuerUrl } : {}),
    ...(clientId ? { clientId } : {}),
    ...(clientSecret ? { clientSecret } : {}),
    ...(redirectUri ? { redirectUri } : {}),
    ...(jwksUri ? { jwksUri } : {}),
    ...(sessionMaxAgeSec !== undefined ? { sessionMaxAgeSec } : {}),
    ...(roleClaimPath ? { roleClaimPath } : {}),
    ...(adminGroup ? { adminGroup } : {}),
    ...(viewerGroup ? { viewerGroup } : {}),
    ...(scopes.length > 0 ? { scopes } : {}),
  } as AdminOidcConfig;
}

function shouldOmitEmptyAdminOidcConfig(rawOidc: unknown): boolean {
  if (rawOidc === undefined) {
    return true;
  }

  if (!isPlainObject(rawOidc)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawOidc, [
    'issuerUrl',
    'clientId',
    'clientSecret',
    'redirectUri',
    'jwksUri',
    'sessionMaxAgeSec',
    'roleClaimPath',
    'adminGroup',
    'viewerGroup',
    'scopes',
  ])) {
    return false;
  }

  const scopes = rawOidc.scopes;

  return rawOidc.issuerUrl === undefined
    && rawOidc.clientId === undefined
    && rawOidc.clientSecret === undefined
    && rawOidc.redirectUri === undefined
    && rawOidc.jwksUri === undefined
    && rawOidc.sessionMaxAgeSec === undefined
    && rawOidc.roleClaimPath === undefined
    && rawOidc.adminGroup === undefined
    && rawOidc.viewerGroup === undefined
    && (scopes === undefined || (Array.isArray(scopes) && scopes.length === 0));
}

function normalizeAdminHttpConfig(rawHttp: unknown): AdminHttpConfig | undefined {
  if (!isPlainObject(rawHttp)) {
    return undefined;
  }

  const bodyLimitBytes = Number.isInteger(rawHttp.bodyLimitBytes)
    ? rawHttp.bodyLimitBytes as number
    : undefined;
  const cors = normalizeAdminCorsConfig(rawHttp.cors);
  const sse = normalizeAdminSseConfig(rawHttp.sse);

  if (bodyLimitBytes === undefined && !cors && !sse) {
    return undefined;
  }

  return {
    ...(bodyLimitBytes !== undefined ? { bodyLimitBytes } : {}),
    ...(cors ? { cors } : {}),
    ...(sse ? { sse } : {}),
  };
}

function normalizeAdminCorsConfig(rawCors: unknown): AdminCorsConfig | undefined {
  if (!isPlainObject(rawCors)) {
    return undefined;
  }

  const allowedOrigins = Array.isArray(rawCors.allowedOrigins)
    ? rawCors.allowedOrigins
      .filter((origin): origin is string => typeof origin === 'string')
      .map((origin) => origin.trim())
      .filter((origin) => origin.length > 0)
    : [];

  return allowedOrigins.length > 0
    ? { allowedOrigins }
    : undefined;
}

function normalizeAdminSseConfig(rawSse: unknown): AdminSseConfig | undefined {
  if (!isPlainObject(rawSse)) {
    return undefined;
  }

  const idleTimeoutMs = Number.isInteger(rawSse.idleTimeoutMs)
    ? rawSse.idleTimeoutMs as number
    : undefined;

  return idleTimeoutMs !== undefined
    ? { idleTimeoutMs }
    : undefined;
}

function shouldOmitEmptyAdminHttpConfig(rawHttp: unknown): boolean {
  if (!isPlainObject(rawHttp)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawHttp, ['bodyLimitBytes', 'cors', 'sse'])) {
    return false;
  }

  return rawHttp.bodyLimitBytes === undefined
    && shouldOmitEmptyAdminCorsConfig(rawHttp.cors)
    && shouldOmitEmptyAdminSseConfig(rawHttp.sse);
}

function shouldOmitEmptyAdminCorsConfig(rawCors: unknown): boolean {
  if (rawCors === undefined) {
    return true;
  }

  if (!isPlainObject(rawCors)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawCors, ['allowedOrigins'])) {
    return false;
  }

  const allowedOrigins = rawCors.allowedOrigins;
  return allowedOrigins === undefined
    || (Array.isArray(allowedOrigins) && allowedOrigins.length === 0);
}

function shouldOmitEmptyAdminSseConfig(rawSse: unknown): boolean {
  if (rawSse === undefined) {
    return true;
  }

  if (!isPlainObject(rawSse)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawSse, ['idleTimeoutMs'])) {
    return false;
  }

  return rawSse.idleTimeoutMs === undefined;
}

function normalizeAdminRateLimitConfig(rawRateLimit: unknown): AdminRateLimitConfig | undefined {
  const rateLimitRecord = isPlainObject(rawRateLimit) ? rawRateLimit : {};
  const global = normalizeAdminGlobalRateLimitConfig(rateLimitRecord.global);
  const authFailures = normalizeAdminAuthFailureRateLimitConfig(rateLimitRecord.authFailures);

  if (!global && !authFailures) {
    return undefined;
  }

  return {
    ...(global ? { global } : {}),
    ...(authFailures ? { authFailures } : {}),
  };
}

function shouldOmitEmptyAdminRateLimitConfig(rawRateLimit: unknown): boolean {
  if (!isPlainObject(rawRateLimit)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawRateLimit, ['global', 'authFailures'])) {
    return false;
  }

  return shouldOmitEmptyAdminRateLimitPolicy(rawRateLimit.global)
    && shouldOmitEmptyAdminRateLimitPolicy(rawRateLimit.authFailures);
}

function shouldOmitEmptyAdminRateLimitPolicy(rawPolicy: unknown): boolean {
  if (rawPolicy === undefined) {
    return true;
  }

  if (!isPlainObject(rawPolicy)) {
    return false;
  }

  if (!hasOnlyKnownKeys(rawPolicy, ['enabled', 'windowMs', 'maxRequests', 'maxFailures'])) {
    return false;
  }

  return rawPolicy.enabled === undefined
    && rawPolicy.windowMs === undefined
    && rawPolicy.maxRequests === undefined
    && rawPolicy.maxFailures === undefined;
}

function normalizeAdminGlobalRateLimitConfig(rawPolicy: unknown): AdminGlobalRateLimitConfig | undefined {
  if (!isPlainObject(rawPolicy)) {
    return undefined;
  }

  const normalized: AdminGlobalRateLimitConfig = {
    ...(typeof rawPolicy.enabled === 'boolean' ? { enabled: rawPolicy.enabled } : {}),
    ...(Number.isInteger(rawPolicy.windowMs) ? { windowMs: rawPolicy.windowMs as number } : {}),
    ...(Number.isInteger(rawPolicy.maxRequests) ? { maxRequests: rawPolicy.maxRequests as number } : {}),
  };

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

function normalizeAdminAuthFailureRateLimitConfig(rawPolicy: unknown): AdminAuthFailureRateLimitConfig | undefined {
  if (!isPlainObject(rawPolicy)) {
    return undefined;
  }

  const normalized: AdminAuthFailureRateLimitConfig = {
    ...(typeof rawPolicy.enabled === 'boolean' ? { enabled: rawPolicy.enabled } : {}),
    ...(Number.isInteger(rawPolicy.windowMs) ? { windowMs: rawPolicy.windowMs as number } : {}),
    ...(Number.isInteger(rawPolicy.maxFailures) ? { maxFailures: rawPolicy.maxFailures as number } : {}),
  };

  return Object.keys(normalized).length > 0 ? normalized : undefined;
}

function normalizeAdminApiKeys(rawApiKeys: unknown, env: Record<string, string>): AdminApiKeyConfig[] {
  const apiKeys: AdminApiKeyConfig[] = [];

  if (Array.isArray(rawApiKeys)) {
    for (const entry of rawApiKeys) {
      if (!isPlainObject(entry)) {
        continue;
      }

      const rawRole = typeof entry.role === 'string' ? entry.role.trim() : '';
      apiKeys.push(mergeNormalizedObject(entry, {
        name: typeof entry.name === 'string' ? entry.name.trim() : '',
        ...(entry.role === undefined
          ? { role: 'admin' as AdminAuthRole }
          : rawRole.length > 0
            ? { role: rawRole as AdminAuthRole }
            : {}),
        ...(typeof entry.value === 'string' ? { value: entry.value } : {}),
        ...(typeof entry.valueEnv === 'string' ? { valueEnv: entry.valueEnv.trim() } : {}),
        ...(typeof entry.valueFile === 'string' ? { valueFile: entry.valueFile.trim() } : {}),
      }) as unknown as AdminApiKeyConfig);
    }
  }

  const envAdminApiKey = env.AETHEROS_ADMIN_API_KEY;
  if (typeof envAdminApiKey === 'string' && envAdminApiKey.trim().length > 0) {
    const envKeyName = 'env:AETHEROS_ADMIN_API_KEY';
    const existingEntry = apiKeys.find((entry) => entry.name === envKeyName || entry.valueEnv === 'AETHEROS_ADMIN_API_KEY');
    if (!existingEntry) {
      apiKeys.push({
        name: envKeyName,
        role: 'admin',
        valueEnv: 'AETHEROS_ADMIN_API_KEY',
      });
    }
  }

  return apiKeys;
}

function normalizeAdminMtlsConfig(rawMtls: unknown): AdminMtlsConfig | undefined {
  if (!isPlainObject(rawMtls)) {
    return undefined;
  }

  const normalized: Record<string, string> = {};
  for (const key of [
    'ca',
    'caEnv',
    'caFile',
    'cert',
    'certEnv',
    'certFile',
    'key',
    'keyEnv',
    'keyFile',
    'passphrase',
    'passphraseEnv',
    'passphraseFile',
  ]) {
    const value = rawMtls[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      normalized[key] = value;
    }
  }

  return Object.keys(normalized).length > 0 ? normalized as AdminMtlsConfig : undefined;
}

function applyPluginEnvOverrides(
  plugins: PluginsConfig,
  env: Record<string, string>,
): void {
  const prefix = 'AETHEROS_PLUGIN_';

  for (const [key, value] of Object.entries(env)) {
    if (!key.startsWith(prefix)) {
      continue;
    }

    const rest = key.slice(prefix.length).toLowerCase();
    const parts = rest.split('_').filter(Boolean);
    if (parts.length < 2) {
      continue;
    }

    const pluginName = parts[0];
    if (pluginName !== 'logging') {
      continue;
    }

    const field = parts
      .slice(1)
      .map((part, index) => (index === 0 ? part : `${part[0].toUpperCase()}${part.slice(1)}`))
      .join('');

    const entry: PluginEntry = plugins.logging ?? {
      enabled: true,
      priority: 90,
      config: {},
    };

    entry.config[field] = parseEnvValue(value);
    plugins.logging = entry;
  }
}
