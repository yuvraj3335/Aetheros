import {
  resolveHttpOutputs,
} from '../http-delivery.js';
import {
  resolveOtlpOutputs,
} from '../otlp-delivery.js';
import { combineSecretComponentPostures, type SecretPostureRuntimeState } from '../secret-posture.js';
import { resolveLoggingSinkConfigs } from '../sinks.js';
import { inspectTransportAuthPosture } from '../transport-auth.js';
import { inspectTransportTlsPosture } from '../transport-security.js';
import {
  isPlainObject,
} from '../shared.js';
import type {
  LoggingConfig,
  RuntimePolicy,
} from '../types.js';
import {
  type HttpOutputConfig,
  type SinkOutputConfig,
  type TransportAuthConfig,
  type TransportTlsConfig,
} from '../transports.js';
import { resolveBufferedHttpSinkOutput, readBufferedHttpSinkConfig } from './buffered-sink.js';
import { channelLabel, skippedCheck } from './result.js';
import type { LoggingPreflightCheck } from './types.js';

export function collectReusableChecks(config: LoggingConfig): LoggingPreflightCheck[] {
  const checks: LoggingPreflightCheck[] = [];
  const remoteDefaults = config.remoteDefaults ?? {};
  const templates = config.templates ?? {};

  if (remoteDefaults.http) {
    checks.push(buildReusableSecretCheck(
      'reusable-remote-default-http',
      'HTTP remote defaults',
      buildHttpSecretPosture(remoteDefaults.http, 'logging.remoteDefaults.http'),
      {
        kind: 'reusable',
        reusableType: 'remote-default',
        reusableName: 'http',
        transport: 'http',
      },
      ['Remote defaults apply only when a concrete HTTP destination uses them.'],
    ));
  }

  if (remoteDefaults.otlp) {
    checks.push(buildReusableSecretCheck(
      'reusable-remote-default-otlp',
      'OTLP remote defaults',
      buildOtlpSecretPosture(remoteDefaults.otlp, 'logging.remoteDefaults.otlp'),
      {
        kind: 'reusable',
        reusableType: 'remote-default',
        reusableName: 'otlp',
        transport: 'otlp',
      },
      ['Remote defaults apply only when a concrete OTLP destination uses them.'],
    ));
  }

  for (const [sinkType, sinkDefaults] of Object.entries(remoteDefaults.sinks ?? {})) {
    checks.push(buildReusableSecretCheck(
      `reusable-remote-default-sink-${sinkType}`,
      `Sink defaults: ${sinkType}`,
      buildSinkSecretPosture(sinkDefaults, `logging.remoteDefaults.sinks.${sinkType}`),
      {
        kind: 'reusable',
        reusableType: 'remote-default',
        reusableName: sinkType,
        transport: 'sinks',
        sinkType,
      },
      ['Sink defaults apply only when a concrete sink destination resolves to this sink type.'],
    ));
  }

  for (const [templateName, template] of Object.entries(templates.outputs?.http ?? {})) {
    const details = ['Connectivity is checked only after this template resolves into a concrete destination.'];
    if (typeof template.url !== 'string' || template.url.trim().length === 0) {
      details.push('This template does not define a URL on its own, which is valid for partial reusable config.');
    }
    checks.push(buildReusableSecretCheck(
      `reusable-http-template-${templateName}`,
      `HTTP template: ${templateName}`,
      buildHttpSecretPosture(template, `logging.templates.outputs.http.${templateName}`),
      {
        kind: 'reusable',
        reusableType: 'output-template',
        reusableName: templateName,
        transport: 'http',
      },
      details,
    ));
  }

  for (const [templateName, template] of Object.entries(templates.outputs?.otlp ?? {})) {
    const details = ['Connectivity is checked only after this template resolves into a concrete destination.'];
    if (typeof template.url !== 'string' || template.url.trim().length === 0) {
      details.push('This template does not define a URL on its own, which is valid for partial reusable config.');
    }
    checks.push(buildReusableSecretCheck(
      `reusable-otlp-template-${templateName}`,
      `OTLP template: ${templateName}`,
      buildOtlpSecretPosture(template, `logging.templates.outputs.otlp.${templateName}`),
      {
        kind: 'reusable',
        reusableType: 'output-template',
        reusableName: templateName,
        transport: 'otlp',
      },
      details,
    ));
  }

  for (const [templateName, template] of Object.entries(templates.outputs?.sinks ?? {})) {
    const sinkType = typeof template.type === 'string' ? template.type : undefined;
    const details = ['Connectivity is checked only after this template resolves into a concrete sink destination.'];
    if (!sinkType) {
      details.push('This sink template does not define a sink type on its own, so it depends on the concrete destination.');
    }
    checks.push(buildReusableSecretCheck(
      `reusable-sink-template-${templateName}`,
      `Sink template: ${templateName}`,
      buildSinkSecretPosture(template, `logging.templates.outputs.sinks.${templateName}`),
      {
        kind: 'reusable',
        reusableType: 'output-template',
        reusableName: templateName,
        transport: 'sinks',
        sinkType,
      },
      details,
    ));
  }

  for (const templateName of Object.keys(templates.delivery ?? {})) {
    checks.push({
      id: `reusable-delivery-template-${templateName}`,
      status: 'pass',
      label: `Delivery template: ${templateName}`,
      summary: 'Queue, batch, retry, and spillover defaults resolved successfully.',
      details: [
        'Delivery templates are static-only reusable config, so they are validated without any secret material or connectivity probes.',
      ],
      remediation: [],
      target: {
        kind: 'reusable',
        reusableType: 'delivery-template',
        reusableName: templateName,
      },
    });
  }

  if (checks.length === 0) {
    checks.push(skippedCheck(
      'reusable-none',
      'Reusable config resolution',
      'No reusable defaults or templates are configured in this logging policy.',
      { kind: 'reusable' },
    ));
  }

  return checks;
}

