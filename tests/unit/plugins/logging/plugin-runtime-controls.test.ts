import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createLoggingPluginState,
  initializeLoggingPluginState,
  resetLoggingPluginState,
} from '../../../../src/plugins/logging/plugin-lifecycle.js';
import {
  controlLoggingRuntime,
  normalizeRuntimeControlRequest,
} from '../../../../src/plugins/logging/plugin-runtime-controls.js';
import {
  registerLoggingSink,
  resetLoggingSinkRegistry,
} from '../../../../src/plugins/logging/sinks.js';

describe('logging plugin runtime-control helpers', () => {
  beforeEach(() => {
    resetLoggingSinkRegistry();
  });

  it('returns disabled inspector state when inspector queries run while disabled', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      inspector: {
        enabled: false,
      },
    });

    try {
      await expect(controlLoggingRuntime(state, 'inspector-query')).resolves.toEqual({
        ok: true,
        events: [],
        stats: {
          enabled: false,
          bufferSize: 0,
          currentCount: 0,
          totalCaptured: 0,
          oldestSeq: null,
          newestSeq: null,
        },
      });
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('guards purge actions before looking up transport managers', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {});

    try {
      await expect(controlLoggingRuntime(state, 'purge', {
        channel: 'default',
        transport: 'http',
      })).rejects.toThrow(
        'Spillover purge across multiple destinations requires confirmAll=true or a specific destinationId.',
      );
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('validates runtime control channel names', () => {
    expect(() => normalizeRuntimeControlRequest('pause', {
      channel: 'invalid',
      transport: 'http',
    })).toThrow('Logging runtime controls require channel "default" or "audit"');
  });

  it('routes transport controls through configured delivery managers', async () => {
    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      outputs: {
        stdout: { enabled: false },
        http: [
          {
            id: 'remote-main',
            url: 'https://logs.example.com/intake',
          },
        ],
      },
    });

    try {
      await expect(controlLoggingRuntime(state, 'pause', {
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      })).resolves.toEqual(expect.objectContaining({
        ok: true,
        action: 'pause',
        channel: 'default',
        transport: 'http',
        destinationId: 'remote-main',
      }));
    } finally {
      await resetLoggingPluginState(state);
    }
  });

  it('routes sink controls through configured sinks', async () => {
    const sinkControl = vi.fn(async (action, options) => ({
      action,
      destinations: [
        {
          id: 'custom-sink',
          action,
          ok: true,
          changed: true,
          message: JSON.stringify(options),
          runtime: {},
        },
      ],
    }));

    registerLoggingSink({
      type: 'custom-sink',
      create() {
        return {
          enqueue: vi.fn(async () => undefined),
          control: sinkControl,
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'replay', 'purge', 'test'],
              destinations: [],
            };
          },
          async close() {},
        };
      },
    });

    const state = createLoggingPluginState();
    await initializeLoggingPluginState(state, {
      outputs: {
        stdout: { enabled: false },
        sinks: [
          {
            id: 'custom-sink',
            type: 'custom-sink',
          },
        ],
      },
    });

    try {
      await expect(controlLoggingRuntime(state, 'pause', {
        channel: 'default',
        sinkId: 'custom-sink',
        destinationId: 'custom-sink',
      })).resolves.toEqual(expect.objectContaining({
        ok: true,
        action: 'pause',
        channel: 'default',
        sinkId: 'custom-sink',
        destinationId: 'custom-sink',
      }));
      expect(sinkControl).toHaveBeenCalledWith('pause', {
        destinationId: 'custom-sink',
        confirmPurge: false,
        confirmAll: false,
      });
    } finally {
      await resetLoggingPluginState(state);
    }
  });
});
