import type { Plugin, PluginConfig } from './plugin.interface.js';
import { validatePluginConfig } from '../config/validator.js';

interface PluginEntry {
  plugin: Plugin;
  enabled: boolean;
  config: PluginConfig;
  initialized: boolean;
}

export class PluginRegistry {
  private plugins: Map<string, PluginEntry> = new Map();
  private sortedCache: Plugin[] | null = null;
  private sortedEnabledCache: Plugin[] | null = null;

  register(plugin: Plugin): void {
    const name = plugin.metadata.name;
    if (this.plugins.has(name)) {
      throw new Error(`Plugin "${name}" is already registered`);
    }
    this.plugins.set(name, { plugin, enabled: true, config: {}, initialized: false });
    this.invalidateCache();
  }

  unregister(name: string): void {
    if (!this.plugins.has(name)) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    this.plugins.delete(name);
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
    entry.plugin.metadata.priority = priority;
    this.invalidateCache();
  }

  async updateConfig(name: string, config: PluginConfig): Promise<void> {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    const nextConfig = { ...config };
    const validation = validatePluginConfig(name, nextConfig);
    if (!validation.valid) {
      const details = validation.errors
        .map((error) => `${error.path}: ${error.message}`)
        .join('; ');
      throw new Error(`Invalid configuration for plugin "${name}": ${details}`);
    }

    if (!entry.enabled) {
      entry.config = nextConfig;
      entry.initialized = false;
      return;
    }

    await this.initializeEntry(entry, nextConfig);
    entry.config = nextConfig;
  }

  getConfig(name: string): PluginConfig {
    const entry = this.plugins.get(name);
    if (!entry) {
      throw new Error(`Plugin "${name}" is not registered`);
    }
    return { ...entry.config };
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
      await entry.plugin.onInit({ ...config });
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
}
