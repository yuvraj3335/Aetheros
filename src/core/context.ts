import { IncomingMessage, ServerResponse, IncomingHttpHeaders } from 'node:http';
import { URL } from 'node:url';
import { v4 as uuidv4 } from 'uuid';
import pino, { Logger } from 'pino';
import ipaddr from 'ipaddr.js';

export interface PlugRequest {
  id: string;
  correlationId: string;
  traceId?: string;
  spanId?: string;
  method: string;
  url: string;
  path: string;
  query: Record<string, string | string[]>;
  headers: IncomingHttpHeaders;
  clientIp: string;
  body: Buffer | null;
  startTime: bigint;
  timestamp: number;
}

export interface PlugResponse {
  statusCode: number;
  headers: Record<string, string | string[]>;
  body: Buffer | null;
  sent: boolean;
}

export interface PlugTiming {
  pluginDurations: Map<string, number>;
  pluginErrors: Set<string>;
  proxyDuration: number;
  totalDuration: number;
  requestBytes: number;
  responseBytes: number;
}

export interface PlugContext {
  request: PlugRequest;
  response: PlugResponse;
  state: Map<string, unknown>;
  /** Set by plugins to override the proxy target for this request. */
  targetUrl: string | undefined;
  skipProxy: boolean;
  error: Error | null;
  logger: Logger;
  timing: PlugTiming;
  raw: {
    req: IncomingMessage;
    res: ServerResponse;
  };
}

function parseQuery(searchParams: URLSearchParams): Record<string, string | string[]> {
  const query: Record<string, string | string[]> = {};
  for (const key of searchParams.keys()) {
    const values = searchParams.getAll(key);
    query[key] = values.length === 1 ? values[0] : values;
  }
  return query;
}

function getFirstNonEmptyHeaderValue(value: string | string[] | undefined): string | null {
  const values = Array.isArray(value) ? value : value ? [value] : [];

  for (const entry of values) {
    const normalized = entry.trim();
    if (normalized.length > 0) {
      return normalized;
    }
  }

  return null;
}

function getSocketClientIp(req: IncomingMessage): string {
  const remoteAddress = typeof req.socket.remoteAddress === 'string'
    ? req.socket.remoteAddress.trim()
    : '';

  return remoteAddress.length > 0 ? remoteAddress : '127.0.0.1';
}

export function getTrustedForwardedClientIp(value: string | string[] | undefined): string | null {
  const firstForwardedHeader = getFirstNonEmptyHeaderValue(value);
  const candidate = firstForwardedHeader?.split(',')[0]?.trim();

  if (!candidate || !ipaddr.isValid(candidate)) {
    return null;
  }

  return candidate;
}

function getClientIp(req: IncomingMessage, trustProxy = false): string {
  const remoteAddress = getSocketClientIp(req);
  if (trustProxy) {
    const candidate = getTrustedForwardedClientIp(req.headers['x-forwarded-for']);
    if (candidate) {
      return candidate;
    }
  }
  return remoteAddress;
}

export interface CreateContextOptions {
  targetUrl?: string;
  logger?: Logger;
  trustProxy?: boolean;
  correlationHeaders?: string[];
}

const DEFAULT_CORRELATION_HEADERS = [
  'traceparent', 'b3', 'x-b3-traceid', 'x-b3-spanid',
  'x-request-id', 'x-correlation-id',
];

export interface TraceInfo {
  correlationId: string | null;
  traceId: string | null;
  spanId: string | null;
}

export function extractTraceInfo(headers: IncomingHttpHeaders, headerPriority: string[]): TraceInfo {
  let correlationId: string | null = null;
  let traceId: string | null = null;
  let spanId: string | null = null;

  // First pass: extract traceId and spanId from distributed tracing headers
  for (const header of headerPriority) {
    if (typeof header !== 'string') {
      continue;
    }

    const lh = header.toLowerCase();
    const raw = getFirstNonEmptyHeaderValue(headers[lh]);
    if (!raw) continue;

    if (lh === 'traceparent') {
      // W3C traceparent: version-traceid-parentid-traceflags
      const parts = raw.split('-');
      if (parts.length >= 4 && parts[1]?.length && parts[2]?.length) {
        traceId = traceId ?? parts[1];
        spanId = spanId ?? parts[2];
        correlationId = correlationId ?? parts[1];
      }
    } else if (lh === 'b3') {
      // B3 single-header: traceid-spanid-sampled-parentspanid
      const parts = raw.split('-');
      if (parts.length >= 2 && parts[0]?.length && parts[1]?.length) {
        traceId = traceId ?? parts[0];
        spanId = spanId ?? parts[1];
        correlationId = correlationId ?? parts[0];
      }
    } else if (lh === 'x-b3-traceid') {
      traceId = traceId ?? raw;
      correlationId = correlationId ?? raw;
    } else if (lh === 'x-b3-spanid') {
      spanId = spanId ?? raw;
    } else {
      // Generic correlation headers (x-request-id, x-correlation-id, etc.)
      correlationId = correlationId ?? raw;
    }
  }

  return { correlationId, traceId, spanId };
}

export function createContext(
  req: IncomingMessage,
  res: ServerResponse,
  options: CreateContextOptions,
): PlugContext {
  const requestId = uuidv4();
  const rawUrl = req.url ?? '/';
  const parsed = new URL(rawUrl, `http://${req.headers.host ?? 'localhost'}`);

  const headerPriority = options.correlationHeaders ?? DEFAULT_CORRELATION_HEADERS;
  const trace = extractTraceInfo(req.headers, headerPriority);
  const correlationId = trace.correlationId ?? requestId;

  const parentLogger = options.logger ?? pino({ level: 'info' });
  const requestLogger = parentLogger.child({ requestId, correlationId });

  const plugRequest: PlugRequest = {
    id: requestId,
    correlationId,
    traceId: trace.traceId ?? undefined,
    spanId: trace.spanId ?? undefined,
    method: (req.method ?? 'GET').toUpperCase(),
    url: rawUrl,
    path: parsed.pathname,
    query: parseQuery(parsed.searchParams),
    headers: req.headers,
    clientIp: getClientIp(req, options.trustProxy),
    body: null,
    startTime: process.hrtime.bigint(),
    timestamp: Date.now(),
  };

  const plugResponse: PlugResponse = {
    statusCode: 200,
    headers: {},
    body: null,
    sent: false,
  };

  return {
    request: plugRequest,
    response: plugResponse,
    state: new Map(),
    targetUrl: options.targetUrl,
    skipProxy: false,
    error: null,
    logger: requestLogger,
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: { req, res },
  };
}
