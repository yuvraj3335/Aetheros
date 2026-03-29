import type { TransportAuthConfig } from './transports.js';
import type { SecretComponentPostureRuntimeState } from './secret-posture.js';

const REDACTED_SECRET = '[REDACTED]';
const SENSITIVE_HEADER_PATTERN = /(^|[-_])(authorization|token|secret|api[-_]?key|apikey|password)($|[-_])/i;
const HEADER_NAME_PATTERN = /^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/;

export interface TransportAuthRuntimeState {
  type: TransportAuthConfig['type'];
  header: string;
  scheme?: string;
  sources: Record<string, string>;
}

export interface PreparedTransportAuth {
  headers: Record<string, string>;
  auth?: TransportAuthRuntimeState;
  posture?: SecretComponentPostureRuntimeState;
}

interface SecretValueResolution {
  ready: boolean;
  value?: string;
  source?: string;
  reference?: {
    field: string;
    source: string;
    status: 'resolved' | 'missing' | 'error';
    message?: string;
  };
  issues: Array<{ code: string; severity: 'warning' | 'error'; message: string }>;
  remediation: string[];
}

export function cloneTransportAuthConfig(
  config: TransportAuthConfig | undefined,
): TransportAuthConfig | undefined {
  if (!config) {
    return undefined;
  }

  return { ...config };
}

export function prepareTransportAuthHeaders(
  headers: Record<string, string> | undefined,
  auth: TransportAuthConfig | undefined,
  label: string,
  options: {
    required?: boolean;
    strict?: boolean;
  } = {},
): PreparedTransportAuth {
  const resolvedHeaders = { ...(headers ?? {}) };
  const inspection = inspectTransportAuth(auth, `${label}.auth`, options);

  if (!inspection) {
    return { headers: resolvedHeaders };
  }

  if (inspection.header) {
    const conflictingHeader = findHeaderKey(resolvedHeaders, inspection.header);
    if (conflictingHeader) {
      throw new Error(
        `${label}.headers contains "${conflictingHeader}", which conflicts with ${label}.auth.header "${inspection.header}"`,
      );
    }
  }

  if (inspection.value !== undefined && inspection.header) {
    resolvedHeaders[inspection.header] = inspection.value;
  }

  return {
    headers: resolvedHeaders,
    auth: inspection.auth,
    posture: inspection.posture,
  };
}

export function inspectTransportAuthPosture(
  config: TransportAuthConfig | undefined,
  label: string,
  options: {
    required?: boolean;
  } = {},
): SecretComponentPostureRuntimeState | undefined {
  return inspectTransportAuth(config, label, options)?.posture;
}

export function sanitizeTransportAuthConfig(
  config: TransportAuthConfig | undefined,
): TransportAuthConfig | undefined {
  if (!config) {
    return undefined;
  }

  if (config.type === 'bearer') {
    return {
      ...config,
      token: config.token ? REDACTED_SECRET : undefined,
    };
  }

  if (config.type === 'basic') {
    return {
      ...config,
      username: config.username ? REDACTED_SECRET : undefined,
      password: config.password ? REDACTED_SECRET : undefined,
    };
  }

  return {
    ...config,
    value: config.value ? REDACTED_SECRET : undefined,
  };
}

export function sanitizeHeaderRecord(
  headers: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!headers) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [
      key,
      isSensitiveHeaderName(key) ? REDACTED_SECRET : value,
    ]),
  );
}

export function isSensitiveHeaderName(name: string): boolean {
  return SENSITIVE_HEADER_PATTERN.test(name.trim());
}

function inspectTransportAuth(
  config: TransportAuthConfig | undefined,
  label: string,
  options: {
    required?: boolean;
    strict?: boolean;
  },
): {
  header?: string;
  value?: string;
  auth?: TransportAuthRuntimeState;
  posture?: SecretComponentPostureRuntimeState;
} | undefined {
  if (!config) {
    if (options.required) {
      return {
        posture: {
          component: 'auth',
          status: 'degraded',
          ready: false,
          summary: 'Authentication is required but no credentials are configured',
          issues: [
            {
              code: 'auth-required',
              severity: 'error',
              message: 'Provide transport authentication for this destination before expecting successful delivery.',
            },
          ],
          references: [],
          remediation: ['Add transport auth credentials and reapply the logging config.'],
        },
      };
    }

    return undefined;
  }

  if (config.type === 'bearer') {
    const header = normalizeHeaderName(config.header ?? 'authorization', `${label}.header`);
    const scheme = normalizeAuthScheme(config.scheme ?? 'Bearer', `${label}.scheme`);
    const token = resolveSecretValue(
      { inlineValue: config.token, envName: config.tokenEnv },
      `${label}.token`,
      'token',
      options.strict === true,
    );
    return buildAuthInspection('bearer', header, scheme, { token }, (resolved) => `${scheme} ${resolved.token}`);
  }

  if (config.type === 'basic') {
    const header = normalizeHeaderName(config.header ?? 'authorization', `${label}.header`);
    const username = resolveSecretValue(
      { inlineValue: config.username, envName: config.usernameEnv },
      `${label}.username`,
      'username',
      options.strict === true,
    );
    const password = resolveSecretValue(
      { inlineValue: config.password, envName: config.passwordEnv },
      `${label}.password`,
      'password',
      options.strict === true,
    );
    return buildAuthInspection('basic', header, 'Basic', { username, password }, (resolved) => {
      const encoded = Buffer.from(`${resolved.username}:${resolved.password}`, 'utf-8').toString('base64');
      return `Basic ${encoded}`;
    });
  }

  if (config.type === 'header') {
    const header = normalizeHeaderName(config.header, `${label}.header`);
    const scheme = config.scheme === undefined
      ? undefined
      : normalizeAuthScheme(config.scheme, `${label}.scheme`);
    const value = resolveSecretValue(
      { inlineValue: config.value, envName: config.valueEnv },
      `${label}.value`,
      'value',
      options.strict === true,
    );
    return buildAuthInspection('header', header, scheme, { value }, (resolved) => (
      scheme ? `${scheme} ${resolved.value}` : resolved.value
    ));
  }

  throw new Error(`${label}.type must be "bearer", "basic", or "header"`);
}

