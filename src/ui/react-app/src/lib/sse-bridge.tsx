import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useEffectEvent, useRef } from 'react';
import type {
  EventsRecentResponse,
  LoggingPluginDetailResponse,
  MetricsJsonResponse,
  OperatorUiSseEventMap,
} from '../../../../shared/api-types.js';
import { OPERATOR_QUERY_KEYS } from './api.js';
import { useOperatorUiState } from './ui-state.js';

function mergePluginPayload(
  current: LoggingPluginDetailResponse | undefined,
  incoming: OperatorUiSseEventMap['delivery-health']['plugin'],
): LoggingPluginDetailResponse | undefined {
  if (!current) {
    return current;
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

export function OperatorSseBridge(): null {
  const queryClient = useQueryClient();
  const { setLiveUpdatesStatus } = useOperatorUiState();
  const shouldResyncOnReconnect = useRef(false);

  const handleSseEvent = useEffectEvent((
    eventName: keyof OperatorUiSseEventMap,
    payload: OperatorUiSseEventMap[keyof OperatorUiSseEventMap],
  ) => {
    setLiveUpdatesStatus('live');

    switch (eventName) {
      case 'health': {
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.health, payload.health);
        break;
      }
      case 'delivery-health': {
        queryClient.setQueryData<LoggingPluginDetailResponse | undefined>(
          OPERATOR_QUERY_KEYS.plugin,
          (current) => mergePluginPayload(current, payload.plugin),
        );
        break;
      }
      case 'metrics-snapshot': {
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.metricsJson, payload.metrics);
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.alerts, payload.alerts);
        break;
      }
      case 'rules-stats': {
        queryClient.setQueryData(OPERATOR_QUERY_KEYS.rules, payload.rules);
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
            (current) => mergeRecentEvents(current, payload, getRecentEventsLimit(queryKey)),
          );
        });
        break;
      }
      case 'health-transitions': {
        queryClient.setQueryData<MetricsJsonResponse | undefined>(
          OPERATOR_QUERY_KEYS.metricsJson,
          (current) => mergeTransitions(current, payload.transitions),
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

  useEffect(() => {
    if (typeof EventSource === 'undefined') {
      handleUnsupported();
      return undefined;
    }

    const source = new EventSource('/sse');
    const listeners = new Map<string, (event: MessageEvent) => void>();
    const openListener: EventListener = () => {
      handleOpen();
    };
    const errorListener: EventListener = () => {
      handleError();
    };

    const bind = <TEvent extends keyof OperatorUiSseEventMap>(eventName: TEvent): void => {
      const listener = (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data) as OperatorUiSseEventMap[TEvent];
          handleSseEvent(eventName, payload);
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
  }, []);

  return null;
}
