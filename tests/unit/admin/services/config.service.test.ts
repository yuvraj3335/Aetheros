import { describe, expect, it, vi } from 'vitest';
import {
  buildRuntimeConfigUpdateRequest,
  createConfigService,
  resolveRuntimeConfigUpdate,
} from '../../../../src/admin/services/config.js';
import { createBaseConfig, createRegistryWithLogging } from './helpers.js';

describe('config service', () => {
  it('returns a merged config snapshot with public plugin config views', async () => {
    const { registry, plugin } = await createRegistryWithLogging();
    plugin.getPublicConfig = vi.fn(() => ({
      token: '[REDACTED]',
    }));

    const service = createConfigService({
      registry,
      config: createBaseConfig(),
      getRules: () => [],
      proxyConfigUpdater: vi.fn(),
    });

    expect(service.getConfig()).toMatchObject({
      plugins: {
        logging: {
          config: {
            token: '[REDACTED]',
          },
        },
      },
    });
  });

  it('updates proxy timeout through the injected runtime updater', async () => {
    const { registry } = await createRegistryWithLogging();
    const config = createBaseConfig();
    const proxyConfigUpdater = vi.fn().mockResolvedValue(undefined);
    const service = createConfigService({
      registry,
      config,
      getRules: () => [],
      proxyConfigUpdater,
    });

    await expect(service.updateRuntimeConfig({ timeout: 5000 })).resolves.toMatchObject({
      ok: true,
      config: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(proxyConfigUpdater).toHaveBeenCalledWith({ timeout: 5000 });
    expect(config.proxy.timeout).toBe(5000);
  });

  it('shares the runtime config path rule with the CLI helper', () => {
    const body = buildRuntimeConfigUpdateRequest('proxy.timeout', '5000');
    expect(resolveRuntimeConfigUpdate(body)).toEqual({ timeout: 5000 });
    expect(() => buildRuntimeConfigUpdateRequest('plugins.logging.level', 'debug')).toThrow(
      'Only proxy.timeout can be updated at runtime',
    );
  });
});
