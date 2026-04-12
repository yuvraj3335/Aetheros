import type { LoggingConfig } from '../../../../../shared/api-types.js';
import { isInternalTargetHost } from '../../../../../utils/target-url-validation.js';
import { deepClone } from '../../lib/format.js';
import type {
  DeliveryQueueOverflow,
  SetupAuthConfig,
  SetupDestinationRef,
  SetupDestinationTransport,
  SetupDraft,
  SetupHttpOutput,
  SetupOtlpOutput,
  SetupRouting,
  SetupSinkOutput,
  WelcomeSetupPath,
} from './types.js';
import {
  SETUP_ROUTING_CHANNELS,
  SETUP_ROUTING_EVENTS,
  SETUP_ROUTING_LEVELS,
  SETUP_ROUTING_OUTCOMES,
  createDefaultDraft,
} from './types.js';
import { joinCsv, numberOrUndefined, readTrimmedString, splitAllowedCsv, splitCsv, stringifyNumber } from './utils.js';
import { buildWelcomeDraftOverrides } from './welcome.js';

export function buildSetupConfig(
  draft: SetupDraft,
  baseConfig: LoggingConfig | null,
  hydratedDestinationRef: SetupDestinationRef | null,
): LoggingConfig {
  const config: LoggingConfig = baseConfig ? deepClone(baseConfig) : { preset: 'service' };
  config.preset = draft.preset as LoggingConfig['preset'];
  config.level = draft.level as LoggingConfig['level'];
  config.schemaProfile = draft.schemaProfile as LoggingConfig['schemaProfile'];
  config.sampling = {
    successRate: numberOrUndefined(draft.successRate),
    errorRate: numberOrUndefined(draft.errorRate),
    slowRequests: {
      rate: numberOrUndefined(draft.slowRate) ?? 1,
      thresholdMs: numberOrUndefined(draft.slowThresholdMs) ?? 5000,
    },
  };

  const outputs = (config.outputs ??= {});
  outputs.stdout = {
    enabled: draft.stdoutEnabled,
    format: draft.stdoutFormat as 'json' | 'pretty',
  };
  if (draft.fileEnabled) {
    outputs.file = {
      enabled: true,
      path: draft.filePath,
      frequency: draft.fileFrequency as 'hourly' | 'daily',
      maxFiles: numberOrUndefined(draft.fileMaxFiles) ?? 14,
    };
  } else if (outputs.file) {
    outputs.file = {
      ...outputs.file,
      enabled: false,
    };
  }

  removeWizardOutputs(config, hydratedDestinationRef);
  if (draft.destinationType === 'http') {
    outputs.http = [...(outputs.http ?? []), buildHttpDestinationFromDraft(draft)];
  } else if (draft.destinationType === 'otlp') {
    outputs.otlp = [...(outputs.otlp ?? []), buildOtlpDestinationFromDraft(draft)];
  } else if (draft.destinationType === 'sinks') {
    outputs.sinks = [...(outputs.sinks ?? []), buildSinkDestinationFromDraft(draft)];
  }

  config.delivery = {
    ...(config.delivery ?? {}),
    ...(numberOrUndefined(draft.queueMaxItems) || draft.queueOverflow || numberOrUndefined(draft.batchMaxItems) || numberOrUndefined(draft.batchFlushMs) || draft.spilloverEnabled
      ? {
        queue: {
          ...(config.delivery?.queue ?? {}),
          ...(numberOrUndefined(draft.queueMaxItems) ? { maxItems: numberOrUndefined(draft.queueMaxItems) } : {}),
          ...(draft.queueOverflow ? { overflow: draft.queueOverflow as DeliveryQueueOverflow } : {}),
        },
        batch: {
          ...(config.delivery?.batch ?? {}),
          ...(numberOrUndefined(draft.batchMaxItems) ? { maxItems: numberOrUndefined(draft.batchMaxItems) } : {}),
          ...(numberOrUndefined(draft.batchFlushMs) ? { flushIntervalMs: numberOrUndefined(draft.batchFlushMs) } : {}),
        },
        spillover: {
          ...(config.delivery?.spillover ?? {}),
          enabled: draft.spilloverEnabled,
          path: draft.spilloverPath,
          ...(numberOrUndefined(draft.spilloverMaxItems) ? { maxItems: numberOrUndefined(draft.spilloverMaxItems) } : {}),
          ...(numberOrUndefined(draft.spilloverMaxBytes) ? { maxBytes: numberOrUndefined(draft.spilloverMaxBytes) } : {}),
        },
      }
      : {}),
  };

  config.redaction = {
    ...(config.redaction ?? {}),
    ...(draft.redactionProfile ? { profile: draft.redactionProfile as 'default' | 'strict' } : {}),
    ...(draft.redactionTemplate ? { template: draft.redactionTemplate } : {}),
    ...(draft.redactionHeaders ? { headers: splitCsv(draft.redactionHeaders) } : {}),
    ...(draft.redactionQuery ? { queryParams: splitCsv(draft.redactionQuery) } : {}),
    ...(draft.maskingEnabled || draft.maskingTemplate || draft.maskingPatterns || draft.maskingFields
      ? {
        masking: {
          ...(config.redaction?.masking ?? {}),
          enabled: draft.maskingEnabled,
          ...(draft.maskingTemplate ? { template: draft.maskingTemplate } : {}),
          ...(draft.maskingPatterns ? { builtinPatterns: splitCsv(draft.maskingPatterns) } : {}),
          ...(draft.maskingFields ? { maskFields: splitCsv(draft.maskingFields) } : {}),
        },
      }
      : {}),
  };

  if (draft.auditEnabled) {
    config.audit = {
      ...(config.audit ?? {}),
      enabled: true,
      preset: draft.auditPreset as LoggingConfig['preset'],
      capture: {
        ...(config.audit?.capture ?? {}),
        response: {
          ...(config.audit?.capture?.response ?? {}),
          enabled: true,
          body: draft.auditCaptureResponse,
        },
        error: {
          ...(config.audit?.capture?.error ?? {}),
          enabled: draft.auditCaptureErrors,
        },
      },
    };
  } else if (config.audit) {
    config.audit = {
      ...config.audit,
      enabled: false,
    };
  }

  return config;
}

