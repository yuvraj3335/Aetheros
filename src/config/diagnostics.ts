import {
  validateConfig,
  validatePluginConfig,
  type ValidationError,
  type ValidationOptions,
} from './validator.js';
import { listLoggingVendorProfileTypes } from '../plugins/logging/vendor-profiles.js';

export type ConfigValidationScope = 'bootstrap' | 'logging';

export interface ConfigDiagnostic {
  severity: 'error' | 'warning';
  code: string;
  path: string;
  location: string;
  message: string;
  suggestion?: string;
  groupId: string;
  groupTitle: string;
}

export interface ConfigDiagnosticGroup {
  id: string;
  title: string;
  severity: 'error' | 'warning';
  errorCount: number;
  warningCount: number;
  diagnostics: ConfigDiagnostic[];
}

export interface ConfigValidationDiagnostics {
  scope: ConfigValidationScope;
  valid: boolean;
  summary: {
    errorCount: number;
    warningCount: number;
    totalCount: number;
    groupCount: number;
  };
  diagnostics: ConfigDiagnostic[];
  groups: ConfigDiagnosticGroup[];
}

interface ParsedValidationMessage {
  text: string;
  params: Record<string, unknown>;
}

interface LocationInfo {
  normalizedPath: string;
  groupId: string;
  groupTitle: string;
  location: string;
}

const LOGGING_PRESETS = ['dev', 'service', 'high-volume', 'compliance'] as const;
const LOGGING_SCHEMA_PROFILES = ['plugcore', 'ecs', 'otel-flat'] as const;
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

export function getConfigDiagnostics(
  scope: ConfigValidationScope,
  config: Record<string, unknown>,
  options: ValidationOptions = {},
): ConfigValidationDiagnostics {
  const errors = collectValidationErrors(scope, config, options);
  const warnings = collectWarnings(scope, config);
  const diagnostics = [
    ...errors.map((error) => toDiagnostic(scope, config, error)),
    ...warnings,
  ];
  const groups = buildDiagnosticGroups(diagnostics);
  const errorCount = diagnostics.filter((diagnostic) => diagnostic.severity === 'error').length;
  const warningCount = diagnostics.filter((diagnostic) => diagnostic.severity === 'warning').length;

  return {
    scope,
    valid: errorCount === 0,
    summary: {
      errorCount,
      warningCount,
      totalCount: diagnostics.length,
      groupCount: groups.length,
    },
    diagnostics,
    groups,
  };
}

function collectValidationErrors(
  scope: ConfigValidationScope,
  config: Record<string, unknown>,
  options: ValidationOptions = {},
): ValidationError[] {
  const directValidation = scope === 'bootstrap'
    ? validateConfig(config, options)
    : validatePluginConfig('logging', config);
  const directErrors = filterValidationNoise(directValidation.errors);

  if (scope !== 'bootstrap') {
    return directErrors;
  }

  const pluginConfig = getLoggingPluginConfig(config);
  if (!pluginConfig) {
    return directErrors;
  }

  const loggingErrors = filterValidationNoise(validatePluginConfig('logging', pluginConfig).errors)
    .map((error) => ({
      path: error.path.startsWith('/config')
        ? `/plugins/logging${error.path}`
        : `/plugins/logging/config${error.path === '/' ? '' : error.path}`,
      message: error.message,
    }));

  return dedupeValidationErrors([...directErrors, ...loggingErrors]);
}

function filterValidationNoise(errors: ValidationError[]): ValidationError[] {
  const deduped = dedupeValidationErrors(errors);

  return deduped.filter((error, index, list) => {
    const parsed = parseValidationMessage(error.message);
    const siblingErrors = list.filter((candidate, candidateIndex) => (
      candidateIndex !== index
      && candidate.path === error.path
    ));

    if (isCombinatorValidationError(parsed.text)) {
      if (parsed.text.includes('must NOT be valid')) {
        return siblingErrors.length === 0;
      }

      return !siblingErrors.some((candidate) => !isCombinatorValidationError(parseValidationMessage(candidate.message).text));
    }

    if (
      parsed.text.includes('must be equal to constant')
      && list.some((candidate, candidateIndex) => (
        candidateIndex !== index
        && candidate.path === error.path
        && !parseValidationMessage(candidate.message).text.includes('must be equal to constant')
      ))
    ) {
      return false;
    }

    return true;
  });
}

