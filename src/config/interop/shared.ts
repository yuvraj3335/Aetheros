import { parse as parseYaml } from 'yaml';
import type {
  HttpOutputConfig,
  OtlpOutputConfig,
  TransportAuthConfig,
  TransportTlsConfig,
} from '../../plugins/logging/transports.js';
import { isInternalTargetHost } from '../../utils/target-url-validation.js';

export type RecommendedSchemaProfile = 'ecs' | 'otel-flat';
export type SecretReference = { env?: string; inline?: string };

const ENV_PLACEHOLDER_PATTERN = /^\$\{(?:env:)?([A-Za-z_][A-Za-z0-9_]*)\}$/;
const YAML_ALIAS_LIMIT = 50;

export function parseYamlDocument(content: string): unknown {
  let parsed: unknown;
  try {
    parsed = parseYaml(content, {
      maxAliasCount: YAML_ALIAS_LIMIT,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`YAML parse failed: ${message}`, { cause: error });
  }

  if (parsed === undefined) {
    return {};
  }
  return parsed;
}

export function parseJsonDocument(content: string): unknown {
  try {
    return JSON.parse(content) as unknown;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON';
    throw new Error(`JSON parse failed: ${message}`, { cause: error });
  }
}

export function readStringRecord(value: unknown): Record<string, string> | undefined {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const result = Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => typeof entry === 'string' && entry.trim().length > 0)
      .map(([key, entry]) => [key, (entry as string).trim()]),
  );

  return Object.keys(result).length > 0 ? result : undefined;
}

export function readTrimmedString(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

export function normalizeId(value: string): string {
  const normalized = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return normalized || 'imported-output';
}

export function readBooleanish(value: unknown): boolean | undefined {
  if (typeof value === 'boolean') {
    return value;
  }
  if (typeof value !== 'string') {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'true' || normalized === 'on' || normalized === 'yes') {
    return true;
  }
  if (normalized === 'false' || normalized === 'off' || normalized === 'no') {
    return false;
  }

  return undefined;
}

export function compactObject<TValue extends Record<string, unknown>>(value: TValue): TValue {
  return Object.fromEntries(
    Object.entries(value).filter(([, entry]) => {
      if (entry === undefined || entry === null) {
        return false;
      }
      if (Array.isArray(entry)) {
        return entry.length > 0;
      }
      if (typeof entry === 'object') {
        return Object.keys(entry).length > 0;
      }
      return true;
    }),
  ) as TValue;
}

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function cloneValue<TValue>(value: TValue): TValue {
  return JSON.parse(JSON.stringify(value)) as TValue;
}

export function normalizeCompression(
  value: unknown,
  warnings: string[],
  label: string,
): HttpOutputConfig['compression'] | undefined {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const normalized = value.trim().toLowerCase();
  if (normalized === 'gzip') {
    return 'gzip';
  }
  if (normalized === 'none') {
    return 'none';
  }

  warnings.push(`${label} declared compression=${value}, which Aetheros did not recognize. Review compression manually.`);
  return undefined;
}

export function extractHeaderAndAuthConfig(
  rawHeaders: Record<string, string> | undefined,
): {
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
} {
  if (!rawHeaders || Object.keys(rawHeaders).length === 0) {
    return {};
  }

  const headers = { ...rawHeaders };
  const authorization = takeHeaderValue(headers, ['authorization']);
  if (!authorization) {
    return {
      headers,
    };
  }

  const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (bearerMatch) {
    const tokenReference = readSecretReference(bearerMatch[1]);
    if (tokenReference) {
      return {
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        auth: {
          type: 'bearer',
          ...(tokenReference.env ? { tokenEnv: tokenReference.env } : { token: tokenReference.inline }),
        },
      };
    }
  }

  const prefixedAuthorizationMatch = authorization.match(/^(\S+)\s+(.+)$/);
  if (prefixedAuthorizationMatch) {
    const [, scheme, value] = prefixedAuthorizationMatch;
    const valueReference = readSecretReference(value);
    if (valueReference) {
      return {
        ...(Object.keys(headers).length > 0 ? { headers } : {}),
        auth: {
          type: 'header',
          header: 'authorization',
          scheme,
          ...(valueReference.env ? { valueEnv: valueReference.env } : { value: valueReference.inline }),
        },
      };
    }
  }

  const authorizationReference = readSecretReference(authorization);
  if (authorizationReference) {
    return {
      ...(Object.keys(headers).length > 0 ? { headers } : {}),
      auth: {
        type: 'header',
        header: 'authorization',
        ...(authorizationReference.env
          ? { valueEnv: authorizationReference.env }
          : { value: authorizationReference.inline }),
      },
    };
  }

  headers.authorization = authorization;
  return { headers };
}

export function takeHeaderValue(
  headers: Record<string, string>,
  keys: string[],
): string | undefined {
  for (const [headerKey, headerValue] of Object.entries(headers)) {
    if (keys.includes(headerKey.toLowerCase())) {
      delete headers[headerKey];
      return headerValue;
    }
  }

  return undefined;
}

export function ensurePathSuffix(url: string, pathSuffix: string): string {
  try {
    const parsed = new URL(url);
    if (!parsed.pathname.endsWith(pathSuffix)) {
      const basePath = parsed.pathname === '/' ? '' : parsed.pathname.replace(/\/$/, '');
      parsed.pathname = `${basePath}${pathSuffix}`;
    }
    return parsed.toString();
  } catch {
    return url.endsWith(pathSuffix) ? url : `${url.replace(/\/$/, '')}${pathSuffix}`;
  }
}

export function preserveInternalTargetAllowance<
  TOutput extends HttpOutputConfig | OtlpOutputConfig,
>(output: TOutput): TOutput {
  if (!output.url || output.allowInternalTargets === true) {
    return output;
  }

  try {
    const parsed = new URL(output.url);
    if (isInternalTargetHost(parsed.hostname)) {
      return {
        ...output,
        allowInternalTargets: true,
      };
    }
  } catch {
    return output;
  }

  return output;
}

export function mapOtelTlsConfig(tls: unknown): TransportTlsConfig | undefined {
  if (!isPlainObject(tls)) {
    return undefined;
  }

  return compactObject({
    verify: readBooleanish(tls.insecure_skip_verify) === true || readBooleanish(tls.insecure) === true ? false : undefined,
    serverName: readTrimmedString(tls.server_name_override),
    caFile: readTrimmedString(tls.ca_file),
    certFile: readTrimmedString(tls.cert_file),
    keyFile: readTrimmedString(tls.key_file),
  });
}

export function readSecretReference(value: unknown): SecretReference | null {
  const asString = typeof value === 'string' ? value.trim() : '';
  if (!asString) {
    return null;
  }

  const envMatch = asString.match(ENV_PLACEHOLDER_PATTERN);
  if (envMatch) {
    return { env: envMatch[1] };
  }

  return { inline: asString };
}

export function buildSecretReference(
  envValue: string | undefined,
  inlineValue: string | undefined,
): SecretReference | null {
  if (typeof envValue === 'string' && envValue.trim().length > 0) {
    return { env: envValue.trim() };
  }

  if (typeof inlineValue === 'string' && inlineValue.trim().length > 0) {
    return { inline: inlineValue.trim() };
  }

  return null;
}

export function renderSecretReference(reference: SecretReference): string {
  if (reference.env) {
    return `\${env:${reference.env}}`;
  }
  return reference.inline ?? '';
}
