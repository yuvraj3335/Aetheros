import fs from 'node:fs';
import yaml from 'js-yaml';
import type {
  AdminAuthFailureRateLimitConfig,
  AdminConfig,
  AdminApiKeyConfig,
  AdminAuthConfig,
  AdminAuthRole,
  AdminCorsConfig,
  AdminGlobalRateLimitConfig,
  AdminHttpConfig,
  AdminMtlsConfig,
  AdminRateLimitConfig,
  PlugCoreConfig,
  PluginEntry,
  PluginsConfig,
  ProxyConfig,
  ServerConfig,
} from './schema.js';
import {
  DEFAULT_ADMIN,
  DEFAULT_PROXY,
  DEFAULT_SERVER,
} from './schema.js';

const ALLOWED_ENV_OVERRIDES = {
  server: new Set(['port', 'host', 'trustProxy', 'bufferRequestBody', 'maxRequestBodyBytes']),
  proxy: new Set(['target', 'timeout', 'changeOrigin', 'xfwd']),
  admin: new Set(['port', 'host', 'enabled']),
} as const;
const ENV_BOOTSTRAP_WARNING_CODE = 'PLUGCORE_ENV_BOOTSTRAP';

type LoggingOutputRecord = Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function trimEnvValue(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

export function loadConfigFile(filePath: string): Record<string, unknown> {
  const content = fs.readFileSync(filePath, 'utf-8');
  if (content.trim() === '') {
    return {};
  }

  const parsed = yaml.load(content);
  if (parsed === undefined) {
    return {};
  }

  if (!isPlainObject(parsed)) {
    throw new Error('Configuration root must be a YAML mapping/object');
  }

  return parsed;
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
    if (!key.startsWith('PLUGCORE_')) {
      continue;
    }

    const parts = key
      .slice('PLUGCORE_'.length)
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
  return resolveEnvValue(env, ['PLUGCORE_TARGET', 'PLUGCORE_PROXY_TARGET']);
}

function resolveDatadogEnvUrl(env: Record<string, string>): string {
  const explicitUrl = resolveEnvValue(env, ['PLUGCORE_DATADOG_URL', 'PLUGCORE_DD_URL']);
  if (explicitUrl) {
    return explicitUrl;
  }

  const site = resolveEnvValue(env, ['PLUGCORE_DD_SITE', 'DD_SITE']) ?? 'datadoghq.com';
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

  const datadogApiKeyEnv = resolveEnvName(env, ['PLUGCORE_DD_API_KEY', 'PLUGCORE_DATADOG_API_KEY', 'DD_API_KEY']);
  if (datadogApiKeyEnv) {
    http.push({
      id: 'datadog-main',
      profile: 'datadog',
      url: resolveDatadogEnvUrl(env),
      compression: 'gzip',
      datadog: {
        apiKeyEnv: datadogApiKeyEnv,
        source: 'plugcore',
      },
      routing: {
        channels: ['http'],
        events: ['http.response', 'http.error'],
        outcomes: ['success', 'failure'],
      },
    });
  }

  const splunkUrl = resolveEnvValue(env, ['PLUGCORE_SPLUNK_URL', 'PLUGCORE_SPLUNK_HEC_URL', 'SPLUNK_HEC_URL']);
  const splunkTokenEnv = resolveEnvName(env, ['PLUGCORE_SPLUNK_HEC_TOKEN', 'SPLUNK_HEC_TOKEN']);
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
      'Skipping Splunk env bootstrap output because both PLUGCORE_SPLUNK_URL (or SPLUNK_HEC_URL) and SPLUNK_HEC_TOKEN are required.',
    );
  }

  const elasticUrl = resolveEnvValue(env, ['PLUGCORE_ELASTIC_URL', 'ELASTIC_URL']);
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

    const elasticUsernameEnv = resolveEnvName(env, ['PLUGCORE_ELASTIC_USERNAME', 'ELASTIC_USERNAME']);
    const elasticPasswordEnv = resolveEnvName(env, ['PLUGCORE_ELASTIC_PASSWORD', 'ELASTIC_PASSWORD']);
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

  const lokiUrl = resolveEnvValue(env, ['PLUGCORE_LOKI_URL', 'LOKI_URL']);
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

  const otlpUrl = resolveEnvValue(env, ['PLUGCORE_OTLP_URL', 'OTLP_URL']);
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

    const otlpTokenEnv = resolveEnvName(env, ['PLUGCORE_OTLP_TOKEN', 'OTLP_TOKEN']);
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
  const preset = trimEnvValue(env.PLUGCORE_PRESET);
  const schemaProfile = trimEnvValue(env.PLUGCORE_SCHEMA_PROFILE);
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

