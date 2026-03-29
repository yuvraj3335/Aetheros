import { Ajv } from 'ajv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeLoggingConfig, validateLoggingConfig } from '../plugins/logging.plugin.js';
import { validateRuleDeliveryIntent } from '../plugins/logging/rule-delivery-intent.js';
import { compilePathMatcher } from '../rules/matchers.js';
import ipaddr from 'ipaddr.js';

export interface ValidationError {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

let ajvInstance: Ajv | null = null;

const BUILTIN_PLUGIN_SCHEMAS = {
  logging: 'plugcore-plugin-logging',
} as const;

function getSchemaDir(): string {
  const currentDir = path.dirname(fileURLToPath(import.meta.url));
  return path.resolve(currentDir, '../../config/schema');
}

function loadSchema(schemaDir: string, relativePath: string): Record<string, unknown> {
  const fullPath = path.join(schemaDir, relativePath);
  return JSON.parse(fs.readFileSync(fullPath, 'utf-8'));
}

function getAjv(): Ajv {
  if (ajvInstance) {
    return ajvInstance;
  }

  const schemaDir = getSchemaDir();

  ajvInstance = new Ajv({ allErrors: true, strict: false });
  ajvInstance.addSchema(loadSchema(schemaDir, 'plugins/logging.schema.json'));
  ajvInstance.addSchema(loadSchema(schemaDir, 'config.schema.json'), 'plugcore-config');

  return ajvInstance;
}

function formatValidationErrors(
  errors: Array<{ instancePath: string; message?: string; params?: Record<string, unknown> }> | null | undefined = [],
): ValidationError[] {
  return (errors ?? []).map((err) => ({
    path: err.instancePath || '/',
    message: `${err.message ?? 'Unknown validation error'}${err.params ? ` (${JSON.stringify(err.params)})` : ''}`,
  }));
}

function validateProxyTarget(target: unknown): ValidationError[] {
  if (typeof target !== 'string') {
    return [];
  }

  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return [{ path: '/proxy/target', message: 'must be a valid absolute URL' }];
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return [{ path: '/proxy/target', message: 'must use http:// or https://' }];
  }

  return [];
}

export function validateConfig(config: unknown): ValidationResult {
  const ajv = getAjv();
  const validate = ajv.getSchema('plugcore-config');

  if (!validate) {
    return {
      valid: false,
      errors: [{ path: '', message: 'Config schema not found' }],
    };
  }

  const valid = validate(config) as boolean;
  if (!valid) {
    return { valid: false, errors: formatValidationErrors(validate.errors) };
  }

  const targetErrors = validateProxyTarget(
    config && typeof config === 'object' && 'proxy' in config
      ? (config as { proxy?: { target?: unknown } }).proxy?.target
      : undefined,
  );

  if (targetErrors.length > 0) {
    return { valid: false, errors: targetErrors };
  }

  const pluginErrors = validateConfiguredPluginEntries(config);
  if (pluginErrors.length > 0) {
    return { valid: false, errors: pluginErrors };
  }

  const ruleErrors = validateRulePluginConfigs(config);
  if (ruleErrors.length > 0) {
    return { valid: false, errors: ruleErrors };
  }

  const matcherErrors = validateRuleMatchers(config);
  if (matcherErrors.length > 0) {
    return { valid: false, errors: matcherErrors };
  }

  return { valid: true, errors: [] };
}

export function validatePluginConfig(pluginName: string, config: unknown): ValidationResult {
  const schemaId = BUILTIN_PLUGIN_SCHEMAS[pluginName as keyof typeof BUILTIN_PLUGIN_SCHEMAS];
  if (!schemaId) {
    return { valid: true, errors: [] };
  }

  const ajv = getAjv();
  const validate = ajv.getSchema(schemaId);

  if (!validate) {
    return {
      valid: false,
      errors: [{ path: '', message: `Schema not found for plugin "${pluginName}"` }],
    };
  }

  const valid = validate({ config }) as boolean;
  if (valid) {
    const runtimeErrors = validatePluginRuntimeConfig(pluginName, config);
    if (runtimeErrors.length > 0) {
      return { valid: false, errors: runtimeErrors };
    }

    return { valid: true, errors: [] };
  }

  return { valid: false, errors: formatValidationErrors(validate.errors) };
}

export function validateRules(rules: unknown, loggingBaseConfig: unknown = {}): ValidationResult {
  const validation = validateConfig({
    proxy: { target: 'http://localhost:8080' },
    plugins: {
      logging: {
        enabled: true,
        priority: 90,
        config: loggingBaseConfig,
      },
    },
    rules,
  });

  if (validation.valid) {
    return validation;
  }

  const errors = validation.errors.filter((error) => error.path === '/rules' || error.path.startsWith('/rules/'));
  if (errors.length > 0) {
    return { valid: false, errors };
  }

  const baseConfigValidation = validatePluginConfig('logging', loggingBaseConfig);
  if (!baseConfigValidation.valid) {
    const details = baseConfigValidation.errors
      .map((error) => error.message)
      .filter((message) => message.trim().length > 0)
      .join('; ');

    return {
      valid: false,
      errors: [{
        path: '/rules',
        message: details.length > 0
          ? `Cannot validate rules because the current logging defaults are invalid: ${details}`
          : 'Cannot validate rules because the current logging defaults are invalid',
      }],
    };
  }

  return {
    valid: false,
    errors: [{
      path: '/rules',
      message: 'Cannot validate rules because the current configuration is invalid',
    }],
  };
}

