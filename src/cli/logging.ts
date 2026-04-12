import pino from 'pino';

type CliLogLevel = 'info' | 'warn' | 'error';

interface CliLogRecord {
  level?: number;
  msg?: string;
  [key: string]: unknown;
}

function isCliLogRecord(value: unknown): value is CliLogRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringifyCliValue(value: unknown): string {
  const serialized = JSON.stringify(value, null, 2);
  return serialized ?? 'undefined';
}

function formatCliMessage(record: CliLogRecord): string {
  if (typeof record.msg === 'string') {
    return record.msg;
  }

  return stringifyCliValue(record);
}

function writeCliChunk(chunk: string | Uint8Array): void {
  const rawChunk = typeof chunk === 'string'
    ? chunk
    : Buffer.from(chunk).toString('utf8');
  const lines = rawChunk.split(/\n/u).filter((line) => line.length > 0);

  for (const line of lines) {
    try {
      const record = JSON.parse(line) as unknown;
      if (!isCliLogRecord(record)) {
        process.stdout.write(`${line}\n`);
        continue;
      }

      const targetStream = typeof record.level === 'number' && record.level >= 40
        ? process.stderr
        : process.stdout;
      targetStream.write(`${formatCliMessage(record)}\n`);
    } catch {
      process.stdout.write(`${line}\n`);
    }
  }
}

const cliLogger = pino(
  {
    level: 'info',
    base: undefined,
    timestamp: false,
  },
  {
    write(chunk: string | Uint8Array) {
      writeCliChunk(chunk);
      return true;
    },
  },
);

function log(level: CliLogLevel, message = ''): void {
  cliLogger[level](message);
}

export const cliOutput = {
  info(message = ''): void {
    log('info', message);
  },

  warn(message = ''): void {
    log('warn', message);
  },

  error(message = ''): void {
    log('error', message);
  },

  json(value: unknown, level: Exclude<CliLogLevel, 'warn'> = 'info'): void {
    log(level, stringifyCliValue(value));
  },
};
