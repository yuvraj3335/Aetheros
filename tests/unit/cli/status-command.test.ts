import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';
import { captureCliOutput } from './output-helpers.js';

const { apiRequestMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
}));

vi.mock('../../../src/cli/api-client.js', () => ({
  apiRequest: apiRequestMock,
  ensureApiSuccess: (response: { statusCode: number; data: unknown }, fallbackMessage: string) => {
    if (response.statusCode < 400) {
      return;
    }

    if (typeof response.data === 'string' && response.data.trim().length > 0) {
      throw new Error(response.data);
    }

    if (response.data && typeof response.data === 'object' && 'error' in response.data) {
      throw new Error((response.data as { error: string }).error);
    }

    throw new Error(fallbackMessage);
  },
  getAdminUrl: () => process.env.AETHEROS_ADMIN_URL ?? 'http://127.0.0.1:9090',
}));

import { registerStatusCommand } from '../../../src/cli/commands/status.js';

describe('status CLI command', () => {
  let cliOutput: ReturnType<typeof captureCliOutput>;

  beforeEach(() => {
    apiRequestMock.mockReset();
    cliOutput = captureCliOutput();
    delete process.env.AETHEROS_ADMIN_URL;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    delete process.env.AETHEROS_ADMIN_URL;
  });

  it('prints the current health summary', async () => {
    process.env.AETHEROS_ADMIN_URL = 'http://127.0.0.1:9191';
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        status: 'ok',
        uptime: 3_661_000,
        plugins: 2,
      },
    });

    const program = new Command();
    registerStatusCommand(program);

    await program.parseAsync(['node', 'aetheros', 'status']);

    const stdout = cliOutput.getStdout();
    expect(stdout).toContain('Aetheros Status');
    expect(stdout).toContain('───────────────');
    expect(stdout).toContain('Status:  ok');
    expect(stdout).toContain('Uptime:  1h 1m 1s');
    expect(stdout).toContain('Plugins: 2');
    expect(stdout).toContain('Admin:   http://127.0.0.1:9191');
  });

  it('reports API errors without claiming the admin API is unreachable', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 401,
      data: { error: 'Unauthorized' },
    });

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerStatusCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'status']),
    ).rejects.toThrow('process.exit:1');

    expect(cliOutput.getStderr()).toContain('Error: Unauthorized');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('passes --admin-url and --insecure through to the admin client', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        status: 'ok',
        uptime: 5_000,
        plugins: 1,
      },
    });

    const program = new Command();
    registerStatusCommand(program);

    await program.parseAsync([
      'node',
      'aetheros',
      'status',
      '--admin-url',
      'https://admin.example.com:9443/base',
      '--insecure',
    ]);

    expect(apiRequestMock).toHaveBeenCalledWith(
      '/health',
      'GET',
      undefined,
      {
        baseUrl: 'https://admin.example.com:9443/base',
        insecure: true,
      },
    );
  });

  it('rejects invalid --admin-url values before contacting the admin API', async () => {
    const program = new Command();
    program.exitOverride();
    registerStatusCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'status', '--admin-url', 'ftp://admin.example.com']),
    ).rejects.toMatchObject({ code: 'commander.invalidArgument' });

    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toContain(
      'Admin API URL must use http:// or https:// (received "ftp:").',
    );
  });
});
