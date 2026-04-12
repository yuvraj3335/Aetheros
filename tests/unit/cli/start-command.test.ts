import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';
import path from 'node:path';
import { captureCliOutput } from './output-helpers.js';

const {
  existsSyncMock,
  fromConfigMock,
  fromConfigObjectMock,
  adminConstructorMock,
  adminServerState,
  createAdminPluginCatalogMock,
  adminStartMock,
  adminStopMock,
  openUrlInBrowserMock,
  startQuickStartFirstLogWatcherMock,
  firstLogWatcherStopMock,
} = vi.hoisted(() => ({
  existsSyncMock: vi.fn(),
  fromConfigMock: vi.fn(),
  fromConfigObjectMock: vi.fn(),
  adminConstructorMock: vi.fn(),
  adminServerState: {
    address: undefined as { port: number; host: string } | undefined,
    protocol: undefined as 'http' | 'https' | undefined,
  },
  createAdminPluginCatalogMock: vi.fn((registry) => ({ registry, viaInterface: true })),
  adminStartMock: vi.fn(),
  adminStopMock: vi.fn(),
  openUrlInBrowserMock: vi.fn().mockResolvedValue(undefined),
  firstLogWatcherStopMock: vi.fn(),
  startQuickStartFirstLogWatcherMock: vi.fn(() => ({ stop: firstLogWatcherStopMock })),
}));

vi.mock('node:fs', () => ({
  default: {
    existsSync: existsSyncMock,
  },
}));

vi.mock('../../../src/core/server.js', () => ({
  AetherosServer: class MockAetherosServer {
    static fromConfig(...args: unknown[]) {
      return fromConfigMock(...args);
    }

    static fromConfigObject(...args: unknown[]) {
      return fromConfigObjectMock(...args);
    }
  },
}));

vi.mock('../../../src/admin/server.js', () => ({
  AdminServer: class MockAdminServer {
    constructor(...args: unknown[]) {
      adminConstructorMock(...args);
      return {
        start: adminStartMock,
        stop: adminStopMock,
        get address() {
          return adminServerState.address;
        },
        get protocol() {
          return adminServerState.protocol;
        },
      };
    }
  },
}));

vi.mock('../../../src/plugins/admin-plugin-catalog.js', () => ({
  createAdminPluginCatalog: createAdminPluginCatalogMock,
}));

vi.mock('../../../src/cli/browser.js', () => ({
  openUrlInBrowser: openUrlInBrowserMock,
}));

vi.mock('../../../src/cli/quick-start.js', () => ({
  startQuickStartFirstLogWatcher: startQuickStartFirstLogWatcherMock,
}));

import { registerRootStartAction, registerStartCommand } from '../../../src/cli/commands/start.js';

function withRuntimeMetrics<T extends Record<string, unknown>>(options: T): Record<string, unknown> {
  return {
    ...options,
    runtimeMetrics: expect.any(Object),
  };
}

function createServerInstance(config?: { admin?: { enabled?: boolean; port?: number; host?: string } }) {
  return {
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    getConfig: vi.fn(() => config),
    getRegistry: vi.fn(() => ({})),
    getMaxRules: vi.fn(() => 500),
    getRules: vi.fn(() => []),
    getRuleSnapshot: vi.fn(() => ({ rules: [], stats: [] })),
    getRuleEngine: vi.fn(() => null),
    updateRules: vi.fn(),
    updateProxyOptions: vi.fn(),
    address: { port: 3000 },
  };
}

