import { listLoggingVendorProfileTypes } from '../plugins/logging/vendor-profiles.js';
import { getClosestValue } from './diagnostics-fuzzy.js';
import type { ConfigValidationScope } from './diagnostics.js';
import type { ParsedValidationMessage } from './diagnostics-path-inference.js';

export interface LocationInfo {
  normalizedPath: string;
  groupId: string;
  groupTitle: string;
  location: string;
}

const LOGGING_PRESETS = ['dev', 'service', 'high-volume', 'compliance'] as const;
const LOGGING_SCHEMA_PROFILES = ['aetheros', 'ecs', 'otel-flat'] as const;
const HTTP_OUTPUT_FORMATS = ['json-array', 'ndjson'] as const;
const HTTP_OUTPUT_COMPRESSIONS = ['none', 'gzip'] as const;
const OTLP_OUTPUT_COMPRESSIONS = ['none', 'gzip'] as const;
const OTLP_PROTOCOLS = ['http/json'] as const;

const HUMAN_FIELD_NAMES: Record<string, string> = {
  admin: 'Admin API',
  audit: 'Audit',
  apiKeys: 'API keys',
  auth: 'authentication',
  bodyFields: 'body fields',
  blockTimeoutMs: 'block timeout',
  capture: 'capture',
  changeOrigin: 'change origin',
  clientIp: 'client IP',
  config: 'config',
  configHistory: 'config history',
  delivery: 'delivery',
  errorFile: 'error file',
  headerPriority: 'trace header priority',
  maxBytes: 'max bytes',
  maxFiles: 'max files',
  maxItems: 'max items',
  maxRequestBodyBytes: 'max request body bytes',
  maxSize: 'max size',
  methods: 'methods',
  minEvents: 'minimum events',
  mtls: 'mTLS',
  otlp: 'OTLP',
  outputs: 'outputs',
  passphraseFile: 'passphrase file',
  passphraseEnv: 'passphrase environment variable',
  profileConfig: 'profile config',
  proxy: 'proxy',
  queryParams: 'query params',
  remoteDefaults: 'shared remote defaults',
  requireAuthForReads: 'read authentication',
  rules: 'rules',
  schemaProfile: 'schema profile',
  secretPosture: 'secret posture',
  slowRequests: 'slow requests',
  spillover: 'spillover',
  staticFields: 'static fields',
  stdout: 'stdout',
  timeoutMs: 'timeout',
  trace: 'trace',
  trustedProxy: 'trusted proxy',
  url: 'URL',
  valueEnv: 'environment variable',
  valueFile: 'file',
  xfwd: 'X-Forwarded headers',
};

export function describeLocation(
  scope: ConfigValidationScope,
  path: string,
): LocationInfo {
  const segments = path.split('/').filter(Boolean);
  const working = [...segments];

  if (scope === 'logging' && working[0] === 'config') {
    working.shift();
  }

  if (
    scope === 'bootstrap'
    && working[0] === 'plugins'
    && working[1] === 'logging'
    && working[2] === 'config'
  ) {
    working.splice(0, 3);
  }

  const descriptor = buildLocationDescriptor(working);
  return {
    normalizedPath: path,
    groupId: slugify(descriptor.groupTitle),
    groupTitle: descriptor.groupTitle,
    location: descriptor.location,
  };
}