export function serializeSetupDraftForSync(draft: SetupDraft): string {
  return JSON.stringify({
    ...draft,
    changeSummary: '',
  });
}

export function hydrateSetupDraft(
  config: LoggingConfig | null,
  welcomePath: WelcomeSetupPath | null,
): {
  draft: SetupDraft;
  destinationRef: SetupDestinationRef | null;
} {
  const draft = createDefaultDraft();

  if (config) {
    draft.preset = config.preset ?? draft.preset;
    draft.level = config.level ?? draft.level;
    draft.schemaProfile = config.schemaProfile ?? draft.schemaProfile;
    draft.successRate = stringifyNumber(config.sampling?.successRate, draft.successRate);
    draft.errorRate = stringifyNumber(config.sampling?.errorRate, draft.errorRate);
    draft.slowRate = stringifyNumber(config.sampling?.slowRequests?.rate, draft.slowRate);
    draft.slowThresholdMs = stringifyNumber(config.sampling?.slowRequests?.thresholdMs, draft.slowThresholdMs);

    draft.stdoutEnabled = config.outputs?.stdout?.enabled !== false;
    draft.stdoutFormat = config.outputs?.stdout?.format ?? draft.stdoutFormat;
    draft.fileEnabled = config.outputs?.file?.enabled === true;
    draft.filePath = config.outputs?.file?.path ?? draft.filePath;
    draft.fileFrequency = config.outputs?.file?.frequency ?? draft.fileFrequency;
    draft.fileMaxFiles = stringifyNumber(config.outputs?.file?.maxFiles, draft.fileMaxFiles);

    draft.queueMaxItems = stringifyNumber(config.delivery?.queue?.maxItems, draft.queueMaxItems);
    draft.queueOverflow = config.delivery?.queue?.overflow ?? '';
    draft.batchMaxItems = stringifyNumber(config.delivery?.batch?.maxItems, draft.batchMaxItems);
    draft.batchFlushMs = stringifyNumber(config.delivery?.batch?.flushIntervalMs, draft.batchFlushMs);
    draft.spilloverEnabled = config.delivery?.spillover?.enabled === true;
    draft.spilloverPath = config.delivery?.spillover?.path ?? draft.spilloverPath;
    draft.spilloverMaxItems = stringifyNumber(config.delivery?.spillover?.maxItems, draft.spilloverMaxItems);
    draft.spilloverMaxBytes = stringifyNumber(config.delivery?.spillover?.maxBytes, draft.spilloverMaxBytes);

    draft.redactionTemplate = config.redaction?.template ?? '';
    draft.redactionProfile = config.redaction?.profile ?? '';
    draft.redactionHeaders = joinCsv(config.redaction?.headers);
    draft.redactionQuery = joinCsv(config.redaction?.queryParams);
    draft.maskingEnabled = config.redaction?.masking?.enabled === true;
    draft.maskingTemplate = config.redaction?.masking?.template ?? '';
    draft.maskingPatterns = joinCsv(config.redaction?.masking?.builtinPatterns);
    draft.maskingFields = joinCsv(config.redaction?.masking?.maskFields);

    draft.auditEnabled = config.audit?.enabled === true;
    draft.auditPreset = config.audit?.preset ?? draft.auditPreset;
    draft.auditCaptureResponse = config.audit?.capture?.response?.body === true;
    draft.auditCaptureErrors = config.audit?.capture?.error?.enabled ?? draft.auditCaptureErrors;
  }

  const hydratedDestination = selectHydratedDestination(config);
  if (hydratedDestination) {
    draft.destinationType = hydratedDestination.transport;
    draft.destinationId = hydratedDestination.id ?? draft.destinationId;
    draft.destinationUrl = hydratedDestination.url ?? '';
    draft.destinationTemplate = hydratedDestination.template ?? '';
    draft.destinationProfile = hydratedDestination.profile ?? '';
    draft.authType = hydratedDestination.authType;
    draft.authHeader = hydratedDestination.authHeader ?? draft.authHeader;
    draft.authTokenEnv = hydratedDestination.authTokenEnv ?? '';
    draft.authUsernameEnv = hydratedDestination.authUsernameEnv ?? '';
    draft.authPasswordEnv = hydratedDestination.authPasswordEnv ?? '';
    draft.authValueEnv = hydratedDestination.authValueEnv ?? '';
    draft.routingChannels = joinCsv(hydratedDestination.routing?.channels);
    draft.routingEvents = joinCsv(hydratedDestination.routing?.events);
    draft.routingLevels = joinCsv(hydratedDestination.routing?.levels);
    draft.routingOutcomes = joinCsv(hydratedDestination.routing?.outcomes);
  }

  if (welcomePath) {
    Object.assign(draft, buildWelcomeDraftOverrides(welcomePath));
  }

  return {
    draft,
    destinationRef: welcomePath ? null : hydratedDestination?.ref ?? null,
  };
}

