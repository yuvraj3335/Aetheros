import pino, { Logger } from 'pino';
import type { RuleConfig } from '../config/schema.js';
import type { PlugContext } from '../core/context.js';
import type { Plugin, PluginConfig } from './plugin.interface.js';
import { createMasker, type Masker } from './logging/masking.js';
import { HttpDeliveryManager } from './logging/http-delivery.js';
import { OtlpDeliveryManager } from './logging/otlp-delivery.js';
import { buildTransportConfig, type OutputConfig } from './logging/transports.js';
import {
  compileLoggingProcessors,
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  resetLoggingProcessorRegistry,
  unregisterLoggingProcessor,
  type CompiledLoggingProcessor,
} from './logging/processors.js';
import { SUPPORTED_DELIVERY_ACTIONS, type DeliveryControlAction } from './logging/delivery-controls.js';
import {
  compileLoggingSinks,
  createBufferedHttpLoggingSink,
  listLoggingSinkTypes,
  registerLoggingSink,
  resetLoggingSinkRegistry,
  unregisterLoggingSink,
  type CompiledLoggingSink,
  type LoggingSinkEvent,
} from './logging/sinks.js';
import {
  listLoggingVendorProfileTypes,
  registerLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
  unregisterLoggingVendorProfile,
} from './logging/vendor-profiles.js';
import { matchesOutputRouting } from './logging/routing.js';
import {
  EventRingBuffer,
  resolveInspectorConfig,
  type EventFilterOptions,
} from './logging/event-inspector.js';
import {
  buildRuleTemplateRuntimeOutputs,
  hasRuleDeliveryTargetsForChannel,
  resolveRuleDeliveryTargeting,
  type RuleDeliveryChannelTargeting,
} from './logging/rule-delivery-intent.js';
import {
  assertSafeLogFieldName,
  mergeLoggingConfig,
  normalizeConfig,
  requiresDedicatedLogger,
  sanitizeLoggingConfigView,
  shouldBufferRequestBody,
  validateLoggingConfig,
} from './logging/config-resolution.js';
import {
  applySchemaProfile,
  buildErrorEventFromContext,
  buildRequestEventFromContext,
  buildResponseEventFromContext,
  collectLogEnrichments,
} from './logging/event-builder.js';
import { shouldLogResponse } from './logging/sampling.js';
import {
  buildLoggingRuntimeState,
  type SamplingCounters,
} from './logging/runtime-state.js';
import {
  buildLoggingSimulatorState,
  buildSimulationSnapshot,
  runLoggingPrivacyPreview,
  runLoggingSimulationPreview,
} from './logging/simulation.js';
import {
  type LoggingPreflightRequest,
  runLoggingPreflight,
} from './logging/preflight.js';
import { cloneValue } from './logging/shared.js';
import type { LoggingPluginRuntimeState } from '../shared/api-types.js';
import type {
  CanonicalLogEvent,
  ChannelRuntime,
  LoggingConfig,
  LoggingSimulationPayload,
  LoggingRuntimeChannelName,
  LoggingRuntimeTransportName,
  RuntimeChannelPolicy,
  RuntimePolicy,
} from './logging/types.js';

function createEmptyChannelRuntime(): ChannelRuntime {
  return {
    logger: null,
    httpDeliveryManager: null,
    otlpDeliveryManager: null,
    sinks: [],
  };
}

