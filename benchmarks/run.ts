import type { IncomingHttpHeaders } from 'node:http';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pino from 'pino';
import type { RuleConfig } from '../src/config/schema.js';
import type { PlugContext } from '../src/core/context.js';
import { PluginPipeline } from '../src/core/pipeline.js';
import { AetherosServer } from '../src/core/server.js';
import { createLoggingPlugin } from '../src/plugins/logging.plugin.js';
import type { Plugin } from '../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../src/plugins/registry.js';
import { RuleEngine } from '../src/rules/engine.js';
import { createTestBackend } from '../tests/fixtures/test-backend.js';

const BENCHMARK_HOST = '127.0.0.1';
const HTTP_DURATION_SECONDS = 4;
const PROXY_CONNECTIONS = 24;
const BODY_BUFFER_CONNECTIONS = 12;
const BODY_PAYLOAD_BYTES = 16 * 1024;
const MICROBENCH_WARMUP_SAMPLES = 40;
const MICROBENCH_MEASURED_SAMPLES = 160;
const MICROBENCH_OPERATIONS_PER_SAMPLE = 25;

export interface BenchmarkPercentiles {
  p50: number;
  p95: number;
  p99: number;
}

export interface BenchmarkEnvironment {
  generatedAt: string;
  nodeVersion: string;
  platform: string;
  cpuModel: string;
  logicalCpuCount: number;
  memoryGb: number;
}

export interface BenchmarkFailures {
  errors: number;
  timeouts: number;
  non2xx: number;
}

export interface BenchmarkScenarioResult {
  id: string;
  label: string;
  kind: 'http' | 'micro';
  throughput: number;
  throughputUnit: 'req/s' | 'ops/s';
  latencyMs: BenchmarkPercentiles;
  samples: number;
  notes: string;
  failures?: BenchmarkFailures;
}

export interface BenchmarkSuiteReport {
  environment: BenchmarkEnvironment;
  scenarios: BenchmarkScenarioResult[];
}

interface MicroBenchmarkMeasurements {
  sampleLatenciesMs: number[];
  totalDurationMs: number;
  totalOperations: number;
}

interface HttpLoadBenchmarkOptions {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
  concurrency: number;
  durationSeconds: number;
  timeoutMs?: number;
}

interface HttpLoadBenchmarkResult {
  throughput: number;
  latencyMs: BenchmarkPercentiles;
  totalRequests: number;
  totalDurationMs: number;
  failures: BenchmarkFailures;
}

interface MicroBenchmarkOptions {
  warmupSamples?: number;
  measuredSamples?: number;
  operationsPerSample?: number;
}

const quietLogger = pino({ level: 'silent' });

function measureDurationMs(startTime: bigint): number {
  return Number(process.hrtime.bigint() - startTime) / 1e6;
}

function quantile(sortedSamples: readonly number[], percentile: number): number {
  const clamped = Math.min(1, Math.max(0, percentile));
  const index = Math.min(
    sortedSamples.length - 1,
    Math.max(0, Math.ceil(sortedSamples.length * clamped) - 1),
  );
  return sortedSamples[index] ?? 0;
}

export function calculatePercentiles(samples: readonly number[]): BenchmarkPercentiles {
  if (samples.length === 0) {
    throw new Error('Cannot calculate percentiles for an empty benchmark sample set');
  }

  const sortedSamples = [...samples].sort((left, right) => left - right);
  return {
    p50: quantile(sortedSamples, 0.50),
    p95: quantile(sortedSamples, 0.95),
    p99: quantile(sortedSamples, 0.99),
  };
}

function buildEnvironment(): BenchmarkEnvironment {
  const primaryCpu = os.cpus()[0];
  return {
    generatedAt: new Date().toISOString(),
    nodeVersion: process.version,
    platform: `${process.platform} ${process.arch}`,
    cpuModel: primaryCpu?.model ?? 'unknown',
    logicalCpuCount: os.cpus().length,
    memoryGb: Number((os.totalmem() / (1024 ** 3)).toFixed(1)),
  };
}

