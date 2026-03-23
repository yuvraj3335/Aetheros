import autocannon from 'autocannon';
import http from 'node:http';

// Test 1: Plain Node.js server (baseline)
async function testPlainServer() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"status":"ok"}');
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  const port = (server.address() as { port: number }).port;

  console.log('─── Plain Node.js Server ───');
  const result = await autocannon({ url: `http://127.0.0.1:${port}/health`, connections: 5, duration: 5 });
  console.log(`RPS: ${result.requests.average.toFixed(0)}, Errors: ${result.errors}, 2xx: ${result['2xx']}`);

  await new Promise<void>((r) => server.close(() => r()));
}

// Test 2: Two-server proxy (manual, no http-proxy lib)
async function testManualProxy() {
  const backend = http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end('{"status":"ok"}');
  });
  await new Promise<void>((r) => backend.listen(0, '127.0.0.1', r));
  const backendPort = (backend.address() as { port: number }).port;

  const proxy = http.createServer((req, res) => {
    const proxyReq = http.request(
      { hostname: '127.0.0.1', port: backendPort, path: req.url, method: req.method, headers: req.headers },
      (proxyRes) => {
        // Buffer body, then send (like PlugCore)
        const chunks: Buffer[] = [];
        proxyRes.on('data', (c: Buffer) => chunks.push(c));
        proxyRes.on('end', () => {
          const body = Buffer.concat(chunks);
          res.writeHead(proxyRes.statusCode!, { 'content-type': 'application/json' });
          res.end(body);
        });
      },
    );
    proxyReq.on('error', () => { res.writeHead(502); res.end(); });
    req.pipe(proxyReq);
  });
  await new Promise<void>((r) => proxy.listen(0, '127.0.0.1', r));
  const proxyPort = (proxy.address() as { port: number }).port;

  console.log('─── Manual Buffering Proxy (no http-proxy) ───');
  const result = await autocannon({ url: `http://127.0.0.1:${proxyPort}/health`, connections: 5, duration: 5 });
  console.log(`RPS: ${result.requests.average.toFixed(0)}, Errors: ${result.errors}, 2xx: ${result['2xx']}`);

  await new Promise<void>((r) => proxy.close(() => r()));
  await new Promise<void>((r) => backend.close(() => r()));
}

async function main() {
  await testPlainServer();
  await testManualProxy();
}
main().catch((e) => { console.error(e); process.exit(1); });
