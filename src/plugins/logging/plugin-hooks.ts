import type { PlugContext } from '../../core/context.js';
import type { Masker } from './masking.js';
import type { CompiledLoggingProcessor } from './processors.js';
import {
  resolveChannelLogger,
  resolveChannelMasker,
  resolveChannelProcessors,
} from './channel-runtime.js';
import {
  buildErrorEventFromContext,
  buildRequestEventFromContext,
  buildResponseEventFromContext,
  collectLogEnrichments,
} from './event-builder.js';
import {
  emitEvent,
  normalizeLoggingRuntimeError,
} from './event-pipeline.js';
import { shouldLogResponse } from './sampling.js';
import {
  resolveRuleDeliveryForChannel,
} from './plugin-shared.js';
import {
  resolveEffectiveLoggingPolicy,
  type LoggingPluginState,
} from './plugin-lifecycle.js';
import type {
  CanonicalLogEvent,
  ChannelRuntime,
  LoggingRuntimeChannelName,
  RuntimeChannelPolicy,
  RuntimePolicy,
} from './types.js';

interface ChannelExecutionContext {
  runtimeChannel: LoggingRuntimeChannelName;
  eventChannel: CanonicalLogEvent['channel'];
  channelPolicy: RuntimeChannelPolicy;
  runtime: ChannelRuntime;
  masker: Masker | null;
  processors: CompiledLoggingProcessor[];
  enrichments: Record<string, unknown> | undefined;
}

function resolveChannelExecutionContext(
  state: LoggingPluginState,
  ctx: PlugContext,
  effectivePolicy: RuntimePolicy,
  channel: LoggingRuntimeChannelName,
): ChannelExecutionContext {
  const isAudit = channel === 'audit';
  const channelPolicy = isAudit ? effectivePolicy.audit : effectivePolicy;
  const basePolicy = isAudit ? state.policy.audit : state.policy;
  const runtime = isAudit ? state.auditRuntime : state.defaultRuntime;
  const masker = resolveChannelMasker(
    channelPolicy,
    basePolicy,
    isAudit ? state.auditMasker : state.defaultMasker,
  );
  const processors = resolveChannelProcessors(
    channelPolicy,
    basePolicy,
    isAudit ? state.auditProcessors : state.defaultProcessors,
    isAudit ? 'logging.audit.processors' : 'logging.processors',
  );
  const enrichments = collectLogEnrichments(
    ctx.state,
    masker,
    isAudit ? ['_log.', '_audit.'] : undefined,
  );

  return {
    runtimeChannel: channel,
    eventChannel: isAudit ? 'audit' : 'http',
    channelPolicy,
    runtime,
    masker,
    processors,
    enrichments,
  };
}

async function runChannelEmission(
  ctx: PlugContext,
  channel: LoggingRuntimeChannelName,
  hook: 'onRequest' | 'onResponse' | 'onError',
  emit: () => Promise<void>,
): Promise<void> {
  try {
    await emit();
  } catch (error) {
    ctx.logger.error(
      {
        err: normalizeLoggingRuntimeError(error),
        channel,
        hook,
      },
      'Logging channel emission failed',
    );
  }
}

async function emitRequestForChannel(
  state: LoggingPluginState,
  ctx: PlugContext,
  execution: ChannelExecutionContext,
): Promise<void> {
  if (execution.channelPolicy.outputsMuted || !execution.channelPolicy.capture.request.enabled) {
    return;
  }

  const deliveryTargeting = resolveRuleDeliveryForChannel(
    ctx,
    state.storedConfig,
    execution.runtimeChannel,
  );
  const event = buildRequestEventFromContext(
    ctx,
    execution.eventChannel,
    execution.channelPolicy,
    execution.masker,
    execution.enrichments,
  );

  await emitEvent(
    {
      ...execution.runtime,
      logger: resolveChannelLogger(ctx, execution.channelPolicy, execution.runtime),
    },
    execution.channelPolicy,
    execution.processors,
    ctx,
    execution.masker,
    event,
    { enabled: state.inspectorEnabled, buffer: state.eventBuffer },
    deliveryTargeting,
  );
}

