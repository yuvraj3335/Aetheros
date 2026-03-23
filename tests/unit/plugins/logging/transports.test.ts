import { describe, it, expect } from 'vitest';
import {
  buildTransportConfig,
  hasEnabledLocalOutputs,
  hasEnabledRemoteOutputs,
} from '../../../../src/plugins/logging/transports.js';

describe('logging output transport builder', () => {
  it('returns stdout JSON output by default', () => {
    const result = buildTransportConfig({});
    expect(result).not.toBeNull();
    expect(result!.targets).toHaveLength(1);
    expect(result!.targets[0]).toEqual({
      target: 'pino/file',
      options: { destination: 1 },
    });
  });

  it('uses pino-pretty when stdout format is pretty', () => {
    const result = buildTransportConfig({
      stdout: { format: 'pretty' },
    });

    expect(result!.targets[0].target).toBe('pino-pretty');
    expect(result!.targets[0].options).toEqual({ colorize: true });
  });

  it('supports stdout level overrides', () => {
    const result = buildTransportConfig({
      stdout: { level: 'warn' },
    });

    expect(result!.targets[0].level).toBe('warn');
  });

  it('adds rolling file outputs when enabled', () => {
    const result = buildTransportConfig({
      file: {
        enabled: true,
        path: './logs/app.log',
        frequency: 'hourly',
        maxFiles: 24,
        maxSize: '100m',
        compress: true,
      },
      errorFile: {
        enabled: true,
        path: './logs/error.log',
      },
    });

    expect(result!.targets).toHaveLength(3);
    expect(result!.targets[1]).toEqual(expect.objectContaining({
      target: 'pino-roll',
      options: expect.objectContaining({
        file: './logs/app.log',
        frequency: 'hourly',
        limit: { count: 24 },
        size: '100m',
        compress: true,
      }),
    }));
    expect(result!.targets[2]).toEqual(expect.objectContaining({
      target: 'pino-roll',
      level: 'error',
      options: expect.objectContaining({
        file: './logs/error.log',
      }),
    }));
  });

  it('returns null when every output is disabled', () => {
    const result = buildTransportConfig({
      stdout: { enabled: false },
    });

    expect(result).toBeNull();
  });

  it('detects local and remote outputs independently', () => {
    expect(hasEnabledLocalOutputs({ stdout: { enabled: false } })).toBe(false);
    expect(hasEnabledRemoteOutputs({ stdout: { enabled: false } })).toBe(false);

    expect(hasEnabledRemoteOutputs({
      http: [{ url: 'https://logs.example.com/intake' }],
    })).toBe(true);

    expect(hasEnabledRemoteOutputs({
      otlp: [{ url: 'http://collector:4318/v1/logs' }],
    })).toBe(true);

    expect(hasEnabledRemoteOutputs({
      sinks: [{ type: 'buffered-http', config: { url: 'https://logs.example.com/custom' } }],
    })).toBe(true);
  });
});
