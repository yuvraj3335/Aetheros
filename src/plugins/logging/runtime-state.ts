import {
  describeLoggingProcessors,
  type CompiledLoggingProcessor,
  type LoggingProcessorRuntimeState,
} from './processors.js';
import {
  describeLoggingSinks,
  type CompiledLoggingSink,
  type LoggingSinkRuntimeState,
} from './sinks.js';
import { SUPPORTED_DELIVERY_ACTIONS } from './delivery-controls.js';
import {
  summarizeChannelTransports,
  summarizeLoggingDeliveryHealth,
} from './runtime-health.js';
import { buildLoggingSpilloverOperationsState } from './spillover-operations.js';
import { evaluateDeliveryThresholds } from './delivery-thresholds.js';
import { buildLoggingSimulatorState } from './simulation.js';
import {
  cloneSecretPosture,
  combineSecretComponentPostures,
  summarizeSecretPostureCollection,
  type SecretPostureRuntimeState,
} from './secret-posture.js';
import {
  inspectTransportAuthPosture,
} from './transport-auth.js';
import {
  inspectTransportTlsPosture,
} from './transport-security.js';
import {
  readTransportAuthConfig,
  readTransportTlsConfig,
  type TransportAuthConfig,
} from './transports.js';
import { listLoggingProcessorTypes } from './processors.js';
import { listLoggingSinkTypes } from './sinks.js';
import { listLoggingVendorProfileTypes } from './vendor-profiles.js';
import { cloneValue, isPlainObject, isStringRecord } from './shared.js';
import { requiresDedicatedLogger } from './config-resolution.js';
import type { EventBufferStats } from './event-inspector.js';
import type { ChannelRuntime, LoggingConfig, RuntimeChannelPolicy, RuntimePolicy } from './types.js';

export interface SamplingCounters {
  totalRequests: number;
  sampledResponses: number;
  droppedBySuccessRate: number;
  droppedByErrorRate: number;
  droppedBySlowRate: number;
}

function summarizeChannelProcessors(processors: CompiledLoggingProcessor[]): LoggingProcessorRuntimeState[] {
  return describeLoggingProcessors(processors);
}

function summarizeChannelSinks(sinks: CompiledLoggingSink[]): LoggingSinkRuntimeState[] {
  return describeLoggingSinks(sinks);
}

function emptyDeliveryRuntimeState() {
  return {
    supportedActions: [...SUPPORTED_DELIVERY_ACTIONS],
    destinations: [],
  };
}

export function resolveChannelMode(policy: RuntimeChannelPolicy): 'dedicated' | 'shared-request-logger' | 'disabled' {
  if (!policy.localOutputsEnabled) {
    return 'disabled';
  }

  return requiresDedicatedLogger(policy.outputs) ? 'dedicated' : 'shared-request-logger';
}

function describeChannelEnrichmentConfig(policy: RuntimeChannelPolicy) {
  return {
    profiles: [...policy.enrichmentProfiles],
    processorTemplates: [...policy.processorTemplates],
    staticFields: { ...policy.staticFields },
  };
}

function describeChannelPrivacyConfig(policy: RuntimeChannelPolicy) {
  return {
    redaction: {
      profile: policy.redaction.profile,
      template: policy.redaction.template,
      headers: [...policy.redaction.headers],
      queryParams: [...policy.redaction.queryParams],
      bodyFields: [...policy.redaction.bodyFields],
    },
    masking: policy.redaction.masking
      ? {
        enabled: policy.redaction.masking.enabled !== false,
        template: policy.redaction.maskingTemplate,
        builtinPatterns: policy.redaction.masking.builtinPatterns
          ? cloneValue(policy.redaction.masking.builtinPatterns)
          : [],
        customPatterns: policy.redaction.masking.customPatterns
          ? policy.redaction.masking.customPatterns.map((pattern) => pattern.name)
          : [],
        maskFields: policy.redaction.masking.maskFields
          ? [...policy.redaction.masking.maskFields]
          : [],
        replacement: policy.redaction.masking.replacement ?? '[MASKED]',
      }
      : {
        enabled: false,
        template: policy.redaction.maskingTemplate,
        builtinPatterns: [],
        customPatterns: [],
        maskFields: [],
        replacement: '[MASKED]',
      },
  };
}

