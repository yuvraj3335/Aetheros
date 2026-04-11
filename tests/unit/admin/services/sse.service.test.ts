import { describe, expect, it, vi } from 'vitest';
import type {
  EventsRecentQuery,
  EventsRecentResponse,
  MetricsAlertsResponse,
  MetricsJsonResponse,
} from '../../../../src/shared/api-types.js';
import type { EventsService } from '../../../../src/admin/services/events.js';
import type { HealthService } from '../../../../src/admin/services/health.js';
import type { MetricsService } from '../../../../src/admin/services/metrics.js';
import type { PluginService } from '../../../../src/admin/services/plugins.js';
import type { RulesService } from '../../../../src/admin/services/rules.js';
import { createSseService } from '../../../../src/admin/services/sse.js';
import type { CapturedEvent } from '../../../../src/plugins/logging/event-inspector.js';

function createDependencies(overrides: {
  events?: Partial<EventsService>;
  health?: Partial<HealthService>;
  metrics?: Partial<MetricsService>;
  plugins?: Partial<PluginService>;
  rules?: Partial<RulesService>;
} = {}) {
  const health = {
    getHealth: vi.fn(() => ({
      status: 'ok',
      uptime: 1500,
      plugins: 1,
      upstreamReachable: null,
    })),
    ...overrides.health,
  } as HealthService;

  const events = {
    getRecentEvents: vi.fn(async () => ({
      ok: true,
      events: [],
      stats: {
        enabled: true,
        bufferSize: 200,
        currentCount: 0,
        totalCaptured: 0,
        oldestSeq: null,
        newestSeq: null,
      },
    })),
    getAggregateEvents: vi.fn(async () => {
      throw new Error('not used');
    }),
    clearRecentEvents: vi.fn(async () => {
      throw new Error('not used');
    }),
    simulateEvent: vi.fn(async () => {
      throw new Error('not used');
    }),
    previewPrivacy: vi.fn(async () => {
      throw new Error('not used');
    }),
    ...overrides.events,
  } as EventsService;

  const metrics = {
    getPrometheusMetrics: vi.fn(() => ''),
    getMetricsJson: vi.fn(() => ({
      timestamp: '2026-03-30T00:00:00.000Z',
      uptime: 1500,
      overallHealth: 'healthy',
      overallPressure: 'idle',
      metrics: [],
      recentTransitions: [],
    } as MetricsJsonResponse)),
    getTransitions: vi.fn(() => ({ transitions: [] })),
    getAlerts: vi.fn(() => createAlertsResponse()),
    reset: vi.fn(),
    ...overrides.metrics,
  } as MetricsService;

  const plugins = {
    getPluginDetail: vi.fn(() => {
      throw new Error('logging plugin unavailable');
    }),
    ...overrides.plugins,
  } as PluginService;

  const rules = {
    listRules: vi.fn(() => []),
    testRule: vi.fn(async () => {
      throw new Error('not used');
    }),
    createRule: vi.fn(async () => {
      throw new Error('not used');
    }),
    updateRule: vi.fn(async () => {
      throw new Error('not used');
    }),
    deleteRule: vi.fn(async () => {
      throw new Error('not used');
    }),
    ...overrides.rules,
  } as RulesService;

  return {
    health,
    events,
    metrics,
    plugins,
    rules,
  };
}