function shouldAllowInternalTarget(url: string): boolean {
  try {
    return isInternalTargetHost(new URL(url).hostname);
  } catch {
    return false;
  }
}

function buildDestinationBase(draft: SetupDraft): {
  id: string;
  template?: string;
  routing?: SetupRouting;
} {
  const routing = buildRouting(draft);

  return {
    id: draft.destinationId || `${draft.destinationType}-dest-1`,
    ...(draft.destinationTemplate ? { template: draft.destinationTemplate } : {}),
    ...(routing ? { routing } : {}),
  };
}

function buildAuth(draft: SetupDraft): SetupAuthConfig | null {
  if (draft.authType === 'none') {
    return null;
  }
  if (draft.authType === 'bearer' && draft.authTokenEnv) {
    return { type: 'bearer', tokenEnv: draft.authTokenEnv, header: draft.authHeader };
  }
  if (draft.authType === 'basic' && draft.authUsernameEnv && draft.authPasswordEnv) {
    return { type: 'basic', usernameEnv: draft.authUsernameEnv, passwordEnv: draft.authPasswordEnv };
  }
  if (draft.authType === 'header' && draft.authHeader && draft.authValueEnv) {
    return { type: 'header', header: draft.authHeader, valueEnv: draft.authValueEnv };
  }
  return null;
}

