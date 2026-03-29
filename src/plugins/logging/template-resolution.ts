import type {
  DeliveryConfig,
  HttpOutputConfig,
  OtlpOutputConfig,
  OutputConfig,
  SinkOutputConfig,
  TemplateResolutionSource,
} from './transports.js';
import type { LoggingEnrichmentTemplatesConfig } from './enrichment-resolution.js';
import type { LoggingPrivacyTemplatesConfig } from './privacy-profiles.js';

type DeliveryReusableConfig = Partial<Omit<DeliveryConfig, '__resolvedFrom'>>;
type HttpOutputReusableConfig = Partial<Omit<HttpOutputConfig, '__resolvedFrom'>>;
type OtlpOutputReusableConfig = Partial<Omit<OtlpOutputConfig, '__resolvedFrom'>>;
type SinkOutputReusableConfig = Partial<Omit<SinkOutputConfig, '__resolvedFrom'>>;

export interface LoggingRemoteDefaultsConfig {
  http?: HttpOutputReusableConfig;
  otlp?: OtlpOutputReusableConfig;
  sinks?: Record<string, SinkOutputReusableConfig>;
}

export interface LoggingTemplatesConfig extends LoggingEnrichmentTemplatesConfig, LoggingPrivacyTemplatesConfig {
  delivery?: Record<string, DeliveryReusableConfig>;
  outputs?: {
    http?: Record<string, HttpOutputReusableConfig>;
    otlp?: Record<string, OtlpOutputReusableConfig>;
    sinks?: Record<string, SinkOutputReusableConfig>;
  };
}

export interface ReusableLoggingConfigInput {
  outputs?: OutputConfig;
  delivery?: DeliveryConfig;
  remoteDefaults?: LoggingRemoteDefaultsConfig;
  templates?: LoggingTemplatesConfig;
}

export function resolveReusableLoggingConfig(
  input: ReusableLoggingConfigInput,
  prefix = 'logging',
): {
  outputs: OutputConfig | undefined;
  delivery: DeliveryConfig | undefined;
} {
  validateReusableConfigDefinitions(input, prefix);

  return {
    outputs: resolveReusableOutputs(input.outputs, input.remoteDefaults, input.templates, `${prefix}.outputs`),
    delivery: resolveReusableDelivery(input.delivery, input.templates, `${prefix}.delivery`),
  };
}

function resolveReusableOutputs(
  outputs: OutputConfig | undefined,
  remoteDefaults: LoggingRemoteDefaultsConfig | undefined,
  templates: LoggingTemplatesConfig | undefined,
  prefix: string,
): OutputConfig | undefined {
  if (!outputs) {
    return undefined;
  }

  return {
    stdout: outputs.stdout ? cloneValue(outputs.stdout) : undefined,
    file: outputs.file ? cloneValue(outputs.file) : undefined,
    errorFile: outputs.errorFile ? cloneValue(outputs.errorFile) : undefined,
    http: outputs.http?.map((output, index) => resolveHttpOutputConfig(
      output,
      remoteDefaults?.http,
      templates?.outputs?.http,
      `${prefix}.http[${index}]`,
    )),
    otlp: outputs.otlp?.map((output, index) => resolveOtlpOutputConfig(
      output,
      remoteDefaults?.otlp,
      templates?.outputs?.otlp,
      `${prefix}.otlp[${index}]`,
    )),
    sinks: outputs.sinks?.map((sink, index) => resolveSinkOutputConfig(
      sink,
      remoteDefaults?.sinks,
      templates?.outputs?.sinks,
      `${prefix}.sinks[${index}]`,
    )),
  };
}

function resolveReusableDelivery(
  delivery: DeliveryConfig | undefined,
  templates: LoggingTemplatesConfig | undefined,
  prefix: string,
): DeliveryConfig | undefined {
  if (!delivery) {
    return undefined;
  }

  const templateName = delivery.template;
  const templateConfig = templateName
    ? resolveNamedTemplate(templates?.delivery, templateName, `${prefix}.template`)
    : undefined;

  const resolved = mergeReusableValues(templateConfig, delivery) as DeliveryConfig;
  delete resolved.template;
  delete resolved.__resolvedFrom;
  resolved.__resolvedFrom = { template: templateName };
  return resolved;
}

