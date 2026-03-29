import { createMasker, type BuiltinPatternEntry, type CustomPattern, type MaskingConfig } from './masking.js';

export type BuiltinRedactionProfile = 'default' | 'strict';

export interface RedactionProfileTemplateConfig {
  baseProfile?: BuiltinRedactionProfile;
  headers?: string[];
  queryParams?: string[];
  bodyFields?: string[];
}

export interface MaskingAssignmentConfig extends MaskingConfig {
  template?: string;
}

export interface ResolvableRedactionConfig {
  profile?: BuiltinRedactionProfile;
  template?: string;
  headers?: string[];
  queryParams?: string[];
  bodyFields?: string[];
  masking?: MaskingAssignmentConfig;
}

export interface LoggingPrivacyTemplatesConfig {
  redactionProfiles?: Record<string, RedactionProfileTemplateConfig>;
  maskingProfiles?: Record<string, MaskingConfig>;
}

export interface ResolvedPrivacyPolicyConfig {
  profile: BuiltinRedactionProfile;
  template?: string;
  headers: string[];
  queryParams: string[];
  bodyFields: string[];
  masking?: MaskingConfig;
  maskingTemplate?: string;
}

const BUILTIN_MASKING_PATTERNS = new Set(['email', 'phone', 'creditCard', 'ssn']);

export function validatePrivacyProfileTemplates(
  templates: LoggingPrivacyTemplatesConfig | undefined,
  prefix: string,
): void {
  for (const [name, profile] of Object.entries(templates?.redactionProfiles ?? {})) {
    validateNamedTemplateKey(name, `${prefix}.templates.redactionProfiles`);
    validateRedactionProfileTemplate(profile, `${prefix}.templates.redactionProfiles.${name}`);
  }

  for (const [name, profile] of Object.entries(templates?.maskingProfiles ?? {})) {
    validateNamedTemplateKey(name, `${prefix}.templates.maskingProfiles`);
    validateMaskingConfig(profile, `${prefix}.templates.maskingProfiles.${name}`);
  }
}

export function resolvePrivacyPolicyConfig(
  redaction: ResolvableRedactionConfig | undefined,
  templates: LoggingPrivacyTemplatesConfig | undefined,
  defaultsForProfile: (profile: BuiltinRedactionProfile) => {
    headers: string[];
    queryParams: string[];
    bodyFields: string[];
  },
  prefix: string,
): ResolvedPrivacyPolicyConfig {
  validatePrivacyProfileTemplates(templates, prefix);
  validateRedactionAssignment(redaction, `${prefix}.redaction`);

  const redactionTemplateName = redaction?.template;
  const redactionTemplate = redactionTemplateName
    ? resolveNamedTemplate(
      templates?.redactionProfiles,
      redactionTemplateName,
      `${prefix}.redaction.template`,
    )
    : undefined;

  const profile = redaction?.profile ?? redactionTemplate?.baseProfile ?? 'default';
  const defaults = defaultsForProfile(profile);

  const maskingTemplateName = redaction?.masking?.template;
  const maskingTemplate = maskingTemplateName
    ? resolveNamedTemplate(
      templates?.maskingProfiles,
      maskingTemplateName,
      `${prefix}.redaction.masking.template`,
    )
    : undefined;

  const resolvedMasking = mergeMaskingConfig(maskingTemplate, redaction?.masking);

  return {
    profile,
    template: redactionTemplateName,
    headers: cloneStringArray(redaction?.headers ?? redactionTemplate?.headers ?? defaults.headers),
    queryParams: cloneStringArray(redaction?.queryParams ?? redactionTemplate?.queryParams ?? defaults.queryParams),
    bodyFields: cloneStringArray(redaction?.bodyFields ?? redactionTemplate?.bodyFields ?? defaults.bodyFields),
    masking: resolvedMasking,
    maskingTemplate: maskingTemplateName,
  };
}