function formatLatencyMs(value: number): string {
  if (value >= 10) {
    return `${value.toFixed(1)} ms`;
  }

  if (value >= 1) {
    return `${value.toFixed(2)} ms`;
  }

  return `${value.toFixed(3)} ms`;
}

function formatThroughput(value: number): string {
  return new Intl.NumberFormat('en-US', {
    maximumFractionDigits: 0,
  }).format(value);
}

function escapeMarkdownTableCell(value: string): string {
  return value.replace(/\|/g, '\\|');
}

async function warmRequest(
  url: string,
  options: {
    method?: string;
    headers?: IncomingHttpHeaders;
    body?: string;
  } = {},
): Promise<void> {
  await new Promise<void>((resolve, reject) => {
    const parsed = new URL(url);
    const request = http.request(
      {
        hostname: parsed.hostname,
        port: parsed.port,
        path: `${parsed.pathname}${parsed.search}`,
        method: options.method ?? 'GET',
        headers: options.headers,
      },
      (response) => {
        response.resume();
        response.on('end', resolve);
      },
    );

    request.on('error', reject);
    if (options.body) {
      request.write(options.body);
    }
    request.end();
  });
}

function summarizeHttpScenario(
  id: string,
  label: string,
  notes: string,
  result: HttpLoadBenchmarkResult,
): BenchmarkScenarioResult {
  const failures = result.failures;

  if (failures.errors > 0 || failures.timeouts > 0 || failures.non2xx > 0) {
    throw new Error(
      `${label} benchmark encountered request failures (${JSON.stringify(failures)})`,
    );
  }

  return {
    id,
    label,
    kind: 'http',
    throughput: result.throughput,
    throughputUnit: 'req/s',
    latencyMs: result.latencyMs,
    samples: result.totalRequests,
    notes,
    failures,
  };
}

function summarizeMicroScenario(
  id: string,
  label: string,
  notes: string,
  measurements: MicroBenchmarkMeasurements,
): BenchmarkScenarioResult {
  return {
    id,
    label,
    kind: 'micro',
    throughput: measurements.totalOperations / (measurements.totalDurationMs / 1000),
    throughputUnit: 'ops/s',
    latencyMs: calculatePercentiles(measurements.sampleLatenciesMs),
    samples: measurements.sampleLatenciesMs.length,
    notes,
  };
}

async function resolveMaybePromise(value: void | Promise<void>): Promise<void> {
  await value;
}

async function runMicroBenchmark(
  task: () => void | Promise<void>,
  options: MicroBenchmarkOptions = {},
): Promise<MicroBenchmarkMeasurements> {
  const warmupSamples = options.warmupSamples ?? MICROBENCH_WARMUP_SAMPLES;
  const measuredSamples = options.measuredSamples ?? MICROBENCH_MEASURED_SAMPLES;
  const operationsPerSample = options.operationsPerSample ?? MICROBENCH_OPERATIONS_PER_SAMPLE;

  for (let sample = 0; sample < warmupSamples; sample += 1) {
    for (let operation = 0; operation < operationsPerSample; operation += 1) {
      await resolveMaybePromise(task());
    }
  }

  const sampleLatenciesMs: number[] = [];
  let totalDurationMs = 0;

  for (let sample = 0; sample < measuredSamples; sample += 1) {
    const startedAt = process.hrtime.bigint();
    for (let operation = 0; operation < operationsPerSample; operation += 1) {
      await resolveMaybePromise(task());
    }

    const elapsedMs = measureDurationMs(startedAt);
    totalDurationMs += elapsedMs;
    sampleLatenciesMs.push(elapsedMs / operationsPerSample);
  }

  return {
    sampleLatenciesMs,
    totalDurationMs,
    totalOperations: measuredSamples * operationsPerSample,
  };
}

