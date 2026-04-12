import http from 'node:http';
import https from 'node:https';
import { getTrustedForwardedClientIp, type PlugContext } from './context.js';
import {
  INTERNAL_TARGET_DESCRIPTION,
  parseValidatedTargetUrl,
  TargetUrlValidationError,
} from '../utils/target-url-validation.js';

export interface ProxyOptions {
  target: string;
  timeout?: number;
  changeOrigin?: boolean;
  xfwd?: boolean;
  allowInternalTargets?: boolean;
}

export interface ProxyForwardOptions {
  streamResponse?: boolean;
  captureResponseBody?: boolean;
  maxCaptureBytes?: number;
}

export const PROXY_UPSTREAM_REACHABILITY_STATE_KEY = '_proxy.upstreamReachable';

type UpstreamAgentOptions = http.AgentOptions & {
  keepAliveTimeout: number;
};

const UPSTREAM_AGENT_OPTIONS: UpstreamAgentOptions = {
  keepAlive: true,
  keepAliveTimeout: 5_000,
  maxSockets: 256,
  maxFreeSockets: 32,
};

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
const INVALID_HEADER_VALUE_PATTERN = /[\r\n]/;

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

function parseTargetUrl(
  target: string,
  options: {
    allowInternalTargets?: boolean;
  } = {},
): URL {
  try {
    return parseValidatedTargetUrl(target, {
      allowInternalTargets: options.allowInternalTargets,
    });
  } catch (error) {
    if (!(error instanceof TargetUrlValidationError)) {
      throw error;
    }

    switch (error.code) {
      case 'invalid-url':
        throw new Error('Invalid proxy target URL', { cause: error });
      case 'unsupported-protocol':
        throw new Error(`Unsupported proxy target protocol: ${error.details.protocol}`, { cause: error });
      case 'credentials-not-allowed':
        throw new Error('Proxy target URL must not include username/password credentials', { cause: error });
      case 'internal-target':
        throw new Error(
          `Proxy target URL must not target ${INTERNAL_TARGET_DESCRIPTION} unless proxy.allowInternalTargets is true`,
          { cause: error },
        );
    }

    throw error;
  }
}

function buildProxyPath(target: URL, requestUrl: string | undefined): string {
  const incoming = new URL(requestUrl ?? '/', 'http://aetheros.local');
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

export function parseContentLength(value: string | string[] | undefined): number | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  if (!raw) {
    return undefined;
  }

  const parsed = Number.parseInt(raw, 10);
  if (!Number.isFinite(parsed) || parsed < 0) {
    return undefined;
  }

  return parsed;
}

function createProxyStreamError(message: string): Error {
  const error = new Error(message);
  error.name = 'ProxyStreamError';
  return error;
}

function assertSafeHeaderValue(
  headerName: string,
  value: string | string[] | undefined,
): void {
  const values = Array.isArray(value) ? value : value !== undefined ? [value] : [];
  if (values.some((entry) => INVALID_HEADER_VALUE_PATTERN.test(entry))) {
    throw new Error(`Invalid ${headerName} header value: CRLF characters are not allowed`);
  }
}

function setUpstreamReachabilityState(ctx: PlugContext, reachable: boolean): void {
  ctx.state.set(PROXY_UPSTREAM_REACHABILITY_STATE_KEY, reachable);
}

function normalizeBufferedRequestHeaders(
  headers: Record<string, string | string[]>,
  body: Buffer | null,
): void {
  if (body === null) {
    delete headers['content-length'];
    return;
  }

  headers['content-length'] = String(body.length);
}

export class ProxyManager {
  private defaultTarget: URL;
  private timeout: number;
  private changeOrigin: boolean;
  private xfwd: boolean;
  private allowInternalTargets: boolean;
  private httpAgent: http.Agent;
  private httpsAgent: https.Agent;

  constructor(options: ProxyOptions) {
    // Fixed upstreams are often the colocated service Aetheros fronts, so we
    // keep bootstrap targets compatible and apply the SSRF guard to
    // request-scoped target overrides instead.
    this.defaultTarget = parseTargetUrl(options.target, { allowInternalTargets: true });
    this.timeout = options.timeout ?? 30000;
    this.changeOrigin = options.changeOrigin ?? true;
    this.xfwd = options.xfwd ?? true;
    this.allowInternalTargets = options.allowInternalTargets ?? false;
    this.httpAgent = new http.Agent(UPSTREAM_AGENT_OPTIONS);
    this.httpsAgent = new https.Agent(UPSTREAM_AGENT_OPTIONS);
  }

