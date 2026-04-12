import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
}));

import { registerFleetCommand } from '../../../src/cli/fleet.js';

describe('fleet CLI command', () => {
  let tempDir: string;
  let cliOutput: ReturnType<typeof captureCliOutput>;

  beforeEach(() => {
    tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-fleet-'));
    apiRequestMock.mockReset();
    cliOutput = captureCliOutput();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    fs.rmSync(tempDir, { recursive: true, force: true });
  });

  it('continues applying config after one target fails and exits after printing the full table', async () => {
    const configFile = writeTempFile('fleet-config.yaml', [
      'proxy:',
      '  timeout: 5000',
    ].join('\n'));
    const targetsFile = writeTempFile('targets.txt', [
      'https://broken.example.com:9443',
      'http://healthy.example.com:9090',
    ].join('\n'));

    apiRequestMock.mockImplementation(async (
      requestPath: string,
      method: string,
      body: Record<string, unknown>,
      options?: { baseUrl?: string },
    ) => {
      expect(requestPath).toBe('/config');
      expect(method).toBe('PUT');
      expect(body).toEqual({
        proxy: {
          timeout: 5000,
        },
      });

      if (options?.baseUrl === 'https://broken.example.com:9443') {
        return {
          statusCode: 503,
          data: { error: 'maintenance window' },
        };
      }

      return {
        statusCode: 200,
        data: { ok: true },
      };
    });

    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerFleetCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'fleet', 'apply', configFile, '--targets', targetsFile]),
    ).rejects.toThrow('process.exit:1');

    expect(apiRequestMock).toHaveBeenCalledTimes(2);
    expect(apiRequestMock).toHaveBeenNthCalledWith(
      1,
      '/config',
      'PUT',
      {
        proxy: {
          timeout: 5000,
        },
      },
      { baseUrl: 'https://broken.example.com:9443' },
    );
    expect(apiRequestMock).toHaveBeenNthCalledWith(
      2,
      '/config',
      'PUT',
      {
        proxy: {
          timeout: 5000,
        },
      },
      { baseUrl: 'http://healthy.example.com:9090' },
    );

    const output = cliOutput.getStdout();
    expect(output).toContain('Fleet Apply');
    expect(output).toContain('Target');
    expect(output).toContain('https://broken.example.com:9443');
    expect(output).toContain('maintenance window');
    expect(output).toContain('http://healthy.example.com:9090');
    expect(output).toContain('applied');
    expect(cliOutput.getStderr()).toContain('Fleet apply completed with one or more failed targets.');
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('prints a per-instance status table when all targets respond successfully', async () => {
    const targetsFile = writeTempFile('targets.txt', [
      'http://alpha.example.com:9090',
      'https://beta.example.com:9443',
    ].join('\n'));

    apiRequestMock.mockImplementation(async (
      requestPath: string,
      method: string,
      _body: undefined,
      options?: { baseUrl?: string },
    ) => {
      expect(requestPath).toBe('/health');
      expect(method).toBe('GET');

      if (options?.baseUrl === 'http://alpha.example.com:9090') {
        return {
          statusCode: 200,
          data: {
            status: 'ok',
            uptime: 3_661_000,
            plugins: 3,
            upstreamReachable: true,
          },
        };
      }

      return {
        statusCode: 200,
        data: {
          status: 'ok',
          uptime: 45_000,
          plugins: 1,
          upstreamReachable: false,
        },
      };
    });

    const program = new Command();
    registerFleetCommand(program);

    await program.parseAsync(['node', 'aetheros', 'fleet', 'status', '--targets', targetsFile]);

    expect(apiRequestMock).toHaveBeenCalledTimes(2);
    expect(apiRequestMock).toHaveBeenNthCalledWith(
      1,
      '/health',
      'GET',
      undefined,
      { baseUrl: 'http://alpha.example.com:9090' },
    );
    expect(apiRequestMock).toHaveBeenNthCalledWith(
      2,
      '/health',
      'GET',
      undefined,
      { baseUrl: 'https://beta.example.com:9443' },
    );

    const output = cliOutput.getStdout();
    expect(output).toContain('Fleet Status');
    expect(output).toContain('http://alpha.example.com:9090');
    expect(output).toContain('https://beta.example.com:9443');
    expect(output).toContain('reachable');
    expect(output).toContain('unreachable');
    expect(output).toContain('1h 1m 1s');
    expect(output).toContain('45s');
    expect(output).toContain('Fleet status completed successfully.');
  });

  it('rejects invalid target protocols before contacting any admin instance', async () => {
    const targetsFile = writeTempFile('targets.txt', 'ftp://legacy.example.com:21\n');
    const exitSpy = vi
      .spyOn(process, 'exit')
      .mockImplementation(((code?: number) => {
        throw new Error(`process.exit:${code ?? 0}`);
      }) as never);

    const program = new Command();
    registerFleetCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'fleet', 'status', '--targets', targetsFile]),
    ).rejects.toThrow('process.exit:1');

    expect(apiRequestMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toContain(
      `Error: Invalid admin URL on line 1 of "${targetsFile}": Admin API URL must use http:// or https:// (received "ftp:").`,
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
  });

  it('passes --insecure through to every fleet admin request', async () => {
    const targetsFile = writeTempFile('targets.txt', 'https://secure.example.com:9443\n');
    apiRequestMock.mockResolvedValue({
      statusCode: 200,
      data: {
        status: 'ok',
        uptime: 30_000,
        plugins: 1,
        upstreamReachable: true,
      },
    });

    const program = new Command();
    registerFleetCommand(program);

    await program.parseAsync([
      'node',
      'aetheros',
      'fleet',
      'status',
      '--targets',
      targetsFile,
      '--insecure',
    ]);

    expect(apiRequestMock).toHaveBeenCalledWith(
      '/health',
      'GET',
      undefined,
      {
        baseUrl: 'https://secure.example.com:9443',
        insecure: true,
      },
    );
  });

  function writeTempFile(fileName: string, content: string): string {
    const filePath = path.join(tempDir, fileName);
    fs.writeFileSync(filePath, content);
    return filePath;
  }
});