function createBufferedPayload(targetBytes = BODY_PAYLOAD_BYTES): string {
  const template = {
    orderId: 'benchmark-order-42',
    payload: '',
  };
  const templateBytes = Buffer.byteLength(JSON.stringify(template));
  const payloadBytes = Math.max(0, targetBytes - templateBytes);
  return JSON.stringify({
    ...template,
    payload: 'x'.repeat(payloadBytes),
  });
}

async function runHttpLoadBenchmark(options: HttpLoadBenchmarkOptions): Promise<HttpLoadBenchmarkResult> {
  const parsed = new URL(options.url);
  if (parsed.protocol !== 'http:') {
    throw new Error(`Unsupported benchmark protocol: ${parsed.protocol}`);
  }

  const agent = new http.Agent({
    keepAlive: true,
    maxSockets: options.concurrency,
    maxFreeSockets: options.concurrency,
  });
  const requestPath = `${parsed.pathname}${parsed.search}`;
  const headers = options.headers;
  const body = options.body;
  const timeoutMs = options.timeoutMs ?? 10_000;
  const deadline = Date.now() + (options.durationSeconds * 1000);
  const latenciesMs: number[] = [];
  const failures: BenchmarkFailures = {
    errors: 0,
    timeouts: 0,
    non2xx: 0,
  };

  let totalRequests = 0;

  const performRequest = async (): Promise<void> => {
    await new Promise<void>((resolve, reject) => {
      const startedAt = process.hrtime.bigint();
      const request = http.request(
        {
          hostname: parsed.hostname,
          port: parsed.port,
          path: requestPath,
          method: options.method ?? 'GET',
          headers,
          agent,
        },
        (response) => {
          response.resume();
          response.once('end', () => {
            totalRequests += 1;
            const statusCode = response.statusCode ?? 0;
            if (statusCode < 200 || statusCode >= 300) {
              failures.non2xx += 1;
            } else {
              latenciesMs.push(measureDurationMs(startedAt));
            }
            resolve();
          });
        },
      );

      request.setTimeout(timeoutMs, () => {
        const timeoutError = new Error('Benchmark request timed out');
        timeoutError.name = 'TimeoutError';
        request.destroy(timeoutError);
      });
      request.on('error', (error) => {
        totalRequests += 1;
        if (error instanceof Error && error.name === 'TimeoutError') {
          failures.timeouts += 1;
        } else {
          failures.errors += 1;
        }
        reject(error);
      });

      if (body) {
        request.write(body);
      }
      request.end();
    }).catch(() => {
      // Failures are already counted above; continue the benchmark window.
    });
  };

  const runWorker = async (): Promise<void> => {
    while (Date.now() < deadline) {
      await performRequest();
    }
  };

  const startedAt = process.hrtime.bigint();
  try {
    await Promise.all(Array.from({ length: options.concurrency }, () => runWorker()));
  } finally {
    agent.destroy();
  }

  if (latenciesMs.length === 0) {
    throw new Error('HTTP benchmark completed without recording any successful requests');
  }

  const totalDurationMs = measureDurationMs(startedAt);
  return {
    throughput: latenciesMs.length / (totalDurationMs / 1000),
    latencyMs: calculatePercentiles(latenciesMs),
    totalRequests,
    totalDurationMs,
    failures,
  };
}

function createBenchmarkContext(): PlugContext {
  return {
    request: {
      id: 'benchmark-request',
      correlationId: 'benchmark-request',
      method: 'POST',
      url: '/bench/orders?tenant=acme',
      path: '/bench/orders',
      query: { tenant: 'acme' },
      headers: {
        'content-type': 'application/json',
        'x-request-id': 'benchmark-request',
      },
      clientIp: '127.0.0.1',
      body: Buffer.from('{"benchmark":true}'),
      startTime: process.hrtime.bigint(),
      timestamp: Date.now(),
    },
    response: {
      statusCode: 200,
      headers: {
        'content-type': 'application/json',
      },
      body: Buffer.from('{"ok":true}'),
      sent: false,
    },
    state: new Map(),
    targetUrl: 'http://127.0.0.1:8080',
    skipProxy: false,
    error: null,
    logger: quietLogger,
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {
      req: {} as PlugContext['raw']['req'],
      res: {
        headersSent: false,
        writableEnded: false,
        destroyed: false,
      } as PlugContext['raw']['res'],
    },
  };
}

