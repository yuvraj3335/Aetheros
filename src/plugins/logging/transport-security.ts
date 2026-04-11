import fs from 'node:fs';
import path from 'node:path';
import { Agent } from 'undici';
import type { TransportTlsConfig } from './transports.js';
import type { SecretComponentPostureRuntimeState } from './secret-posture.js';
import { parseValidatedHttpUrl } from './delivery-utils.js';
import { collectSettledErrors } from './shared.js';

const REDACTED_SECRET = '[REDACTED]';

export interface TransportTlsRuntimeState {
  verify: boolean;
  serverName?: string;
  customCa: boolean;
  mtls: boolean;
  sources: Record<string, string>;
}

export interface ResolvedTransportTls {
  dispatcher: Agent;
  summary: TransportTlsRuntimeState;
}

export interface PreparedTransportTls {
  dispatcher?: Agent;
  summary?: TransportTlsRuntimeState;
  posture?: SecretComponentPostureRuntimeState;
}

export interface SecretMaterialSelection {
  inline?: string;
  env?: string;
  file?: string;
}

export interface ResolvedSecretMaterial {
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
  configured: boolean;
}

export function cloneTransportTlsConfig(
  config: TransportTlsConfig | undefined,
): TransportTlsConfig | undefined {
  if (!config) {
    return undefined;
  }

  return { ...config };
}

export function sanitizeTransportTlsConfig(
  config: TransportTlsConfig | undefined,
): TransportTlsConfig | undefined {
  if (!config) {
    return undefined;
  }

  return {
    ...config,
    ca: config.ca ? REDACTED_SECRET : undefined,
    cert: config.cert ? REDACTED_SECRET : undefined,
    key: config.key ? REDACTED_SECRET : undefined,
    passphrase: config.passphrase ? REDACTED_SECRET : undefined,
  };
}

export function resolveTransportTls(
  url: string,
  config: TransportTlsConfig | undefined,
  label: string,
): ResolvedTransportTls | undefined {
  const prepared = prepareTransportTls(url, config, label, { strict: true });
  if (!prepared?.dispatcher || !prepared.summary) {
    return undefined;
  }

  return {
    dispatcher: prepared.dispatcher,
    summary: prepared.summary,
  };
}

export function prepareTransportTls(
  url: string,
  config: TransportTlsConfig | undefined,
  label: string,
  options: {
    strict?: boolean;
    allowInternalTargets?: boolean;
  } = {},
): PreparedTransportTls | undefined {
  if (!config) {
    return undefined;
  }

  const verify = config.verify !== false;
  const serverName = normalizeOptionalString(config.serverName, `${label}.tls.serverName`);
  const ca = resolveConfiguredSecretMaterial(
    { inline: config.ca, env: config.caEnv, file: config.caFile },
    `${label}.tls.ca`,
    'ca',
    options.strict === true,
  );
  const cert = resolveConfiguredSecretMaterial(
    { inline: config.cert, env: config.certEnv, file: config.certFile },
    `${label}.tls.cert`,
    'cert',
    options.strict === true,
  );
  const key = resolveConfiguredSecretMaterial(
    { inline: config.key, env: config.keyEnv, file: config.keyFile },
    `${label}.tls.key`,
    'key',
    options.strict === true,
  );
  const passphrase = resolveConfiguredSecretMaterial(
    { inline: config.passphrase, env: config.passphraseEnv, file: config.passphraseFile },
    `${label}.tls.passphrase`,
    'passphrase',
    options.strict === true,
  );

  const issues = [
    ...ca.issues,
    ...cert.issues,
    ...key.issues,
    ...passphrase.issues,
  ];
  const remediation = [
    ...ca.remediation,
    ...cert.remediation,
    ...key.remediation,
    ...passphrase.remediation,
  ];

  if ((cert.configured && !key.configured) || (!cert.configured && key.configured)) {
    if (options.strict === true) {
      throw new Error(`${label}.tls.cert and ${label}.tls.key must be configured together for mTLS`);
    }

    issues.push({
      code: 'partial-mtls',
      severity: 'error',
      message: 'Configure TLS certificate and key together for mTLS.',
    });
    remediation.push('Configure both TLS certificate and TLS key together, or remove the partial mTLS settings.');
  }

  if (passphrase.configured && !key.configured) {
    if (options.strict === true) {
      throw new Error(`${label}.tls.passphrase requires ${label}.tls.key`);
    }

    issues.push({
      code: 'passphrase-without-key',
      severity: 'error',
      message: 'TLS passphrase requires a configured TLS key.',
    });
    remediation.push('Configure a TLS key alongside the passphrase, or remove the passphrase setting.');
  }

  const hasEffect = !verify
    || serverName !== undefined
    || ca.configured
    || cert.configured
    || key.configured
    || passphrase.configured;
  if (!hasEffect) {
    return undefined;
  }

  const parsed = parseValidatedHttpUrl(url, `${label}.url`, {
    allowInternalTargets: options.allowInternalTargets,
    allowInternalTargetsLabel: `${label}.allowInternalTargets`,
  });

  if (parsed.protocol !== 'https:') {
    throw new Error(`${label}.tls requires an https:// destination`);
  }

  const sources = Object.fromEntries(
    [
      ['ca', ca.source],
      ['cert', cert.source],
      ['key', key.source],
      ['passphrase', passphrase.source],
    ].filter((entry): entry is [string, string] => typeof entry[1] === 'string'),
  );
  const ready = issues.length === 0;
  const summary: TransportTlsRuntimeState = {
    verify,
    serverName,
    customCa: ca.configured,
    mtls: cert.configured && key.configured,
    sources,
  };
  const references = [ca, cert, key, passphrase]
    .filter((entry) => entry.reference !== undefined)
    .map((entry) => ({ ...entry.reference! }));
  const posture: SecretComponentPostureRuntimeState | undefined = references.length > 0 || issues.length > 0
    ? {
      component: 'tls' as const,
      status: ready ? 'healthy' : 'degraded',
      ready,
      summary: ready
        ? 'TLS secret references are healthy'
        : `${issues.length} TLS secret issue${issues.length === 1 ? '' : 's'} need attention`,
      issues: issues.map((issue) => ({ ...issue })),
      references,
      remediation: [...new Set(remediation)],
    }
    : undefined;

  if (!ready) {
    return {
      summary,
      posture,
    };
  }

  const dispatcher = new Agent({
    connect: {
      rejectUnauthorized: verify,
      servername: serverName,
      ca: ca.value,
      cert: cert.value,
      key: key.value,
      passphrase: passphrase.value,
    },
  });

  return {
    dispatcher,
    summary,
    posture,
  };
}