function dedupeValidationErrors(errors: ValidationError[]): ValidationError[] {
  const seen = new Set<string>();
  const deduped: ValidationError[] = [];

  for (const error of errors) {
    const key = `${error.path}|${error.message}`;
    if (seen.has(key)) {
      continue;
    }
    seen.add(key);
    deduped.push(error);
  }

  return deduped;
}

function collectWarnings(
  scope: ConfigValidationScope,
  config: Record<string, unknown>,
): ConfigDiagnostic[] {
  const loggingConfig = scope === 'bootstrap'
    ? getLoggingPluginConfig(config)
    : config;

  if (!loggingConfig) {
    return [];
  }

  return [
    ...collectRemoteCompressionWarnings(loggingConfig, scope === 'bootstrap' ? '/plugins/logging/config' : '/config'),
    ...collectRemoteCompressionWarnings(
      asPlainObject(loggingConfig.audit),
      scope === 'bootstrap' ? '/plugins/logging/config/audit' : '/config/audit',
      'audit',
    ),
  ];
}

function collectRemoteCompressionWarnings(
  config: Record<string, unknown> | null,
  basePath: string,
  channel?: 'audit',
): ConfigDiagnostic[] {
  if (!config) {
    return [];
  }

  const warnings: ConfigDiagnostic[] = [];
  const outputs = asPlainObject(config.outputs);
  const scopePrefix = channel === 'audit' ? 'Audit ' : '';

  const httpOutputs = Array.isArray(outputs?.http) ? outputs.http : [];
  for (const [index, output] of httpOutputs.entries()) {
    const record = asPlainObject(output);
    if (!record || record.enabled === false) {
      continue;
    }

    if ((record.compression ?? 'none') !== 'gzip') {
      warnings.push(buildWarning(
        `${basePath}/outputs/http/${index}/compression`,
        `${scopePrefix}HTTP output #${index + 1}`,
        'compression-disabled',
        'Compression is disabled for this destination, so PlugCore will ship larger payloads than necessary.',
        'Set compression to "gzip" to reduce bandwidth and egress overhead.',
      ));
    }
  }

  const otlpOutputs = Array.isArray(outputs?.otlp) ? outputs.otlp : [];
  for (const [index, output] of otlpOutputs.entries()) {
    const record = asPlainObject(output);
    if (!record || record.enabled === false) {
      continue;
    }

    if ((record.compression ?? 'none') !== 'gzip') {
      warnings.push(buildWarning(
        `${basePath}/outputs/otlp/${index}/compression`,
        `${scopePrefix}OTLP output #${index + 1}`,
        'compression-disabled',
        'Compression is disabled for this destination, so OTLP batches will be larger than they need to be.',
        'Set compression to "gzip" to cut log-delivery bandwidth.',
      ));
    }
  }

  const sinks = Array.isArray(outputs?.sinks) ? outputs.sinks : [];
  for (const [index, sink] of sinks.entries()) {
    const sinkRecord = asPlainObject(sink);
    const sinkConfig = asPlainObject(sinkRecord?.config);
    if (!sinkRecord || sinkRecord.enabled === false || sinkRecord.type !== 'buffered-http') {
      continue;
    }

    if ((sinkConfig?.compression ?? 'none') !== 'gzip') {
      warnings.push(buildWarning(
        `${basePath}/outputs/sinks/${index}/config/compression`,
        `${scopePrefix}Buffered HTTP sink #${index + 1}`,
        'compression-disabled',
        'Compression is disabled for this buffered HTTP sink, so replayed batches will use more network bandwidth.',
        'Set config.compression to "gzip" to reduce transfer size during retries and replay.',
      ));
    }
  }

  return warnings;
}

