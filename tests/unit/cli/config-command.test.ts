import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
}));

import { registerConfigCommand } from '../../../src/cli/commands/config.js';

describe('config CLI command', () => {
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

  it('prints grouped validation diagnostics for local config files', async () => {
    const filePath = path.join(os.tmpdir(), `plugcore-config-${Date.now()}.yaml`);
    fs.writeFileSync(filePath, [
      'preset: service',
      'outputs:',
      '  http:',
      '    - profile: splunk_hec',
      '      url: logs.example.com/intake',
    ].join('\n'));

    try {
      const exitSpy = vi
        .spyOn(process, 'exit')
        .mockImplementation(((code?: number) => {
          throw new Error(`process.exit:${code ?? 0}`);
        }) as never);

      const program = new Command();
      registerConfigCommand(program);

      await expect(
        program.parseAsync(['node', 'plugcore', 'config', 'validate', filePath]),
      ).rejects.toThrow('process.exit:1');

      expect(apiRequestMock).not.toHaveBeenCalled();
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Validation summary for'));
      expect(errorSpy).toHaveBeenCalledWith('HTTP output #1');
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('does not recognize it'));
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining('Did you mean "splunk-hec"?'));
      expect(logSpy).not.toHaveBeenCalled();
      expect(exitSpy).toHaveBeenCalledWith(1);
    } finally {
      fs.unlinkSync(filePath);
    }
  });

  it('shows a useful fallback error when runtime config updates fail with a plain-text response', async () => {
    apiRequestMock.mockResolvedValue({
      statusCode: 502,
      data: 'upstream unavailable',
    });

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerConfigCommand(program);

    await expect(
      program.parseAsync(['node', 'plugcore', 'config', 'set', 'proxy.timeout', '5000']),
    ).rejects.toThrow('process.exit:1');

    expect(errorSpy).toHaveBeenCalledWith('Error: upstream unavailable');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });
});