  forward(ctx: PlugContext, options: ProxyForwardOptions = {}): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      const { req, res } = ctx.raw;
      const parsed = ctx.targetUrl
        ? parseTargetUrl(ctx.targetUrl, { allowInternalTargets: this.allowInternalTargets })
        : this.defaultTarget;
      const streamResponse = options.streamResponse ?? false;
      const captureResponseBody = options.captureResponseBody ?? !streamResponse;
      const bufferResponseBody = captureResponseBody || !streamResponse;
      const maxCaptureBytes = options.maxCaptureBytes;

      const headers = stripHopByHopHeaders(req.headers);
      const usesBufferedRequestBody = ctx.request.body !== null || req.readableEnded;
      if (usesBufferedRequestBody) {
        normalizeBufferedRequestHeaders(headers, ctx.request.body);
      }

      headers['x-request-id'] = ctx.request.id;

      if (this.xfwd && !getTrustedForwardedClientIp(headers['x-forwarded-for'])) {
        headers['x-forwarded-for'] = ctx.request.clientIp;
      }

      if (this.changeOrigin) {
        headers.host = parsed.host;
      }

      assertSafeHeaderValue('Host', headers.host);

      const startTime = process.hrtime.bigint();
      const requestImpl = parsed.protocol === 'https:' ? https.request : http.request;
      const agent = parsed.protocol === 'https:' ? this.httpsAgent : this.httpAgent;

      let settled = false;
      let responseCleanup: (() => void) | null = null;
      let currentProxyRes: http.IncomingMessage | null = null;

      const updateProxyDuration = () => {
        ctx.timing.proxyDuration = Number(process.hrtime.bigint() - startTime) / 1e6;
      };

      const cleanup = () => {
        req.off('error', onRequestError);
        res.off('close', onClientClose);
        proxyReq.off('error', onProxyRequestError);
        proxyReq.off('timeout', onProxyRequestTimeout);
        responseCleanup?.();
        responseCleanup = null;
      };

