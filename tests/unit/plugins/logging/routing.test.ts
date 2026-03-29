import { describe, expect, it } from 'vitest';
import { matchesOutputRouting, normalizeOutputRouting } from '../../../../src/plugins/logging/routing.js';

describe('logging routing', () => {
  it('fails closed when a routing dimension contains only invalid selectors', () => {
    const routing = normalizeOutputRouting({
      events: ['http.timeout'] as unknown as Array<'http.request'>,
    });

    expect(routing.events).toEqual([]);
    expect(matchesOutputRouting(routing, {
      channel: 'http',
      eventType: 'http.response',
      level: 'info',
      outcome: 'success',
    })).toBe(false);
  });
});
