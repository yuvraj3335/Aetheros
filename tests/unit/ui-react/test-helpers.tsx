// @vitest-environment jsdom

import { readFileSync } from 'node:fs';
import path from 'node:path';
import { render } from '@testing-library/react';
import type { RenderResult } from '@testing-library/react';
import { load } from 'js-yaml';
import { vi } from 'vitest';
import { getBuiltInConfigRecipe, listBuiltInConfigRecipes } from '../../../src/admin/recipes/library.js';
import { getConfigDiagnostics } from '../../../src/config/diagnostics.js';
import type {
  AdminKeysListResponse,
  LoggingConfig,
  MetricsAlertsResponse,
  PluginConfigHistoryListResponse,
} from '../../../src/shared/api-types.js';
import { getCapabilityCatalog } from '../../../src/ui/capabilities.js';
import { OperatorUiApp } from '../../../src/ui/react-app/src/app.js';
import { resetAdminAuthStateForTests } from '../../../src/ui/react-app/src/lib/admin-auth.js';

function restoreUiDomGlobals(): void {
  if (!('ResizeObserver' in globalThis)) {
    vi.stubGlobal(
      'ResizeObserver',
      class ResizeObserver {
        disconnect(): void {}

        observe(): void {}

        unobserve(): void {}
      },
    );
  }
}

function clone<TValue>(value: TValue): TValue {
  return JSON.parse(JSON.stringify(value)) as TValue;
}

type DeepWiden<TValue> =
  TValue extends string ? string
    : TValue extends number ? number
      : TValue extends boolean ? boolean
        : TValue extends Array<infer TItem> ? Array<DeepWiden<TItem>>
          : TValue extends ReadonlyArray<infer TItem> ? Array<DeepWiden<TItem>>
            : TValue extends object ? { -readonly [TKey in keyof TValue]: DeepWiden<TValue[TKey]> }
              : TValue;

interface FixtureRule {
  id: string;
  plugin: string;
  enabled: boolean;
  match: Record<string, unknown>;
  config: Record<string, unknown>;
  delivery: Record<string, unknown>;
  stats: {
    totalMatches: number;
    lastMatchAt: string | number | null;
  };
  deliverySummary: {
    outputs: Array<{
      destinationId: string;
    }>;
  };
}

interface FixtureBufferStats {
  enabled: boolean;
  bufferSize: number;
  currentCount: number;
  totalCaptured: number;
  oldestSeq: number | null;
  newestSeq: number | null;
}

const OPEN_API_DOCUMENT = load(
  readFileSync(path.resolve(process.cwd(), 'openapi/admin-api.yaml'), 'utf8'),
) as Record<string, unknown>;

interface SpilloverDestinationFixture {
  id?: string;
  destinationId?: string;
  channel?: 'default' | 'audit';
  transport?: 'http' | 'otlp' | 'sinks';
  sinkId?: string;
  spilloverEnabled?: boolean;
  spilloverItems?: number;
  spilloverBytes?: number;
  status?: string;
  actions?: {
    canReplay?: boolean;
    canPurge?: boolean;
  };
}

const LOGGING_CONFIG: LoggingConfig = {
  preset: 'service',
  level: 'info',
  schemaProfile: 'aetheros',
  outputs: {
    stdout: {
      enabled: true,
      format: 'json',
    },
    http: [
      {
        id: 'primary-http',
        url: 'https://logs.example.com/v1/input',
        profile: 'datadog',
      },
    ],
    otlp: [
      {
        id: 'primary-otlp',
        url: 'https://otel.example.com/v1/logs',
        protocol: 'http/json',
      },
    ],
    sinks: [
      {
        id: 'buffered-destination',
        type: 'buffered-http',
        profile: 'durable',
        config: {
          url: 'https://buffered.example.com/v1/input',
        },
      },
    ],
  },
  remoteDefaults: {
    http: {
      headers: {
        'x-team': 'platform',
      },
    },
    otlp: {
      compression: 'gzip',
    },
    sinks: {
      'buffered-http': {
        config: {
          retry: {
            maxAttempts: 5,
          },
        },
      },
    },
  },
  templates: {
    outputs: {
      http: {
        datadog: {
          profile: 'datadog',
        },
      },
      otlp: {
        collector: {
          protocol: 'http/json',
        },
      },
      sinks: {
        durable: {
          type: 'buffered-http',
        },
      },
    },
    delivery: {
      standard: {
        queue: {
          maxItems: 500,
        },
      },
    },
    enrichmentProfiles: {
      geo: {
        staticFields: {
          region: 'us-east-1',
        },
      },
    },
    processors: {
      'field-map': [
        {
          type: 'field-map',
          config: {
            mappings: [{ from: 'request.path', to: 'http.path' }],
          },
        },
      ],
    },
    redactionProfiles: {
      strict: {
        baseProfile: 'strict',
        headers: ['authorization'],
      },
    },
    maskingProfiles: {
      pii: {
        enabled: true,
        builtinPatterns: ['email'],
      },
    },
  },
};

const BASE_SPILLOVER_DESTINATIONS: SpilloverDestinationFixture[] = [
  {
    channel: 'default',
    transport: 'http',
    destinationId: 'primary-http',
    spilloverEnabled: true,
    spilloverItems: 8,
    spilloverBytes: 2048,
    status: 'backlogged',
  },
  {
    channel: 'audit',
    transport: 'otlp',
    destinationId: 'primary-otlp',
    spilloverEnabled: false,
    spilloverItems: 0,
    spilloverBytes: 0,
    status: 'healthy',
  },
];

const DEFAULT_ALERT_THRESHOLDS = {
  queueDepthPct: { warning: 75, critical: 90 },
  spilloverDepthPct: { warning: 60, critical: 85 },
  consecutiveFailures: { warning: 3, critical: 6 },
  dropRatePct: { warning: 1, critical: 5, minEvents: 50 },
  replayLagMs: { warning: 300000, critical: 900000 },
  degradedDestinations: { warning: 1, critical: 2 },
};

const BASE_ACTIVE_ALERTS: MetricsAlertsResponse['alerts'] = [
  {
    id: 'default-http-primary-http-queue-depth',
    metric: 'queueDepthPct',
    severity: 'warning',
    scope: 'destination',
    channel: 'default',
    transport: 'http',
    destinationId: 'primary-http',
    label: 'Default HTTP primary-http',
    unit: 'pct',
    current: 82.5,
    threshold: 75,
    message: 'Default HTTP primary-http queue depth is 82.5% of capacity, breaching the configured warning threshold.',
    guidance: 'Queue pressure is above the configured posture. Check downstream latency, flush cadence, and queue sizing before requests start shedding logs.',
  },
  {
    id: 'default-degraded-destinations',
    metric: 'degradedDestinations',
    severity: 'warning',
    scope: 'channel',
    channel: 'default',
    label: 'Default degraded destinations',
    unit: 'count',
    current: 1,
    threshold: 1,
    message: 'Default has 1 degraded destination, breaching the configured warning threshold.',
    guidance: 'One or more destinations are degraded. Use the delivery test action or preflight checks to confirm endpoint reachability, credentials, and TLS posture before traffic piles up.',
  },
];

const BASE_CONFIG_HISTORY_REVISIONS: PluginConfigHistoryListResponse['revisions'] = [
  {
    id: 'logging-cfg-3',
    sequence: 3,
    createdAt: '2026-03-29T10:30:00.000Z',
    source: 'operator-ui',
    actor: 'operator-ui',
    changeSummary: 'Adjusted outputs',
    baseRevisionId: 'logging-cfg-2',
    rollbackTargetId: null,
    isCurrent: true,
    diffSummary: { total: 2, added: 1, removed: 0, changed: 1 },
    samplePaths: ['outputs.http[0]'],
  },
  {
    id: 'logging-cfg-2',
    sequence: 2,
    createdAt: '2026-03-29T09:30:00.000Z',
    source: 'operator-ui',
    actor: 'operator-ui',
    changeSummary: 'Enabled spillover',
    baseRevisionId: 'logging-cfg-1',
    rollbackTargetId: null,
    isCurrent: false,
    diffSummary: { total: 1, added: 1, removed: 0, changed: 0 },
    samplePaths: ['delivery.spillover'],
  },
];

const BASE_RULES: FixtureRule[] = [
  {
    id: 'rule-checkout',
    plugin: 'logging',
    enabled: true,
    match: {
      path: '/checkout',
      methods: ['POST'],
    },
    config: {
      level: 'warn',
    },
    delivery: {
      outputs: ['primary-http'],
    },
    stats: {
      totalMatches: 14,
      lastMatchAt: '2026-03-29T10:20:00.000Z',
    },
    deliverySummary: {
      outputs: [{ destinationId: 'primary-http' }],
    },
  },
];

