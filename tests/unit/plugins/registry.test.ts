import { describe, expect, it, vi } from 'vitest';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';

function createMockPlugin(name: string, priority: number): Plugin {
  return {
    metadata: { name, version: '1.0.0', priority },
    onInit: vi.fn().mockResolvedValue(undefined),
    onDestroy: vi.fn().mockResolvedValue(undefined),
  };
}

describe('PluginRegistry', () => {
  it('registers and sorts plugins by priority', () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging', 90));
    registry.register(createMockPlugin('audit-helper', 20));

    expect(registry.getAll().map((plugin) => plugin.metadata.name)).toEqual(['audit-helper', 'logging']);
  });

  it('can enable and disable plugins', () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging', 90));

    registry.disable('logging');
    expect(registry.isEnabled('logging')).toBe(false);
    expect(registry.getEnabled()).toEqual([]);

    registry.enable('logging');
    expect(registry.isEnabled('logging')).toBe(true);
  });

  it('updates config for unknown plugin names without schema errors', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('custom-plugin', 50));

    await registry.updateConfig('custom-plugin', { enabled: true, mode: 'test' });

    expect(registry.getConfig('custom-plugin')).toEqual({ enabled: true, mode: 'test' });
  });

  it('validates logging config updates', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('logging', 90));

    await expect(registry.updateConfig('logging', { level: 'verbose' })).rejects.toThrow(
      'Invalid configuration for plugin "logging"',
    );
  });

  it('initializes enabled plugins', async () => {
    const plugin = createMockPlugin('logging', 90);
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.initializeAll();

    expect(plugin.onInit).toHaveBeenCalledTimes(1);
  });

  it('destroys initialized plugins', async () => {
    const plugin = createMockPlugin('logging', 90);
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.initializeAll();
    const errors = await registry.destroyAll();

    expect(errors).toEqual([]);
    expect(plugin.onDestroy).toHaveBeenCalledTimes(1);
  });
});