export function inspectTransportTlsPosture(
  config: TransportTlsConfig | undefined,
  label: string,
): SecretComponentPostureRuntimeState | undefined {
  if (!config) {
    return undefined;
  }

  const ca = resolveConfiguredSecretMaterial(
    { inline: config.ca, env: config.caEnv, file: config.caFile },
    `${label}.tls.ca`,
    'ca',
    false,
  );
  const cert = resolveConfiguredSecretMaterial(
    { inline: config.cert, env: config.certEnv, file: config.certFile },
    `${label}.tls.cert`,
    'cert',
    false,
  );
  const key = resolveConfiguredSecretMaterial(
    { inline: config.key, env: config.keyEnv, file: config.keyFile },
    `${label}.tls.key`,
    'key',
    false,
  );
  const passphrase = resolveConfiguredSecretMaterial(
    { inline: config.passphrase, env: config.passphraseEnv, file: config.passphraseFile },
    `${label}.tls.passphrase`,
    'passphrase',
    false,
  );

  const issues = [
    ...ca.issues,
    ...cert.issues,
    ...key.issues,
    ...passphrase.issues,
  ];
  const remediation = [
    ...ca.remediation,
    ...cert.remediation,
    ...key.remediation,
    ...passphrase.remediation,
  ];

  if ((cert.configured && !key.configured) || (!cert.configured && key.configured)) {
    issues.push({
      code: 'partial-mtls',
      severity: 'error',
      message: 'Configure TLS certificate and key together for mTLS.',
    });
    remediation.push('Configure both TLS certificate and TLS key together, or remove the partial mTLS settings.');
  }

  if (passphrase.configured && !key.configured) {
    issues.push({
      code: 'passphrase-without-key',
      severity: 'error',
      message: 'TLS passphrase requires a configured TLS key.',
    });
    remediation.push('Configure a TLS key alongside the passphrase, or remove the passphrase setting.');
  }

  const references = [ca, cert, key, passphrase]
    .filter((entry) => entry.reference !== undefined)
    .map((entry) => ({ ...entry.reference! }));
  if (references.length === 0 && issues.length === 0) {
    return {
      component: 'tls',
      status: 'healthy',
      ready: true,
      summary: 'TLS is enabled without external secret references',
      issues: [],
      references: [],
      remediation: [],
    };
  }

  const ready = issues.length === 0;
  return {
    component: 'tls',
    status: ready ? 'healthy' : 'degraded',
    ready,
    summary: ready
      ? 'TLS secret references are healthy'
      : `${issues.length} TLS secret issue${issues.length === 1 ? '' : 's'} need attention`,
    issues: issues.map((issue) => ({ ...issue })),
    references,
    remediation: [...new Set(remediation)],
  };
}