const BASE_ADMIN_KEYS: AdminKeysListResponse['keys'] = [
  {
    id: 'bootstrap-admin-key',
    name: 'ops-primary',
    role: 'admin',
    scopes: ['*'],
    createdAt: '2026-04-01T09:00:00.000Z',
    lastUsedAt: '2026-04-12T10:45:00.000Z',
    expiresAt: null,
    revokedAt: null,
  },
  {
    id: 'viewer-manage-key',
    name: 'ci-viewer',
    role: 'viewer',
    scopes: ['manage:keys'],
    createdAt: '2026-04-10T09:30:00.000Z',
    lastUsedAt: null,
    expiresAt: '2026-04-13T08:00:00.000Z',
    revokedAt: null,
  },
  {
    id: 'expired-admin-key',
    name: 'expired-bot',
    role: 'admin',
    scopes: ['write:*'],
    createdAt: '2026-03-18T08:00:00.000Z',
    lastUsedAt: '2026-04-10T12:15:00.000Z',
    expiresAt: '2026-04-12T11:00:00.000Z',
    revokedAt: null,
  },
  {
    id: 'revoked-viewer-key',
    name: 'retired-viewer',
    role: 'viewer',
    scopes: [],
    createdAt: '2026-03-12T07:00:00.000Z',
    lastUsedAt: '2026-04-08T08:00:00.000Z',
    expiresAt: null,
    revokedAt: '2026-04-11T18:00:00.000Z',
  },
];

const BASE_FIXTURE_RESPONSES = {
  health: {
    status: 'ok',
    uptime: 1200,
    plugins: 1,
    upstreamReachable: true as boolean | null,
  },
  config: {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://127.0.0.1:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true, http: {}, rateLimit: {} },
    plugins: {
      logging: {
        enabled: true,
        priority: 90,
        config: LOGGING_CONFIG,
      },
    },
    rules: [] as FixtureRule[],
  },
  plugin: {
    name: 'logging',
    version: '1.2.3',
    description: 'Structured delivery runtime',
    priority: 90,
    enabled: true,
    config: LOGGING_CONFIG,
    configHistory: {
      currentRevisionId: 'logging-cfg-3',
      totalRevisions: 3,
      lastUpdatedAt: '2026-03-29T10:30:00.000Z',
      maxRevisions: 25,
    },
    runtime: {
      processorRegistry: { builtIn: ['field-map'], custom: [] },
      sinkRegistry: { builtIn: ['buffered-http'], custom: [] },
      vendorProfileRegistry: { builtIn: ['datadog', 'otlp'], custom: [] },
      secretReferenceHealth: {},
      deliveryHealth: {
        overallHealth: 'healthy',
        pressure: 'nominal',
      },
      deliveryThresholds: {
        summary: {
          status: 'warning',
          activeAlerts: 2,
        },
      },
      simulator: { enabled: true },
      inspector: {
        enabled: true,
        bufferSize: 120,
        currentCount: 3,
        totalCaptured: 18,
        oldestSeq: 101,
        newestSeq: 103,
      } as FixtureBufferStats,
      spilloverOperations: {
        summary: {
          status: 'warning',
          totalDestinations: 2,
          backloggedDestinations: 1,
          totalSpooledItems: 8,
          totalSpooledBytes: 2048,
          guidance: ['Replay buffered traffic once downstream delivery recovers.'],
        },
        destinations: clone(BASE_SPILLOVER_DESTINATIONS),
      },
      channels: {
        default: {
          enabled: true,
          preset: 'service',
          schemaProfile: 'aetheros',
          level: 'info',
          privacy: {
            redaction: {
              profile: 'strict',
              template: 'strict',
              headers: ['authorization'],
              queryParams: [],
              bodyFields: ['password'],
            },
            masking: {
              enabled: true,
              template: 'pii',
              builtinPatterns: ['email'],
              customPatterns: [],
              maskFields: ['customerEmail'],
              replacement: '[MASKED]',
            },
          },
          enrichment: {
            profiles: ['geo'],
            processorTemplates: ['field-map'],
            staticFields: { region: 'us-east-1' },
          },
          processors: [{ type: 'field-map' }],
          sampling: {
            policy: {
              successRate: 1,
              errorRate: 1,
              slowRequests: { rate: 1, thresholdMs: 5000, level: 'warn' },
            },
            counters: {
              totalRequests: 20,
              sampledResponses: 18,
              droppedBySuccessRate: 1,
              droppedByErrorRate: 0,
              droppedBySlowRate: 1,
            },
          },
          local: { enabled: true, mode: 'shared-request-logger' },
          delivery: {
            template: 'standard',
            queue: { maxItems: 500, overflow: 'drop-newest' },
            batch: { maxItems: 100, flushIntervalMs: 1000 },
            retry: { maxAttempts: 3 },
            spillover: { enabled: true, maxItems: 200, maxBytes: 4096, directory: '.aetheros-spillover' },
          },
          remote: {
            summary: {
              overallHealth: 'healthy',
              pressure: 'nominal',
              totalDestinations: 3,
              degradedDestinations: 1,
            },
            http: {
              destinations: [
                {
                  id: 'primary-http',
                  url: 'https://logs.example.com/v1/input',
                  profile: 'datadog',
                  health: 'healthy',
                  queueSize: 2,
                  queueCapacity: 100,
                  sentEvents: 48,
                  droppedEvents: 1,
                },
              ],
            },
            otlp: {
              destinations: [
                {
                  id: 'primary-otlp',
                  url: 'https://otel.example.com/v1/logs',
                  protocol: 'http/json',
                  health: 'degraded',
                  queueSize: 4,
                  queueCapacity: 100,
                  sentEvents: 42,
                  droppedEvents: 2,
                },
              ],
            },
            sinks: [
              {
                id: 'buffered-sink',
                type: 'buffered-http',
                profile: 'durable',
                destinations: [
                  {
                    id: 'buffered-destination',
                    url: 'https://buffered.example.com/v1/input',
                    health: 'healthy',
                    queueSize: 1,
                    queueCapacity: 50,
                    sentEvents: 18,
                    droppedEvents: 0,
                  },
                ],
              },
            ],
          },
        },
        audit: {
          enabled: true,
          include: ['errors'],
          preset: 'compliance',
          schemaProfile: 'aetheros',
          level: 'warn',
          privacy: {
            redaction: {
              profile: 'strict',
              headers: ['authorization'],
              queryParams: [],
              bodyFields: ['password'],
            },
            masking: {
              enabled: false,
              builtinPatterns: [],
              customPatterns: [],
              maskFields: [],
              replacement: '[MASKED]',
            },
          },
          enrichment: {
            profiles: [],
            processorTemplates: [],
            staticFields: {},
          },
          processors: [],
          sampling: {
            policy: {
              successRate: 1,
              errorRate: 1,
              slowRequests: { rate: 1, thresholdMs: 5000, level: 'warn' },
            },
            counters: {
              totalRequests: 4,
              sampledResponses: 4,
              droppedBySuccessRate: 0,
              droppedByErrorRate: 0,
              droppedBySlowRate: 0,
            },
          },
          local: { enabled: false, mode: 'disabled' },
          delivery: {
            queue: { maxItems: 100 },
            batch: { maxItems: 25, flushIntervalMs: 1000 },
            retry: { maxAttempts: 3 },
            spillover: { enabled: false, maxItems: 0, maxBytes: 0, directory: '.aetheros-spillover' },
          },
          remote: {
            summary: {
              overallHealth: 'healthy',
              pressure: 'idle',
              totalDestinations: 0,
              degradedDestinations: 0,
            },
            http: { destinations: [] },
            otlp: { destinations: [] },
            sinks: [],
          },
        },
      },
    },
  },
  rules: clone(BASE_RULES),
  capabilities: getCapabilityCatalog(),
  recipes: {
    recipes: listBuiltInConfigRecipes(),
  },
  openApi: OPEN_API_DOCUMENT,
  metricsJson: {
    overallHealth: 'healthy',
    overallPressure: 'nominal',
    metrics: [
      { name: 'aetheros_delivery_queue_depth', value: 4, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_queue_utilization_pct', value: 4, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_spillover_depth', value: 8, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_spillover_utilization_pct', value: 16, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_sent_events_total', value: 48, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_dropped_events_total', value: 1, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_consecutive_failures', value: 0, labels: { channel: 'default', transport: 'http', destination: 'primary-http' } },
      { name: 'aetheros_delivery_channel_sent_events_total', value: 48, labels: { channel: 'default' } },
      { name: 'aetheros_delivery_channel_dropped_events_total', value: 1, labels: { channel: 'default' } },
      { name: 'aetheros_delivery_channel_queue_depth', value: 4, labels: { channel: 'default' } },
      { name: 'aetheros_delivery_channel_spillover_depth', value: 8, labels: { channel: 'default' } },
      { name: 'aetheros_delivery_health', value: 1, labels: { channel: 'default', transport: 'http', destination: 'primary-http', state: 'healthy' } },
      { name: 'aetheros_delivery_pressure', value: 1, labels: { channel: 'default', transport: 'http', destination: 'primary-http', level: 'nominal' } },
    ],
    recentTransitions: [
      {
        timestamp: '2026-03-29T10:25:00.000Z',
        channel: 'default',
        transport: 'http',
        destinationId: 'primary-http',
        from: 'degraded',
        to: 'healthy',
      },
    ],
  },
  metricsTransitions: {
    transitions: [
      {
        timestamp: '2026-03-29T10:25:00.000Z',
        channel: 'default',
        transport: 'http',
        destinationId: 'primary-http',
        from: 'degraded',
        to: 'healthy',
      },
    ],
  },
  alerts: {
    policy: {
      channels: {
        default: clone(DEFAULT_ALERT_THRESHOLDS),
        audit: clone(DEFAULT_ALERT_THRESHOLDS),
      },
      auditOverridesConfigured: false,
    },
    summary: {
      observed: true,
      status: 'warning',
      activeAlerts: 2,
      warningAlerts: 2,
      criticalAlerts: 0,
      noisy: false,
      noisyTransitions: 0,
      guidance: ['Review queue depth before enabling more outputs.'],
    },
    channels: {
      default: {
        observed: true,
        status: 'warning',
        activeAlerts: 2,
        warningAlerts: 2,
        criticalAlerts: 0,
        guidance: ['Review queue depth before enabling more outputs.'],
        alerts: clone(BASE_ACTIVE_ALERTS),
      },
      audit: {
        observed: false,
        status: 'healthy',
        activeAlerts: 0,
        warningAlerts: 0,
        criticalAlerts: 0,
        guidance: [] as string[],
        alerts: [] as MetricsAlertsResponse['alerts'],
      },
    },
    alerts: clone(BASE_ACTIVE_ALERTS),
    recommendations: [
      {
        name: 'Queue depth warning',
        description: 'Alert when queue depth grows faster than delivery throughput.',
        severity: 'warning',
        promqlExample: 'aetheros_delivery_queue_depth > 0',
      },
    ],
  },
  configHistory: {
    currentRevisionId: 'logging-cfg-3',
    totalRevisions: 3,
    maxRevisions: 25,
    revisions: clone(BASE_CONFIG_HISTORY_REVISIONS),
  },
  recentEvents: {
    ok: true,
    events: [
      {
        seq: 103,
        capturedAt: '2026-03-29T10:27:00.000Z',
        channel: 'default',
        eventType: 'http.response',
        level: 'info',
        method: 'POST',
        path: '/checkout',
        statusCode: 200,
        durationMs: 32,
        event: { message: 'checkout completed', tenant: 'acme' },
      },
      {
        seq: 102,
        capturedAt: '2026-03-29T10:26:00.000Z',
        channel: 'default',
        eventType: 'http.error',
        level: 'error',
        method: 'POST',
        path: '/checkout',
        statusCode: 502,
        durationMs: 48,
        event: { message: 'upstream timeout', tenant: 'acme' },
      },
      {
        seq: 101,
        capturedAt: '2026-03-29T10:25:00.000Z',
        channel: 'audit',
        eventType: 'http.request',
        level: 'info',
        method: 'GET',
        path: '/health',
        statusCode: 200,
        durationMs: 4,
        event: { message: 'health request' },
      },
    ],
    stats: {
      enabled: true,
      bufferSize: 120,
      currentCount: 3,
      totalCaptured: 18,
      oldestSeq: 101,
      newestSeq: 103,
    } as FixtureBufferStats,
  },
  auditEntries: {
    entries: [
      {
        timestamp: '2026-04-11T10:12:00.000Z',
        actor: 'ops-primary',
        action: 'updateConfig',
        before: { proxy: { timeout: 30000 } },
        after: { proxy: { timeout: 5000 } },
        sourceIp: '203.0.113.10',
        hmac: 'audit-hmac-1',
      },
      {
        timestamp: '2026-04-11T10:10:00.000Z',
        actor: 'ops-primary',
        action: 'muteMetricAlert:queue-depth',
        before: { muted: false },
        after: { muted: true },
        sourceIp: '203.0.113.11',
        hmac: 'audit-hmac-2',
      },
      {
        timestamp: '2026-04-11T09:55:00.000Z',
        actor: 'ops-secondary',
        action: 'applyRecipe:compliance-audit',
        before: { recipes: [] },
        after: { recipes: ['compliance-audit'] },
        sourceIp: '203.0.113.12',
        hmac: 'audit-hmac-3',
      },
    ],
    page: {
      limit: 100,
      returned: 3,
      totalMatched: 3,
      hasMore: false,
      nextUntil: null,
    },
  },
  adminKeys: {
    keys: clone(BASE_ADMIN_KEYS),
  },
  hubAvailable: false,
  hubInstances: {
    instances: [
      {
        instanceId: 'instance-use1',
        instanceName: 'Edge us-east-1',
        adminUrl: 'https://hub-use1.example.internal:9090',
        version: '1.5.0',
        startedAt: '2026-04-12T08:48:00.000Z',
        lastHeartbeatAt: '2026-04-12T11:59:00.000Z',
        heartbeatIntervalMs: 5000,
        expiresAt: '2026-04-12T12:05:00.000Z',
        configVersion: 'cfg-2026-04-12-01',
        health: {
          ok: true,
          status: 'ok',
          uptime: 11520000,
          plugins: 1,
          upstreamReachable: true,
          checkedAt: '2026-04-12T11:59:30.000Z',
        },
      },
      {
        instanceId: 'instance-west-2',
        instanceName: '',
        adminUrl: 'https://hub-west-2.example.internal:9090',
        version: '1.4.8',
        startedAt: '2026-04-12T10:00:00.000Z',
        lastHeartbeatAt: '2026-04-12T11:58:00.000Z',
        heartbeatIntervalMs: 5000,
        expiresAt: '2026-04-12T12:03:00.000Z',
        configVersion: null,
        health: {
          ok: false,
          status: 'unavailable',
          uptime: null,
          plugins: null,
          upstreamReachable: null,
          checkedAt: '2026-04-12T11:59:10.000Z',
          error: 'Connection refused',
        },
      },
    ],
  },
};