function describeChannelDeliveryConfig(policy: RuntimeChannelPolicy) {
  return {
    template: policy.deliveryTemplate,
    queue: { ...policy.delivery.queue },
    batch: { ...policy.delivery.batch },
    shutdownFlushTimeoutMs: policy.delivery.shutdownFlushTimeoutMs,
    retry: {
      ...policy.delivery.retry,
      statusCodes: [...policy.delivery.retry.statusCodes],
    },
    spillover: { ...policy.delivery.spillover },
  };
}

function collectDestinationSecretPostures(
  channel: {
    http: { destinations: Array<{ secretPosture?: SecretPostureRuntimeState }> };
    otlp: { destinations: Array<{ secretPosture?: SecretPostureRuntimeState }> };
    sinks: Array<{ destinations: unknown[] }>;
  },
): SecretPostureRuntimeState[] {
  return [
    ...channel.http.destinations
      .map((destination) => destination.secretPosture)
      .filter((destination): destination is SecretPostureRuntimeState => destination !== undefined),
    ...channel.otlp.destinations
      .map((destination) => destination.secretPosture)
      .filter((destination): destination is SecretPostureRuntimeState => destination !== undefined),
    ...channel.sinks.flatMap((sink) => (
      sink.destinations
        .map(readSecretPosture)
        .filter((destination): destination is SecretPostureRuntimeState => destination !== undefined)
    )),
  ];
}

function isSecretPostureStatus(value: unknown): value is SecretPostureRuntimeState['status'] {
  return value === 'healthy' || value === 'degraded';
}

function isSecretPostureIssue(value: unknown): boolean {
  return isPlainObject(value)
    && typeof value.code === 'string'
    && (value.severity === 'warning' || value.severity === 'error')
    && typeof value.message === 'string';
}

function isSecretReference(value: unknown): boolean {
  return isPlainObject(value)
    && typeof value.field === 'string'
    && typeof value.source === 'string'
    && (value.status === 'resolved' || value.status === 'missing' || value.status === 'error')
    && (value.message === undefined || typeof value.message === 'string');
}

function isSecretComponentPosture(value: unknown): boolean {
  return isPlainObject(value)
    && (value.component === 'auth' || value.component === 'tls')
    && isSecretPostureStatus(value.status)
    && typeof value.ready === 'boolean'
    && typeof value.summary === 'string'
    && Array.isArray(value.issues)
    && value.issues.every(isSecretPostureIssue)
    && Array.isArray(value.references)
    && value.references.every(isSecretReference)
    && Array.isArray(value.remediation)
    && value.remediation.every((entry) => typeof entry === 'string');
}

function isSecretPosture(value: unknown): value is SecretPostureRuntimeState {
  return isPlainObject(value)
    && isSecretPostureStatus(value.status)
    && typeof value.ready === 'boolean'
    && typeof value.summary === 'string'
    && typeof value.issueCount === 'number'
    && Number.isFinite(value.issueCount)
    && typeof value.errorCount === 'number'
    && Number.isFinite(value.errorCount)
    && typeof value.warningCount === 'number'
    && Number.isFinite(value.warningCount)
    && Array.isArray(value.components)
    && value.components.every(isSecretComponentPosture)
    && Array.isArray(value.remediation)
    && value.remediation.every((entry) => typeof entry === 'string');
}

function readSecretPosture(value: unknown): SecretPostureRuntimeState | undefined {
  return isPlainObject(value) && isSecretPosture(value.secretPosture)
    ? cloneSecretPosture(value.secretPosture)
    : undefined;
}

function hasAuthorizationHeaderRecord(headers: Record<string, string> | undefined): boolean {
  if (!headers) {
    return false;
  }

  return Object.keys(headers).some((header) => header.toLowerCase() === 'authorization');
}