function resolveHttpOutputConfig(
  output: HttpOutputConfig,
  defaults: HttpOutputReusableConfig | undefined,
  templates: Record<string, HttpOutputReusableConfig> | undefined,
  label: string,
): HttpOutputConfig {
  const templateName = output.template;
  const templateConfig = templateName
    ? resolveNamedTemplate(templates, templateName, `${label}.template`)
    : undefined;

  const resolved = mergeReusableValues(defaults, templateConfig, output) as HttpOutputConfig;
  resolved.__resolvedFrom = buildResolutionSource(templateName, defaults);
  return resolved;
}

function resolveOtlpOutputConfig(
  output: OtlpOutputConfig,
  defaults: OtlpOutputReusableConfig | undefined,
  templates: Record<string, OtlpOutputReusableConfig> | undefined,
  label: string,
): OtlpOutputConfig {
  const templateName = output.template;
  const templateConfig = templateName
    ? resolveNamedTemplate(templates, templateName, `${label}.template`)
    : undefined;

  const resolved = mergeReusableValues(defaults, templateConfig, output) as OtlpOutputConfig;
  resolved.__resolvedFrom = buildResolutionSource(templateName, defaults);
  return resolved;
}

function resolveSinkOutputConfig(
  sink: SinkOutputConfig,
  sinkDefaults: Record<string, SinkOutputReusableConfig> | undefined,
  templates: Record<string, SinkOutputReusableConfig> | undefined,
  label: string,
): SinkOutputConfig {
  const templateName = sink.template;
  const templateConfig = templateName
    ? resolveNamedTemplate(templates, templateName, `${label}.template`)
    : undefined;

  const resolvedType = typeof sink.type === 'string' && sink.type.trim().length > 0
    ? sink.type
    : typeof templateConfig?.type === 'string' && templateConfig.type.trim().length > 0
      ? templateConfig.type
      : undefined;
  const defaultConfig = resolvedType ? sinkDefaults?.[resolvedType] : undefined;

  const resolved = mergeReusableValues(defaultConfig, templateConfig, sink) as SinkOutputConfig;
  resolved.__resolvedFrom = buildResolutionSource(templateName, defaultConfig);
  return resolved;
}

function validateReusableConfigDefinitions(
  input: ReusableLoggingConfigInput,
  prefix: string,
): void {
  validateHttpReusableDefinition(input.remoteDefaults?.http, `${prefix}.remoteDefaults.http`, true);
  validateOtlpReusableDefinition(input.remoteDefaults?.otlp, `${prefix}.remoteDefaults.otlp`, true);

  for (const [type, sinkDefaults] of Object.entries(input.remoteDefaults?.sinks ?? {})) {
    validateNamedTemplateKey(type, `${prefix}.remoteDefaults.sinks`);
    validateSinkReusableDefinition(sinkDefaults, `${prefix}.remoteDefaults.sinks.${type}`, {
      allowType: true,
      expectedType: type,
      allowTemplate: false,
      allowId: false,
    });
  }

  for (const [name, template] of Object.entries(input.templates?.delivery ?? {})) {
    validateNamedTemplateKey(name, `${prefix}.templates.delivery`);
    validateDeliveryTemplateDefinition(template, `${prefix}.templates.delivery.${name}`);
  }

  for (const [name, template] of Object.entries(input.templates?.outputs?.http ?? {})) {
    validateNamedTemplateKey(name, `${prefix}.templates.outputs.http`);
    validateHttpReusableDefinition(template, `${prefix}.templates.outputs.http.${name}`, false);
  }

  for (const [name, template] of Object.entries(input.templates?.outputs?.otlp ?? {})) {
    validateNamedTemplateKey(name, `${prefix}.templates.outputs.otlp`);
    validateOtlpReusableDefinition(template, `${prefix}.templates.outputs.otlp.${name}`, false);
  }

  for (const [name, template] of Object.entries(input.templates?.outputs?.sinks ?? {})) {
    validateNamedTemplateKey(name, `${prefix}.templates.outputs.sinks`);
    validateSinkReusableDefinition(template, `${prefix}.templates.outputs.sinks.${name}`, {
      allowType: true,
      allowTemplate: false,
      allowId: false,
    });
  }
}

function validateNamedTemplateKey(name: string, label: string): void {
  if (name.trim().length === 0) {
    throw new Error(`${label} contains an empty template name`);
  }
}

function validateDeliveryTemplateDefinition(
  config: DeliveryReusableConfig,
  label: string,
): void {
  validatePlainObject(config, label);
  if ('template' in config) {
    throw new Error(`${label} cannot declare "template"; nested delivery templates are not supported`);
  }
  if ('__resolvedFrom' in config) {
    throw new Error(`${label} cannot declare internal resolution metadata`);
  }
}

