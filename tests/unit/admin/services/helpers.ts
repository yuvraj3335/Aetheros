import { vi } from 'vitest';
import type { ILoggingPluginRuntime, IPluginCatalog, IPluginRuntime } from '../../../../src/admin/interfaces/plugins.js';
import type { AetherosConfig } from '../../../../src/config/schema.js';
import type { ConfigRevisionMetadata, PluginConfigRevision } from '../../../../src/plugins/config-revision-types.js';
import type { PluginConfig } from '../../../../src/plugins/plugin.interface.js';
import type { LoggingPluginRuntimeState } from '../../../../src/shared/api-types.js';

type DeliveryChannelSummary = LoggingPluginRuntimeState['deliveryHealth']['channels']['default'];
type DeliveryTransportSummary = DeliveryChannelSummary['transports']['http'];
type LoggingChannelRuntime = LoggingPluginRuntimeState['channels']['default'];
type LoggingAuditChannelRuntime = LoggingPluginRuntimeState['channels']['audit'];

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createPressurePolicy(): DeliveryChannelSummary['pressurePolicy'] {
  return {
    overflow: 'drop-newest',
    requestPathBehavior: 'never-block',
    queueFullBehavior: 'drop-newest',
  };
}

function createEmptyTransportSummary(): DeliveryTransportSummary {
  return {
    configured: false,
    overallHealth: 'unconfigured',
    pressure: 'idle',
    pressurePolicy: createPressurePolicy(),
    destinationCount: 0,
    activeDestinations: 0,
    pausedDestinations: 0,
    retryingDestinations: 0,
    degradedDestinations: 0,
    saturatedDestinations: 0,
    queuedDestinations: 0,
    totalQueueSize: 0,
    totalQueuedBytes: 0,
    totalSpooledItems: 0,
    totalSpooledBytes: 0,
    acceptedEvents: 0,
    sentEvents: 0,
    droppedEvents: 0,
    filteredEvents: 0,
    maxQueueUtilizationPct: 0,
    destinations: [],
  };
}

function createEmptyChannelSummary(enabled: boolean, overallHealth: DeliveryChannelSummary['overallHealth']): DeliveryChannelSummary {
  return {
    enabled,
    overallHealth,
    pressure: 'idle',
    pressurePolicy: createPressurePolicy(),
    totalDestinations: 0,
    activeDestinations: 0,
    pausedDestinations: 0,
    retryingDestinations: 0,
    degradedDestinations: 0,
    saturatedDestinations: 0,
    queuedDestinations: 0,
    totalQueueSize: 0,
    totalQueuedBytes: 0,
    totalSpooledItems: 0,
    totalSpooledBytes: 0,
    acceptedEvents: 0,
    sentEvents: 0,
    droppedEvents: 0,
    filteredEvents: 0,
    maxQueueUtilizationPct: 0,
    transports: {
      http: createEmptyTransportSummary(),
      otlp: createEmptyTransportSummary(),
      sinks: createEmptyTransportSummary(),
    },
  };
}

function createDeliveryConfig(): LoggingChannelRuntime['delivery'] {
  return {
    queue: {
      maxItems: 1000,
      maxBytes: 1048576,
      overflow: 'drop-oldest',
      blockTimeoutMs: 0,
    },
    batch: {
      maxItems: 100,
      maxBytes: 262144,
      flushIntervalMs: 1000,
    },
    shutdownFlushTimeoutMs: 5000,
    retry: {
      maxAttempts: 3,
      maxFailures: 10,
      initialDelayMs: 1000,
      maxDelayMs: 10000,
      statusCodes: [429, 500, 502, 503, 504],
    },
    spillover: {
      enabled: false,
      path: '.aetheros-spillover',
      maxItems: 0,
      maxBytes: 0,
      purgeOnStartup: false,
    },
  };
}

function createRemoteRuntime(): LoggingChannelRuntime['remote'] {
  return {
    summary: createEmptyChannelSummary(false, 'unconfigured'),
    http: { supportedActions: [], destinations: [] },
    otlp: { supportedActions: [], destinations: [] },
    sinks: [],
  };
}

function createDefaultChannelRuntime(): LoggingChannelRuntime {
  return {
    enabled: true,
    privacy: {
      redaction: { profile: 'strict', headers: [], queryParams: [], bodyFields: [] },
      masking: { enabled: false, builtinPatterns: [], customPatterns: [], maskFields: [], replacement: '[MASKED]' },
    },
    enrichment: { profiles: [], processorTemplates: [], staticFields: {} },
    processors: [],
    sampling: {
      policy: { successRate: 1, errorRate: 1, slowRequests: { thresholdMs: 1000, rate: 1, level: 'warn' } },
      counters: { totalRequests: 0, sampledResponses: 0, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 },
    },
    local: { enabled: false, mode: 'disabled' },
    delivery: createDeliveryConfig(),
    remote: createRemoteRuntime(),
  };
}