export async function closeTransportDispatchers(
  dispatchers: Array<Agent | undefined>,
): Promise<void> {
  const uniqueDispatchers = [...new Set(dispatchers.filter((dispatcher): dispatcher is Agent => dispatcher !== undefined))];
  const results = await Promise.allSettled(uniqueDispatchers.map(async (dispatcher) => {
    try {
      await dispatcher.close();
    } catch {
      await dispatcher.destroy();
    }
  }));
  const errors = collectSettledErrors(results, 'Transport dispatcher cleanup');
  if (errors.length > 0) {
    throw new AggregateError(errors, 'Failed to clean up one or more transport dispatchers');
  }
}

export function resolveConfiguredSecretMaterial(
  selection: SecretMaterialSelection,
  label: string,
  field: string,
  strict: boolean,
): ResolvedSecretMaterial {
  const inlineConfigured = typeof selection.inline === 'string' && selection.inline.trim().length > 0;
  const envConfigured = typeof selection.env === 'string' && selection.env.trim().length > 0;
  const fileConfigured = typeof selection.file === 'string' && selection.file.trim().length > 0;
  const configuredCount = [inlineConfigured, envConfigured, fileConfigured].filter(Boolean).length;

  if (configuredCount > 1) {
    throw new Error(`${label}, ${label}Env, and ${label}File are mutually exclusive`);
  }

  if (inlineConfigured) {
    return {
      ready: true,
      value: selection.inline!,
      source: 'inline',
      configured: true,
      reference: {
        field,
        source: 'inline',
        status: 'resolved',
      },
      issues: [],
      remediation: [],
    };
  }

  if (envConfigured) {
    const envName = selection.env!.trim();
    const envSource = `env:${envName}`;
    const envValue = process.env[envName];
    if (!envValue) {
      if (strict) {
        throw new Error(`${label}Env references missing or empty environment variable "${envName}"`);
      }

      return {
        ready: false,
        source: envSource,
        configured: true,
        reference: {
          field,
          source: envSource,
          status: 'missing',
          message: `Environment variable "${envName}" is missing or empty`,
        },
        issues: [
          {
            code: 'missing-env',
            severity: 'error',
            message: `Environment variable "${envName}" is missing or empty.`,
          },
        ],
        remediation: [`Set environment variable "${envName}" and reapply the logging config.`],
      };
    }

    return {
      ready: true,
      value: envValue,
      source: envSource,
      configured: true,
      reference: {
        field,
        source: envSource,
        status: 'resolved',
      },
      issues: [],
      remediation: [],
    };
  }

  if (fileConfigured) {
    const configuredFile = selection.file!.trim();
    const resolvedPath = path.resolve(configuredFile);
    const fileSource = `file:${configuredFile}`;

    let fileValue: string;
    try {
      fileValue = fs.readFileSync(resolvedPath, 'utf-8');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      if (strict) {
        throw new Error(`${label}File could not be read from "${configuredFile}": ${message}`, {
          cause: error,
        });
      }

      return {
        ready: false,
        source: fileSource,
        configured: true,
        reference: {
          field,
          source: fileSource,
          status: 'error',
          message,
        },
        issues: [
          {
            code: 'unreadable-file',
            severity: 'error',
            message: `File "${configuredFile}" could not be read: ${message}`,
          },
        ],
        remediation: [`Ensure file "${configuredFile}" exists and is readable by Aetheros, then reapply the logging config.`],
      };
    }

    if (fileValue.trim().length === 0) {
      if (strict) {
        throw new Error(`${label}File "${configuredFile}" resolved to an empty file`);
      }

      return {
        ready: false,
        source: fileSource,
        configured: true,
        reference: {
          field,
          source: fileSource,
          status: 'error',
          message: 'File resolved to empty content',
        },
        issues: [
          {
            code: 'empty-file',
            severity: 'error',
            message: `File "${configuredFile}" resolved to empty content.`,
          },
        ],
        remediation: [`Write the expected secret material into "${configuredFile}" and reapply the logging config.`],
      };
    }

    return {
      ready: true,
      value: fileValue,
      source: fileSource,
      configured: true,
      reference: {
        field,
        source: fileSource,
        status: 'resolved',
      },
      issues: [],
      remediation: [],
    };
  }

  return {
    ready: true,
    configured: false,
    issues: [],
    remediation: [],
  };
}

function normalizeOptionalString(value: string | undefined, label: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  const normalized = value.trim();
  if (normalized.length === 0) {
    throw new Error(`${label} must be a non-empty string when provided`);
  }

  return normalized;
}
