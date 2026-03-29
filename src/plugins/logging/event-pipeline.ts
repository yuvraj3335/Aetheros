import type { PlugContext } from '../../core/context.js';
import type { Masker } from './masking.js';
import { EventRingBuffer } from './event-inspector.js';
import { applySchemaProfile } from './event-builder.js';
import { buildSimulationSnapshot } from './simulation.js';
import type { CompiledLoggingProcessor } from './processors.js';
import type { LoggingSinkEvent } from './sinks.js';
import type { RuleDeliveryChannelTargeting } from './rule-delivery-intent.js';
import type {
  CanonicalLogEvent,
  ChannelRuntime,
  RuntimeChannelPolicy,
} from './types.js';

export function normalizeLoggingRuntimeError(error: unknown): Error {
  return error instanceof Error ? error : new Error(String(error));
}

function reportLoggingRuntimeFailure(
  ctx: PlugContext,
  message: string,
  error: unknown,
  details: Record<string, unknown>,
): void {
  try {
    ctx.logger.error(
      {
        ...details,
        err: normalizeLoggingRuntimeError(error),
      },
      message,
    );
  } catch {
    // Keep delivery failures fail-open even if the request logger is degraded.
  }
}

export async function runProcessorChain(
  processors: CompiledLoggingProcessor[],
  ctx: PlugContext,
  channelPolicy: RuntimeChannelPolicy,
  masker: Masker | null,
  event: CanonicalLogEvent,
): Promise<{ event: CanonicalLogEvent | null; droppedBy?: string }> {
  let current: CanonicalLogEvent | null = event;

  for (const processor of processors) {
    current = await processor.process({
      event: current,
      ctx,
      channel: event.channel,
      masker,
      redactionHeaders: channelPolicy.redaction.headers,
      redactionQueryParams: channelPolicy.redaction.queryParams,
    });

    if (!current) {
      return { event: null, droppedBy: processor.id };
    }
  }

  return { event: current };
}

export async function emitEvent(
  runtime: ChannelRuntime,
  policy: RuntimeChannelPolicy,
  processors: CompiledLoggingProcessor[],
  ctx: PlugContext,
  masker: Masker | null,
  event: CanonicalLogEvent,
  inspector?: { enabled: boolean; buffer: EventRingBuffer },
  deliveryTargeting?: RuleDeliveryChannelTargeting | null,
): Promise<void> {
  const processorResult = await runProcessorChain(processors, ctx, policy, masker, event);
  if (!processorResult.event) {
    return;
  }
  const finalEvent = processorResult.event;

  const shaped = applySchemaProfile(policy.schemaProfile, finalEvent);

  if (inspector?.enabled) {
    try {
      inspector.buffer.push({
        channel: finalEvent.channel,
        eventType: finalEvent.eventType,
        level: finalEvent.level,
        method: finalEvent.method,
        path: finalEvent.path,
        statusCode: finalEvent.statusCode,
        durationMs: finalEvent.durationMs,
        event: shaped,
        simulation: buildSimulationSnapshot(ctx, finalEvent, policy, masker),
      });
    } catch {
      // Inspector capture is best-effort — never block event delivery.
    }
  }

  const sinkEvent: LoggingSinkEvent = {
    shaped,
    canonical: finalEvent,
  };
  if (runtime.logger) {
    try {
      runtime.logger[finalEvent.level](shaped);
    } catch (error) {
      reportLoggingRuntimeFailure(ctx, 'Local logging emission failed', error, {
        channel: finalEvent.channel,
        eventType: finalEvent.eventType,
      });
    }
  }

  const deliveries: Promise<void>[] = [];
  if (runtime.httpDeliveryManager && (policy.remoteHttpEnabled || !!deliveryTargeting?.http)) {
    deliveries.push(
      runtime.httpDeliveryManager.enqueue(sinkEvent, deliveryTargeting?.http).catch((error) => {
        reportLoggingRuntimeFailure(ctx, 'HTTP log delivery enqueue failed', error, {
          channel: finalEvent.channel,
          eventType: finalEvent.eventType,
        });
      }),
    );
  }
  if (runtime.otlpDeliveryManager && (policy.remoteOtlpEnabled || !!deliveryTargeting?.otlp)) {
    deliveries.push(
      runtime.otlpDeliveryManager.enqueue(finalEvent, deliveryTargeting?.otlp).catch((error) => {
        reportLoggingRuntimeFailure(ctx, 'OTLP log delivery enqueue failed', error, {
          channel: finalEvent.channel,
          eventType: finalEvent.eventType,
        });
      }),
    );
  }
  if (runtime.sinks.length > 0 && (policy.remoteOutputsEnabled || !!deliveryTargeting?.sinks)) {
    deliveries.push(...runtime.sinks.map((sink) => sink.instance.enqueue(sinkEvent, deliveryTargeting?.sinks).catch((error) => {
      reportLoggingRuntimeFailure(ctx, 'Logging sink enqueue failed', error, {
        channel: finalEvent.channel,
        eventType: finalEvent.eventType,
        sinkId: sink.id,
      });
    })));
  }
  if (deliveries.length > 0) {
    await Promise.all(deliveries);
  }
}
