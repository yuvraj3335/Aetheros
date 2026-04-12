import type { Plugin, PluginConfig, PluginMetadata } from './plugin.interface.js';
import type { ConfigRevisionMetadata, PluginConfigRevision } from './config-revision-types.js';
import { validatePluginConfig } from '../config/validator.js';

interface PluginEntry {
  plugin: Plugin;
  enabled: boolean;
  config: PluginConfig;
  initialized: boolean;
}

const MAX_CONFIG_HISTORY_REVISIONS = 50;

export class PluginRegistry {
  private plugins: Map<string, PluginEntry> = new Map();
  private configHistory: Map<string, PluginConfigRevision[]> = new Map();
  private configRevisionSequences: Map<string, number> = new Map();
  private configGenerations: Map<string, number> = new Map();
  private sortedCache: Plugin[] | null = null;
  private sortedEnabledCache: Plugin[] | null = null;

  register(plugin: Plugin): void {
    plugin.metadata = normalizePluginMetadata(plugin.metadata);
    const name = plugin.metadata.name;
    if (this.plugins.has(name)) {
      throw new Error(`Plugin "${name}" is already registered`);
    }
    this.plugins.set(name, { plugin, enabled: true, config: {}, initialized: false });
    this.configHistory.set(name, []);
    this.configRevisionSequences.set(name, 0);
    this.configGenerations.set(name, 0);
    this.invalidateCache();
  }