function resolveHttpSecretPostureAuthConfig(output: Record<string, unknown>): TransportAuthConfig | undefined {
  const authConfig = readTransportAuthConfig(output.auth);
  if (authConfig) {
    return authConfig;
  }

  if (output.profile === 'datadog' && isPlainObject(output.datadog)) {
    return {
      type: 'header',
      header: 'dd-api-key',
      value: typeof output.datadog.apiKey === 'string' ? output.datadog.apiKey : undefined,
      valueEnv: typeof output.datadog.apiKeyEnv === 'string' ? output.datadog.apiKeyEnv : undefined,
    };
  }

  return undefined;
}

function resolveHttpSecretAuthRequired(output: Record<string, unknown>): boolean {
  if (output.profile === 'datadog') {
    return true;
  }

  if (output.profile === 'splunk-hec') {
    return !hasAuthorizationHeaderRecord(isStringRecord(output.headers) ? output.headers : undefined);
  }

  return false;
}

function buildHttpSecretPosture(
  output: Record<string, unknown> | undefined,
  label: string,
): SecretPostureRuntimeState | undefined {
  if (!output) {
    return undefined;
  }

  const authConfig = resolveHttpSecretPostureAuthConfig(output);
  const authRequired = resolveHttpSecretAuthRequired(output);
  const authPosture = inspectTransportAuthPosture(authConfig, label, { required: authRequired });
  const tlsPosture = inspectTransportTlsPosture(
    readTransportTlsConfig(output.tls),
    label,
  );
  return combineSecretComponentPostures(authPosture, tlsPosture);
}

function buildOtlpSecretPosture(
  output: Record<string, unknown> | undefined,
  label: string,
): SecretPostureRuntimeState | undefined {
  if (!output) {
    return undefined;
  }

  const authPosture = inspectTransportAuthPosture(
    readTransportAuthConfig(output.auth),
    label,
  );
  const tlsPosture = inspectTransportTlsPosture(
    readTransportTlsConfig(output.tls),
    label,
  );
  return combineSecretComponentPostures(authPosture, tlsPosture);
}

function buildSinkSecretPosture(
  sink: Record<string, unknown> | undefined,
  label: string,
): SecretPostureRuntimeState | undefined {
  if (!sink || !isPlainObject(sink.config)) {
    return undefined;
  }

  const sinkConfig = sink.config;
  const authConfig = resolveHttpSecretPostureAuthConfig({
    profile: typeof sink.profile === 'string' ? sink.profile : undefined,
    auth: isPlainObject(sinkConfig.auth) ? sinkConfig.auth : undefined,
    headers: isStringRecord(sinkConfig.headers) ? sinkConfig.headers : undefined,
    datadog: isPlainObject(sinkConfig.datadog) ? sinkConfig.datadog : undefined,
  });
  const authRequired = resolveHttpSecretAuthRequired({
    profile: typeof sink.profile === 'string' ? sink.profile : undefined,
    headers: isStringRecord(sinkConfig.headers) ? sinkConfig.headers : undefined,
    datadog: isPlainObject(sinkConfig.datadog) ? sinkConfig.datadog : undefined,
  });
  const authPosture = inspectTransportAuthPosture(authConfig, `${label}.config`, { required: authRequired });
  const tlsPosture = inspectTransportTlsPosture(
    readTransportTlsConfig(sinkConfig.tls),
    `${label}.config`,
  );
  return combineSecretComponentPostures(authPosture, tlsPosture);
}

function buildReusableSecretPostureState(config: LoggingConfig): {
  remoteDefaults: {
    http?: SecretPostureRuntimeState;
    otlp?: SecretPostureRuntimeState;
    sinks: Record<string, SecretPostureRuntimeState | undefined>;
  };
  templates: {
    outputs: {
      http: Record<string, SecretPostureRuntimeState | undefined>;
      otlp: Record<string, SecretPostureRuntimeState | undefined>;
      sinks: Record<string, SecretPostureRuntimeState | undefined>;
    };
  };
} {
  const remoteDefaults = config.remoteDefaults ?? {};
  const templates = config.templates?.outputs ?? {};

  return {
    remoteDefaults: {
      http: buildHttpSecretPosture(remoteDefaults.http, 'logging.remoteDefaults.http'),
      otlp: buildOtlpSecretPosture(remoteDefaults.otlp, 'logging.remoteDefaults.otlp'),
      sinks: Object.fromEntries(
        Object.entries(remoteDefaults.sinks ?? {}).map(([name, sink]) => [
          name,
          buildSinkSecretPosture(sink, `logging.remoteDefaults.sinks.${name}`),
        ]),
      ),
    },
    templates: {
      outputs: {
        http: Object.fromEntries(
          Object.entries(templates.http ?? {}).map(([name, output]) => [
            name,
            buildHttpSecretPosture(output, `logging.templates.outputs.http.${name}`),
          ]),
        ),
        otlp: Object.fromEntries(
          Object.entries(templates.otlp ?? {}).map(([name, output]) => [
            name,
            buildOtlpSecretPosture(output, `logging.templates.outputs.otlp.${name}`),
          ]),
        ),
        sinks: Object.fromEntries(
          Object.entries(templates.sinks ?? {}).map(([name, sink]) => [
            name,
            buildSinkSecretPosture(sink, `logging.templates.outputs.sinks.${name}`),
          ]),
        ),
      },
    },
  };
}

