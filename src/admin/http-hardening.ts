import cors from '@fastify/cors';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { AdminConfig } from '../config/schema.js';

const DEFAULT_ADMIN_BODY_LIMIT_BYTES = 1024 * 1024;
const DEFAULT_ADMIN_ALLOWED_HEADERS = [
  'Authorization',
  'Content-Type',
  'If-None-Match',
  'X-API-Key',
] as const;
const DEFAULT_ADMIN_EXPOSED_HEADERS = [
  'ETag',
  'Retry-After',
] as const;
const DEFAULT_ADMIN_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
  "img-src 'self' data:",
  "object-src 'none'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
].join('; ');
const STRICT_TRANSPORT_SECURITY_VALUE = 'max-age=31536000; includeSubDomains';

export function resolveAdminBodyLimit(adminConfig: AdminConfig | undefined): number {
  return adminConfig?.http?.bodyLimitBytes ?? DEFAULT_ADMIN_BODY_LIMIT_BYTES;
}

export function registerAdminHttpHardening(
  app: FastifyInstance,
  options: {
    getAdminConfig: () => AdminConfig | undefined;
    tlsEnabled: boolean;
  },
): void {
  const allowedHeaders = [...DEFAULT_ADMIN_ALLOWED_HEADERS];
  const exposedHeaders = [...DEFAULT_ADMIN_EXPOSED_HEADERS];
  const methods = ['DELETE', 'GET', 'HEAD', 'OPTIONS', 'PATCH', 'POST', 'PUT'];

  app.register(cors, {
    allowedHeaders,
    exposedHeaders,
    hook: 'onRequest',
    hideOptionsRoute: true,
    logLevel: 'silent',
    methods,
    strictPreflight: true,
    delegator: (request, callback) => {
      const origin = resolveAllowedCorsOrigin(request, options.getAdminConfig());

      callback(null, {
        allowedHeaders,
        exposedHeaders,
        methods,
        origin: origin ?? false,
      });
    },
  });

  app.addHook('onSend', async (request, reply, payload) => {
    reply.header('x-frame-options', 'DENY');
    reply.header('x-content-type-options', 'nosniff');

    if (!reply.hasHeader('content-security-policy')) {
      reply.header('content-security-policy', DEFAULT_ADMIN_CSP);
    }

    if (options.tlsEnabled) {
      reply.header('strict-transport-security', STRICT_TRANSPORT_SECURITY_VALUE);
    }

    return payload;
  });
}

function resolveAllowedCorsOrigin(
  request: FastifyRequest,
  adminConfig: AdminConfig | undefined,
): string | null {
  const originHeader = getSingleHeaderValue(request.headers.origin)?.trim();
  if (!originHeader) {
    return null;
  }

  const normalizedOrigin = normalizeOrigin(originHeader);
  if (!normalizedOrigin) {
    return null;
  }

  const sameOrigin = resolveRequestOrigin(request);
  if (sameOrigin && sameOrigin === normalizedOrigin) {
    return normalizedOrigin;
  }

  const allowedOrigins = adminConfig?.http?.cors?.allowedOrigins ?? [];
  const isAllowlisted = allowedOrigins.some((origin) => normalizeOrigin(origin) === normalizedOrigin);
  return isAllowlisted ? normalizedOrigin : null;
}

function resolveRequestOrigin(request: FastifyRequest): string | null {
  const host = getSingleHeaderValue(request.headers.host)?.trim();
  if (!host) {
    return null;
  }

  const protocol = 'encrypted' in request.raw.socket && request.raw.socket.encrypted === true
    ? 'https'
    : 'http';
  return normalizeOrigin(`${protocol}://${host}`);
}

function normalizeOrigin(value: string): string | null {
  try {
    const parsed = new URL(value);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }

    return parsed.origin;
  } catch {
    return null;
  }
}

function getSingleHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
