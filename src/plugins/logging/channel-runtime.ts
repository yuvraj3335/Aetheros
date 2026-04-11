import pino, { type Logger } from 'pino';
import type { PlugContext } from '../../core/context.js';
import { createMasker, type Masker } from './masking.js';
import { HttpDeliveryManager } from './http-delivery.js';
import { OtlpDeliveryManager } from './otlp-delivery.js';
import { DEFAULT_AETHEROS_SERVICE_VERSION, cloneValue, isPlainObject } from './shared.js';
import { buildTransportConfig, type OutputConfig } from './transports.js';
import {
  compileLoggingProcessors,
  type CompiledLoggingProcessor,
} from './processors.js';
import {
  compileLoggingSinks,
  type LoggingSinkEvent,
} from './sinks.js';
import { matchesOutputRouting } from './routing.js';
import { requiresDedicatedLogger } from './config-resolution.js';
import type { SamplingCounters } from './runtime-state.js';
import type {
  ChannelRuntime,
  LoggingRuntimeChannelName,
  RuntimePolicy,
  RuntimeChannelPolicy,
} from './types.js';

export interface RequestScopedRuntimeTopologyDifference {
  channel: LoggingRuntimeChannelName;
  reason: string;
}

export function createEmptyChannelRuntime(): ChannelRuntime {
  return {
    logger: null,
    httpDeliveryManager: null,
    otlpDeliveryManager: null,
    sinks: [],
  };
}

export function createDedicatedLogger(outputs: OutputConfig, channelLabel: string): Logger {
  const transportConfig = buildTransportConfig(outputs);
  if (!transportConfig) {
    throw new Error(`No dedicated transports are configured for the ${channelLabel} logging channel`);
  }

  try {
    return pino(
      {
        level: 'debug',
        base: undefined,
      },
      pino.transport({ targets: transportConfig.targets }),
    );
  } catch (error) {
    throw new Error(
      `${channelLabel} logging transport creation failed: ${
        error instanceof Error ? error.message : String(error)
      }`,
      { cause: error },
    );
  }
}

export function findRequestScopedRuntimeTopologyDifferences(
  basePolicy: RuntimePolicy,
  effectivePolicy: RuntimePolicy,
): RequestScopedRuntimeTopologyDifference[] {
  return [
    ...findChannelRuntimeTopologyDifferences('default', basePolicy, effectivePolicy),
    ...findChannelRuntimeTopologyDifferences('audit', basePolicy.audit, effectivePolicy.audit),
  ];
}

export function formatRequestScopedRuntimeTopologyError(
  differences: RequestScopedRuntimeTopologyDifference[],
): string {
  const summary = differences.map((difference) => `${difference.channel} ${difference.reason}`).join('; ');
  return `Request-scoped logging overrides cannot change runtime-compiled outputs or delivery settings: ${summary}. Apply those changes to the base logging config instead, or use rule.delivery.outputs to target existing destinations/templates per request.`;
}

export function createHttpDeliveryDiagnosticEvent(
  destinationId: string,
  profile: string,
): LoggingSinkEvent {
  return {
    shaped: {
      msg: 'Aetheros delivery diagnostic',
      eventType: 'aetheros.delivery.test',
      outcome: 'success',
      timestamp: new Date().toISOString(),
      requestId: `delivery-test-${destinationId}`,
      correlationId: `delivery-test-${destinationId}`,
      serviceName: 'aetheros',
      serviceVersion: DEFAULT_AETHEROS_SERVICE_VERSION,
      environment: process.env.NODE_ENV ?? 'development',
      hostname: 'aetheros',
      diagnostic: {
        destinationId,
        profile,
        kind: 'http-delivery',
      },
    },
  };
}

export function mergeRuntimeOutputs(
  baseOutputs: OutputConfig,
  ruleTemplateOutputs: OutputConfig,
): OutputConfig {
  return {
    ...baseOutputs,
    http: [...(baseOutputs.http ?? []), ...(ruleTemplateOutputs.http ?? [])],
    otlp: [...(baseOutputs.otlp ?? []), ...(ruleTemplateOutputs.otlp ?? [])],
    sinks: [...(baseOutputs.sinks ?? []), ...(ruleTemplateOutputs.sinks ?? [])],
  };
}

