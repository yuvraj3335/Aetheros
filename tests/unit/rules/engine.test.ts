import { describe, expect, it } from 'vitest';
import type { RuleConfig } from '../../../src/config/schema.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { RuleEngine } from '../../../src/rules/engine.js';

function makePlugin(name: string, priority: number): Plugin {
  return {
    metadata: { name, version: '1.0.0', priority },
  };
}

function makeCtx(overrides: Partial<Parameters<RuleEngine['evaluate']>[0]> = {}) {
  return {
    path: '/orders',
    method: 'GET',
    headers: {},
    clientIp: '127.0.0.1',
    ...overrides,
  };
}

describe('RuleEngine', () => {
  it('applies plugins without rules by default', () => {
    const engine = new RuleEngine([]);
    const plugins = [makePlugin('logging', 90)];

    expect(engine.evaluate(makeCtx(), plugins)).toEqual([
      { plugin: plugins[0], config: null },
    ]);
  });

  it('applies the first matching logging rule override', () => {
    const rules: RuleConfig[] = [
      {
        plugin: 'logging',
        match: { path: '/orders' },
        config: { preset: 'dev' },
      },
      {
        plugin: 'logging',
        match: { path: '/orders' },
        config: { preset: 'service' },
      },
    ];
    const engine = new RuleEngine(rules);
    const plugins = [makePlugin('logging', 90)];

    const [result] = engine.evaluate(makeCtx({ path: '/orders' }), plugins);

    expect(result.config).toEqual({ preset: 'dev' });
  });

  it('returns the matched rule definition alongside the effective override', () => {
    const rules: RuleConfig[] = [
      {
        id: 'route-output-rule',
        plugin: 'logging',
        match: { path: '/orders' },
        delivery: {
          outputs: [
            { transport: 'http', destinationId: 'route-http' },
          ],
        },
      },
    ];
    const engine = new RuleEngine(rules);
    const plugins = [makePlugin('logging', 90)];

    const [result] = engine.evaluate(makeCtx({ path: '/orders' }), plugins);

    expect(result.rule).toEqual(rules[0]);
  });

  it('keeps the logging plugin enabled when rules do not match', () => {
    const engine = new RuleEngine([
      {
        plugin: 'logging',
        match: { path: '/health' },
        config: { preset: 'dev' },
      },
    ]);
    const plugins = [makePlugin('logging', 90)];

    const [result] = engine.evaluate(makeCtx({ path: '/orders' }), plugins);

    expect(result.plugin.metadata.name).toBe('logging');
    expect(result.config).toBeNull();
  });

  it('treats malformed encoded paths as non-matching instead of throwing', () => {
    const engine = new RuleEngine([
      {
        plugin: 'logging',
        match: { path: '/orders/:id' },
        config: { preset: 'dev' },
      },
    ]);
    const plugins = [makePlugin('logging', 90)];

    const [result] = engine.evaluate(makeCtx({ path: '/orders/%E0%A4%A' }), plugins);

    expect(result.plugin.metadata.name).toBe('logging');
    expect(result.config).toBeNull();
  });

  it('can disable the logging plugin for matching traffic', () => {
    const engine = new RuleEngine([
      {
        plugin: 'logging',
        match: { path: '/health' },
        enabled: false,
      },
    ]);
    const plugins = [makePlugin('logging', 90)];

    const results = engine.evaluate(makeCtx({ path: '/health' }), plugins);

    expect(results).toEqual([]);
  });

  it('reports compiled rule metadata', () => {
    const engine = new RuleEngine([
      {
        id: 'rule-1',
        plugin: 'logging',
        match: { path: '/orders' },
        enabled: true,
      },
    ]);

    expect(engine.getRules()).toEqual([
      { id: 'rule-1', plugin: 'logging', enabled: true },
    ]);
    expect(engine.ruleCount).toBe(1);
  });

  describe('match counters', () => {
    it('increments totalMatches and sets lastMatchAt on match', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/orders' }, config: { preset: 'dev' } },
      ]);
      const plugins = [makePlugin('logging', 90)];

      const before = engine.getStats();
      expect(before[0].totalMatches).toBe(0);
      expect(before[0].lastMatchAt).toBeNull();

      engine.evaluate(makeCtx({ path: '/orders' }), plugins);
      engine.evaluate(makeCtx({ path: '/orders' }), plugins);

      const after = engine.getStats();
      expect(after[0].totalMatches).toBe(2);
      expect(after[0].lastMatchAt).toBeTypeOf('number');
      expect(after[0].lastMatchAt).toBeGreaterThan(0);
    });

    it('does not increment counters when no rule matches', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/health' } },
      ]);
      const plugins = [makePlugin('logging', 90)];

      engine.evaluate(makeCtx({ path: '/orders' }), plugins);

      const stats = engine.getStats();
      expect(stats[0].totalMatches).toBe(0);
      expect(stats[0].lastMatchAt).toBeNull();
    });

    it('increments counters even for disabled rules', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/health' }, enabled: false },
      ]);
      const plugins = [makePlugin('logging', 90)];

      engine.evaluate(makeCtx({ path: '/health' }), plugins);

      const stats = engine.getStats();
      expect(stats[0].totalMatches).toBe(1);
    });

    it('tracks counters per rule independently', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/api' }, config: { level: 'debug' } },
        { id: 'r2', plugin: 'logging', match: { path: '/health' }, config: { level: 'warn' } },
      ]);
      const plugins = [makePlugin('logging', 90)];

      engine.evaluate(makeCtx({ path: '/api' }), plugins);
      engine.evaluate(makeCtx({ path: '/api' }), plugins);
      engine.evaluate(makeCtx({ path: '/health' }), plugins);

      const stats = engine.getStats();
      expect(stats[0].totalMatches).toBe(2);
      expect(stats[1].totalMatches).toBe(1);
    });
  });

  describe('exportStats and stat preservation', () => {
    it('exports stats as a map', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/api' } },
      ]);
      const plugins = [makePlugin('logging', 90)];

      engine.evaluate(makeCtx({ path: '/api' }), plugins);

      const exported = engine.exportStats();
      expect(exported.get('r1')?.totalMatches).toBe(1);
      expect(exported.get('r1')?.lastMatchAt).toBeTypeOf('number');
    });

    it('preserves stats from a previous engine on reconstruction', () => {
      const engine1 = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/api' } },
      ]);
      const plugins = [makePlugin('logging', 90)];

      engine1.evaluate(makeCtx({ path: '/api' }), plugins);
      engine1.evaluate(makeCtx({ path: '/api' }), plugins);
      engine1.evaluate(makeCtx({ path: '/api' }), plugins);

      const prevStats = engine1.exportStats();

      const engine2 = new RuleEngine(
        [{ id: 'r1', plugin: 'logging', match: { path: '/api' } }],
        prevStats,
      );

      const stats = engine2.getStats();
      expect(stats[0].totalMatches).toBe(3);
    });

    it('starts fresh for rules not in previous stats', () => {
      const prevStats = new Map<string, { totalMatches: number; lastMatchAt: number | null }>();
      prevStats.set('r1', { totalMatches: 5, lastMatchAt: 1000 });

      const engine = new RuleEngine(
        [
          { id: 'r1', plugin: 'logging', match: { path: '/api' } },
          { id: 'r2', plugin: 'logging', match: { path: '/health' } },
        ],
        prevStats,
      );

      const stats = engine.getStats();
      expect(stats[0].totalMatches).toBe(5);
      expect(stats[1].totalMatches).toBe(0);
    });

    it('preserves duplicate rule ids without overwriting exported stats', () => {
      const plugins = [makePlugin('logging', 90)];
      const engine1 = new RuleEngine([
        { id: 'duplicate', plugin: 'logging', match: { path: '/orders' } },
        { id: 'duplicate', plugin: 'logging', match: { path: '/health' } },
      ]);

      engine1.evaluate(makeCtx({ path: '/orders' }), plugins);
      engine1.evaluate(makeCtx({ path: '/health' }), plugins);

      const prevStats = engine1.exportStats();
      expect(prevStats.size).toBe(2);

      const engine2 = new RuleEngine([
        { id: 'duplicate', plugin: 'logging', match: { path: '/orders' } },
        { id: 'duplicate', plugin: 'logging', match: { path: '/health' } },
      ], prevStats);

      const stats = engine2.getStats();
      expect(stats[0].totalMatches).toBe(1);
      expect(stats[1].totalMatches).toBe(1);
    });
  });

  describe('testMatch', () => {
    it('returns IDs of all matching rules without incrementing counters', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/api' } },
        { id: 'r2', plugin: 'logging', match: { path: '/health' } },
        { id: 'r3', plugin: 'logging', match: { path: '/api' } },
      ]);

      const matched = engine.testMatch(makeCtx({ path: '/api' }));
      expect(matched).toEqual(['r1', 'r3']);

      const stats = engine.getStats();
      expect(stats[0].totalMatches).toBe(0);
      expect(stats[2].totalMatches).toBe(0);
    });

    it('returns empty array when no rules match', () => {
      const engine = new RuleEngine([
        { id: 'r1', plugin: 'logging', match: { path: '/health' } },
      ]);

      const matched = engine.testMatch(makeCtx({ path: '/api' }));
      expect(matched).toEqual([]);
    });
  });
});