function createAuditChannelRuntime(): LoggingAuditChannelRuntime {
  return {
    ...createDefaultChannelRuntime(),
    enabled: false,
    include: {
      request: false,
      response: false,
      error: false,
    },
  };
}

function buildRevision(
  name: string,
  sequence: number,
  config: PluginConfig,
  metadata?: ConfigRevisionMetadata,
  previous?: PluginConfigRevision | null,
): PluginConfigRevision {
  const source = metadata?.source ?? (previous ? 'system' : 'bootstrap');

  return {
    id: `${name}-cfg-${sequence}`,
    sequence,
    createdAt: new Date(Date.UTC(2026, 2, 29, 0, 0, sequence)).toISOString(),
    source,
    actor: metadata?.actor?.trim() ? metadata.actor.trim() : null,
    changeSummary: metadata?.changeSummary ?? '',
    baseRevisionId: previous?.id ?? null,
    rollbackTargetId: metadata?.rollbackTargetId ?? null,
    config: cloneValue(config),
  };
}

function createMockLoggingRuntimeState(overrides: Partial<LoggingPluginRuntimeState> = {}): LoggingPluginRuntimeState {
  const deliveryHealth: LoggingPluginRuntimeState['deliveryHealth'] = {
    overallHealth: 'unconfigured',
    pressure: 'idle',
    channels: {
      default: createEmptyChannelSummary(false, 'unconfigured'),
      audit: createEmptyChannelSummary(false, 'unconfigured'),
    },
  };

  return {
    processorRegistry: { builtIn: [], custom: [] },
    sinkRegistry: { builtIn: [], custom: [] },
    vendorProfileRegistry: { builtIn: [], custom: [] },
    secretReferenceHealth: {},
    deliveryHealth,
    deliveryThresholds: {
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
    },
    spilloverOperations: {
      summary: {
        status: 'idle',
        totalDestinations: 0,
        spilloverEnabledDestinations: 0,
        backloggedDestinations: 0,
        replayingDestinations: 0,
        totalSpooledItems: 0,
        totalSpooledBytes: 0,
        maxUtilizationPct: 0,
        guidance: [],
      },
      destinations: [],
      channels: {
        default: {
          channel: 'default',
          enabled: false,
          status: 'disabled',
          overflow: 'drop-oldest',
          queueFullBehavior: 'drop-oldest',
          totalDestinations: 0,
          spilloverEnabledDestinations: 0,
          backloggedDestinations: 0,
          replayingDestinations: 0,
          totalSpooledItems: 0,
          totalSpooledBytes: 0,
          maxUtilizationPct: 0,
          guidance: [],
          transports: {
            http: { transport: 'http', destinationCount: 0, spilloverEnabledDestinations: 0, backloggedDestinations: 0, replayingDestinations: 0, totalSpooledItems: 0, totalSpooledBytes: 0, maxUtilizationPct: 0, destinations: [] },
            otlp: { transport: 'otlp', destinationCount: 0, spilloverEnabledDestinations: 0, backloggedDestinations: 0, replayingDestinations: 0, totalSpooledItems: 0, totalSpooledBytes: 0, maxUtilizationPct: 0, destinations: [] },
            sinks: { transport: 'sinks', destinationCount: 0, spilloverEnabledDestinations: 0, backloggedDestinations: 0, replayingDestinations: 0, totalSpooledItems: 0, totalSpooledBytes: 0, maxUtilizationPct: 0, destinations: [] },
          },
        },
        audit: {
          channel: 'audit',
          enabled: false,
          status: 'disabled',
          overflow: 'drop-oldest',
          queueFullBehavior: 'drop-oldest',
          totalDestinations: 0,
          spilloverEnabledDestinations: 0,
          backloggedDestinations: 0,
          replayingDestinations: 0,
          totalSpooledItems: 0,
          totalSpooledBytes: 0,
          maxUtilizationPct: 0,
          guidance: [],
          transports: {
            http: { transport: 'http', destinationCount: 0, spilloverEnabledDestinations: 0, backloggedDestinations: 0, replayingDestinations: 0, totalSpooledItems: 0, totalSpooledBytes: 0, maxUtilizationPct: 0, destinations: [] },
            otlp: { transport: 'otlp', destinationCount: 0, spilloverEnabledDestinations: 0, backloggedDestinations: 0, replayingDestinations: 0, totalSpooledItems: 0, totalSpooledBytes: 0, maxUtilizationPct: 0, destinations: [] },
            sinks: { transport: 'sinks', destinationCount: 0, spilloverEnabledDestinations: 0, backloggedDestinations: 0, replayingDestinations: 0, totalSpooledItems: 0, totalSpooledBytes: 0, maxUtilizationPct: 0, destinations: [] },
          },
        },
      },
    },
    channels: {
      default: createDefaultChannelRuntime(),
      audit: createAuditChannelRuntime(),
    },
    simulator: {
      supportedSources: ['recent', 'sample'],
      supportedTargets: ['output', 'template'],
      supportedTransports: ['http', 'otlp', 'sink'],
      sinkTemplatePreview: {
        supportedTypes: ['buffered-http'],
      },
      limits: {
        maxTextBytes: 10_240,
        maxPreviewBytes: 65_536,
        maxStateEntries: 100,
        maxHeaderEntries: 100,
      },
    },
    inspector: {
      enabled: true,
      bufferSize: 200,
      currentCount: 0,
      totalCaptured: 0,
      oldestSeq: null,
      newestSeq: null,
    },
    ...cloneValue(overrides),
  };
}