function normalizeLoggingRuntimeError(error: unknown): Error {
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

async function runProcessorChain(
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

async function emitEvent(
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

export function setLogFields(ctx: PlugContext, fields: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(fields)) {
    assertSafeLogFieldName(key, 'Logging enrichment field');
    ctx.state.set(`_log.${key}`, value);
  }
}

export function setAuditFields(ctx: PlugContext, fields: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(fields)) {
    assertSafeLogFieldName(key, 'Audit enrichment field');
    ctx.state.set(`_audit.${key}`, value);
  }
}

export function setAuditEnabled(ctx: PlugContext, enabled = true): void {
  ctx.state.set('_logging.audit.enabled', enabled);
}

export {
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  unregisterLoggingProcessor,
  resetLoggingProcessorRegistry,
  listLoggingSinkTypes,
  createBufferedHttpLoggingSink,
  registerLoggingSink,
  unregisterLoggingSink,
  resetLoggingSinkRegistry,
  listLoggingVendorProfileTypes,
  registerLoggingVendorProfile,
  unregisterLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
  mergeLoggingConfig,
  normalizeConfig,
  shouldBufferRequestBody,
  validateLoggingConfig,
};
export type {
  AuditConfig,
  AuditIncludeConfig,
  BodyCaptureConfig,
  CaptureConfig,
  CaptureErrorConfig,
  CaptureEventConfig,
  CanonicalLogEvent,
  EnrichmentConfig,
  LogLevel,
  LoggingConfig,
  LoggingPreset,
  RedactionConfig,
  RedactionProfile,
  SamplingConfig,
  SchemaProfile,
  ServiceConfig,
  SlowRequestSamplingConfig,
  TraceConfig,
} from './logging/types.js';
export type {
  LoggingProcessorDefinition,
  LoggingProcessorExecutionContext,
  LoggingProcessorRuntimeState,
  LoggingProcessorTemplateReferenceConfig,
} from './logging/processors.js';
export type { EnrichmentProfileConfig } from './logging/enrichment-resolution.js';
export type {
  LoggingSinkDefinition,
  LoggingSinkRuntimeState,
} from './logging/sinks.js';
export type { LoggingVendorProfileDefinition } from './logging/vendor-profiles.js';
export type {
  CapturedEvent,
  EventBufferStats,
  EventFilterOptions,
  InspectorConfig,
} from './logging/event-inspector.js';

function resolveDeliveryManager(
  runtime: ChannelRuntime,
  transport: LoggingRuntimeTransportName,
): HttpDeliveryManager<LoggingSinkEvent> | OtlpDeliveryManager | null {
  return transport === 'http' ? runtime.httpDeliveryManager : runtime.otlpDeliveryManager;
}

function resolveConfiguredSink(runtime: ChannelRuntime, sinkId: string): CompiledLoggingSink | null {
  return runtime.sinks.find((sink) => sink.id === sinkId) ?? null;
}

function normalizeRuntimeControlRequest(
  action: string,
  payload: Record<string, unknown> | undefined,
): {
  action: DeliveryControlAction;
  channel: LoggingRuntimeChannelName;
  transport?: LoggingRuntimeTransportName;
  sinkId?: string;
  destinationId?: string;
  confirmPurge: boolean;
  confirmAll: boolean;
} {
  if (!SUPPORTED_DELIVERY_ACTIONS.includes(action as DeliveryControlAction)) {
    throw new Error(`Unsupported logging runtime action "${action}"`);
  }

  const channelValue = payload?.channel;
  const channel = channelValue === undefined ? 'default' : channelValue;
  if (channel !== 'default' && channel !== 'audit') {
    throw new Error('Logging runtime controls require channel "default" or "audit"');
  }

  const sinkIdValue = payload?.sinkId;
  const sinkId = sinkIdValue === undefined ? undefined : sinkIdValue;
  if (sinkId !== undefined && (typeof sinkId !== 'string' || sinkId.trim().length === 0)) {
    throw new Error('Logging runtime control sinkId must be a non-empty string when provided');
  }

  const transportValue = payload?.transport;
  const transport = transportValue === undefined ? undefined : transportValue;
  if (transport !== undefined && transport !== 'http' && transport !== 'otlp') {
    throw new Error('Logging runtime controls require transport "http" or "otlp" when provided');
  }

  if (!transport && !sinkId) {
    throw new Error('Logging runtime controls require either transport or sinkId');
  }

  const destinationId = payload?.destinationId;
  if (destinationId !== undefined && (typeof destinationId !== 'string' || destinationId.trim().length === 0)) {
    throw new Error('Logging runtime control destinationId must be a non-empty string when provided');
  }

  const confirmPurge = payload?.confirmPurge === true;
  const confirmAll = payload?.confirmAll === true;

  return {
    action: action as DeliveryControlAction,
    channel,
    transport,
    sinkId,
    destinationId,
    confirmPurge,
    confirmAll,
  };
}

function createDedicatedLogger(outputs: OutputConfig, channelLabel: string): Logger {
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

function createHttpDeliveryDiagnosticEvent(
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
      serviceVersion: '4.0.0',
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

function mergeRuntimeOutputs(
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

function createChannelRuntime(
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

async function closeChannelRuntime(runtime: ChannelRuntime): Promise<void> {
  runtime.logger?.flush();
  await Promise.all([
    runtime.httpDeliveryManager?.close(),
    runtime.otlpDeliveryManager?.close(),
    ...runtime.sinks.map((sink) => sink.instance.close()),
  ]);
}

function resolveChannelMasker(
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

function resolveChannelLogger(
  ctx: PlugContext,
  effectivePolicy: RuntimeChannelPolicy,
  runtime: ChannelRuntime,
): Logger | null {
  if (!effectivePolicy.localOutputsEnabled) {
    return null;
  }

  return runtime.logger ?? ctx.logger.child({}, { level: effectivePolicy.level });
}

function resolveChannelProcessors(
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

function emptySamplingCounters(): SamplingCounters {
  return {
    totalRequests: 0,
    sampledResponses: 0,
    droppedBySuccessRate: 0,
    droppedByErrorRate: 0,
    droppedBySlowRate: 0,
  };
}

export const createLoggingPlugin = (defaultConfig?: LoggingConfig): Plugin => {
  let storedConfig: LoggingConfig = defaultConfig ? cloneValue(defaultConfig) : {};
  let policy = normalizeConfig(storedConfig);
  let defaultRuntime: ChannelRuntime = createEmptyChannelRuntime();
  let auditRuntime: ChannelRuntime = createEmptyChannelRuntime();
  let defaultMasker: Masker | null = null;
  let auditMasker: Masker | null = null;
  let defaultProcessors: CompiledLoggingProcessor[] = [];
  let auditProcessors: CompiledLoggingProcessor[] = [];
  let defaultSamplingCounters: SamplingCounters = emptySamplingCounters();
  let auditSamplingCounters: SamplingCounters = emptySamplingCounters();
  let inspectorEnabled = true;
  let eventBuffer: EventRingBuffer = new EventRingBuffer();

  function getSelectedLoggingRule(ctx: PlugContext): RuleConfig | undefined {
    return ctx.state.get('_pluginRule.logging') as RuleConfig | undefined;
  }

  function resolveRuleDeliveryForChannel(
    ctx: PlugContext,
    channel: LoggingRuntimeChannelName,
  ): RuleDeliveryChannelTargeting | null {
    const rule = getSelectedLoggingRule(ctx);
    if (!rule) {
      return null;
    }

    return resolveRuleDeliveryTargeting(rule, storedConfig, channel);
  }

  function resolveEffectivePolicy(ctx: PlugContext): RuntimePolicy {
    const perRequest = ctx.state.get('_pluginConfig.logging') as LoggingConfig | undefined;
    const selectedRule = getSelectedLoggingRule(ctx);
    const resolved = perRequest
      ? (() => {
        const nextConfig = mergeLoggingConfig(storedConfig, perRequest);
        validateLoggingConfig(nextConfig);
        return normalizeConfig(nextConfig);
      })()
      : policy;
    const auditEnabledOverride = ctx.state.get('_logging.audit.enabled');
    const forceAuditFromRule = selectedRule
      ? hasRuleDeliveryTargetsForChannel(selectedRule, 'audit')
      : false;

    if (typeof auditEnabledOverride !== 'boolean' && !forceAuditFromRule) {
      return resolved;
    }

    return {
      ...resolved,
      audit: {
        ...resolved.audit,
        enabled: typeof auditEnabledOverride === 'boolean' ? auditEnabledOverride : true,
      },
    };
  }

  async function resetRuntimeState(): Promise<void> {
    await Promise.all([
      closeChannelRuntime(defaultRuntime),
      closeChannelRuntime(auditRuntime),
    ]);

    defaultRuntime = createEmptyChannelRuntime();
    auditRuntime = createEmptyChannelRuntime();
    defaultMasker = null;
    auditMasker = null;
    defaultProcessors = [];
    auditProcessors = [];
    defaultSamplingCounters = emptySamplingCounters();
    auditSamplingCounters = emptySamplingCounters();
  }

  function resolveInspectorFilters(payload?: Record<string, unknown>): EventFilterOptions {
    const filters: EventFilterOptions = {};

    if (payload?.channel && typeof payload.channel === 'string') filters.channel = payload.channel;
    if (payload?.eventType && typeof payload.eventType === 'string') filters.eventType = payload.eventType;
    if (payload?.level && typeof payload.level === 'string') filters.level = payload.level;
    if (payload?.method && typeof payload.method === 'string') filters.method = payload.method;
    if (payload?.path && typeof payload.path === 'string') filters.path = payload.path;
    if (payload?.search && typeof payload.search === 'string') filters.search = payload.search;
    if (payload?.statusMin != null && typeof payload.statusMin === 'number' && Number.isFinite(payload.statusMin)) {
      filters.statusMin = payload.statusMin;
    }
    if (payload?.statusMax != null && typeof payload.statusMax === 'number' && Number.isFinite(payload.statusMax)) {
      filters.statusMax = payload.statusMax;
    }
    if (payload?.since != null && typeof payload.since === 'number' && Number.isFinite(payload.since)) {
      filters.since = payload.since;
    }
    if (payload?.limit != null && typeof payload.limit === 'number' && Number.isFinite(payload.limit)) {
      filters.limit = payload.limit;
    }

    return filters;
  }

  function buildRuntimeState(): LoggingPluginRuntimeState {
    return buildLoggingRuntimeState({
      policy,
      storedConfig,
      defaultRuntime,
      auditRuntime,
      defaultProcessors,
      auditProcessors,
      defaultSamplingCounters,
      auditSamplingCounters,
      simulatorState: buildLoggingSimulatorState(),
      inspectorState: inspectorEnabled
        ? eventBuffer.getStats()
        : { enabled: false, bufferSize: 0, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    });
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
    ctx: PlugContext,
    channel: CanonicalLogEvent['channel'],
    channelPolicy: RuntimeChannelPolicy,
    runtime: ChannelRuntime,
    channelMasker: Masker | null,
    channelProcessors: CompiledLoggingProcessor[],
    enrichments: Record<string, unknown> | undefined,
  ): Promise<void> {
    if (channelPolicy.outputsMuted || !channelPolicy.capture.request.enabled) {
      return;
    }

    const deliveryTargeting = resolveRuleDeliveryForChannel(ctx, channel === 'audit' ? 'audit' : 'default');
    const event = buildRequestEventFromContext(
      ctx,
      channel,
      channelPolicy,
      channelMasker,
      enrichments,
    );

    await emitEvent(
      {
        ...runtime,
        logger: resolveChannelLogger(ctx, channelPolicy, runtime),
      },
      channelPolicy,
      channelProcessors,
      ctx,
      channelMasker,
      event,
      { enabled: inspectorEnabled, buffer: eventBuffer },
      deliveryTargeting,
    );
  }

  async function emitResponseForChannel(
    ctx: PlugContext,
    channel: CanonicalLogEvent['channel'],
    channelPolicy: RuntimeChannelPolicy,
    runtime: ChannelRuntime,
    channelMasker: Masker | null,
    channelProcessors: CompiledLoggingProcessor[],
    enrichments: Record<string, unknown> | undefined,
    durationMs: number,
  ): Promise<void> {
    if (channelPolicy.outputsMuted) {
      return;
    }

    const counters = channel === 'audit' ? auditSamplingCounters : defaultSamplingCounters;
    const { shouldLog, level, slow, tier } = shouldLogResponse(
      channelPolicy,
      ctx.response.statusCode,
      durationMs,
      ctx.request.id,
    );

    counters.totalRequests += 1;
    if (shouldLog) {
      counters.sampledResponses += 1;
    } else {
      if (tier === 'success') counters.droppedBySuccessRate += 1;
      else if (tier === 'error') counters.droppedByErrorRate += 1;
      else counters.droppedBySlowRate += 1;
    }

    if (!shouldLog) {
      return;
    }

    const deliveryTargeting = resolveRuleDeliveryForChannel(ctx, channel === 'audit' ? 'audit' : 'default');
    const event = buildResponseEventFromContext(
      ctx,
      channel,
      channelPolicy,
      channelMasker,
      enrichments,
      durationMs,
      level,
      slow,
    );

    await emitEvent(
      {
        ...runtime,
        logger: resolveChannelLogger(ctx, channelPolicy, runtime),
      },
      channelPolicy,
      channelProcessors,
      ctx,
      channelMasker,
      event,
      { enabled: inspectorEnabled, buffer: eventBuffer },
      deliveryTargeting,
    );
  }

  async function emitErrorForChannel(
    ctx: PlugContext,
    channel: CanonicalLogEvent['channel'],
    channelPolicy: RuntimeChannelPolicy,
    runtime: ChannelRuntime,
    channelMasker: Masker | null,
    channelProcessors: CompiledLoggingProcessor[],
    enrichments: Record<string, unknown> | undefined,
    error: Error,
    durationMs: number,
  ): Promise<void> {
    if (channelPolicy.outputsMuted || !channelPolicy.capture.error.enabled) {
      return;
    }

    const deliveryTargeting = resolveRuleDeliveryForChannel(ctx, channel === 'audit' ? 'audit' : 'default');
    const event = buildErrorEventFromContext(
      ctx,
      channel,
      channelPolicy,
      enrichments,
      error,
      durationMs,
    );

    await emitEvent(
      {
        ...runtime,
        logger: resolveChannelLogger(ctx, channelPolicy, runtime),
      },
      channelPolicy,
      channelProcessors,
      ctx,
      channelMasker,
      event,
      { enabled: inspectorEnabled, buffer: eventBuffer },
      deliveryTargeting,
    );
  }

  return {
    metadata: {
      name: 'logging',
      version: '4.0.0',
      description: 'Enterprise-grade HTTP logging with presets, canonical events, local and remote outputs, OTLP export, audit channel separation, strong redaction, and rule-driven overrides',
      priority: 90,
    },

    onInit: async (config: PluginConfig) => {
      const nextConfig = mergeLoggingConfig(defaultConfig ?? {}, config as LoggingConfig);
      validateLoggingConfig(nextConfig);

      await resetRuntimeState();

      storedConfig = nextConfig;
      const inspectorCfg = resolveInspectorConfig(storedConfig.inspector);
      inspectorEnabled = inspectorCfg.enabled;
      eventBuffer = new EventRingBuffer(inspectorCfg.bufferSize);
      policy = normalizeConfig(storedConfig);
      defaultMasker = policy.redaction.masking?.enabled ? createMasker(policy.redaction.masking) : null;
      auditMasker = policy.audit.redaction.masking?.enabled ? createMasker(policy.audit.redaction.masking) : null;
      defaultProcessors = compileLoggingProcessors(policy.processors, 'logging.processors');
      auditProcessors = compileLoggingProcessors(policy.audit.processors, 'logging.audit.processors');
      defaultRuntime = createChannelRuntime(
        policy,
        'default',
        buildRuleTemplateRuntimeOutputs(storedConfig, 'default'),
      );
      auditRuntime = createChannelRuntime(
        policy.audit,
        'audit',
        buildRuleTemplateRuntimeOutputs(storedConfig, 'audit'),
      );
    },

    onRequest: async (ctx: PlugContext) => {
      const effectivePolicy = resolveEffectivePolicy(ctx);
      await runChannelEmission(ctx, 'default', 'onRequest', async () => {
        const effectiveDefaultMasker = resolveChannelMasker(effectivePolicy, policy, defaultMasker);
        const effectiveDefaultProcessors = resolveChannelProcessors(
          effectivePolicy,
          policy,
          defaultProcessors,
          'logging.processors',
        );
        const defaultEnrichments = collectLogEnrichments(ctx.state, effectiveDefaultMasker);

        await emitRequestForChannel(
          ctx,
          'http',
          effectivePolicy,
          defaultRuntime,
          effectiveDefaultMasker,
          effectiveDefaultProcessors,
          defaultEnrichments,
        );
      });

      if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.request) {
        return;
      }

      await runChannelEmission(ctx, 'audit', 'onRequest', async () => {
        const effectiveAuditMasker = resolveChannelMasker(effectivePolicy.audit, policy.audit, auditMasker);
        const effectiveAuditProcessors = resolveChannelProcessors(
          effectivePolicy.audit,
          policy.audit,
          auditProcessors,
          'logging.audit.processors',
        );
        const auditEnrichments = collectLogEnrichments(ctx.state, effectiveAuditMasker, ['_log.', '_audit.']);
        await emitRequestForChannel(
          ctx,
          'audit',
          effectivePolicy.audit,
          auditRuntime,
          effectiveAuditMasker,
          effectiveAuditProcessors,
          auditEnrichments,
        );
      });
    },

    onResponse: async (ctx: PlugContext) => {
      const effectivePolicy = resolveEffectivePolicy(ctx);
      const durationMs = Number(process.hrtime.bigint() - ctx.request.startTime) / 1_000_000;
      await runChannelEmission(ctx, 'default', 'onResponse', async () => {
        const effectiveDefaultMasker = resolveChannelMasker(effectivePolicy, policy, defaultMasker);
        const effectiveDefaultProcessors = resolveChannelProcessors(
          effectivePolicy,
          policy,
          defaultProcessors,
          'logging.processors',
        );
        const defaultEnrichments = collectLogEnrichments(ctx.state, effectiveDefaultMasker);

        await emitResponseForChannel(
          ctx,
          'http',
          effectivePolicy,
          defaultRuntime,
          effectiveDefaultMasker,
          effectiveDefaultProcessors,
          defaultEnrichments,
          durationMs,
        );
      });

      if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.response) {
        return;
      }

      await runChannelEmission(ctx, 'audit', 'onResponse', async () => {
        const effectiveAuditMasker = resolveChannelMasker(effectivePolicy.audit, policy.audit, auditMasker);
        const effectiveAuditProcessors = resolveChannelProcessors(
          effectivePolicy.audit,
          policy.audit,
          auditProcessors,
          'logging.audit.processors',
        );
        const auditEnrichments = collectLogEnrichments(ctx.state, effectiveAuditMasker, ['_log.', '_audit.']);
        await emitResponseForChannel(
          ctx,
          'audit',
          effectivePolicy.audit,
          auditRuntime,
          effectiveAuditMasker,
          effectiveAuditProcessors,
          auditEnrichments,
          durationMs,
        );
      });
    },

    onError: async (ctx: PlugContext, error: Error) => {
      const effectivePolicy = resolveEffectivePolicy(ctx);
      const durationMs = ctx.timing.totalDuration > 0
        ? ctx.timing.totalDuration
        : Number(process.hrtime.bigint() - ctx.request.startTime) / 1_000_000;
      await runChannelEmission(ctx, 'default', 'onError', async () => {
        const effectiveDefaultMasker = resolveChannelMasker(effectivePolicy, policy, defaultMasker);
        const effectiveDefaultProcessors = resolveChannelProcessors(
          effectivePolicy,
          policy,
          defaultProcessors,
          'logging.processors',
        );
        const defaultEnrichments = collectLogEnrichments(ctx.state, effectiveDefaultMasker);

        await emitErrorForChannel(
          ctx,
          'http',
          effectivePolicy,
          defaultRuntime,
          effectiveDefaultMasker,
          effectiveDefaultProcessors,
          defaultEnrichments,
          error,
          durationMs,
        );
      });

      if (!effectivePolicy.audit.enabled || !effectivePolicy.audit.include.error) {
        return;
      }

      await runChannelEmission(ctx, 'audit', 'onError', async () => {
        const effectiveAuditMasker = resolveChannelMasker(effectivePolicy.audit, policy.audit, auditMasker);
        const effectiveAuditProcessors = resolveChannelProcessors(
          effectivePolicy.audit,
          policy.audit,
          auditProcessors,
          'logging.audit.processors',
        );
        const auditEnrichments = collectLogEnrichments(ctx.state, effectiveAuditMasker, ['_log.', '_audit.']);
        await emitErrorForChannel(
          ctx,
          'audit',
          effectivePolicy.audit,
          auditRuntime,
          effectiveAuditMasker,
          effectiveAuditProcessors,
          auditEnrichments,
          error,
          durationMs,
        );
      });
    },

    onDestroy: async () => {
      await resetRuntimeState();
    },

    getPublicConfig: (config: PluginConfig) => {
      const sourceConfig = Object.keys(config).length > 0 ? config as LoggingConfig : storedConfig;
      return sanitizeLoggingConfigView(sourceConfig);
    },

    controlRuntime: async (action, payload) => {
      if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
        throw new Error('Logging runtime control payload must be a JSON object');
      }

      if (action === 'preflight') {
        return await runLoggingPreflight({
          storedConfig,
          request: payload as LoggingPreflightRequest | undefined,
        }) as unknown as Record<string, unknown>;
      }

      if (action === 'inspector-query') {
        if (!inspectorEnabled) {
          return { ok: true, events: [], stats: { enabled: false, bufferSize: 0, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null } };
        }
        const filters = resolveInspectorFilters(payload);
        return { ok: true, events: eventBuffer.getRecent(filters), stats: eventBuffer.getStats() };
      }

      if (action === 'inspector-aggregate') {
        if (!inspectorEnabled) {
          return {
            ok: true,
            summary: {
              totalMatches: 0,
              channels: [],
              eventTypes: [],
              levels: [],
              methods: [],
              statusClasses: [],
              outcomes: [],
              topPaths: [],
              duration: { avgMs: null, p95Ms: null, maxMs: null },
            },
            stats: { enabled: false, bufferSize: 0, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
          };
        }
        const filters = resolveInspectorFilters(payload);
        const topPaths = (
          payload?.topPaths != null
          && typeof payload.topPaths === 'number'
          && Number.isFinite(payload.topPaths)
        )
          ? payload.topPaths
          : undefined;
        return {
          ok: true,
          summary: eventBuffer.getAggregation({ ...filters, topPaths }),
          stats: eventBuffer.getStats(),
        };
      }

      if (action === 'inspector-clear') {
        if (!inspectorEnabled) {
          return { ok: true, stats: { enabled: false, bufferSize: 0, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null } };
        }
        eventBuffer.clear();
        return { ok: true, stats: eventBuffer.getStats() };
      }

      if (action === 'inspector-simulate') {
        return runLoggingSimulationPreview({
          payload: payload as unknown as LoggingSimulationPayload,
          storedConfig,
          inspectorEnabled,
          eventBuffer,
          runProcessorChain,
        });
      }

      if (action === 'privacy-preview') {
        return runLoggingPrivacyPreview({
          payload: payload as unknown as LoggingSimulationPayload,
          storedConfig,
          inspectorEnabled,
          eventBuffer,
        });
      }

      const request = normalizeRuntimeControlRequest(action, payload);
      if (request.action === 'purge') {
        if (!request.destinationId && !request.confirmAll) {
          throw new Error('Spillover purge across multiple destinations requires confirmAll=true or a specific destinationId.');
        }
        if (!request.confirmPurge) {
          throw new Error('Spillover purge is destructive. Re-run the action with confirmPurge=true after reviewing the targeted backlog.');
        }
      }

      const runtime = request.channel === 'audit' ? auditRuntime : defaultRuntime;
      if (request.sinkId) {
        const sink = resolveConfiguredSink(runtime, request.sinkId);
        if (!sink) {
          throw new Error(`No configured logging sink matched "${request.sinkId}" on the ${request.channel} channel`);
        }

        const result = await sink.instance.control(request.action, {
          destinationId: request.destinationId,
          confirmPurge: request.confirmPurge,
          confirmAll: request.confirmAll,
        });

        return {
          ok: result.destinations.every((destination) => destination.ok),
          action: request.action,
          channel: request.channel,
          sinkId: request.sinkId,
          destinationId: request.destinationId,
          result,
          runtime: buildRuntimeState(),
        };
      }

      const manager = request.transport ? resolveDeliveryManager(runtime, request.transport) : null;
      if (!request.transport || !manager) {
        throw new Error(`No ${request.transport?.toUpperCase() ?? 'requested'} delivery manager is configured for the ${request.channel} channel`);
      }

      const result = await manager.control(request.action, {
        destinationId: request.destinationId,
        confirmPurge: request.confirmPurge,
        confirmAll: request.confirmAll,
      });

      return {
        ok: result.destinations.every((destination) => destination.ok),
        action: request.action,
        channel: request.channel,
        transport: request.transport,
        destinationId: request.destinationId,
        result,
        runtime: buildRuntimeState(),
      };
    },

    getRuntimeState: buildRuntimeState,
  };
};