export function buildDiagnosticMessage(
  location: string,
  path: string,
  parsed: ParsedValidationMessage,
  actualValue: unknown,
): string {
  if (isAdminApiKeySecretSourceConflict(path, parsed.text)) {
    return `${location} needs exactly one secret source: an inline value, an environment variable, or a file.`;
  }

  if (isRuleDeliveryTargetConflict(path, parsed.text)) {
    return `${location} cannot include both destination Id and template.`;
  }

  const additionalProperty = typeof parsed.params.additionalProperty === 'string'
    ? parsed.params.additionalProperty
    : undefined;
  if (additionalProperty) {
    return `${location} is not a supported setting in Aetheros.`;
  }

  const missingProperty = typeof parsed.params.missingProperty === 'string'
    ? parsed.params.missingProperty
    : undefined;
  if (missingProperty) {
    return `${location} is missing ${HUMAN_FIELD_NAMES[missingProperty] ?? humanizeToken(missingProperty)}.`;
  }

  if (parsed.text.includes('must be equal to one of the allowed values')) {
    const allowed = Array.isArray(parsed.params.allowedValues)
      ? parsed.params.allowedValues.map(String)
      : [];
    const actualLabel = typeof actualValue === 'string' ? `"${actualValue}"` : 'that value';
    return `${location} uses ${actualLabel}, but Aetheros only accepts ${allowed.join(', ')}.`;
  }

  if (parsed.text.includes('references unknown vendor profile')) {
    const invalidProfile = parsed.text.match(/"(.+?)"/)?.[1];
    return invalidProfile
      ? `${location} uses vendor profile "${invalidProfile}", but Aetheros does not recognize it.`
      : `${location} uses a vendor profile that Aetheros does not recognize.`;
  }

  if (parsed.text.startsWith('Invalid HTTP output profile at ')) {
    const invalidProfile = parsed.text.match(/: (.+)$/)?.[1];
    return invalidProfile
      ? `${location} uses vendor profile "${invalidProfile}", but Aetheros does not recognize it.`
      : `${location} uses a vendor profile that Aetheros does not recognize.`;
  }

  if (parsed.text.includes('must be a valid absolute http(s) URL')) {
    return `${location} must start with http:// or https://.`;
  }

  if (parsed.text.includes('must use http:// or https://')) {
    return `${location} must start with http:// or https://.`;
  }

  if (parsed.text.includes('requires "url"')) {
    return `${location} needs a destination URL before Aetheros can send logs there.`;
  }

  if (parsed.text.includes('must configure exactly one of value, valueEnv, or valueFile')) {
    return `${location} needs exactly one secret source: an inline value, an environment variable, or a file.`;
  }

  if (parsed.text.includes('duplicate admin API key name')) {
    const duplicateName = parsed.text.match(/"(.+?)"/)?.[1];
    return duplicateName
      ? `Admin API key names must be unique. "${duplicateName}" is already in use.`
      : 'Admin API key names must be unique.';
  }

  if (parsed.text.includes('cannot be enabled unless admin authentication is configured')) {
    return 'Read authentication cannot be enabled until you configure an admin API key or mTLS.';
  }

  if (parsed.text.includes('Legacy logging field')) {
    const fieldName = parsed.text.match(/"(.+?)"/)?.[1];
    return fieldName
      ? `The legacy field "${fieldName}" is not supported by logging v4.`
      : 'This legacy logging field is not supported by logging v4.';
  }

  if (parsed.text.includes('must be a non-empty string')) {
    return `${location} must not be empty.`;
  }

  if (parsed.text.startsWith('must be ')) {
    return `${location} ${parsed.text}.`;
  }

  return capitalize(`${location} ${parsed.text}`.trim());
}

