import http from 'node:http';
import type { PlugContext } from './context.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import {
  applyAuditStateOverrides,
  collectRequestBodyCapturePolicies,
  resolveCachedLoggingPolicy,
  resolveMaxRequestBodyBytes,
  resolveResponseBodyCaptureLimit,
  shouldCaptureLoggingResponseBody,
  type LoggingBodyCapturePolicy,
  type ServerLoggingState,
} from './policy-resolution.js';

export interface RequestBodyBufferPlan {
  shouldBuffer: boolean;
  omittedReason?: {
    kind: 'too-large';
    bytes: number;
    maxBytes: number;
    source?: 'buffer-limit' | 'capture-limit';
  };
}

export interface ProxyResponsePlan {
  streamResponse: boolean;
  captureResponseBody: boolean;
  maxCaptureBytes?: number;
}

export interface ServerBodyHandlingState extends ServerLoggingState {
  bufferRequestBody?: boolean;
  maxRequestBodyBytes?: number;
}

export class RequestBodyTooLargeError extends Error {
  readonly statusCode = 413;
  readonly bytes: number;
  readonly maxBytes: number;

  constructor(bytes: number, maxBytes: number) {
    super(`Buffered request body exceeded the configured limit of ${maxBytes} bytes`);
    this.name = 'RequestBodyTooLargeError';
    this.bytes = bytes;
    this.maxBytes = maxBytes;
  }
}

function drainBufferedRequestBody(req: http.IncomingMessage, maxBytes: number): Buffer | null {
  const chunks: Buffer[] = [];
  let totalBytes = 0;

  for (let chunk = req.read(); chunk !== null; chunk = req.read()) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > maxBytes) {
      throw new RequestBodyTooLargeError(totalBytes, maxBytes);
    }

    chunks.push(buffer);
  }

  return chunks.length > 0 ? Buffer.concat(chunks) : null;
}

function getSingleHeaderValue(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

function parseContentLength(value: string | string[] | undefined): number | undefined {
  const parsed = Number.parseInt(getSingleHeaderValue(value) ?? '', 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : undefined;
}

function contentTypeExcluded(contentType: string | undefined, policy: LoggingBodyCapturePolicy): boolean {
  if (!contentType) {
    return false;
  }

  const lower = contentType.toLowerCase();
  return policy.excludeContentTypes.some((excluded) => lower.includes(excluded.toLowerCase()));
}

function filterApplicableCapturePolicies(
  capturePolicies: LoggingBodyCapturePolicy[],
  contentType: string | undefined,
): LoggingBodyCapturePolicy[] {
  return capturePolicies.filter((capturePolicy) => !contentTypeExcluded(contentType, capturePolicy));
}

export function resolveRequestBodyBufferPlan(
  ctx: PlugContext,
  plugins: Plugin[],
  overrides: Map<string, PluginConfig | null>,
  state: ServerBodyHandlingState,
): RequestBodyBufferPlan {
  const maxRequestBodyBytes = resolveMaxRequestBodyBytes(state.maxRequestBodyBytes);
  const contentLength = parseContentLength(ctx.request.headers['content-length']);
  if (state.bufferRequestBody) {
    if (contentLength !== undefined && contentLength > maxRequestBodyBytes) {
      throw new RequestBodyTooLargeError(contentLength, maxRequestBodyBytes);
    }

    return { shouldBuffer: true };
  }

  if (contentLength !== undefined && contentLength > maxRequestBodyBytes) {
    return {
      shouldBuffer: false,
      omittedReason: {
        kind: 'too-large',
        bytes: contentLength,
        maxBytes: maxRequestBodyBytes,
        source: 'buffer-limit',
      },
    };
  }

  const basePolicy = resolveCachedLoggingPolicy(ctx, plugins, overrides, state);
  if (!basePolicy) {
    return { shouldBuffer: false };
  }
  const policy = applyAuditStateOverrides(ctx, basePolicy);
  const contentType = getSingleHeaderValue(ctx.request.headers['content-type']);
  const capturePolicies = filterApplicableCapturePolicies(
    collectRequestBodyCapturePolicies(policy),
    contentType,
  );

  if (capturePolicies.length === 0) {
    return { shouldBuffer: false };
  }

  if (contentLength !== undefined) {
    const maxCaptureBytes = Math.max(...capturePolicies.map((capturePolicy) => capturePolicy.maxSize));
    if (contentLength > maxCaptureBytes) {
      return {
        shouldBuffer: false,
        omittedReason: {
          kind: 'too-large',
          bytes: contentLength,
          maxBytes: maxCaptureBytes,
          source: 'capture-limit',
        },
      };
    }
  }

  return { shouldBuffer: true };
}

export function resolveProxyResponsePlan(
  ctx: PlugContext,
  plugins: Plugin[],
  state: ServerLoggingState,
): ProxyResponsePlan {
  const requiresBufferedOnResponse = plugins.some(
    (plugin) => plugin.metadata.name !== 'logging' && typeof plugin.onResponse === 'function',
  );
  if (requiresBufferedOnResponse) {
    return {
      streamResponse: false,
      captureResponseBody: true,
    };
  }

  if (!plugins.some((plugin) => plugin.metadata.name === 'logging')) {
    return {
      streamResponse: true,
      captureResponseBody: false,
    };
  }

  const basePolicy = resolveCachedLoggingPolicy(ctx, plugins, new Map(), state);
  if (!basePolicy) {
    return {
      streamResponse: true,
      captureResponseBody: false,
    };
  }
  const policy = applyAuditStateOverrides(ctx, basePolicy);
  const captureResponseBody = shouldCaptureLoggingResponseBody(policy);

  return {
    streamResponse: true,
    captureResponseBody,
    maxCaptureBytes: captureResponseBody ? resolveResponseBodyCaptureLimit(policy) : undefined,
  };
}

export function readRequestBody(req: http.IncomingMessage, maxBytes: number): Promise<Buffer | null> {
  return new Promise((resolve, reject) => {
    if (req.destroyed && !req.complete) {
      reject(new Error('Request aborted while buffering body'));
      return;
    }

    if (req.readableEnded || req.complete) {
      try {
        resolve(drainBufferedRequestBody(req, maxBytes));
      } catch (error) {
        reject(error instanceof Error ? error : new Error(String(error)));
      }
      return;
    }

    const chunks: Buffer[] = [];
    let totalBytes = 0;
    let settled = false;

    const cleanup = () => {
      req.off('data', onData);
      req.off('end', onEnd);
      req.off('error', onError);
      req.off('close', onClose);
    };

    const fail = (error: Error, drain = false) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      if (drain && !req.destroyed) {
        req.resume();
      }
      reject(error);
    };

    const succeed = (body: Buffer | null) => {
      if (settled) {
        return;
      }

      settled = true;
      cleanup();
      resolve(body);
    };

    const onData = (chunk: Buffer | string) => {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      totalBytes += buffer.length;
      if (totalBytes > maxBytes) {
        fail(new RequestBodyTooLargeError(totalBytes, maxBytes), true);
        return;
      }

      chunks.push(buffer);
    };

    const onEnd = () => {
      succeed(chunks.length > 0 ? Buffer.concat(chunks) : null);
    };

    const onError = (error: Error) => {
      fail(error);
    };

    const onClose = () => {
      if (!req.complete) {
        fail(new Error('Request aborted while buffering body'));
      }
    };

    req.on('data', onData);
    req.once('end', onEnd);
    req.once('error', onError);
    req.once('close', onClose);
  });
}
