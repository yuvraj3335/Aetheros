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
});
