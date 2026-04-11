import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import {
  registerLoggingSink,
  unregisterLoggingSink,
} from '../../../../src/plugins/logging.plugin.js';
import { runLoggingPreflight } from '../../../../src/plugins/logging/preflight.js';

function createTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-preflight-'));
}

async function createHttpIntake(status = 202) {
  const requests: Array<{ path: string; body: string }> = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      requests.push({
        path: req.url ?? '/',
        body: Buffer.concat(chunks).toString(),
      });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to start test intake');
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    requests,
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

function allowInternalTarget(url: string): { url: string; allowInternalTargets: true } {
  return {
    url,
    allowInternalTargets: true,
  };
}

afterEach(() => {
  delete process.env.MISSING_PREFLIGHT_TOKEN;
});

describe('logging preflight', () => {
  it('passes healthy reusable, spillover, and connectivity checks without leaking secrets', async () => {
    const intake = await createHttpIntake(202);
    const spilloverPath = createTempDir();

    const result = await runLoggingPreflight({
      storedConfig: {},
      request: {
        config: {
          preset: 'service',
          outputs: {
            stdout: { enabled: false },
            http: [
              {
                id: 'primary-http',
                ...allowInternalTarget(`${intake.url}/http`),
                auth: {
                  type: 'header',
                  header: 'x-api-key',
                  value: 'super-secret-token',
                },
              },
            ],
            otlp: [
              {
                id: 'primary-otlp',
                ...allowInternalTarget(`${intake.url}/otlp`),
                protocol: 'http/json',
              },
            ],
            sinks: [
              {
                id: 'buffered-main',
                type: 'buffered-http',
                config: {
                  ...allowInternalTarget(`${intake.url}/sink`),
                },
              },
            ],
          },
          delivery: {
            spillover: {
              enabled: true,
              path: spilloverPath,
            },
          },
          remoteDefaults: {
            http: {
              headers: {
                'x-team': 'ops',
              },
            },
          },
          templates: {
            delivery: {
              buffered: {
                queue: {
                  maxItems: 100,
                },
              },
            },
            outputs: {
              http: {
                shared: {
                  headers: {
                    'x-template': 'enabled',
                  },
                },
              },
            },
          },
        },
      },
    });

    expect(result.ok).toBe(true);
    expect(result.categories.validation.status).toBe('pass');
    expect(result.categories.reusable.status).toBe('pass');
    expect(result.categories.spillover.status).toBe('pass');
    expect(result.categories.connectivity.status).toBe('pass');
    expect(result.summary.connectivityChecksRun).toBe(3);
    expect(result.categories.reusable.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({
        label: 'Delivery template: buffered',
        status: 'pass',
      }),
      expect.objectContaining({
        label: 'HTTP template: shared',
        status: 'pass',
      }),
    ]));
    expect(intake.requests).toHaveLength(3);
    expect(JSON.stringify(result)).not.toContain('super-secret-token');

    await intake.close();
  });

  it('reports failing secret, spillover, and connectivity checks', async () => {
    const closedIntake = await createHttpIntake(202);
    const closedUrl = `${closedIntake.url}/closed`;
    await closedIntake.close();

    const blockingFile = path.join(createTempDir(), 'spillover-file');
    fs.writeFileSync(blockingFile, 'not-a-directory', 'utf8');

    const result = await runLoggingPreflight({
      storedConfig: {},
      request: {
        config: {
          preset: 'service',
          outputs: {
            stdout: { enabled: false },
            http: [
              {
                id: 'broken-http',
                ...allowInternalTarget(closedUrl),
              },
            ],
          },
          delivery: {
            spillover: {
              enabled: true,
              path: path.join(blockingFile, 'nested'),
            },
          },
          remoteDefaults: {
            http: {
              auth: {
                type: 'bearer',
                tokenEnv: 'MISSING_PREFLIGHT_TOKEN',
              },
            },
          },
        },
      },
    });

    expect(result.ok).toBe(false);
    expect(result.categories.reusable.status).toBe('fail');
    expect(result.categories.spillover.status).toBe('fail');
    expect(result.categories.connectivity.status).toBe('skip');
    expect(result.summary.failed).toBeGreaterThanOrEqual(3);
    expect(result.summary.connectivityChecksRun).toBe(0);
    expect(result.summary.connectivityChecksSkipped).toBe(1);
    expect(result.categories.reusable.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ summary: expect.stringContaining('need attention') }),
    ]));
    expect(result.categories.spillover.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({ summary: expect.stringContaining('not writable') }),
    ]));
    expect(result.categories.connectivity.checks).toEqual(expect.arrayContaining([
      expect.objectContaining({
        status: 'skip',
        summary: expect.stringContaining('need attention'),
      }),
    ]));
  });

  it('counts connectivity-disabled destinations as skipped probes', async () => {
    const result = await runLoggingPreflight({
      storedConfig: {},
      request: {
        includeConnectivity: false,
        config: {
          outputs: {
            stdout: { enabled: false },
            http: [
              {
                id: 'primary-http',
                url: 'https://logs.example.com/intake',
              },
            ],
            otlp: [
              {
                id: 'primary-otlp',
                url: 'https://collector.example.com/v1/logs',
                protocol: 'http/json',
              },
            ],
          },
        },
      },
    });

    expect(result.summary.connectivityChecksRun).toBe(0);
    expect(result.summary.connectivityChecksSkipped).toBe(2);
    expect(result.categories.connectivity.checks).toEqual([
      expect.objectContaining({
        id: 'connectivity-disabled',
        status: 'skip',
      }),
    ]);
  });

  it('does not count unsupported sink preflight skips as executed connectivity probes', async () => {
    registerLoggingSink({
      type: 'noop-previewless',
      validate: () => {},
      create: () => {
        throw new Error('unreachable in preflight');
      },
    });

    try {
      const result = await runLoggingPreflight({
        storedConfig: {},
        request: {
          config: {
            outputs: {
              stdout: { enabled: false },
              sinks: [
                {
                  id: 'custom-sink',
                  type: 'noop-previewless',
                },
              ],
            },
          },
        },
      });

      expect(result.summary.connectivityChecksRun).toBe(0);
      expect(result.summary.connectivityChecksSkipped).toBe(1);
      expect(result.categories.connectivity.checks).toEqual(expect.arrayContaining([
        expect.objectContaining({
          id: 'connectivity-default-sink-custom-sink',
          status: 'skip',
        }),
      ]));
    } finally {
      unregisterLoggingSink('noop-previewless');
    }
  });
});