function buildWarning(
  path: string,
  groupTitle: string,
  code: string,
  message: string,
  suggestion: string,
): ConfigDiagnostic {
  return {
    severity: 'warning',
    code,
    path,
    location: `${groupTitle} compression`,
    message,
    suggestion,
    groupId: slugify(groupTitle),
    groupTitle,
  };
}

function toDiagnostic(
  scope: ConfigValidationScope,
  config: Record<string, unknown>,
  error: ValidationError,
): ConfigDiagnostic {
  const parsed = parseValidationMessage(error.message);
  const normalizedPath = normalizeDiagnosticPath(scope, error.path, parsed);
  const locationInfo = describeLocation(scope, normalizedPath);
  const actualValue = getValueAtPointer(
    config,
    scope === 'logging' && normalizedPath.startsWith('/config')
      ? normalizedPath.slice('/config'.length) || '/'
      : normalizedPath,
  );
  const code = resolveDiagnosticCode(normalizedPath, parsed.text, parsed.params);
  const message = buildDiagnosticMessage(locationInfo.location, normalizedPath, parsed, actualValue);
  const suggestion = buildSuggestion(scope, normalizedPath, parsed, actualValue);

  return {
    severity: 'error',
    code,
    path: locationInfo.normalizedPath,
    location: locationInfo.location,
    message,
    ...(suggestion ? { suggestion } : {}),
    groupId: locationInfo.groupId,
    groupTitle: locationInfo.groupTitle,
  };
}

function parseValidationMessage(message: string): ParsedValidationMessage {
  const match = message.match(/^(.*?)(?: \((\{.*\})\))$/);
  if (!match) {
    return { text: message, params: {} };
  }

  try {
    return {
      text: match[1],
      params: JSON.parse(match[2]) as Record<string, unknown>,
    };
  } catch {
    return { text: message, params: {} };
  }
}

function normalizeDiagnosticPath(
  scope: ConfigValidationScope,
  path: string,
  parsed: ParsedValidationMessage,
): string {
  let normalizedPath = path || '/';

  const additionalProperty = typeof parsed.params.additionalProperty === 'string'
    ? parsed.params.additionalProperty
    : undefined;
  if (additionalProperty) {
    normalizedPath = appendPointerSegment(normalizedPath, additionalProperty);
  }

  const inferredPath = inferPathFromMessage(scope, parsed.text);
  if ((normalizedPath === '/' || normalizedPath === '/config' || normalizedPath === '/plugins/logging/config') && inferredPath) {
    return inferredPath;
  }

  return normalizedPath;
}