export function createChannelRuntime(
  policy: RuntimeChannelPolicy,
  channelLabel: string,
  ruleTemplateOutputs: OutputConfig,
): ChannelRuntime {
  const runtimeOutputs = mergeRuntimeOutputs(policy.outputs, ruleTemplateOutputs);
  const hasRuntimeHttpOutputs = Array.isArray(runtimeOutputs.http) && runtimeOutputs.http.some((output) => output.enabled !== false);
  const hasRuntimeOtlpOutputs = Array.isArray(runtimeOutputs.otlp) && runtimeOutputs.otlp.some((output) => output.enabled !== false);
  return {
    logger: policy.localOutputsEnabled && requiresDedicatedLogger(policy.outputs)
      ? createDedicatedLogger(policy.outputs, channelLabel)
      : null,
    httpDeliveryManager: hasRuntimeHttpOutputs
      ? new HttpDeliveryManager<LoggingSinkEvent>(
        runtimeOutputs.http,
        policy.delivery,
        {
          shouldEnqueue: ({ event, routing }) => !event.canonical || matchesOutputRouting(routing, event.canonical),
          createDiagnosticEvent: (output) => createHttpDeliveryDiagnosticEvent(output.id, output.profile),
          scope: {
            channel: channelLabel as LoggingRuntimeChannelName,
            transport: 'http',
          },
        },
      )
      : null,
    otlpDeliveryManager: hasRuntimeOtlpOutputs
      ? new OtlpDeliveryManager(runtimeOutputs.otlp, policy.delivery, {
        channel: channelLabel as LoggingRuntimeChannelName,
        transport: 'otlp',
      })
      : null,
    sinks: compileLoggingSinks(runtimeOutputs.sinks, channelLabel as LoggingRuntimeChannelName, policy.delivery),
  };
}