function buildRouting(draft: SetupDraft): SetupRouting | null {
  const routing: NonNullable<SetupRouting> = {};
  const channels = splitAllowedCsv(draft.routingChannels, SETUP_ROUTING_CHANNELS);
  const events = splitAllowedCsv(draft.routingEvents, SETUP_ROUTING_EVENTS);
  const levels = splitAllowedCsv(draft.routingLevels, SETUP_ROUTING_LEVELS);
  const outcomes = splitAllowedCsv(draft.routingOutcomes, SETUP_ROUTING_OUTCOMES);

  if (channels.length > 0) {
    routing.channels = channels;
  }
  if (events.length > 0) {
    routing.events = events;
  }
  if (levels.length > 0) {
    routing.levels = levels;
  }
  if (outcomes.length > 0) {
    routing.outcomes = outcomes;
  }

  return Object.keys(routing).length > 0 ? routing : null;
}

function buildHttpDestinationFromDraft(draft: SetupDraft): SetupHttpOutput {
  const auth = buildAuth(draft);

  return {
    ...buildDestinationBase(draft),
    ...(draft.destinationUrl ? { url: draft.destinationUrl } : {}),
    ...(shouldAllowInternalTarget(draft.destinationUrl) ? { allowInternalTargets: true } : {}),
    ...(draft.destinationProfile ? { profile: draft.destinationProfile as SetupHttpOutput['profile'] } : {}),
    ...(auth ? { auth } : {}),
  };
}

function buildOtlpDestinationFromDraft(draft: SetupDraft): SetupOtlpOutput {
  const auth = buildAuth(draft);

  return {
    ...buildDestinationBase(draft),
    ...(draft.destinationUrl ? { url: draft.destinationUrl } : {}),
    ...(shouldAllowInternalTarget(draft.destinationUrl) ? { allowInternalTargets: true } : {}),
    ...(auth ? { auth } : {}),
  };
}

function buildSinkDestinationFromDraft(draft: SetupDraft): SetupSinkOutput {
  const auth = buildAuth(draft);
  const config: NonNullable<SetupSinkOutput['config']> = {};

  if (draft.destinationUrl) {
    config.url = draft.destinationUrl;
    if (shouldAllowInternalTarget(draft.destinationUrl)) {
      config.allowInternalTargets = true;
    }
  }
  if (auth) {
    config.auth = auth;
  }

  return {
    ...buildDestinationBase(draft),
    ...(draft.destinationProfile ? { type: draft.destinationProfile } : {}),
    ...(Object.keys(config).length > 0 ? { config } : {}),
  };
}

function removeWizardOutputs(
  config: LoggingConfig,
  hydratedDestinationRef: SetupDestinationRef | null,
): void {
  if (!config.outputs) {
    return;
  }

  config.outputs.http = (config.outputs.http ?? []).filter((output) => !shouldRemoveDraftDestination('http', output, hydratedDestinationRef));
  config.outputs.otlp = (config.outputs.otlp ?? []).filter((output) => !shouldRemoveDraftDestination('otlp', output, hydratedDestinationRef));
  config.outputs.sinks = (config.outputs.sinks ?? []).filter((output) => !shouldRemoveDraftDestination('sinks', output, hydratedDestinationRef));
}

