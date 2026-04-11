import http from 'node:http';
import https from 'node:https';

const DEFAULT_ADMIN_URL = 'http://127.0.0.1:9090';

export interface ApiResponse {
  statusCode: number;
  data: unknown;
}

export interface ApiRequestOptions {
  baseUrl?: string;
}

export function getAdminUrl(): string {
  return process.env.AETHEROS_ADMIN_URL ?? DEFAULT_ADMIN_URL;
}

export function ensureApiSuccess(response: ApiResponse, fallbackMessage: string): void {
  if (response.statusCode < 400) {
    return;
  }

  throw new Error(extractApiError(response.data, fallbackMessage));
}

function resolveAdminRequestUrl(path: string, baseUrl: string): URL {
  const base = new URL(baseUrl);
  if (base.protocol !== 'http:' && base.protocol !== 'https:') {
    throw new Error(`Unsupported admin API URL protocol "${base.protocol}". Use http:// or https://.`);
  }

  base.pathname = base.pathname.endsWith('/') ? base.pathname : `${base.pathname}/`;
  return new URL(path.replace(/^\/+/, ''), base);
}

function extractApiError(data: unknown, fallbackMessage: string): string {
  if (typeof data === 'string' && data.trim().length > 0) {
    return data;
  }

  if (data && typeof data === 'object' && 'error' in data && typeof data.error === 'string') {
    return data.error;
  }

  return fallbackMessage;
}

export async function apiRequest(
  path: string,
  method = 'GET',
  body?: Record<string, unknown>,
  options: ApiRequestOptions = {},
): Promise<ApiResponse> {
  const baseUrl = typeof options.baseUrl === 'string' && options.baseUrl.trim().length > 0
    ? options.baseUrl.trim()
    : getAdminUrl();
  const url = resolveAdminRequestUrl(path, baseUrl);

  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const headers: Record<string, string> = {};
    const requestImpl = url.protocol === 'https:' ? https.request : http.request;
    const adminApiKey = process.env.AETHEROS_ADMIN_API_KEY;
    if (typeof adminApiKey === 'string' && adminApiKey.trim().length > 0) {
      headers.authorization = `Bearer ${adminApiKey.trim()}`;
    }
    if (payload) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = Buffer.byteLength(payload).toString();
    }

    const req = requestImpl(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString();
          let data: unknown;
          try {
            data = JSON.parse(raw);
          } catch {
            data = raw;
          }
          resolve({ statusCode: res.statusCode!, data });
        });
      },
    );

    req.on('error', (err) => {
      reject(new Error(`Failed to connect to admin API at ${baseUrl}: ${err.message}`));
    });

    if (payload) req.write(payload);
    req.end();
  });
}
