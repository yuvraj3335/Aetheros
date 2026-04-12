import { SUPPORTED_DELIVERY_ACTIONS, type DeliveryControlAction } from './delivery-controls.js';
import {
  buildLoggingPluginRuntimeState,
  type LoggingPluginState,
} from './plugin-lifecycle.js';
import { runLoggingPrivacyPreview, runLoggingSimulationPreview } from './simulation.js';
import {
  type LoggingPreflightRequest,
  runLoggingPreflight,
} from './preflight.js';
import { runProcessorChain } from './event-pipeline.js';
import type {
  LoggingRuntimeChannelName,
  LoggingRuntimeTransportName,
} from './types.js';
import {
  buildDisabledInspectorStats,
  resolveConfiguredSink,
  resolveDeliveryManager,
  resolveInspectorFilters,
} from './plugin-shared.js';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function normalizeLoggingPreflightRequest(payload?: Record<string, unknown>): LoggingPreflightRequest | undefined {
  if (!payload) {
    return undefined;
  }

  const request: LoggingPreflightRequest = {};
  if (payload.config !== undefined) {
    if (!isPlainObject(payload.config)) {
      throw new Error('Logging preflight config must be a JSON object when provided');
    }

    request.config = payload.config as LoggingPreflightRequest['config'];
  }

  if (payload.includeConnectivity !== undefined) {
    if (typeof payload.includeConnectivity !== 'boolean') {
      throw new Error('Logging preflight includeConnectivity must be a boolean when provided');
    }

    request.includeConnectivity = payload.includeConnectivity;
  }

  if (payload.maxConnectivityChecks !== undefined) {
    if (typeof payload.maxConnectivityChecks !== 'number' || !Number.isFinite(payload.maxConnectivityChecks)) {
      throw new Error('Logging preflight maxConnectivityChecks must be a number when provided');
    }

    request.maxConnectivityChecks = payload.maxConnectivityChecks;
  }

  return request;
}

export interface NormalizedRuntimeControlRequest {
  action: DeliveryControlAction;
  channel: LoggingRuntimeChannelName;
  transport?: LoggingRuntimeTransportName;
  sinkId?: string;
  destinationId?: string;
  confirmPurge: boolean;
  confirmAll: boolean;
}

export function normalizeRuntimeControlRequest(
  action: string,
  payload: Record<string, unknown> | undefined,
): NormalizedRuntimeControlRequest {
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

  return {
    action: action as DeliveryControlAction,
    channel,
    transport,
    sinkId,
    destinationId,
    confirmPurge: payload?.confirmPurge === true,
    confirmAll: payload?.confirmAll === true,
  };
}

export async function controlLoggingRuntime(
  state: LoggingPluginState,
  action: string,
  payload?: Record<string, unknown>,
): Promise<Record<string, unknown>> {
  if (payload !== undefined && (typeof payload !== 'object' || payload === null || Array.isArray(payload))) {
    throw new Error('Logging runtime control payload must be a JSON object');
  }

  if (action === 'preflight') {
    return {
      ...await runLoggingPreflight({
      storedConfig: state.storedConfig,
      request: normalizeLoggingPreflightRequest(payload),
      }),
    };
  }

  if (action === 'inspector-query') {
    if (!state.inspectorEnabled) {
      return { ok: true, events: [], stats: buildDisabledInspectorStats() };
    }
    const filters = resolveInspectorFilters(payload);
    return { ok: true, events: state.eventBuffer.getRecent(filters), stats: state.eventBuffer.getStats() };
  }

  if (action === 'inspector-aggregate') {
    if (!state.inspectorEnabled) {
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
        stats: buildDisabledInspectorStats(),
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
      summary: state.eventBuffer.getAggregation({ ...filters, topPaths }),
      stats: state.eventBuffer.getStats(),
    };
  }

  if (action === 'inspector-clear') {
    if (!state.inspectorEnabled) {
      return { ok: true, stats: buildDisabledInspectorStats() };
    }
    state.eventBuffer.clear();
    return { ok: true, stats: state.eventBuffer.getStats() };
  }

  if (action === 'inspector-simulate') {
    if (!payload) {
      throw new Error('Logging simulation payload must be a JSON object');
    }

    return runLoggingSimulationPreview({
      payload,
      storedConfig: state.storedConfig,
      inspectorEnabled: state.inspectorEnabled,
      eventBuffer: state.eventBuffer,
      runProcessorChain,
    });
  }

  if (action === 'privacy-preview') {
    if (!payload) {
      throw new Error('Logging privacy preview payload must be a JSON object');
    }

    return runLoggingPrivacyPreview({
      payload,
      storedConfig: state.storedConfig,
      inspectorEnabled: state.inspectorEnabled,
      eventBuffer: state.eventBuffer,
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

  const runtime = request.channel === 'audit' ? state.auditRuntime : state.defaultRuntime;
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
      runtime: buildLoggingPluginRuntimeState(state),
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
    runtime: buildLoggingPluginRuntimeState(state),
  };
}