export function loadConfig(filePath?: string): PlugCoreConfig {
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
    ? trimEnvValue(env.PLUGCORE_PROXY_TARGET)
    : resolveEnvTarget(env);
  const proxy: ProxyConfig = {
    ...DEFAULT_PROXY,
    ...rawProxy,
    target: envTarget ?? rawProxy.target ?? 'http://localhost:8080',
  };

  const admin = normalizeAdminConfig(raw.admin, env);

  const plugins = normalizePlugins(raw.plugins);
  const rules = (raw.rules ?? []) as PlugCoreConfig['rules'];

  applyPluginEnvOverrides(plugins, env);
  if (!filePath) {
    applyEnvironmentLoggingBootstrap(plugins, env);
  }

  return { server, proxy, admin, plugins, rules };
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
      `Ignoring unsupported plugin configuration entries: ${unsupportedPluginKeys.join(', ')}. PlugCore currently supports only the logging plugin.`,
      {
        code: 'PLUGCORE_UNSUPPORTED_PLUGIN_CONFIG',
      },
    );
  }

  const loggingEntry = rawPlugins.logging;
  if (!isPlainObject(loggingEntry)) {
    return {};
  }

  return {
    logging: {
      enabled: typeof loggingEntry.enabled === 'boolean' ? loggingEntry.enabled : true,
      priority: Number.isInteger(loggingEntry.priority) ? loggingEntry.priority as number : 90,
      config: isPlainObject(loggingEntry.config) ? { ...loggingEntry.config } : {},
    },
  };
}

function normalizeAdminConfig(rawAdmin: unknown, env: Record<string, string>): AdminConfig {
  const adminRecord = isPlainObject(rawAdmin) ? rawAdmin : {};
  const auth = normalizeAdminAuthConfig(adminRecord.auth, env);
  const http = normalizeAdminHttpConfig(adminRecord.http);
  const rateLimit = normalizeAdminRateLimitConfig(adminRecord.rateLimit);
  const normalizedAdmin: AdminConfig = {
    ...DEFAULT_ADMIN,
    ...(adminRecord as Partial<AdminConfig>),
  };

  if (auth) {
    normalizedAdmin.auth = auth;
  } else if (shouldOmitEmptyAdminAuthConfig(adminRecord.auth)) {
    delete normalizedAdmin.auth;
  }

  if (http) {
    normalizedAdmin.http = http;
  } else if (shouldOmitEmptyAdminHttpConfig(adminRecord.http)) {
    delete normalizedAdmin.http;
  }

  if (rateLimit) {
    normalizedAdmin.rateLimit = rateLimit;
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
  if (!isPlainObject(rawAuth)) {
    return false;
  }

  const apiKeys = rawAuth.apiKeys;
  return (apiKeys === undefined || (Array.isArray(apiKeys) && apiKeys.length === 0))
    && rawAuth.requireAuthForReads !== true
    && rawAuth.mtls === undefined;
}

function normalizeAdminHttpConfig(rawHttp: unknown): AdminHttpConfig | undefined {
  if (!isPlainObject(rawHttp)) {
    return undefined;
  }

  const bodyLimitBytes = Number.isInteger(rawHttp.bodyLimitBytes)
    ? rawHttp.bodyLimitBytes as number
    : undefined;
  const cors = normalizeAdminCorsConfig(rawHttp.cors);

  if (bodyLimitBytes === undefined && !cors) {
    return undefined;
  }

  return {
    ...(bodyLimitBytes !== undefined ? { bodyLimitBytes } : {}),
    ...(cors ? { cors } : {}),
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

function shouldOmitEmptyAdminHttpConfig(rawHttp: unknown): boolean {
  if (!isPlainObject(rawHttp)) {
    return false;
  }

  return rawHttp.bodyLimitBytes === undefined
    && shouldOmitEmptyAdminCorsConfig(rawHttp.cors);
}

function shouldOmitEmptyAdminCorsConfig(rawCors: unknown): boolean {
  if (rawCors === undefined) {
    return true;
  }

  if (!isPlainObject(rawCors)) {
    return false;
  }

  const allowedOrigins = rawCors.allowedOrigins;
  return allowedOrigins === undefined
    || (Array.isArray(allowedOrigins) && allowedOrigins.length === 0);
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
      apiKeys.push({
        name: typeof entry.name === 'string' ? entry.name.trim() : '',
        role: rawRole.length > 0 ? rawRole as AdminAuthRole : 'admin',
        ...(typeof entry.value === 'string' ? { value: entry.value } : {}),
        ...(typeof entry.valueEnv === 'string' ? { valueEnv: entry.valueEnv.trim() } : {}),
        ...(typeof entry.valueFile === 'string' ? { valueFile: entry.valueFile.trim() } : {}),
      });
    }
  }

  const envAdminApiKey = env.PLUGCORE_ADMIN_API_KEY;
  if (typeof envAdminApiKey === 'string' && envAdminApiKey.trim().length > 0) {
    const envKeyName = 'env:PLUGCORE_ADMIN_API_KEY';
    const existingEntry = apiKeys.find((entry) => entry.name === envKeyName || entry.valueEnv === 'PLUGCORE_ADMIN_API_KEY');
    if (!existingEntry) {
      apiKeys.push({
        name: envKeyName,
        role: 'admin',
        valueEnv: 'PLUGCORE_ADMIN_API_KEY',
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
  const prefix = 'PLUGCORE_PLUGIN_';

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