function validateNamedTemplateKey(name: string, label: string): void {
  if (name.trim().length === 0) {
    throw new Error(`${label} contains an empty profile name`);
  }
}

function resolveNamedTemplate<T extends object>(
  templates: Record<string, T> | undefined,
  name: string,
  label: string,
): T {
  const resolved = templates?.[name];
  if (!resolved) {
    throw new Error(`${label} references unknown profile "${name}"`);
  }
  return resolved;
}

function validateRedactionProfileTemplate(
  config: RedactionProfileTemplateConfig,
  label: string,
): void {
  validatePlainObject(config, label);
  if (config.baseProfile !== undefined && config.baseProfile !== 'default' && config.baseProfile !== 'strict') {
    throw new Error(`${label}.baseProfile must be "default" or "strict" when provided`);
  }
  validateStringArray(config.headers, `${label}.headers`);
  validateStringArray(config.queryParams, `${label}.queryParams`);
  validateStringArray(config.bodyFields, `${label}.bodyFields`);
}

function validateRedactionAssignment(
  config: ResolvableRedactionConfig | undefined,
  label: string,
): void {
  if (config === undefined) {
    return;
  }

  validatePlainObject(config, label);

  if (config.profile !== undefined && config.profile !== 'default' && config.profile !== 'strict') {
    throw new Error(`${label}.profile must be "default" or "strict" when provided`);
  }
  if (config.template !== undefined && !isNonEmptyString(config.template)) {
    throw new Error(`${label}.template must be a non-empty string when provided`);
  }

  validateStringArray(config.headers, `${label}.headers`);
  validateStringArray(config.queryParams, `${label}.queryParams`);
  validateStringArray(config.bodyFields, `${label}.bodyFields`);
  validateMaskingConfig(config.masking, `${label}.masking`, true);
}

function mergeMaskingConfig(
  template: MaskingConfig | undefined,
  override: MaskingAssignmentConfig | undefined,
): MaskingConfig | undefined {
  if (!template && !override) {
    return undefined;
  }

  const merged: MaskingConfig = {
    ...(template ? cloneMaskingConfig(template) : {}),
    ...(override ? cloneMaskingConfig(override) : {}),
  };

  if (!hasOwnKeys(merged)) {
    return undefined;
  }

  return merged;
}

function validateMaskingConfig(
  config: MaskingConfig | MaskingAssignmentConfig | undefined,
  label: string,
  allowTemplate = false,
): void {
  if (config === undefined) {
    return;
  }

  validatePlainObject(config, label);

  const typedConfig = config as MaskingAssignmentConfig;
  if (!allowTemplate && 'template' in typedConfig) {
    throw new Error(`${label}.template is not allowed in this context`);
  }
  if (allowTemplate && typedConfig.template !== undefined && !isNonEmptyString(typedConfig.template)) {
    throw new Error(`${label}.template must be a non-empty string when provided`);
  }
  if (typedConfig.enabled !== undefined && typeof typedConfig.enabled !== 'boolean') {
    throw new Error(`${label}.enabled must be a boolean when provided`);
  }
  validateBuiltinPatterns(typedConfig.builtinPatterns, `${label}.builtinPatterns`);
  validateCustomPatterns(typedConfig.customPatterns, `${label}.customPatterns`);
  validateStringArray(typedConfig.maskFields, `${label}.maskFields`);
  if (typedConfig.replacement !== undefined && typeof typedConfig.replacement !== 'string') {
    throw new Error(`${label}.replacement must be a string when provided`);
  }

  // This validates custom regex safety and catches malformed RegExp inputs early.
  createMasker({
    enabled: typedConfig.enabled,
    builtinPatterns: typedConfig.builtinPatterns,
    customPatterns: typedConfig.customPatterns,
    maskFields: typedConfig.maskFields,
    replacement: typedConfig.replacement,
  });
}

