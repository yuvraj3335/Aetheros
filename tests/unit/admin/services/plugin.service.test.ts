import { describe, expect, it, vi } from 'vitest';
import { createConfigHistoryService } from '../../../../src/admin/services/config-history.js';
import { createPluginService } from '../../../../src/admin/services/plugins.js';
import { createBaseConfig, createRegistryWithLogging } from './helpers.js';

describe('plugin service', () => {
  it('returns plugin detail with config history summary', async () => {
    const { registry, plugin } = await createRegistryWithLogging();
    plugin.getPublicConfig = vi.fn(() => ({ token: '[REDACTED]' }));
    const configHistory = createConfigHistoryService({ registry });
    const service = createPluginService({
      registry,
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
    const { registry } = await createRegistryWithLogging();
    const config = createBaseConfig();
    const configHistory = createConfigHistoryService({ registry });
    const service = createPluginService({ registry, config }, configHistory);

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
    const { registry, plugin } = await createRegistryWithLogging();
    (plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce('runtime offline');
    const configHistory = createConfigHistoryService({ registry });
    const service = createPluginService({
      registry,
      config: createBaseConfig(),
    }, configHistory);

    await expect(service.runRuntimeAction('logging', 'pause', { channel: 'default' })).rejects.toMatchObject({
      statusCode: 400,
      message: 'Failed to execute runtime action: runtime offline',
    });
  });
});
