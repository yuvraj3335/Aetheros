import http from 'node:http';
import https from 'node:https';
import { validateAdminApiUrl } from './url-validation.js';

const DEFAULT_ADMIN_URL = 'http://127.0.0.1:9090';

export interface ApiResponse {
  statusCode: number;
  data: unknown;
}

export interface ApiRequestOptions {
  baseUrl?: string;
  insecure?: boolean;
}

export function getAdminUrl(options: ApiRequestOptions = {}): string {
  const configuredUrl = typeof options.baseUrl === 'string' && options.baseUrl.trim().length > 0
    ? options.baseUrl
    : process.env.AETHEROS_ADMIN_URL ?? DEFAULT_ADMIN_URL;
  return validateAdminApiUrl(configuredUrl);
}

export function ensureApiSuccess(response: ApiResponse, fallbackMessage: string): void {
  if (response.statusCode < 400) {
    return;
  }

  throw new Error(extractApiError(response.data, fallbackMessage));
}

function resolveAdminRequestUrl(path: string, baseUrl: string): URL {
  const base = new URL(validateAdminApiUrl(baseUrl));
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

  if (
    data
    && typeof data === 'object'
    && 'error' in data
    && data.error
    && typeof data.error === 'object'
    && 'message' in data.error
    && typeof data.error.message === 'string'
    && data.error.message.trim().length > 0
  ) {
    return data.error.message;
  }

  return fallbackMessage;
}

function formatTransportErrorMessage(error: unknown): string {
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }

  return String(error);
}

export async function apiRequest(
  path: string,
  method = 'GET',
  body?: Record<string, unknown>,
  options: ApiRequestOptions = {},
): Promise<ApiResponse> {
  const baseUrl = getAdminUrl(options);
  const url = resolveAdminRequestUrl(path, baseUrl);

  return new Promise((resolve, reject) => {
    let settled = false;
    const payload = body ? JSON.stringify(body) : undefined;
    const headers: Record<string, string> = {};
    const requestImpl = url.protocol === 'https:' ? https.request : http.request;
    const adminApiKey = process.env.AETHEROS_ADMIN_API_KEY;

    const resolveOnce = (response: ApiResponse) => {
      if (settled) {
        return;
      }

      settled = true;
      resolve(response);
    };

    const rejectOnce = (error: Error) => {
      if (settled) {
        return;
      }

      settled = true;
      reject(error);
    };

    if (typeof adminApiKey === 'string' && adminApiKey.trim().length > 0) {
      headers.authorization = `Bearer ${adminApiKey.trim()}`;
    }
    if (payload) {
      headers['content-type'] = 'application/json';
      headers['content-length'] = Buffer.byteLength(payload).toString();
    }

    const req = requestImpl({
      hostname: url.hostname,
      port: url.port,
      path: url.pathname + url.search,
      method,
      headers,
      ...(url.protocol === 'https:' ? { rejectUnauthorized: options.insecure !== true } : {}),
    }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('aborted', () => {
        rejectOnce(new Error(`Admin API response from ${baseUrl} was interrupted before completion`));
      });
      res.on('error', (err) => {
        rejectOnce(new Error(`Failed to read admin API response from ${baseUrl}: ${formatTransportErrorMessage(err)}`));
      });
      res.on('close', () => {
        if (!res.complete) {
          rejectOnce(new Error(`Admin API response from ${baseUrl} was interrupted before completion`));
        }
      });
      res.on('end', () => {
        if (settled) {
          return;
        }

        const raw = Buffer.concat(chunks).toString();
        let data: unknown;
        try {
          data = JSON.parse(raw);
        } catch {
          data = raw;
        }
        resolveOnce({ statusCode: res.statusCode!, data });
      });
    });

    req.on('error', (err) => {
      rejectOnce(new Error(`Failed to connect to admin API at ${baseUrl}: ${formatTransportErrorMessage(err)}`));
    });

    if (payload) req.write(payload);
    req.end();
  });
}
