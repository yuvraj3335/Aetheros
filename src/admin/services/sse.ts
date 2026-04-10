import type {
  AnyPluginDetailResponse,
  LoggingPluginRuntimeState,
  OperatorUiSseEventEnvelope,
  OperatorUiSseEventMap,
  OperatorUiSseEventName,
} from '../../shared/api-types.js';
import type { EventsService } from './events.js';
import type { HealthService } from './health.js';
import type { MetricsService } from './metrics.js';
import type { PluginService } from './plugins.js';
import type { RulesService } from './rules.js';

const HEALTH_EMIT_MS = 5000;
const SNAPSHOT_EMIT_MS = 2000;
const EVENT_SNAPSHOT_LIMIT = '100';
const EVENT_DELTA_LIMIT = '500';
const SSE_RETRY_MS = 1500;
const SSE_FALLBACK_POLL_MS = 15000;

export interface SseServiceDependencies {
  health: HealthService;
  events: EventsService;
  metrics: MetricsService;
  plugins: PluginService;
  rules: RulesService;
}

export interface SseSession {
  getReadyEvent(): OperatorUiSseEventEnvelope<'ready'>;
  poll(): Promise<Array<OperatorUiSseEventEnvelope>>;
  close(): void;
}

export interface SseService {
  createSession(): SseSession;
}

function stableSerialize(value: unknown): string {
  return JSON.stringify(value) ?? 'null';
}

function getTransitionCursorKey(
  transition: OperatorUiSseEventMap['health-transitions']['transitions'][number],
): string {
  return [
    transition.timestamp,
    transition.channel,
    transition.transport,
    transition.destinationId,
    transition.sinkId ?? '',
    transition.from,
    transition.to,
  ].join('|');
}

function toEnvelope<TEvent extends OperatorUiSseEventName>(
  event: TEvent,
  data: OperatorUiSseEventMap[TEvent],
): OperatorUiSseEventEnvelope<TEvent> {
  return { event, data };
}

function isLoggingPluginDetailResponse(detail: AnyPluginDetailResponse): detail is AnyPluginDetailResponse & {
  runtime: LoggingPluginRuntimeState;
} {
  return typeof detail.runtime === 'object' && detail.runtime !== null;
}

function extractRealtimePluginPayload(detail: AnyPluginDetailResponse): OperatorUiSseEventMap['delivery-health'] | null {
  if (!isLoggingPluginDetailResponse(detail)) {
    return null;
  }

  return {
    plugin: {
      enabled: detail.enabled,
      runtime: {
        deliveryHealth: detail.runtime.deliveryHealth,
        channels: detail.runtime.channels,
        spilloverOperations: detail.runtime.spilloverOperations,
        inspector: detail.runtime.inspector,
      },
    },
  };
}