async function flushLogger(logger: Logger | null): Promise<void> {
  if (!logger) {
    return;
  }

  await new Promise<void>((resolve, reject) => {
    logger.flush((error?: Error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

function normalizeCloseError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

interface CloseableRuntimeManager {
  close(options?: { flushTimeoutMs?: number }): Promise<void>;
}

interface CloseableRuntimeSink {
  instance: {
    close(): Promise<void>;
  };
}

export async function closeChannelRuntime(
  runtime: {
    logger: Logger | null;
    httpDeliveryManager: CloseableRuntimeManager | null;
    otlpDeliveryManager: CloseableRuntimeManager | null;
    sinks: CloseableRuntimeSink[];
  },
  options: { ignoreErrors?: boolean; flushTimeoutMs?: number } = {},
): Promise<void> {
  const errors: Error[] = [];

  try {
    await flushLogger(runtime.logger);
  } catch (error) {
    errors.push(normalizeCloseError(error));
  }

  const results = await Promise.allSettled([
    runtime.httpDeliveryManager?.close({ flushTimeoutMs: options.flushTimeoutMs }),
    runtime.otlpDeliveryManager?.close({ flushTimeoutMs: options.flushTimeoutMs }),
    ...runtime.sinks.map((sink) => sink.instance.close()),
  ]);

  results.forEach((result) => {
    if (result.status === 'rejected') {
      errors.push(normalizeCloseError(result.reason));
    }
  });

  if (!options.ignoreErrors && errors.length > 0) {
    throw new AggregateError(errors, 'Failed to close logging channel runtime');
  }
}

export function resolveChannelMasker(
  effectivePolicy: RuntimeChannelPolicy,
  basePolicy: RuntimeChannelPolicy,
  baseMasker: Masker | null,
): Masker | null {
  if (effectivePolicy === basePolicy) {
    return baseMasker;
  }

  if (!effectivePolicy.redaction.masking?.enabled) {
    return null;
  }

  return createMasker(effectivePolicy.redaction.masking);
}

export function resolveChannelLogger(
  ctx: PlugContext,
  effectivePolicy: RuntimeChannelPolicy,
  runtime: ChannelRuntime,
): Logger | null {
  if (!effectivePolicy.localOutputsEnabled) {
    return null;
  }

  return runtime.logger ?? ctx.logger.child({}, { level: effectivePolicy.level });
}

export function resolveChannelProcessors(
  effectivePolicy: RuntimeChannelPolicy,
  basePolicy: RuntimeChannelPolicy,
  baseProcessors: CompiledLoggingProcessor[],
  label: string,
): CompiledLoggingProcessor[] {
  if (effectivePolicy === basePolicy) {
    return baseProcessors;
  }

  return compileLoggingProcessors(effectivePolicy.processors, label);
}

export function emptySamplingCounters(): SamplingCounters {
  return {
    totalRequests: 0,
    sampledResponses: 0,
    droppedBySuccessRate: 0,
    droppedByErrorRate: 0,
    droppedBySlowRate: 0,
  };
}

function findChannelRuntimeTopologyDifferences(
  channel: LoggingRuntimeChannelName,
  basePolicy: RuntimeChannelPolicy,
  effectivePolicy: RuntimeChannelPolicy,
): RequestScopedRuntimeTopologyDifference[] {
  const differences: RequestScopedRuntimeTopologyDifference[] = [];
  const baseMode = resolveChannelRuntimeMode(basePolicy);
  const effectiveMode = resolveChannelRuntimeMode(effectivePolicy);

  if (baseMode !== effectiveMode) {
    differences.push({
      channel,
      reason: `local logger mode would change from ${baseMode} to ${effectiveMode}`,
    });
  } else if (
    baseMode === 'dedicated'
    && !valuesEqual(describeDedicatedLocalOutputs(basePolicy.outputs), describeDedicatedLocalOutputs(effectivePolicy.outputs))
  ) {
    differences.push({
      channel,
      reason: 'dedicated local output settings would differ from the long-lived channel runtime',
    });
  }

  if (!valuesEqual(basePolicy.delivery, effectivePolicy.delivery)) {
    differences.push({
      channel,
      reason: 'delivery queue/batch/retry/spillover settings would differ from the long-lived channel runtime',
    });
  }

  if (!valuesEqual(basePolicy.outputs.http ?? [], effectivePolicy.outputs.http ?? [])) {
    differences.push({
      channel,
      reason: 'HTTP destination configuration would differ from the long-lived channel runtime',
    });
  }

  if (!valuesEqual(basePolicy.outputs.otlp ?? [], effectivePolicy.outputs.otlp ?? [])) {
    differences.push({
      channel,
      reason: 'OTLP destination configuration would differ from the long-lived channel runtime',
    });
  }

  if (!valuesEqual(basePolicy.outputs.sinks ?? [], effectivePolicy.outputs.sinks ?? [])) {
    differences.push({
      channel,
      reason: 'sink destination configuration would differ from the long-lived channel runtime',
    });
  }

  return differences;
}

function describeDedicatedLocalOutputs(outputs: OutputConfig): Pick<OutputConfig, 'stdout' | 'file' | 'errorFile'> {
  return {
    stdout: outputs.stdout ? cloneValue(outputs.stdout) : undefined,
    file: outputs.file ? cloneValue(outputs.file) : undefined,
    errorFile: outputs.errorFile ? cloneValue(outputs.errorFile) : undefined,
  };
}

function valuesEqual(left: unknown, right: unknown): boolean {
  return JSON.stringify(normalizeComparisonValue(left)) === JSON.stringify(normalizeComparisonValue(right));
}

function normalizeComparisonValue(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((entry) => normalizeComparisonValue(entry));
  }

  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, normalizeComparisonValue(value[key])]),
    );
  }

  return value;
}

function resolveChannelRuntimeMode(policy: RuntimeChannelPolicy): 'dedicated' | 'shared-request-logger' | 'disabled' {
  if (!policy.localOutputsEnabled) {
    return 'disabled';
  }

  return requiresDedicatedLogger(policy.outputs) ? 'dedicated' : 'shared-request-logger';
}
