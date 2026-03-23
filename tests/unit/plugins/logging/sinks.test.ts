import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  compileLoggingSinks,
  createBufferedHttpLoggingSink,
  describeLoggingSinks,
  registerLoggingSink,
  resetLoggingSinkRegistry,
} from '../../../../src/plugins/logging/sinks.js';
import {
  registerLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
} from '../../../../src/plugins/logging/vendor-profiles.js';

describe('logging sink registry', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock);
    fetchMock.mockReset();
    resetLoggingSinkRegistry();
    resetLoggingVendorProfileRegistry();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    resetLoggingSinkRegistry();
    resetLoggingVendorProfileRegistry();
  });

  it('uses registered vendor profiles with the built-in buffered-http sink helper', async () => {
    fetchMock.mockResolvedValue(new Response('{}', { status: 202 }));

    registerLoggingVendorProfile({
      type: 'splunk-hec',
      buildPayload({ event, config }) {
        return {
          event: event.shaped,
          sourcetype: typeof config.sourcetype === 'string' ? config.sourcetype : 'plugcore',
        };
      },
    });

    const sink = createBufferedHttpLoggingSink({
      id: 'splunk-main',
      profile: 'splunk-hec',
      url: 'https://logs.example.com/services/collector/event',
      delivery: {
        batch: {
          maxItems: 1,
          flushIntervalMs: 1,
        },
      },
      profileConfig: {
        sourcetype: 'json',
      },
    });

    await sink.enqueue({
      shaped: {
        msg: 'response sent',
        eventType: 'http.response',
      },
    });

    await vi.waitFor(() => {
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    const [, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    const payload = JSON.parse(options.body as string);
    expect(payload[0]).toEqual({
      event: {
        msg: 'response sent',
        eventType: 'http.response',
      },
      sourcetype: 'json',
    });

    await sink.close();
  });

  it('compiles registered custom sink definitions and exposes runtime state', async () => {
    const captured: Array<Record<string, unknown>> = [];

    registerLoggingSink({
      type: 'memory-sink',
      create({ sink }) {
        return {
          async enqueue(event) {
            captured.push(event.shaped);
          },
          async control(action) {
            return {
              action,
              destinations: [{
                id: sink.id,
                action,
                ok: true,
                changed: false,
                message: 'noop',
                runtime: {
                  acceptedEvents: captured.length,
                },
              }],
            };
          },
          getRuntimeState() {
            return {
              supportedActions: ['pause', 'resume', 'flush', 'test'],
              destinations: [{
                acceptedEvents: captured.length,
              }],
            };
          },
          async close() {},
        };
      },
    });

    const sinks = compileLoggingSinks(
      [
        {
          id: 'memory-main',
          type: 'memory-sink',
        },
      ],
      'default',
      undefined,
    );

    await sinks[0].instance.enqueue({
      shaped: { msg: 'custom sink event' },
    });

    expect(captured).toEqual([{ msg: 'custom sink event' }]);
    expect(describeLoggingSinks(sinks)).toEqual([
      {
        id: 'memory-main',
        type: 'memory-sink',
        profile: undefined,
        supportedActions: ['pause', 'resume', 'flush', 'test'],
        destinations: [{ acceptedEvents: 1 }],
      },
    ]);
  });
});