function createPipelineBenchmarkPlugins(): Plugin[] {
  return [
    {
      metadata: {
        name: 'benchmark-context',
        version: '1.0.0',
        priority: 10,
      },
      onRequest: async (ctx) => {
        ctx.state.set('route', ctx.request.path);
        ctx.request.headers['x-benchmark-stage'] = 'request';
      },
      onResponse: async (ctx) => {
        ctx.response.headers['x-benchmark-stage'] = 'response';
      },
    },
    {
      metadata: {
        name: 'benchmark-enrichment',
        version: '1.0.0',
        priority: 20,
      },
      onRequest: async (ctx) => {
        ctx.state.set('tenant', ctx.request.query.tenant);
      },
      onResponse: async (ctx) => {
        ctx.state.set('statusCode', ctx.response.statusCode);
      },
    },
    {
      metadata: {
        name: 'benchmark-readback',
        version: '1.0.0',
        priority: 30,
      },
      onRequest: async (ctx) => {
        void ctx.state.get('route');
        void ctx.request.headers['x-benchmark-stage'];
      },
      onResponse: async (ctx) => {
        void ctx.state.get('statusCode');
        void ctx.response.headers['x-benchmark-stage'];
      },
    },
  ];
}

export function createRuleBenchmarkRules(ruleCount: number): RuleConfig[] {
  return Array.from({ length: ruleCount }, (_, index) => ({
    id: `benchmark-rule-${ruleCount}-${index}`,
    plugin: 'logging',
    match: {
      path: index === ruleCount - 1 ? '/bench/target' : `/bench/no-match-${index}`,
    },
    config: index === ruleCount - 1
      ? {
        capture: {
          response: {
            enabled: false,
          },
        },
      }
      : undefined,
  }));
}

async function benchmarkProxyThroughput(): Promise<BenchmarkScenarioResult> {
  const backend = await createTestBackend({ host: BENCHMARK_HOST });
  const server = new AetherosServer({
    port: 0,
    host: BENCHMARK_HOST,
    proxy: { target: backend.url },
    logger: quietLogger,
  });

  await server.start();

  try {
    const proxyUrl = `http://${BENCHMARK_HOST}:${server.address!.port}/health`;
    await warmRequest(proxyUrl);
    const result = await runHttpLoadBenchmark({
      url: proxyUrl,
      concurrency: PROXY_CONNECTIONS,
      durationSeconds: HTTP_DURATION_SECONDS,
    });

    return summarizeHttpScenario(
      'proxy-throughput',
      'Proxy throughput',
      'Streaming GET /health with no plugins enabled to isolate the core proxy path.',
      result,
    );
  } finally {
    await server.stop();
    await backend.close();
  }
}