      const resolveOnce = () => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();
        resolve();
      };

      const rejectOnce = (
        error: Error,
        teardown: {
          destroyClientResponse?: boolean;
          destroyProxyRequest?: boolean;
          destroyProxyResponse?: boolean;
        } = {},
      ) => {
        if (settled) {
          return;
        }

        settled = true;
        cleanup();

        if (teardown.destroyProxyResponse && currentProxyRes && !currentProxyRes.destroyed) {
          currentProxyRes.destroy();
        }

        if (teardown.destroyProxyRequest && !proxyReq.destroyed) {
          proxyReq.destroy();
        }

        if (teardown.destroyClientResponse && !res.writableEnded && !res.destroyed) {
          res.destroy(error);
        }

        reject(error);
      };

      const onRequestError = (error: Error) => {
        rejectOnce(error, { destroyProxyRequest: true, destroyProxyResponse: true });
      };

      const onClientClose = () => {
        if (settled || res.writableEnded) {
          return;
        }

        updateProxyDuration();
        rejectOnce(createProxyStreamError('Client aborted proxy response'), {
          destroyProxyRequest: true,
          destroyProxyResponse: true,
        });
      };

      const onProxyRequestError = (error: Error) => {
        updateProxyDuration();
        setUpstreamReachabilityState(ctx, false);
        rejectOnce(error, { destroyClientResponse: streamResponse && res.headersSent });
      };

      const onProxyRequestTimeout = () => {
        proxyReq.destroy(createProxyStreamError('Proxy request timeout'));
      };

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
          currentProxyRes = proxyRes;
          updateProxyDuration();
          setUpstreamReachabilityState(ctx, true);
          ctx.response.statusCode = proxyRes.statusCode ?? 502;

          // Copy response headers
          const respHeaders: Record<string, string | string[]> = {};
          for (const [key, value] of Object.entries(proxyRes.headers)) {
            if (value !== undefined) {
              respHeaders[key] = value as string | string[];
            }
          }
          ctx.response.headers = respHeaders;

          if (streamResponse && (res.writableEnded || res.destroyed)) {
            rejectOnce(createProxyStreamError('Client aborted proxy response'), {
              destroyProxyRequest: true,
              destroyProxyResponse: true,
            });
            return;
          }

          if (streamResponse && !res.headersSent) {
            const outgoingHeaders = stripHopByHopHeaders({ ...respHeaders });
            outgoingHeaders['x-request-id'] = ctx.request.id;
            res.writeHead(ctx.response.statusCode, outgoingHeaders);
            ctx.response.sent = true;
          }

          const chunks: Buffer[] = [];
          let capturedBytes = 0;
          ctx.timing.responseBytes = 0;
          const shouldCapStreamedCapture = streamResponse
            && captureResponseBody
            && typeof maxCaptureBytes === 'number'
            && Number.isFinite(maxCaptureBytes)
            && maxCaptureBytes >= 0;
          const declaredResponseLength = shouldCapStreamedCapture
            ? parseContentLength(proxyRes.headers['content-length'])
            : undefined;
          let omittedResponseBody = shouldCapStreamedCapture
            && declaredResponseLength !== undefined
            && declaredResponseLength > maxCaptureBytes;

          if (omittedResponseBody) {
            ctx.state.set('_logging.responseBodyOmitted', {
              kind: 'too-large',
              bytes: declaredResponseLength,
              maxBytes: maxCaptureBytes,
              source: 'capture-limit',
            });
          }

          const finalizeCapturedResponseBody = () => {
            if (bufferResponseBody) {
              if (omittedResponseBody) {
                ctx.response.body = null;

                if (shouldCapStreamedCapture && declaredResponseLength === undefined) {
                  ctx.state.set('_logging.responseBodyOmitted', {
                    kind: 'too-large',
                    bytes: capturedBytes,
                    maxBytes: maxCaptureBytes,
                    source: 'capture-limit',
                  });
                }
              } else {
                ctx.response.body = Buffer.concat(chunks);
              }
            }
          };

          const onProxyData = (chunk: Buffer | string) => {
            const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
            ctx.timing.responseBytes += buffer.length;

            if (bufferResponseBody) {
              capturedBytes += buffer.length;

              if (!shouldCapStreamedCapture) {
                chunks.push(buffer);
              } else if (!omittedResponseBody) {
                if (capturedBytes > maxCaptureBytes) {
                  omittedResponseBody = true;
                  chunks.length = 0;
                  ctx.state.set('_logging.responseBodyOmitted', {
                    kind: 'too-large',
                    bytes: capturedBytes,
                    maxBytes: maxCaptureBytes,
                    source: 'capture-limit',
                  });
                } else {
                  chunks.push(buffer);
                }
              }
            }

            if (!streamResponse || res.writableEnded || res.destroyed) {
              return;
            }

            if (!res.write(buffer)) {
              proxyRes.pause();
            }
          };

          const onResponseDrain = () => {
            if (!settled && proxyRes.isPaused()) {
              proxyRes.resume();
            }
          };

          const onProxyEnd = () => {
            finalizeCapturedResponseBody();

            if (streamResponse && !res.writableEnded && !res.destroyed) {
              res.end();
            }

            resolveOnce();
          };

          const onProxyAborted = () => {
            updateProxyDuration();
            setUpstreamReachabilityState(ctx, false);
            rejectOnce(createProxyStreamError('Upstream response truncated before completion'), {
              destroyClientResponse: streamResponse,
            });
          };

          const onProxyClose = () => {
            if (!settled && !proxyRes.complete) {
              onProxyAborted();
            }
          };

          const onProxyError = (error: Error) => {
            updateProxyDuration();
            setUpstreamReachabilityState(ctx, false);
            rejectOnce(error, { destroyClientResponse: streamResponse });
          };

          responseCleanup = () => {
            proxyRes.off('data', onProxyData);
            proxyRes.off('end', onProxyEnd);
            proxyRes.off('aborted', onProxyAborted);
            proxyRes.off('close', onProxyClose);
            proxyRes.off('error', onProxyError);
            res.off('drain', onResponseDrain);
          };

          proxyRes.on('data', onProxyData);
          proxyRes.once('end', onProxyEnd);
          proxyRes.once('aborted', onProxyAborted);
          proxyRes.once('close', onProxyClose);
          proxyRes.once('error', onProxyError);

          if (streamResponse) {
            res.on('drain', onResponseDrain);
          }
        },
      );

      res.on('close', onClientClose);
      proxyReq.on('error', onProxyRequestError);
      proxyReq.on('timeout', onProxyRequestTimeout);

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
      req.on('error', onRequestError);
      req.pipe(proxyReq);
    });
  }

  updateOptions(options: Partial<ProxyOptions>): void {
    if (options.target !== undefined) {
      this.defaultTarget = parseTargetUrl(options.target, { allowInternalTargets: true });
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
    if (options.allowInternalTargets !== undefined) {
      this.allowInternalTargets = options.allowInternalTargets;
    }
  }

  close(): void {
    this.httpAgent.destroy();
    this.httpsAgent.destroy();
  }
}

export { buildProxyPath, parseTargetUrl };
