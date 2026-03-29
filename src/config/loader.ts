import fs from 'node:fs';
import yaml from 'js-yaml';
import type {
  AdminConfig,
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
  admin: new Set(['port', 'enabled']),
} as const;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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
    if (key.startsWith('PLUGCORE_') && value !== undefined) {
      overrides[key] = value;
    }
  }
  return overrides;
}

function applyEnvOverrides(config: Record<string, unknown>, env: Record<string, string>): void {
  for (const [key, value] of Object.entries(env)) {
    const parts = key
      .replace('PLUGCORE_', '')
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
  const proxy: ProxyConfig = {
    target: rawProxy.target ?? 'http://localhost:8080',
    ...DEFAULT_PROXY,
    ...rawProxy,
  };

  const admin: AdminConfig = {
    ...DEFAULT_ADMIN,
    ...(raw.admin as Partial<AdminConfig> | undefined),
  };

  const plugins = normalizePlugins(raw.plugins);
  const rules = (raw.rules ?? []) as PlugCoreConfig['rules'];

  applyPluginEnvOverrides(plugins, env);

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
