import { gzipSync } from 'node:zlib';
import type { Agent } from 'undici';
import {
  buildOtlpExportRequestPreview,
  resolveOtlpOutputs,
  type ResolvedOtlpOutputConfig,
} from '../otlp-delivery.js';
import {
  resolveHttpOutputs,
  type ResolvedHttpOutputConfig,
} from '../http-delivery.js';
import { resolveLoggingSinkConfigs, type ResolvedLoggingSinkConfig } from '../sinks.js';
import { buildLoggingVendorBatch, buildLoggingVendorPayload } from '../vendor-profiles.js';
import { closeTransportDispatchers } from '../transport-security.js';
import { DEFAULT_AETHEROS_SERVICE_VERSION } from '../shared.js';
import type { CanonicalLogEvent, RuntimePolicy } from '../types.js';
import { resolveBufferedHttpSinkOutput } from './buffered-sink.js';
import { channelLabel, connectivityRemediation, skippedCheck } from './result.js';
import {
  LOGGING_PREFLIGHT_MAX_TIMEOUT_MS,
  type LoggingPreflightCheck,
} from './types.js';

export async function collectConnectivityChecks(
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
  secretPosture?: { ready: boolean; summary: string; remediation: string[] };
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
      const buffered = resolveBufferedHttpSinkOutput(sink);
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