function buildSecretReferenceHealthState(
  config: LoggingConfig,
  channels: {
    default: {
      http: { destinations: Array<{ secretPosture?: SecretPostureRuntimeState }> };
      otlp: { destinations: Array<{ secretPosture?: SecretPostureRuntimeState }> };
      sinks: Array<{ destinations: unknown[] }>;
    };
    audit: {
      http: { destinations: Array<{ secretPosture?: SecretPostureRuntimeState }> };
      otlp: { destinations: Array<{ secretPosture?: SecretPostureRuntimeState }> };
      sinks: Array<{ destinations: unknown[] }>;
    };
  },
): Record<string, unknown> {
  const reusable = buildReusableSecretPostureState(config);
  const concretePostures = [
    ...collectDestinationSecretPostures(channels.default),
    ...collectDestinationSecretPostures(channels.audit),
  ];
  const reusablePostures = [
    reusable.remoteDefaults.http,
    reusable.remoteDefaults.otlp,
    ...Object.values(reusable.remoteDefaults.sinks),
    ...Object.values(reusable.templates.outputs.http),
    ...Object.values(reusable.templates.outputs.otlp),
    ...Object.values(reusable.templates.outputs.sinks),
  ];

  return {
    summary: summarizeSecretPostureCollection([...concretePostures, ...reusablePostures]),
    destinations: {
      summary: summarizeSecretPostureCollection(concretePostures),
    },
    reusable: {
      summary: summarizeSecretPostureCollection(reusablePostures),
      remoteDefaults: {
        http: cloneSecretPosture(reusable.remoteDefaults.http),
        otlp: cloneSecretPosture(reusable.remoteDefaults.otlp),
        sinks: Object.fromEntries(
          Object.entries(reusable.remoteDefaults.sinks).map(([name, posture]) => [name, cloneSecretPosture(posture)]),
        ),
      },
      templates: {
        outputs: {
          http: Object.fromEntries(
            Object.entries(reusable.templates.outputs.http).map(([name, posture]) => [name, cloneSecretPosture(posture)]),
          ),
          otlp: Object.fromEntries(
            Object.entries(reusable.templates.outputs.otlp).map(([name, posture]) => [name, cloneSecretPosture(posture)]),
          ),
          sinks: Object.fromEntries(
            Object.entries(reusable.templates.outputs.sinks).map(([name, posture]) => [name, cloneSecretPosture(posture)]),
          ),
        },
      },
    },
  };
}