  async unregister(name: string): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }

    if (entry.initialized) {
      await this.destroyEntry(entry);
    }

    this.plugins.delete(name);
    this.configHistory.delete(name);
    this.configRevisionSequences.delete(name);
    this.configGenerations.delete(name);
    this.invalidateCache();
  }

  get(name: string): Plugin | undefined {
    return this.plugins.get(name)?.plugin;
  }

  getAll(): Plugin[] {
    if (!this.sortedCache) {
      this.sortedCache = this.buildSorted(false);
    }
    return this.sortedCache;
  }

  getEnabled(): Plugin[] {
    if (!this.sortedEnabledCache) {
      this.sortedEnabledCache = this.buildSorted(true);
    }
    return this.sortedEnabledCache;
  }

  isEnabled(name: string): boolean {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    return entry.enabled;
  }

  enable(name: string): void {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    entry.enabled = true;
    this.invalidateCache();
  }

  disable(name: string): void {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    entry.enabled = false;
    this.invalidateCache();
  }

  setPriority(name: string, priority: number): void {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    entry.plugin.metadata = normalizePluginMetadata({
      ...entry.plugin.metadata,
      priority,
    });
    this.invalidateCache();
  }

  primeConfig(name: string, config: PluginConfig, metadata?: ConfigRevisionMetadata): PluginConfigRevision {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }

    const nextConfig = cloneConfigValue(config);
    const validation = validatePluginConfig(name, nextConfig);
    if (!validation.valid) {
      const details = validation.errors
        .map((error) => `${error.path}: ${error.message}`)
        .join('; ');
      throw new Error(`Invalid configuration for plugin "${name}": ${details}`);
    }

    entry.config = nextConfig;
    this.bumpConfigGeneration(name);
    return this.recordConfigRevision(name, nextConfig, metadata);
  }

  async updateConfig(name: string, config: PluginConfig, metadata?: ConfigRevisionMetadata): Promise<PluginConfigRevision> {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    const nextConfig = cloneConfigValue(config);
    const validation = validatePluginConfig(name, nextConfig);
    if (!validation.valid) {
      const details = validation.errors
        .map((error) => `${error.path}: ${error.message}`)
        .join('; ');
      throw new Error(`Invalid configuration for plugin "${name}": ${details}`);
    }

    if (!entry.enabled) {
      entry.config = nextConfig;
      this.bumpConfigGeneration(name);
      entry.initialized = false;
      return this.recordConfigRevision(name, nextConfig, metadata);
    }

    const previousConfig = cloneConfigValue(entry.config);
    const wasInitialized = entry.initialized;
    const supportsHotReload = entry.initialized && typeof entry.plugin.onConfigChange === 'function';

    if (supportsHotReload) {
      entry.config = nextConfig;
      this.bumpConfigGeneration(name);

      try {
        await entry.plugin.onConfigChange!(cloneConfigValue(nextConfig));
        return this.recordConfigRevision(name, nextConfig, metadata);
      } catch (error) {
        entry.config = previousConfig;
        this.bumpConfigGeneration(name);

        try {
          await entry.plugin.onConfigChange!(cloneConfigValue(previousConfig));
        } catch (restoreError) {
          const updateFailure = error instanceof Error ? error : new Error(String(error));
          const rollbackFailure = restoreError instanceof Error ? restoreError : new Error(String(restoreError));
          throw new Error(
            `Failed to update plugin "${name}": ${
              updateFailure.message
            }. Rollback also failed: ${
              rollbackFailure.message
            }`,
            {
              cause: restoreError,
            },
          );
        }

        throw error;
      }
    }

    if (entry.initialized) {
      await this.destroyEntry(entry);
    }

    try {
      await this.initializeEntry(entry, nextConfig);
      entry.config = nextConfig;
      this.bumpConfigGeneration(name);
      return this.recordConfigRevision(name, nextConfig, metadata);
    } catch (error) {
      if (wasInitialized) {
        try {
          await this.initializeEntry(entry, previousConfig);
          entry.config = previousConfig;
          this.bumpConfigGeneration(name);
        } catch (restoreError) {
          const updateFailure = error instanceof Error ? error : new Error(String(error));
          const rollbackFailure = restoreError instanceof Error ? restoreError : new Error(String(restoreError));
          throw new Error(
            `Failed to update plugin "${name}": ${
              updateFailure.message
            }. Rollback also failed: ${
              rollbackFailure.message
            }`,
            {
              cause: restoreError,
            },
          );
        }
      }

      throw error;
    }
  }

  getConfig(name: string): PluginConfig {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    return cloneConfigValue(entry.config);
  }

  getConfigHistory(name: string): PluginConfigRevision[] {
    this.assertRegistered(name);
    return (this.configHistory.get(name) ?? []).map((revision) => ({
      ...revision,
      config: cloneConfigValue(revision.config),
    }));
  }

  getConfigRevision(name: string, revisionId: string): PluginConfigRevision | null {
    return this.getConfigHistory(name).find((revision) => revision.id === revisionId) ?? null;
  }

  getCurrentConfigRevision(name: string): PluginConfigRevision | null {
    const history = this.getConfigHistory(name);
    return history.length > 0 ? history[history.length - 1] : null;
  }

  getConfigGeneration(name: string): number {
    this.assertRegistered(name);
    return this.configGenerations.get(name) ?? 0;
  }

  getConfigHistoryLimit(): number {
    return MAX_CONFIG_HISTORY_REVISIONS;
  }

  async initializeAll(): Promise<void> {
    const entries = Array.from(this.plugins.values());

    for (const entry of entries) {
      if (!entry.enabled || entry.initialized) {
        continue;
      }

      await this.initializeEntry(entry);
    }
  }

  async setEnabledState(name: string, enabled: boolean): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }

    if (entry.enabled === enabled) {
      return;
    }

    if (enabled) {
      await this.initializeEntry(entry);
      entry.enabled = true;
      this.invalidateCache();
      return;
    }

    await this.destroyEntry(entry);
    entry.enabled = false;
    this.invalidateCache();
  }

  async destroyAll(): Promise<Array<{ plugin: string; error: Error }>> {
    const errors: Array<{ plugin: string; error: Error }> = [];

    for (const entry of this.plugins.values()) {
      if (!entry.initialized) {
        continue;
      }

      try {
        await this.destroyEntry(entry);
      } catch (error) {
        errors.push({
          plugin: entry.plugin.metadata.name,
          error: error instanceof Error ? error : new Error(String(error)),
        });
      }
    }

    return errors;
  }

  private async initializeEntry(entry: PluginEntry, config = entry.config): Promise<void> {
    if (entry.plugin.onInit) {
      await entry.plugin.onInit(cloneConfigValue(config));
    }

    entry.initialized = true;
  }

  private async destroyEntry(entry: PluginEntry): Promise<void> {
    if (entry.plugin.onDestroy) {
      await entry.plugin.onDestroy();
    }

    entry.initialized = false;
  }

  private buildSorted(enabledOnly: boolean): Plugin[] {
    const entries = Array.from(this.plugins.values());
    const filtered = enabledOnly ? entries.filter((e) => e.enabled) : entries;
    return filtered
      .sort((a, b) => a.plugin.metadata.priority - b.plugin.metadata.priority)
      .map((e) => e.plugin);
  }

  private invalidateCache(): void {
    this.sortedCache = null;
    this.sortedEnabledCache = null;
  }

  private assertRegistered(name: string): PluginEntry {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    return entry;
  }

  private recordConfigRevision(
    name: string,
    config: PluginConfig,
    metadata?: ConfigRevisionMetadata,
  ): PluginConfigRevision {
    this.assertRegistered(name);
    const revisions = this.configHistory.get(name) ?? [];
    const previousRevision = revisions.length > 0 ? revisions[revisions.length - 1] : null;
    const nextSequence = (this.configRevisionSequences.get(name) ?? 0) + 1;
    this.configRevisionSequences.set(name, nextSequence);

    const source = metadata?.source ?? (previousRevision ? 'system' : 'bootstrap');
    const revision: PluginConfigRevision = {
      id: `${name}-cfg-${nextSequence}`,
      sequence: nextSequence,
      createdAt: new Date().toISOString(),
      source,
      actor: metadata?.actor?.trim() ? metadata.actor.trim() : null,
      changeSummary: resolveRevisionSummary(source, metadata?.changeSummary, previousRevision, metadata?.rollbackTargetId),
      baseRevisionId: previousRevision?.id ?? null,
      rollbackTargetId: metadata?.rollbackTargetId ?? null,
      config: cloneConfigValue(config),
    };

    revisions.push(revision);
    if (revisions.length > MAX_CONFIG_HISTORY_REVISIONS) {
      revisions.splice(0, revisions.length - MAX_CONFIG_HISTORY_REVISIONS);
    }
    this.configHistory.set(name, revisions);
    return {
      ...revision,
      config: cloneConfigValue(revision.config),
    };
  }

  private bumpConfigGeneration(name: string): void {
    this.configGenerations.set(name, (this.configGenerations.get(name) ?? 0) + 1);
  }
}