describe('start CLI command', () => {
  const cliOutput = captureCliOutput();
  const processOnSpy = vi.spyOn(process, 'on').mockReturnValue(process);
  const processOffSpy = vi.spyOn(process, 'off').mockReturnValue(process);

  beforeEach(() => {
    existsSyncMock.mockReset();
    fromConfigMock.mockReset();
    fromConfigObjectMock.mockReset();
    adminConstructorMock.mockReset();
    adminServerState.address = undefined;
    adminServerState.protocol = undefined;
    createAdminPluginCatalogMock.mockReset();
    createAdminPluginCatalogMock.mockImplementation((registry) => ({ registry, viaInterface: true }));
    adminStartMock.mockReset();
    adminStopMock.mockReset();
    openUrlInBrowserMock.mockClear();
    startQuickStartFirstLogWatcherMock.mockClear();
    firstLogWatcherStopMock.mockClear();
    cliOutput.clear();
    processOnSpy.mockClear();
    processOffSpy.mockClear();
    fromConfigObjectMock.mockImplementation((config: unknown) => createServerInstance(config as { admin?: { enabled?: boolean; port?: number; host?: string } }));
    delete process.env.AETHEROS_PROXY_TARGET;
    delete process.env.AETHEROS_TARGET;
    delete process.env.AETHEROS_PRESET;
    delete process.env.AETHEROS_SCHEMA_PROFILE;
    delete process.env.AETHEROS_ADMIN_PORT;
    delete process.env.AETHEROS_ADMIN_HOST;
    delete process.env.AETHEROS_SERVER_PORT;
    delete process.env.AETHEROS_SERVER_HOST;
    delete process.env.DD_API_KEY;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('loads config/default.yaml automatically when it exists', async () => {
    existsSyncMock.mockReturnValue(true);
    fromConfigMock.mockReturnValue(createServerInstance({ admin: { enabled: false, port: 9090 } }));

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'aetheros', 'start']);

    expect(fromConfigMock).toHaveBeenCalledWith(path.resolve('config/default.yaml'), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
    expect(fromConfigObjectMock).not.toHaveBeenCalled();
    expect(openUrlInBrowserMock).not.toHaveBeenCalled();
    expect(cliOutput.getStdout()).toContain('Aetheros is running');
  });

  it('resolves explicit --config paths before bootstrapping from disk', async () => {
    fromConfigMock.mockReturnValue(createServerInstance({ admin: { enabled: false, port: 9090 } }));

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'aetheros', 'start', '--config', './configs/aetheros.yaml']);

    expect(fromConfigMock).toHaveBeenCalledWith(path.resolve('./configs/aetheros.yaml'), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
  });

  it('prefers an explicit --config path over quick-start --target options', async () => {
    fromConfigMock.mockReturnValue(createServerInstance({ admin: { enabled: false, port: 9090 } }));

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync([
      'node',
      'aetheros',
      'start',
      '--config',
      './configs/aetheros.yaml',
      '--target',
      'http://backend:8080',
    ]);

    expect(fromConfigMock).toHaveBeenCalledWith(path.resolve('./configs/aetheros.yaml'), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
    expect(fromConfigObjectMock).not.toHaveBeenCalled();
  });

  it('boots env-driven quick-start mode through a resolved config object', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_PROXY_TARGET = 'http://backend:8080';

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'aetheros', 'start']);

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(fromConfigObjectMock).toHaveBeenCalledWith(expect.objectContaining({
      proxy: expect.objectContaining({
        target: 'http://backend:8080',
      }),
      admin: {
        port: 9090,
        host: '127.0.0.1',
        enabled: true,
      },
      plugins: {
        logging: expect.objectContaining({
          enabled: true,
          config: expect.objectContaining({
            preset: 'service',
          }),
        }),
      },
    }), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
    expect(createAdminPluginCatalogMock).toHaveBeenCalledTimes(1);
    expect(startQuickStartFirstLogWatcherMock).toHaveBeenCalledTimes(1);
    expect(adminConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      config: expect.objectContaining({
        admin: {
          port: 9090,
          host: '127.0.0.1',
          enabled: true,
        },
      }),
      maxRules: 500,
      plugins: expect.objectContaining({
        viaInterface: true,
      }),
      rulesGetter: expect.any(Function),
      ruleSnapshotGetter: expect.any(Function),
    }));
    expect(adminStartMock).toHaveBeenCalledTimes(1);
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9090/ui');
    const stdout = cliOutput.getStdout();
    expect(stdout).toContain('Aetheros is running');
    expect(stdout).toContain('Mode:     quick start');
    expect(stdout).toContain('/ui');
  });

  it('applies --preset to the quick-start logging plugin config', async () => {
    existsSyncMock.mockReturnValue(false);

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'aetheros', 'start', '--target', 'http://backend:8080', '--preset', 'dev']);

    const [resolvedConfig] = fromConfigObjectMock.mock.calls[0] ?? [];
    expect(resolvedConfig).toEqual(expect.objectContaining({
      proxy: expect.objectContaining({
        target: 'http://backend:8080',
      }),
      plugins: {
        logging: expect.objectContaining({
          config: expect.objectContaining({
            preset: 'dev',
          }),
        }),
      },
    }));
  });

  it('rejects invalid --target URLs before bootstrapping quick-start mode', async () => {
    const program = new Command();
    program.exitOverride();
    registerStartCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'start', '--target', 'ftp://backend:21']),
    ).rejects.toMatchObject({ code: 'commander.invalidArgument' });

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(fromConfigObjectMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toContain(
      'Quick-start target URL must use http:// or https:// (received "ftp:").',
    );
  });

  it('supports root one-liner quick-start mode without the start subcommand', async () => {
    existsSyncMock.mockReturnValue(false);

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros', '--target', 'http://backend:8080']);

    expect(fromConfigObjectMock).toHaveBeenCalledWith(expect.objectContaining({
      proxy: expect.objectContaining({
        target: 'http://backend:8080',
      }),
    }), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9090/ui');
  });

  it('prefers AETHEROS_TARGET quick-start mode over config/default.yaml when no explicit config path is provided', async () => {
    existsSyncMock.mockReturnValue(true);
    process.env.AETHEROS_TARGET = 'http://backend:8080';

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros']);

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(fromConfigObjectMock).toHaveBeenCalledWith(expect.objectContaining({
      proxy: expect.objectContaining({
        target: 'http://backend:8080',
      }),
    }), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
  });

  it('rejects invalid env quick-start targets before starting the proxy', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_TARGET = 'ftp://backend:21';

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerRootStartAction(program);

    await expect(
      program.parseAsync(['node', 'aetheros']),
    ).rejects.toThrow('process.exit:1');

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(fromConfigObjectMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toContain(
      'Failed to start: Quick-start target URL must use http:// or https:// (received "ftp:").',
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('preserves env-driven server host and port in quick-start mode when flags are absent', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_SERVER_PORT = '4310';
    process.env.AETHEROS_SERVER_HOST = '127.0.0.1';

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros']);

    expect(fromConfigObjectMock).toHaveBeenCalledWith(expect.objectContaining({
      server: expect.objectContaining({
        port: 4310,
        host: '127.0.0.1',
      }),
    }), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
  });

  it('applies AETHEROS_PRESET to the quick-start logging plugin config', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_PRESET = 'compliance';

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros']);

    const [resolvedConfig] = fromConfigObjectMock.mock.calls[0] ?? [];
    expect(resolvedConfig).toEqual(expect.objectContaining({
      plugins: {
        logging: expect.objectContaining({
          config: expect.objectContaining({
            preset: 'compliance',
          }),
        }),
      },
    }));
  });

  it('uses env-only partner outputs and admin port in quick-start mode', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_ADMIN_PORT = '9191';
    process.env.DD_API_KEY = 'dd-secret';

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros']);

    const [resolvedConfig] = fromConfigObjectMock.mock.calls[0] ?? [];
    expect(resolvedConfig).toEqual(expect.objectContaining({
      admin: {
        port: 9191,
        host: '127.0.0.1',
        enabled: true,
      },
      plugins: {
        logging: expect.objectContaining({
          config: expect.objectContaining({
            outputs: expect.objectContaining({
              http: [
                expect.objectContaining({
                  id: 'datadog-main',
                  profile: 'datadog',
                }),
              ],
            }),
          }),
        }),
      },
    }));
    expect(adminConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      port: 9191,
      maxRules: 500,
      config: expect.objectContaining({
        admin: {
          port: 9191,
          host: '127.0.0.1',
          enabled: true,
        },
      }),
    }));
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9191/ui');
  });

  it('preserves explicit admin host config for admin startup and UI routing', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_ADMIN_HOST = '0.0.0.0';

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros']);

    expect(fromConfigObjectMock).toHaveBeenCalledWith(expect.objectContaining({
      admin: {
        port: 9090,
        host: '0.0.0.0',
        enabled: true,
      },
    }), withRuntimeMetrics({
      port: undefined,
      host: undefined,
    }));
    expect(adminConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      maxRules: 500,
      config: expect.objectContaining({
        admin: {
          port: 9090,
          host: '0.0.0.0',
          enabled: true,
        },
      }),
    }));
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9090/ui');
  });

  it('does not widen the admin listener when only the proxy --host flag is set', async () => {
    existsSyncMock.mockReturnValue(false);

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros', '--target', 'http://backend:8080', '--host', '0.0.0.0']);

    expect(fromConfigObjectMock).toHaveBeenCalledWith(expect.objectContaining({
      admin: {
        port: 9090,
        host: '127.0.0.1',
        enabled: true,
      },
    }), withRuntimeMetrics({
      port: undefined,
      host: '0.0.0.0',
    }));

    const adminOptions = adminConstructorMock.mock.calls[0]?.[0] as Record<string, unknown> | undefined;
    expect(adminOptions).toBeDefined();
    expect(adminOptions).not.toHaveProperty('host');
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9090/ui');
  });

  it('does not auto-open the browser when --no-open is set', async () => {
    existsSyncMock.mockReturnValue(false);

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros', '--target', 'http://backend:8080', '--no-open']);

    expect(openUrlInBrowserMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toBe('');
  });

  it('uses the bound admin port when the admin server listens on an ephemeral port', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    adminServerState.address = {
      host: '127.0.0.1',
      port: 9543,
    };
    const server = createServerInstance({ admin: { enabled: true, port: 0, host: '127.0.0.1' } });
    fromConfigObjectMock.mockReturnValue(server);

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros']);

    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9543/ui');
    const stdout = cliOutput.getStdout();
    expect(stdout).toContain('Admin:    http://localhost:9543');
    expect(stdout).toContain('UI:       http://localhost:9543/ui');
  });

  it('cleans up the proxy server and watcher when admin startup fails after quick-start boot', async () => {
    existsSyncMock.mockReturnValue(false);
    adminStartMock.mockRejectedValueOnce(new Error('admin port in use'));
    const server = createServerInstance({ admin: { enabled: true, port: 9090 } });
    fromConfigObjectMock.mockReturnValue(server);

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerRootStartAction(program);

    await expect(
      program.parseAsync(['node', 'aetheros', '--target', 'http://backend:8080']),
    ).rejects.toThrow('process.exit:1');

    expect(server.stop).toHaveBeenCalledTimes(1);
    expect(adminStopMock).toHaveBeenCalledTimes(1);
    expect(firstLogWatcherStopMock).toHaveBeenCalledTimes(1);
    expect(cliOutput.getStderr()).toContain('Failed to start: admin port in use');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('guards shutdown against repeated signals and removes listeners before stopping services', async () => {
    existsSyncMock.mockReturnValue(false);
    let resolveAdminStop!: () => void;
    const adminStopDeferred = new Promise<void>((resolve) => {
      resolveAdminStop = resolve;
    });
    adminStopMock.mockReturnValue(adminStopDeferred);
    const server = createServerInstance({ admin: { enabled: true, port: 9090 } });
    fromConfigObjectMock.mockReturnValue(server);

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => code as never) as never);

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'aetheros', '--target', 'http://backend:8080']);

    const sigintHandler = processOnSpy.mock.calls.find(([signal]) => signal === 'SIGINT')?.[1];
    expect(sigintHandler).toBeTypeOf('function');

    const firstSignal = (sigintHandler as () => Promise<void>)();
    const secondSignal = (sigintHandler as () => Promise<void>)();

    expect(firstLogWatcherStopMock).toHaveBeenCalledTimes(1);
    const shutdownMessages = cliOutput.getStdout().match(/\nShutting down\.\.\./gu) ?? [];
    expect(shutdownMessages).toHaveLength(1);
    expect(adminStopMock).toHaveBeenCalledTimes(1);
    expect(server.stop).not.toHaveBeenCalled();
    expect(processOffSpy).toHaveBeenCalledTimes(2);
    expect(processOffSpy).toHaveBeenNthCalledWith(1, 'SIGINT', sigintHandler);
    expect(processOffSpy).toHaveBeenNthCalledWith(2, 'SIGTERM', sigintHandler);

    resolveAdminStop();
    await firstSignal;
    await secondSignal;

    expect(server.stop).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledTimes(1);
    expect(exitSpy).toHaveBeenCalledWith(0);
  });

  it('rejects out-of-range --port values before bootstrapping the server', async () => {
    const program = new Command();
    program.exitOverride();
    registerStartCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'start', '--target', 'http://backend:8080', '--port', '70000']),
    ).rejects.toMatchObject({ code: 'commander.invalidArgument' });

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(fromConfigObjectMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toContain('Port must be an integer between 0 and 65535');
  });
});