type FixtureResponses = DeepWiden<typeof BASE_FIXTURE_RESPONSES>;
type MockFetchOverride = (
  requestUrl: URL,
  method: string,
  init?: RequestInit,
) => Response | Promise<Response> | null | undefined;

function buildAggregateEventsResponse(fixtures: FixtureResponses, requestUrl: URL) {
  const topPaths = Number.parseInt(requestUrl.searchParams.get('topPaths') ?? '5', 10);
  const matchedEvents = fixtures.recentEvents.events.filter((event) => matchesAggregateEvent(event, requestUrl));

  return {
    ok: true,
    summary: summarizeAggregateEvents(matchedEvents, Number.isFinite(topPaths) ? topPaths : 5),
    stats: clone(fixtures.recentEvents.stats),
  };
}

function buildAuditEntriesResponse(fixtures: FixtureResponses, requestUrl: URL) {
  const actor = requestUrl.searchParams.get('actor');
  const action = requestUrl.searchParams.get('action');
  const since = requestUrl.searchParams.get('since');
  const until = requestUrl.searchParams.get('until');
  const limit = Number.parseInt(requestUrl.searchParams.get('limit') ?? `${fixtures.auditEntries.page.limit}`, 10);
  const resolvedLimit = Number.isSafeInteger(limit) && limit > 0 ? limit : fixtures.auditEntries.page.limit;
  const sinceMs = since ? Date.parse(since) : undefined;
  const untilMs = until ? Date.parse(until) : undefined;
  const matchingEntries = fixtures.auditEntries.entries.filter((entry) => {
    const timestampMs = Date.parse(entry.timestamp);

    if (actor && entry.actor !== actor) {
      return false;
    }

    if (action && !entry.action.startsWith(action)) {
      return false;
    }

    if (sinceMs !== undefined && !Number.isNaN(sinceMs) && timestampMs < sinceMs) {
      return false;
    }

    if (untilMs !== undefined && !Number.isNaN(untilMs) && timestampMs >= untilMs) {
      return false;
    }

    return true;
  }).sort((left, right) => Date.parse(right.timestamp) - Date.parse(left.timestamp));
  const entries = matchingEntries.slice(0, resolvedLimit);

  return {
    entries,
    page: {
      limit: resolvedLimit,
      returned: entries.length,
      totalMatched: matchingEntries.length,
      hasMore: matchingEntries.length > resolvedLimit,
      nextUntil: matchingEntries.length > resolvedLimit && entries.length > 0
        ? entries.at(-1)?.timestamp ?? null
        : null,
    },
  };
}