export function createSseService(deps: SseServiceDependencies): SseService {
  return {
    createSession(): SseSession {
      let closed = false;
      let lastHealthSerialized: string | null = null;
      let lastDeliverySerialized: string | null = null;
      let lastMetricsSerialized: string | null = null;
      let lastRulesSerialized: string | null = null;
      let lastTransitionTimestamp: string | undefined;
      let lastTransitionKeysAtTimestamp = new Set<string>();
      let lastEventSeq: number | null = null;
      let lastHealthEmittedAt = 0;
      let lastSnapshotEmittedAt = 0;
      let initialSnapshotPending = true;

      async function collectSafely(
        collector: () => Promise<Array<OperatorUiSseEventEnvelope>>,
      ): Promise<Array<OperatorUiSseEventEnvelope>> {
        try {
          return await collector();
        } catch {
          return [];
        }
      }

      async function collectHealthEvents(now: number): Promise<Array<OperatorUiSseEventEnvelope>> {
        if (!initialSnapshotPending && now - lastHealthEmittedAt < HEALTH_EMIT_MS) {
          return [];
        }

        const health = deps.health.getHealth();
        const serialized = stableSerialize(health);
        if (!initialSnapshotPending && serialized === lastHealthSerialized && now - lastHealthEmittedAt < HEALTH_EMIT_MS) {
          return [];
        }

        lastHealthSerialized = serialized;
        lastHealthEmittedAt = now;
        return [toEnvelope('health', { health })];
      }

      async function collectPluginEvents(now: number): Promise<Array<OperatorUiSseEventEnvelope>> {
        if (!initialSnapshotPending && now - lastSnapshotEmittedAt < SNAPSHOT_EMIT_MS) {
          return [];
        }

        try {
          const pluginDetail = deps.plugins.getPluginDetail('logging');
          const payload = extractRealtimePluginPayload(pluginDetail);
          if (!payload) {
            return [];
          }

          const serialized = stableSerialize(payload);
          if (!initialSnapshotPending && serialized === lastDeliverySerialized) {
            return [];
          }

          lastDeliverySerialized = serialized;
          return [toEnvelope('delivery-health', payload)];
        } catch {
          return [];
        }
      }

      async function collectMetricsEvents(now: number): Promise<Array<OperatorUiSseEventEnvelope>> {
        if (!initialSnapshotPending && now - lastSnapshotEmittedAt < SNAPSHOT_EMIT_MS) {
          return [];
        }

        const metrics = deps.metrics.getMetricsJson();
        const alerts = deps.metrics.getAlerts();
        const payload = { metrics, alerts };
        const serialized = stableSerialize(payload);
        if (!initialSnapshotPending && serialized === lastMetricsSerialized) {
          return [];
        }

        lastMetricsSerialized = serialized;
        return [toEnvelope('metrics-snapshot', payload)];
      }

      async function collectRuleEvents(now: number): Promise<Array<OperatorUiSseEventEnvelope>> {
        if (!initialSnapshotPending && now - lastSnapshotEmittedAt < SNAPSHOT_EMIT_MS) {
          return [];
        }

        const rules = deps.rules.listRules();
        const payload = { rules };
        const serialized = stableSerialize(payload);
        if (!initialSnapshotPending && serialized === lastRulesSerialized) {
          return [];
        }

        lastRulesSerialized = serialized;
        return [toEnvelope('rules-stats', payload)];
      }

      async function collectRecentEventUpdates(): Promise<Array<OperatorUiSseEventEnvelope>> {
        const recent = await deps.events.getRecentEvents({
          limit: initialSnapshotPending ? EVENT_SNAPSHOT_LIMIT : EVENT_DELTA_LIMIT,
          ...(lastEventSeq != null && !initialSnapshotPending ? { since: String(lastEventSeq) } : {}),
        });

        if (!recent.events.length && !initialSnapshotPending) {
          if (recent.stats.currentCount === 0 && recent.stats.newestSeq === null && lastEventSeq !== null) {
            lastEventSeq = null;
            return [toEnvelope('events', { snapshot: true, recent })];
          }
          return [];
        }

        const oldestReturnedSeq = recent.events[recent.events.length - 1]?.seq ?? null;
        const cursorContinuityLost = (
          !initialSnapshotPending
          && lastEventSeq != null
          && oldestReturnedSeq != null
          && oldestReturnedSeq > lastEventSeq + 1
        );
        if (cursorContinuityLost) {
          lastEventSeq = recent.stats.newestSeq;
          return [toEnvelope('events', { snapshot: true, recent })];
        }

        lastEventSeq = recent.stats.newestSeq;
        return [toEnvelope('events', { snapshot: initialSnapshotPending, recent })];
      }

      async function collectTransitionEvents(): Promise<Array<OperatorUiSseEventEnvelope>> {
        const transitions = deps.metrics
          .getTransitions(lastTransitionTimestamp)
          .transitions
          .filter((transition) => {
            if (!lastTransitionTimestamp || transition.timestamp > lastTransitionTimestamp) {
              return true;
            }

            return !lastTransitionKeysAtTimestamp.has(getTransitionCursorKey(transition));
          });

        if (transitions.length === 0) {
          return [];
        }

        const newestTimestamp = transitions[transitions.length - 1]?.timestamp;
        if (newestTimestamp) {
          const newestKeys = transitions
            .filter((transition) => transition.timestamp === newestTimestamp)
            .map(getTransitionCursorKey);

          if (newestTimestamp === lastTransitionTimestamp) {
            lastTransitionKeysAtTimestamp = new Set([
              ...lastTransitionKeysAtTimestamp,
              ...newestKeys,
            ]);
          } else {
            lastTransitionKeysAtTimestamp = new Set(newestKeys);
          }

          lastTransitionTimestamp = newestTimestamp;
        }

        return [toEnvelope('health-transitions', { transitions })];
      }

      return {
        getReadyEvent(): OperatorUiSseEventEnvelope<'ready'> {
          return toEnvelope('ready', {
            connectedAt: new Date().toISOString(),
            retryMs: SSE_RETRY_MS,
            fallbackPollMs: SSE_FALLBACK_POLL_MS,
          });
        },

        async poll(): Promise<Array<OperatorUiSseEventEnvelope>> {
          if (closed) {
            return [];
          }

          const now = Date.now();
          const events: Array<OperatorUiSseEventEnvelope> = [];
          events.push(...await collectSafely(() => collectHealthEvents(now)));
          events.push(...await collectSafely(() => collectPluginEvents(now)));
          events.push(...await collectSafely(() => collectMetricsEvents(now)));
          events.push(...await collectSafely(() => collectRuleEvents(now)));
          events.push(...await collectSafely(collectRecentEventUpdates));
          events.push(...await collectSafely(collectTransitionEvents));

          if (initialSnapshotPending) {
            initialSnapshotPending = false;
            lastSnapshotEmittedAt = now;
          } else if (events.some((event) => (
            event.event === 'delivery-health'
            || event.event === 'metrics-snapshot'
            || event.event === 'rules-stats'
          ))) {
            lastSnapshotEmittedAt = now;
          }

          return events;
        },

        close(): void {
          closed = true;
        },
      };
    },
  };
}
