import { describe, expect, it, vi } from 'vitest';
import { createConfigHistoryService } from '../../../../src/admin/services/config-history.js';
import { createPluginService } from '../../../../src/admin/services/plugins.js';
import { createBaseConfig, createPluginCatalogWithLogging } from './helpers.js';

describe('plugin service', () => {
  it('returns plugin detail with config history summary', () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    plugin.getPublicConfig = vi.fn(() => ({ token: '[REDACTED]' }));
    const configHistory = createConfigHistoryService({ plugins });
    const service = createPluginService({
      plugins,
      config: createBaseConfig(),
    }, configHistory);

    expect(service.getPluginDetail('logging')).toMatchObject({
      name: 'logging',
      config: { token: '[REDACTED]' },
      configHistory: {
        currentRevisionId: 'logging-cfg-1',
        totalRevisions: 1,
      },
    });
  });

  it('updates config and rollback flows through the registry-backed history service', async () => {
    const { plugins } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    const configHistory = createConfigHistoryService({ plugins });
    const service = createPluginService({ plugins, config }, configHistory);

    await expect(service.updatePluginConfig('logging', { preset: 'dev', level: 'debug' })).resolves.toMatchObject({
      ok: true,
      revision: expect.objectContaining({
        id: 'logging-cfg-2',
      }),
      configHistory: expect.objectContaining({
        currentRevisionId: 'logging-cfg-2',
      }),
    });
    expect(config.plugins.logging?.config).toEqual({ preset: 'dev', level: 'debug' });

    await expect(service.rollbackConfig('logging', 'logging-cfg-1', {
      actor: 'operator-ui',
      changeSummary: 'Restore service preset',
    })).resolves.toMatchObject({
      ok: true,
      rolledBackToRevisionId: 'logging-cfg-1',
      revision: expect.objectContaining({
        id: 'logging-cfg-3',
        rollbackTargetId: 'logging-cfg-1',
      }),
    });
    expect(config.plugins.logging?.config).toEqual({ preset: 'service' });
  });

  it('wraps runtime action failures with service-safe error messages', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce('runtime offline');
    const configHistory = createConfigHistoryService({ plugins });
    const service = createPluginService({
      plugins,
      config: createBaseConfig(),
    }, configHistory);

    await expect(service.runRuntimeAction('logging', 'pause', { channel: 'default' })).rejects.toMatchObject({
      statusCode: 400,
      message: 'Failed to execute runtime action: runtime offline',
    });
  });

  it('serializes 10 concurrent plugin config mutations so later updates are not overwritten by slower earlier ones', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    const config = createBaseConfig();
    const configHistory = createConfigHistoryService({ plugins });
    const service = createPluginService({ plugins, config }, configHistory);
    const updateConfig = plugin.updateConfig;
    let firstRelease!: () => void;
    let firstStarted!: () => void;
    const firstStartedPromise = new Promise<void>((resolve) => {
      firstStarted = resolve;
    });
    const firstBlocked = new Promise<void>((resolve) => {
      firstRelease = resolve;
    });
    let callCount = 0;

    plugin.updateConfig = vi.fn(async (nextConfig, metadata) => {
      callCount += 1;
      if (callCount === 1) {
        firstStarted();
        await firstBlocked;
      }
      return updateConfig(nextConfig, metadata);
    });

    const expectedLevels = Array.from({ length: 10 }, (_, index) => `debug-${index}`);
    const first = service.updatePluginConfig('logging', { preset: 'service', level: expectedLevels[0] });
    await firstStartedPromise;
    const remaining = expectedLevels.slice(1).map((level) => service.updatePluginConfig('logging', {
      preset: 'service',
      level,
    }));
    firstRelease();

    const responses = await Promise.all([first, ...remaining]);

    expect(responses).toHaveLength(expectedLevels.length);
    expect(config.plugins.logging?.config).toEqual({ preset: 'service', level: expectedLevels.at(-1) });
    expect(configHistory.getSummary('logging')).toMatchObject({
      currentRevisionId: 'logging-cfg-11',
      totalRevisions: 11,
    });
    expect(plugin.updateConfig).toHaveBeenCalledTimes(expectedLevels.length);
  });
});
