import type { LoggingConfig } from '../../plugins/logging/types.js';
import type {
  HttpOutputConfig,
  OtlpOutputConfig,
  OutputConfig,
  TransportAuthConfig,
  TransportTlsConfig,
} from '../../plugins/logging/transports.js';
import { getErrorMessage } from '../../utils/errors.js';
import {
  buildSecretReference,
  compactObject,
  ensurePathSuffix,
  extractHeaderAndAuthConfig,
  isPlainObject,
  mapOtelTlsConfig,
  normalizeCompression,
  normalizeId,
  parseYamlDocument,
  preserveInternalTargetAllowance,
  readSecretReference,
  readStringRecord,
  readTrimmedString,
  renderSecretReference,
  takeHeaderValue,
  type RecommendedSchemaProfile,
  type SecretReference,
} from './shared.js';
import {
  buildImportedLoggingConfig,
  countRemoteOutputs,
} from './validation.js';

export function importOtelCollectorConfig(
  content: string,
  warnings: string[],
): {
  config: LoggingConfig;
  summary: string;
} {
  const document = parseYamlDocument(content);
  if (!isPlainObject(document)) {
    throw new Error('OpenTelemetry Collector import expects a YAML mapping/object');
  }

  const exporters = isPlainObject(document.exporters) ? document.exporters : undefined;
  if (!exporters || Object.keys(exporters).length === 0) {
    throw new Error('OpenTelemetry Collector config must include an exporters section');
  }

  const exporterRefs = collectOtelLogExporterRefs(document, exporters, warnings);
  if (exporterRefs.length === 0) {
    throw new Error('OpenTelemetry Collector logs pipeline did not declare any readable exporters');
  }
  const outputs: OutputConfig = {};
  const recommendedProfiles = new Set<RecommendedSchemaProfile>();
  let translatedCount = 0;

  for (const exporterRef of exporterRefs) {
    const exporterConfig = exporters[exporterRef];
    if (!isPlainObject(exporterConfig)) {
      warnings.push(`Skipped exporter "${exporterRef}" because it is not a YAML object.`);
      continue;
    }

    let translated: ReturnType<typeof translateOtelExporter>;
    try {
      translated = translateOtelExporter(exporterRef, exporterConfig, warnings);
    } catch (error) {
      warnings.push(`Skipped exporter "${exporterRef}" because it could not be translated: ${getErrorMessage(error)}`);
      continue;
    }

    if (!translated) {
      continue;
    }

    if (translated.http) {
      outputs.http = [...(outputs.http ?? []), translated.http];
    }
    if (translated.otlp) {
      outputs.otlp = [...(outputs.otlp ?? []), translated.otlp];
    }
    if (translated.recommendedSchema) {
      recommendedProfiles.add(translated.recommendedSchema);
    }
    translatedCount += 1;
  }

  if (translatedCount === 0) {
    throw new Error('No supported log exporters could be translated from the OpenTelemetry Collector config');
  }

  const config = buildImportedLoggingConfig(outputs, recommendedProfiles, warnings);
  return {
    config,
    summary: `Imported ${countRemoteOutputs(outputs)} Aetheros destination${countRemoteOutputs(outputs) === 1 ? '' : 's'} from ${translatedCount} OpenTelemetry exporter${translatedCount === 1 ? '' : 's'}.`,
  };
}

function collectOtelLogExporterRefs(
  document: Record<string, unknown>,
  exporters: Record<string, unknown>,
  warnings: string[],
): string[] {
  const pipelines = isPlainObject(document.service)
    && isPlainObject(document.service.pipelines)
    ? document.service.pipelines
    : undefined;

  const logsPipelineRefs: string[] = [];
  let sawLogsPipeline = false;
  if (pipelines) {
    for (const [pipelineName, pipelineValue] of Object.entries(pipelines)) {
      if (pipelineName !== 'logs' && !pipelineName.startsWith('logs/')) {
        continue;
      }

      sawLogsPipeline = true;

      if (!isPlainObject(pipelineValue) || !Array.isArray(pipelineValue.exporters)) {
        continue;
      }

      for (const ref of pipelineValue.exporters) {
        if (typeof ref === 'string' && ref.trim().length > 0) {
          logsPipelineRefs.push(ref.trim());
        }
      }
    }
  }

  if (logsPipelineRefs.length === 0) {
    if (sawLogsPipeline) {
      warnings.push('A logs pipeline was declared in service.pipelines, but Aetheros could not read any exporter refs from it.');
      return [];
    }
    warnings.push('No logs pipeline was declared in service.pipelines, so Aetheros imported every exporter from the exporters section.');
    return Object.keys(exporters);
  }

  return [...new Set(logsPipelineRefs)];
}

