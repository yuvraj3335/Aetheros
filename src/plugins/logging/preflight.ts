import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import type { Agent } from 'undici';
import {
  buildOtlpExportRequestPreview,
  resolveOtlpOutputs,
  type ResolvedOtlpOutputConfig,
} from './otlp-delivery.js';
import {
  resolveHttpOutputs,
  type ResolvedHttpOutputConfig,
} from './http-delivery.js';
import { resolveLoggingSinkConfigs, type ResolvedLoggingSinkConfig } from './sinks.js';
import { buildLoggingVendorBatch, buildLoggingVendorPayload } from './vendor-profiles.js';
import { normalizeConfig, validateLoggingConfig } from './config-resolution.js';
import { cloneTransportAuthConfig, inspectTransportAuthPosture } from './transport-auth.js';
import { closeTransportDispatchers, cloneTransportTlsConfig, inspectTransportTlsPosture } from './transport-security.js';
import { combineSecretComponentPostures, type SecretPostureRuntimeState } from './secret-posture.js';
import {
  cloneValue,
  DEFAULT_AETHEROS_SERVICE_VERSION,
  isPlainObject,
  isStringRecord,
  sanitizePathSegment,
} from './shared.js';
import type {
  CanonicalLogEvent,
  LoggingConfig,
  RuntimePolicy,
} from './types.js';
import {
  readTransportAuthConfig,
  readTransportTlsConfig,
  type CompressionFormat,
  type HttpOutputConfig,
  type HttpOutputFormat,
  type OutputRoutingConfig,
  type SinkOutputConfig,
  type TransportAuthConfig,
  type TransportTlsConfig,
} from './transports.js';

export const LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS = 12;
const LOGGING_PREFLIGHT_MAX_TIMEOUT_MS = 4000;

export type LoggingPreflightCheckStatus = 'pass' | 'fail' | 'warn' | 'skip';
export type LoggingPreflightCategoryKey = 'validation' | 'reusable' | 'secrets' | 'spillover' | 'connectivity';

export interface LoggingPreflightCheck {
  id: string;
  status: LoggingPreflightCheckStatus;
  label: string;
  summary: string;
  details: string[];
  remediation: string[];
  target: {
    kind: 'config' | 'reusable' | 'destination' | 'delivery';
    channel?: 'default' | 'audit';
    transport?: 'http' | 'otlp' | 'sinks';
    destinationId?: string;
    sinkId?: string;
    reusableType?: 'remote-default' | 'output-template' | 'delivery-template';
    reusableName?: string;
    sinkType?: string;
  };
}

export interface LoggingPreflightCategoryResult {
  status: LoggingPreflightCheckStatus;
  summary: string;
  checks: LoggingPreflightCheck[];
}

export interface LoggingPreflightResult {
  ok: boolean;
  scope: 'live' | 'draft';
  checkedAt: string;
  summary: {
    totalChecks: number;
    passed: number;
    failed: number;
    warnings: number;
    skipped: number;
    destinationChecks: number;
    reusableChecks: number;
    connectivityChecksRun: number;
    connectivityChecksSkipped: number;
  };
  limits: {
    maxConnectivityChecks: number;
  };
  categories: Record<LoggingPreflightCategoryKey, LoggingPreflightCategoryResult>;
}

export interface LoggingPreflightRequest {
  config?: LoggingConfig;
  includeConnectivity?: boolean;
  maxConnectivityChecks?: number;
}

interface BufferedHttpSinkConfigShape {
  url?: string;
  allowInternalTargets?: boolean;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
  timeoutMs?: number;
  compression?: CompressionFormat;
  profileConfig?: Record<string, unknown>;
}