function validateHttpReusableDefinition(
  config: HttpOutputReusableConfig | undefined,
  label: string,
  defaultsMode: boolean,
): void {
  if (config === undefined) {
    return;
  }

  validatePlainObject(config, label);
  if ('template' in config) {
    throw new Error(`${label} cannot declare "template"`);
  }
  if ('id' in config) {
    throw new Error(`${label} cannot declare "id"; ids belong to concrete outputs`);
  }
  if ('__resolvedFrom' in config) {
    throw new Error(`${label} cannot declare internal resolution metadata`);
  }
  if (defaultsMode && 'url' in config && typeof config.url !== 'string') {
    throw new Error(`${label}.url must be a string when provided`);
  }
}

function validateOtlpReusableDefinition(
  config: OtlpOutputReusableConfig | undefined,
  label: string,
  defaultsMode: boolean,
): void {
  if (config === undefined) {
    return;
  }

  validatePlainObject(config, label);
  if ('template' in config) {
    throw new Error(`${label} cannot declare "template"`);
  }
  if ('id' in config) {
    throw new Error(`${label} cannot declare "id"; ids belong to concrete outputs`);
  }
  if ('__resolvedFrom' in config) {
    throw new Error(`${label} cannot declare internal resolution metadata`);
  }
  if (defaultsMode && 'url' in config && typeof config.url !== 'string') {
    throw new Error(`${label}.url must be a string when provided`);
  }
}

function validateSinkReusableDefinition(
  config: SinkOutputReusableConfig | undefined,
  label: string,
  options: {
    allowType: boolean;
    expectedType?: string;
    allowTemplate: boolean;
    allowId: boolean;
  },
): void {
  if (config === undefined) {
    return;
  }

  validatePlainObject(config, label);
  if (!options.allowTemplate && 'template' in config) {
    throw new Error(`${label} cannot declare "template"`);
  }
  if (!options.allowId && 'id' in config) {
    throw new Error(`${label} cannot declare "id"; ids belong to concrete sink outputs`);
  }
  if ('__resolvedFrom' in config) {
    throw new Error(`${label} cannot declare internal resolution metadata`);
  }

  if (options.expectedType && typeof config.type === 'string' && config.type !== options.expectedType) {
    throw new Error(`${label}.type must match "${options.expectedType}" when provided`);
  }

  if (!options.allowType && 'type' in config) {
    throw new Error(`${label} cannot declare "type"`);
  }
}

function resolveNamedTemplate<T extends object>(
  templates: Record<string, T> | undefined,
  name: string,
  label: string,
): T {
  const template = templates?.[name];
  if (!template) {
    throw new Error(`${label} references unknown template "${name}"`);
  }

  return template;
}

function buildResolutionSource(
  templateName: string | undefined,
  defaults: object | undefined,
): TemplateResolutionSource {
  return {
    template: templateName,
    defaultsApplied: hasConfigEntries(defaults),
  };
}

function hasConfigEntries(value: object | undefined): boolean {
  if (!value) {
    return false;
  }

  return Object.keys(stripInternalFields(value as Record<string, unknown>)).length > 0;
}

function mergeReusableValues<T>(...values: unknown[]): T {
  return values.reduce((accumulator, value) => deepMergeValues(accumulator, value), undefined) as T;
}

function deepMergeValues(base: unknown, override: unknown): unknown {
  if (override === undefined) {
    return cloneValue(base);
  }

  if (Array.isArray(override)) {
    return cloneValue(override);
  }

  if (isPlainObject(base) && isPlainObject(override)) {
    const result: Record<string, unknown> = {};
    const keys = new Set([
      ...Object.keys(stripInternalFields(base)),
      ...Object.keys(stripInternalFields(override)),
    ]);

    for (const key of keys) {
      result[key] = deepMergeValues(base[key], override[key]);
    }

    return result;
  }

  return cloneValue(override);
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      if (key === '__resolvedFrom') {
        continue;
      }

      result[key] = cloneValue(entry);
    }
    return result as T;
  }

  return value;
}

function stripInternalFields(value: Record<string, unknown>): Record<string, unknown> {
  const result = { ...value };
  delete result.__resolvedFrom;
  return result;
}

function validatePlainObject(value: unknown, label: string): asserts value is Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new Error(`${label} must be an object`);
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