function matchesAggregateEvent(
  event: FixtureResponses['recentEvents']['events'][number],
  requestUrl: URL,
): boolean {
  const channel = requestUrl.searchParams.get('channel');
  if (channel && event.channel !== channel) {
    return false;
  }

  const eventType = requestUrl.searchParams.get('eventType');
  if (eventType && event.eventType !== eventType) {
    return false;
  }

  const level = requestUrl.searchParams.get('level');
  if (level && event.level !== level) {
    return false;
  }

  const method = requestUrl.searchParams.get('method');
  if (method && event.method.toUpperCase() !== method.toUpperCase()) {
    return false;
  }

  const pathValue = requestUrl.searchParams.get('path');
  if (pathValue && !event.path.includes(pathValue)) {
    return false;
  }

  const search = requestUrl.searchParams.get('search');
  if (search && !matchesAggregateSearch(event, search)) {
    return false;
  }

  const statusMin = Number.parseInt(requestUrl.searchParams.get('statusMin') ?? '', 10);
  if (Number.isFinite(statusMin) && (event.statusCode == null || event.statusCode < statusMin)) {
    return false;
  }

  const statusMax = Number.parseInt(requestUrl.searchParams.get('statusMax') ?? '', 10);
  if (Number.isFinite(statusMax) && (event.statusCode == null || event.statusCode > statusMax)) {
    return false;
  }

  const since = Number.parseInt(requestUrl.searchParams.get('since') ?? '', 10);
  if (Number.isFinite(since) && event.seq <= since) {
    return false;
  }

  return true;
}

function matchesAggregateSearch(
  event: FixtureResponses['recentEvents']['events'][number],
  search: string,
): boolean {
  const tokens = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) {
    return true;
  }

  const haystack = [
    event.channel,
    event.eventType,
    event.level,
    event.method,
    event.path,
    event.statusCode == null ? '' : String(event.statusCode),
    event.durationMs == null ? '' : String(event.durationMs),
    safeAggregateStringify(event.event),
  ].join(' ').toLowerCase();

  return tokens.every((token) => haystack.includes(token));
}

function safeAggregateStringify(value: unknown): string {
  try {
    return JSON.stringify(value) ?? '';
  } catch {
    return String(value ?? '');
  }
}

function summarizeAggregateEvents(
  events: FixtureResponses['recentEvents']['events'],
  topPathsLimit: number,
) {
  const channels = new Map<string, number>();
  const eventTypes = new Map<string, number>();
  const levels = new Map<string, number>();
  const methods = new Map<string, number>();
  const statusClasses = new Map<string, number>();
  const outcomes = new Map<string, number>();
  const pathStats = new Map<string, { count: number; errorCount: number; durations: number[] }>();
  const durations: number[] = [];

  for (const event of events) {
    incrementAggregateBucket(channels, event.channel);
    incrementAggregateBucket(eventTypes, event.eventType);
    incrementAggregateBucket(levels, event.level);
    incrementAggregateBucket(methods, event.method.toUpperCase());
    incrementAggregateBucket(statusClasses, getAggregateStatusClass(event));
    incrementAggregateBucket(outcomes, getAggregateOutcome(event));

    if (event.durationMs != null) {
      durations.push(event.durationMs);
    }

    const currentPath = pathStats.get(event.path) ?? { count: 0, errorCount: 0, durations: [] };
    currentPath.count += 1;
    if (isAggregateFailure(event)) {
      currentPath.errorCount += 1;
    }
    if (event.durationMs != null) {
      currentPath.durations.push(event.durationMs);
    }
    pathStats.set(event.path, currentPath);
  }

  const normalizedTopPathsLimit = Math.max(1, Math.min(20, Math.floor(topPathsLimit)));

  return {
    totalMatches: events.length,
    channels: sortAggregateBuckets(channels),
    eventTypes: sortAggregateBuckets(eventTypes),
    levels: sortAggregateBuckets(levels),
    methods: sortAggregateBuckets(methods),
    statusClasses: sortAggregateBuckets(statusClasses),
    outcomes: sortAggregateBuckets(outcomes),
    topPaths: Array.from(pathStats.entries())
      .map(([path, stats]) => ({
        path,
        count: stats.count,
        errorCount: stats.errorCount,
        ...summarizeAggregateDurations(stats.durations),
      }))
      .sort((left, right) => (
        right.count - left.count
        || right.errorCount - left.errorCount
        || (right.maxMs ?? 0) - (left.maxMs ?? 0)
        || left.path.localeCompare(right.path)
      ))
      .slice(0, normalizedTopPathsLimit),
    duration: summarizeAggregateDurations(durations),
  };
}

