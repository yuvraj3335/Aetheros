import { vi } from 'vitest';
import type { ILoggingPluginRuntime, IPluginCatalog, IPluginRuntime } from '../../../../src/admin/interfaces/plugins.js';
import type { AetherosConfig } from '../../../../src/config/schema.js';
import type { ConfigRevisionMetadata, PluginConfigRevision } from '../../../../src/plugins/config-revision-types.js';
import type { PluginConfig } from '../../../../src/plugins/plugin.interface.js';

function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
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

export interface MockPluginRuntime extends ILoggingPluginRuntime {
  isEnabled: ReturnType<typeof vi.fn<() => boolean>>;
  getConfig: ReturnType<typeof vi.fn<() => PluginConfig>>;
  getPublicConfig: ReturnType<typeof vi.fn<(config?: PluginConfig) => Record<string, unknown>>>;
  getRuntimeState: ReturnType<typeof vi.fn<() => Record<string, unknown> | undefined>>;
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
    getRuntimeState: vi.fn(() => ({ mode: 'ok' })),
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
