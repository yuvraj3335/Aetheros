import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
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
  let errorSpy: ReturnType<typeof vi.spyOn>;
  let logSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    apiRequestMock.mockReset();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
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

    expect(logSpy).toHaveBeenCalledWith('Aetheros Status');
    expect(logSpy).toHaveBeenCalledWith('───────────────');
    expect(logSpy).toHaveBeenCalledWith('Status:  ok');
    expect(logSpy).toHaveBeenCalledWith('Uptime:  1h 1m 1s');
    expect(logSpy).toHaveBeenCalledWith('Plugins: 2');
    expect(logSpy).toHaveBeenCalledWith('Admin:   http://127.0.0.1:9191');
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

    expect(errorSpy).toHaveBeenCalledWith('Error: Unauthorized');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});