function createAlertsResponse(): MetricsAlertsResponse {
  return {
    recommendations: [],
    policy: {
      channels: {
        default: {
          queueDepthPct: { warning: 75, critical: 90 },
          spilloverDepthPct: { warning: 60, critical: 85 },
          consecutiveFailures: { warning: 3, critical: 6 },
          dropRatePct: { warning: 1, critical: 5, minEvents: 50 },
          replayLagMs: { warning: 300_000, critical: 900_000 },
          degradedDestinations: { warning: 1, critical: 2 },
        },
        audit: {
          queueDepthPct: { warning: 75, critical: 90 },
          spilloverDepthPct: { warning: 60, critical: 85 },
          consecutiveFailures: { warning: 3, critical: 6 },
          dropRatePct: { warning: 1, critical: 5, minEvents: 50 },
          replayLagMs: { warning: 300_000, critical: 900_000 },
          degradedDestinations: { warning: 1, critical: 2 },
        },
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
      default: { observed: false, status: 'healthy', activeAlerts: 0, warningAlerts: 0, criticalAlerts: 0, guidance: [], alerts: [] },
      audit: { observed: false, status: 'healthy', activeAlerts: 0, warningAlerts: 0, criticalAlerts: 0, guidance: [], alerts: [] },
    },
    alerts: [],
  };
}

function createCapturedEvent(seq: number): CapturedEvent {
  return {
    seq,
    capturedAt: new Date(Date.UTC(2026, 2, 30, 0, 0, seq)).toISOString(),
    channel: 'http',
    eventType: 'http.response',
    level: 'info',
    method: 'GET',
    path: `/orders/${seq}`,
    event: { seq },
  };
}

function createRecentResponse(seqs: number[]): EventsRecentResponse {
  return {
    ok: true,
    events: seqs.map(createCapturedEvent),
    stats: {
      enabled: true,
      bufferSize: 200,
      currentCount: seqs.length,
      totalCaptured: seqs.length,
      oldestSeq: seqs.at(-1) ?? null,
      newestSeq: seqs[0] ?? null,
    },
  };
}

describe('sse service', () => {
  it('keeps the session alive when health polling fails', async () => {
    const deps = createDependencies({
      health: {
        getHealth: vi.fn(() => {
          throw new Error('health unavailable');
        }),
      },
    });

    const session = createSseService(deps).createSession();
    const pollEvents = await session.poll();

    expect(pollEvents.map((event) => event.event)).toEqual(expect.arrayContaining([
      'metrics-snapshot',
      'rules-stats',
      'events',
    ]));
    expect(pollEvents.some((event) => event.event === 'health')).toBe(false);
  });

  it('does not re-emit the same health transition on every poll', async () => {
    const transition = {
      timestamp: '2026-03-30T00:00:05.000Z',
      channel: 'default',
      transport: 'http',
      destinationId: 'primary-http',
      from: 'healthy',
      to: 'degraded',
    } as const;

    const deps = createDependencies({
      metrics: {
        getTransitions: vi.fn((since?: string) => ({
          transitions: since ? [transition] : [transition],
        })),
      },
    });

    const session = createSseService(deps).createSession();

    const firstPoll = await session.poll();
    const secondPoll = await session.poll();

    expect(firstPoll.filter((event) => event.event === 'health-transitions')).toHaveLength(1);
    expect(secondPoll.some((event) => event.event === 'health-transitions')).toBe(false);
    expect(deps.metrics.getTransitions).toHaveBeenNthCalledWith(1, undefined);
    expect(deps.metrics.getTransitions).toHaveBeenNthCalledWith(2, transition.timestamp);
  });

  it('resets event streaming to a snapshot when the inspector cursor skips ahead', async () => {
    const responses = [
      createRecentResponse([100, 99]),
      createRecentResponse([800, 799]),
    ];
    const getRecentEvents = vi.fn(async (query: EventsRecentQuery) => {
      void query;
      return responses.shift() ?? createRecentResponse([]);
    });

    const deps = createDependencies({
      events: {
        getRecentEvents,
      },
    });

    const session = createSseService(deps).createSession();

    const firstPoll = await session.poll();
    const secondPoll = await session.poll();

    expect(firstPoll.find((event) => event.event === 'events')?.data).toEqual(expect.objectContaining({
      snapshot: true,
      recent: expect.objectContaining({
        events: expect.arrayContaining([expect.objectContaining({ seq: 100 })]),
      }),
    }));
    expect(secondPoll.find((event) => event.event === 'events')?.data).toEqual(expect.objectContaining({
      snapshot: true,
      recent: expect.objectContaining({
        events: expect.arrayContaining([expect.objectContaining({ seq: 800 })]),
      }),
    }));
    expect(getRecentEvents).toHaveBeenNthCalledWith(2, {
      since: '100',
      limit: '500',
    });
  });

  it('keeps the session alive when recent event polling fails', async () => {
    const deps = createDependencies({
      events: {
        getRecentEvents: vi.fn(async () => {
          throw new Error('inspector unavailable');
        }),
      },
    });

    const session = createSseService(deps).createSession();
    const pollEvents = await session.poll();

    expect(pollEvents.map((event) => event.event)).toEqual(expect.arrayContaining([
      'health',
      'metrics-snapshot',
      'rules-stats',
    ]));
    expect(pollEvents.some((event) => event.event === 'events')).toBe(false);
  });
});
