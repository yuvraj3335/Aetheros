/**
 * Load test: starts Aetheros with logging plugin against a test backend,
 * then runs autocannon to measure throughput and latency.
 *
 * Usage: npx tsx benchmarks/run.ts
 */

import autocannon from 'autocannon';
import pino from 'pino';
import { AetherosServer } from '../src/core/server.js';
import { PluginRegistry } from '../src/plugins/registry.js';
import { createLoggingPlugin } from '../src/plugins/logging.plugin.js';
import { createTestBackend } from '../tests/fixtures/test-backend.js';

async function main() {
  const logger = pino({ level: 'silent' });

  const backend = await createTestBackend();
  console.log(`Test backend: ${backend.url}`);

  // Aetheros with logging plugin
  const registry = new PluginRegistry();
  const loggingPlugin = createLoggingPlugin();
  registry.register(loggingPlugin);
  await registry.updateConfig('logging', { level: 'info' });

  const server = new AetherosServer({
    port: 0,
    host: '127.0.0.1',
    proxy: { target: backend.url },
    logger,
    registry,
  });
  await server.start();
  const proxyUrl = `http://127.0.0.1:${server.address!.port}`;
  console.log(`Aetheros proxy: ${proxyUrl}`);

  console.log('\nRunning benchmark (10s, 5 connections)...\n');

  const result = await autocannon({
    url: `${proxyUrl}/health`,
    connections: 5,
    duration: 10,
    pipelining: 1,
  });

  // autocannon 'errors' includes non-2xx, resets, etc.
  // Use '2xx' count for accurate success measurement
  const total2xx = result['2xx'];
  const totalNon2xx = result['non2xx'];
  const rps = result.requests.average;

  console.log('─── Benchmark Results (Aetheros + Logging Plugin) ───');
  console.log(`Requests/sec:   ${rps.toFixed(0)}`);
  console.log(`Latency p50:    ${result.latency.p50}ms`);
  console.log(`Latency p99:    ${result.latency.p99}ms`);
  console.log(`Total requests: ${result.requests.total}`);
  console.log(`2xx responses:  ${total2xx}`);
  console.log(`Non-2xx:        ${totalNon2xx}`);
  console.log(`Errors:         ${result.errors}`);
  console.log(`Timeouts:       ${result.timeouts}`);
  console.log(`Mismatches:     ${result.mismatches}`);

  const pass = rps >= 1000;
  console.log(`\nTarget (1000+ rps): ${pass ? 'PASS' : 'FAIL'}`);

  await server.stop();
  await backend.close();

  process.exit(pass ? 0 : 1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