export async function runLoggingPreflight(input: {
  storedConfig: LoggingConfig;
  request?: LoggingPreflightRequest;
}): Promise<LoggingPreflightResult> {
  const request = input.request ?? {};
  const scope = request.config ? 'draft' : 'live';
  const checkedAt = new Date().toISOString();
  const categories: Record<LoggingPreflightCategoryKey, LoggingPreflightCheck[]> = {
    validation: [],
    reusable: [],
    secrets: [],
    spillover: [],
    connectivity: [],
  };

  const config = cloneValue(request.config ?? input.storedConfig);
  const includeConnectivity = request.includeConnectivity !== false;
  const maxConnectivityChecks = clampConnectivityLimit(request.maxConnectivityChecks);

  let policy: RuntimePolicy;
  try {
    validateLoggingConfig(config);
    policy = normalizeConfig(config);
    categories.validation.push({
      id: 'validation-ok',
      status: 'pass',
      label: 'Logging configuration validation',
      summary: 'The logging config resolved successfully and is safe to preflight.',
      details: [
        'Config shape, delivery settings, reusable templates/defaults, and runtime logging options all passed validation.',
      ],
      remediation: [],
      target: { kind: 'config' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    categories.validation.push({
      id: 'validation-failed',
      status: 'fail',
      label: 'Logging configuration validation',
      summary: message,
      details: [
        'Fix the config validation error before running delivery readiness checks.',
      ],
      remediation: [
        'Correct the invalid field shown above and run the preflight again.',
      ],
      target: { kind: 'config' },
    });

    categories.reusable.push(skippedCheck(
      'reusable-skipped',
      'Reusable config resolution',
      'Skipped because the logging config did not validate.',
      { kind: 'reusable' },
    ));
    categories.secrets.push(skippedCheck(
      'secrets-skipped',
      'Credential readiness',
      'Skipped because the logging config did not validate.',
      { kind: 'reusable' },
    ));
    categories.spillover.push(skippedCheck(
      'spillover-skipped',
      'Spillover readiness',
      'Skipped because the logging config did not validate.',
      { kind: 'delivery' },
    ));
    categories.connectivity.push(skippedCheck(
      'connectivity-skipped',
      'Destination connectivity',
      'Skipped because the logging config did not validate.',
      { kind: 'destination' },
    ));

    return finalizePreflightResult({
      scope,
      checkedAt,
      maxConnectivityChecks,
      categories,
      connectivityChecksRun: 0,
      connectivityChecksSkipped: 0,
    });
  }

  categories.reusable.push(...collectReusableChecks(config));
  categories.secrets.push(...collectSecretChecks(policy));
  categories.spillover.push(...await collectSpilloverChecks(policy));

  const connectivity = await collectConnectivityChecks(policy, maxConnectivityChecks, includeConnectivity);
  categories.connectivity.push(...connectivity.checks);

  return finalizePreflightResult({
    scope,
    checkedAt,
    maxConnectivityChecks,
    categories,
    connectivityChecksRun: connectivity.checksRun,
    connectivityChecksSkipped: connectivity.checksSkipped,
  });
}

function collectReusableChecks(config: LoggingConfig): LoggingPreflightCheck[] {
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

function collectSecretChecks(policy: RuntimePolicy): LoggingPreflightCheck[] {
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

async function collectSpilloverChecks(policy: RuntimePolicy): Promise<LoggingPreflightCheck[]> {
  const checks: LoggingPreflightCheck[] = [];

  checks.push(...await collectChannelSpilloverChecks(policy, 'default'));
  if (policy.audit.enabled) {
    checks.push(...await collectChannelSpilloverChecks(policy, 'audit'));
  }

  if (checks.length === 0) {
    checks.push(skippedCheck(
      'spillover-none',
      'Spillover readiness',
      'Disk spillover is disabled for all configured channels.',
      { kind: 'delivery' },
    ));
  }

  return checks;
}

async function collectChannelSpilloverChecks(
  policy: RuntimePolicy,
  channel: 'default' | 'audit',
): Promise<LoggingPreflightCheck[]> {
  const checks: LoggingPreflightCheck[] = [];
  const channelPolicy = channel === 'audit' ? policy.audit : policy;
  if (!channelPolicy.delivery.spillover.enabled) {
    return checks;
  }

  const destinations = [
    ...resolveHttpOutputs(channelPolicy.outputs.http).filter((output) => output.enabled),
    ...resolveOtlpOutputs(channelPolicy.outputs.otlp).filter((output) => output.enabled),
  ];
  const sinks = resolveLoggingSinkConfigs(channelPolicy.outputs.sinks).filter((sink) => sink.enabled);

  for (const output of destinations) {
    const transport = 'protocol' in output ? 'otlp' : 'http';
    const targetPath = resolveScopedSpilloverPath(
      channelPolicy.delivery.spillover.path,
      channel,
      transport,
      output.id,
    );
    checks.push(await buildSpilloverCheck(
      `spillover-${channel}-${transport}-${output.id}`,
      `${channelLabel(channel)} ${transport.toUpperCase()} spillover: ${output.id}`,
      targetPath,
      {
        kind: 'delivery',
        channel,
        transport,
        destinationId: output.id,
      },
    ));
  }

  for (const sink of sinks) {
    const targetPath = resolveScopedSpilloverPath(
      channelPolicy.delivery.spillover.path,
      channel,
      'sinks',
      sink.id,
      sink.id,
    );
    checks.push(await buildSpilloverCheck(
      `spillover-${channel}-sinks-${sink.id}`,
      `${channelLabel(channel)} sink spillover: ${sink.id}`,
      targetPath,
      {
        kind: 'delivery',
        channel,
        transport: 'sinks',
        destinationId: sink.id,
        sinkId: sink.id,
        sinkType: sink.type,
      },
    ));
  }

  return checks;
}

async function collectConnectivityChecks(
  policy: RuntimePolicy,
  maxConnectivityChecks: number,
  includeConnectivity: boolean,
): Promise<{
  checks: LoggingPreflightCheck[];
  checksRun: number;
  checksSkipped: number;
}> {
  const checks: LoggingPreflightCheck[] = [];
  const connectivityTargets = [
    ...buildConnectivityTargets(policy, 'default'),
  ];
  if (policy.audit.enabled) {
    connectivityTargets.push(...buildConnectivityTargets(policy, 'audit'));
  }

  if (connectivityTargets.length === 0) {
    checks.push(skippedCheck(
      'connectivity-none',
      'Destination connectivity',
      'No remote destinations are configured, so there is nothing to probe.',
      { kind: 'destination' },
    ));
    return { checks, checksRun: 0, checksSkipped: 0 };
  }

  if (!includeConnectivity) {
    checks.push(skippedCheck(
      'connectivity-disabled',
      'Destination connectivity',
      'Connectivity diagnostics were skipped for this preflight run.',
      { kind: 'destination' },
      ['Re-run the preflight with connectivity enabled when you want to test remote endpoints.'],
    ));
    return {
      checks,
      checksRun: 0,
      checksSkipped: connectivityTargets.length,
    };
  }

  let checksRun = 0;
  let checksSkipped = 0;
  let limitSkipped = 0;
  for (const target of connectivityTargets) {
    if (checksRun >= maxConnectivityChecks) {
      checksSkipped += 1;
      limitSkipped += 1;
      continue;
    }

    if (target.secretPosture?.ready === false) {
      checks.push(skippedCheck(
        `connectivity-blocked-${target.channel}-${target.transport}-${target.id}`,
        target.label,
        target.secretPosture.summary,
        {
          kind: 'destination',
          channel: target.channel,
          transport: target.transport,
          destinationId: target.id,
          sinkId: target.sinkId,
          sinkType: target.sinkType,
        },
        target.secretPosture.remediation,
      ));
      checksSkipped += 1;
      continue;
    }

    const check = await target.run();
    checks.push(check);
    if (check.status === 'skip') {
      checksSkipped += 1;
      continue;
    }

    checksRun += 1;
  }

  if (limitSkipped > 0) {
    checks.push({
      id: 'connectivity-limit',
      status: 'warn',
      label: 'Connectivity limit reached',
      summary: `Skipped ${limitSkipped} destination probe${limitSkipped === 1 ? '' : 's'} after reaching the safety limit of ${maxConnectivityChecks}.`,
      details: [
        'Preflight connectivity checks are intentionally bounded so the operator UI cannot fan out unbounded outbound probes.',
      ],
      remediation: [
        'Re-run preflight after trimming destinations, or temporarily test individual destinations with runtime controls after apply.',
      ],
      target: { kind: 'destination' },
    });
  }

  return { checks, checksRun, checksSkipped };
}

function buildConnectivityTargets(
  policy: RuntimePolicy,
  channel: 'default' | 'audit',
): Array<{
  id: string;
  label: string;
  channel: 'default' | 'audit';
  transport: 'http' | 'otlp' | 'sinks';
  sinkId?: string;
  sinkType?: string;
  secretPosture?: SecretPostureRuntimeState;
  run: () => Promise<LoggingPreflightCheck>;
}> {
  const channelPolicy = channel === 'audit' ? policy.audit : policy;
  const httpOutputs = resolveHttpOutputs(channelPolicy.outputs.http).filter((output) => output.enabled);
  const otlpOutputs = resolveOtlpOutputs(channelPolicy.outputs.otlp).filter((output) => output.enabled);
  const sinks = resolveLoggingSinkConfigs(channelPolicy.outputs.sinks).filter((sink) => sink.enabled);

  return [
    ...httpOutputs.map((output) => ({
      id: output.id,
      label: `${channelLabel(channel)} HTTP destination: ${output.id}`,
      channel,
      transport: 'http' as const,
      secretPosture: output.secretPosture,
      run: async () => runHttpConnectivityCheck(channel, output),
    })),
    ...otlpOutputs.map((output) => ({
      id: output.id,
      label: `${channelLabel(channel)} OTLP destination: ${output.id}`,
      channel,
      transport: 'otlp' as const,
      secretPosture: output.secretPosture,
      run: async () => runOtlpConnectivityCheck(channel, output),
    })),
    ...sinks.map((sink) => {
      const buffered = sink.type === 'buffered-http'
        ? resolveBufferedHttpSinkOutput(sink)
        : null;
      return {
        id: sink.id,
        label: `${channelLabel(channel)} sink destination: ${sink.id}`,
        channel,
        transport: 'sinks' as const,
        sinkId: sink.id,
        sinkType: sink.type,
        secretPosture: buffered?.secretPosture,
        run: async () => {
          if (!buffered) {
            return skippedCheck(
              `connectivity-${channel}-sink-${sink.id}`,
              `${channelLabel(channel)} sink destination: ${sink.id}`,
              `Connectivity diagnostics are not available for the "${sink.type}" sink type before apply.`,
              {
                kind: 'destination',
                channel,
                transport: 'sinks',
                destinationId: sink.id,
                sinkId: sink.id,
                sinkType: sink.type,
              },
              [
                'Use the sink runtime test action after apply, or add a sink-specific diagnostic flow when that sink type ships one.',
              ],
            );
          }
          return runBufferedSinkConnectivityCheck(channel, sink, buffered);
        },
      };
    }),
  ];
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
      const buffered = sink.type === 'buffered-http'
        ? resolveBufferedHttpSinkOutput(sink)
        : null;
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

async function buildSpilloverCheck(
  id: string,
  label: string,
  directoryPath: string,
  target: LoggingPreflightCheck['target'],
): Promise<LoggingPreflightCheck> {
  try {
    await assertDirectoryWritable(directoryPath);
    return {
      id,
      status: 'pass',
      label,
      summary: 'Spillover path is writable.',
      details: [
        `Checked path: ${directoryPath}`,
      ],
      remediation: [],
      target,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id,
      status: 'fail',
      label,
      summary: `Spillover path is not writable: ${message}`,
      details: [
        `Checked path: ${directoryPath}`,
      ],
      remediation: [
        'Create the spillover directory if it does not exist.',
        'Grant the Aetheros process write permission to the spillover path.',
        'If the path should not be writable, disable spillover or choose a different directory.',
      ],
      target,
    };
  }
}

async function runHttpConnectivityCheck(
  channel: 'default' | 'audit',
  output: ResolvedHttpOutputConfig,
): Promise<LoggingPreflightCheck> {
  const request = buildHttpDiagnosticRequest(output);
  try {
    const response = await sendDiagnosticRequest(output.url, request.headers, request.body, output.dispatcher, output.timeoutMs);
    if (response.ok) {
      return {
        id: `connectivity-${channel}-http-${output.id}`,
        status: 'pass',
        label: `${channelLabel(channel)} HTTP destination: ${output.id}`,
        summary: `Connectivity diagnostic succeeded with HTTP ${response.status}.`,
        details: [
          `Profile: ${output.profile}`,
          `URL: ${output.url}`,
        ],
        remediation: [],
        target: {
          kind: 'destination',
          channel,
          transport: 'http',
          destinationId: output.id,
        },
      };
    }

    return {
      id: `connectivity-${channel}-http-${output.id}`,
      status: 'fail',
      label: `${channelLabel(channel)} HTTP destination: ${output.id}`,
      summary: `Connectivity diagnostic failed with HTTP ${response.status}.`,
      details: [
        `Profile: ${output.profile}`,
        `URL: ${output.url}`,
      ],
      remediation: connectivityRemediation(response.status, output.profile),
      target: {
        kind: 'destination',
        channel,
        transport: 'http',
        destinationId: output.id,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id: `connectivity-${channel}-http-${output.id}`,
      status: 'fail',
      label: `${channelLabel(channel)} HTTP destination: ${output.id}`,
      summary: `Connectivity diagnostic failed: ${message}`,
      details: [
        `Profile: ${output.profile}`,
        `URL: ${output.url}`,
      ],
      remediation: [
        'Verify the destination URL, TLS trust settings, and network path from Aetheros to the remote intake.',
        'Confirm that the destination accepts HTTPS/HTTP POST requests from this environment.',
      ],
      target: {
        kind: 'destination',
        channel,
        transport: 'http',
        destinationId: output.id,
      },
    };
  } finally {
    await closeTransportDispatchers([output.dispatcher]);
  }
}

async function runOtlpConnectivityCheck(
  channel: 'default' | 'audit',
  output: ResolvedOtlpOutputConfig,
): Promise<LoggingPreflightCheck> {
  const request = buildOtlpDiagnosticRequest(output);
  try {
    const response = await sendDiagnosticRequest(output.url, request.headers, request.body, output.dispatcher, output.timeoutMs);
    if (response.ok) {
      return {
        id: `connectivity-${channel}-otlp-${output.id}`,
        status: 'pass',
        label: `${channelLabel(channel)} OTLP destination: ${output.id}`,
        summary: `Connectivity diagnostic succeeded with HTTP ${response.status}.`,
        details: [
          `Protocol: ${output.protocol}`,
          `URL: ${output.url}`,
        ],
        remediation: [],
        target: {
          kind: 'destination',
          channel,
          transport: 'otlp',
          destinationId: output.id,
        },
      };
    }

    return {
      id: `connectivity-${channel}-otlp-${output.id}`,
      status: 'fail',
      label: `${channelLabel(channel)} OTLP destination: ${output.id}`,
      summary: `Connectivity diagnostic failed with HTTP ${response.status}.`,
      details: [
        `Protocol: ${output.protocol}`,
        `URL: ${output.url}`,
      ],
      remediation: connectivityRemediation(response.status),
      target: {
        kind: 'destination',
        channel,
        transport: 'otlp',
        destinationId: output.id,
      },
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id: `connectivity-${channel}-otlp-${output.id}`,
      status: 'fail',
      label: `${channelLabel(channel)} OTLP destination: ${output.id}`,
      summary: `Connectivity diagnostic failed: ${message}`,
      details: [
        `Protocol: ${output.protocol}`,
        `URL: ${output.url}`,
      ],
      remediation: [
        'Verify the OTLP endpoint path, TLS trust settings, and network path from Aetheros to the collector.',
        'Confirm that the collector accepts OTLP/HTTP JSON POST requests on this endpoint.',
      ],
      target: {
        kind: 'destination',
        channel,
        transport: 'otlp',
        destinationId: output.id,
      },
    };
  } finally {
    await closeTransportDispatchers([output.dispatcher]);
  }
}

async function runBufferedSinkConnectivityCheck(
  channel: 'default' | 'audit',
  sink: ResolvedLoggingSinkConfig,
  output: ResolvedHttpOutputConfig,
): Promise<LoggingPreflightCheck> {
  const result = await runHttpConnectivityCheck(channel, output);
  return {
    ...result,
    id: `connectivity-${channel}-sink-${sink.id}`,
    label: `${channelLabel(channel)} sink destination: ${sink.id}`,
    details: [
      `Sink type: ${sink.type}`,
      ...result.details,
    ],
    target: {
      kind: 'destination',
      channel,
      transport: 'sinks',
      destinationId: sink.id,
      sinkId: sink.id,
      sinkType: sink.type,
    },
  };
}

function buildHttpDiagnosticRequest(output: ResolvedHttpOutputConfig): {
  headers: Record<string, string>;
  body: string | Buffer;
} {
  const payload = buildLoggingVendorPayload(output.profile, {
    sinkId: output.id,
    event: {
      shaped: createHttpDiagnosticEvent(output),
    },
    config: { ...output.profileConfig },
  });
  const batch = buildLoggingVendorBatch(output.profile, {
    sinkId: output.id,
    payloads: [payload],
    config: { ...output.profileConfig },
    format: output.format,
  });

  const headers: Record<string, string> = {
    accept: 'application/json',
    'content-type': batch.contentType,
    ...output.headers,
  };

  let body: string | Buffer = batch.body;
  if (output.compression === 'gzip') {
    body = gzipSync(batch.body);
    headers['content-encoding'] = 'gzip';
    headers['content-length'] = String(body.length);
  } else {
    headers['content-length'] = String(Buffer.byteLength(batch.body));
  }

  return { headers, body };
}

function buildOtlpDiagnosticRequest(output: ResolvedOtlpOutputConfig): {
  headers: Record<string, string>;
  body: string | Buffer;
} {
  const exportRequest = buildOtlpExportRequestPreview(output, [createOtlpDiagnosticEvent(output)]);
  const serialized = JSON.stringify(exportRequest);
  const headers: Record<string, string> = {
    accept: 'application/json',
    'content-type': 'application/json',
    ...output.headers,
  };

  let body: string | Buffer = serialized;
  if (output.compression === 'gzip') {
    body = gzipSync(serialized);
    headers['content-encoding'] = 'gzip';
    headers['content-length'] = String(body.length);
  } else {
    headers['content-length'] = String(Buffer.byteLength(serialized));
  }

  return { headers, body };
}

async function sendDiagnosticRequest(
  url: string,
  headers: Record<string, string>,
  body: string | Buffer,
  dispatcher: Agent | undefined,
  timeoutMs: number,
): Promise<Response> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), Math.min(timeoutMs, LOGGING_PREFLIGHT_MAX_TIMEOUT_MS));
  timeout.unref();

  try {
    return await fetch(url, {
      method: 'POST',
      headers,
      body: typeof body === 'string' ? body : new Uint8Array(body),
      dispatcher,
      signal: controller.signal,
    } as RequestInit & { dispatcher?: Agent });
  } finally {
    clearTimeout(timeout);
  }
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
  const config = isPlainObject(sink.config) ? sink.config as BufferedHttpSinkConfigShape : undefined;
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

function resolveBufferedHttpSinkOutput(sink: ResolvedLoggingSinkConfig): ResolvedHttpOutputConfig | null {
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

function readBufferedHttpSinkConfig(config: Record<string, unknown>): BufferedHttpSinkConfigShape {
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

async function assertDirectoryWritable(directoryPath: string): Promise<void> {
  const absolutePath = path.resolve(directoryPath);
  const created: string[] = [];
  let current = absolutePath;
  const missing: string[] = [];

  while (!fs.existsSync(current)) {
    missing.push(current);
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  for (const directory of missing.reverse()) {
    await fs.promises.mkdir(directory);
    created.push(directory);
  }

  const probeFile = path.join(absolutePath, `.aetheros-preflight-${process.pid}-${Date.now()}.tmp`);
  try {
    await fs.promises.writeFile(probeFile, 'ok', 'utf8');
    await fs.promises.rm(probeFile, { force: true });
  } finally {
    for (const directory of created.reverse()) {
      await fs.promises.rmdir(directory).catch(() => undefined);
    }
  }
}

function resolveScopedSpilloverPath(
  basePath: string | undefined,
  channel: 'default' | 'audit',
  transport: 'http' | 'otlp' | 'sinks',
  destinationId: string,
  sinkId?: string,
): string {
  const segments = sinkId
    ? [sanitizePathSegment(channel, 'channel'), sanitizePathSegment(transport, 'transport'), sanitizePathSegment(sinkId, 'sink'), sanitizePathSegment(destinationId, 'destination')]
    : [sanitizePathSegment(channel, 'channel'), sanitizePathSegment(transport, 'transport'), sanitizePathSegment(destinationId, 'destination')];
  return path.join(path.resolve(basePath ?? './data/logging-spillover'), ...segments);
}

function finalizePreflightResult(input: {
  scope: 'live' | 'draft';
  checkedAt: string;
  maxConnectivityChecks: number;
  categories: Record<LoggingPreflightCategoryKey, LoggingPreflightCheck[]>;
  connectivityChecksRun: number;
  connectivityChecksSkipped: number;
}): LoggingPreflightResult {
  const categoryResults = Object.fromEntries(
    Object.entries(input.categories).map(([name, checks]) => [name, summarizeCategory(checks)]),
  ) as Record<LoggingPreflightCategoryKey, LoggingPreflightCategoryResult>;
  const allChecks = Object.values(input.categories).flat();
  const passed = allChecks.filter((check) => check.status === 'pass').length;
  const failed = allChecks.filter((check) => check.status === 'fail').length;
  const warnings = allChecks.filter((check) => check.status === 'warn').length;
  const skipped = allChecks.filter((check) => check.status === 'skip').length;

  return {
    ok: failed === 0,
    scope: input.scope,
    checkedAt: input.checkedAt,
    summary: {
      totalChecks: allChecks.length,
      passed,
      failed,
      warnings,
      skipped,
      destinationChecks: allChecks.filter((check) => check.target.kind === 'destination').length,
      reusableChecks: allChecks.filter((check) => check.target.kind === 'reusable').length,
      connectivityChecksRun: input.connectivityChecksRun,
      connectivityChecksSkipped: input.connectivityChecksSkipped,
    },
    limits: {
      maxConnectivityChecks: input.maxConnectivityChecks,
    },
    categories: categoryResults,
  };
}

function summarizeCategory(checks: LoggingPreflightCheck[]): LoggingPreflightCategoryResult {
  const failed = checks.filter((check) => check.status === 'fail').length;
  const warnings = checks.filter((check) => check.status === 'warn').length;
  const passed = checks.filter((check) => check.status === 'pass').length;
  const skipped = checks.filter((check) => check.status === 'skip').length;
  const status: LoggingPreflightCheckStatus = failed > 0
    ? 'fail'
    : warnings > 0
      ? 'warn'
      : passed > 0
        ? 'pass'
        : 'skip';

  const parts: string[] = [];
  if (passed > 0) parts.push(`${passed} passed`);
  if (failed > 0) parts.push(`${failed} failed`);
  if (warnings > 0) parts.push(`${warnings} warning${warnings === 1 ? '' : 's'}`);
  if (skipped > 0) parts.push(`${skipped} skipped`);

  return {
    status,
    summary: parts.length > 0 ? parts.join(', ') : 'No checks ran',
    checks,
  };
}

function skippedCheck(
  id: string,
  label: string,
  summary: string,
  target: LoggingPreflightCheck['target'],
  remediation: string[] = [],
): LoggingPreflightCheck {
  return {
    id,
    status: 'skip',
    label,
    summary,
    details: [],
    remediation,
    target,
  };
}

function clampConnectivityLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS;
  }

  return Math.max(1, Math.min(LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS, Math.floor(value)));
}

function channelLabel(channel: 'default' | 'audit'): string {
  return channel === 'audit' ? 'Audit channel' : 'Default channel';
}

function hasAuthorizationHeader(headers: Record<string, string> | undefined): boolean {
  if (!headers) {
    return false;
  }

  return Object.keys(headers).some((header) => header.toLowerCase() === 'authorization');
}

function isHttpOutputFormat(value: unknown): value is HttpOutputFormat {
  return value === 'json' || value === 'json-array' || value === 'ndjson';
}

function isCompressionFormat(value: unknown): value is CompressionFormat {
  return value === 'none' || value === 'gzip';
}

function connectivityRemediation(statusCode: number, profile?: string): string[] {
  if (statusCode === 401 || statusCode === 403) {
    return [
      `Verify the configured ${profile ?? 'destination'} credentials and auth header settings.`,
      'Confirm that any referenced environment variables or TLS materials are available to Aetheros.',
    ];
  }

  if (statusCode === 404) {
    return [
      'Check the remote intake URL and path.',
      'Confirm that the endpoint is the correct logs ingestion path for this vendor or collector.',
    ];
  }

  if (statusCode === 408 || statusCode === 429 || statusCode >= 500) {
    return [
      'Check remote service availability and network reachability.',
      'Review retry, queue, and spillover settings if this destination is expected to be intermittently unavailable.',
    ];
  }

  return [
    'Inspect the destination configuration, endpoint expectations, and any partner-specific requirements.',
  ];
}

function createHttpDiagnosticEvent(output: ResolvedHttpOutputConfig): Record<string, unknown> {
  return {
    msg: 'Aetheros delivery diagnostic',
    eventType: 'aetheros.delivery.test',
    outcome: 'success',
    timestamp: new Date().toISOString(),
    requestId: `delivery-test-${output.id}`,
    correlationId: `delivery-test-${output.id}`,
    serviceName: 'aetheros',
    serviceVersion: DEFAULT_AETHEROS_SERVICE_VERSION,
    environment: process.env.NODE_ENV ?? 'development',
    hostname: 'aetheros',
    diagnostic: {
      destinationId: output.id,
      profile: output.profile,
      kind: 'http-delivery',
    },
  };
}

function createOtlpDiagnosticEvent(output: ResolvedOtlpOutputConfig): CanonicalLogEvent {
  const timestamp = new Date().toISOString();

  return {
    eventType: 'http.response',
    channel: 'http',
    outcome: 'success',
    message: 'Aetheros delivery diagnostic',
    level: 'info',
    timestamp,
    requestId: `delivery-test-${output.id}`,
    correlationId: `delivery-test-${output.id}`,
    method: 'POST',
    path: '/_aetheros/logging/delivery-test',
    url: '/_aetheros/logging/delivery-test',
    clientIp: '127.0.0.1',
    service: {
      serviceName: 'aetheros',
      serviceVersion: DEFAULT_AETHEROS_SERVICE_VERSION,
      environment: process.env.NODE_ENV ?? 'development',
      hostname: 'aetheros',
    },
    enrichments: {
      'aetheros.delivery.test': true,
      'aetheros.delivery.destination_id': output.id,
      'aetheros.delivery.transport': 'otlp',
    },
  };
}
