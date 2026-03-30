import pino, { type Logger } from 'pino';
import type { PlugContext } from '../../core/context.js';
import { createMasker, type Masker } from './masking.js';
import { HttpDeliveryManager } from './http-delivery.js';
import { OtlpDeliveryManager } from './otlp-delivery.js';
import { DEFAULT_PLUGCORE_SERVICE_VERSION } from './shared.js';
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
  RuntimeChannelPolicy,
} from './types.js';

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

export function createHttpDeliveryDiagnosticEvent(
  destinationId: string,
  profile: string,
): LoggingSinkEvent {
  return {
    shaped: {
      msg: 'PlugCore delivery diagnostic',
      eventType: 'plugcore.delivery.test',
      outcome: 'success',
      timestamp: new Date().toISOString(),
      requestId: `delivery-test-${destinationId}`,
      correlationId: `delivery-test-${destinationId}`,
      serviceName: 'plugcore',
      serviceVersion: DEFAULT_PLUGCORE_SERVICE_VERSION,
      environment: process.env.NODE_ENV ?? 'development',
      hostname: 'plugcore',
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

export async function closeChannelRuntime(runtime: ChannelRuntime): Promise<void> {
  runtime.logger?.flush();
  await Promise.all([
    runtime.httpDeliveryManager?.close(),
    runtime.otlpDeliveryManager?.close(),
    ...runtime.sinks.map((sink) => sink.instance.close()),
  ]);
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
