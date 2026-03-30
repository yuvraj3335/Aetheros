import {
  validateConfig,
  validatePluginConfig,
  type ValidationError,
  type ValidationOptions,
} from './validator.js';
import {
  buildDiagnosticMessage,
  buildSuggestion,
  describeLocation,
  resolveDiagnosticCode,
} from './diagnostics-messages.js';
import {
  normalizeDiagnosticPath,
  parseValidationMessage,
} from './diagnostics-path-inference.js';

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
    groupId: groupTitle.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, ''),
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

function isCombinatorValidationError(text: string): boolean {
  return text.includes('must match exactly one schema in oneOf')
    || text.includes('must match a schema in anyOf')
    || text.includes('must NOT be valid');
}

function asPlainObject(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}
