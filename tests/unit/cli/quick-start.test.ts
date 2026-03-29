import { describe, expect, it, vi } from 'vitest';
import type { CapturedEvent } from '../../../src/plugins/logging.plugin.js';
import { formatFirstLogMessage, startQuickStartFirstLogWatcher } from '../../../src/cli/quick-start.js';

describe('quick-start helpers', () => {
  it('formats a captured event into the quick-start terminal message', () => {
    const event = {
      seq: 1,
      capturedAt: new Date().toISOString(),
      channel: 'http',
      eventType: 'http.response',
      level: 'info',
      method: 'get',
      path: '/health',
      statusCode: 200,
      event: {},
    } as CapturedEvent;

    expect(formatFirstLogMessage(event)).toBe('Your first log: GET /health -> 200 (http.response)');
  });

  it('announces the first captured log once and stops polling', async () => {
    vi.useFakeTimers();

    const onFirstLog = vi.fn();
    const controlRuntime = vi.fn().mockResolvedValue({
      ok: true,
      events: [
        {
          seq: 1,
          capturedAt: new Date().toISOString(),
          channel: 'http',
          eventType: 'http.response',
          level: 'info',
          method: 'get',
          path: '/health',
          statusCode: 200,
          event: {},
        },
      ],
      stats: {},
    });

    const watcher = startQuickStartFirstLogWatcher({
      get: vi.fn(() => ({
        getRuntimeState: vi.fn(() => ({
          inspector: {
            totalCaptured: 1,
            newestSeq: 1,
          },
        })),
        controlRuntime,
      })),
    }, { onFirstLog, intervalMs: 10 });

    await vi.advanceTimersByTimeAsync(20);

    expect(controlRuntime).toHaveBeenCalledWith('inspector-query', {
      since: 0,
      limit: 1,
    });
    expect(onFirstLog).toHaveBeenCalledWith('Your first log: GET /health -> 200 (http.response)', expect.objectContaining({
      path: '/health',
    }));

    watcher.stop();
    vi.useRealTimers();
  });

  it('falls back to a generic first-log message when the inspector event cannot be read', async () => {
    vi.useFakeTimers();

    const onFirstLog = vi.fn();

    const watcher = startQuickStartFirstLogWatcher({
      get: vi.fn(() => ({
        getRuntimeState: vi.fn(() => ({
          inspector: {
            totalCaptured: 1,
            newestSeq: 1,
          },
        })),
      })),
    }, { onFirstLog, intervalMs: 10 });

    await vi.advanceTimersByTimeAsync(20);

    expect(onFirstLog).toHaveBeenCalledWith(
      'Your first log has arrived. Open the Event Inspector to inspect it live.',
      undefined,
    );

    watcher.stop();
    vi.useRealTimers();
  });
});
