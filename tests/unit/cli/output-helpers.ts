import { vi } from 'vitest';

function joinChunks(calls: Array<[chunk: unknown, ...rest: unknown[]]>): string {
  return calls
    .map(([chunk]) => {
      if (typeof chunk === 'string') {
        return chunk;
      }

      if (chunk instanceof Uint8Array) {
        return Buffer.from(chunk).toString('utf8');
      }

      return String(chunk);
    })
    .join('');
}

export function captureCliOutput() {
  const stdoutSpy = vi.spyOn(process.stdout, 'write').mockImplementation((() => true) as never);
  const stderrSpy = vi.spyOn(process.stderr, 'write').mockImplementation((() => true) as never);

  return {
    stdoutSpy,
    stderrSpy,
    getStdout(): string {
      return joinChunks(stdoutSpy.mock.calls);
    },
    getStderr(): string {
      return joinChunks(stderrSpy.mock.calls);
    },
    clear(): void {
      stdoutSpy.mockClear();
      stderrSpy.mockClear();
    },
  };
}
