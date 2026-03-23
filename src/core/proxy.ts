import http from 'node:http';
import https from 'node:https';
import type { PlugContext } from './context.js';

export interface ProxyOptions {
  target: string;
  timeout?: number;
  changeOrigin?: boolean;
  xfwd?: boolean;
}

const HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

function getConnectionTokens(connectionHeader: string | string[] | undefined): Set<string> {
  const tokens = new Set<string>();
  const values = Array.isArray(connectionHeader)
    ? connectionHeader
    : connectionHeader ? [connectionHeader] : [];

  for (const value of values) {
    for (const token of value.split(',')) {
      const normalized = token.trim().toLowerCase();
      if (normalized) {
        tokens.add(normalized);
      }
    }
  }

  return tokens;
}

export function stripHopByHopHeaders(
  headers: Record<string, string | string[] | undefined>,
): Record<string, string | string[]> {
  const connectionTokens = getConnectionTokens(headers.connection);
  const sanitized: Record<string, string | string[]> = {};

  for (const [key, value] of Object.entries(headers)) {
    if (value === undefined) {
      continue;
    }

    const normalizedKey = key.toLowerCase();
    if (HOP_BY_HOP_HEADERS.has(normalizedKey) || connectionTokens.has(normalizedKey)) {
      continue;
    }

    sanitized[normalizedKey] = value;
  }

  return sanitized;
}

function parseTargetUrl(target: string): URL {
  let parsed: URL;

  try {
    parsed = new URL(target);
  } catch {
    throw new Error(`Invalid proxy target URL: ${target}`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`Unsupported proxy target protocol: ${parsed.protocol}`);
  }

  return parsed;
}

function buildProxyPath(target: URL, requestUrl: string | undefined): string {
  const incoming = new URL(requestUrl ?? '/', 'http://plugcore.local');
  const targetPath = target.pathname === '/' ? '' : target.pathname.replace(/\/$/, '');
  const requestPath = incoming.pathname.startsWith('/') ? incoming.pathname : `/${incoming.pathname}`;
  const combinedPath = `${targetPath}${requestPath}` || '/';

  const params = new URLSearchParams(target.search);
  for (const [key, value] of incoming.searchParams) {
    params.append(key, value);
  }

  const query = params.toString();
  return query.length > 0 ? `${combinedPath}?${query}` : combinedPath;
}

export class ProxyManager {
  private defaultTarget: URL;
  private timeout: number;
  private changeOrigin: boolean;
  private xfwd: boolean;
  private httpAgent: http.Agent;
  private httpsAgent: https.Agent;

  constructor(options: ProxyOptions) {
    this.defaultTarget = parseTargetUrl(options.target);
    this.timeout = options.timeout ?? 30000;
    this.changeOrigin = options.changeOrigin ?? true;
    this.xfwd = options.xfwd ?? true;
    this.httpAgent = new http.Agent({ keepAlive: true, maxSockets: 256 });
    this.httpsAgent = new https.Agent({ keepAlive: true, maxSockets: 256 });
  }

  forward(ctx: PlugContext): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const { req } = ctx.raw;
      const parsed = ctx.targetUrl ? parseTargetUrl(ctx.targetUrl) : this.defaultTarget;

      const headers = stripHopByHopHeaders(req.headers);
      headers['x-request-id'] = ctx.request.id;

      if (this.xfwd && !headers['x-forwarded-for']) {
        headers['x-forwarded-for'] = ctx.request.clientIp;
      }

      if (this.changeOrigin) {
        headers.host = parsed.host;
      }

      const startTime = process.hrtime.bigint();
      const requestImpl = parsed.protocol === 'https:' ? https.request : http.request;
      const agent = parsed.protocol === 'https:' ? this.httpsAgent : this.httpAgent;

      const proxyReq = requestImpl(
        {
          hostname: parsed.hostname,
          port: parsed.port ? Number(parsed.port) : undefined,
          path: buildProxyPath(parsed, req.url),
          method: req.method,
          headers,
          agent,
          timeout: this.timeout,
        },
        (proxyRes) => {
          ctx.timing.proxyDuration = Number(process.hrtime.bigint() - startTime) / 1e6;
          ctx.response.statusCode = proxyRes.statusCode ?? 502;

          // Copy response headers
          const respHeaders: Record<string, string | string[]> = {};
          for (const [key, value] of Object.entries(proxyRes.headers)) {
            if (value !== undefined) {
              respHeaders[key] = value as string | string[];
            }
          }
          ctx.response.headers = respHeaders;

          // Collect body
          const chunks: Buffer[] = [];
          proxyRes.on('data', (chunk: Buffer) => chunks.push(chunk));
          proxyRes.on('end', () => {
            ctx.response.body = Buffer.concat(chunks);
            resolve();
          });
          proxyRes.on('error', (err) => {
            ctx.timing.proxyDuration = Number(process.hrtime.bigint() - startTime) / 1e6;
            reject(err);
          });
        },
      );

      proxyReq.on('error', (err) => {
        ctx.timing.proxyDuration = Number(process.hrtime.bigint() - startTime) / 1e6;
        reject(err);
      });

      proxyReq.on('timeout', () => {
        proxyReq.destroy(new Error('Proxy request timeout'));
      });

      if (ctx.request.body !== null) {
        proxyReq.end(ctx.request.body);
        return;
      }

      // If the request stream was already consumed (e.g. by body buffering
      // for a request with no data), end the proxy request directly.
      // Piping an already-ended stream would hang indefinitely.
      if (req.readableEnded) {
        proxyReq.end();
        return;
      }

      // Pipe the incoming request body to the proxy request.
      // Forward source errors so the proxy request doesn't hang.
      req.on('error', (err) => proxyReq.destroy(err));
      req.pipe(proxyReq);
    });
  }

  updateOptions(options: Partial<ProxyOptions>): void {
    if (options.target !== undefined) {
      this.defaultTarget = parseTargetUrl(options.target);
    }
    if (options.timeout !== undefined) {
      this.timeout = options.timeout;
    }
    if (options.changeOrigin !== undefined) {
      this.changeOrigin = options.changeOrigin;
    }
    if (options.xfwd !== undefined) {
      this.xfwd = options.xfwd;
    }
  }

  close(): void {
    this.httpAgent.destroy();
    this.httpsAgent.destroy();
  }
}

export { buildProxyPath, parseTargetUrl };