function selectHydratedDestination(
  config: LoggingConfig | null,
): {
  transport: SetupDestinationTransport;
  id: string | null;
  url: string | null;
  template: string | null;
  profile: string | null;
  authType: SetupDraft['authType'];
  authHeader: string | null;
  authTokenEnv: string | null;
  authUsernameEnv: string | null;
  authPasswordEnv: string | null;
  authValueEnv: string | null;
  routing: SetupRouting;
  ref: SetupDestinationRef;
} | null {
  const httpOutput = config?.outputs?.http?.find((output) => output.enabled !== false);
  if (httpOutput) {
    return {
      transport: 'http',
      id: readTrimmedString(httpOutput.id),
      url: readTrimmedString(httpOutput.url),
      template: readTrimmedString(httpOutput.template),
      profile: readTrimmedString(httpOutput.profile),
      ...readAuthDraft(httpOutput.auth),
      routing: httpOutput.routing,
      ref: {
        transport: 'http',
        id: readTrimmedString(httpOutput.id),
        url: readTrimmedString(httpOutput.url),
      },
    };
  }

  const otlpOutput = config?.outputs?.otlp?.find((output) => output.enabled !== false);
  if (otlpOutput) {
    return {
      transport: 'otlp',
      id: readTrimmedString(otlpOutput.id),
      url: readTrimmedString(otlpOutput.url),
      template: readTrimmedString(otlpOutput.template),
      profile: null,
      ...readAuthDraft(otlpOutput.auth),
      routing: otlpOutput.routing,
      ref: {
        transport: 'otlp',
        id: readTrimmedString(otlpOutput.id),
        url: readTrimmedString(otlpOutput.url),
      },
    };
  }

  const sinkOutput = config?.outputs?.sinks?.find((output) => output.enabled !== false);
  if (sinkOutput) {
    return {
      transport: 'sinks',
      id: readTrimmedString(sinkOutput.id),
      url: readTrimmedString((sinkOutput.config as { url?: unknown } | undefined)?.url),
      template: readTrimmedString(sinkOutput.template),
      profile: readTrimmedString(sinkOutput.type ?? sinkOutput.profile),
      authType: 'none',
      authHeader: null,
      authTokenEnv: null,
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
      routing: sinkOutput.routing,
      ref: {
        transport: 'sinks',
        id: readTrimmedString(sinkOutput.id),
        url: readTrimmedString((sinkOutput.config as { url?: unknown } | undefined)?.url),
      },
    };
  }

  return null;
}

function readAuthDraft(auth: SetupAuthConfig): {
  authType: SetupDraft['authType'];
  authHeader: string | null;
  authTokenEnv: string | null;
  authUsernameEnv: string | null;
  authPasswordEnv: string | null;
  authValueEnv: string | null;
} {
  if (!auth) {
    return {
      authType: 'none',
      authHeader: null,
      authTokenEnv: null,
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
    };
  }

  if (auth.type === 'bearer') {
    return {
      authType: 'bearer',
      authHeader: readTrimmedString(auth.header) ?? 'authorization',
      authTokenEnv: readTrimmedString(auth.tokenEnv),
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
    };
  }

  if (auth.type === 'basic') {
    return {
      authType: 'basic',
      authHeader: readTrimmedString(auth.header),
      authTokenEnv: null,
      authUsernameEnv: readTrimmedString(auth.usernameEnv),
      authPasswordEnv: readTrimmedString(auth.passwordEnv),
      authValueEnv: null,
    };
  }

  return {
    authType: 'header',
    authHeader: readTrimmedString(auth.header) ?? 'authorization',
    authTokenEnv: null,
    authUsernameEnv: null,
    authPasswordEnv: null,
    authValueEnv: readTrimmedString(auth.valueEnv),
  };
}

function shouldRemoveDraftDestination(
  transport: SetupDestinationTransport,
  output: SetupHttpOutput | SetupOtlpOutput | SetupSinkOutput,
  hydratedDestinationRef: SetupDestinationRef | null,
): boolean {
  const id = readTrimmedString(output.id);
  const matchesGeneratedId = transport === 'http'
    ? id?.startsWith('http-dest-')
    : transport === 'otlp'
      ? id?.startsWith('otlp-dest-')
      : id?.startsWith('sink-dest-');

  if (matchesGeneratedId) {
    return true;
  }

  if (!hydratedDestinationRef || hydratedDestinationRef.transport !== transport) {
    return false;
  }

  if (hydratedDestinationRef.id && id === hydratedDestinationRef.id) {
    return true;
  }

  if (!hydratedDestinationRef.url) {
    return false;
  }

  const outputUrl = transport === 'sinks'
    ? readTrimmedString('config' in output ? output.config?.url : undefined)
    : readTrimmedString('url' in output ? output.url : undefined);

  return outputUrl === hydratedDestinationRef.url;
}