function translateOtelExporter(
  exporterRef: string,
  config: Record<string, unknown>,
  warnings: string[],
): {
  http?: HttpOutputConfig;
  otlp?: OtlpOutputConfig;
  recommendedSchema?: RecommendedSchemaProfile;
} | null {
  const type = normalizeOtelExporterType(exporterRef);
  const outputId = normalizeId(exporterRef);

  switch (type) {
    case 'otlp_http':
      return {
        otlp: preserveInternalTargetAllowance(translateOtelHttpExporter(outputId, config, warnings)),
        recommendedSchema: 'otel-flat',
      };
    case 'otlp':
      return {
        otlp: preserveInternalTargetAllowance(translateLegacyOtelExporter(outputId, config, warnings)),
        recommendedSchema: 'otel-flat',
      };
    case 'datadog':
      return {
        http: preserveInternalTargetAllowance(translateOtelDatadogExporter(outputId, config, warnings)),
        recommendedSchema: 'ecs',
      };
    case 'splunk_hec':
      return {
        http: preserveInternalTargetAllowance(translateOtelSplunkExporter(outputId, config, warnings)),
      };
    case 'elasticsearch':
      return {
        http: preserveInternalTargetAllowance(translateOtelElasticExporter(outputId, config, warnings)),
      };
    case 'loki':
      return {
        http: preserveInternalTargetAllowance(translateOtelLokiExporter(outputId, config, warnings)),
      };
    default:
      warnings.push(`Skipped exporter "${exporterRef}" because Aetheros only imports OTLP/HTTP, Datadog, Splunk HEC, Elasticsearch, and Loki log exporters.`);
      return null;
  }
}

function normalizeOtelExporterType(exporterRef: string): string {
  const base = exporterRef.split('/')[0]?.trim().toLowerCase() ?? '';
  if (base === 'otlphttp') {
    return 'otlp_http';
  }
  return base;
}

function translateOtelHttpExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): OtlpOutputConfig {
  const url = resolveOtelLogsEndpoint(config);
  if (!url) {
    throw new Error(`OTLP/HTTP exporter "${outputId}" is missing endpoint or logs_endpoint`);
  }

  const { headers, auth } = extractHeaderAndAuthConfig(
    readStringRecord(config.headers),
  );
  const compression = normalizeCompression(config.compression, warnings, `exporter "${outputId}"`);

  const output: OtlpOutputConfig = {
    id: outputId,
    url,
    protocol: 'http/json',
    ...(headers ? { headers } : {}),
    ...(auth ? { auth } : {}),
    ...(compression ? { compression } : {}),
  };

  const tls = mapOtelTlsConfig(config.tls);
  if (tls) {
    output.tls = tls;
  }

  if (typeof config.auth === 'string' || typeof config.authenticator === 'string') {
    warnings.push(`OTLP exporter "${outputId}" references an authenticator extension that Aetheros could not import automatically. Review auth before applying.`);
  }

  return output;
}

function translateLegacyOtelExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): OtlpOutputConfig {
  const url = resolveOtelLogsEndpoint(config);
  if (!url) {
    warnings.push(`Skipped exporter "${outputId}" because the legacy otlp exporter did not expose an HTTP logs endpoint Aetheros can use.`);
    throw new Error(`Legacy otlp exporter "${outputId}" is missing an HTTP logs endpoint`);
  }

  warnings.push(`Importer treated OpenTelemetry exporter "${outputId}" as OTLP/HTTP. Review the collector protocol because legacy otlp exporters often default to gRPC.`);
  return translateOtelHttpExporter(outputId, config, warnings);
}

function translateOtelDatadogExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const api = isPlainObject(config.api) ? config.api : undefined;
  if (!api) {
    throw new Error(`Datadog exporter "${outputId}" is missing its api configuration`);
  }

  const apiKeyReference = readSecretReference(api.key);
  if (!apiKeyReference) {
    throw new Error(`Datadog exporter "${outputId}" is missing api.key`);
  }

  const site = typeof api.site === 'string' && api.site.trim().length > 0
    ? api.site.trim()
    : 'datadoghq.com';

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'datadog',
    url: `https://http-intake.logs.${site}/api/v2/logs`,
    compression: 'gzip',
    datadog: {
      ...(apiKeyReference.env ? { apiKeyEnv: apiKeyReference.env } : { apiKey: apiKeyReference.inline }),
      ...(typeof config.hostname === 'string' && config.hostname.trim().length > 0 ? { host: config.hostname.trim() } : {}),
    },
  };

  const tls = mapOtelTlsConfig(api.tls ?? config.tls);
  if (tls) {
    output.tls = tls;
  }

  if (config.sending_queue !== undefined) {
    warnings.push(`Datadog exporter "${outputId}" used collector sending_queue settings that Aetheros did not translate. Review delivery queue defaults before applying.`);
  }

  return output;
}

function translateOtelSplunkExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const endpoint = readTrimmedString(config.endpoint);
  if (!endpoint) {
    throw new Error(`Splunk HEC exporter "${outputId}" is missing endpoint`);
  }

  const tokenReference = readSecretReference(config.token);
  if (!tokenReference) {
    throw new Error(`Splunk HEC exporter "${outputId}" is missing token`);
  }

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'splunk-hec',
    url: endpoint,
    auth: {
      type: 'header',
      header: 'authorization',
      scheme: 'Splunk',
      ...(tokenReference.env ? { valueEnv: tokenReference.env } : { value: tokenReference.inline }),
    },
    ...(config.disable_compression === true ? { compression: 'none' } : { compression: 'gzip' }),
    profileConfig: compactObject({
      source: readTrimmedString(config.source),
      sourcetype: readTrimmedString(config.sourcetype),
      index: readTrimmedString(config.index),
    }),
  };

  const tls = mapSplunkTlsConfig(config, warnings, outputId);
  if (tls) {
    output.tls = tls;
  }

  return output;
}

function translateOtelElasticExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const endpoint = resolveElasticEndpoint(config, warnings, outputId);
  if (!endpoint) {
    throw new Error(`Elasticsearch exporter "${outputId}" is missing endpoint`);
  }
  const compression = normalizeCompression(config.compression, warnings, `exporter "${outputId}"`);

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'elastic',
    url: ensurePathSuffix(endpoint, '/_bulk'),
    compression: compression ?? 'gzip',
    profileConfig: compactObject({
      pipeline: readTrimmedString(config.pipeline),
      index: readTrimmedString(config.logs_index),
    }),
  };

  const auth = mapElasticAuthConfig(config, warnings, outputId);
  if (auth) {
    output.auth = auth;
  }

  const tls = mapOtelTlsConfig(config.tls);
  if (tls) {
    output.tls = tls;
  }

  if (config.cloudid !== undefined || config.cloud_id !== undefined) {
    warnings.push(`Elasticsearch exporter "${outputId}" uses cloud-id settings that Aetheros did not translate. Review the destination URL manually before applying.`);
  }

  return output;
}

