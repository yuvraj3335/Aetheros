import { describe, expect, it } from 'vitest';
import { RuntimeMetricsCollector } from '../../../src/telemetry/runtime-metrics.js';

describe('RuntimeMetricsCollector', () => {
  it('records config load timing, validation totals, rule evaluations, cache lookups, and config mutations', () => {
    const collector = new RuntimeMetricsCollector(1_000);

    collector.recordConfigLoad(12, 0);
    collector.recordConfigLoad(30, 500);
    collector.recordValidationErrors('bootstrap', 2);
    collector.recordValidationErrors('rules', 1);
    collector.recordRuleEvaluation(0.8, 100);
    collector.recordRuleEvaluation(2.4, 700);
    collector.recordPolicyCacheLookup(false, 100);
    collector.recordPolicyCacheLookup(true, 700);
    collector.recordConfigMutation('history-apply');
    collector.recordConfigMutation('rollback');

    const snapshot = collector.getSnapshot(1_000);

    expect(snapshot.configLoadDurationMs.count).toBe(2);
    expect(snapshot.configLoadDurationMs.p50).toBe(12);
    expect(snapshot.configLoadDurationMs.p95).toBe(30);
    expect(snapshot.ruleEvaluationDurationMs.count).toBe(2);
    expect(snapshot.ruleEvaluationDurationMs.p50).toBe(0.8);
    expect(snapshot.ruleEvaluationDurationMs.p95).toBe(2.4);
    expect(snapshot.validation).toEqual({
      totalErrors: 3,
      scopes: [
        { scope: 'bootstrap', totalErrors: 2 },
        { scope: 'rules', totalErrors: 1 },
      ],
    });
    expect(snapshot.policyCache).toEqual({
      hits: 1,
      misses: 1,
      hitRate: 0.5,
    });
    expect(snapshot.configMutations).toEqual({
      total: 2,
      rollbacks: 1,
      kinds: [
        { kind: 'history-apply', count: 1 },
        { kind: 'rollback', count: 1 },
      ],
    });
  });

  it('clears all collected state', () => {
    const collector = new RuntimeMetricsCollector();

    collector.recordConfigLoad(5);
    collector.recordValidationErrors('logging', 2);
    collector.recordRuleEvaluation(0.4);
    collector.recordPolicyCacheLookup(true);
    collector.recordConfigMutation('plugin-update');
    collector.clear();

    expect(collector.getSnapshot()).toMatchObject({
      configLoadDurationMs: expect.objectContaining({ count: 0 }),
      ruleEvaluationDurationMs: expect.objectContaining({ count: 0 }),
      validation: {
        totalErrors: 0,
        scopes: [],
      },
      policyCache: {
        hits: 0,
        misses: 0,
        hitRate: null,
      },
      configMutations: {
        total: 0,
        rollbacks: 0,
        kinds: [],
      },
    });
  });
});