async function benchmarkBodyBuffering(): Promise<BenchmarkScenarioResult> {
  const payload = createBufferedPayload();
  const payloadBytes = Buffer.byteLength(payload);
  const backend = await createTestBackend({ host: BENCHMARK_HOST });
  const registry = new PluginRegistry();
  registry.register(createLoggingPlugin());
  await registry.updateConfig('logging', {
    preset: 'service',
    outputs: {
      stdout: {
        enabled: false,
      },
    },
    capture: {
      request: {
        enabled: true,
        body: true,
      },
      response: {
        enabled: true,
        body: true,
      },
      body: {
        maxSize: 64 * 1024,
      },
    },
    inspector: {
      enabled: false,
    },
  });

  const server = new AetherosServer({
    port: 0,
    host: BENCHMARK_HOST,
    proxy: { target: backend.url },
    logger: quietLogger,
    registry,
  });

  await server.start();

  try {
    const proxyUrl = `http://${BENCHMARK_HOST}:${server.address!.port}/echo`;
    const headers = {
      'content-type': 'application/json',
      'content-length': String(payloadBytes),
    };
    await warmRequest(proxyUrl, {
      method: 'POST',
      headers,
      body: payload,
    });
    const result = await runHttpLoadBenchmark({
      url: proxyUrl,
      method: 'POST',
      headers,
      body: payload,
      concurrency: BODY_BUFFER_CONNECTIONS,
      durationSeconds: HTTP_DURATION_SECONDS,
    });

    return summarizeHttpScenario(
      'body-buffering',
      'Buffered request/response bodies',
      `POST /echo with logging body capture enabled and outputs muted using a ${payloadBytes}-byte JSON payload.`,
      result,
    );
  } finally {
    await server.stop();
    await backend.close();
  }
}

async function benchmarkPipelineLatency(): Promise<BenchmarkScenarioResult> {
  const pipeline = new PluginPipeline();
  const plugins = createPipelineBenchmarkPlugins();
  const measurements = await runMicroBenchmark(async () => {
    const ctx = createBenchmarkContext();
    await pipeline.runOnRequest(ctx, plugins);
    await pipeline.runOnResponse(ctx, plugins);
  });

  return summarizeMicroScenario(
    'pipeline-latency',
    'Plugin pipeline latency',
    'Fresh request/response plugin cycle across three synchronous benchmark plugins.',
    measurements,
  );
}

async function benchmarkRuleMatching(ruleCount: number): Promise<BenchmarkScenarioResult> {
  const engine = new RuleEngine(createRuleBenchmarkRules(ruleCount));
  const plugins: Plugin[] = [
    {
      metadata: {
        name: 'logging',
        version: '1.0.0',
        priority: 90,
      },
    },
  ];
  const measurements = await runMicroBenchmark(() => {
    engine.evaluate({
      path: '/bench/target',
      method: 'GET',
      headers: {},
      clientIp: '127.0.0.1',
    }, plugins);
  }, {
    operationsPerSample: 50,
  });

  return summarizeMicroScenario(
    `rule-matching-${ruleCount}`,
    `Rule matching (${ruleCount} rules)`,
    `In-process last-rule exact-path match against ${ruleCount} compiled logging rules.`,
    measurements,
  );
}

export async function runBenchmarkSuite(): Promise<BenchmarkSuiteReport> {
  const scenarios: BenchmarkScenarioResult[] = [];
  scenarios.push(await benchmarkProxyThroughput());
  scenarios.push(await benchmarkBodyBuffering());
  scenarios.push(await benchmarkPipelineLatency());
  scenarios.push(await benchmarkRuleMatching(10));
  scenarios.push(await benchmarkRuleMatching(100));
  scenarios.push(await benchmarkRuleMatching(500));

  return {
    environment: buildEnvironment(),
    scenarios,
  };
}

function formatScenarioRow(scenario: BenchmarkScenarioResult): string {
  return [
    scenario.label.padEnd(29),
    `${formatThroughput(scenario.throughput).padStart(9)} ${scenario.throughputUnit}`.padEnd(18),
    formatLatencyMs(scenario.latencyMs.p50).padStart(10),
    formatLatencyMs(scenario.latencyMs.p95).padStart(10),
    formatLatencyMs(scenario.latencyMs.p99).padStart(10),
  ].join('  ');
}

