import {
  resolveHttpOutputs,
  type ResolvedHttpOutputConfig,
} from '../http-delivery.js';
import { cloneTransportAuthConfig } from '../transport-auth.js';
import { cloneTransportTlsConfig } from '../transport-security.js';
import {
  cloneValue,
  isPlainObject,
  isStringRecord,
} from '../shared.js';
import { type ResolvedLoggingSinkConfig } from '../sinks.js';
import {
  readTransportAuthConfig,
  readTransportTlsConfig,
  type OutputRoutingConfig,
} from '../transports.js';
import type { BufferedHttpSinkConfigShape } from './types.js';

function isHttpOutputFormat(value: unknown): value is NonNullable<BufferedHttpSinkConfigShape['format']> {
  return value === 'json' || value === 'json-array' || value === 'ndjson';
}

function isCompressionFormat(value: unknown): value is NonNullable<BufferedHttpSinkConfigShape['compression']> {
  return value === 'none' || value === 'gzip';
}

export function readBufferedHttpSinkConfig(config: Record<string, unknown>): BufferedHttpSinkConfigShape {
  return {
    url: typeof config.url === 'string' && config.url.trim().length > 0 ? config.url : undefined,
    allowInternalTargets: typeof config.allowInternalTargets === 'boolean' ? config.allowInternalTargets : undefined,
    format: isHttpOutputFormat(config.format) ? config.format : undefined,
    headers: isStringRecord(config.headers) ? { ...config.headers } : undefined,
    auth: cloneTransportAuthConfig(readTransportAuthConfig(config.auth)),
    tls: cloneTransportTlsConfig(readTransportTlsConfig(config.tls)),
    timeoutMs: typeof config.timeoutMs === 'number' && Number.isFinite(config.timeoutMs) ? config.timeoutMs : undefined,
    compression: isCompressionFormat(config.compression) ? config.compression : undefined,
    profileConfig: isPlainObject(config.profileConfig) ? cloneValue(config.profileConfig) : undefined,
  };
}

export function resolveBufferedHttpSinkOutput(sink: ResolvedLoggingSinkConfig): ResolvedHttpOutputConfig | null {
  if (sink.type !== 'buffered-http') {
    return null;
  }

  const config = readBufferedHttpSinkConfig(sink.config);
  if (!config.url) {
    return null;
  }

  return resolveHttpOutputs([{
    id: sink.id,
    enabled: sink.enabled,
    profile: sink.profile ?? 'generic',
    routing: sink.routing as OutputRoutingConfig,
    url: config.url,
    allowInternalTargets: config.allowInternalTargets,
    format: config.format,
    headers: config.headers,
    auth: config.auth,
    tls: config.tls,
    timeoutMs: config.timeoutMs,
    compression: config.compression,
    profileConfig: config.profileConfig,
  }])[0] ?? null;
}
