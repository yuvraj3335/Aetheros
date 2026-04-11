import { Ajv } from 'ajv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  inspectRequestScopedLoggingConfigOverride,
  mergeLoggingConfig,
  normalizeConfig,
  sanitizeRequestScopedLoggingConfigOverride,
  validateLoggingConfig,
} from '../plugins/logging.plugin.js';
import {
  findRequestScopedRuntimeTopologyDifferences,
  formatRequestScopedRuntimeTopologyError,
} from '../plugins/logging/channel-runtime.js';
import { validateRuleDeliveryIntent } from '../plugins/logging/rule-delivery-intent.js';
import { resolveConfiguredSecretMaterial } from '../plugins/logging/transport-security.js';
import { compilePathMatcher } from '../rules/matchers.js';
import { parseValidatedTargetUrl, TargetUrlValidationError } from '../utils/target-url-validation.js';
import ipaddr from 'ipaddr.js';
import {
  DEFAULT_MAX_RULES,
  MIN_ADMIN_API_KEY_LENGTH,
  type AdminAuditSiemFacility,
  type AdminMtlsConfig,
} from './schema.js';

export interface ValidationError {
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  errors: ValidationError[];
}

export interface ValidationOptions {
  resolveSecretReferences?: boolean;
  maxRules?: number;
}

let ajvInstance: Ajv | null = null;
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

const BUILTIN_PLUGIN_SCHEMAS = {
  logging: 'aetheros-plugin-logging',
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
  ajvInstance.addSchema(loadSchema(schemaDir, 'config.schema.json'), 'aetheros-config');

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

  try {
    parseValidatedTargetUrl(target, { allowInternalTargets: true });
  } catch (error) {
    if (!(error instanceof TargetUrlValidationError)) {
      throw error;
    }

    switch (error.code) {
      case 'invalid-url':
        return [{ path: '/proxy/target', message: 'must be a valid absolute URL' }];
      case 'unsupported-protocol':
        return [{ path: '/proxy/target', message: 'must use http:// or https://' }];
      case 'credentials-not-allowed':
        return [{ path: '/proxy/target', message: 'must not include username/password credentials in the URL' }];
      case 'internal-target':
        return [];
    }
  }

  return [];
}

function resolveConfiguredMaxRules(value: unknown): number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0
    ? value
    : DEFAULT_MAX_RULES;
}

function getConfiguredMaxRules(config: unknown, fallback?: number): number {
  if (!config || typeof config !== 'object') {
    return resolveConfiguredMaxRules(fallback);
  }

  return resolveConfiguredMaxRules(
    (config as {
      server?: {
        maxRules?: unknown;
      };
    }).server?.maxRules ?? fallback,
  );
}

function validateRuleCount(rules: unknown, maxRules: number): ValidationError[] {
  if (!Array.isArray(rules) || rules.length <= maxRules) {
    return [];
  }

  return [{
    path: '/rules',
    message: `must contain no more than ${maxRules} ${maxRules === 1 ? 'rule' : 'rules'}`,
  }];
}

interface ValidatedSecretSelection {
  configured: boolean;
  ready: boolean;
  source?: 'inline' | 'env' | 'file';
  value?: string;
}

function validateSecretSelection(
  selection: {
    inline?: string;
    env?: string;
    file?: string;
  },
  label: string,
  field: string,
  options: ValidationOptions = {},
): ValidatedSecretSelection {
  if (options.resolveSecretReferences !== false) {
    const resolved = resolveConfiguredSecretMaterial(selection, label, field, true);
    return {
      configured: resolved.configured,
      ready: resolved.ready,
      ...(resolved.source === 'inline' || resolved.source?.startsWith('env:') || resolved.source?.startsWith('file:')
        ? {
          source: resolved.source === 'inline'
            ? 'inline'
            : resolved.source.startsWith('env:')
              ? 'env'
              : 'file',
        }
        : {}),
      ...(typeof resolved.value === 'string' ? { value: resolved.value } : {}),
    };
  }

  const inlineConfigured = typeof selection.inline === 'string' && selection.inline.trim().length > 0;
  const envConfigured = typeof selection.env === 'string' && selection.env.trim().length > 0;
  const fileConfigured = typeof selection.file === 'string' && selection.file.trim().length > 0;
  const configuredCount = [inlineConfigured, envConfigured, fileConfigured].filter(Boolean).length;

  if (configuredCount > 1) {
    throw new Error(`${label}, ${label}Env, and ${label}File are mutually exclusive`);
  }

  if (inlineConfigured) {
    return {
      configured: true,
      ready: true,
      source: 'inline',
      value: selection.inline,
    };
  }

  return {
    configured: configuredCount === 1,
    ready: !envConfigured && !fileConfigured,
    ...(envConfigured ? { source: 'env' as const } : {}),
    ...(fileConfigured ? { source: 'file' as const } : {}),
  };
}