export function formatTextReport(report: BenchmarkSuiteReport): string {
  const lines = [
    'Aetheros benchmark suite',
    `Generated: ${report.environment.generatedAt}`,
    `Environment: ${report.environment.nodeVersion} on ${report.environment.platform} | ${report.environment.cpuModel} | ${report.environment.logicalCpuCount} logical CPUs | ${report.environment.memoryGb.toFixed(1)} GB RAM`,
    '',
    'Scenario                        Throughput            p50         p95         p99',
    '-----------------------------  ------------------  ----------  ----------  ----------',
    ...report.scenarios.map((scenario) => formatScenarioRow(scenario)),
    '',
    'Scenario notes:',
    ...report.scenarios.map((scenario) => `- ${scenario.label}: ${scenario.notes}`),
  ];

  return lines.join('\n');
}

export function formatBenchmarkBaselineMarkdown(report: BenchmarkSuiteReport): string {
  const httpScenarios = report.scenarios.filter((scenario) => scenario.kind === 'http');
  const microScenarios = report.scenarios.filter((scenario) => scenario.kind === 'micro');
  const lines = [
    '# Aetheros Performance Benchmark Baseline',
    '',
    `Generated: ${report.environment.generatedAt}`,
    '',
    '## Environment',
    `- Node.js: \`${report.environment.nodeVersion}\``,
    `- Platform: \`${report.environment.platform}\``,
    `- CPU: ${report.environment.cpuModel} (${report.environment.logicalCpuCount} logical cores)`,
    `- Memory: ${report.environment.memoryGb.toFixed(1)} GB`,
    '',
    '## Commands',
    '- `npm run benchmark`',
    '- `npm run benchmark:policy-cache`',
    '',
  ];

  if (httpScenarios.length > 0) {
    lines.push('## HTTP Runtime Scenarios');
    lines.push('| Scenario | Throughput | p50 | p95 | p99 | Notes |');
    lines.push('|---|---:|---:|---:|---:|---|');
    for (const scenario of httpScenarios) {
      lines.push(
        `| ${escapeMarkdownTableCell(scenario.label)} | ${formatThroughput(scenario.throughput)} ${scenario.throughputUnit} | ${formatLatencyMs(scenario.latencyMs.p50)} | ${formatLatencyMs(scenario.latencyMs.p95)} | ${formatLatencyMs(scenario.latencyMs.p99)} | ${escapeMarkdownTableCell(scenario.notes)} |`,
      );
    }
    lines.push('');
  }

  if (microScenarios.length > 0) {
    lines.push('## In-Process Microbenchmarks');
    lines.push('| Scenario | Throughput | p50 | p95 | p99 | Notes |');
    lines.push('|---|---:|---:|---:|---:|---|');
    for (const scenario of microScenarios) {
      lines.push(
        `| ${escapeMarkdownTableCell(scenario.label)} | ${formatThroughput(scenario.throughput)} ${scenario.throughputUnit} | ${formatLatencyMs(scenario.latencyMs.p50)} | ${formatLatencyMs(scenario.latencyMs.p95)} | ${formatLatencyMs(scenario.latencyMs.p99)} | ${escapeMarkdownTableCell(scenario.notes)} |`,
      );
    }
    lines.push('');
  }

  lines.push('## Notes');
  lines.push('- The proxy-throughput scenario keeps the plugin registry empty so the numbers reflect the base request-forwarding path.');
  lines.push('- The body-buffering scenario enables request and response body capture through the logging policy while muting outputs so the benchmark isolates buffering overhead instead of terminal I/O.');
  lines.push('- The pipeline-latency scenario measures a full `runOnRequest()` + `runOnResponse()` cycle on a fresh in-memory context.');
  lines.push('- The rule-matching scenarios intentionally match the last rule to exercise the full per-request scan at each rule-count tier.');

  return lines.join('\n');
}

async function main(): Promise<void> {
  const report = await runBenchmarkSuite();
  if (process.argv.includes('--json')) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log(formatTextReport(report));
}

const entryPath = process.argv[1] ? path.resolve(process.argv[1]) : null;
if (entryPath === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error);
    process.exit(1);
  });
}
