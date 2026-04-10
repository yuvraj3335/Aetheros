import type http from 'node:http';
import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { readRequestBody } from '../../../src/core/body-handling.js';

function createBufferedRequest(): PassThrough & http.IncomingMessage {
  const req = new PassThrough() as PassThrough & http.IncomingMessage;
  Object.defineProperty(req, 'complete', {
    configurable: true,
    enumerable: true,
    writable: true,
    value: false,
  });
  return req;
}

describe('readRequestBody', () => {
  it('drains already-ended request bodies without installing dangling listeners', async () => {
    const req = createBufferedRequest();
    req.end('ready-body');
    await new Promise<void>((resolve) => setImmediate(resolve));
    req.complete = true;

    const body = await readRequestBody(req, 64);

    expect(body?.toString()).toBe('ready-body');
    expect(req.listenerCount('data')).toBe(0);
    expect(req.listenerCount('end')).toBe(0);
    expect(req.listenerCount('error')).toBe(0);
    expect(req.listenerCount('close')).toBe(0);
  });

  it('removes request listeners after buffering an active request stream', async () => {
    const req = createBufferedRequest();
    const bodyPromise = readRequestBody(req, 64);

    req.write('hello');
    req.end('-world');
    req.complete = true;

    const body = await bodyPromise;

    expect(body?.toString()).toBe('hello-world');
    expect(req.listenerCount('data')).toBe(0);
    expect(req.listenerCount('end')).toBe(0);
    expect(req.listenerCount('error')).toBe(0);
    expect(req.listenerCount('close')).toBe(0);
  });
});
