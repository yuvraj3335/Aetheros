import { describe, expect, it } from 'vitest';
import {
  calculatePercentiles,
  createRuleBenchmarkRules,
  formatBenchmarkBaselineMarkdown,
  type BenchmarkSuiteReport,
} from '../../../benchmarks/run.js';

describe('benchmark suite helpers', () => {
  it('calculates p50, p95, and p99 from measured latencies', () => {
    const percentiles = calculatePercentiles([5, 1, 3, 2, 4, 6, 7, 8, 9, 10]);

    expect(percentiles).toEqual({
      p50: 5,
      p95: 10,
      p99: 10,
    });
  });

  it('creates deterministic rule-matching benchmark fixtures for the requested rule count', () => {
    const rules = createRuleBenchmarkRules(5);

    expect(rules).toHaveLength(5);
    expect(rules.at(-1)).toEqual(expect.objectContaining({
      id: 'benchmark-rule-5-4',
      plugin: 'logging',
      match: {
        path: '/bench/target',
      },
    }));
    expect(rules.slice(0, -1).every((rule, index) => rule.match.path === `/bench/no-match-${index}`)).toBe(true);
  });

  it('renders a markdown baseline with command guidance and benchmark tables', () => {
    const report: BenchmarkSuiteReport = {
      environment: {
        generatedAt: '2026-04-12T12:00:00.000Z',
        nodeVersion: 'v25.0.0',
        platform: 'darwin arm64',
        cpuModel: 'Apple Test CPU',
        logicalCpuCount: 10,
        memoryGb: 32,
      },
      scenarios: [
        {
          id: 'proxy-throughput',
          label: 'Proxy throughput',
          kind: 'http',
          throughput: 4200,
          throughputUnit: 'req/s',
          latencyMs: { p50: 1.2, p95: 2.8, p99: 4.1 },
          samples: 1000,
          notes: 'Streaming GET /health with no plugins enabled.',
        },
        {
          id: 'pipeline-latency',
          label: 'Plugin pipeline latency',
          kind: 'micro',
          throughput: 125000,
          throughputUnit: 'ops/s',
          latencyMs: { p50: 0.15, p95: 0.24, p99: 0.31 },
          samples: 160,
          notes: 'Fresh request/response plugin cycle.',
        },
      ],
    };

    const markdown = formatBenchmarkBaselineMarkdown(report);

    expect(markdown).toContain('# Aetheros Performance Benchmark Baseline');
    expect(markdown).toContain('## Commands');
    expect(markdown).toContain('`npm run benchmark`');
    expect(markdown).toContain('| Proxy throughput | 4,200 req/s | 1.20 ms | 2.80 ms | 4.10 ms | Streaming GET /health with no plugins enabled. |');
    expect(markdown).toContain('| Plugin pipeline latency | 125,000 ops/s | 0.150 ms | 0.240 ms | 0.310 ms | Fresh request/response plugin cycle. |');
  });
});
