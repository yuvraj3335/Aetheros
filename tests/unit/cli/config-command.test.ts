import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';

const { apiRequestMock } = vi.hoisted(() => ({
  apiRequestMock: vi.fn(),
}));

vi.mock('../../../src/cli/api-client.js', () => ({
  apiRequest: apiRequestMock,
  ensureApiSuccess: vi.fn(),
}));

import { registerConfigCommand } from '../../../src/cli/commands/config.js';

describe('config CLI command', () => {
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    apiRequestMock.mockReset();
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('rejects unsupported runtime config paths before calling the admin API', async () => {
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerConfigCommand(program);

    await expect(
      program.parseAsync(['node', 'plugcore', 'config', 'set', 'plugins.logging.level', 'debug']),
    ).rejects.toThrow('process.exit:1');

    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(errorSpy).toHaveBeenCalledWith('Error: Only proxy.timeout can be updated at runtime');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('prints safe messages when config commands throw non-Error values', async () => {
    apiRequestMock.mockRejectedValue('admin offline');
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerConfigCommand(program);

    await expect(
      program.parseAsync(['node', 'plugcore', 'config', 'show']),
    ).rejects.toThrow('process.exit:1');

    expect(errorSpy).toHaveBeenCalledWith('Error: admin offline');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});