async function emitResponseForChannel(
  state: LoggingPluginState,
  ctx: PlugContext,
  execution: ChannelExecutionContext,
  durationMs: number,
): Promise<void> {
  if (execution.channelPolicy.outputsMuted) {
    return;
  }

  const counters = execution.runtimeChannel === 'audit'
    ? state.auditSamplingCounters
    : state.defaultSamplingCounters;
  const { shouldLog, level, slow, tier } = shouldLogResponse(
    execution.channelPolicy,
    ctx.response.statusCode,
    durationMs,
    ctx.request.id,
  );

  counters.totalRequests += 1;
  if (shouldLog) {
    counters.sampledResponses += 1;
  } else if (tier === 'success') {
    counters.droppedBySuccessRate += 1;
  } else if (tier === 'error') {
    counters.droppedByErrorRate += 1;
  } else {
    counters.droppedBySlowRate += 1;
  }

  if (!shouldLog) {
    return;
  }

  const deliveryTargeting = resolveRuleDeliveryForChannel(
    ctx,
    state.storedConfig,
    execution.runtimeChannel,
  );
  const event = buildResponseEventFromContext(
    ctx,
    execution.eventChannel,
    execution.channelPolicy,
    execution.masker,
    execution.enrichments,
    durationMs,
    level,
    slow,
  );

  await emitEvent(
    {
      ...execution.runtime,
      logger: resolveChannelLogger(ctx, execution.channelPolicy, execution.runtime),
    },
    execution.channelPolicy,
    execution.processors,
    ctx,
    execution.masker,
    event,
    { enabled: state.inspectorEnabled, buffer: state.eventBuffer },
    deliveryTargeting,
  );
}

async function emitErrorForChannel(
  state: LoggingPluginState,
  ctx: PlugContext,
  execution: ChannelExecutionContext,
  error: Error,
  durationMs: number,
): Promise<void> {
  if (execution.channelPolicy.outputsMuted || !execution.channelPolicy.capture.error.enabled) {
    return;
  }

  const deliveryTargeting = resolveRuleDeliveryForChannel(
    ctx,
    state.storedConfig,
    execution.runtimeChannel,
  );
  const event = buildErrorEventFromContext(
    ctx,
    execution.eventChannel,
    execution.channelPolicy,
    execution.enrichments,
    error,
    durationMs,
  );

  await emitEvent(
    {
      ...execution.runtime,
      logger: resolveChannelLogger(ctx, execution.channelPolicy, execution.runtime),
    },
    execution.channelPolicy,
    execution.processors,
    ctx,
    execution.masker,
    event,
    { enabled: state.inspectorEnabled, buffer: state.eventBuffer },
    deliveryTargeting,
  );
}

export async function runLoggingOnRequest(
  state: LoggingPluginState,
  ctx: PlugContext,
): Promise<void> {
  const effectivePolicy = resolveEffectiveLoggingPolicy(state, ctx);
  await runChannelEmission(ctx, 'default', 'onRequest', async () => {
    await emitRequestForChannel(
      state,
      ctx,
      resolveChannelExecutionContext(state, ctx, effectivePolicy, 'default'),
    );
  });

  if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.request) {
    return;
  }

  await runChannelEmission(ctx, 'audit', 'onRequest', async () => {
    await emitRequestForChannel(
      state,
      ctx,
      resolveChannelExecutionContext(state, ctx, effectivePolicy, 'audit'),
    );
  });
}

export async function runLoggingOnResponse(
  state: LoggingPluginState,
  ctx: PlugContext,
): Promise<void> {
  const effectivePolicy = resolveEffectiveLoggingPolicy(state, ctx);
  const durationMs = Number(process.hrtime.bigint() - ctx.request.startTime) / 1_000_000;
  await runChannelEmission(ctx, 'default', 'onResponse', async () => {
    await emitResponseForChannel(
      state,
      ctx,
      resolveChannelExecutionContext(state, ctx, effectivePolicy, 'default'),
      durationMs,
    );
  });

  if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.response) {
    return;
  }

  await runChannelEmission(ctx, 'audit', 'onResponse', async () => {
    await emitResponseForChannel(
      state,
      ctx,
      resolveChannelExecutionContext(state, ctx, effectivePolicy, 'audit'),
      durationMs,
    );
  });
}

export async function runLoggingOnError(
  state: LoggingPluginState,
  ctx: PlugContext,
  error: Error,
): Promise<void> {
  const effectivePolicy = resolveEffectiveLoggingPolicy(state, ctx);
  const durationMs = ctx.timing.totalDuration > 0
    ? ctx.timing.totalDuration
    : Number(process.hrtime.bigint() - ctx.request.startTime) / 1_000_000;
  await runChannelEmission(ctx, 'default', 'onError', async () => {
    await emitErrorForChannel(
      state,
      ctx,
      resolveChannelExecutionContext(state, ctx, effectivePolicy, 'default'),
      error,
      durationMs,
    );
  });

  if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.error) {
    return;
  }

  await runChannelEmission(ctx, 'audit', 'onError', async () => {
    await emitErrorForChannel(
      state,
      ctx,
      resolveChannelExecutionContext(state, ctx, effectivePolicy, 'audit'),
      error,
      durationMs,
    );
  });
}