function translateOtelLokiExporter(
  outputId: string,
  config: Record<string, unknown>,
  warnings: string[],
): HttpOutputConfig {
  const endpoint = readTrimmedString(config.endpoint);
  if (!endpoint) {
    throw new Error(`Loki exporter "${outputId}" is missing endpoint`);
  }

  const rawHeaders = readStringRecord(config.headers);
  const headers = rawHeaders ? { ...rawHeaders } : undefined;
  const tenantHeader = headers ? takeHeaderValue(headers, ['x-scope-orgid']) : undefined;

  const output: HttpOutputConfig = {
    id: outputId,
    profile: 'loki',
    url: endpoint,
    ...(headers && Object.keys(headers).length > 0 ? { headers } : {}),
    profileConfig: compactObject({
      ...(tenantHeader ? { tenantId: tenantHeader } : {}),
    }),
  };

  const authExtract = extractHeaderAndAuthConfig(headers);
  if (authExtract.auth) {
    output.auth = authExtract.auth;
  }
  if (authExtract.headers && Object.keys(authExtract.headers).length > 0) {
    output.headers = authExtract.headers;
  } else if (!output.headers || Object.keys(output.headers).length === 0) {
    delete output.headers;
  }

  if (config.default_labels_enabled !== undefined) {
    warnings.push(`Loki exporter "${outputId}" configures default_labels_enabled, which Aetheros could not translate directly from the exporter settings alone.`);
  }

  return output;
}

