import type { RuleConfig } from '../../config/schema.js';
import type { PlugContext } from '../../core/context.js';
import { HttpDeliveryManager } from './http-delivery.js';
import type {
  EventFilterOptions,
  EventBufferStats,
} from './event-inspector.js';
import { OtlpDeliveryManager } from './otlp-delivery.js';
import {
  resolveRuleDeliveryTargeting,
  type RuleDeliveryChannelTargeting,
} from './rule-delivery-intent.js';
import type {
  CompiledLoggingSink,
  LoggingSinkEvent,
} from './sinks.js';
import type {
  ChannelRuntime,
  LoggingConfig,
  LoggingRuntimeChannelName,
  LoggingRuntimeTransportName,
} from './types.js';

export function getSelectedLoggingRule(ctx: PlugContext): RuleConfig | undefined {
  return ctx.state.get('_pluginRule.logging') as RuleConfig | undefined;
}

export function resolveRuleDeliveryForChannel(
  ctx: PlugContext,
  storedConfig: LoggingConfig,
  channel: LoggingRuntimeChannelName,
): RuleDeliveryChannelTargeting | null {
  const rule = getSelectedLoggingRule(ctx);
  if (!rule) {
    return null;
  }

  return resolveRuleDeliveryTargeting(rule, storedConfig, channel);
}

export function resolveInspectorFilters(payload?: Record<string, unknown>): EventFilterOptions {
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

export function buildDisabledInspectorStats(): EventBufferStats {
  return {
    enabled: false,
    bufferSize: 0,
    currentCount: 0,
    totalCaptured: 0,
    oldestSeq: null,
    newestSeq: null,
  };
}

export function resolveDeliveryManager(
  runtime: ChannelRuntime,
  transport: LoggingRuntimeTransportName,
): HttpDeliveryManager<LoggingSinkEvent> | OtlpDeliveryManager | null {
  return transport === 'http' ? runtime.httpDeliveryManager : runtime.otlpDeliveryManager;
}

export function resolveConfiguredSink(
  runtime: ChannelRuntime,
  sinkId: string,
): CompiledLoggingSink | null {
  return runtime.sinks.find((sink) => sink.id === sinkId) ?? null;
}