export type { ConfigRevisionMetadata, PluginConfigRevision } from './config-revision-types.js';

function resolveRevisionSummary(
  source: string,
  providedSummary: string | undefined,
  previousRevision: PluginConfigRevision | null,
  rollbackTargetId: string | null | undefined,
): string {
  if (providedSummary && providedSummary.trim()) {
    return providedSummary.trim();
  }

  if (!previousRevision) {
    return 'Initial configuration';
  }

  if (source === 'rollback' && rollbackTargetId) {
    return `Rolled back to revision ${rollbackTargetId}`;
  }

  if (source === 'operator-ui') {
    return 'Updated configuration from the operator UI';
  }

  if (source === 'admin-api') {
    return 'Updated configuration from the admin API';
  }

  return 'Updated configuration';
}

function cloneConfigValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((entry) => cloneConfigValue(entry)) as T;
  }

  if (value && typeof value === 'object') {
    const result = {} as Record<string, unknown>;
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneConfigValue(entry);
    }
    return result as T;
  }

  return value;
}

function normalizePluginMetadata(metadata: PluginMetadata): PluginMetadata {
  if (!Number.isInteger(metadata.priority)) {
    throw new Error(
      `Plugin "${metadata.name}" has invalid metadata.priority "${String(metadata.priority)}"; expected an integer`,
    );
  }

  return Object.freeze({
    name: metadata.name,
    version: metadata.version,
    description: metadata.description,
    priority: metadata.priority,
  });
}
