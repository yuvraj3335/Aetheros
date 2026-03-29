import type {
  LoggingProcessorConfig,
  LoggingProcessorEntryConfig,
  LoggingProcessorResolutionSource,
} from './processors.js';
import { isLoggingProcessorTemplateReference } from './processors.js';

export type ScalarFieldValue = string | number | boolean;

export interface ResolvableEnrichmentConfig {
  profiles?: string[];
  staticFields?: Record<string, ScalarFieldValue>;
}

export interface EnrichmentProfileConfig {
  staticFields?: Record<string, ScalarFieldValue>;
  processors?: LoggingProcessorEntryConfig[];
}

export interface LoggingEnrichmentTemplatesConfig {
  enrichmentProfiles?: Record<string, EnrichmentProfileConfig>;
  processors?: Record<string, LoggingProcessorEntryConfig[]>;
}

export interface ResolvedEnrichmentPipeline {
  profiles: string[];
  processorTemplates: string[];
  staticFields: Record<string, ScalarFieldValue>;
  processors: LoggingProcessorConfig[];
}

interface ProcessorResolutionContext {
  enrichmentProfile?: string;
  templateChain: string[];
}

interface ProcessorResolutionResult {
  processors: LoggingProcessorConfig[];
  processorTemplates: string[];
}

export function resolveEnrichmentPipeline(
  input: {
    enrichment?: ResolvableEnrichmentConfig;
    processors?: LoggingProcessorEntryConfig[];
    templates?: LoggingEnrichmentTemplatesConfig;
  },
  prefix = 'logging',
): ResolvedEnrichmentPipeline {
  validateTemplates(input.templates, prefix);
  validateScalarFieldRecord(input.enrichment?.staticFields, `${prefix}.enrichment.staticFields`);
  validateProcessorEntries(input.processors, `${prefix}.processors`);

  const staticFields: Record<string, ScalarFieldValue> = {};
  const resolvedProcessors: LoggingProcessorConfig[] = [];
  const usedProcessorTemplates: string[] = [];
  const appliedProfiles = normalizeProfileNames(input.enrichment?.profiles, `${prefix}.enrichment.profiles`);

  for (const profileName of appliedProfiles) {
    const profile = input.templates?.enrichmentProfiles?.[profileName];
    if (!profile) {
      throw new Error(`${prefix}.enrichment.profiles references unknown enrichment profile "${profileName}"`);
    }

    Object.assign(staticFields, cloneScalarFieldRecord(profile.staticFields));
    const resolvedProfileProcessors = resolveProcessorEntries(
      profile.processors,
      input.templates?.processors,
      `${prefix}.templates.enrichmentProfiles.${profileName}.processors`,
      {
        enrichmentProfile: profileName,
        templateChain: [],
      },
    );
    resolvedProcessors.push(...resolvedProfileProcessors.processors);
    usedProcessorTemplates.push(...resolvedProfileProcessors.processorTemplates);
  }

  Object.assign(staticFields, cloneScalarFieldRecord(input.enrichment?.staticFields));

  const resolvedDirectProcessors = resolveProcessorEntries(
    input.processors,
    input.templates?.processors,
    `${prefix}.processors`,
    {
      templateChain: [],
    },
  );
  resolvedProcessors.push(...resolvedDirectProcessors.processors);
  usedProcessorTemplates.push(...resolvedDirectProcessors.processorTemplates);

  return {
    profiles: appliedProfiles,
    processorTemplates: dedupePreserveOrder(usedProcessorTemplates),
    staticFields,
    processors: resolvedProcessors,
  };
}

function validateTemplates(
  templates: LoggingEnrichmentTemplatesConfig | undefined,
  prefix: string,
): void {
  for (const [name, profile] of Object.entries(templates?.enrichmentProfiles ?? {})) {
    validateNamedDefinitionKey(name, `${prefix}.templates.enrichmentProfiles`);
    if (!isPlainObject(profile)) {
      throw new Error(`${prefix}.templates.enrichmentProfiles.${name} must be an object`);
    }

    const typedProfile = profile as EnrichmentProfileConfig;
    validateScalarFieldRecord(typedProfile.staticFields, `${prefix}.templates.enrichmentProfiles.${name}.staticFields`);
    validateProcessorEntries(
      typedProfile.processors,
      `${prefix}.templates.enrichmentProfiles.${name}.processors`,
    );
  }

  for (const [name, processorTemplate] of Object.entries(templates?.processors ?? {})) {
    validateNamedDefinitionKey(name, `${prefix}.templates.processors`);
    validateProcessorEntries(processorTemplate, `${prefix}.templates.processors.${name}`);
  }
}

