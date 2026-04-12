import autocannon from 'autocannon';
import http from 'node:http';
import pino from 'pino';
import { AetherosServer } from '../src/core/server.js';
import { createLoggingPlugin } from '../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../src/plugins/registry.js';
import { createTestBackend } from '../tests/fixtures/test-backend.js';

function warmRequest(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = http.get(url, (response) => {
      response.resume();
      response.on('end', resolve);
    });
    request.on('error', reject);
  });
}

async function main(): Promise<void> {
  const backend = await createTestBackend();
  const registry = new PluginRegistry();
  registry.register(createLoggingPlugin());
  await registry.updateConfig('logging', { preset: 'service' });

  const server = new AetherosServer({
    port: 0,
    host: '127.0.0.1',
    proxy: { target: backend.url },
    logger: pino({ level: 'silent' }),
    registry,
    rules: [
      {
        plugin: 'logging',
        match: { path: '/health' },
        config: {
          capture: {
            response: { enabled: false },
          },
        },
      },
    ],
  });

  await server.start();

  try {
    const proxyUrl = `http://127.0.0.1:${server.address!.port}/health`;
    await warmRequest(proxyUrl);
    server.getRuntimeMetricsCollector().clear();

    const result = await autocannon({
      url: proxyUrl,
      connections: 8,
      duration: 5,
      pipelining: 1,
    });
    const snapshot = server.getRuntimeMetricsCollector().getSnapshot();
    const hitRate = snapshot.policyCache.hitRate ?? 0;

    console.log('Policy cache benchmark');
    console.log(`Requests/sec: ${result.requests.average.toFixed(0)}`);
    console.log(`Policy cache hits: ${snapshot.policyCache.hits}`);
    console.log(`Policy cache misses: ${snapshot.policyCache.misses}`);
    console.log(`Policy cache hit rate: ${(hitRate * 100).toFixed(2)}%`);

    if (result.errors > 0 || result.timeouts > 0 || result.non2xx > 0) {
      throw new Error('Benchmark traffic encountered request failures');
    }

    if (hitRate <= 0.95) {
      throw new Error(`Expected policy cache hit rate above 95%, received ${(hitRate * 100).toFixed(2)}%`);
    }
  } finally {
    await server.stop();
    await backend.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