export function buildLoggingRuntimeState(input: {
  policy: RuntimePolicy;
  storedConfig: LoggingConfig;
  defaultRuntime: ChannelRuntime;
  auditRuntime: ChannelRuntime;
  defaultProcessors: CompiledLoggingProcessor[];
  auditProcessors: CompiledLoggingProcessor[];
  defaultSamplingCounters: SamplingCounters;
  auditSamplingCounters: SamplingCounters;
  simulatorState: ReturnType<typeof buildLoggingSimulatorState>;
  inspectorState: EventBufferStats;
}) {
  const {
    policy,
    storedConfig,
    defaultRuntime,
    auditRuntime,
    defaultProcessors,
    auditProcessors,
    defaultSamplingCounters,
    auditSamplingCounters,
    simulatorState,
    inspectorState,
  } = input;

  const defaultHttp = defaultRuntime.httpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState();
  const defaultOtlp = defaultRuntime.otlpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState();
  const defaultSinks = summarizeChannelSinks(defaultRuntime.sinks);
  const defaultSummary = summarizeChannelTransports(true, policy.delivery, {
    http: defaultHttp,
    otlp: defaultOtlp,
    sinks: defaultSinks,
  });
  const auditHttp = auditRuntime.httpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState();
  const auditOtlp = auditRuntime.otlpDeliveryManager?.getRuntimeState() ?? emptyDeliveryRuntimeState();
  const auditSinks = summarizeChannelSinks(auditRuntime.sinks);
  const auditSummary = summarizeChannelTransports(policy.audit.enabled, policy.audit.delivery, {
    http: auditHttp,
    otlp: auditOtlp,
    sinks: auditSinks,
  });
  const secretReferenceHealth = buildSecretReferenceHealthState(storedConfig, {
    default: {
      http: defaultHttp,
      otlp: defaultOtlp,
      sinks: defaultSinks,
    },
    audit: {
      http: auditHttp,
      otlp: auditOtlp,
      sinks: auditSinks,
    },
  });
  const deliveryHealth = summarizeLoggingDeliveryHealth({
    default: defaultSummary,
    audit: auditSummary,
  });

  return {
    processorRegistry: listLoggingProcessorTypes(),
    sinkRegistry: listLoggingSinkTypes(),
    vendorProfileRegistry: listLoggingVendorProfileTypes(),
    secretReferenceHealth,
    deliveryHealth,
    deliveryThresholds: evaluateDeliveryThresholds({
      deliveryHealth,
      defaultPolicy: policy.delivery,
      auditPolicy: policy.audit.delivery,
      auditOverridesConfigured: !!storedConfig.audit?.delivery?.thresholds,
    }),
    spilloverOperations: buildLoggingSpilloverOperationsState({
      defaultChannel: {
        channel: 'default',
        enabled: true,
        delivery: policy.delivery,
        summary: defaultSummary,
        http: defaultHttp,
        otlp: defaultOtlp,
        sinks: defaultSinks,
      },
      auditChannel: {
        channel: 'audit',
        enabled: policy.audit.enabled,
        delivery: policy.audit.delivery,
        summary: auditSummary,
        http: auditHttp,
        otlp: auditOtlp,
        sinks: auditSinks,
      },
    }),
    channels: {
      default: {
        enabled: true,
        privacy: describeChannelPrivacyConfig(policy),
        enrichment: describeChannelEnrichmentConfig(policy),
        processors: summarizeChannelProcessors(defaultProcessors),
        sampling: {
          policy: {
            successRate: policy.sampling.successRate,
            errorRate: policy.sampling.errorRate,
            slowRequests: { ...policy.sampling.slowRequests },
          },
          counters: { ...defaultSamplingCounters },
        },
        local: {
          enabled: policy.localOutputsEnabled,
          mode: resolveChannelMode(policy),
        },
        delivery: describeChannelDeliveryConfig(policy),
        remote: {
          summary: defaultSummary,
          http: defaultHttp,
          otlp: defaultOtlp,
          sinks: defaultSinks,
        },
      },
      audit: {
        enabled: policy.audit.enabled,
        include: policy.audit.include,
        privacy: describeChannelPrivacyConfig(policy.audit),
        enrichment: describeChannelEnrichmentConfig(policy.audit),
        processors: summarizeChannelProcessors(auditProcessors),
        sampling: {
          policy: {
            successRate: policy.audit.sampling.successRate,
            errorRate: policy.audit.sampling.errorRate,
            slowRequests: { ...policy.audit.sampling.slowRequests },
          },
          counters: { ...auditSamplingCounters },
        },
        local: {
          enabled: policy.audit.localOutputsEnabled,
          mode: resolveChannelMode(policy.audit),
        },
        delivery: describeChannelDeliveryConfig(policy.audit),
        remote: {
          summary: auditSummary,
          http: auditHttp,
          otlp: auditOtlp,
          sinks: auditSinks,
        },
      },
    },
    simulator: simulatorState,
    inspector: inspectorState,
  };
}
