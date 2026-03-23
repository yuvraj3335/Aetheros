import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';

const {
  existsSyncMock,
  fromConfigMock,
  serverConstructorMock,
  adminConstructorMock,
  registryRegisterMock,
  adminStartMock,
  adminStopMock,
  createLoggingPluginMock,
} = vi.hoisted(() => ({
  existsSyncMock: vi.fn(),
  fromConfigMock: vi.fn(),
  serverConstructorMock: vi.fn(),
  adminConstructorMock: vi.fn(),
  registryRegisterMock: vi.fn(),
  adminStartMock: vi.fn(),
  adminStopMock: vi.fn(),
  createLoggingPluginMock: vi.fn(() => ({ metadata: { name: 'logging' } })),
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

vi.mock('../../../src/plugins/registry.js', () => ({
  PluginRegistry: class MockPluginRegistry {
    register(plugin: unknown) {
      registryRegisterMock(plugin);
    }
  },
}));

vi.mock('../../../src/plugins/logging.plugin.js', () => ({
  createLoggingPlugin: createLoggingPluginMock,
}));

import { registerStartCommand } from '../../../src/cli/commands/start.js';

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
  const processOnSpy = vi.spyOn(process, 'on').mockReturnValue(process);

  beforeEach(() => {
    existsSyncMock.mockReset();
    fromConfigMock.mockReset();
    serverConstructorMock.mockReset();
    adminConstructorMock.mockReset();
    registryRegisterMock.mockReset();
    adminStartMock.mockReset();
    adminStopMock.mockReset();
    createLoggingPluginMock.mockClear();
    logSpy.mockClear();
    errorSpy.mockClear();
    processOnSpy.mockClear();
    delete process.env.PLUGCORE_PROXY_TARGET;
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
    expect(logSpy).toHaveBeenCalledWith('PlugCore logging proxy started on port 3000');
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
    expect(createLoggingPluginMock).toHaveBeenCalledTimes(1);
    expect(adminConstructorMock).toHaveBeenCalledWith(expect.objectContaining({
      rulesGetter: expect.any(Function),
    }));
    expect(adminStartMock).toHaveBeenCalledTimes(1);
    expect(logSpy).toHaveBeenCalledWith('Admin API listening on port 9090');
    expect(logSpy).toHaveBeenCalledWith('PlugCore logging proxy started on port 3000');
  });
});
