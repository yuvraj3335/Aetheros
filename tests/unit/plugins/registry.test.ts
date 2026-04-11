import { describe, expect, it, vi } from 'vitest';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { createAdminPluginCatalog } from '../../../src/plugins/admin-plugin-catalog.js';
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

  it('freezes plugin metadata and keeps reprioritization inside the registry boundary', () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('alpha', 20));
    registry.register(createMockPlugin('beta', 10));

    const catalog = createAdminPluginCatalog(registry);
    const alpha = catalog.get('alpha');
    expect(alpha).not.toBeNull();
    expect(Object.isFrozen(alpha!.metadata)).toBe(true);
    expect(registry.getAll().map((plugin) => plugin.metadata.name)).toEqual(['beta', 'alpha']);

    expect(() => {
      (alpha!.metadata as { priority: number }).priority = 0;
    }).toThrow(TypeError);
    expect(registry.getAll().map((plugin) => plugin.metadata.name)).toEqual(['beta', 'alpha']);

    const previousMetadata = registry.get('alpha')!.metadata;
    registry.setPriority('alpha', 5);

    expect(registry.getAll().map((plugin) => plugin.metadata.name)).toEqual(['alpha', 'beta']);
    expect(registry.get('alpha')!.metadata).not.toBe(previousMetadata);
    expect(Object.isFrozen(registry.get('alpha')!.metadata)).toBe(true);
  });

  it('rejects non-integer plugin priorities at the registry boundary', () => {
    const registry = new PluginRegistry();

    expect(() => registry.register(createMockPlugin('broken', Number.NaN))).toThrow(
      'Plugin "broken" has invalid metadata.priority "NaN"; expected an integer',
    );

    registry.register(createMockPlugin('logging', 90));
    expect(() => registry.setPriority('logging', 1.5)).toThrow(
      'Plugin "logging" has invalid metadata.priority "1.5"; expected an integer',
    );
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

  it('destroys initialized plugins before unregistering them', async () => {
    const plugin = createMockPlugin('logging', 90);
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.initializeAll();
    await registry.unregister('logging');

    expect(plugin.onDestroy).toHaveBeenCalledTimes(1);
    expect(registry.get('logging')).toBeUndefined();
  });

  it('destroys enabled plugins before reinitializing them on config updates', async () => {
    const calls: string[] = [];
    const plugin: Plugin = {
      metadata: { name: 'custom-plugin', version: '1.0.0', priority: 50 },
      onInit: vi.fn().mockImplementation(async () => {
        calls.push('init');
      }),
      onDestroy: vi.fn().mockImplementation(async () => {
        calls.push('destroy');
      }),
    };
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.updateConfig('custom-plugin', { mode: 'first' });
    await registry.updateConfig('custom-plugin', { mode: 'second' });

    expect(calls).toEqual(['init', 'destroy', 'init']);
  });

  it('uses in-place config reload hooks when plugins support hot reload', async () => {
    const calls: string[] = [];
    const plugin: Plugin = {
      metadata: { name: 'custom-plugin', version: '1.0.0', priority: 50 },
      onInit: vi.fn().mockImplementation(async (config) => {
        calls.push(`init:${String(config.mode ?? 'unknown')}`);
      }),
      onConfigChange: vi.fn().mockImplementation(async (config) => {
        calls.push(`reload:${String(config.mode ?? 'unknown')}`);
      }),
      onDestroy: vi.fn().mockResolvedValue(undefined),
    };
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.updateConfig('custom-plugin', { mode: 'first' });
    await registry.updateConfig('custom-plugin', { mode: 'second' });

    expect(calls).toEqual(['init:first', 'reload:second']);
    expect(plugin.onDestroy).not.toHaveBeenCalled();
    expect(registry.getConfig('custom-plugin')).toEqual({ mode: 'second' });
  });

  it('restores the previous runtime when a config update fails to reinitialize', async () => {
    let currentMode = 'initial';
    const initModes: string[] = [];
    const plugin: Plugin = {
      metadata: { name: 'custom-plugin', version: '1.0.0', priority: 50 },
      onInit: vi.fn().mockImplementation(async (config) => {
        const mode = typeof config.mode === 'string' ? config.mode : 'unknown';
        initModes.push(mode);
        if (mode === 'broken') {
          throw new Error('broken init');
        }
        currentMode = mode;
      }),
      onDestroy: vi.fn().mockResolvedValue(undefined),
    };
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.updateConfig('custom-plugin', { mode: 'stable' });
    await expect(registry.updateConfig('custom-plugin', { mode: 'broken' })).rejects.toThrow('broken init');

    expect(currentMode).toBe('stable');
    expect(registry.getConfig('custom-plugin')).toEqual({ mode: 'stable' });
    expect(initModes).toEqual(['stable', 'broken', 'stable']);
  });

  it('rolls hot-reload plugins back to the previous config when in-place updates fail', async () => {
    let currentMode = 'initial';
    const reloadModes: string[] = [];
    const plugin: Plugin = {
      metadata: { name: 'custom-plugin', version: '1.0.0', priority: 50 },
      onInit: vi.fn().mockImplementation(async (config) => {
        currentMode = String(config.mode ?? 'initial');
      }),
      onConfigChange: vi.fn().mockImplementation(async (config) => {
        const mode = String(config.mode ?? 'unknown');
        reloadModes.push(mode);
        if (mode === 'broken') {
          throw new Error('broken reload');
        }
        currentMode = mode;
      }),
      onDestroy: vi.fn().mockResolvedValue(undefined),
    };
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.updateConfig('custom-plugin', { mode: 'stable' });
    await expect(registry.updateConfig('custom-plugin', { mode: 'broken' })).rejects.toThrow('broken reload');

    expect(currentMode).toBe('stable');
    expect(reloadModes).toEqual(['broken', 'stable']);
    expect(registry.getConfig('custom-plugin')).toEqual({ mode: 'stable' });
  });

  it('records config revision history with metadata and current revision lookup', async () => {
    const registry = new PluginRegistry();
    registry.register(createMockPlugin('custom-plugin', 50));

    const initial = registry.primeConfig('custom-plugin', { mode: 'bootstrap' }, {
      source: 'bootstrap',
      changeSummary: 'Initial bootstrap config',
    });
    const updated = await registry.updateConfig('custom-plugin', { mode: 'steady' }, {
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enabled steady mode',
    });

    const history = registry.getConfigHistory('custom-plugin');
    expect(history).toHaveLength(2);
    expect(history[0]).toMatchObject({
      id: initial.id,
      source: 'bootstrap',
      changeSummary: 'Initial bootstrap config',
      baseRevisionId: null,
      rollbackTargetId: null,
      config: { mode: 'bootstrap' },
    });
    expect(history[1]).toMatchObject({
      id: updated.id,
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enabled steady mode',
      baseRevisionId: initial.id,
      rollbackTargetId: null,
      config: { mode: 'steady' },
    });
    expect(registry.getConfigRevision('custom-plugin', updated.id)).toMatchObject({
      id: updated.id,
      config: { mode: 'steady' },
    });
    expect(registry.getCurrentConfigRevision('custom-plugin')).toMatchObject({
      id: updated.id,
      sequence: 2,
    });
  });

  it('does not record a new config revision when reinitialization fails', async () => {
    const plugin: Plugin = {
      metadata: { name: 'custom-plugin', version: '1.0.0', priority: 50 },
      onInit: vi.fn().mockImplementation(async (config) => {
        if (config.mode === 'broken') {
          throw new Error('broken init');
        }
      }),
      onDestroy: vi.fn().mockResolvedValue(undefined),
    };
    const registry = new PluginRegistry();
    registry.register(plugin);

    await registry.updateConfig('custom-plugin', { mode: 'stable' }, { source: 'admin-api' });
    await expect(
      registry.updateConfig('custom-plugin', { mode: 'broken' }, { source: 'admin-api' }),
    ).rejects.toThrow('broken init');

    const history = registry.getConfigHistory('custom-plugin');
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({
      source: 'admin-api',
      config: { mode: 'stable' },
    });
    expect(registry.getCurrentConfigRevision('custom-plugin')).toMatchObject({
      config: { mode: 'stable' },
    });
  });
});
