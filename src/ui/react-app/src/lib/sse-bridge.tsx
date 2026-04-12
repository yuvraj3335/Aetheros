import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';
import type {
  EventsRecentResponse,
  LoggingPluginDetailResponse,
  LoggingPluginRuntimeState,
  MetricsJsonResponse,
  OperatorUiSseEventMap,
} from '../../../../shared/api-types.js';
import { reportAdminAuthFailure, useAdminAuthState } from './admin-auth.js';
import { OPERATOR_QUERY_KEYS, readApiErrorMessage } from './api.js';
import { collectDestinationRecords } from './runtime.js';
import { useOperatorUiState } from './ui-state.js';

const MAX_SSE_RECONNECT_ATTEMPTS = 20;
export const MAX_SSE_BUFFER = 1_048_576;

type OperatorUiSseEvent = {
  [TEvent in keyof OperatorUiSseEventMap]: {
    eventName: TEvent;
    payload: OperatorUiSseEventMap[TEvent];
  };
}[keyof OperatorUiSseEventMap];

const EMPTY_THRESHOLD_RANGE = {
  warning: 0,
  critical: 0,
} as const;

const EMPTY_DROP_RATE_THRESHOLD = {
  warning: 0,
  critical: 0,
  minEvents: 0,
} as const;

const EMPTY_DELIVERY_THRESHOLD_POLICY = {
  queueDepthPct: { ...EMPTY_THRESHOLD_RANGE },
  spilloverDepthPct: { ...EMPTY_THRESHOLD_RANGE },
  consecutiveFailures: { ...EMPTY_THRESHOLD_RANGE },
  dropRatePct: { ...EMPTY_DROP_RATE_THRESHOLD },
  replayLagMs: { ...EMPTY_THRESHOLD_RANGE },
  degradedDestinations: { ...EMPTY_THRESHOLD_RANGE },
} as const;

const EMPTY_DELIVERY_THRESHOLDS: LoggingPluginRuntimeState['deliveryThresholds'] = {
  policy: {
    channels: {
      default: { ...EMPTY_DELIVERY_THRESHOLD_POLICY },
      audit: { ...EMPTY_DELIVERY_THRESHOLD_POLICY },
    },
    auditOverridesConfigured: false,
  },
  summary: {
    observed: false,
    status: 'healthy',
    activeAlerts: 0,
    warningAlerts: 0,
    criticalAlerts: 0,
    noisy: false,
    noisyTransitions: 0,
    guidance: [],
  },
  channels: {
    default: {
      observed: false,
      status: 'healthy',
      activeAlerts: 0,
      warningAlerts: 0,
      criticalAlerts: 0,
      guidance: [],
      alerts: [],
    },
    audit: {
      observed: false,
      status: 'healthy',
      activeAlerts: 0,
      warningAlerts: 0,
      criticalAlerts: 0,
      guidance: [],
      alerts: [],
    },
  },
  alerts: [],
};

const EMPTY_SIMULATOR_STATE: LoggingPluginRuntimeState['simulator'] = {
  supportedSources: [],
  supportedTargets: [],
  supportedTransports: [],
  sinkTemplatePreview: {
    supportedTypes: [],
  },
  limits: {
    maxTextBytes: 0,
    maxPreviewBytes: 0,
    maxStateEntries: 0,
    maxHeaderEntries: 0,
  },
};

const EMPTY_CONFIG_HISTORY: LoggingPluginDetailResponse['configHistory'] = {
  currentRevisionId: null,
  totalRevisions: 0,
  lastUpdatedAt: null,
  maxRevisions: 0,
};

function createSeededPluginDetail(
  incoming: OperatorUiSseEventMap['delivery-health']['plugin'],
): LoggingPluginDetailResponse {
  return {
    name: 'logging',
    version: '',
    description: '',
    priority: 0,
    enabled: incoming.enabled,
    config: {},
    configHistory: EMPTY_CONFIG_HISTORY,
    runtime: {
      processorRegistry: {
        builtIn: [],
        custom: [],
      },
      sinkRegistry: {
        builtIn: [],
        custom: [],
      },
      vendorProfileRegistry: {
        builtIn: [],
        custom: [],
      },
      secretReferenceHealth: {},
      deliveryHealth: incoming.runtime.deliveryHealth,
      deliveryThresholds: EMPTY_DELIVERY_THRESHOLDS,
      spilloverOperations: incoming.runtime.spilloverOperations,
      channels: incoming.runtime.channels,
      simulator: EMPTY_SIMULATOR_STATE,
      inspector: incoming.runtime.inspector,
    },
  };
}

