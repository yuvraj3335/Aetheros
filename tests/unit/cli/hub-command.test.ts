import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Command } from 'commander';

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

function getLoggedOutput(logSpy: ReturnType<typeof vi.spyOn>): string {
  return logSpy.mock.calls
    .map((call: unknown[]) => call.map((value: unknown) => String(value)).join(' '))
    .join('\n');
}

describe('hub CLI command', () => {
  let logSpy: ReturnType<typeof vi.spyOn>;
  let errorSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    startMock.mockReset();
    stopMock.mockReset();
    hubServerConstructorArgs.length = 0;
    startMock.mockResolvedValue(undefined);
    stopMock.mockResolvedValue(undefined);
    logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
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

    const output = getLoggedOutput(logSpy);
    expect(output).toContain('Fleet hub is running');
    expect(output).toContain('Hub:     http://localhost:9444');
    expect(output).toContain('UI:      http://localhost:9444/ui');
    expect(output).toContain('Fleet Overview');
    expect(errorSpy).not.toHaveBeenCalled();
  });
});