function validateAdminApiKeyLength(
  apiKey: ValidatedSecretSelection,
  path: string,
): ValidationError[] {
  if (!apiKey.configured || !apiKey.ready || typeof apiKey.value !== 'string') {
    return [];
  }

  if (apiKey.source === 'inline') {
    return [];
  }

  if (apiKey.value.length >= MIN_ADMIN_API_KEY_LENGTH) {
    return [];
  }

  return [{
    path,
    message: `must resolve to an API key that is at least ${MIN_ADMIN_API_KEY_LENGTH} characters long`,
  }];
}

export function validateConfig(config: unknown, options: ValidationOptions = {}): ValidationResult {
  const ajv = getAjv();
  const validate = ajv.getSchema('aetheros-config');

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

  const ruleCountErrors = validateRuleCount(
    config && typeof config === 'object' ? (config as { rules?: unknown }).rules : undefined,
    getConfiguredMaxRules(config, options.maxRules),
  );
  if (ruleCountErrors.length > 0) {
    return { valid: false, errors: ruleCountErrors };
  }

  const adminAuthErrors = validateAdminAuthConfig(config, options);
  if (adminAuthErrors.length > 0) {
    return { valid: false, errors: adminAuthErrors };
  }

  const adminKeysErrors = validateAdminKeysConfig(config);
  if (adminKeysErrors.length > 0) {
    return { valid: false, errors: adminKeysErrors };
  }

  const adminHubErrors = validateAdminHubConfig(config);
  if (adminHubErrors.length > 0) {
    return { valid: false, errors: adminHubErrors };
  }

  const adminAuditErrors = validateAdminAuditConfig(config);
  if (adminAuditErrors.length > 0) {
    return { valid: false, errors: adminAuditErrors };
  }

  const adminOidcErrors = validateAdminOidcConfig(config);
  if (adminOidcErrors.length > 0) {
    return { valid: false, errors: adminOidcErrors };
  }

  const adminHttpErrors = validateAdminHttpConfig(config);
  if (adminHttpErrors.length > 0) {
    return { valid: false, errors: adminHttpErrors };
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

export function validateRules(
  rules: unknown,
  loggingBaseConfig: unknown = {},
  options: ValidationOptions = {},
): ValidationResult {
  const ruleCountErrors = validateRuleCount(rules, resolveConfiguredMaxRules(options.maxRules));
  if (ruleCountErrors.length > 0) {
    return { valid: false, errors: ruleCountErrors };
  }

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

    const sanitizedRuleConfig = sanitizeRequestScopedLoggingConfigOverride(
      ruleConfig as Record<string, unknown>,
    );
    errors.push(...inspectRequestScopedLoggingConfigOverride(
      ruleConfig as Record<string, unknown>,
      `/rules/${index}/config`,
    ));

    const mergedLoggingConfig = mergeLoggingConfig(
      (loggingBaseConfig ?? {}) as Record<string, unknown>,
      sanitizedRuleConfig.sanitized ?? {},
    );
    const validation = validatePluginConfig('logging', mergedLoggingConfig);
    if (!validation.valid) {
      errors.push(...prefixValidationErrors(`/rules/${index}`, validation.errors));
      continue;
    }

    const runtimeDifferences = findRequestScopedRuntimeTopologyDifferences(
      normalizeConfig((loggingBaseConfig ?? {}) as Record<string, unknown>),
      normalizeConfig(mergedLoggingConfig as Record<string, unknown>),
    );
    if (runtimeDifferences.length > 0) {
      errors.push({
        path: `/rules/${index}/config`,
        message: formatRequestScopedRuntimeTopologyError(runtimeDifferences),
      });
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

function validateAdminAuthConfig(config: unknown, options: ValidationOptions = {}): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const adminConfig = (config as {
    admin?: {
      enabled?: unknown;
      auth?: {
        apiKeys?: unknown;
        requireAuthForReads?: unknown;
        mtls?: unknown;
      };
      oidc?: unknown;
    };
  }).admin;

  if (adminConfig?.enabled === false) {
    return [];
  }

  const adminAuth = adminConfig?.auth;

  if (!adminAuth || typeof adminAuth !== 'object' || Array.isArray(adminAuth)) {
    return [];
  }

  const errors: ValidationError[] = [];
  const authRecord = adminAuth as {
    apiKeys?: unknown;
    requireAuthForReads?: unknown;
    mtls?: unknown;
  };
  const apiKeys = Array.isArray(authRecord.apiKeys) ? authRecord.apiKeys : [];
  const seenNames = new Set<string>();

  for (const [index, candidate] of apiKeys.entries()) {
    if (!candidate || typeof candidate !== 'object' || Array.isArray(candidate)) {
      continue;
    }

    const keyRecord = candidate as {
      name?: unknown;
      value?: unknown;
      valueEnv?: unknown;
      valueFile?: unknown;
    };
    const basePath = `/admin/auth/apiKeys/${index}`;
    const name = typeof keyRecord.name === 'string' ? keyRecord.name.trim() : '';

    if (!name) {
      errors.push({
        path: `${basePath}/name`,
        message: 'must be a non-empty string',
      });
    } else if (seenNames.has(name)) {
      errors.push({
        path: `${basePath}/name`,
        message: `duplicate admin API key name "${name}"`,
      });
    } else {
      seenNames.add(name);
    }

    try {
      const selection = validateSecretSelection(
        {
          inline: typeof keyRecord.value === 'string' ? keyRecord.value : undefined,
          env: typeof keyRecord.valueEnv === 'string' ? keyRecord.valueEnv : undefined,
          file: typeof keyRecord.valueFile === 'string' ? keyRecord.valueFile : undefined,
        },
        `admin.auth.apiKeys[${index}].value`,
        'value',
        options,
      );

      if (!selection.configured) {
        errors.push({
          path: basePath,
          message: 'must configure exactly one of value, valueEnv, or valueFile',
        });
      } else {
        errors.push(...validateAdminApiKeyLength(selection, `${basePath}/value`));
      }
    } catch (error) {
      errors.push({
        path: basePath,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  const hasApiKeys = apiKeys.length > 0;
  const hasMtls = authRecord.mtls !== undefined;
  const hasOidc = adminConfig?.oidc !== undefined;
  if (hasMtls) {
    errors.push(...validateAdminMtlsConfig(authRecord.mtls as AdminMtlsConfig, '/admin/auth/mtls', options));
  }

  if (authRecord.requireAuthForReads === true && !hasApiKeys && !hasMtls && !hasOidc) {
    errors.push({
      path: '/admin/auth/requireAuthForReads',
      message: 'cannot be enabled unless admin authentication is configured',
    });
  }

  return errors;
}

function validateAdminAuditConfig(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const adminConfig = (config as {
    admin?: {
      enabled?: unknown;
      auditHmacSecret?: unknown;
      audit?: {
        filePath?: unknown;
        maxSizeBytes?: unknown;
        siem?: {
          type?: unknown;
          url?: unknown;
          authHeader?: unknown;
          facility?: unknown;
        };
      };
    };
  }).admin;

  if (adminConfig?.enabled === false) {
    return [];
  }

  const auditConfig = adminConfig?.audit;
  const hasAuditSettings = auditConfig !== undefined
    && typeof auditConfig === 'object'
    && auditConfig !== null
    && !Array.isArray(auditConfig)
    && (
      (auditConfig as { filePath?: unknown }).filePath !== undefined
      || (auditConfig as { maxSizeBytes?: unknown }).maxSizeBytes !== undefined
      || (auditConfig as { siem?: unknown }).siem !== undefined
    );
  const hmacSecret = typeof adminConfig?.auditHmacSecret === 'string'
    ? adminConfig.auditHmacSecret.trim()
    : '';
  const errors: ValidationError[] = [];

  if (hasAuditSettings && !hmacSecret) {
    errors.push({
      path: '/admin/auditHmacSecret',
      message: 'must be a non-empty string when admin.audit is configured',
    });
  } else if (adminConfig?.auditHmacSecret !== undefined && !hmacSecret) {
    errors.push({
      path: '/admin/auditHmacSecret',
      message: 'must be a non-empty string',
    });
  }

  if (!auditConfig || typeof auditConfig !== 'object' || Array.isArray(auditConfig)) {
    return errors;
  }

  if (auditConfig.filePath !== undefined && !isNonEmptyString(auditConfig.filePath)) {
    errors.push({
      path: '/admin/audit/filePath',
      message: 'must be a non-empty string',
    });
  }

  if (auditConfig.maxSizeBytes !== undefined) {
    if (!Number.isInteger(auditConfig.maxSizeBytes) || (auditConfig.maxSizeBytes as number) < 1) {
      errors.push({
        path: '/admin/audit/maxSizeBytes',
        message: 'must be an integer greater than or equal to 1',
      });
    }

    if (auditConfig.filePath === undefined) {
      errors.push({
        path: '/admin/audit/maxSizeBytes',
        message: 'requires admin.audit.filePath to be configured',
      });
    }
  }

  if (auditConfig.siem !== undefined) {
    errors.push(...validateAdminAuditSiemConfig(auditConfig.siem));
  }

  return errors;
}

function validateAdminAuditSiemConfig(rawSiem: unknown): ValidationError[] {
  if (!rawSiem || typeof rawSiem !== 'object' || Array.isArray(rawSiem)) {
    return [{
      path: '/admin/audit/siem',
      message: 'must be an object',
    }];
  }

  const siemConfig = rawSiem as {
    type?: unknown;
    url?: unknown;
    authHeader?: unknown;
    facility?: unknown;
  };
  const errors: ValidationError[] = [];

  if (siemConfig.type !== 'webhook' && siemConfig.type !== 'syslog') {
    errors.push({
      path: '/admin/audit/siem/type',
      message: 'must be either "webhook" or "syslog"',
    });
  }

  if (!isNonEmptyString(siemConfig.url)) {
    errors.push({
      path: '/admin/audit/siem/url',
      message: 'must be a non-empty string',
    });
  } else {
    const urlError = validateAdminAuditSiemUrl(
      siemConfig.url,
      siemConfig.type === 'webhook' || siemConfig.type === 'syslog'
        ? siemConfig.type
        : undefined,
    );
    if (urlError) {
      errors.push(urlError);
    }
  }

  if (siemConfig.authHeader !== undefined && !isNonEmptyString(siemConfig.authHeader)) {
    errors.push({
      path: '/admin/audit/siem/authHeader',
      message: 'must be a non-empty string',
    });
  }

  if (siemConfig.type === 'syslog') {
    if (siemConfig.authHeader !== undefined) {
      errors.push({
        path: '/admin/audit/siem/authHeader',
        message: 'is supported only when admin.audit.siem.type is "webhook"',
      });
    }

    if (
      siemConfig.facility !== undefined
      && (typeof siemConfig.facility !== 'string' || !ADMIN_AUDIT_SIEM_FACILITIES.has(siemConfig.facility as AdminAuditSiemFacility))
    ) {
      errors.push({
        path: '/admin/audit/siem/facility',
        message: `must be one of: ${Array.from(ADMIN_AUDIT_SIEM_FACILITIES).join(', ')}`,
      });
    }
  } else if (siemConfig.type === 'webhook') {
    if (siemConfig.facility !== undefined) {
      errors.push({
        path: '/admin/audit/siem/facility',
        message: 'is supported only when admin.audit.siem.type is "syslog"',
      });
    }
  } else {
    if (siemConfig.facility !== undefined && typeof siemConfig.facility !== 'string') {
      errors.push({
        path: '/admin/audit/siem/facility',
        message: 'must be a string',
      });
    }
  }

  return errors;
}

function validateAdminKeysConfig(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const adminConfig = (config as {
    admin?: {
      enabled?: unknown;
      keys?: {
        storePath?: unknown;
        rotationGracePeriodMs?: unknown;
      };
    };
  }).admin;

  if (adminConfig?.enabled === false) {
    return [];
  }

  const keysConfig = adminConfig?.keys;
  if (!keysConfig || typeof keysConfig !== 'object' || Array.isArray(keysConfig)) {
    return [];
  }

  const errors: ValidationError[] = [];
  if (keysConfig.storePath !== undefined && !isNonEmptyString(keysConfig.storePath)) {
    errors.push({
      path: '/admin/keys/storePath',
      message: 'must be a non-empty string',
    });
  }

  if (keysConfig.rotationGracePeriodMs !== undefined) {
    if (!Number.isInteger(keysConfig.rotationGracePeriodMs) || (keysConfig.rotationGracePeriodMs as number) < 0) {
      errors.push({
        path: '/admin/keys/rotationGracePeriodMs',
        message: 'must be an integer greater than or equal to 0',
      });
    }
  }

  return errors;
}

function validateAdminHubConfig(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const adminConfig = (config as {
    admin?: {
      enabled?: unknown;
      hub?: {
        url?: unknown;
        heartbeatIntervalMs?: unknown;
      };
    };
  }).admin;

  if (adminConfig?.enabled === false) {
    return [];
  }

  const hubConfig = adminConfig?.hub;
  if (!hubConfig || typeof hubConfig !== 'object' || Array.isArray(hubConfig)) {
    return [];
  }

  const errors: ValidationError[] = [];

  if (!isNonEmptyString(hubConfig.url)) {
    errors.push({
      path: '/admin/hub/url',
      message: 'must be a non-empty string',
    });
  } else {
    const hubUrlError = validateAdminHubUrl(hubConfig.url);
    if (hubUrlError) {
      errors.push(hubUrlError);
    }
  }

  if (hubConfig.heartbeatIntervalMs !== undefined) {
    if (
      !Number.isInteger(hubConfig.heartbeatIntervalMs)
      || (hubConfig.heartbeatIntervalMs as number) < 1
    ) {
      errors.push({
        path: '/admin/hub/heartbeatIntervalMs',
        message: 'must be an integer greater than or equal to 1',
      });
    }
  }

  return errors;
}

function validateAdminOidcConfig(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const adminConfig = (config as {
    admin?: {
      enabled?: unknown;
      oidc?: unknown;
    };
  }).admin;

  if (adminConfig?.enabled === false) {
    return [];
  }

  if (!adminConfig?.oidc || typeof adminConfig.oidc !== 'object' || Array.isArray(adminConfig.oidc)) {
    return [];
  }

  const oidcConfig = adminConfig.oidc as {
    issuerUrl?: unknown;
    clientId?: unknown;
    clientSecret?: unknown;
    redirectUri?: unknown;
    jwksUri?: unknown;
    sessionMaxAgeSec?: unknown;
    roleClaimPath?: unknown;
    adminGroup?: unknown;
    viewerGroup?: unknown;
    scopes?: unknown;
  };
  const errors: ValidationError[] = [];

  if (!isNonEmptyString(oidcConfig.issuerUrl)) {
    errors.push({
      path: '/admin/oidc/issuerUrl',
      message: 'must be a non-empty string',
    });
  } else if (!isValidAdminOidcUrl(oidcConfig.issuerUrl, false)) {
    errors.push({
      path: '/admin/oidc/issuerUrl',
      message: 'must be an absolute http:// or https:// URL',
    });
  }

  if (!isNonEmptyString(oidcConfig.clientId)) {
    errors.push({
      path: '/admin/oidc/clientId',
      message: 'must be a non-empty string',
    });
  }

  if (!isNonEmptyString(oidcConfig.clientSecret)) {
    errors.push({
      path: '/admin/oidc/clientSecret',
      message: 'must be a non-empty string',
    });
  }

  if (!isNonEmptyString(oidcConfig.redirectUri)) {
    errors.push({
      path: '/admin/oidc/redirectUri',
      message: 'must be a non-empty string',
    });
  } else if (!isValidAdminOidcUrl(oidcConfig.redirectUri, true)) {
    errors.push({
      path: '/admin/oidc/redirectUri',
      message: 'must be an absolute http:// or https:// URL',
    });
  }

  if (oidcConfig.jwksUri !== undefined) {
    if (!isNonEmptyString(oidcConfig.jwksUri)) {
      errors.push({
        path: '/admin/oidc/jwksUri',
        message: 'must be a non-empty string',
      });
    } else if (!isValidAdminOidcUrl(oidcConfig.jwksUri, true)) {
      errors.push({
        path: '/admin/oidc/jwksUri',
        message: 'must be an absolute http:// or https:// URL',
      });
    }
  }

  if (oidcConfig.sessionMaxAgeSec !== undefined) {
    if (!Number.isInteger(oidcConfig.sessionMaxAgeSec) || (oidcConfig.sessionMaxAgeSec as number) < 60) {
      errors.push({
        path: '/admin/oidc/sessionMaxAgeSec',
        message: 'must be an integer greater than or equal to 60',
      });
    }
  }

  if (oidcConfig.roleClaimPath !== undefined && !isNonEmptyString(oidcConfig.roleClaimPath)) {
    errors.push({
      path: '/admin/oidc/roleClaimPath',
      message: 'must be a non-empty string',
    });
  }

  if (oidcConfig.adminGroup !== undefined && !isNonEmptyString(oidcConfig.adminGroup)) {
    errors.push({
      path: '/admin/oidc/adminGroup',
      message: 'must be a non-empty string',
    });
  }

  if (oidcConfig.viewerGroup !== undefined && !isNonEmptyString(oidcConfig.viewerGroup)) {
    errors.push({
      path: '/admin/oidc/viewerGroup',
      message: 'must be a non-empty string',
    });
  }

  if (
    (oidcConfig.adminGroup !== undefined || oidcConfig.viewerGroup !== undefined)
    && !isNonEmptyString(oidcConfig.roleClaimPath)
  ) {
    errors.push({
      path: '/admin/oidc/roleClaimPath',
      message: 'must be configured when adminGroup or viewerGroup is set',
    });
  }

  const scopes = oidcConfig.scopes;
  if (scopes !== undefined) {
    if (!Array.isArray(scopes)) {
      errors.push({
        path: '/admin/oidc/scopes',
        message: 'must be an array of non-empty strings',
      });
    } else {
      const normalizedScopes = scopes
        .filter((scope): scope is string => typeof scope === 'string')
        .map((scope) => scope.trim())
        .filter((scope) => scope.length > 0);

      scopes.forEach((scope, index) => {
        if (typeof scope !== 'string' || scope.trim().length === 0) {
          errors.push({
            path: `/admin/oidc/scopes/${index}`,
            message: 'must be a non-empty string',
          });
        }
      });

      if (normalizedScopes.length > 0 && !normalizedScopes.some((scope) => scope === 'openid')) {
        errors.push({
          path: '/admin/oidc/scopes',
          message: 'must include "openid"',
        });
      }
    }
  }

  return errors;
}

function validateAdminMtlsConfig(
  config: AdminMtlsConfig,
  basePath: string,
  options: ValidationOptions = {},
): ValidationError[] {
  const errors: ValidationError[] = [];

  for (const field of ['cert', 'key', 'ca'] as const) {
    try {
      const selection = validateSecretSelection(
        {
          inline: config[field],
          env: config[`${field}Env`],
          file: config[`${field}File`],
        },
        `admin.auth.mtls.${field}`,
        field,
        options,
      );

      if (!selection.configured) {
        errors.push({
          path: `${basePath}/${field}`,
          message: `must configure ${field}, ${field}Env, or ${field}File`,
        });
      }
    } catch (error) {
      errors.push({
        path: `${basePath}/${field}`,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  try {
    validateSecretSelection(
      {
        inline: config.passphrase,
        env: config.passphraseEnv,
        file: config.passphraseFile,
      },
      'admin.auth.mtls.passphrase',
      'passphrase',
      options,
    );
  } catch (error) {
    errors.push({
      path: `${basePath}/passphrase`,
      message: error instanceof Error ? error.message : String(error),
    });
  }

  return errors;
}

function validateAdminHttpConfig(config: unknown): ValidationError[] {
  if (!config || typeof config !== 'object') {
    return [];
  }

  const adminHttp = (config as {
    admin?: {
      http?: {
        cors?: {
          allowedOrigins?: unknown;
        };
      };
    };
  }).admin?.http;

  const allowedOrigins = Array.isArray(adminHttp?.cors?.allowedOrigins)
    ? adminHttp.cors.allowedOrigins
    : [];
  const errors: ValidationError[] = [];

  for (const [index, candidate] of allowedOrigins.entries()) {
    if (typeof candidate !== 'string') {
      continue;
    }

    const origin = candidate.trim();
    if (!isValidAdminCorsOrigin(origin)) {
      errors.push({
        path: `/admin/http/cors/allowedOrigins/${index}`,
        message: 'must be an absolute http:// or https:// origin without a path, query, or fragment',
      });
    }
  }

  return errors;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isValidAdminOidcUrl(value: string, allowPath: boolean): boolean {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return false;
    }

    if (!allowPath && parsed.pathname !== '/') {
      return false;
    }

    return parsed.search.length === 0 && parsed.hash.length === 0;
  } catch {
    return false;
  }
}

function isValidAdminCorsOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (parsed.protocol === 'http:' || parsed.protocol === 'https:')
      && parsed.pathname === '/'
      && parsed.search.length === 0
      && parsed.hash.length === 0;
  } catch {
    return false;
  }
}

function validateAdminAuditSiemUrl(
  value: string,
  type: 'webhook' | 'syslog' | undefined,
): ValidationError | null {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    return {
      path: '/admin/audit/siem/url',
      message: 'must be a valid absolute URL',
    };
  }

  if (parsed.username || parsed.password) {
    return {
      path: '/admin/audit/siem/url',
      message: 'must not include username/password credentials',
    };
  }

  if (!parsed.hostname) {
    return {
      path: '/admin/audit/siem/url',
      message: 'must include a hostname',
    };
  }

  if (type === 'webhook') {
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return {
        path: '/admin/audit/siem/url',
        message: 'must use http:// or https:// when admin.audit.siem.type is "webhook"',
      };
    }

    return null;
  }

  if (type === 'syslog') {
    if (parsed.protocol !== 'udp:' && parsed.protocol !== 'tcp:') {
      return {
        path: '/admin/audit/siem/url',
        message: 'must use udp:// or tcp:// when admin.audit.siem.type is "syslog"',
      };
    }

    if (parsed.pathname !== '' && parsed.pathname !== '/') {
      return {
        path: '/admin/audit/siem/url',
        message: 'must not include a path when admin.audit.siem.type is "syslog"',
      };
    }

    if (parsed.search.length > 0 || parsed.hash.length > 0) {
      return {
        path: '/admin/audit/siem/url',
        message: 'must not include query parameters or fragments when admin.audit.siem.type is "syslog"',
      };
    }

    return null;
  }

  return null;
}

function validateAdminHubUrl(value: string): ValidationError | null {
  let parsed: URL;
  try {
    parsed = parseValidatedTargetUrl(value, { allowInternalTargets: true });
  } catch (error) {
    if (!(error instanceof TargetUrlValidationError)) {
      throw error;
    }

    switch (error.code) {
      case 'invalid-url':
        return {
          path: '/admin/hub/url',
          message: 'must be a valid absolute URL',
        };
      case 'unsupported-protocol':
        return {
          path: '/admin/hub/url',
          message: 'must use http:// or https://',
        };
      case 'credentials-not-allowed':
        return {
          path: '/admin/hub/url',
          message: 'must not include username/password credentials',
        };
      case 'internal-target':
        return null;
    }
  }

  if (parsed.search.length > 0 || parsed.hash.length > 0) {
    return {
      path: '/admin/hub/url',
      message: 'must not include query parameters or fragments',
    };
  }

  return null;
}