function validateBuiltinPatterns(
  entries: BuiltinPatternEntry[] | undefined,
  label: string,
): void {
  if (entries === undefined) {
    return;
  }

  if (!Array.isArray(entries)) {
    throw new Error(`${label} must be an array when provided`);
  }

  for (const [index, entry] of entries.entries()) {
    if (typeof entry === 'string') {
      if (!BUILTIN_MASKING_PATTERNS.has(entry)) {
        throw new Error(`${label}[${index}] references unsupported builtin pattern "${entry}"`);
      }
      continue;
    }

    if (!isPlainObject(entry)) {
      throw new Error(`${label}[${index}] must be a string or object`);
    }
    if (!BUILTIN_MASKING_PATTERNS.has(entry.name)) {
      throw new Error(`${label}[${index}].name references unsupported builtin pattern "${String(entry.name)}"`);
    }
    if (entry.mode !== 'full' && entry.mode !== 'partial') {
      throw new Error(`${label}[${index}].mode must be "full" or "partial"`);
    }
  }
}

function validateCustomPatterns(
  entries: CustomPattern[] | undefined,
  label: string,
): void {
  if (entries === undefined) {
    return;
  }

  if (!Array.isArray(entries)) {
    throw new Error(`${label} must be an array when provided`);
  }

  for (const [index, entry] of entries.entries()) {
    if (!isPlainObject(entry)) {
      throw new Error(`${label}[${index}] must be an object`);
    }
    if (!isNonEmptyString(entry.name)) {
      throw new Error(`${label}[${index}].name must be a non-empty string`);
    }
    if (!isNonEmptyString(entry.pattern)) {
      throw new Error(`${label}[${index}].pattern must be a non-empty string`);
    }
    if (entry.flags !== undefined && typeof entry.flags !== 'string') {
      throw new Error(`${label}[${index}].flags must be a string when provided`);
    }
    if (entry.replacement !== undefined && typeof entry.replacement !== 'string') {
      throw new Error(`${label}[${index}].replacement must be a string when provided`);
    }
  }
}

function validateStringArray(values: string[] | undefined, label: string): void {
  if (values === undefined) {
    return;
  }

  if (!Array.isArray(values)) {
    throw new Error(`${label} must be an array when provided`);
  }

  for (const [index, value] of values.entries()) {
    if (!isNonEmptyString(value)) {
      throw new Error(`${label}[${index}] must be a non-empty string`);
    }
  }
}

function cloneStringArray(values: string[] | undefined): string[] {
  return values ? [...values] : [];
}

function cloneMaskingConfig(config: MaskingConfig | MaskingAssignmentConfig): MaskingConfig {
  const cloned: MaskingConfig = {};
  if (config.enabled !== undefined) {
    cloned.enabled = config.enabled;
  }
  if (config.builtinPatterns !== undefined) {
    cloned.builtinPatterns = cloneBuiltinPatterns(config.builtinPatterns);
  }
  if (config.customPatterns !== undefined) {
    cloned.customPatterns = cloneCustomPatterns(config.customPatterns);
  }
  if (config.maskFields !== undefined) {
    cloned.maskFields = [...config.maskFields];
  }
  if (config.replacement !== undefined) {
    cloned.replacement = config.replacement;
  }
  return cloned;
}

function cloneBuiltinPatterns(entries: BuiltinPatternEntry[] | undefined): BuiltinPatternEntry[] | undefined {
  return entries?.map((entry) => typeof entry === 'string' ? entry : { ...entry });
}

function cloneCustomPatterns(entries: CustomPattern[] | undefined): CustomPattern[] | undefined {
  return entries?.map((entry) => ({ ...entry }));
}

function hasOwnKeys(value: object): boolean {
  return Object.keys(value).some((key) => (value as Record<string, unknown>)[key] !== undefined);
}

function validatePlainObject(value: unknown, label: string): void {
  if (!isPlainObject(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}
