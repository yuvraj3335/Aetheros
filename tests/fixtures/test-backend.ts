import http from 'node:http';

export interface TestBackendOptions {
  port?: number;
  host?: string;
}

export interface TestBackend {
  server: http.Server;
  port: number;
  url: string;
  close: () => Promise<void>;
}

export function createTestBackend(options: TestBackendOptions = {}): Promise<TestBackend> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url ?? '/', `http://localhost`);
      const path = url.pathname;

      // Simulate delay
      const delayParam = url.searchParams.get('delay');
      const delay = delayParam ? parseInt(delayParam, 10) : 0;

      // Simulate error status
      const statusParam = url.searchParams.get('status');
      const status = statusParam ? parseInt(statusParam, 10) : 200;

      const handler = () => {
        // Echo endpoint — returns request info
        if (path === '/echo' || path.startsWith('/echo/')) {
          const chunks: Buffer[] = [];
          req.on('data', (chunk) => chunks.push(chunk));
          req.on('end', () => {
            const body = Buffer.concat(chunks).toString();
            res.writeHead(status, { 'content-type': 'application/json' });
            res.end(JSON.stringify({
              method: req.method,
              url: req.url,
              path,
              headers: req.headers,
              body: body || null,
            }));
          });
          return;
        }

        // Health check
        if (path === '/health') {
          res.writeHead(200, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ status: 'ok' }));
          return;
        }

        // Error simulation — abruptly destroy connection
        if (path === '/error/connection-reset') {
          req.socket.destroy();
          return;
        }

        // Custom headers endpoint
        if (path === '/custom-headers') {
          res.writeHead(status, {
            'content-type': 'application/json',
            'x-custom-header': 'custom-value',
            'x-backend': 'test',
          });
          res.end(JSON.stringify({ headers: 'set' }));
          return;
        }

        // Default: return a JSON response
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          message: 'test backend',
          method: req.method,
          path,
        }));
      };

      if (delay > 0) {
        setTimeout(handler, delay);
      } else {
        handler();
      }
    });

    const host = options.host ?? '127.0.0.1';
    server.listen(options.port ?? 0, host, () => {
      const addr = server.address() as { port: number };
      resolve({
        server,
        port: addr.port,
        url: `http://${host}:${addr.port}`,
        close: () => new Promise<void>((res) => server.close(() => res())),
      });
    });
  });
}
