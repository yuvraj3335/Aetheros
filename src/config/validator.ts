import { Ajv } from 'ajv';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    return { valid: true, errors: [] };
  }

  return { valid: false, errors: formatValidationErrors(validate.errors) };
}

export function validateRules(rules: unknown): ValidationResult {
  const validation = validateConfig({
    proxy: { target: 'http://localhost:8080' },
    rules,
  });

  if (validation.valid) {
    return validation;
  }

  const errors = validation.errors.filter((error) => error.path === '/rules' || error.path.startsWith('/rules/'));
  return { valid: false, errors: errors.length > 0 ? errors : validation.errors };
}

export function resetValidator(): void {
  ajvInstance = null;
}
