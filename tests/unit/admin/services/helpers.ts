import { vi } from 'vitest';
import type { PlugCoreConfig } from '../../../../src/config/schema.js';
import type { Plugin } from '../../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../../src/plugins/registry.js';

export function createMockPlugin(name = 'logging', priority = 90): Plugin {
  return {
    metadata: {
      name,
      version: '1.0.0',
      description: `${name} plugin`,
      priority,
    },
    onInit: vi.fn().mockResolvedValue(undefined),
    onDestroy: vi.fn().mockResolvedValue(undefined),
    getRuntimeState: vi.fn(() => ({ mode: 'ok' })),
    controlRuntime: vi.fn(async (action, payload) => ({ ok: true, action, payload })),
  };
}

export function createBaseConfig(): PlugCoreConfig {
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

export async function createRegistryWithLogging(plugin = createMockPlugin('logging')): Promise<{
  registry: PluginRegistry;
  plugin: Plugin;
}> {
  const registry = new PluginRegistry();
  registry.register(plugin);
  await registry.updateConfig('logging', { preset: 'service' });
  return { registry, plugin };
}