function inferPathFromMessage(scope: ConfigValidationScope, message: string): string | null {
  const loggingBase = scope === 'bootstrap' ? '/plugins/logging/config' : '/config';

  const specialPatterns: Array<{ regex: RegExp; build: (...matches: string[]) => string }> = [
    {
      regex: /^Invalid (audit\.)?logging preset: .+$/,
      build: (auditPrefix) => `${loggingBase}${auditPrefix ? '/audit' : ''}/preset`,
    },
    {
      regex: /^Invalid (audit\.)?schema profile: .+$/,
      build: (auditPrefix) => `${loggingBase}${auditPrefix ? '/audit' : ''}/schemaProfile`,
    },
    {
      regex: /^Invalid (audit\.)?stdout format: .+$/,
      build: (auditPrefix) => `${loggingBase}${auditPrefix ? '/audit' : ''}/outputs/stdout/format`,
    },
    {
      regex: /^Invalid (audit\.)?HTTP output profile at (audit\.)?outputs\.http\[(\d+)\]: .+$/,
      build: (_prefix, auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/http/${index}/profile`,
    },
    {
      regex: /^Invalid (audit\.)?HTTP output format at (audit\.)?outputs\.http\[(\d+)\]: .+$/,
      build: (_prefix, auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/http/${index}/format`,
    },
    {
      regex: /^Invalid (audit\.)?HTTP output compression at (audit\.)?outputs\.http\[(\d+)\]: .+$/,
      build: (_prefix, auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/http/${index}/compression`,
    },
    {
      regex: /^Invalid OTLP output protocol at (audit\.)?outputs\.otlp\[(\d+)\]: .+$/,
      build: (auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/otlp/${index}/protocol`,
    },
    {
      regex: /^Invalid OTLP output compression at (audit\.)?outputs\.otlp\[(\d+)\]: .+$/,
      build: (auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/otlp/${index}/compression`,
    },
  ];

  for (const pattern of specialPatterns) {
    const match = message.match(pattern.regex);
    if (match) {
      return pattern.build(...match.slice(1));
    }
  }

  const pathMatch = message.match(
    /^((?:logging\.)?(?:audit\.)?[A-Za-z][A-Za-z0-9_-]*(?:\[[0-9]+\]|\.[A-Za-z0-9_-]+|\.[A-Za-z0-9_-]+\[[0-9]+\])*)(?= (?:must|requires|references|cannot|conflicts|only supports|and ))/,
  );
  if (!pathMatch) {
    return null;
  }

  return convertPathExpressionToPointer(pathMatch[1], scope);
}

function convertPathExpressionToPointer(pathExpression: string, scope: ConfigValidationScope): string {
  const base = scope === 'bootstrap' ? '/plugins/logging/config' : '/config';
  let expression = pathExpression;

  if (expression.startsWith('logging.')) {
    expression = expression.slice('logging.'.length);
  }

  const segments = expression
    .replace(/\[(\d+)\]/g, '/$1')
    .split('.')
    .flatMap((segment) => segment.split('/'))
    .filter(Boolean);

  return `${base}/${segments.join('/')}`.replace(/\/+/g, '/');
}

function describeLocation(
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

function buildDiagnosticMessage(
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
    return `${location} is not a supported setting in PlugCore.`;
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
    return `${location} uses ${actualLabel}, but PlugCore only accepts ${allowed.join(', ')}.`;
  }

  if (parsed.text.includes('references unknown vendor profile')) {
    const invalidProfile = parsed.text.match(/"(.+?)"/)?.[1];
    return invalidProfile
      ? `${location} uses vendor profile "${invalidProfile}", but PlugCore does not recognize it.`
      : `${location} uses a vendor profile that PlugCore does not recognize.`;
  }

  if (parsed.text.startsWith('Invalid HTTP output profile at ')) {
    const invalidProfile = parsed.text.match(/: (.+)$/)?.[1];
    return invalidProfile
      ? `${location} uses vendor profile "${invalidProfile}", but PlugCore does not recognize it.`
      : `${location} uses a vendor profile that PlugCore does not recognize.`;
  }

  if (parsed.text.includes('must be a valid absolute http(s) URL')) {
    return `${location} must start with http:// or https://.`;
  }

  if (parsed.text.includes('must use http:// or https://')) {
    return `${location} must start with http:// or https://.`;
  }

  if (parsed.text.includes('requires "url"')) {
    return `${location} needs a destination URL before PlugCore can send logs there.`;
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

function buildSuggestion(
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

function resolveDiagnosticCode(path: string, text: string, params: Record<string, unknown>): string {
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

function buildDiagnosticGroups(diagnostics: ConfigDiagnostic[]): ConfigDiagnosticGroup[] {
  const groupMap = new Map<string, ConfigDiagnosticGroup>();

  for (const diagnostic of diagnostics) {
    const existing = groupMap.get(diagnostic.groupId);
    if (existing) {
      existing.diagnostics.push(diagnostic);
      existing.errorCount += diagnostic.severity === 'error' ? 1 : 0;
      existing.warningCount += diagnostic.severity === 'warning' ? 1 : 0;
      existing.severity = existing.errorCount > 0 ? 'error' : 'warning';
      continue;
    }

    groupMap.set(diagnostic.groupId, {
      id: diagnostic.groupId,
      title: diagnostic.groupTitle,
      severity: diagnostic.severity,
      errorCount: diagnostic.severity === 'error' ? 1 : 0,
      warningCount: diagnostic.severity === 'warning' ? 1 : 0,
      diagnostics: [diagnostic],
    });
  }

  return [...groupMap.values()]
    .map((group) => ({
      ...group,
      diagnostics: [...group.diagnostics].sort(compareDiagnostics),
    }))
    .sort((left, right) => {
      if (left.severity !== right.severity) {
        return left.severity === 'error' ? -1 : 1;
      }
      return left.title.localeCompare(right.title);
    });
}

function compareDiagnostics(left: ConfigDiagnostic, right: ConfigDiagnostic): number {
  if (left.severity !== right.severity) {
    return left.severity === 'error' ? -1 : 1;
  }
  if (left.location !== right.location) {
    return left.location.localeCompare(right.location);
  }
  return left.message.localeCompare(right.message);
}

function getLoggingPluginConfig(config: Record<string, unknown>): Record<string, unknown> | null {
  const plugins = asPlainObject(config.plugins);
  const logging = asPlainObject(plugins?.logging);
  const loggingConfig = asPlainObject(logging?.config);
  return loggingConfig;
}

function getValueAtPointer(root: Record<string, unknown>, pointer: string): unknown {
  const segments = pointer.split('/').filter(Boolean);
  let current: unknown = root;

  for (const segment of segments) {
    if (Array.isArray(current)) {
      const index = Number(segment);
      if (!Number.isInteger(index)) {
        return undefined;
      }
      current = current[index];
      continue;
    }

    if (!current || typeof current !== 'object') {
      return undefined;
    }

    current = (current as Record<string, unknown>)[segment];
  }

  return current;
}

function getClosestValue(value: string, candidates: string[]): string | null {
  if (candidates.length === 0) {
    return null;
  }

  const normalizedValue = normalizeCandidate(value);
  for (const candidate of candidates) {
    if (normalizeCandidate(candidate) === normalizedValue) {
      return candidate;
    }
  }

  let closest: { candidate: string; distance: number } | null = null;

  for (const candidate of candidates) {
    const distance = levenshteinDistance(normalizedValue, normalizeCandidate(candidate));
    if (!closest || distance < closest.distance) {
      closest = { candidate, distance };
    }
  }

  if (!closest) {
    return null;
  }

  const maxDistance = Math.max(2, Math.floor(normalizedValue.length * 0.35));
  return closest.distance <= maxDistance ? closest.candidate : null;
}

function normalizeCandidate(value: string): string {
  return value.trim().toLowerCase().replace(/[_\s]+/g, '-');
}

function levenshteinDistance(left: string, right: string): number {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const matrix = Array.from({ length: rows }, () => new Array<number>(cols).fill(0));

  for (let row = 0; row < rows; row += 1) {
    matrix[row][0] = row;
  }
  for (let col = 0; col < cols; col += 1) {
    matrix[0][col] = col;
  }

  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;
      matrix[row][col] = Math.min(
        matrix[row - 1][col] + 1,
        matrix[row][col - 1] + 1,
        matrix[row - 1][col - 1] + cost,
      );
    }
  }

  return matrix[rows - 1][cols - 1];
}

function appendPointerSegment(pointer: string, segment: string): string {
  return `${pointer === '/' ? '' : pointer}/${segment}`.replace(/\/+/g, '/');
}

function isCombinatorValidationError(text: string): boolean {
  return text.includes('must match exactly one schema in oneOf')
    || text.includes('must match a schema in anyOf')
    || text.includes('must NOT be valid');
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

function asPlainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function isIndex(value: string | undefined): value is string {
  return typeof value === 'string' && /^\d+$/.test(value);
}