export function collectSecretChecks(policy: RuntimePolicy): LoggingPreflightCheck[] {
  const checks = [
    ...collectHttpSecretChecks(policy, 'default'),
    ...collectOtlpSecretChecks(policy, 'default'),
    ...collectSinkSecretChecks(policy, 'default'),
  ];
  if (policy.audit.enabled) {
    checks.push(
      ...collectHttpSecretChecks(policy, 'audit'),
      ...collectOtlpSecretChecks(policy, 'audit'),
      ...collectSinkSecretChecks(policy, 'audit'),
    );
  }

  if (checks.length === 0) {
    checks.push(skippedCheck(
      'secrets-none',
      'Credential readiness',
      'No remote destinations are configured, so there are no auth or TLS references to inspect.',
      { kind: 'destination' },
    ));
  }

  return checks;
}

function collectHttpSecretChecks(policy: RuntimePolicy, channel: 'default' | 'audit'): LoggingPreflightCheck[] {
  const channelPolicy = channel === 'audit' ? policy.audit : policy;
  return resolveHttpOutputs(channelPolicy.outputs.http)
    .filter((output) => output.enabled)
    .map((output) => buildDestinationSecretCheck(
      `secret-${channel}-http-${output.id}`,
      `${channelLabel(channel)} HTTP destination: ${output.id}`,
      output.secretPosture,
      {
        kind: 'destination',
        channel,
        transport: 'http',
        destinationId: output.id,
      },
    ));
}

function collectOtlpSecretChecks(policy: RuntimePolicy, channel: 'default' | 'audit'): LoggingPreflightCheck[] {
  const channelPolicy = channel === 'audit' ? policy.audit : policy;
  return resolveOtlpOutputs(channelPolicy.outputs.otlp)
    .filter((output) => output.enabled)
    .map((output) => buildDestinationSecretCheck(
      `secret-${channel}-otlp-${output.id}`,
      `${channelLabel(channel)} OTLP destination: ${output.id}`,
      output.secretPosture,
      {
        kind: 'destination',
        channel,
        transport: 'otlp',
        destinationId: output.id,
      },
    ));
}

function collectSinkSecretChecks(policy: RuntimePolicy, channel: 'default' | 'audit'): LoggingPreflightCheck[] {
  const channelPolicy = channel === 'audit' ? policy.audit : policy;
  return resolveLoggingSinkConfigs(channelPolicy.outputs.sinks)
    .filter((sink) => sink.enabled)
    .map((sink) => {
      const buffered = resolveBufferedHttpSinkOutput(sink);
      return buildDestinationSecretCheck(
        `secret-${channel}-sink-${sink.id}`,
        `${channelLabel(channel)} sink destination: ${sink.id}`,
        buffered?.secretPosture,
        {
          kind: 'destination',
          channel,
          transport: 'sinks',
          destinationId: sink.id,
          sinkId: sink.id,
          sinkType: sink.type,
        },
        buffered
          ? []
          : [`Secret posture diagnostics are not available for the "${sink.type}" sink type before apply.`],
      );
    });
}

