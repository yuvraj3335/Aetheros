import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';

const {
  existsSyncMock,
  fromConfigMock,
  serverConstructorMock,
  adminConstructorMock,
  createAdminPluginCatalogMock,
  registryRegisterMock,
  adminStartMock,
  adminStopMock,
  createLoggingPluginMock,
  primeConfigMock,
  openUrlInBrowserMock,
  startQuickStartFirstLogWatcherMock,
} = vi.hoisted(() => ({
  existsSyncMock: vi.fn(),
  fromConfigMock: vi.fn(),
  serverConstructorMock: vi.fn(),
  adminConstructorMock: vi.fn(),
  createAdminPluginCatalogMock: vi.fn((registry) => ({ registry, viaInterface: true })),
  registryRegisterMock: vi.fn(),
  adminStartMock: vi.fn(),
  adminStopMock: vi.fn(),
  createLoggingPluginMock: vi.fn(() => ({ metadata: { name: 'logging' } })),
  primeConfigMock: vi.fn(),
  openUrlInBrowserMock: vi.fn().mockResolvedValue(undefined),
  startQuickStartFirstLogWatcherMock: vi.fn(() => ({ stop: vi.fn() })),
}));

vi.mock('node:fs', () => ({
  default: {
    existsSync: existsSyncMock,
  },
}));

vi.mock('../../../src/core/server.js', () => ({
  PlugCoreServer: class MockPlugCoreServer {
    static fromConfig(...args: unknown[]) {
      return fromConfigMock(...args);
    }

    constructor(...args: unknown[]) {
      return serverConstructorMock(...args);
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
      };
    }
  },
}));

vi.mock('../../../src/plugins/admin-plugin-catalog.js', () => ({
  createAdminPluginCatalog: createAdminPluginCatalogMock,
}));

vi.mock('../../../src/plugins/registry.js', () => ({
  PluginRegistry: class MockPluginRegistry {
    register(plugin: unknown) {
      registryRegisterMock(plugin);
    }

    primeConfig(...args: unknown[]) {
      return primeConfigMock(...args);
    }
  },
}));

vi.mock('../../../src/plugins/logging.plugin.js', () => ({
  createLoggingPlugin: createLoggingPluginMock,
}));

vi.mock('../../../src/cli/browser.js', () => ({
  openUrlInBrowser: openUrlInBrowserMock,
}));

vi.mock('../../../src/cli/quick-start.js', () => ({
  startQuickStartFirstLogWatcher: startQuickStartFirstLogWatcherMock,
}));

import { registerRootStartAction, registerStartCommand } from '../../../src/cli/commands/start.js';

function createServerInstance(config?: { admin?: { enabled?: boolean; port?: number } }) {
  return {
    start: vi.fn().mockResolvedValue(undefined),
    stop: vi.fn().mockResolvedValue(undefined),
    getConfig: vi.fn(() => config),
    getRegistry: vi.fn(() => ({})),
    getRules: vi.fn(() => []),
    updateRules: vi.fn(),
    updateProxyOptions: vi.fn(),
    address: { port: 3000 },
  };
}

