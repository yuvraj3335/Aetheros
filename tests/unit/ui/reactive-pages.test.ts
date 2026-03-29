import { describe, expect, it } from 'vitest';
import {
  createInitialEventInspectorState,
  createInitialOperatorUiAppState,
} from '../../../src/ui/operator-ui/app-state.js';
import { createReactivePageDeps } from '../../../src/ui/operator-ui/framework/page-deps.js';
import { createReactiveUiRuntime, TEXT_NODE, type ReactiveChild, type ReactiveVNode } from '../../../src/ui/operator-ui/framework/runtime.js';
import { renderCapabilitiesPage } from '../../../src/ui/operator-ui/pages/capabilities.js';
import { renderChannelsPage } from '../../../src/ui/operator-ui/pages/channels.js';
import { renderDashboardPage } from '../../../src/ui/operator-ui/pages/dashboard.js';
import { renderDeliveryPage } from '../../../src/ui/operator-ui/pages/delivery.js';
import {
  deriveEventInspectorState,
  renderEventInspectorPage,
} from '../../../src/ui/operator-ui/pages/events.js';
import { renderOutputsPage } from '../../../src/ui/operator-ui/pages/outputs.js';

function collectText(node: ReactiveChild): string {
  if (!node || node === false) {
    return '';
  }
  if (Array.isArray(node)) {
    return node.map((entry) => collectText(entry)).join(' ');
  }
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return String(node);
  }
  const vnode = node as ReactiveVNode;
  if (vnode.tag === TEXT_NODE) {
    return String(vnode.props.textContent ?? '');
  }
  return vnode.children.map((child) => collectText(child)).join(' ');
}