function buildAuthInspection(
  type: TransportAuthConfig['type'],
  header: string,
  scheme: string | undefined,
  values: Record<string, SecretValueResolution>,
  buildHeaderValue: (resolved: Record<string, string>) => string,
): {
  header: string;
  value?: string;
  auth?: TransportAuthRuntimeState;
  posture: SecretComponentPostureRuntimeState;
} {
  const references = Object.values(values)
    .filter((value) => value.reference !== undefined)
    .map((value) => ({ ...value.reference! }));
  const issues = Object.values(values).flatMap((value) => value.issues.map((issue) => ({ ...issue })));
  const remediation = [...new Set(Object.values(values).flatMap((value) => value.remediation))];
  const ready = issues.length === 0;
  const sources = Object.fromEntries(
    Object.entries(values)
      .filter(([, value]) => value.source !== undefined)
      .map(([key, value]) => [key, value.source!]),
  );

  return {
    header,
    value: ready
      ? buildHeaderValue(
        Object.fromEntries(
          Object.entries(values).map(([key, value]) => [key, value.value!]),
        ),
      )
      : undefined,
    auth: ready
      ? {
        type,
        header,
        scheme,
        sources,
      }
      : undefined,
    posture: {
      component: 'auth',
      status: ready ? 'healthy' : 'degraded',
      ready,
      summary: ready
        ? 'Authentication secret references are healthy'
        : `${issues.length} authentication secret issue${issues.length === 1 ? '' : 's'} need attention`,
      issues,
      references,
      remediation,
    },
  };
}

function resolveSecretValue(
  selection: {
    inlineValue: string | undefined;
    envName: string | undefined;
  },
  label: string,
  field: string,
  strict: boolean,
): SecretValueResolution {
  const hasInline = typeof selection.inlineValue === 'string' && selection.inlineValue.length > 0;
  const hasEnv = typeof selection.envName === 'string' && selection.envName.trim().length > 0;

  if (hasInline && hasEnv) {
    throw new Error(`${label} and ${label}Env cannot both be set`);
  }

  if (hasInline) {
    return {
      ready: true,
      value: selection.inlineValue!,
      source: 'inline',
      reference: {
        field,
        source: 'inline',
        status: 'resolved',
      },
      issues: [],
      remediation: [],
    };
  }

  if (!hasEnv) {
    if (strict) {
      throw new Error(`${label} or ${label}Env must be set`);
    }

    return {
      ready: false,
      reference: {
        field,
        source: 'not-configured',
        status: 'missing',
        message: 'No inline value or environment variable is configured',
      },
      issues: [
        {
          code: 'auth-missing',
          severity: 'error',
          message: `Configure ${field} inline or via ${label}Env.`,
        },
      ],
      remediation: [`Set ${field} inline or reference an environment variable for ${label}.`],
    };
  }

  const normalizedEnvName = selection.envName!.trim();
  const envSource = `env:${normalizedEnvName}`;
  const envValue = process.env[normalizedEnvName];
  if (!envValue) {
    if (strict) {
      throw new Error(`${label}Env references missing or empty environment variable "${normalizedEnvName}"`);
    }

    return {
      ready: false,
      source: envSource,
      reference: {
        field,
        source: envSource,
        status: 'missing',
        message: `Environment variable "${normalizedEnvName}" is missing or empty`,
      },
      issues: [
        {
          code: 'missing-env',
          severity: 'error',
          message: `Environment variable "${normalizedEnvName}" is missing or empty.`,
        },
      ],
      remediation: [`Set environment variable "${normalizedEnvName}" and reapply the logging config.`],
    };
  }

  return {
    ready: true,
    value: envValue,
    source: envSource,
    reference: {
      field,
      source: envSource,
      status: 'resolved',
    },
    issues: [],
    remediation: [],
  };
}

function normalizeHeaderName(value: string | undefined, label: string): string {
  if (!value || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }

  const normalized = value.trim().toLowerCase();
  if (!HEADER_NAME_PATTERN.test(normalized)) {
    throw new Error(`${label} must be a valid HTTP header name`);
  }

  return normalized;
}

function normalizeAuthScheme(value: string | undefined, label: string): string {
  if (!value || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string when provided`);
  }

  return value.trim();
}

function findHeaderKey(headers: Record<string, string>, expectedHeader: string): string | undefined {
  const normalized = expectedHeader.toLowerCase();
  return Object.keys(headers).find((header) => header.toLowerCase() === normalized);
}