export interface MockPluginRuntime extends ILoggingPluginRuntime {
  isEnabled: ReturnType<typeof vi.fn<() => boolean>>;
  getConfig: ReturnType<typeof vi.fn<() => PluginConfig>>;
  getPublicConfig: ReturnType<typeof vi.fn<(config?: PluginConfig) => Record<string, unknown>>>;
  getRuntimeState: ReturnType<typeof vi.fn<() => LoggingPluginRuntimeState | undefined>>;
  supportsRuntimeControl: ReturnType<typeof vi.fn<() => boolean>>;
  controlRuntime: ReturnType<typeof vi.fn<(action: string, payload?: Record<string, unknown>) => Promise<Record<string, unknown>>>>;
  updateConfig: ReturnType<typeof vi.fn<(config: PluginConfig, metadata?: ConfigRevisionMetadata) => Promise<PluginConfigRevision>>>;
  setEnabledState: ReturnType<typeof vi.fn<(enabled: boolean) => Promise<void>>>;
  getConfigHistory: ReturnType<typeof vi.fn<() => PluginConfigRevision[]>>;
  getConfigRevision: ReturnType<typeof vi.fn<(revisionId: string) => PluginConfigRevision | null>>;
  getCurrentConfigRevision: ReturnType<typeof vi.fn<() => PluginConfigRevision | null>>;
}

export function createMockPluginRuntime(name = 'logging', priority = 90): MockPluginRuntime {
  let enabled = true;
  let currentConfig: PluginConfig = { preset: 'service' };
  let revisions: PluginConfigRevision[] = [buildRevision(name, 1, currentConfig)];

  const plugin: MockPluginRuntime = {
    metadata: {
      name,
      version: '1.0.0',
      description: `${name} plugin`,
      priority,
    },
    isEnabled: vi.fn(() => enabled),
    getConfig: vi.fn(() => cloneValue(currentConfig)),
    getPublicConfig: vi.fn((config?: PluginConfig) => cloneValue((config ?? currentConfig) as Record<string, unknown>)),
    getRuntimeState: vi.fn(() => createMockLoggingRuntimeState()),
    supportsRuntimeControl: vi.fn(() => true),
    controlRuntime: vi.fn(async (action, payload) => ({ ok: true, action, payload })),
    updateConfig: vi.fn(async (config, metadata) => {
      currentConfig = cloneValue(config);
      const previous = revisions.length > 0 ? revisions[revisions.length - 1] : null;
      const revision = buildRevision(name, revisions.length + 1, currentConfig, metadata, previous);
      revisions = [...revisions, revision];
      return cloneValue(revision);
    }),
    setEnabledState: vi.fn(async (nextEnabled) => {
      enabled = nextEnabled;
    }),
    getConfigHistory: vi.fn(() => revisions.map((revision) => cloneValue(revision))),
    getConfigRevision: vi.fn((revisionId) => {
      const revision = revisions.find((entry) => entry.id === revisionId) ?? null;
      return revision ? cloneValue(revision) : null;
    }),
    getCurrentConfigRevision: vi.fn(() => {
      const revision = revisions.length > 0 ? revisions[revisions.length - 1] : null;
      return revision ? cloneValue(revision) : null;
    }),
  };

  return plugin;
}

export { createMockLoggingRuntimeState };

export function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '0.0.0.0', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

export function createMockPluginCatalog(
  runtimes: IPluginRuntime[],
  historyLimit = 50,
): IPluginCatalog {
  const runtimeMap = new Map(runtimes.map((runtime) => [runtime.metadata.name, runtime]));

  return {
    list: vi.fn(() => Array.from(runtimeMap.values())),
    get: vi.fn((name: string) => runtimeMap.get(name) ?? null),
    count: vi.fn(() => runtimeMap.size),
    getConfigHistoryLimit: vi.fn(() => historyLimit),
  };
}

export function createPluginCatalogWithLogging(plugin = createMockPluginRuntime('logging')): {
  plugins: IPluginCatalog;
  plugin: MockPluginRuntime;
} {
  return {
    plugins: createMockPluginCatalog([plugin]),
    plugin,
  };
}
