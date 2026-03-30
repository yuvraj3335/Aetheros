import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';

const { apiRequestMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
}));

vi.mock('../../../src/cli/api-client.js', () => ({
  apiRequest: apiRequestMock,
  ensureApiSuccess: (response: { statusCode: number; data: unknown }, fallbackMessage: string) => {
    if (response.statusCode < 400) {
      return;
    }

    if (response.data && typeof response.data === 'object' && 'error' in response.data) {
      throw new Error((response.data as { error: string }).error);
    }

    throw new Error(fallbackMessage);
  },
}));

import { registerPluginsCommand } from '../../../src/cli/commands/plugins.js';

describe('plugins CLI command', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    apiRequestMock.mockReset();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('should not print success when the admin API enable request fails', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 500,
      data: { error: 'Failed to enable plugin: downstream unavailable' },
    });

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerPluginsCommand(program);

    await expect(
      program.parseAsync(['node', 'plugcore', 'plugins', 'enable', 'logging']),
    ).rejects.toThrow('process.exit:1');

    expect(errorSpy).toHaveBeenCalledWith('Error: Failed to enable plugin: downstream unavailable');
    expect(logSpy).not.toHaveBeenCalledWith('Plugin "logging" enabled');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('prints safe messages when plugin commands throw non-Error values', async () => {
    apiRequestMock.mockRejectedValue('transport disconnected');

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerPluginsCommand(program);

    await expect(
      program.parseAsync(['node', 'plugcore', 'plugins', 'list']),
    ).rejects.toThrow('process.exit:1');

    expect(errorSpy).toHaveBeenCalledWith('Error: transport disconnected');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('prints plugin runtime state', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        name: 'logging',
        version: '4.0.0',
        enabled: true,
        runtime: {
          channels: {
            default: {
              remote: {
                http: {
                  destinations: [{ id: 'remote-main', sentEvents: 3 }],
                },
              },
            },
          },
        },
      },
    });

    const program = new Command();
    registerPluginsCommand(program);

    await program.parseAsync(['node', 'plugcore', 'plugins', 'runtime', 'logging', '--json']);

    expect(apiRequestMock).toHaveBeenCalledWith('/plugins/logging');
    expect(logSpy).toHaveBeenCalledWith(JSON.stringify({
      channels: {
        default: {
          remote: {
            http: {
              destinations: [{ id: 'remote-main', sentEvents: 3 }],
            },
          },
        },
      },
    }, null, 2));
  });

  it('prints logging delivery health summaries in human-readable mode', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        name: 'logging',
        version: '4.0.0',
        enabled: true,
        runtime: {
          deliveryHealth: {
            overallHealth: 'degraded',
            pressure: 'elevated',
            channels: {
              default: {
                enabled: true,
                overallHealth: 'degraded',
                pressure: 'elevated',
                totalDestinations: 2,
                totalQueueSize: 3,
                sentEvents: 12,
                droppedEvents: 2,
                filteredEvents: 4,
                pressurePolicy: {
                  overflow: 'block',
                  requestPathBehavior: 'bounded-block',
                  blockTimeoutMs: 250,
                  queueFullBehavior: 'flush-then-drop',
                },
                transports: {
                  http: {
                    overallHealth: 'degraded',
                    pressure: 'elevated',
                    destinationCount: 1,
                    totalQueueSize: 3,
                    sentEvents: 12,
                    droppedEvents: 2,
                    filteredEvents: 0,
                  },
                  otlp: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  sinks: {
                    overallHealth: 'healthy',
                    pressure: 'idle',
                    destinationCount: 1,
                    totalQueueSize: 0,
                    sentEvents: 4,
                    droppedEvents: 0,
                    filteredEvents: 4,
                  },
                },
              },
              audit: {
                enabled: false,
                overallHealth: 'disabled',
                pressure: 'idle',
                totalDestinations: 0,
                totalQueueSize: 0,
                sentEvents: 0,
                droppedEvents: 0,
                filteredEvents: 0,
                pressurePolicy: {
                  overflow: 'drop-oldest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-oldest',
                },
                transports: {
                  http: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  otlp: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  sinks: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                },
              },
            },
          },
        },
      },
    });

    const program = new Command();
    registerPluginsCommand(program);

    await program.parseAsync(['node', 'plugcore', 'plugins', 'runtime', 'logging']);

    expect(logSpy).toHaveBeenCalledWith('Plugin: logging (v4.0.0)');
    expect(logSpy).toHaveBeenCalledWith('Status: enabled');
    expect(logSpy).toHaveBeenCalledWith('Delivery health: degraded');
    expect(logSpy).toHaveBeenCalledWith('Pressure: elevated');
    expect(logSpy).toHaveBeenCalledWith(
      'Channel default: degraded | pressure:elevated | destinations:2 | queued:3 | spooled:0 | sent:12 | dropped:2 | filtered:4',
    );
    expect(logSpy).toHaveBeenCalledWith(
      '  policy: request-path=bounded-block (250ms), queue-full=flush-then-drop, configured-overflow=block',
    );
    expect(logSpy).toHaveBeenCalledWith(
      '  http: degraded | pressure:elevated | destinations:1 | queued:3 | spooled:0 | sent:12 | dropped:2 | filtered:0',
    );
    expect(logSpy).toHaveBeenCalledWith(
      'Channel audit: disabled | pressure:idle | destinations:0 | queued:0 | spooled:0 | sent:0 | dropped:0 | filtered:0',
    );
  });

  it('posts runtime actions with channel and destination selectors', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        ok: true,
        action: 'pause',
      },
    });

    const program = new Command();
    registerPluginsCommand(program);

    await program.parseAsync([
      'node',
      'plugcore',
      'plugins',
      'action',
      'logging',
      'pause',
      '--channel',
      'default',
      '--transport',
      'http',
      '--destination',
      'remote-main',
    ]);

    expect(apiRequestMock).toHaveBeenCalledWith(
      '/plugins/logging/runtime/actions/pause',
      'POST',
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      },
    );
    expect(logSpy).toHaveBeenCalledWith('Plugin "logging" action "pause" executed');
    expect(logSpy).toHaveBeenCalledWith(JSON.stringify({
      ok: true,
      action: 'pause',
    }, null, 2));
  });

  it('requires explicit confirmation for destructive purge actions', async () => {
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerPluginsCommand(program);

    await expect(
      program.parseAsync([
        'node',
        'plugcore',
        'plugins',
        'action',
        'logging',
        'purge',
        '--channel',
        'default',
        '--transport',
        'http',
        '--destination',
        'remote-main',
      ]),
    ).rejects.toThrow('process.exit:1');

    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith(
      'Error: Purge is destructive. Re-run with --confirm-purge after reviewing the targeted spillover backlog',
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('posts purge actions with explicit confirmation flags', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        ok: true,
        action: 'purge',
      },
    });

    const program = new Command();
    registerPluginsCommand(program);

    await program.parseAsync([
      'node',
      'plugcore',
      'plugins',
      'action',
      'logging',
      'purge',
      '--channel',
      'default',
      '--transport',
      'http',
      '--destination',
      'remote-main',
      '--confirm-purge',
    ]);

    expect(apiRequestMock).toHaveBeenCalledWith(
      '/plugins/logging/runtime/actions/purge',
      'POST',
      {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
        confirmPurge: true,
      },
    );
  });

  it('prints logging delivery health summaries after runtime actions', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        ok: true,
        action: 'pause',
        runtime: {
          deliveryHealth: {
            overallHealth: 'paused',
            pressure: 'saturated',
            channels: {
              default: {
                enabled: true,
                overallHealth: 'paused',
                pressure: 'saturated',
                totalDestinations: 1,
                totalQueueSize: 1,
                sentEvents: 0,
                droppedEvents: 0,
                filteredEvents: 0,
                pressurePolicy: {
                  overflow: 'block',
                  requestPathBehavior: 'bounded-block',
                  blockTimeoutMs: 250,
                  queueFullBehavior: 'flush-then-drop',
                },
                transports: {
                  http: {
                    overallHealth: 'paused',
                    pressure: 'saturated',
                    destinationCount: 1,
                    totalQueueSize: 1,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  otlp: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  sinks: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                },
              },
              audit: {
                enabled: false,
                overallHealth: 'disabled',
                pressure: 'idle',
                totalDestinations: 0,
                totalQueueSize: 0,
                sentEvents: 0,
                droppedEvents: 0,
                filteredEvents: 0,
                pressurePolicy: {
                  overflow: 'drop-oldest',
                  requestPathBehavior: 'never-block',
                  queueFullBehavior: 'drop-oldest',
                },
                transports: {
                  http: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  otlp: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                  sinks: {
                    overallHealth: 'unconfigured',
                    pressure: 'idle',
                    destinationCount: 0,
                    totalQueueSize: 0,
                    sentEvents: 0,
                    droppedEvents: 0,
                    filteredEvents: 0,
                  },
                },
              },
            },
          },
        },
      },
    });

    const program = new Command();
    registerPluginsCommand(program);

    await program.parseAsync([
      'node',
      'plugcore',
      'plugins',
      'action',
      'logging',
      'pause',
      '--channel',
      'default',
      '--transport',
      'http',
      '--destination',
      'remote-main',
    ]);

    expect(logSpy).toHaveBeenCalledWith('Plugin "logging" action "pause" executed');
    expect(logSpy).toHaveBeenCalledWith('Delivery health: paused');
    expect(logSpy).toHaveBeenCalledWith(
      'Channel default: paused | pressure:saturated | destinations:1 | queued:1 | spooled:0 | sent:0 | dropped:0 | filtered:0',
    );
  });
});
