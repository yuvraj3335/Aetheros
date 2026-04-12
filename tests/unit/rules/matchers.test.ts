import { describe, it, expect } from 'vitest';
import {
  compilePathMatcher,
  compileMethodMatcher,
  compileHeaderMatcher,
  compileClientIpMatcher,
  compileMatcher,
  createPathMatcherCache,
  type MatchContext,
} from '../../../src/rules/matchers.js';

function makeCtx(overrides: Partial<MatchContext> = {}): MatchContext {
  return {
    path: '/api/users',
    method: 'GET',
    headers: {},
    clientIp: '192.168.1.1',
    ...overrides,
  };
}

// ─── Path Matcher ────────────────────────────────────────────────────────────

describe('compilePathMatcher', () => {
  it('should match an exact path', () => {
    const fn = compilePathMatcher('/api/users');
    expect(fn(makeCtx({ path: '/api/users' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users/123' }))).toBe(false);
    expect(fn(makeCtx({ path: '/other' }))).toBe(false);
  });

  it('should match parameterized paths', () => {
    const fn = compilePathMatcher('/api/users/:id');
    expect(fn(makeCtx({ path: '/api/users/123' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users/abc' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users' }))).toBe(false);
    expect(fn(makeCtx({ path: '/api/users/123/posts' }))).toBe(false);
  });

  it('should match wildcard/glob patterns', () => {
    const fn = compilePathMatcher('/api/{*rest}');
    expect(fn(makeCtx({ path: '/api/users' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users/123' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users/123/posts' }))).toBe(true);
    expect(fn(makeCtx({ path: '/other' }))).toBe(false);
  });

  it('should support documented double-star glob patterns', () => {
    const fn = compilePathMatcher('/api/**');
    expect(fn(makeCtx({ path: '/api' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users/123' }))).toBe(true);
    expect(fn(makeCtx({ path: '/other' }))).toBe(false);
  });

  it('should support single-star segment globs', () => {
    const fn = compilePathMatcher('/api/*');
    expect(fn(makeCtx({ path: '/api/users' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api/users/123' }))).toBe(false);
    expect(fn(makeCtx({ path: '/api' }))).toBe(false);
  });

  it('should match root path', () => {
    const fn = compilePathMatcher('/');
    expect(fn(makeCtx({ path: '/' }))).toBe(true);
    expect(fn(makeCtx({ path: '/api' }))).toBe(false);
  });

  it('should handle URL-encoded path segments', () => {
    const fn = compilePathMatcher('/api/users/:name');
    expect(fn(makeCtx({ path: '/api/users/John%20Doe' }))).toBe(true);
  });

  it('should treat malformed encoded path segments as non-matches', () => {
    const fn = compilePathMatcher('/api/users/:name');
    expect(fn(makeCtx({ path: '/api/users/%E0%A4%A' }))).toBe(false);
  });

  it('reuses cached compiled matchers for identical path patterns', () => {
    const cache = createPathMatcherCache();

    const first = compilePathMatcher('/api/users/:id', { pathMatcherCache: cache });
    const second = compilePathMatcher('/api/users/:id', { pathMatcherCache: cache });

    expect(second).toBe(first);
  });

  it('evicts the least recently used compiled matcher when the cache limit is reached', () => {
    const cache = createPathMatcherCache(2);

    const first = compilePathMatcher('/orders/:id', { pathMatcherCache: cache });
    const second = compilePathMatcher('/health', { pathMatcherCache: cache });
    compilePathMatcher('/orders/:id', { pathMatcherCache: cache });
    compilePathMatcher('/metrics', { pathMatcherCache: cache });

    const retained = compilePathMatcher('/orders/:id', { pathMatcherCache: cache });
    const evicted = compilePathMatcher('/health', { pathMatcherCache: cache });

    expect(retained).toBe(first);
    expect(evicted).not.toBe(second);
  });
});

// ─── Method Matcher ──────────────────────────────────────────────────────────

describe('compileMethodMatcher', () => {
  it('should match allowed methods', () => {
    const fn = compileMethodMatcher(['GET', 'POST']);
    expect(fn(makeCtx({ method: 'GET' }))).toBe(true);
    expect(fn(makeCtx({ method: 'POST' }))).toBe(true);
    expect(fn(makeCtx({ method: 'PUT' }))).toBe(false);
    expect(fn(makeCtx({ method: 'DELETE' }))).toBe(false);
  });

  it('should be case-insensitive', () => {
    const fn = compileMethodMatcher(['get', 'post']);
    expect(fn(makeCtx({ method: 'GET' }))).toBe(true);
    expect(fn(makeCtx({ method: 'get' }))).toBe(true);
    expect(fn(makeCtx({ method: 'Post' }))).toBe(true);
  });

  it('should match a single method', () => {
    const fn = compileMethodMatcher(['DELETE']);
    expect(fn(makeCtx({ method: 'DELETE' }))).toBe(true);
    expect(fn(makeCtx({ method: 'GET' }))).toBe(false);
  });
});

// ─── Header Matcher ──────────────────────────────────────────────────────────

describe('compileHeaderMatcher', () => {
  it('should match when header is present with correct value', () => {
    const fn = compileHeaderMatcher({ 'content-type': 'application/json' });
    expect(fn(makeCtx({ headers: { 'content-type': 'application/json' } }))).toBe(true);
    expect(fn(makeCtx({ headers: { 'content-type': 'text/html' } }))).toBe(false);
  });

  it('should be case-insensitive on header names', () => {
    const fn = compileHeaderMatcher({ 'Content-Type': 'application/json' });
    expect(fn(makeCtx({ headers: { 'content-type': 'application/json' } }))).toBe(true);
    expect(fn(makeCtx({ headers: { 'CONTENT-TYPE': 'application/json' } }))).toBe(true);
  });

  it('should require all headers to match (AND)', () => {
    const fn = compileHeaderMatcher({
      'content-type': 'application/json',
      'x-api-version': 'v2',
    });
    expect(
      fn(makeCtx({ headers: { 'content-type': 'application/json', 'x-api-version': 'v2' } })),
    ).toBe(true);
    expect(
      fn(makeCtx({ headers: { 'content-type': 'application/json' } })),
    ).toBe(false);
    expect(
      fn(makeCtx({ headers: { 'content-type': 'application/json', 'x-api-version': 'v1' } })),
    ).toBe(false);
  });

  it('should not match when header is missing', () => {
    const fn = compileHeaderMatcher({ 'x-custom': 'value' });
    expect(fn(makeCtx({ headers: {} }))).toBe(false);
  });

  it('should handle array header values (use first element)', () => {
    const fn = compileHeaderMatcher({ accept: 'application/json' });
    expect(fn(makeCtx({ headers: { accept: ['application/json', 'text/html'] } }))).toBe(true);
    expect(fn(makeCtx({ headers: { accept: ['text/html', 'application/json'] } }))).toBe(false);
  });
});

// ─── Client IP Matcher ───────────────────────────────────────────────────────

describe('compileClientIpMatcher', () => {
  it('should match exact IPv4 address', () => {
    const fn = compileClientIpMatcher(['192.168.1.1']);
    expect(fn(makeCtx({ clientIp: '192.168.1.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '192.168.1.2' }))).toBe(false);
  });

  it('should match CIDR range', () => {
    const fn = compileClientIpMatcher(['10.0.0.0/8']);
    expect(fn(makeCtx({ clientIp: '10.0.0.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '10.255.255.255' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '11.0.0.1' }))).toBe(false);
  });

  it('should match /24 subnet', () => {
    const fn = compileClientIpMatcher(['192.168.1.0/24']);
    expect(fn(makeCtx({ clientIp: '192.168.1.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '192.168.1.254' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '192.168.2.1' }))).toBe(false);
  });

  it('should match multiple IPs/ranges (OR)', () => {
    const fn = compileClientIpMatcher(['10.0.0.1', '172.16.0.0/12']);
    expect(fn(makeCtx({ clientIp: '10.0.0.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '172.16.5.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '192.168.1.1' }))).toBe(false);
  });

  it('should match IPv6 loopback', () => {
    const fn = compileClientIpMatcher(['::1']);
    expect(fn(makeCtx({ clientIp: '::1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '::2' }))).toBe(false);
  });

  it('should return false for invalid client IP', () => {
    const fn = compileClientIpMatcher(['10.0.0.0/8']);
    expect(fn(makeCtx({ clientIp: 'not-an-ip' }))).toBe(false);
  });

  it('should match IPv6-mapped IPv4 CIDR ranges', () => {
    const fn = compileClientIpMatcher(['::ffff:192.168.0.0/112']);
    expect(fn(makeCtx({ clientIp: '192.168.1.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '::ffff:192.168.1.1' }))).toBe(true);
    expect(fn(makeCtx({ clientIp: '10.0.0.1' }))).toBe(false);
  });
});

// ─── Composite Matcher (compileMatcher) ──────────────────────────────────────

describe('compileMatcher', () => {
  it('should match everything when no conditions are specified', () => {
    const m = compileMatcher({});
    expect(m.match(makeCtx())).toBe(true);
    expect(m.match(makeCtx({ path: '/any', method: 'DELETE', clientIp: '1.2.3.4' }))).toBe(true);
  });

  it('should AND all conditions together', () => {
    const m = compileMatcher({
      path: '/api/{*rest}',
      methods: ['GET', 'POST'],
      headers: { 'content-type': 'application/json' },
      clientIp: '192.168.0.0/16',
    });

    // All conditions met
    expect(
      m.match(
        makeCtx({
          path: '/api/users',
          method: 'GET',
          headers: { 'content-type': 'application/json' },
          clientIp: '192.168.1.1',
        }),
      ),
    ).toBe(true);

    // Path doesn't match
    expect(
      m.match(
        makeCtx({
          path: '/other',
          method: 'GET',
          headers: { 'content-type': 'application/json' },
          clientIp: '192.168.1.1',
        }),
      ),
    ).toBe(false);

    // Method doesn't match
    expect(
      m.match(
        makeCtx({
          path: '/api/users',
          method: 'DELETE',
          headers: { 'content-type': 'application/json' },
          clientIp: '192.168.1.1',
        }),
      ),
    ).toBe(false);

    // Header doesn't match
    expect(
      m.match(
        makeCtx({
          path: '/api/users',
          method: 'GET',
          headers: { 'content-type': 'text/html' },
          clientIp: '192.168.1.1',
        }),
      ),
    ).toBe(false);

    // IP doesn't match
    expect(
      m.match(
        makeCtx({
          path: '/api/users',
          method: 'GET',
          headers: { 'content-type': 'application/json' },
          clientIp: '10.0.0.1',
        }),
      ),
    ).toBe(false);
  });

  it('should OR multiple path patterns', () => {
    const m = compileMatcher({
      path: ['/api/users/:id', '/api/posts/:id'],
    });

    expect(m.match(makeCtx({ path: '/api/users/1' }))).toBe(true);
    expect(m.match(makeCtx({ path: '/api/posts/2' }))).toBe(true);
    expect(m.match(makeCtx({ path: '/api/comments/3' }))).toBe(false);
  });

  it('should handle single path string', () => {
    const m = compileMatcher({ path: '/health' });
    expect(m.match(makeCtx({ path: '/health' }))).toBe(true);
    expect(m.match(makeCtx({ path: '/api' }))).toBe(false);
  });

  it('should handle single clientIp string', () => {
    const m = compileMatcher({ clientIp: '10.0.0.0/8' });
    expect(m.match(makeCtx({ clientIp: '10.1.2.3' }))).toBe(true);
    expect(m.match(makeCtx({ clientIp: '192.168.1.1' }))).toBe(false);
  });

  it('should match path-only rule correctly', () => {
    const m = compileMatcher({ path: '/api/{*rest}' });
    expect(m.match(makeCtx({ path: '/api/test' }))).toBe(true);
    expect(m.match(makeCtx({ path: '/public/test' }))).toBe(false);
  });

  it('should match method-only rule correctly', () => {
    const m = compileMatcher({ methods: ['POST', 'PUT', 'PATCH'] });
    expect(m.match(makeCtx({ method: 'POST' }))).toBe(true);
    expect(m.match(makeCtx({ method: 'GET' }))).toBe(false);
  });
});