export function buildSuggestion(
  scope: ConfigValidationScope,
  path: string,
  parsed: ParsedValidationMessage,
  actualValue: unknown,
): string | undefined {
  if (isAdminApiKeySecretSourceConflict(path, parsed.text)) {
    return 'Choose either value, valueEnv, or valueFile, and remove the others.';
  }

  if (isRuleDeliveryTargetConflict(path, parsed.text)) {
    return 'Set either destinationId or template, but not both.';
  }

  const additionalProperty = typeof parsed.params.additionalProperty === 'string'
    ? parsed.params.additionalProperty
    : undefined;
  if (additionalProperty) {
    return `Remove "${additionalProperty}" or rename it to a supported field.`;
  }

  if (parsed.text.includes('must be equal to one of the allowed values')) {
    const allowed = Array.isArray(parsed.params.allowedValues)
      ? parsed.params.allowedValues.map(String)
      : [];
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, allowed)
      : null;

    if (suggested) {
      return `Did you mean "${suggested}"?`;
    }

    if (allowed.length > 0) {
      return `Choose one of: ${allowed.join(', ')}.`;
    }
  }

  if (parsed.text.includes('references unknown vendor profile')) {
    const invalidProfile = parsed.text.match(/"(.+?)"/)?.[1];
    const profiles = [
      ...listLoggingVendorProfileTypes().builtIn,
      ...listLoggingVendorProfileTypes().custom,
    ];
    const suggested = invalidProfile ? getClosestValue(invalidProfile, profiles) : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Use one of the supported profiles: ${profiles.join(', ')}.`;
  }

  if (parsed.text.startsWith('Invalid HTTP output profile at ')) {
    const invalidProfile = parsed.text.match(/: (.+)$/)?.[1] ?? (typeof actualValue === 'string' ? actualValue : undefined);
    const profiles = [
      ...listLoggingVendorProfileTypes().builtIn,
      ...listLoggingVendorProfileTypes().custom,
    ];
    const suggested = invalidProfile ? getClosestValue(invalidProfile, profiles) : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Use one of the supported profiles: ${profiles.join(', ')}.`;
  }

  if (parsed.text.includes('must be a valid absolute http(s) URL') || parsed.text.includes('must use http:// or https://')) {
    return 'Enter a full URL such as https://logs.example.com/intake.';
  }

  if (parsed.text.includes('requires "url"')) {
    return 'Set the URL to your log intake endpoint before applying this config.';
  }

  if (path.endsWith('/preset')) {
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, [...LOGGING_PRESETS])
      : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Choose one of: ${LOGGING_PRESETS.join(', ')}.`;
  }

  if (path.endsWith('/schemaProfile')) {
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, [...LOGGING_SCHEMA_PROFILES])
      : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Choose one of: ${LOGGING_SCHEMA_PROFILES.join(', ')}.`;
  }

  if (path.endsWith('/format') && path.includes('/outputs/http/')) {
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, [...HTTP_OUTPUT_FORMATS])
      : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Choose one of: ${HTTP_OUTPUT_FORMATS.join(', ')}.`;
  }

  if (path.endsWith('/compression') && path.includes('/outputs/http/')) {
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, [...HTTP_OUTPUT_COMPRESSIONS])
      : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Choose one of: ${HTTP_OUTPUT_COMPRESSIONS.join(', ')}.`;
  }

  if (path.endsWith('/compression') && path.includes('/outputs/otlp/')) {
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, [...OTLP_OUTPUT_COMPRESSIONS])
      : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Choose one of: ${OTLP_OUTPUT_COMPRESSIONS.join(', ')}.`;
  }

  if (path.endsWith('/protocol') && path.includes('/outputs/otlp/')) {
    const suggested = typeof actualValue === 'string'
      ? getClosestValue(actualValue, [...OTLP_PROTOCOLS])
      : null;
    return suggested
      ? `Did you mean "${suggested}"?`
      : `Use "${OTLP_PROTOCOLS[0]}" for OTLP delivery.`;
  }

  if (scope === 'bootstrap' && path === '/proxy/target') {
    return 'Point proxy.target at your upstream service, for example http://localhost:8080.';
  }

  return undefined;
}

export function resolveDiagnosticCode(path: string, text: string, params: Record<string, unknown>): string {
  if (typeof params.additionalProperty === 'string') {
    return 'unknown-field';
  }
  if (typeof params.missingProperty === 'string') {
    return 'missing-field';
  }
  if (isAdminApiKeySecretSourceConflict(path, text)) {
    return 'invalid-secret-source';
  }
  if (isRuleDeliveryTargetConflict(path, text)) {
    return 'invalid-delivery-target';
  }
  if (text.includes('must be equal to one of the allowed values')) {
    return 'invalid-choice';
  }
  if (text.includes('must be a valid absolute http(s) URL') || text.includes('must use http:// or https://')) {
    return 'invalid-url';
  }
  if (text.includes('unknown vendor profile')) {
    return 'unknown-profile';
  }
  if (text.startsWith('Invalid HTTP output profile at ')) {
    return 'unknown-profile';
  }
  if (text.includes('duplicate admin API key name')) {
    return 'duplicate-name';
  }
  if (text.includes('Legacy logging field')) {
    return 'legacy-field';
  }
  if (text.includes('must configure exactly one of value, valueEnv, or valueFile')) {
    return 'invalid-secret-source';
  }

  return 'validation-error';
}

function buildLocationDescriptor(
  segments: string[],
): { groupTitle: string; location: string } {
  if (segments.length === 0) {
    return {
      groupTitle: 'Configuration',
      location: 'Configuration',
    };
  }

  const [first] = segments;
  const auditPrefix = first === 'audit' ? 'Audit ' : '';
  const cursor = first === 'audit' ? segments.slice(1) : segments;

  if (cursor[0] === 'proxy') {
    return buildSimpleDescriptor('Proxy', cursor.slice(1));
  }

  if (cursor[0] === 'server') {
    return buildSimpleDescriptor('Server', cursor.slice(1));
  }

  if (cursor[0] === 'admin') {
    if (cursor[1] === 'auth' && cursor[2] === 'apiKeys' && isIndex(cursor[3])) {
      return buildSimpleDescriptor(`Admin API key #${Number(cursor[3]) + 1}`, cursor.slice(4));
    }

    return buildSimpleDescriptor('Admin API', cursor.slice(1));
  }

  if (cursor[0] === 'rules' && isIndex(cursor[1])) {
    return buildSimpleDescriptor(`Rule #${Number(cursor[1]) + 1}`, cursor.slice(2));
  }

  if ([
    'preset',
    'schemaProfile',
    'level',
    'capture',
    'sampling',
    'redaction',
    'trace',
    'enrichment',
    'processors',
    'delivery',
    'service',
  ].includes(cursor[0])) {
    return buildSimpleDescriptor(`${auditPrefix}Logging config`.trim(), cursor);
  }

  if (cursor[0] === 'outputs') {
    if (cursor[1] === 'stdout') {
      return buildSimpleDescriptor(`${auditPrefix}stdout output`, cursor.slice(2));
    }

    if (cursor[1] === 'file') {
      return buildSimpleDescriptor(`${auditPrefix}file output`, cursor.slice(2));
    }

    if (cursor[1] === 'errorFile') {
      return buildSimpleDescriptor(`${auditPrefix}error file output`, cursor.slice(2));
    }

    if (cursor[1] === 'http' && isIndex(cursor[2])) {
      return buildSimpleDescriptor(`${auditPrefix}HTTP output #${Number(cursor[2]) + 1}`, cursor.slice(3));
    }

    if (cursor[1] === 'otlp' && isIndex(cursor[2])) {
      return buildSimpleDescriptor(`${auditPrefix}OTLP output #${Number(cursor[2]) + 1}`, cursor.slice(3));
    }

    if (cursor[1] === 'sinks' && isIndex(cursor[2])) {
      return buildSimpleDescriptor(`${auditPrefix}sink output #${Number(cursor[2]) + 1}`, cursor.slice(3));
    }

    return buildSimpleDescriptor(`${auditPrefix}outputs`, cursor.slice(1));
  }

  if (cursor[0] === 'remoteDefaults') {
    if (cursor[1] === 'http') {
      return buildSimpleDescriptor(`${auditPrefix}shared HTTP defaults`, cursor.slice(2));
    }
    if (cursor[1] === 'otlp') {
      return buildSimpleDescriptor(`${auditPrefix}shared OTLP defaults`, cursor.slice(2));
    }
    if (cursor[1] === 'sinks' && typeof cursor[2] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}shared sink defaults for "${cursor[2]}"`, cursor.slice(3));
    }

    return buildSimpleDescriptor(`${auditPrefix}shared defaults`, cursor.slice(1));
  }

  if (cursor[0] === 'templates') {
    if (cursor[1] === 'outputs' && cursor[2] === 'http' && typeof cursor[3] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}HTTP output template "${cursor[3]}"`, cursor.slice(4));
    }
    if (cursor[1] === 'outputs' && cursor[2] === 'otlp' && typeof cursor[3] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}OTLP output template "${cursor[3]}"`, cursor.slice(4));
    }
    if (cursor[1] === 'outputs' && cursor[2] === 'sinks' && typeof cursor[3] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}sink template "${cursor[3]}"`, cursor.slice(4));
    }
    if (cursor[1] === 'delivery' && typeof cursor[2] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}delivery template "${cursor[2]}"`, cursor.slice(3));
    }
    if (cursor[1] === 'enrichmentProfiles' && typeof cursor[2] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}enrichment profile "${cursor[2]}"`, cursor.slice(3));
    }
    if (cursor[1] === 'redactionProfiles' && typeof cursor[2] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}redaction profile "${cursor[2]}"`, cursor.slice(3));
    }
    if (cursor[1] === 'maskingProfiles' && typeof cursor[2] === 'string') {
      return buildSimpleDescriptor(`${auditPrefix}masking profile "${cursor[2]}"`, cursor.slice(3));
    }
  }

  const fallbackGroup = HUMAN_FIELD_NAMES[first] ?? humanizeToken(first);
  return buildSimpleDescriptor(fallbackGroup, segments.slice(1));
}

function buildSimpleDescriptor(
  groupTitle: string,
  remainingSegments: string[],
): { groupTitle: string; location: string } {
  if (remainingSegments.length === 0) {
    return { groupTitle, location: groupTitle };
  }

  const suffix = remainingSegments.map((segment) => (
    isIndex(segment) ? `#${Number(segment) + 1}` : HUMAN_FIELD_NAMES[segment] ?? humanizeToken(segment)
  )).join(' ');

  return {
    groupTitle,
    location: `${groupTitle} ${suffix}`.replace(/\s+/g, ' ').trim(),
  };
}

function isAdminApiKeySecretSourceConflict(path: string, text: string): boolean {
  return /^\/admin\/auth\/apiKeys\/\d+$/.test(path)
    && text.includes('must match exactly one schema in oneOf');
}

function isRuleDeliveryTargetConflict(path: string, text: string): boolean {
  return /^\/rules\/\d+\/delivery\/outputs\/\d+$/.test(path)
    && (
      text.includes('must match exactly one schema in oneOf')
      || text.includes('must NOT be valid')
    );
}

function humanizeToken(token: string): string {
  const fallback = token
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[-_]+/g, ' ')
    .trim();
  return fallback.length > 0 ? fallback : token;
}

function capitalize(value: string): string {
  return value.length > 0 ? `${value[0].toUpperCase()}${value.slice(1)}` : value;
}

function slugify(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
}

function isIndex(value: string | undefined): value is string {
  return typeof value === 'string' && /^\d+$/.test(value);
}
