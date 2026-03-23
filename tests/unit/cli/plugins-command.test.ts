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
  const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);

  beforeEach(() => {
    apiRequestMock.mockReset();
    errorSpy.mockClear();
    logSpy.mockClear();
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
});