function mergePluginPayload(
  current: LoggingPluginDetailResponse | undefined,
  incoming: OperatorUiSseEventMap['delivery-health']['plugin'],
): LoggingPluginDetailResponse | undefined {
  if (!current) {
    return createSeededPluginDetail(incoming);
  }

  return {
    ...current,
    enabled: incoming.enabled,
    runtime: {
      ...current.runtime,
      deliveryHealth: incoming.runtime.deliveryHealth,
      channels: incoming.runtime.channels,
      spilloverOperations: incoming.runtime.spilloverOperations,
      inspector: incoming.runtime.inspector,
    },
  };
}

function mergeRecentEvents(
  current: EventsRecentResponse | undefined,
  incoming: OperatorUiSseEventMap['events'],
  limit?: number,
): EventsRecentResponse {
  const maxItems = limit ?? incoming.recent.stats.bufferSize ?? current?.stats.bufferSize ?? 120;

  if (incoming.snapshot || !current) {
    return {
      ...incoming.recent,
      events: incoming.recent.events.slice(0, maxItems),
    };
  }

  const entries = new Map<number, EventsRecentResponse['events'][number]>();
  current.events.forEach((event) => entries.set(event.seq, event));
  incoming.recent.events.forEach((event) => entries.set(event.seq, event));

  const merged = Array.from(entries.values())
    .sort((left, right) => right.seq - left.seq)
    .slice(0, maxItems);

  return {
    ok: true,
    events: merged,
    stats: incoming.recent.stats,
  };
}

function getRecentEventsLimit(queryKey: readonly unknown[]): number | undefined {
  const limit = queryKey.at(-1);
  return typeof limit === 'number' && Number.isFinite(limit) ? limit : undefined;
}

function mergeTransitions(
  current: MetricsJsonResponse | undefined,
  incoming: OperatorUiSseEventMap['health-transitions']['transitions'],
): MetricsJsonResponse | undefined {
  if (!current || incoming.length === 0) {
    return current;
  }

  const merged = new Map<string, MetricsJsonResponse['recentTransitions'][number]>();
  (current.recentTransitions ?? []).forEach((transition) => {
    const key = [
      transition.timestamp,
      transition.channel,
      transition.transport,
      transition.destinationId,
      transition.from,
      transition.to,
    ].join('|');
    merged.set(key, transition);
  });
  incoming.forEach((transition) => {
    const key = [
      transition.timestamp,
      transition.channel,
      transition.transport,
      transition.destinationId,
      transition.from,
      transition.to,
    ].join('|');
    merged.set(key, transition);
  });

  return {
    ...current,
    recentTransitions: Array.from(merged.values())
      .sort((left, right) => left.timestamp.localeCompare(right.timestamp))
      .slice(-200),
  };
}

function readNonNegativeNumber(value: unknown): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
    ? value
    : 0;
}

function collectSpilloverDropNotifications(
  current: LoggingPluginDetailResponse | undefined,
  next: LoggingPluginDetailResponse | undefined,
): string[] {
  if (!current?.runtime || !next?.runtime) {
    return [];
  }

  const currentByKey = new Map(
    collectDestinationRecords(current.runtime).map((destination) => [destination.key, destination]),
  );
  const dropDeltas = collectDestinationRecords(next.runtime)
    .map((destination) => {
      const previous = currentByKey.get(destination.key);
      if (!previous) {
        return null;
      }

      const addedRejections = readNonNegativeNumber(destination.spillover?.rejectedEvents)
        - readNonNegativeNumber(previous.spillover?.rejectedEvents);

      return addedRejections > 0
        ? {
          destinationId: destination.id,
          droppedEvents: addedRejections,
        }
        : null;
    })
    .filter((entry): entry is { destinationId: string; droppedEvents: number } => entry !== null);

  if (dropDeltas.length === 0) {
    return [];
  }

  if (dropDeltas.length === 1) {
    const [entry] = dropDeltas;
    return [
      `Spillover dropped ${entry.droppedEvents} event${entry.droppedEvents === 1 ? '' : 's'} for ${entry.destinationId} because the disk-backed spillover store reached capacity.`,
    ];
  }

  const totalDroppedEvents = dropDeltas.reduce((sum, entry) => sum + entry.droppedEvents, 0);
  return [
    `Spillover dropped ${totalDroppedEvents} event${totalDroppedEvents === 1 ? '' : 's'} across ${dropDeltas.length} destinations because the disk-backed spillover store reached capacity.`,
  ];
}

