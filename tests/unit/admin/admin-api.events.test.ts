import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  createAdminApiHarness,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

describe('Admin API events routes', () => {
  let harness: AdminApiHarness;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('GET /events/recent returns events from inspector-query action', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [
        { seq: 2, capturedAt: '2026-03-29T10:00:01Z', channel: 'http', eventType: 'http.response', level: 'info', method: 'GET', path: '/api/test', statusCode: 200, durationMs: 5.2, event: { message: 'response sent' } },
        { seq: 1, capturedAt: '2026-03-29T10:00:00Z', channel: 'http', eventType: 'http.request', level: 'info', method: 'GET', path: '/api/test', event: { message: 'incoming request' } },
      ],
      stats: { enabled: true, bufferSize: 200, currentCount: 2, totalCaptured: 2, oldestSeq: 1, newestSeq: 2 },
    });

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/events/recent' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.events).toHaveLength(2);
    expect(body.stats.currentCount).toBe(2);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-query', expect.objectContaining({}));
  });

  it('GET /events/recent passes filter query params', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [],
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    });

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?channel=audit&eventType=http.error&level=error&method=POST&path=/api&search=timeout&statusMin=500&statusMax=599&since=5&limit=10',
    });
    expect(res.statusCode).toBe(200);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-query', {
      channel: 'audit',
      eventType: 'http.error',
      level: 'error',
      method: 'POST',
      path: '/api',
      search: 'timeout',
      statusMin: 500,
      statusMax: 599,
      since: 5,
      limit: 10,
    });
  });

  it('GET /events/recent rejects invalid numeric query params', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?limit=not-a-number',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: 'Query parameter "limit" must be an integer',
    });
    expect(harness.plugin.controlRuntime).not.toHaveBeenCalled();
  });

  it('rejects impossible status ranges before querying the logging runtime', async () => {
    const recentRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?statusMin=500&statusMax=200',
    });

    expect(recentRes.statusCode).toBe(400);
    expectApiErrorResponse(recentRes.json(), {
      code: 'bad_request',
      message: 'Query parameter "statusMin" must be less than or equal to "statusMax"',
    });

    const aggregateRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/aggregate?statusMin=500&statusMax=200',
    });

    expect(aggregateRes.statusCode).toBe(400);
    expectApiErrorResponse(aggregateRes.json(), {
      code: 'bad_request',
      message: 'Query parameter "statusMin" must be less than or equal to "statusMax"',
    });
    expect(harness.plugin.controlRuntime).not.toHaveBeenCalled();
  });

  it('GET /events/recent clamps large limits to 1000 before hitting the logging runtime', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      events: [],
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    });

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?limit=5000',
    });

    expect(res.statusCode).toBe(200);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-query', {
      limit: 1000,
    });
  });

  it('GET /events/recent returns structured errors when inspector queries fail', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce('inspector offline');

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/events/recent' });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to fetch recent events: inspector offline',
    });
  });

  it('GET /events/aggregate returns inspector aggregation data', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      summary: {
        totalMatches: 2,
        channels: [{ key: 'http', count: 2 }],
        eventTypes: [{ key: 'http.response', count: 2 }],
        levels: [{ key: 'info', count: 2 }],
        methods: [{ key: 'GET', count: 2 }],
        statusClasses: [{ key: '2xx', count: 2 }],
        outcomes: [{ key: 'success', count: 2 }],
        topPaths: [{ path: '/api/test', count: 2, errorCount: 0, avgMs: 12.5, p95Ms: 20, maxMs: 20 }],
        duration: { avgMs: 12.5, p95Ms: 20, maxMs: 20 },
      },
      stats: { enabled: true, bufferSize: 200, currentCount: 2, totalCaptured: 2, oldestSeq: 1, newestSeq: 2 },
    });

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/events/aggregate' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.summary.totalMatches).toBe(2);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-aggregate', expect.objectContaining({}));
  });

  it('GET /events/aggregate passes search and aggregation query params', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      summary: {
        totalMatches: 0,
        channels: [],
        eventTypes: [],
        levels: [],
        methods: [],
        statusClasses: [],
        outcomes: [],
        topPaths: [],
        duration: { avgMs: null, p95Ms: null, maxMs: null },
      },
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    });

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/aggregate?channel=http&eventType=http.response&level=info&method=GET&path=/api&search=tenant%3Aacme&statusMin=200&statusMax=299&since=12&topPaths=8',
    });
    expect(res.statusCode).toBe(200);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-aggregate', {
      channel: 'http',
      eventType: 'http.response',
      level: 'info',
      method: 'GET',
      path: '/api',
      search: 'tenant:acme',
      statusMin: 200,
      statusMax: 299,
      since: 12,
      topPaths: 8,
    });
  });

  it('GET /events/aggregate rejects invalid numeric query params', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/events/aggregate?topPaths=oops',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: 'Query parameter "topPaths" must be an integer',
    });
    expect(harness.plugin.controlRuntime).not.toHaveBeenCalled();
  });

  it('DELETE /events clears the inspector buffer', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 5, oldestSeq: null, newestSeq: null },
    });

    const res = await harness.admin.fastify.inject({ method: 'DELETE', url: '/events' });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.ok).toBe(true);
    expect(body.stats.currentCount).toBe(0);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-clear');
  });

  it('DELETE /events returns structured errors when inspector clear fails', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('clear failed'));

    const res = await harness.admin.fastify.inject({ method: 'DELETE', url: '/events' });

    expect(res.statusCode).toBe(500);
    expectApiErrorResponse(res.json(), {
      code: 'internal_error',
      message: 'Failed to clear recent events: clear failed',
    });
  });

  it('POST /events/simulate forwards simulator requests to the logging plugin', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      source: { type: 'sample', eventType: 'http.response', channel: 'http', method: 'POST', path: '/orders' },
      canonicalEvent: { eventType: 'http.response' },
      shapedEvent: { eventType: 'http.response' },
      routing: [],
      targetPreview: null,
    });

    const payload = {
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.response',
          channel: 'http',
          request: { method: 'POST', path: '/orders' },
          response: { statusCode: 200 },
        },
      },
      target: {
        kind: 'output',
        transport: 'http',
        id: 'primary-http',
      },
    };

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/events/simulate',
      payload,
    });

    expect(res.statusCode).toBe(200);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('inspector-simulate', payload);
    expect(res.json().ok).toBe(true);
  });

  it('POST /events/privacy-preview forwards privacy preview requests to the logging plugin', async () => {
    (harness.plugin.controlRuntime as ReturnType<typeof vi.fn>).mockResolvedValueOnce({
      ok: true,
      before: {},
      after: {},
      changes: [],
      privacy: {
        redaction: { profile: 'strict', headers: [], queryParams: [], bodyFields: [] },
        masking: { enabled: false, builtinPatterns: [], customPatterns: [], maskFields: [], replacement: '[MASKED]' },
      },
    });

    const payload = {
      source: {
        type: 'sample',
        sample: {
          eventType: 'http.request',
          channel: 'http',
          request: { method: 'POST', path: '/checkout' },
        },
      },
    };

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/events/privacy-preview',
      payload,
    });

    expect(res.statusCode).toBe(200);
    expect((harness.plugin.controlRuntime as ReturnType<typeof vi.fn>)).toHaveBeenCalledWith('privacy-preview', payload);
    expect(res.json().ok).toBe(true);
  });

  it('GET /events/recent returns 404 when logging plugin is not registered', async () => {
    await harness.registry.unregister('logging');
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/events/recent' });
    expect(res.statusCode).toBe(404);
  });

  it('GET /events/aggregate returns 404 when logging plugin is not registered', async () => {
    await harness.registry.unregister('logging');
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/events/aggregate' });
    expect(res.statusCode).toBe(404);
  });

  it('DELETE /events returns 404 when logging plugin is not registered', async () => {
    await harness.registry.unregister('logging');
    const res = await harness.admin.fastify.inject({ method: 'DELETE', url: '/events' });
    expect(res.statusCode).toBe(404);
  });

  it('POST /events/simulate returns 404 when logging plugin is not registered', async () => {
    await harness.registry.unregister('logging');
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/events/simulate',
      payload: { source: { type: 'sample', sample: { eventType: 'http.response' } } },
    });
    expect(res.statusCode).toBe(404);
  });

  it('POST /events/privacy-preview returns 404 when logging plugin is not registered', async () => {
    await harness.registry.unregister('logging');
    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/events/privacy-preview',
      payload: { source: { type: 'sample', sample: { eventType: 'http.request' } } },
    });
    expect(res.statusCode).toBe(404);
  });
});