describe('reactive operator pages', () => {
  const runtime = createReactiveUiRuntime();
  const deps = createReactivePageDeps(runtime);

  it('renders the dashboard page with runtime and navigation summary cards', () => {
    const state = createInitialOperatorUiAppState();
    state.health = { status: 'ok', uptime: 125000, plugins: 1 };
    state.rules = [
      { id: 'rule-1', enabled: true, plugin: 'logging', stats: { totalMatches: 12 } },
    ] as unknown as typeof state.rules;
    state.plugin = {
      enabled: true,
      version: '1.2.3',
      runtime: {
        deliveryHealth: { overallHealth: 'healthy', pressure: 'nominal', channels: {} },
        inspector: { enabled: true, currentCount: 18, bufferSize: 200, totalCaptured: 42 },
        channels: {
          default: {
            local: { mode: 'shared-request-logger' },
            processors: [{ type: 'field-map' }],
            sampling: {
              policy: { successRate: 1, errorRate: 1, slowRequests: { rate: 1, thresholdMs: 500 } },
              counters: {
                totalRequests: 10,
                sampledResponses: 8,
                droppedBySuccessRate: 1,
                droppedByErrorRate: 0,
                droppedBySlowRate: 1,
              },
            },
            remote: {
              http: { destinations: [{ id: 'dd-http' }] },
              otlp: { destinations: [{ id: 'otlp-main' }] },
              sinks: [{ id: 'buffered-http', destinations: [{ id: 'sink-1' }] }],
            },
          },
          audit: {
            local: { mode: 'disabled' },
            processors: [],
            sampling: {
              policy: { successRate: 1, errorRate: 1, slowRequests: { rate: 1, thresholdMs: 500 } },
              counters: {
                totalRequests: 0,
                sampledResponses: 0,
                droppedBySuccessRate: 0,
                droppedByErrorRate: 0,
                droppedBySlowRate: 0,
              },
            },
            remote: { http: { destinations: [] }, otlp: { destinations: [] }, sinks: [] },
          },
        },
      },
    } as unknown as NonNullable<typeof state.plugin>;

    const page = renderDashboardPage(state, deps);
    const text = collectText(page);

    expect(text).toContain('PlugCore');
    expect(text).toContain('Drop-in observability sidecar');
    expect(text).toContain('Get Started');
    expect(text).toContain('Delivery Health');
    expect(text).toContain('3');
  });

  it('renders the capabilities page from the capability catalog', () => {
    const state = createInitialOperatorUiAppState();
    state.caps = {
      product: {
        tagline: 'See what your logging pipeline is doing',
        description: 'PlugCore shows structured logging delivery, routing, and privacy posture in one place.',
      },
      categories: [{
        name: 'Delivery',
        description: 'Ship logs safely to remote destinations.',
        capabilities: [{
          name: 'Remote Outputs',
          summary: 'HTTP, OTLP, and sink-based delivery.',
          details: ['Reusable templates', 'Runtime controls'],
          configHint: 'outputs.http',
        }],
      }],
    } as unknown as NonNullable<typeof state.caps>;

    const page = renderCapabilitiesPage(state, deps);
    const text = collectText(page);

    expect(text).toContain('Capabilities');
    expect(text).toContain('Remote Outputs');
    expect(text).toContain('outputs.http');
  });

  it('renders the channels page from the reactive runtime channel shape', () => {
    const state = createInitialOperatorUiAppState();
    state.plugin = {
      enabled: true,
      runtime: {
        channels: {
          default: {
            local: { mode: 'shared-request-logger' },
            enrichment: {
              profiles: ['geo-enrich'],
              processorTemplates: [],
              staticFields: { env: 'prod' },
            },
            processors: [{
              type: 'field-map',
              resolvedFrom: { enrichmentProfile: 'geo-enrich' },
            }],
            delivery: {
              template: 'shared-delivery',
              queue: { maxItems: 100, maxBytes: 1024 },
              batch: { maxItems: 50, flushIntervalMs: 1000 },
              retry: {},
              spillover: { enabled: true, maxBytes: 2048 },
            },
            remote: {
              summary: { overallHealth: 'healthy', pressure: 'nominal' },
              http: {
                destinations: [{
                  id: 'datadog-main',
                  url: 'https://logs.example.com',
                  health: 'healthy',
                  queueSize: 2,
                  queueCapacity: 10,
                  template: 'shared-http',
                  routing: { channels: ['audit'] },
                }],
              },
              otlp: { destinations: [] },
              sinks: [],
            },
          },
          audit: {
            local: { mode: 'disabled' },
            enrichment: { profiles: [], processorTemplates: [], staticFields: {} },
            processors: [],
            delivery: { queue: {}, batch: {}, retry: {}, spillover: { enabled: false } },
            remote: {
              summary: { overallHealth: 'paused', pressure: 'idle' },
              http: { destinations: [] },
              otlp: { destinations: [] },
              sinks: [],
            },
          },
        },
      },
    } as unknown as NonNullable<typeof state.plugin>;

    const page = renderChannelsPage(state, deps);
    const text = collectText(page);

    expect(text).toContain('Default Channel');
    expect(text).toContain('shared-delivery');
    expect(text).toContain('datadog-main');
    expect(text).toContain('geo-enrich');
  });

  it('renders the delivery page with threshold, spillover, and destination controls', () => {
    const state = createInitialOperatorUiAppState();
    state.alerts = {
      summary: {
        status: 'warning',
        activeAlerts: 2,
        noisy: false,
        noisyTransitions: 0,
        observed: true,
        guidance: ['Investigate retries', 'Review spillover depth'],
      },
    } as unknown as NonNullable<typeof state.alerts>;
    state.plugin = {
      enabled: true,
      runtime: {
        deliveryHealth: {
          overallHealth: 'degraded',
          pressure: 'elevated',
          channels: {
            default: { overallHealth: 'degraded', pressure: 'elevated' },
            audit: { overallHealth: 'healthy', pressure: 'idle' },
          },
        },
        spilloverOperations: {
          summary: {
            status: 'warning',
            backloggedDestinations: 1,
            totalSpooledItems: 25,
          },
        },
        channels: {
          default: {
            delivery: { template: 'shared-delivery' },
            remote: {
              http: {
                destinations: [{
                  id: 'datadog-main',
                  health: 'degraded',
                  queueSize: 12,
                  queueCapacity: 100,
                  queueUtilizationPct: 12,
                  queuedBytes: 2048,
                  acceptedEvents: 100,
                  sentEvents: 88,
                  droppedEvents: 4,
                  filteredEvents: 0,
                  consecutiveFailures: 2,
                  spillover: {
                    enabled: true,
                    storedItems: 8,
                    storedBytes: 1024,
                    utilizationPct: 8,
                    replaying: false,
                    spooledEvents: 12,
                    replayedEvents: 4,
                    purgedEvents: 0,
                  },
                }],
              },
              otlp: { destinations: [] },
              sinks: [],
            },
          },
          audit: {
            delivery: {},
            remote: { http: { destinations: [] }, otlp: { destinations: [] }, sinks: [] },
          },
        },
      },
    } as unknown as NonNullable<typeof state.plugin>;

    const page = renderDeliveryPage(state, deps, {
      runRuntimeAction: () => undefined,
    });
    const text = collectText(page);

    expect(text).toContain('Delivery & Controls');
    expect(text).toContain('Threshold Posture');
    expect(text).toContain('Spillover Ops Center');
    expect(text).toContain('datadog-main');
    expect(text).toContain('flush');
  });

  it('renders the outputs page from the current runtime destination shape', () => {
    const state = createInitialOperatorUiAppState();
    state.plugin = {
      enabled: true,
      runtime: {
        secretReferenceHealth: {
          destinations: {
            summary: {
              status: 'degraded',
              totalEntries: 1,
              degradedEntries: 1,
              issueCount: 1,
            },
          },
        },
        channels: {
          default: {
            remote: {
              http: {
                destinations: [{
                  id: 'datadog-main',
                  url: 'https://logs.example.com',
                  profile: 'datadog',
                  health: 'degraded',
                  queueSize: 4,
                  queueCapacity: 20,
                  sentEvents: 10,
                  droppedEvents: 1,
                  template: 'shared-http',
                  routing: { outcomes: ['failure'] },
                  secretPosture: {
                    status: 'degraded',
                    issueCount: 1,
                    remediation: ['Set DD_API_KEY'],
                  },
                }],
              },
              otlp: { destinations: [] },
              sinks: [],
            },
          },
          audit: {
            remote: {
              http: { destinations: [] },
              otlp: { destinations: [] },
              sinks: [],
            },
          },
        },
      },
    } as unknown as NonNullable<typeof state.plugin>;

    const page = renderOutputsPage(state, deps);
    const text = collectText(page);

    expect(text).toContain('Credential Posture');
    expect(text).toContain('datadog-main');
    expect(text).toContain('shared-http');
    expect(text).toContain('Set DD_API_KEY');
  });

  it('renders the event inspector page from derived event state', () => {
    const state = createInitialOperatorUiAppState();
    const initialEvents = createInitialEventInspectorState();
    const eventsPage = deriveEventInspectorState({
      ...initialEvents,
      loaded: true,
      stats: {
        enabled: true,
        bufferSize: 100,
        currentCount: 2,
        totalCaptured: 2,
        oldestSeq: 1,
        newestSeq: 2,
      },
      baseEvents: [
        {
          seq: 2,
          channel: 'http',
          eventType: 'http.response',
          level: 'info',
          method: 'POST',
          path: '/checkout',
          statusCode: 200,
          durationMs: 42.3,
          capturedAt: '2026-03-29T12:00:00.000Z',
          event: { ok: true, path: '/checkout' },
        },
        {
          seq: 1,
          channel: 'audit',
          eventType: 'http.error',
          level: 'error',
          method: 'POST',
          path: '/checkout',
          statusCode: 500,
          durationMs: 84.5,
          capturedAt: '2026-03-29T11:59:00.000Z',
          event: { ok: false, error: 'boom' },
        },
      ] as unknown as typeof initialEvents.baseEvents,
      openRows: { '2': true },
    });
    state.eventsPage = eventsPage;

    const page = renderEventInspectorPage(state, deps, {
      setFilter: () => undefined,
      toggleRow: () => undefined,
      togglePause: () => undefined,
      reset: () => undefined,
      clear: () => undefined,
    });
    const text = collectText(page);

    expect(text).toContain('Event Inspector');
    expect(text).toContain('Matched Events');
    expect(text).toContain('/checkout');
    expect(text).toContain('Failure Signals');
    expect(text).toContain('Top Paths');
  });
});