function parseAuthenticatedSseBlock(
  rawBlock: string,
  onEvent: (event: OperatorUiSseEvent) => void,
  onRetryMs: (retryMs: number) => void,
): void {
  const lines = rawBlock
    .split('\n')
    .map((line) => line.trimEnd())
    .filter((line) => line.length > 0);

  let eventName: keyof OperatorUiSseEventMap | null = null;
  const dataLines: string[] = [];

  for (const line of lines) {
    if (line.startsWith(':')) {
      continue;
    }

    if (line.startsWith('retry:')) {
      const retryMs = Number.parseInt(line.slice('retry:'.length).trim(), 10);
      if (Number.isFinite(retryMs) && retryMs > 0) {
        onRetryMs(retryMs);
      }
      continue;
    }

    if (line.startsWith('event:')) {
      const nextEventName = line.slice('event:'.length).trim();
      eventName = nextEventName as keyof OperatorUiSseEventMap;
      continue;
    }

    if (line.startsWith('data:')) {
      dataLines.push(line.slice('data:'.length).trimStart());
    }
  }

  if (!eventName || dataLines.length === 0) {
    return;
  }

  try {
    const payload = JSON.parse(dataLines.join('\n')) as OperatorUiSseEventMap[keyof OperatorUiSseEventMap];
    const event = {
      eventName,
      payload,
    } as OperatorUiSseEvent;
    onEvent(event);
    if (event.eventName === 'ready') {
      const retryMs = Number(event.payload.retryMs);
      if (Number.isFinite(retryMs) && retryMs > 0) {
        onRetryMs(retryMs);
      }
    }
  } catch {
    // Ignore malformed payloads and keep the bridge alive.
  }
}

