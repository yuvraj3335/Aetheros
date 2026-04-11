import { describe, expect, it, vi } from 'vitest';
import { createConfigHistoryService } from '../../../../src/admin/services/config-history.js';
import type { PluginConfig } from '../../../../src/plugins/plugin.interface.js';
import { createPluginCatalogWithLogging } from './helpers.js';

describe('config history service', () => {
  it('lists redacted revision history and diff details', async () => {
    const { plugins, plugin } = createPluginCatalogWithLogging();
    plugin.getPublicConfig = vi.fn((config?: PluginConfig) => {
      const cfg = (config ?? {}) as Record<string, unknown>;
      const outputs = cfg.outputs as { http?: Array<{ auth?: { value?: string } }> } | undefined;
      return {
        preset: cfg.preset,
        level: cfg.level,
        authValue: outputs?.http?.[0]?.auth?.value ? '[REDACTED]' : undefined,
      };
    });

    await plugin.updateConfig({
      preset: 'service',
      level: 'debug',
      outputs: {
        http: [
          {
            id: 'primary-http',
            url: 'https://logs.example.com/intake',
            auth: {
              type: 'header',
              header: 'x-api-key',
              value: 'secret-token',
            },
          },
        ],
      },
    }, {
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enable debug logging',
    });

    const service = createConfigHistoryService({ plugins });
    const history = service.listHistory('logging');
    const diff = service.getDiff('logging', 'logging-cfg-1', 'current');

    expect(history.currentRevisionId).toBe('logging-cfg-2');
    expect(history.revisions[0]).toMatchObject({
      id: 'logging-cfg-2',
      source: 'operator-ui',
      actor: 'operator-ui',
      changeSummary: 'Enable debug logging',
      isCurrent: true,
    });
    expect(diff.entries).toEqual(expect.arrayContaining([
      expect.objectContaining({ path: 'level', kind: 'added', after: 'debug' }),
      expect.objectContaining({ path: 'authValue', kind: 'added', after: '[REDACTED]' }),
    ]));
    expect(JSON.stringify(diff)).not.toContain('secret-token');
  });
});
