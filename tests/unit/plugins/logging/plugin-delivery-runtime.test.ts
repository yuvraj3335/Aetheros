import fs from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLoggingPlugin,
  listLoggingSinkTypes,
  listLoggingVendorProfileTypes,
  registerLoggingProcessor,
  registerLoggingSink,
  registerLoggingVendorProfile,
  unregisterLoggingProcessor,
  unregisterLoggingVendorProfile,
} from '../../../../src/plugins/logging.plugin.js';
import {
  createMockContext,
  createTempDir,
  resetLoggingPluginTestState,
  type RuntimeState,
} from './plugin-test-helpers.js';

describe('logging plugin delivery runtime', () => {
  beforeEach(() => {
    resetLoggingPluginTestState();
  });

  it('exposes delivery runtime state for remote destinations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
    });

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.channels.default.delivery).toEqual(expect.objectContaining({
      shutdownFlushTimeoutMs: 5_000,
    }));
    expect(runtime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      sentEvents: 1,
    }));
    expect(runtime?.channels.default.remote.http.supportedActions).toEqual(
      expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
    );
    expect(runtime?.channels.default.remote.otlp).toEqual(expect.objectContaining({
      destinations: [],
      supportedActions: expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
    }));

    await plugin.onDestroy?.();
  });

  it('exposes resolved template/default metadata in runtime state', async () => {
    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            template: 'datadogShared',
          },
        ],
        otlp: [
          {
            id: 'collector-main',
            template: 'collectorShared',
          },
        ],
        sinks: [
          {
            id: 'splunk-main',
            template: 'splunkBuffered',
          },
        ],
      },
      remoteDefaults: {
        http: {
          timeoutMs: 4000,
          headers: {
            'x-default-header': 'default',
          },
          tls: {
            verify: false,
            ca: 'HTTP CA DATA',
            serverName: 'collector.internal',
          },
        },
        otlp: {
          timeoutMs: 6000,
          headers: {
            'x-tenant': 'platform',
          },
          tls: {
            verify: false,
            ca: 'OTLP CA DATA',
            serverName: 'collector.internal',
          },
        },
        sinks: {
          'buffered-http': {
            profile: 'splunk-hec',
            config: {
              tls: {
                verify: false,
                ca: 'SINK CA DATA',
              },
            },
          },
        },
      },
      templates: {
        delivery: {
          buffered: {
            batch: {
              maxItems: 25,
            },
          },
        },
        outputs: {
          http: {
            datadogShared: {
              profile: 'datadog',
              url: 'https://logs.example.com/api/v2/logs',
              datadog: {
                apiKey: 'dd-template-key',
              },
              profileConfig: {
                source: 'aetheros',
              },
              tls: {
                cert: 'HTTP CLIENT CERT',
                key: 'HTTP CLIENT KEY',
              },
            },
          },
          otlp: {
            collectorShared: {
              url: 'https://collector.example.com/v1/logs',
              resourceAttributes: {
                'service.namespace': 'platform',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              type: 'buffered-http',
              config: {
                url: 'https://logs.example.com/services/collector/event',
                auth: {
                  type: 'header',
                  header: 'authorization',
                  scheme: 'Splunk',
                  value: 'sink-secret',
                },
                tls: {
                  cert: 'SINK CLIENT CERT',
                  key: 'SINK CLIENT KEY',
                  serverName: 'sink.internal',
                },
              },
            },
          },
        },
      },
      delivery: {
        template: 'buffered',
      },
    });

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.channels.default.delivery).toEqual(expect.objectContaining({
      template: 'buffered',
      batch: expect.objectContaining({
        maxItems: 25,
      }),
    }));
    expect(runtime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      tls: {
        verify: false,
        serverName: 'collector.internal',
        customCa: true,
        mtls: true,
        sources: {
          ca: 'inline',
          cert: 'inline',
          key: 'inline',
        },
      },
      template: 'datadogShared',
      defaultsApplied: true,
      resolvedConfig: expect.objectContaining({
        timeoutMs: 4000,
        profileConfig: expect.objectContaining({
          source: 'aetheros',
        }),
        headers: {
          'x-default-header': 'default',
          'dd-api-key': '[REDACTED]',
        },
      }),
    }));
    expect(runtime?.channels.default.remote.otlp.destinations[0]).toEqual(expect.objectContaining({
      id: 'collector-main',
      tls: {
        verify: false,
        serverName: 'collector.internal',
        customCa: true,
        mtls: false,
        sources: {
          ca: 'inline',
        },
      },
      template: 'collectorShared',
      defaultsApplied: true,
      resolvedConfig: expect.objectContaining({
        timeoutMs: 6000,
        headers: {
          'x-tenant': 'platform',
        },
        resourceAttributes: {
          'service.namespace': 'platform',
        },
      }),
    }));
    expect(runtime?.channels.default.remote.sinks[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      template: 'splunkBuffered',
      defaultsApplied: true,
      destinations: [
        expect.objectContaining({
          tls: {
            verify: false,
            serverName: 'sink.internal',
            customCa: true,
            mtls: true,
            sources: {
              ca: 'inline',
              cert: 'inline',
              key: 'inline',
            },
          },
        }),
      ],
    }));

    await plugin.onDestroy?.();
  });

  it('surfaces secret reference posture for destinations and reusable config in runtime state', async () => {
    const originalEnv = {
      MISSING_HTTP_TOKEN: process.env.MISSING_HTTP_TOKEN,
      MISSING_DEFAULT_TOKEN: process.env.MISSING_DEFAULT_TOKEN,
      MISSING_TEMPLATE_TOKEN: process.env.MISSING_TEMPLATE_TOKEN,
    };
    delete process.env.MISSING_HTTP_TOKEN;
    delete process.env.MISSING_DEFAULT_TOKEN;
    delete process.env.MISSING_TEMPLATE_TOKEN;

    const plugin = createLoggingPlugin();
    try {
      await plugin.onInit!({
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'remote-main',
              url: 'https://logs.example.com/intake',
              auth: {
                type: 'bearer',
                tokenEnv: 'MISSING_HTTP_TOKEN',
              },
            },
          ],
        },
        remoteDefaults: {
          http: {
            auth: {
              type: 'bearer',
              tokenEnv: 'MISSING_DEFAULT_TOKEN',
            },
          },
        },
        templates: {
          outputs: {
            http: {
              sharedTemplate: {
                url: 'https://logs.example.com/intake',
                auth: {
                  type: 'bearer',
                  tokenEnv: 'MISSING_TEMPLATE_TOKEN',
                },
              },
            },
          },
        },
      });

      const runtime = plugin.getRuntimeState?.() as RuntimeState;
      expect(runtime.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        id: 'remote-main',
        health: 'degraded',
        secretPosture: expect.objectContaining({
          status: 'degraded',
          ready: false,
          issueCount: 1,
        }),
      }));
      expect(runtime.secretReferenceHealth).toMatchObject({
        summary: expect.objectContaining({
          status: 'degraded',
          totalEntries: 4,
          degradedEntries: 4,
        }),
        reusable: expect.objectContaining({
          remoteDefaults: expect.objectContaining({
            http: expect.objectContaining({
              ready: false,
              components: expect.arrayContaining([
                expect.objectContaining({
                  component: 'auth',
                }),
              ]),
            }),
          }),
          templates: expect.objectContaining({
            outputs: expect.objectContaining({
              http: expect.objectContaining({
                sharedTemplate: expect.objectContaining({
                  ready: false,
                  components: expect.arrayContaining([
                    expect.objectContaining({
                      component: 'auth',
                    }),
                  ]),
                }),
              }),
            }),
          }),
        }),
      });
    } finally {
      await plugin.onDestroy?.();
      process.env.MISSING_HTTP_TOKEN = originalEnv.MISSING_HTTP_TOKEN;
      process.env.MISSING_DEFAULT_TOKEN = originalEnv.MISSING_DEFAULT_TOKEN;
      process.env.MISSING_TEMPLATE_TOKEN = originalEnv.MISSING_TEMPLATE_TOKEN;
    }
  });

  it('supports runtime delivery controls for configured remote destinations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    const pause = await plugin.controlRuntime?.('pause', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });
    expect(pause).toEqual(expect.objectContaining({
      ok: true,
      action: 'pause',
      channel: 'default',
      transport: 'http',
    }));

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    const pausedRuntime = plugin.getRuntimeState?.() as RuntimeState;
    expect(pausedRuntime?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      paused: true,
      health: 'paused',
      queueSize: 1,
    }));

    const resume = await plugin.controlRuntime?.('resume', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });
    expect(resume?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const diagnostic = await plugin.controlRuntime?.('test', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });
    expect(diagnostic?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    await plugin.onDestroy?.();
  });

  it('exposes spillover runtime state and supports replay and purge controls', async () => {
    const spilloverPath = createTempDir();
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();

    try {
      fetchMock.mockResolvedValueOnce(new Response('collector down', { status: 503 }));

      await plugin.onInit!({
        outputs: {
          stdout: { enabled: false },
          http: [
            {
              id: 'remote-main',
              url: 'https://logs.example.com/intake',
            },
          ],
        },
        delivery: {
          batch: {
            maxItems: 1,
            flushIntervalMs: 60_000,
          },
          retry: {
            maxAttempts: 1,
            initialDelayMs: 1,
            maxDelayMs: 1,
          },
          spillover: {
            enabled: true,
            path: spilloverPath,
            maxItems: 10,
            maxBytes: 1_000_000,
          },
        },
      });

      const { ctx } = createMockContext();
      await plugin.onResponse!(ctx);

      await expect.poll(() => (plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        id: 'remote-main',
        spillover: expect.objectContaining({
          enabled: true,
          storedItems: 1,
          spooledEvents: 1,
        }),
      }));

      const runtime = plugin.getRuntimeState?.() as RuntimeState;
      expect(runtime?.channels.default.delivery).toEqual(expect.objectContaining({
        spillover: expect.objectContaining({
          enabled: true,
          path: spilloverPath,
        }),
      }));
      expect(runtime?.channels.default.remote.summary).toEqual(expect.objectContaining({
        totalSpooledItems: 1,
        pressurePolicy: expect.objectContaining({
          queueFullBehavior: 'spill-then-drop',
        }),
      }));
      expect(runtime?.spilloverOperations).toEqual(expect.objectContaining({
        summary: expect.objectContaining({
          status: 'backlogged',
          totalSpooledItems: 1,
          backloggedDestinations: 1,
        }),
        channels: expect.objectContaining({
          default: expect.objectContaining({
            queueFullBehavior: 'spill-then-drop',
            transports: expect.objectContaining({
              http: expect.objectContaining({
                backloggedDestinations: 1,
                destinations: expect.arrayContaining([
                  expect.objectContaining({
                    id: 'remote-main',
                    status: 'backlogged',
                    actions: expect.objectContaining({
                      canReplay: true,
                      canPurge: true,
                      requiresPurgeConfirmation: true,
                    }),
                    spillover: expect.objectContaining({
                      path: expect.stringContaining('remote-main'),
                      scope: expect.objectContaining({
                        channel: 'default',
                        transport: 'http',
                        destinationId: 'remote-main',
                      }),
                      oldestStoredAt: expect.any(String),
                      newestStoredAt: expect.any(String),
                      remainingItems: 9,
                      purgeOnStartup: false,
                    }),
                  }),
                ]),
              }),
            }),
          }),
        }),
      }));
      expect(runtime?.channels.default.remote.http.supportedActions).toEqual(
        expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
      );

      await expect(plugin.controlRuntime?.('purge', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      })).rejects.toThrow('confirmPurge=true');

      const purge = await plugin.controlRuntime?.('purge', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
        confirmPurge: true,
      });
      expect(purge).toEqual(expect.objectContaining({
        ok: true,
        action: 'purge',
        transport: 'http',
      }));
      expect((plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        spillover: expect.objectContaining({
          storedItems: 0,
          purgedEvents: 1,
        }),
      }));

      fetchMock.mockResolvedValueOnce(new Response('collector still down', { status: 503 }));

      const { ctx: retryCtx } = createMockContext({
        id: 'req-replay',
        correlationId: 'corr-replay',
      });
      await plugin.onResponse!(retryCtx);

      await expect.poll(() => (plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0].spillover.storedItems).toBe(1);

      fetchMock.mockResolvedValueOnce(new Response('{}', { status: 202 }));

      const replay = await plugin.controlRuntime?.('replay', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      });
      expect(replay).toEqual(expect.objectContaining({
        ok: true,
        action: 'replay',
        transport: 'http',
      }));

      await vi.waitFor(() => {
        expect(fetchMock).toHaveBeenCalledTimes(3);
      });

      expect((plugin.getRuntimeState?.() as RuntimeState)?.channels.default.remote.http.destinations[0]).toEqual(expect.objectContaining({
        sentEvents: 1,
        spillover: expect.objectContaining({
          storedItems: 0,
          replayedEvents: 1,
        }),
      }));
    } finally {
      await plugin.onDestroy?.();
      fs.rmSync(spilloverPath, { recursive: true, force: true });
    }
  });

  it('summarizes delivery health and fail-open pressure for paused destinations', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
      delivery: {
        queue: {
          maxItems: 10,
          maxBytes: 10_000,
          overflow: 'block',
        },
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    await plugin.controlRuntime?.('pause', {
      channel: 'default',
      transport: 'http',
      destinationId: 'remote-main',
    });

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    const runtime = plugin.getRuntimeState?.() as RuntimeState;
    expect(runtime?.deliveryHealth).toEqual(expect.objectContaining({
      overallHealth: 'paused',
      pressure: 'saturated',
      channels: expect.objectContaining({
        default: expect.objectContaining({
          overallHealth: 'paused',
          pressure: 'saturated',
          totalDestinations: 1,
          totalQueueSize: 1,
          pressurePolicy: expect.objectContaining({
            overflow: 'block',
            requestPathBehavior: 'bounded-block',
            blockTimeoutMs: 250,
            queueFullBehavior: 'flush-then-drop',
          }),
          transports: expect.objectContaining({
            http: expect.objectContaining({
              overallHealth: 'paused',
              pressure: 'saturated',
              pausedDestinations: 1,
              destinations: [
                expect.objectContaining({
                  id: 'remote-main',
                  pressure: 'saturated',
                  queueSize: 1,
                }),
              ],
            }),
          }),
        }),
      }),
    }));
    expect(runtime?.channels.default.remote.summary).toEqual(expect.objectContaining({
      overallHealth: 'paused',
      pressure: 'saturated',
      pressurePolicy: expect.objectContaining({
        overflow: 'block',
        requestPathBehavior: 'bounded-block',
        blockTimeoutMs: 250,
        queueFullBehavior: 'flush-then-drop',
      }),
    }));

    await plugin.onDestroy?.();
  });

  it('supports configurable buffered-http sinks with vendor profiles and sink runtime controls', async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response('{}', { status: 202 }));
    vi.stubGlobal('fetch', fetchMock);

    registerLoggingVendorProfile({
      type: 'splunk-hec-custom',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          source: typeof config.source === 'string' ? config.source : 'aetheros',
        };
      },
    });

    expect(listLoggingSinkTypes().builtIn).toContain('buffered-http');
    expect(listLoggingVendorProfileTypes().custom).toContain('splunk-hec-custom');

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'splunk-main',
            type: 'buffered-http',
            profile: 'splunk-hec-custom',
            config: {
              url: 'https://logs.example.com/services/collector/event',
              profileConfig: {
                source: 'orders-api',
              },
            },
          },
        ],
      },
      delivery: {
        batch: {
          maxItems: 10,
          flushIntervalMs: 60_000,
        },
      },
    });

    const pause = await plugin.controlRuntime?.('pause', {
      channel: 'default',
      sinkId: 'splunk-main',
    });
    expect(pause).toEqual(expect.objectContaining({
      ok: true,
      action: 'pause',
      channel: 'default',
      sinkId: 'splunk-main',
    }));

    const { ctx } = createMockContext();
    await plugin.onResponse!(ctx);

    const pausedRuntime = plugin.getRuntimeState?.() as RuntimeState;
    expect(pausedRuntime?.sinkRegistry.builtIn).toContain('buffered-http');
    expect(pausedRuntime?.vendorProfileRegistry.custom).toContain('splunk-hec-custom');
    expect(pausedRuntime?.channels.default.remote.sinks).toEqual([
      expect.objectContaining({
        id: 'splunk-main',
        type: 'buffered-http',
        profile: 'splunk-hec-custom',
        destinations: [expect.objectContaining({
          id: 'splunk-main',
          paused: true,
          queueSize: 1,
          health: 'paused',
        })],
      }),
    ]);

    const resume = await plugin.controlRuntime?.('resume', {
      channel: 'default',
      sinkId: 'splunk-main',
    });
    expect(resume?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    expect(payload[0]).toEqual({
      event: expect.objectContaining({
        msg: 'response sent',
        eventType: 'http.response',
      }),
      source: 'orders-api',
    });

    const diagnostic = await plugin.controlRuntime?.('test', {
      channel: 'default',
      sinkId: 'splunk-main',
    });
    expect(diagnostic?.ok).toBe(true);

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(2);
    });

    const updatedRuntime = plugin.getRuntimeState?.() as RuntimeState;
    expect(updatedRuntime?.channels.default.remote.sinks[0].supportedActions).toEqual(
      expect.arrayContaining(['pause', 'resume', 'flush', 'replay', 'purge', 'test']),
    );

    await plugin.onDestroy?.();
    unregisterLoggingVendorProfile('splunk-hec-custom');
  });

  it('keeps audit emission fail-open when a default sink enqueue rejects', async () => {
    const brokenEnqueue = vi.fn().mockRejectedValue(new Error('sink exploded'));
    registerLoggingSink({
      type: 'broken-sink',
      create() {
        return {
          enqueue: brokenEnqueue,
          async control(action) {
            return { action, destinations: [] };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [],
            };
          },
          async close() {},
        };
      },
    });

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'broken-default',
            type: 'broken-sink',
          },
        ],
      },
      audit: {
        enabled: true,
        include: {
          response: true,
        },
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          sinks: [],
        },
      },
    });

    const { ctx, logger } = createMockContext();
    await expect(plugin.onResponse!(ctx)).resolves.toBeUndefined();

    expect(brokenEnqueue).toHaveBeenCalledTimes(1);
    expect(logger.info).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'audit',
      eventType: 'http.response',
    }));
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      sinkId: 'broken-default',
      channel: 'http',
      eventType: 'http.response',
      err: expect.any(Error),
    }), 'Logging sink enqueue failed');

    await plugin.onDestroy?.();
  });

  it('keeps audit emission fail-open when a default processor throws', async () => {
    const auditEnqueue = vi.fn().mockResolvedValue(undefined);
    registerLoggingProcessor({
      type: 'broken-processor',
      create() {
        return {
          process() {
            throw new Error('processor exploded');
          },
        };
      },
    });
    registerLoggingSink({
      type: 'audit-collector',
      create() {
        return {
          enqueue: auditEnqueue,
          async control(action) {
            return { action, destinations: [] };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [],
            };
          },
          async close() {},
        };
      },
    });

    const plugin = createLoggingPlugin();
    await plugin.onInit!({
      outputs: {
        stdout: { enabled: true, format: 'json' },
      },
      processors: [
        {
          id: 'broken-default-processor',
          type: 'broken-processor',
        },
      ],
      audit: {
        enabled: true,
        include: {
          response: true,
        },
        processors: [],
        outputs: {
          stdout: { enabled: false },
          sinks: [
            {
              id: 'audit-collector',
              type: 'audit-collector',
            },
          ],
        },
      },
    });

    const { ctx, logger } = createMockContext();
    await expect(plugin.onResponse!(ctx)).resolves.toBeUndefined();

    expect(auditEnqueue).toHaveBeenCalledWith(expect.objectContaining({
      canonical: expect.objectContaining({
        channel: 'audit',
        eventType: 'http.response',
      }),
    }), undefined);
    expect(logger.error).toHaveBeenCalledWith(expect.objectContaining({
      channel: 'default',
      hook: 'onResponse',
      err: expect.any(Error),
    }), 'Logging channel emission failed');

    await plugin.onDestroy?.();
    unregisterLoggingProcessor('broken-processor');
  });
});