function incrementAggregateBucket(map: Map<string, number>, key: string): void {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function sortAggregateBuckets(map: Map<string, number>) {
  return Array.from(map.entries())
    .map(([key, count]) => ({ key, count }))
    .sort((left, right) => right.count - left.count || left.key.localeCompare(right.key));
}

function summarizeAggregateDurations(values: number[]) {
  if (values.length === 0) {
    return { avgMs: null, p95Ms: null, maxMs: null };
  }

  const sorted = [...values].sort((left, right) => left - right);
  const avg = sorted.reduce((sum, value) => sum + value, 0) / sorted.length;
  const p95Index = Math.max(0, Math.ceil(sorted.length * 0.95) - 1);

  return {
    avgMs: roundAggregateMetric(avg),
    p95Ms: roundAggregateMetric(sorted[p95Index]),
    maxMs: roundAggregateMetric(sorted[sorted.length - 1]),
  };
}

function roundAggregateMetric(value: number): number {
  return Math.round(value * 10) / 10;
}

function getAggregateStatusClass(event: FixtureResponses['recentEvents']['events'][number]): string {
  if (event.statusCode == null) {
    return 'n/a';
  }

  return `${Math.floor(event.statusCode / 100)}xx`;
}

function getAggregateOutcome(event: FixtureResponses['recentEvents']['events'][number]): string {
  if (event.eventType === 'http.request') {
    return 'received';
  }

  if (event.statusCode != null) {
    return event.statusCode >= 400 ? 'failure' : 'success';
  }

  return isAggregateFailure(event) ? 'failure' : 'other';
}

function isAggregateFailure(event: FixtureResponses['recentEvents']['events'][number]): boolean {
  return event.eventType === 'http.error'
    || event.level === 'error'
    || (event.statusCode != null && event.statusCode >= 400);
}

export class MockEventSource {
  static instances: MockEventSource[] = [];

  readonly listeners = new Map<string, Set<(event: MessageEvent) => void>>();
  readonly url: string;
  closed = false;

  constructor(url: string | URL) {
    this.url = String(url);
    MockEventSource.instances.push(this);
  }

  addEventListener(type: string, listener: (event: MessageEvent) => void): void {
    const set = this.listeners.get(type) ?? new Set<(event: MessageEvent) => void>();
    set.add(listener);
    this.listeners.set(type, set);
  }

  removeEventListener(type: string, listener: (event: MessageEvent) => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  close(): void {
    this.closed = true;
  }

  emit(type: string, payload: unknown): void {
    const event = new MessageEvent(type, {
      data: JSON.stringify(payload),
    });
    this.listeners.get(type)?.forEach((listener) => listener(event));
  }
}

export function createOperatorUiFixtures(): FixtureResponses {
  return clone(BASE_FIXTURE_RESPONSES);
}

export function createFirstRunOperatorUiFixtures(): FixtureResponses {
  const fixtures = createOperatorUiFixtures();
  const configOutputs = (fixtures.config.plugins.logging.config.outputs ??= {});
  const pluginOutputs = (fixtures.plugin.config.outputs ??= {});

  configOutputs.http = [];
  configOutputs.otlp = [];
  configOutputs.sinks = [];

  pluginOutputs.http = [];
  pluginOutputs.otlp = [];
  pluginOutputs.sinks = [];

  fixtures.plugin.runtime.deliveryHealth = {
    overallHealth: 'unconfigured',
    pressure: 'idle',
  };

  fixtures.plugin.runtime.channels.default.remote.summary = {
    overallHealth: 'unconfigured',
    pressure: 'idle',
    totalDestinations: 0,
    degradedDestinations: 0,
  };
  fixtures.plugin.runtime.channels.default.remote.http.destinations = [];
  fixtures.plugin.runtime.channels.default.remote.otlp.destinations = [];
  fixtures.plugin.runtime.channels.default.remote.sinks = [];

  fixtures.plugin.runtime.channels.audit.remote.summary = {
    overallHealth: 'unconfigured',
    pressure: 'idle',
    totalDestinations: 0,
    degradedDestinations: 0,
  };
  fixtures.plugin.runtime.channels.audit.remote.http.destinations = [];
  fixtures.plugin.runtime.channels.audit.remote.otlp.destinations = [];
  fixtures.plugin.runtime.channels.audit.remote.sinks = [];

  fixtures.plugin.runtime.spilloverOperations.summary = {
    status: 'unconfigured',
    totalDestinations: 0,
    backloggedDestinations: 0,
    totalSpooledItems: 0,
    totalSpooledBytes: 0,
    guidance: ['Local-only mode is active. Add a remote destination when you are ready to ship logs out of process.'],
  };
  fixtures.plugin.runtime.spilloverOperations.destinations = [];

  fixtures.metricsJson.overallHealth = 'unconfigured';
  fixtures.metricsJson.overallPressure = 'idle';
  fixtures.metricsJson.metrics = [];
  fixtures.metricsJson.recentTransitions = [];
  fixtures.metricsTransitions.transitions = [];

  fixtures.alerts.summary = {
    observed: false,
    status: 'healthy',
    activeAlerts: 0,
    warningAlerts: 0,
    criticalAlerts: 0,
    noisy: false,
    noisyTransitions: 0,
    guidance: ['Aetheros is running locally and waiting for you to choose a remote destination.'],
  };
  fixtures.alerts.channels.default = {
    observed: false,
    status: 'healthy',
    activeAlerts: 0,
    warningAlerts: 0,
    criticalAlerts: 0,
    guidance: [],
    alerts: [],
  };
  fixtures.alerts.channels.audit = {
    observed: false,
    status: 'healthy',
    activeAlerts: 0,
    warningAlerts: 0,
    criticalAlerts: 0,
    guidance: [],
    alerts: [],
  };
  fixtures.alerts.alerts = [];
  fixtures.alerts.recommendations = [];

  return fixtures;
}

export function createFirstRunNoTrafficOperatorUiFixtures(): FixtureResponses {
  const fixtures = createFirstRunOperatorUiFixtures();

  fixtures.recentEvents.events = [];
  fixtures.recentEvents.stats = {
    ...fixtures.recentEvents.stats,
    currentCount: 0,
    totalCaptured: 0,
    oldestSeq: null,
    newestSeq: null,
  };
  fixtures.plugin.runtime.inspector = {
    ...fixtures.plugin.runtime.inspector,
    currentCount: 0,
    totalCaptured: 0,
    oldestSeq: null,
    newestSeq: null,
  };
  fixtures.health.upstreamReachable = null;

  return fixtures;
}

function appendConfigHistoryRevision(
  fixtures: FixtureResponses,
  nextConfig: LoggingConfig,
  options: {
    actor?: string;
    changeSummary?: string;
    source?: string;
    rollbackTargetId?: string | null;
    createdAt?: string;
  } = {},
) {
  const createdAt = options.createdAt ?? '2026-03-29T11:00:00.000Z';
  const previousRevisionId = fixtures.configHistory.revisions[0]?.id ?? null;
  const nextRevisionId = `logging-cfg-${fixtures.configHistory.totalRevisions + 1}`;

  fixtures.config.plugins.logging.config = clone(nextConfig);
  fixtures.plugin.config = clone(nextConfig);
  fixtures.configHistory.currentRevisionId = nextRevisionId;
  fixtures.configHistory.totalRevisions += 1;
  fixtures.plugin.configHistory.currentRevisionId = nextRevisionId;
  fixtures.plugin.configHistory.totalRevisions = fixtures.configHistory.totalRevisions;
  fixtures.plugin.configHistory.lastUpdatedAt = createdAt;
  fixtures.configHistory.revisions.unshift({
    id: nextRevisionId,
    sequence: fixtures.configHistory.totalRevisions,
    createdAt,
    source: options.source ?? 'operator-ui',
    actor: options.actor ?? 'operator-ui',
    changeSummary: options.changeSummary ?? 'Updated logging config',
    baseRevisionId: previousRevisionId,
    rollbackTargetId: options.rollbackTargetId ?? null,
    isCurrent: true,
    diffSummary: { total: 2, added: 1, removed: 0, changed: 1 },
    samplePaths: ['outputs.http[0]'],
  });
  fixtures.configHistory.revisions = fixtures.configHistory.revisions.map((revision, index) => ({
    ...revision,
    isCurrent: index === 0,
  }));

  return clone(fixtures.configHistory.revisions[0]);
}

function syncRulesFixture(fixtures: FixtureResponses): void {
  fixtures.config.rules = clone(fixtures.rules);
}

function buildPluginList(fixtures: FixtureResponses) {
  const seen = new Set<string>();
  const plugins = [];

  if (fixtures.plugin?.name) {
    seen.add(fixtures.plugin.name);
    plugins.push({
      name: fixtures.plugin.name,
      version: fixtures.plugin.version,
      description: fixtures.plugin.description,
      priority: fixtures.plugin.priority,
      enabled: fixtures.plugin.enabled,
    });
  }

  Object.entries(fixtures.config.plugins ?? {}).forEach(([name, entry]) => {
    if (seen.has(name)) {
      return;
    }

    plugins.push({
      name,
      version: '1.0.0',
      description: `${name} plugin`,
      priority: entry.priority ?? 0,
      enabled: entry.enabled !== false,
    });
  });

  return plugins;
}

function buildNextAdminKeyId(fixtures: FixtureResponses): string {
  return `managed-key-${fixtures.adminKeys.keys.length + 1}`;
}

function normalizeAdminKeyScopes(value: unknown): string[] {
  if (!Array.isArray(value)) {
    return [];
  }

  return Array.from(new Set(
    value
      .filter((scope): scope is string => typeof scope === 'string')
      .map((scope) => scope.trim())
      .filter((scope) => scope.length > 0),
  ));
}

function createFixtureAdminKey(
  fixtures: FixtureResponses,
  body: {
    name?: unknown;
    role?: unknown;
    scopes?: unknown;
    expiresAt?: unknown;
  },
) {
  const createdAt = new Date(Date.now()).toISOString();
  const key = {
    id: buildNextAdminKeyId(fixtures),
    name: typeof body.name === 'string' && body.name.trim() ? body.name.trim() : 'unnamed-key',
    role: body.role === 'viewer' ? 'viewer' : 'admin',
    scopes: normalizeAdminKeyScopes(body.scopes),
    createdAt,
    lastUsedAt: null,
    expiresAt: typeof body.expiresAt === 'string' && body.expiresAt.trim() ? body.expiresAt : null,
    revokedAt: null,
  };

  fixtures.adminKeys.keys = [key, ...fixtures.adminKeys.keys];
  return key;
}

export function installOperatorUiMocks(
  fixtures: FixtureResponses = createOperatorUiFixtures(),
  overrideResponse?: MockFetchOverride,
): void {
  MockEventSource.instances.length = 0;

  vi.stubGlobal('EventSource', MockEventSource as unknown as typeof EventSource);
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const requestUrl = new URL(String(input), 'http://localhost');
    const method = init?.method ?? 'GET';
    const override = overrideResponse ? await overrideResponse(requestUrl, method, init) : null;

    if (override) {
      return override;
    }

    if (requestUrl.pathname === '/sse' && method === 'GET') {
      const encoder = new TextEncoder();
      return new Response(new ReadableStream({
        start(controller) {
          controller.enqueue(encoder.encode('retry: 1000\n'));
          controller.enqueue(encoder.encode('event: ready\n'));
          controller.enqueue(encoder.encode('data: {"retryMs":1000}\n\n'));
        },
      }), {
        headers: {
          'content-type': 'text/event-stream',
        },
      });
    }

    if (requestUrl.pathname === '/health' && method === 'GET') {
      return jsonResponse(fixtures.health);
    }
    if (requestUrl.pathname === '/config' && method === 'GET') {
      return jsonResponse(fixtures.config);
    }
    if (requestUrl.pathname === '/config' && method === 'PUT') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            proxy?: {
              timeout?: number;
            };
          }
        : {};
      const nextTimeout = body.proxy?.timeout;
      if (!Number.isInteger(nextTimeout) || (nextTimeout as number) < 0) {
        return new Response(JSON.stringify({
          error: 'proxy.timeout must be a non-negative integer',
        }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      fixtures.config.proxy.timeout = nextTimeout as number;
      return jsonResponse({
        ok: true,
        config: {
          proxy: {
            timeout: fixtures.config.proxy.timeout,
          },
        },
      });
    }
    if (requestUrl.pathname === '/config/validate' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as { scope?: 'bootstrap' | 'logging'; config?: Record<string, unknown> }
        : {};
      const scope = body.scope === 'bootstrap' ? 'bootstrap' : 'logging';
      const config = body.config && typeof body.config === 'object' && !Array.isArray(body.config)
        ? body.config
        : {};
      return jsonResponse(getConfigDiagnostics(scope, config));
    }
    if (requestUrl.pathname === '/config/import' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as { format?: string; content?: string }
        : {};

      return jsonResponse({
        format: body.format ?? 'otel',
        summary: `Translated ${body.format ?? 'config'} import into a Aetheros logging draft.`,
        warnings: body.format === 'fluentbit'
          ? ['Fluent Bit import kept only the supported output fields in the preview.']
          : [],
        config: {
          ...clone(fixtures.plugin.config),
          service: {
            name: `imported-${body.format ?? 'config'}`,
          },
        },
      });
    }
    if (requestUrl.pathname.startsWith('/config/export/') && method === 'GET') {
      const format = requestUrl.pathname.split('/').at(-1) ?? 'otel';

      if (format === 'json') {
        return jsonResponse({
          format,
          warnings: [],
          fileName: 'aetheros-logging-config.json',
          mediaType: 'application/json;charset=utf-8',
          content: JSON.stringify(fixtures.plugin.config, null, 2),
        });
      }

      if (format === 'yaml') {
        return jsonResponse({
          format,
          warnings: [],
          fileName: 'aetheros-logging-config.yaml',
          mediaType: 'text/yaml;charset=utf-8',
          content: `preset: ${fixtures.plugin.config.preset}\nlevel: ${fixtures.plugin.config.level}\n`,
        });
      }

      return jsonResponse({
        format: 'otel',
        warnings: ['Generic HTTP outputs were skipped in this export preview.'],
        fileName: 'aetheros-otel-exporters.yaml',
        mediaType: 'text/yaml;charset=utf-8',
        content: [
          'exporters:',
          '  datadog/primary-http:',
          '    api:',
          '      key: ${env:DD_API_KEY}',
          'service:',
          '  pipelines:',
          '    logs:',
          '      exporters: [datadog/primary-http]',
        ].join('\n'),
      });
    }
    if (requestUrl.pathname === '/recipes' && method === 'GET') {
      return jsonResponse(fixtures.recipes);
    }
    if (requestUrl.pathname === '/api-docs/json' && method === 'GET') {
      return jsonResponse(fixtures.openApi);
    }
    if (requestUrl.pathname === '/plugins' && method === 'GET') {
      return jsonResponse(buildPluginList(fixtures));
    }
    if (requestUrl.pathname === '/plugins/logging' && method === 'GET') {
      return jsonResponse(fixtures.plugin);
    }
    if ((requestUrl.pathname === '/plugins/logging/enable' || requestUrl.pathname === '/plugins/logging/disable') && method === 'POST') {
      const enabled = requestUrl.pathname.endsWith('/enable');
      fixtures.plugin.enabled = enabled;
      fixtures.config.plugins.logging.enabled = enabled;

      if (fixtures.plugin.runtime?.deliveryHealth) {
        fixtures.plugin.runtime.deliveryHealth = {
          ...fixtures.plugin.runtime.deliveryHealth,
          overallHealth: enabled && fixtures.plugin.runtime.deliveryHealth.overallHealth === 'disabled'
            ? 'healthy'
            : enabled
              ? fixtures.plugin.runtime.deliveryHealth.overallHealth
              : 'disabled',
          pressure: enabled ? fixtures.plugin.runtime.deliveryHealth.pressure : 'idle',
        };
      }

      return jsonResponse({
        ok: true,
        name: 'logging',
        enabled,
      });
    }
    if (requestUrl.pathname.startsWith('/plugins/logging/runtime/actions/') && method === 'POST') {
      const action = decodeURIComponent(requestUrl.pathname.split('/').at(-1) ?? '');
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            channel?: string;
            transport?: string;
            sinkId?: string;
            destinationId?: string;
            confirmPurge?: boolean;
            confirmAll?: boolean;
          }
        : {};
      const channel = body.channel ?? 'default';

      if (channel !== 'default' && channel !== 'audit') {
        return new Response(JSON.stringify({ error: 'Logging runtime controls require channel "default" or "audit"' }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (body.transport !== undefined && body.transport !== 'http' && body.transport !== 'otlp') {
        return new Response(JSON.stringify({ error: 'Logging runtime controls require transport "http" or "otlp" when provided' }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (!body.transport && !body.sinkId) {
        return new Response(JSON.stringify({ error: 'Logging runtime controls require either transport or sinkId' }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (action === 'purge' && !body.destinationId && !body.confirmAll) {
        return new Response(JSON.stringify({ error: 'Spillover purge across multiple destinations requires confirmAll=true or a specific destinationId.' }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (action === 'purge' && !body.confirmPurge) {
        return new Response(JSON.stringify({ error: 'Spillover purge is destructive. Re-run the action with confirmPurge=true after reviewing the targeted backlog.' }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      return jsonResponse({
        ok: true,
        action,
        channel,
        transport: body.transport,
        sinkId: body.sinkId,
        destinationId: body.destinationId,
        result: {
          action,
          destinations: [
            {
              id: body.destinationId ?? body.sinkId ?? body.transport ?? 'all',
              action,
              ok: true,
              changed: true,
              message: `${action} completed`,
              runtime: {},
            },
          ],
        },
        runtime: clone(fixtures.plugin.runtime),
      });
    }
    if (requestUrl.pathname === '/rules' && method === 'GET') {
      return jsonResponse(fixtures.rules);
    }
    if (requestUrl.pathname === '/rules' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            id?: string;
            plugin?: string;
            enabled?: boolean;
            match?: Record<string, unknown>;
            config?: Record<string, unknown>;
            delivery?: Record<string, unknown>;
          }
        : {};
      const createdRule = {
        id: body.id ?? `rule-${fixtures.rules.length + 1}`,
        plugin: body.plugin ?? 'logging',
        enabled: body.enabled ?? true,
        match: body.match ?? {},
        config: body.config ?? {},
        delivery: body.delivery ?? {},
        stats: {
          totalMatches: 0,
          lastMatchAt: '2026-03-29T11:05:00.000Z',
        },
        deliverySummary: {
          outputs: [],
        },
      };

      fixtures.rules = [createdRule, ...fixtures.rules];
      syncRulesFixture(fixtures);
      return jsonResponse(createdRule, 201);
    }
    if (requestUrl.pathname === '/rules/test' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            delivery?: {
              outputs?: string[];
            };
            match?: Record<string, unknown>;
          }
        : {};

      return jsonResponse({
        matchedEvents: clone(fixtures.recentEvents.events),
        totalTested: fixtures.recentEvents.events.length,
        deliverySummary: {
          outputs: Array.isArray(body.delivery?.outputs)
            ? body.delivery.outputs.map((destinationId) => ({ destinationId }))
            : [],
        },
        outputMatches: Array.isArray(body.delivery?.outputs)
          ? body.delivery.outputs.map((destinationId) => ({
              destinationId,
              matched: true,
            }))
          : [],
        requestMatch: body.match ?? {},
      });
    }
    if (requestUrl.pathname.startsWith('/rules/') && method === 'PUT') {
      const id = decodeURIComponent(requestUrl.pathname.split('/').at(-1) ?? '');
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            plugin?: string;
            enabled?: boolean;
            match?: Record<string, unknown>;
            config?: Record<string, unknown>;
            delivery?: Record<string, unknown>;
          }
        : {};
      const index = fixtures.rules.findIndex((rule) => rule.id === id);

      if (index === -1) {
        return new Response(JSON.stringify({ error: `Rule "${id}" not found` }), {
          status: 404,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      fixtures.rules[index] = {
        ...fixtures.rules[index],
        plugin: body.plugin ?? fixtures.rules[index].plugin,
        enabled: body.enabled ?? fixtures.rules[index].enabled,
        match: body.match ?? fixtures.rules[index].match,
        config: body.config ?? fixtures.rules[index].config,
        delivery: body.delivery ?? fixtures.rules[index].delivery,
      };
      syncRulesFixture(fixtures);
      return jsonResponse(fixtures.rules[index]);
    }
    if (requestUrl.pathname.startsWith('/rules/') && method === 'DELETE') {
      const id = decodeURIComponent(requestUrl.pathname.split('/').at(-1) ?? '');
      fixtures.rules = fixtures.rules.filter((rule) => rule.id !== id);
      syncRulesFixture(fixtures);
      return jsonResponse({
        ok: true,
        id,
      });
    }
    if (requestUrl.pathname === '/capabilities' && method === 'GET') {
      return jsonResponse(fixtures.capabilities);
    }
    if (requestUrl.pathname === '/metrics/json' && method === 'GET') {
      return jsonResponse(fixtures.metricsJson);
    }
    if (requestUrl.pathname === '/metrics/transitions' && method === 'GET') {
      const since = requestUrl.searchParams.get('since');
      return jsonResponse({
        transitions: fixtures.metricsTransitions.transitions.filter((transition) => (
          since == null || transition.timestamp >= since
        )),
      });
    }
    if (requestUrl.pathname === '/metrics/alerts' && method === 'GET') {
      return jsonResponse(fixtures.alerts);
    }
    if (requestUrl.pathname === '/plugins/logging/config/history' && method === 'GET') {
      return jsonResponse(fixtures.configHistory);
    }
    if (requestUrl.pathname === '/plugins/logging/config/history/apply' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            actor?: string;
            changeSummary?: string;
            config?: LoggingConfig;
          }
        : {};
      const nextConfig = clone((body.config ?? fixtures.plugin.config) as LoggingConfig);
      const revision = appendConfigHistoryRevision(fixtures, nextConfig, {
        actor: body.actor,
        changeSummary: body.changeSummary,
      });

      return jsonResponse({
        ok: true,
        name: 'logging',
        config: nextConfig,
        revision,
        configHistory: {
          currentRevisionId: fixtures.configHistory.currentRevisionId,
          totalRevisions: fixtures.configHistory.totalRevisions,
          lastUpdatedAt: fixtures.plugin.configHistory.lastUpdatedAt,
          maxRevisions: fixtures.configHistory.maxRevisions,
        },
      });
    }
    if (requestUrl.pathname === '/plugins/logging/config/history/diff' && method === 'GET') {
      const fromId = requestUrl.searchParams.get('from');
      const toId = requestUrl.searchParams.get('to');
      const from = fixtures.configHistory.revisions.find((revision) => revision.id === fromId) ?? fixtures.configHistory.revisions.at(1) ?? fixtures.configHistory.revisions[0];
      const to = fixtures.configHistory.revisions.find((revision) => revision.id === toId) ?? fixtures.configHistory.revisions[0];

      return jsonResponse({
        from: clone(from),
        to: clone(to),
        summary: clone(to.diffSummary),
        entries: [
          {
            path: 'outputs.http[0]',
            kind: 'changed',
            before: 'primary-http',
            after: 'primary-http',
          },
        ],
        truncated: false,
        beforeConfig: clone(fixtures.plugin.config),
        afterConfig: clone(fixtures.plugin.config),
      });
    }
    if (requestUrl.pathname.startsWith('/plugins/logging/config/history/') && requestUrl.pathname.endsWith('/rollback') && method === 'POST') {
      const revisionId = decodeURIComponent(requestUrl.pathname.split('/').at(-2) ?? '');
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as { actor?: string; changeSummary?: string }
        : {};
      const revision = appendConfigHistoryRevision(fixtures, fixtures.plugin.config as LoggingConfig, {
        actor: body.actor,
        changeSummary: body.changeSummary ?? `Rolled back to ${revisionId}`,
        source: 'rollback',
        rollbackTargetId: revisionId,
        createdAt: '2026-03-29T11:10:00.000Z',
      });

      return jsonResponse({
        ok: true,
        name: 'logging',
        config: clone(fixtures.plugin.config),
        revision,
        configHistory: {
          currentRevisionId: fixtures.configHistory.currentRevisionId,
          totalRevisions: fixtures.configHistory.totalRevisions,
          lastUpdatedAt: fixtures.plugin.configHistory.lastUpdatedAt,
          maxRevisions: fixtures.configHistory.maxRevisions,
        },
      });
    }
    if (requestUrl.pathname.startsWith('/plugins/logging/config/history/') && method === 'GET') {
      const revisionId = decodeURIComponent(requestUrl.pathname.split('/').at(-1) ?? '');
      const revision = fixtures.configHistory.revisions.find((entry) => entry.id === revisionId) ?? fixtures.configHistory.revisions[0];

      return jsonResponse({
        revision: clone(revision),
        config: clone(fixtures.plugin.config),
        redacted: true,
      });
    }
    if (requestUrl.pathname === '/events/recent' && method === 'GET') {
      const requestedLimit = Number.parseInt(requestUrl.searchParams.get('limit') ?? '', 10);
      const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
        ? requestedLimit
        : fixtures.recentEvents.events.length;

      return jsonResponse({
        ...fixtures.recentEvents,
        events: fixtures.recentEvents.events.slice(0, limit),
      });
    }
    if (requestUrl.pathname === '/events/aggregate' && method === 'GET') {
      return jsonResponse(buildAggregateEventsResponse(fixtures, requestUrl));
    }
    if (requestUrl.pathname === '/audit' && method === 'GET') {
      return jsonResponse(buildAuditEntriesResponse(fixtures, requestUrl));
    }
    if (requestUrl.pathname === '/admin/keys' && method === 'GET') {
      return jsonResponse(fixtures.adminKeys);
    }
    if (requestUrl.pathname === '/hub/instances' && method === 'GET') {
      if (!fixtures.hubAvailable) {
        return new Response(JSON.stringify({ error: 'hub unavailable' }), {
          status: 404,
          headers: {
            'content-type': 'application/json',
          },
        });
      }
      return jsonResponse(fixtures.hubInstances);
    }
    if (requestUrl.pathname === '/hub/push-config' && method === 'POST') {
      if (!fixtures.hubAvailable) {
        return new Response(JSON.stringify({ error: 'hub unavailable' }), {
          status: 404,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      const revisionId = `fleet-push-${fixtures.hubInstances.instances.length || 1}`;
      fixtures.hubInstances.instances.forEach((instance) => {
        instance.configVersion = revisionId;
      });

      return jsonResponse({
        ok: true,
        summary: {
          total: fixtures.hubInstances.instances.length,
          succeeded: fixtures.hubInstances.instances.length,
          failed: 0,
        },
        results: fixtures.hubInstances.instances.map((instance) => ({
          instanceId: instance.instanceId,
          instanceName: instance.instanceName,
          url: instance.adminUrl,
          status: 'ok',
          revisionId,
        })),
      });
    }
    if (requestUrl.pathname === '/admin/keys' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            name?: unknown;
            role?: unknown;
            scopes?: unknown;
            expiresAt?: unknown;
          }
        : {};
      const name = typeof body.name === 'string' ? body.name.trim() : '';

      if (!name) {
        return new Response(JSON.stringify({ error: 'Body must include a non-empty "name"' }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (fixtures.adminKeys.keys.some((key) => key.name === name)) {
        return new Response(JSON.stringify({ error: `Admin API key name "${name}" already exists` }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      const key = createFixtureAdminKey(fixtures, body);
      return jsonResponse({
        key,
        plaintextKey: `plaintext-${key.id}-secret-value`,
      }, 201);
    }
    if (requestUrl.pathname.startsWith('/admin/keys/') && requestUrl.pathname.endsWith('/rotate') && method === 'POST') {
      const id = decodeURIComponent(requestUrl.pathname.split('/').at(-2) ?? '');
      const existingKey = fixtures.adminKeys.keys.find((key) => key.id === id);

      if (!existingKey) {
        return new Response(JSON.stringify({ error: `Admin API key "${id}" not found` }), {
          status: 404,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (existingKey.id === 'bootstrap-admin-key') {
        return new Response(JSON.stringify({
          error: `Admin API key "${existingKey.name}" is managed by admin.auth.apiKeys and must be rotated in config`,
        }), {
          status: 409,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      if (existingKey.revokedAt) {
        return new Response(JSON.stringify({
          error: `Admin API key "${existingKey.name}" has already been revoked`,
        }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      const expiresAtMs = existingKey.expiresAt ? Date.parse(existingKey.expiresAt) : null;
      if (expiresAtMs !== null && Number.isFinite(expiresAtMs) && expiresAtMs <= Date.now()) {
        return new Response(JSON.stringify({
          error: `Admin API key "${existingKey.name}" has already expired`,
        }), {
          status: 400,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      existingKey.expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const key = createFixtureAdminKey(fixtures, {
        name: existingKey.name,
        role: existingKey.role,
        scopes: existingKey.scopes,
      });

      return jsonResponse({
        key,
        plaintextKey: `plaintext-${key.id}-secret-value`,
      }, 201);
    }
    if (requestUrl.pathname.startsWith('/admin/keys/') && method === 'DELETE') {
      const id = decodeURIComponent(requestUrl.pathname.split('/').at(-1) ?? '');
      const index = fixtures.adminKeys.keys.findIndex((key) => key.id === id);

      if (index === -1) {
        return new Response(JSON.stringify({ error: `Admin API key "${id}" not found` }), {
          status: 404,
          headers: {
            'content-type': 'application/json',
          },
        });
      }

      fixtures.adminKeys.keys[index] = {
        ...fixtures.adminKeys.keys[index],
        revokedAt: fixtures.adminKeys.keys[index]?.revokedAt ?? new Date(Date.now()).toISOString(),
      };

      return jsonResponse({
        ok: true,
        key: fixtures.adminKeys.keys[index],
      });
    }
    if (requestUrl.pathname === '/events' && method === 'DELETE') {
      fixtures.recentEvents.events = [];
      fixtures.recentEvents.stats = {
        ...fixtures.recentEvents.stats,
        currentCount: 0,
        oldestSeq: null,
        newestSeq: null,
      };

      return jsonResponse({
        ok: true,
        stats: clone(fixtures.recentEvents.stats),
      });
    }
    if (requestUrl.pathname === '/events/simulate' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
          target?: {
            kind?: 'output' | 'template';
            transport?: 'http' | 'otlp' | 'sink';
            id?: string;
            name?: string;
            sinkType?: string;
          } | string;
        }
        : {};
      const target = normalizeSimulationTarget(body.target);

      return jsonResponse({
        ok: true,
        source: {
          type: 'sample',
          summary: 'Learn-page tutorial preview',
        },
        policy: {
          schemaProfile: 'aetheros',
          outputs: ['primary-http'],
        },
        baseEvent: {
          eventType: 'http.response',
          path: '/checkout',
          method: 'POST',
        },
        canonicalEvent: {
          message: 'checkout completed',
          service: { name: 'orders-api' },
        },
        shapedEvent: {
          message: 'checkout completed',
          request: {
            path: '/checkout',
          },
        },
        droppedByProcessor: null,
        routing: [
          {
            kind: target?.kind ?? 'output',
            transport: target?.transport ?? 'http',
            id: target?.id ?? target?.name ?? 'primary-http',
            label: target?.id ?? target?.name ?? 'routing-summary',
            matched: true,
          },
        ],
        targetPreview: target
          ? {
              kind: target.kind,
              transport: target.transport,
              id: target.id ?? target.name ?? 'primary-http',
              label: target.id ?? target.name ?? 'primary-http',
              matched: true,
              request: {
                headers: {
                  'content-type': 'application/json',
                },
                body: '{"message":"checkout completed"}',
                truncated: false,
              },
            }
          : null,
      });
    }
    if (requestUrl.pathname === '/events/privacy-preview' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body) as {
            source?: {
              type?: 'recent' | 'sample';
              seq?: number;
              sample?: {
                eventType?: string;
                request?: {
                  body?: string;
                };
                response?: {
                  body?: string;
                };
                state?: Record<string, unknown>;
              };
            };
          }
        : {};
      const sample = body.source?.type === 'sample' ? body.source.sample : undefined;

      return jsonResponse({
        ok: true,
        source: body.source?.type === 'recent'
          ? {
              type: 'recent',
              seq: body.source.seq ?? fixtures.recentEvents.events[0]?.seq ?? 1,
              summary: `Recent event #${body.source.seq ?? fixtures.recentEvents.events[0]?.seq ?? 1}`,
            }
          : {
              type: 'sample',
              summary: 'Guided privacy preview',
            },
        privacy: {
          redaction: {
            bodyFields: ['password'],
            headers: ['authorization'],
          },
          masking: {
            enabled: true,
            maskFields: ['email'],
          },
        },
        before: {
          eventType: sample?.eventType ?? 'http.response',
          request: {
            body: sample?.request?.body ?? '{"email":"user@example.com","password":"super-secret"}',
          },
          response: {
            body: sample?.response?.body ?? '{"ok":true}',
          },
          state: sample?.state ?? {},
        },
        after: {
          eventType: sample?.eventType ?? 'http.response',
          request: {
            body: '[REDACTED]',
          },
          response: {
            body: sample?.response?.body ?? '{"ok":true}',
          },
          state: sample?.state ?? {},
        },
        changes: [
          {
            path: 'request.body',
            type: 'redacted',
            before: '[hidden 47 byte string]',
            after: '[REDACTED]',
          },
        ],
      });
    }
    if (requestUrl.pathname === '/recipes/apply' && method === 'POST') {
      const body = typeof init?.body === 'string'
        ? JSON.parse(init.body)
        : {};
      const selectedRecipe = getBuiltInConfigRecipe(body.recipeId) ?? fixtures.recipes.recipes[0];
      const nextConfig = clone((body.config ?? selectedRecipe?.config ?? fixtures.plugin.config) as typeof fixtures.plugin.config);
      const nextRevisionId = `logging-cfg-${fixtures.configHistory.totalRevisions + 1}`;

      fixtures.config.plugins.logging.config = clone(nextConfig);
      fixtures.plugin.config = clone(nextConfig);
      fixtures.plugin.configHistory.currentRevisionId = nextRevisionId;
      fixtures.plugin.configHistory.totalRevisions += 1;
      fixtures.plugin.configHistory.lastUpdatedAt = '2026-03-29T11:00:00.000Z';
      fixtures.configHistory.currentRevisionId = nextRevisionId;
      fixtures.configHistory.totalRevisions += 1;
      fixtures.configHistory.revisions.unshift({
        id: nextRevisionId,
        sequence: fixtures.configHistory.totalRevisions,
        createdAt: '2026-03-29T11:00:00.000Z',
        source: 'operator-ui',
        actor: 'operator-ui',
        changeSummary: body.changeSummary ?? `Applied recipe "${selectedRecipe?.name ?? 'Recipe'}"`,
        baseRevisionId: fixtures.configHistory.revisions[0]?.id ?? null,
        rollbackTargetId: null,
        isCurrent: true,
        diffSummary: { total: 4, added: 2, removed: 1, changed: 1 },
        samplePaths: ['outputs.http[0]', 'sampling.successRate'],
      });
      fixtures.configHistory.revisions = fixtures.configHistory.revisions.map((revision, index) => ({
        ...revision,
        isCurrent: index === 0,
      }));

      return jsonResponse({
        ok: true,
        recipe: {
          id: selectedRecipe?.id ?? 'local-dev',
          name: selectedRecipe?.name ?? 'Local Dev',
        },
        name: 'logging',
        config: nextConfig,
        revision: clone(fixtures.configHistory.revisions[0]),
        configHistory: {
          currentRevisionId: fixtures.configHistory.currentRevisionId,
          totalRevisions: fixtures.configHistory.totalRevisions,
          lastUpdatedAt: fixtures.plugin.configHistory.lastUpdatedAt,
          maxRevisions: fixtures.configHistory.maxRevisions,
        },
      });
    }

    return new Response(JSON.stringify({ error: `Unhandled test request: ${requestUrl.pathname}` }), {
      status: 404,
      headers: {
        'content-type': 'application/json',
      },
    });
  }) as typeof fetch);
}

export function renderOperatorUiAt(pathname: string): RenderResult {
  window.history.replaceState({}, '', pathname);
  return render(<OperatorUiApp />);
}

export function resetOperatorUiTestState(): void {
  vi.unstubAllGlobals();
  restoreUiDomGlobals();
  window.localStorage.clear();
  window.sessionStorage.clear();
  resetAdminAuthStateForTests();
  window.history.replaceState({}, '', '/ui/');
}

export function getLatestEventSource(): MockEventSource {
  const latest = MockEventSource.instances.at(-1);
  if (!latest) {
    throw new Error('Expected the Operator UI to create an EventSource connection');
  }
  return latest;
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(clone(value)), {
    status,
    headers: {
      'content-type': 'application/json',
    },
  });
}

function normalizeSimulationTarget(target: {
  kind?: 'output' | 'template';
  transport?: 'http' | 'otlp' | 'sink';
  id?: string;
  name?: string;
  sinkType?: string;
} | string | undefined): {
  kind: 'output' | 'template';
  transport: 'http' | 'otlp' | 'sink';
  id?: string;
  name?: string;
  sinkType?: string;
} | null {
  if (!target) {
    return null;
  }

  if (typeof target === 'string') {
    const [kind, transport, primary, extra] = target.split('|');
    if ((kind !== 'output' && kind !== 'template') || (transport !== 'http' && transport !== 'otlp' && transport !== 'sink') || !primary) {
      return null;
    }

    return kind === 'output'
      ? { kind, transport, id: primary }
      : { kind, transport, name: primary, ...(transport === 'sink' && extra ? { sinkType: extra } : {}) };
  }

  if ((target.kind !== 'output' && target.kind !== 'template') || (target.transport !== 'http' && target.transport !== 'otlp' && target.transport !== 'sink')) {
    return null;
  }

  return {
    kind: target.kind,
    transport: target.transport,
    ...(target.id ? { id: target.id } : {}),
    ...(target.name ? { name: target.name } : {}),
    ...(target.sinkType ? { sinkType: target.sinkType } : {}),
  };
}