describe('start CLI command', () => {
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  const processOnSpy = vi.spyOn(process, 'on').mockReturnValue(process);

  beforeEach(() => {
    existsSyncMock.mockReset();
    fromConfigMock.mockReset();
    serverConstructorMock.mockReset();
    adminConstructorMock.mockReset();
    createAdminPluginCatalogMock.mockReset();
    createAdminPluginCatalogMock.mockImplementation((registry) => ({ registry, viaInterface: true }));
    registryRegisterMock.mockReset();
    adminStartMock.mockReset();
    adminStopMock.mockReset();
    createLoggingPluginMock.mockClear();
    primeConfigMock.mockReset();
    openUrlInBrowserMock.mockClear();
    startQuickStartFirstLogWatcherMock.mockClear();
    logSpy.mockClear();
    errorSpy.mockClear();
    warnSpy.mockClear();
    processOnSpy.mockClear();
    delete process.env.PLUGCORE_PROXY_TARGET;
    delete process.env.PLUGCORE_TARGET;
    delete process.env.PLUGCORE_PRESET;
  });

  afterEach(() => {
    vi.clearAllMocks();
  });

  it('loads config/default.yaml automatically when it exists', async () => {
    existsSyncMock.mockReturnValue(true);
    fromConfigMock.mockReturnValue(createServerInstance({ admin: { enabled: false, port: 9090 } }));

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'plugcore', 'start']);

    expect(fromConfigMock).toHaveBeenCalledWith('config/default.yaml', {
      port: undefined,
      host: undefined,
    });
    expect(serverConstructorMock).not.toHaveBeenCalled();
    expect(registryRegisterMock).not.toHaveBeenCalled();
    expect(openUrlInBrowserMock).not.toHaveBeenCalled();
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('PlugCore is running'));
  });

  it('falls back to env-driven startup with only the logging plugin', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.PLUGCORE_PROXY_TARGET = 'http://backend:8080';
    serverConstructorMock.mockReturnValue(createServerInstance());

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'plugcore', 'start']);

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(serverConstructorMock).toHaveBeenCalledWith({
      port: 3000,
      host: '0.0.0.0',
      proxy: { target: 'http://backend:8080' },
      registry: expect.objectContaining({
        register: expect.any(Function),
      }),
    });
    expect(registryRegisterMock).toHaveBeenCalledTimes(1);
    expect(primeConfigMock).not.toHaveBeenCalled();
    expect(createLoggingPluginMock).toHaveBeenCalledTimes(1);
    expect(createAdminPluginCatalogMock).toHaveBeenCalledTimes(1);
    expect(startQuickStartFirstLogWatcherMock).toHaveBeenCalledTimes(1);
    expect(adminConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      plugins: expect.objectContaining({
        viaInterface: true,
      }),
      rulesGetter: expect.any(Function),
    }));
    expect(adminStartMock).toHaveBeenCalledTimes(1);
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9090/ui');
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('PlugCore quick start is running'));
    expect(logSpy).toHaveBeenCalledWith(expect.stringContaining('/ui'));
  });

  it('applies --preset to the quick-start logging plugin config', async () => {
    existsSyncMock.mockReturnValue(false);
    serverConstructorMock.mockReturnValue(createServerInstance());

    const program = new Command();
    registerStartCommand(program);

    await program.parseAsync(['node', 'plugcore', 'start', '--target', 'http://backend:8080', '--preset', 'dev']);

    expect(primeConfigMock).toHaveBeenCalledWith('logging', { preset: 'dev' });
    expect(serverConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      proxy: { target: 'http://backend:8080' },
    }));
  });

  it('supports root one-liner quick-start mode without the start subcommand', async () => {
    existsSyncMock.mockReturnValue(false);
    serverConstructorMock.mockReturnValue(createServerInstance());

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'plugcore', '--target', 'http://backend:8080']);

    expect(serverConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      proxy: { target: 'http://backend:8080' },
    }));
    expect(openUrlInBrowserMock).toHaveBeenCalledWith('http://localhost:9090/ui');
  });

  it('prefers PLUGCORE_TARGET quick-start mode over config/default.yaml when no explicit config path is provided', async () => {
    existsSyncMock.mockReturnValue(true);
    process.env.PLUGCORE_TARGET = 'http://backend:8080';
    serverConstructorMock.mockReturnValue(createServerInstance());

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'plugcore']);

    expect(fromConfigMock).not.toHaveBeenCalled();
    expect(serverConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      proxy: { target: 'http://backend:8080' },
    }));
  });

  it('applies PLUGCORE_PRESET to the quick-start logging plugin config', async () => {
    existsSyncMock.mockReturnValue(false);
    process.env.PLUGCORE_TARGET = 'http://backend:8080';
    process.env.PLUGCORE_PRESET = 'compliance';
    serverConstructorMock.mockReturnValue(createServerInstance());

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'plugcore']);

    expect(primeConfigMock).toHaveBeenCalledWith('logging', { preset: 'compliance' });
  });

  it('does not auto-open the browser when --no-open is set', async () => {
    existsSyncMock.mockReturnValue(false);
    serverConstructorMock.mockReturnValue(createServerInstance());

    const program = new Command();
    registerRootStartAction(program);

    await program.parseAsync(['node', 'plugcore', '--target', 'http://backend:8080', '--no-open']);

    expect(openUrlInBrowserMock).not.toHaveBeenCalled();
    expect(warnSpy).not.toHaveBeenCalled();
  });
});