function buildReusableSecretCheck(
  id: string,
  label: string,
  posture: SecretPostureRuntimeState | undefined,
  target: LoggingPreflightCheck['target'],
  extraDetails: string[] = [],
): LoggingPreflightCheck {
  if (!posture) {
    return {
      id,
      status: 'pass',
      label,
      summary: 'Reusable config resolved without external auth or TLS references.',
      details: extraDetails,
      remediation: [],
      target,
    };
  }

  return {
    id,
    status: posture.ready ? 'pass' : 'fail',
    label,
    summary: posture.summary,
    details: [
      ...posture.components.flatMap((component) => component.issues.map((issue) => issue.message)),
      ...extraDetails,
    ],
    remediation: posture.remediation,
    target,
  };
}

function buildDestinationSecretCheck(
  id: string,
  label: string,
  posture: SecretPostureRuntimeState | undefined,
  target: LoggingPreflightCheck['target'],
  extraDetails: string[] = [],
): LoggingPreflightCheck {
  if (!posture) {
    return {
      id,
      status: 'pass',
      label,
      summary: 'No external auth or TLS references need readiness checks.',
      details: extraDetails,
      remediation: [],
      target,
    };
  }

  return {
    id,
    status: posture.ready ? 'pass' : 'fail',
    label,
    summary: posture.summary,
    details: [
      ...posture.components.flatMap((component) => component.issues.map((issue) => issue.message)),
      ...extraDetails,
    ],
    remediation: posture.remediation,
    target,
  };
}

function buildHttpSecretPosture(
  output: Partial<HttpOutputConfig>,
  label: string,
): SecretPostureRuntimeState | undefined {
  const authRequired = output.profile === 'datadog'
    || (output.profile === 'splunk-hec' && !hasAuthorizationHeader(output.headers));
  const authConfig = output.auth
    ?? (
      output.profile === 'datadog'
        ? {
          type: 'header' as const,
          header: 'dd-api-key',
          value: output.datadog?.apiKey,
          valueEnv: output.datadog?.apiKeyEnv,
        }
        : undefined
    );
  const authPosture = inspectTransportAuthPosture(authConfig, `${label}.auth`, { required: authRequired });
  const tlsPosture = inspectTransportTlsPosture(output.tls, label);
  return combineSecretComponentPostures(authPosture, tlsPosture);
}

function buildOtlpSecretPosture(
  output: Partial<{
    auth?: TransportAuthConfig;
    tls?: TransportTlsConfig;
  }>,
  label: string,
): SecretPostureRuntimeState | undefined {
  const authPosture = inspectTransportAuthPosture(output.auth, `${label}.auth`);
  const tlsPosture = inspectTransportTlsPosture(output.tls, label);
  return combineSecretComponentPostures(authPosture, tlsPosture);
}

function buildSinkSecretPosture(
  sink: Partial<SinkOutputConfig>,
  label: string,
): SecretPostureRuntimeState | undefined {
  const config = isPlainObject(sink.config) ? readBufferedHttpSinkConfig(sink.config) : undefined;
  if (!config) {
    return undefined;
  }

  return buildHttpSecretPosture({
    profile: sink.profile,
    auth: config.auth,
    tls: config.tls,
    headers: config.headers,
    datadog: isPlainObject(config.profileConfig)
      ? {
        apiKey: typeof config.profileConfig.apiKey === 'string' ? config.profileConfig.apiKey : undefined,
        apiKeyEnv: typeof config.profileConfig.apiKeyEnv === 'string' ? config.profileConfig.apiKeyEnv : undefined,
      }
      : undefined,
  }, `${label}.config`);
}

function hasAuthorizationHeader(headers: Record<string, string> | undefined): boolean {
  if (!headers) {
    return false;
  }

  return Object.keys(headers).some((header) => header.toLowerCase() === 'authorization');
}