export function resetValidator(): void {
  ajvInstance = null;
}

function validatePluginRuntimeConfig(pluginName: string, config: unknown): ValidationError[] {
  if (pluginName !== 'logging') {
    return [];
  }

  try {
    validateLoggingConfig(config as Record<string, unknown>);
    return [];
  } catch (error) {
    return [{
      path: '/config',
      message: error instanceof Error ? error.message : String(error),
    }];
  }
}

function prefixValidationErrors(prefix: string, errors: ValidationError[]): ValidationError[] {
  return errors.map((error) => ({
    path: `${prefix}${error.path === '/' ? '' : error.path}`,
    message: error.message,
  }));
}

function validateConfiguredPluginEntries(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const loggingConfig = (config as {
    plugins?: {
      logging?: {
        config?: unknown;
      };
    };
  }).plugins?.logging?.config;

  if (loggingConfig === undefined) {
    return [];
  }

  const validation = validatePluginConfig('logging', loggingConfig);
  return validation.valid ? [] : prefixValidationErrors('/plugins/logging', validation.errors);
}

function validateRulePluginConfigs(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const rules = (config as { rules?: unknown[] }).rules;
  const loggingBaseConfig = (config as {
    plugins?: {
      logging?: {
        config?: unknown;
      };
    };
  }).plugins?.logging?.config;
  if (!Array.isArray(rules)) {
    return [];
  }

  const errors: ValidationError[] = [];

  for (const [index, rule] of rules.entries()) {
    if (!rule || typeof rule !== 'object') {
      continue;
    }

    const pluginName = (rule as { plugin?: unknown }).plugin;
    const ruleConfig = (rule as { config?: unknown }).config;
    if (pluginName !== 'logging' || ruleConfig === undefined) {
      if (pluginName === 'logging') {
        errors.push(...validateRuleDeliveryIntent(
          rule as import('./schema.js').RuleConfig,
          (loggingBaseConfig ?? {}) as Record<string, unknown>,
          `/rules/${index}/delivery`,
        ));
      }
      continue;
    }

    errors.push(...validateRuleDeliveryIntent(
      rule as import('./schema.js').RuleConfig,
      (loggingBaseConfig ?? {}) as Record<string, unknown>,
      `/rules/${index}/delivery`,
    ));

    const mergedLoggingConfig = mergeLoggingConfig(
      (loggingBaseConfig ?? {}) as Record<string, unknown>,
      ruleConfig as Record<string, unknown>,
    );
    const validation = validatePluginConfig('logging', mergedLoggingConfig);
    if (!validation.valid) {
      errors.push(...prefixValidationErrors(`/rules/${index}`, validation.errors));
    }
  }

  return errors;
}

function validateRuleMatchers(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const rules = (config as { rules?: unknown[] }).rules;
  if (!Array.isArray(rules)) {
    return [];
  }

  const errors: ValidationError[] = [];

  for (const [index, rule] of rules.entries()) {
    if (!rule || typeof rule !== 'object') {
      continue;
    }

    const match = (rule as { match?: unknown }).match;
    if (!match || typeof match !== 'object') {
      continue;
    }

    const pathValue = (match as { path?: unknown }).path;
    errors.push(...validateRulePathMatchers(pathValue, `/rules/${index}/match/path`));

    const clientIpValue = (match as { clientIp?: unknown }).clientIp;
    errors.push(...validateRuleClientIps(clientIpValue, `/rules/${index}/match/clientIp`));
  }

  return errors;
}

function validateRulePathMatchers(pathValue: unknown, basePath: string): ValidationError[] {
  const patterns = Array.isArray(pathValue)
    ? pathValue
    : pathValue !== undefined ? [pathValue] : [];

  const errors: ValidationError[] = [];

  for (const [index, pattern] of patterns.entries()) {
    if (typeof pattern !== 'string') {
      continue;
    }

    try {
      compilePathMatcher(pattern);
    } catch (error) {
      errors.push({
        path: Array.isArray(pathValue) ? `${basePath}/${index}` : basePath,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return errors;
}

function validateRuleClientIps(clientIpValue: unknown, basePath: string): ValidationError[] {
  const values = Array.isArray(clientIpValue)
    ? clientIpValue
    : clientIpValue !== undefined ? [clientIpValue] : [];

  const errors: ValidationError[] = [];

  for (const [index, candidate] of values.entries()) {
    if (typeof candidate !== 'string') {
      continue;
    }

    if (ipaddr.isValid(candidate) || ipaddr.isValidCIDR(candidate)) {
      continue;
    }

    errors.push({
      path: Array.isArray(clientIpValue) ? `${basePath}/${index}` : basePath,
      message: 'must be a valid IP address or CIDR range',
    });
  }

  return errors;
}