function validateProcessorEntries(
  entries: LoggingProcessorEntryConfig[] | undefined,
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

    const hasType = typeof entry.type === 'string' && entry.type.trim().length > 0;
    const hasTemplate = typeof entry.template === 'string' && entry.template.trim().length > 0;
    if (!hasType && !hasTemplate) {
      throw new Error(`${label}[${index}] requires either "type" or "template"`);
    }

    if (hasType && hasTemplate) {
      throw new Error(`${label}[${index}] cannot declare both "type" and "template"`);
    }

    if (hasTemplate) {
      const allowedKeys = new Set(['enabled', 'template']);
      const invalidKey = Object.keys(entry).find((key) => !allowedKeys.has(key));
      if (invalidKey) {
        throw new Error(`${label}[${index}] template references cannot declare "${invalidKey}"`);
      }
    }
  }
}

function resolveProcessorEntries(
  entries: LoggingProcessorEntryConfig[] | undefined,
  templates: Record<string, LoggingProcessorEntryConfig[]> | undefined,
  label: string,
  context: ProcessorResolutionContext,
): ProcessorResolutionResult {
  if (!Array.isArray(entries) || entries.length === 0) {
    return {
      processors: [],
      processorTemplates: [],
    };
  }

  const resolvedProcessors: LoggingProcessorConfig[] = [];
  const usedProcessorTemplates: string[] = [];

  for (const [index, entry] of entries.entries()) {
    if (entry.enabled === false) {
      continue;
    }

    if (isLoggingProcessorTemplateReference(entry)) {
      const templateName = entry.template.trim();
      const templateEntries = templates?.[templateName];
      if (!templateEntries) {
        throw new Error(`${label}[${index}].template references unknown processor template "${templateName}"`);
      }

      if (context.templateChain.includes(templateName)) {
        throw new Error(
          `${label}[${index}].template forms a processor template cycle: ${
            [...context.templateChain, templateName].join(' -> ')
          }`,
        );
      }

      usedProcessorTemplates.push(templateName);
      const nested = resolveProcessorEntries(
        templateEntries,
        templates,
        `${label}[${index}].template(${templateName})`,
        {
          enrichmentProfile: context.enrichmentProfile,
          templateChain: [...context.templateChain, templateName],
        },
      );
      resolvedProcessors.push(...nested.processors);
      usedProcessorTemplates.push(...nested.processorTemplates);
      continue;
    }

    const resolvedEntry = cloneProcessorConfig(entry);
    const resolvedFrom = buildResolutionSource(context);
    if (resolvedFrom) {
      resolvedEntry.__resolvedFrom = resolvedFrom;
    }

    resolvedProcessors.push(resolvedEntry);
  }

  return {
    processors: resolvedProcessors,
    processorTemplates: usedProcessorTemplates,
  };
}

function buildResolutionSource(
  context: ProcessorResolutionContext,
): LoggingProcessorResolutionSource | undefined {
  if (!context.enrichmentProfile && context.templateChain.length === 0) {
    return undefined;
  }

  return {
    enrichmentProfile: context.enrichmentProfile,
    templateChain: context.templateChain.length > 0 ? [...context.templateChain] : undefined,
  };
}

function cloneProcessorConfig(config: LoggingProcessorEntryConfig): LoggingProcessorConfig {
  const cloned = cloneValue(config) as LoggingProcessorConfig;
  delete cloned.__resolvedFrom;
  return cloned;
}

function validateNamedDefinitionKey(name: string, label: string): void {
  if (name.trim().length === 0) {
    throw new Error(`${label} contains an empty name`);
  }
}

function normalizeProfileNames(
  profiles: string[] | undefined,
  label: string,
): string[] {
  if (profiles === undefined) {
    return [];
  }

  if (!Array.isArray(profiles)) {
    throw new Error(`${label} must be an array when provided`);
  }

  return profiles.map((entry, index) => {
    if (typeof entry !== 'string' || entry.trim().length === 0) {
      throw new Error(`${label}[${index}] must be a non-empty string`);
    }

    return entry.trim();
  });
}

function validateScalarFieldRecord(
  fields: Record<string, ScalarFieldValue> | undefined,
  label: string,
): void {
  if (fields === undefined) {
    return;
  }

  if (!isPlainObject(fields)) {
    throw new Error(`${label} must be an object when provided`);
  }

  for (const [key, value] of Object.entries(fields)) {
    if (key.trim().length === 0) {
      throw new Error(`${label} contains an empty field name`);
    }

    if (!['string', 'number', 'boolean'].includes(typeof value)) {
      throw new Error(`${label}.${key} must be a string, number, or boolean`);
    }
  }
}

function cloneScalarFieldRecord(
  fields: Record<string, ScalarFieldValue> | undefined,
): Record<string, ScalarFieldValue> {
  if (!fields) {
    return {};
  }

  return { ...fields };
}

function dedupePreserveOrder(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) {
      continue;
    }

    seen.add(value);
    result.push(value);
  }

  return result;
}

function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneValue(entry)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneValue(entry);
    }

    return result as T;
  }

  return value;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