function resolveElasticEndpoint(
  config: Record<string, unknown>,
  warnings: string[],
  outputId: string,
): string | null {
  const endpoint = readTrimmedString(config.endpoint);
  if (endpoint) {
    return endpoint;
  }

  if (Array.isArray(config.endpoints)) {
    const first = config.endpoints.find((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0);
    if (first) {
      if (config.endpoints.length > 1) {
        warnings.push(`Elasticsearch exporter "${outputId}" declared multiple endpoints. Aetheros imported only the first endpoint.`);
      }
      return first.trim();
    }
  }

  return null;
}

function mapElasticAuthConfig(
  config: Record<string, unknown>,
  warnings: string[],
  outputId: string,
): TransportAuthConfig | null {
  const username = readSecretReference(config.user);
  const password = readSecretReference(config.password);
  if (username && password) {
    return {
      type: 'basic',
      ...(username.env ? { usernameEnv: username.env } : { username: username.inline }),
      ...(password.env ? { passwordEnv: password.env } : { password: password.inline }),
    };
  }

  if (username || password) {
    warnings.push(`Elasticsearch exporter "${outputId}" only partially defined basic auth. Aetheros skipped the incomplete credentials.`);
  }

  const apiKey = readSecretReference(config.api_key);
  if (apiKey) {
    return {
      type: 'header',
      header: 'authorization',
      scheme: 'ApiKey',
      ...(apiKey.env ? { valueEnv: apiKey.env } : { value: apiKey.inline }),
    };
  }

  return null;
}

function mapSplunkTlsConfig(
  config: Record<string, unknown>,
  warnings: string[],
  outputId: string,
): TransportTlsConfig | undefined {
  const tls = mapOtelTlsConfig({
    insecure_skip_verify: config.insecure_skip_verify,
    ca_file: config.ca_file,
    cert_file: config.cert_file,
    key_file: config.key_file,
  });

  if (config.max_content_length_logs !== undefined) {
    warnings.push(`Splunk exporter "${outputId}" uses payload-size settings that Aetheros did not import. Review delivery batching after import.`);
  }

  return tls;
}

export function exportOtelCollectorConfig(
  config: LoggingConfig,
  warnings: string[],
): Record<string, unknown> {
  const exporters: Record<string, unknown> = {};
  const exporterOrder: string[] = [];

  for (const output of config.outputs?.otlp ?? []) {
    if (output.enabled === false) {
      continue;
    }

    const exporterName = `otlp_http/${normalizeId(output.id ?? 'otlp')}`;
    const tls = buildOtelTlsExport(output.tls, warnings, exporterName);
    const exporter = compactObject({
      logs_endpoint: output.url,
      headers: buildOtelHeaderExport(output.headers, output.auth, warnings, exporterName),
      compression: output.compression,
      tls,
    });

    exporters[exporterName] = exporter;
    exporterOrder.push(exporterName);
  }

  for (const output of config.outputs?.http ?? []) {
    if (output.enabled === false) {
      continue;
    }

    const profile = (output.profile ?? 'generic').toLowerCase();
    const exporterName = buildOtelExporterName(profile, output.id);
    const exporter = exportHttpOutputToOtel(profile, exporterName, output, warnings);
    if (!exporter) {
      continue;
    }

    exporters[exporterName] = exporter;
    exporterOrder.push(exporterName);
  }

  if (exporterOrder.length === 0) {
    throw new Error('The current logging config does not include any outputs that Aetheros can export as an OpenTelemetry Collector fragment');
  }

  if (Array.isArray(config.outputs?.sinks) && config.outputs.sinks.some((sink) => sink.enabled !== false)) {
    warnings.push('Aetheros sink outputs were omitted from the OTel export because Collector exporter equivalents are not available for sink-backed delivery.');
  }

  return {
    exporters,
    service: {
      pipelines: {
        logs: {
          exporters: exporterOrder,
        },
      },
    },
  };
}

function buildOtelExporterName(profile: string, outputId: string | undefined): string {
  const normalizedId = normalizeId(outputId ?? profile);
  switch (profile) {
    case 'datadog':
      return `datadog/${normalizedId}`;
    case 'splunk-hec':
      return `splunk_hec/${normalizedId}`;
    case 'elastic':
      return `elasticsearch/${normalizedId}`;
    case 'loki':
      return `loki/${normalizedId}`;
    default:
      return `${profile}/${normalizedId}`;
  }
}

function exportHttpOutputToOtel(
  profile: string,
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> | null {
  switch (profile) {
    case 'datadog':
      return exportDatadogOutputToOtel(exporterName, output, warnings);
    case 'splunk-hec':
      return exportSplunkOutputToOtel(exporterName, output, warnings);
    case 'elastic':
      return exportElasticOutputToOtel(exporterName, output, warnings);
    case 'loki':
      return exportLokiOutputToOtel(exporterName, output, warnings);
    default:
      warnings.push(`Skipped HTTP output "${output.id ?? exporterName}" in the OTel export because Aetheros's generic/custom HTTP profiles do not have a standard Collector exporter equivalent.`);
      return null;
  }
}

function exportDatadogOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> | null {
  const apiKey = buildSecretReference(output.datadog?.apiKeyEnv, output.datadog?.apiKey);
  if (!apiKey) {
    warnings.push(`Datadog output "${output.id ?? exporterName}" is missing an API key reference, so the exported Collector fragment does not include api.key.`);
  }

  const siteFromUrl = resolveDatadogSite(output.url);
  if (readTrimmedString(output.url) && !siteFromUrl) {
    warnings.push(`Datadog output "${output.id ?? exporterName}" uses a custom URL that the Collector export could not reproduce, so Aetheros omitted that exporter rather than exporting a misleading default Datadog site.`);
    return null;
  }

  const site = siteFromUrl ?? readTrimmedString(output.datadog?.site);
  const api = compactObject({
    ...(apiKey
      ? { key: renderSecretReference(apiKey) }
      : {}),
    ...(site ? { site } : {}),
  });

  maybeWarnAboutRouting(output, warnings, exporterName);

  return compactObject({
    ...(Object.keys(api).length > 0 ? { api } : {}),
    hostname: readTrimmedString(output.datadog?.host),
  });
}

function exportSplunkOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> {
  const token = resolveSplunkToken(output.auth);
  if (!token) {
    warnings.push(`Splunk HEC output "${output.id ?? exporterName}" does not expose a token in a directly exportable form. Review the exported token manually.`);
  }
  const tls = buildSplunkTlsExport(output.tls, warnings, exporterName);

  maybeWarnAboutRouting(output, warnings, exporterName);

  return compactObject({
    endpoint: output.url,
    ...(token ? { token: renderSecretReference(token) } : {}),
    ...(output.profileConfig && isPlainObject(output.profileConfig) ? {
      source: readTrimmedString(output.profileConfig.source),
      sourcetype: readTrimmedString(output.profileConfig.sourcetype),
      index: readTrimmedString(output.profileConfig.index),
    } : {}),
    ...(output.compression === 'none' ? { disable_compression: true } : {}),
    ...(tls ? { tls } : {}),
  });
}

function exportElasticOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> {
  maybeWarnAboutRouting(output, warnings, exporterName);

  const profileConfig = isPlainObject(output.profileConfig) ? output.profileConfig : undefined;
  const auth = exportElasticAuth(output.auth, warnings, exporterName);
  const tls = buildOtelTlsExport(output.tls, warnings, exporterName);

  if (profileConfig?.dataStream) {
    warnings.push(`Elastic output "${output.id ?? exporterName}" uses Aetheros dataStream routing. The Collector export keeps the endpoint/auth settings but does not fully reproduce Aetheros's data-stream shaping semantics.`);
  }

  return compactObject({
    endpoint: stripBulkPath(output.url),
    ...(profileConfig ? {
      pipeline: readTrimmedString(profileConfig.pipeline),
      logs_index: readTrimmedString(profileConfig.index),
    } : {}),
    ...(output.compression ? { compression: output.compression } : {}),
    ...auth,
    ...(tls ? { tls } : {}),
  });
}

function exportLokiOutputToOtel(
  exporterName: string,
  output: HttpOutputConfig,
  warnings: string[],
): Record<string, unknown> {
  maybeWarnAboutRouting(output, warnings, exporterName);

  const headers = buildOtelHeaderExport(output.headers, output.auth, warnings, exporterName);
  const profileConfig = isPlainObject(output.profileConfig) ? output.profileConfig : undefined;

  if (profileConfig?.labels || profileConfig?.labelFields) {
    warnings.push(`Loki output "${output.id ?? exporterName}" uses Aetheros label settings that were not fully exported because Collector Loki label promotion relies on processors and attribute hints.`);
  }

  if (profileConfig?.tenantId && (!headers || !('X-Scope-OrgID' in headers))) {
    const nextHeaders = { ...(headers ?? {}), 'X-Scope-OrgID': String(profileConfig.tenantId) };
    return compactObject({
      endpoint: output.url,
      headers: nextHeaders,
    });
  }

  return compactObject({
    endpoint: output.url,
    ...(headers ? { headers } : {}),
  });
}

function exportElasticAuth(
  auth: HttpOutputConfig['auth'],
  warnings: string[],
  exporterName: string,
): Record<string, unknown> {
  if (!auth) {
    return {};
  }

  if (auth.type === 'basic') {
    const username = buildSecretReference(auth.usernameEnv, auth.username);
    const password = buildSecretReference(auth.passwordEnv, auth.password);
    if (!username || !password) {
      warnings.push(`Elastic output "${exporterName}" has incomplete basic auth, so the Collector export omitted those credentials.`);
      return {};
    }

    return {
      user: renderSecretReference(username),
      password: renderSecretReference(password),
    };
  }

  if (auth.type === 'header' && auth.header.toLowerCase() === 'authorization' && (auth.scheme ?? '').toLowerCase() === 'apikey') {
    const value = buildSecretReference(auth.valueEnv, auth.value);
    return value ? { api_key: renderSecretReference(value) } : {};
  }

  warnings.push(`Elastic output "${exporterName}" uses auth settings that the Collector export could not express directly. Review the destination credentials manually.`);
  return {};
}

function buildOtelHeaderExport(
  headers: Record<string, string> | undefined,
  auth: HttpOutputConfig['auth'] | OtlpOutputConfig['auth'],
  warnings: string[],
  exporterName: string,
): Record<string, string> | undefined {
  const nextHeaders = headers ? { ...headers } : {};

  if (auth?.type === 'bearer') {
    const token = buildSecretReference(auth.tokenEnv, auth.token);
    if (token) {
      nextHeaders[auth.header ?? 'Authorization'] = `${auth.scheme ?? 'Bearer'} ${renderSecretReference(token)}`.trim();
    } else {
      warnings.push(`Output "${exporterName}" used bearer auth, but the token could not be exported cleanly.`);
    }
  } else if (auth?.type === 'header') {
    const value = buildSecretReference(auth.valueEnv, auth.value);
    if (value) {
      nextHeaders[auth.header] = auth.scheme
        ? `${auth.scheme} ${renderSecretReference(value)}`.trim()
        : renderSecretReference(value);
    } else {
      warnings.push(`Output "${exporterName}" used header auth, but the header value could not be exported cleanly.`);
    }
  } else if (auth?.type === 'basic') {
    warnings.push(`Output "${exporterName}" used basic auth. The OTel export omitted it because Collector basic-auth export requires a separate extension definition.`);
  }

  return Object.keys(nextHeaders).length > 0 ? nextHeaders : undefined;
}

function buildOtelTlsExport(
  tls: TransportTlsConfig | undefined,
  warnings: string[],
  exporterName: string,
): Record<string, unknown> | undefined {
  if (!tls) {
    return undefined;
  }

  maybeWarnAboutUnsupportedTlsExport(tls, warnings, exporterName);

  return compactObject({
    ...(tls.verify === false ? { insecure_skip_verify: true } : {}),
    ca_file: tls.caFile,
    cert_file: tls.certFile,
    key_file: tls.keyFile,
    server_name_override: tls.serverName,
  });
}

function buildSplunkTlsExport(
  tls: TransportTlsConfig | undefined,
  warnings: string[],
  exporterName: string,
): Record<string, unknown> | undefined {
  if (!tls) {
    return undefined;
  }

  maybeWarnAboutUnsupportedTlsExport(tls, warnings, exporterName);

  return compactObject({
    insecure_skip_verify: tls.verify === false ? true : undefined,
    ca_file: tls.caFile,
    cert_file: tls.certFile,
    key_file: tls.keyFile,
  });
}

function maybeWarnAboutUnsupportedTlsExport(
  tls: TransportTlsConfig,
  warnings: string[],
  exporterName: string,
): void {
  const omittedFields = [
    'ca',
    'caEnv',
    'cert',
    'certEnv',
    'key',
    'keyEnv',
    'passphrase',
    'passphraseEnv',
    'passphraseFile',
  ].filter((field) => {
    const value = tls[field as keyof TransportTlsConfig];
    return typeof value === 'string' && value.trim().length > 0;
  });

  if (omittedFields.length > 0) {
    warnings.push(`Output "${exporterName}" uses TLS fields (${omittedFields.join(', ')}) that the Collector export could not express directly. Review TLS material manually.`);
  }
}

function resolveDatadogSite(url: string | undefined): string | undefined {
  if (!url) {
    return undefined;
  }

  try {
    const parsed = new URL(url);
    const host = parsed.hostname;
    if (host.startsWith('http-intake.logs.')) {
      return host.slice('http-intake.logs.'.length);
    }
  } catch {
    return undefined;
  }

  return undefined;
}

function resolveSplunkToken(auth: HttpOutputConfig['auth']): SecretReference | null {
  if (!auth || auth.type !== 'header' || auth.header.toLowerCase() !== 'authorization' || (auth.scheme ?? '').toLowerCase() !== 'splunk') {
    return null;
  }

  return buildSecretReference(auth.valueEnv, auth.value);
}

function stripBulkPath(url: string | undefined): string | undefined {
  if (!url) {
    return url;
  }

  try {
    const parsed = new URL(url);
    if (parsed.pathname.endsWith('/_bulk')) {
      parsed.pathname = parsed.pathname.slice(0, -'/_bulk'.length) || '/';
    }
    return parsed.toString().replace(/\/$/, '');
  } catch {
    return url;
  }
}

function resolveOtelLogsEndpoint(config: Record<string, unknown>): string | null {
  const logsEndpoint = readTrimmedString(config.logs_endpoint);
  if (logsEndpoint) {
    return logsEndpoint;
  }

  const baseEndpoint = readTrimmedString(config.endpoint);
  if (!baseEndpoint) {
    return null;
  }

  return ensurePathSuffix(baseEndpoint, '/v1/logs');
}

function maybeWarnAboutRouting(
  output: HttpOutputConfig,
  warnings: string[],
  exporterName: string,
): void {
  if (output.routing) {
    warnings.push(`Output "${output.id ?? exporterName}" has Aetheros routing filters that were not exported because Collector routing requires separate processors/connectors.`);
  }
}
