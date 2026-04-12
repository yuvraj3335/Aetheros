import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';
import { captureCliOutput } from './output-helpers.js';

const {
  HubServerMock,
  hubServerConstructorArgs,
  startMock,
  stopMock,
} = vi.hoisted(() => {
  const startMock = vi.fn();
  const stopMock = vi.fn();
  const hubServerConstructorArgs: unknown[] = [];
  class HubServerMock {
    readonly address = {
      host: '127.0.0.1',
      port: 9444,
    };

    constructor(options: unknown) {
      hubServerConstructorArgs.push(options);
    }

    start = startMock;

    stop = stopMock;
  }

  return {
    HubServerMock,
    hubServerConstructorArgs,
    startMock,
    stopMock,
  };
});

vi.mock('../../../src/hub/server.js', () => ({
  HubServer: HubServerMock,
}));

import { registerHubCommand } from '../../../src/cli/hub.js';

describe('hub CLI command', () => {
  let cliOutput: ReturnType<typeof captureCliOutput>;

  beforeEach(() => {
    startMock.mockReset();
    stopMock.mockReset();
    hubServerConstructorArgs.length = 0;
    startMock.mockResolvedValue(undefined);
    stopMock.mockResolvedValue(undefined);
    cliOutput = captureCliOutput();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts the hub server and prints the fleet overview URL', async () => {
    const processOnSpy = vi.spyOn(process, 'on').mockImplementation(() => process);
    const processOffSpy = vi.spyOn(process, 'off').mockImplementation(() => process);
    const program = new Command();
    registerHubCommand(program);

    await program.parseAsync([
      'node',
      'aetheros',
      'hub',
      'start',
      '--host',
      '0.0.0.0',
      '--port',
      '9444',
    ]);

    expect(hubServerConstructorArgs).toEqual([{
      host: '0.0.0.0',
      port: 9444,
    }]);
    expect(startMock).toHaveBeenCalledTimes(1);
    expect(processOnSpy).toHaveBeenCalledWith('SIGINT', expect.any(Function));
    expect(processOnSpy).toHaveBeenCalledWith('SIGTERM', expect.any(Function));
    expect(processOffSpy).not.toHaveBeenCalled();

    const output = cliOutput.getStdout();
    expect(output).toContain('Fleet hub is running');
    expect(output).toContain('Hub:     http://localhost:9444');
    expect(output).toContain('UI:      http://localhost:9444/ui');
    expect(output).toContain('Fleet Overview');
    expect(cliOutput.getStderr()).toBe('');
  });

  it('rejects out-of-range --port values before starting the hub', async () => {
    const program = new Command();
    program.exitOverride();
    registerHubCommand(program);

    await expect(
      program.parseAsync(['node', 'aetheros', 'hub', 'start', '--port', '70000']),
    ).rejects.toMatchObject({ code: 'commander.invalidArgument' });

    expect(startMock).not.toHaveBeenCalled();
    expect(cliOutput.getStderr()).toContain('Port must be an integer between 0 and 65535');
  });
});
