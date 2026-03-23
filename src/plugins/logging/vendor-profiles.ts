import type { CanonicalLogEvent } from '../logging.plugin.js';

export interface LoggingVendorProfileEvent {
  shaped: Record<string, unknown>;
  canonical?: CanonicalLogEvent;
}

export interface LoggingVendorProfileContext {
  sinkId: string;
  event: LoggingVendorProfileEvent;
  config: Record<string, unknown>;
}

export interface LoggingVendorProfileDefinition {
  type: string;
  buildPayload(context: LoggingVendorProfileContext): Record<string, unknown>;
}

interface DatadogVendorProfileConfig {
  source?: string;
  service?: string;
  host?: string;
  tags?: string[];
}

const BUILTIN_VENDOR_PROFILES = new Map<string, LoggingVendorProfileDefinition>([
  ['generic', {
    type: 'generic',
    buildPayload(context: LoggingVendorProfileContext) {
      return context.event.shaped;
    },
  }],
  ['datadog', {
    type: 'datadog',
    buildPayload(context: LoggingVendorProfileContext) {
      return toDatadogPayload(
        normalizeDatadogVendorProfileConfig(context.config),
        context.event.shaped,
      );
    },
  }],
]);

const CUSTOM_VENDOR_PROFILES = new Map<string, LoggingVendorProfileDefinition>();

export function buildLoggingVendorPayload(
  profile: string | undefined,
  context: LoggingVendorProfileContext,
): Record<string, unknown> {
  const resolvedProfile = profile ?? 'generic';
  const definition = CUSTOM_VENDOR_PROFILES.get(resolvedProfile) ?? BUILTIN_VENDOR_PROFILES.get(resolvedProfile);
  if (!definition) {
    throw new Error(`Unknown logging vendor profile "${resolvedProfile}"`);
  }

  return definition.buildPayload(context);
}

export function listLoggingVendorProfileTypes(): {
  builtIn: string[];
  custom: string[];
} {
  return {
    builtIn: [...BUILTIN_VENDOR_PROFILES.keys()].sort(),
    custom: [...CUSTOM_VENDOR_PROFILES.keys()].sort(),
  };
}

export function registerLoggingVendorProfile(definition: LoggingVendorProfileDefinition): void {
  if (!definition.type || definition.type.trim().length === 0) {
    throw new Error('Logging vendor profiles require a non-empty "type"');
  }

  if (BUILTIN_VENDOR_PROFILES.has(definition.type)) {
    throw new Error(`Logging vendor profile "${definition.type}" is reserved by a built-in profile`);
  }

  CUSTOM_VENDOR_PROFILES.set(definition.type, definition);
}

export function unregisterLoggingVendorProfile(type: string): void {
  CUSTOM_VENDOR_PROFILES.delete(type);
}

export function resetLoggingVendorProfileRegistry(): void {
  CUSTOM_VENDOR_PROFILES.clear();
}

function normalizeDatadogVendorProfileConfig(config: Record<string, unknown>): DatadogVendorProfileConfig {
  return {
    source: typeof config.source === 'string' ? config.source : undefined,
    service: typeof config.service === 'string' ? config.service : undefined,
    host: typeof config.host === 'string' ? config.host : undefined,
    tags: Array.isArray(config.tags)
      ? config.tags.filter((tag): tag is string => typeof tag === 'string')
      : undefined,
  };
}

function toDatadogPayload(
  config: DatadogVendorProfileConfig,
  event: Record<string, unknown>,
): Record<string, unknown> {
  const serviceName = typeof event.serviceName === 'string' ? event.serviceName : undefined;
  const hostname = typeof event.hostname === 'string' ? event.hostname : undefined;
  const environment = typeof event.environment === 'string' ? event.environment : undefined;
  const message = typeof event.msg === 'string'
    ? event.msg
    : typeof event.message === 'string'
      ? event.message
      : 'PlugCore log event';

  const tags = [
    ...(environment ? [`env:${environment}`] : []),
    ...(config.tags ?? []),
  ];

  return {
    message,
    service: config.service ?? serviceName,
    hostname: config.host ?? hostname,
    ddsource: config.source ?? 'plugcore',
    ddtags: tags.length > 0 ? tags.join(',') : undefined,
    ...event,
  };
}
