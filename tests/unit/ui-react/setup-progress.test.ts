import { describe, expect, it } from 'vitest';
import { getCapabilityCatalog } from '../../../src/ui/capabilities.js';
import { buildSetupProgress } from '../../../src/ui/react-app/src/lib/setup-progress.js';

describe('setup progress helper', () => {
  it('prioritizes remote destinations after upstream and local outputs are configured', () => {
    const progress = buildSetupProgress({
      config: {
        server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: 'http://127.0.0.1:8080', timeout: 30000, changeOrigin: true, xfwd: true },
        admin: { port: 9090, enabled: true },
        plugins: {
          logging: {
            enabled: true,
            priority: 90,
            config: {
              preset: 'service',
              outputs: {
                stdout: {
                  enabled: true,
                  format: 'json',
                },
              },
            },
          },
        },
        rules: [],
      },
      rules: [],
      capabilities: getCapabilityCatalog(),
    });

    expect(progress.percentComplete).toBe(40);
    expect(progress.recommendation).toMatchObject({
      title: 'Remote destinations',
      capabilityId: 'destination-workflows',
    });
    expect(progress.recommendation?.message).toContain('no remote destinations');
  });

  it('marks privacy and rules complete when explicit controls exist', () => {
    const progress = buildSetupProgress({
      config: {
        server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
        proxy: { target: 'http://127.0.0.1:8080', timeout: 30000, changeOrigin: true, xfwd: true },
        admin: { port: 9090, enabled: true },
        plugins: {
          logging: {
            enabled: true,
            priority: 90,
            config: {
              preset: 'service',
              outputs: {
                stdout: {
                  enabled: true,
                  format: 'json',
                },
                http: [
                  {
                    id: 'primary-http',
                    url: 'https://logs.example.com/v1/input',
                  },
                ],
              },
              redaction: {
                headers: ['authorization'],
              },
            },
          },
        },
        rules: [
          {
            id: 'rule-checkout',
            enabled: true,
            plugin: 'logging',
            match: {
              path: '/checkout',
            },
            config: {},
          },
        ],
      },
      rules: [
        {
          id: 'rule-checkout',
          enabled: true,
          plugin: 'logging',
          match: {
            path: '/checkout',
          },
          config: {},
          stats: {
            totalMatches: 0,
            lastMatchAt: null,
          },
          deliverySummary: {
            hasOverrides: false,
            outputs: [],
          },
        },
      ],
      capabilities: getCapabilityCatalog(),
    });

    expect(progress.percentComplete).toBe(100);
    expect(progress.recommendation).toBeNull();
  });
});