function connectAuthenticatedSse(options: {
  apiKey: string;
  onEvent: (event: OperatorUiSseEvent) => void;
  onOpen: () => void;
  onError: () => void;
  onReconnectLimit: () => void;
  onUnsupported: () => void;
}): () => void {
  let closed = false;
  let reconnectTimer: ReturnType<typeof globalThis.setTimeout> | null = null;
  let retryMs = 1000;
  let abortController: AbortController | null = null;
  let reconnectAttempts = 0;

  const clearReconnectTimer = () => {
    if (reconnectTimer !== null) {
      globalThis.clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  const scheduleReconnect = () => {
    if (closed) {
      return;
    }

    if (reconnectAttempts >= MAX_SSE_RECONNECT_ATTEMPTS) {
      options.onReconnectLimit();
      return;
    }

    reconnectAttempts += 1;
    clearReconnectTimer();
    reconnectTimer = globalThis.setTimeout(() => {
      void open();
    }, retryMs);
  };

  const open = async (): Promise<void> => {
    abortController = new AbortController();

    try {
      const response = await fetch('/sse', {
        headers: {
          accept: 'text/event-stream',
          'x-api-key': options.apiKey,
        },
        signal: abortController.signal,
      });

      if (!response.ok) {
        if (response.status === 401 || response.status === 403) {
          const body = await response.json().catch(() => null);
          reportAdminAuthFailure({
            message: readApiErrorMessage(body) ?? 'Admin API authentication required via API key',
          });
        }
        options.onError();
        return;
      }

      if (!response.body) {
        options.onUnsupported();
        return;
      }

      options.onOpen();
      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';

      while (!closed) {
        const { done, value } = await reader.read();
        if (done) {
          break;
        }

        buffer += decoder.decode(value, { stream: true });
        let delimiterIndex = buffer.indexOf('\n\n');
        while (delimiterIndex >= 0) {
          const rawBlock = buffer.slice(0, delimiterIndex).replaceAll('\r', '');
          buffer = buffer.slice(delimiterIndex + 2);
          parseAuthenticatedSseBlock(rawBlock, options.onEvent, (nextRetryMs) => {
            retryMs = nextRetryMs;
          });
          delimiterIndex = buffer.indexOf('\n\n');
        }

        if (buffer.length > MAX_SSE_BUFFER) {
          await reader.cancel().catch(() => undefined);
          throw new Error(`Authenticated SSE buffer exceeded ${MAX_SSE_BUFFER} bytes`);
        }
      }

      if (!closed) {
        options.onError();
        scheduleReconnect();
      }
    } catch {
      if (closed || abortController.signal.aborted) {
        return;
      }

      options.onError();
      scheduleReconnect();
    }
  };

  void open();

  return () => {
    closed = true;
    clearReconnectTimer();
    abortController?.abort();
  };
}

export function OperatorSseBridge(): null {
  const queryClient = useQueryClient();
  const { apiKey, promptOpen, promptReason } = useAdminAuthState();
  const { pushToast, setLiveUpdatesStatus } = useOperatorUiState();
  const shouldResyncOnReconnect = useRef(false);

  const handleSseEvent = useEffectEvent((
    event: OperatorUiSseEvent,
  ) => {
    setLiveUpdatesStatus('live');

    switch (event.eventName) {
      case 'health': {
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.health, event.payload.health);
        break;
      }
      case 'delivery-health': {
        const current = queryClient.getQueryData<LoggingPluginDetailResponse | undefined>(OPERATOR_QUERY_KEYS.plugin);
        const next = mergePluginPayload(current, event.payload.plugin);
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.plugin, next);
        collectSpilloverDropNotifications(current, next).forEach((message) => {
          pushToast(message, 'error');
        });
        break;
      }
      case 'metrics-snapshot': {
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.metricsJson, event.payload.metrics);
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.alerts, event.payload.alerts);
        break;
      }
      case 'rules-stats': {
        if (event.payload.rules != null) {
          queryClient.setQueryData(OPERATOR_QUERY_KEYS.rules, event.payload.rules);
        }
        break;
      }
      case 'events': {
        const eventQueries = queryClient.getQueryCache().findAll({
          queryKey: OPERATOR_QUERY_KEYS.recentEvents,
        });
        eventQueries.forEach((query) => {
          const queryKey = query.queryKey as readonly unknown[];
          queryClient.setQueryData<EventsRecentResponse | undefined>(
            queryKey,
            (current) => mergeRecentEvents(current, event.payload, getRecentEventsLimit(queryKey)),
          );
        });
        break;
      }
      case 'health-transitions': {
        queryClient.setQueryData<MetricsJsonResponse | undefined>(
          OPERATOR_QUERY_KEYS.metricsJson,
          (current) => mergeTransitions(current, event.payload.transitions),
        );
        break;
      }
      case 'ready':
      default:
        break;
    }
  });

  const refetchLiveQueries = useEffectEvent(() => {
    void Promise.all([
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.health }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.rules }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsTransitions }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.alerts }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.recentEvents }),
    ]);
  });

  const handleOpen = useEffectEvent(() => {
    setLiveUpdatesStatus('live');

    if (!shouldResyncOnReconnect.current) {
      return;
    }

    shouldResyncOnReconnect.current = false;
    refetchLiveQueries();
  });

  const handleError = useEffectEvent(() => {
    shouldResyncOnReconnect.current = true;
    setLiveUpdatesStatus('reconnecting');
  });

  const handleUnsupported = useEffectEvent(() => {
    setLiveUpdatesStatus('unsupported');
  });

  const handleReconnectLimit = useEffectEvent(() => {
    shouldResyncOnReconnect.current = false;
    setLiveUpdatesStatus('unsupported');
    pushToast('Live updates paused after 20 failed reconnect attempts. Refresh to try again.', 'warning');
  });

  useEffect(() => {
    if (promptOpen && promptReason !== 'manual') {
      handleError();
      return undefined;
    }

    if (apiKey.length > 0) {
      return connectAuthenticatedSse({
        apiKey,
        onEvent: handleSseEvent,
        onOpen: handleOpen,
        onError: handleError,
        onReconnectLimit: handleReconnectLimit,
        onUnsupported: handleUnsupported,
      });
    }

    if (typeof EventSource === 'undefined') {
      handleUnsupported();
      return undefined;
    }

    const source = new EventSource('/sse');
    const listeners = new Map<string, (event: MessageEvent) => void>();
    let reconnectAttempts = 0;
    const openListener: EventListener = () => {
      handleOpen();
    };
    const errorListener: EventListener = () => {
      reconnectAttempts += 1;
      if (reconnectAttempts >= MAX_SSE_RECONNECT_ATTEMPTS) {
        source.close();
        handleReconnectLimit();
        return;
      }
      handleError();
    };

    const bind = <TEvent extends keyof OperatorUiSseEventMap>(eventName: TEvent): void => {
      const listener = (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data) as OperatorUiSseEventMap[TEvent];
          handleSseEvent({
            eventName,
            payload,
          } as OperatorUiSseEvent);
        } catch {
          // Ignore malformed payloads and keep the bridge alive.
        }
      };
      listeners.set(eventName, listener);
      source.addEventListener(eventName, listener as EventListener);
    };

    bind('ready');
    bind('health');
    bind('delivery-health');
    bind('metrics-snapshot');
    bind('rules-stats');
    bind('events');
    bind('health-transitions');
    source.addEventListener('open', openListener);
    source.addEventListener('error', errorListener);

    return () => {
      listeners.forEach((listener, eventName) => {
        source.removeEventListener(eventName, listener as EventListener);
      });
      source.removeEventListener('open', openListener);
      source.removeEventListener('error', errorListener);
      source.close();
    };
  }, [apiKey, promptOpen, promptReason]);

  return null;
}
