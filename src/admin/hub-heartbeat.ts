import type { Logger } from 'pino';
import {
  DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS,
  type AdminHubConfig,
} from '../config/schema.js';
import { getErrorMessage } from '../utils/errors.js';

const HUB_HEARTBEAT_TIMEOUT_MS = 5_000;
const LOCAL_ADMIN_HOSTS = new Set(['', '0.0.0.0', '::', '127.0.0.1', '::1', 'localhost']);

export interface AdminHubHeartbeatPayload {
  instanceId: string;
  adminUrl: string;
  version: string;
  startedAt: string;
}

export interface CreateAdminHubHeartbeatOptions {
  hub: AdminHubConfig;
  logger?: Logger;
  payload: AdminHubHeartbeatPayload;
}

export interface AdminHubHeartbeatHandle {
  start(): void;
  stop(): Promise<void>;
}

function normalizeAdvertisedAdminHost(host: string): string {
  const normalized = host
    .trim()
    .replace(/^\[/u, '')
    .replace(/\]$/u, '')
    .replace(/\.+$/u, '')
    .toLowerCase();

  if (LOCAL_ADMIN_HOSTS.has(normalized) || normalized.endsWith('.localhost')) {
    return 'localhost';
  }

  return normalized || 'localhost';
}

export function buildAdvertisedAdminUrl(
  protocol: 'http' | 'https',
  host: string,
  port: number,
): string {
  const url = new URL(`${protocol}://localhost`);
  url.hostname = normalizeAdvertisedAdminHost(host);
  url.port = String(port);
  url.pathname = '/';
  return url.toString().replace(/\/$/u, '');
}

function resolveHubRegisterUrl(hubUrl: string): URL {
  const baseUrl = new URL(hubUrl);
  baseUrl.search = '';
  baseUrl.hash = '';
  if (!baseUrl.pathname.endsWith('/')) {
    baseUrl.pathname = `${baseUrl.pathname}/`;
  }

  return new URL('register', baseUrl);
}

async function postAdminHubHeartbeat(
  registerUrl: URL,
  payload: AdminHubHeartbeatPayload,
  controller: AbortController,
): Promise<void> {
  let timedOut = false;
  const timeout = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, HUB_HEARTBEAT_TIMEOUT_MS);
  timeout.unref();

  try {
    const response = await fetch(registerUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (response.ok) {
      return;
    }

    const responseBody = (await response.text().catch(() => '')).trim();
    throw new Error(
      responseBody.length > 0
        ? `hub returned ${response.status}: ${responseBody}`
        : `hub returned ${response.status} ${response.statusText}`.trim(),
    );
  } catch (error) {
    if (timedOut) {
      throw new Error(`request timed out after ${HUB_HEARTBEAT_TIMEOUT_MS} ms`, { cause: error });
    }

    throw error;
  } finally {
    clearTimeout(timeout);
  }
}

function logHeartbeatWarning(
  logger: Logger | undefined,
  registerUrl: URL,
  payload: AdminHubHeartbeatPayload,
  error: unknown,
): void {
  const message = getErrorMessage(error, 'Unknown error');
  if (logger?.warn) {
    logger.warn(
      {
        err: error,
        hubUrl: registerUrl.toString(),
        instanceId: payload.instanceId,
        adminUrl: payload.adminUrl,
      },
      'Admin hub heartbeat failed',
    );
    return;
  }

  console.warn(`Admin hub heartbeat failed (${registerUrl.toString()}): ${message}`);
}

export function createAdminHubHeartbeat(
  options: CreateAdminHubHeartbeatOptions,
): AdminHubHeartbeatHandle {
  const registerUrl = resolveHubRegisterUrl(options.hub.url);
  const intervalMs = options.hub.heartbeatIntervalMs ?? DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS;
  let timer: NodeJS.Timeout | null = null;
  let inFlight: Promise<void> | null = null;
  let inFlightController: AbortController | null = null;
  let stopped = false;
  let started = false;

  async function emitHeartbeat(): Promise<void> {
    if (stopped || inFlight) {
      return;
    }

    const controller = new AbortController();
    inFlightController = controller;
    const request = postAdminHubHeartbeat(registerUrl, options.payload, controller)
      .catch((error) => {
        if (stopped && controller.signal.aborted) {
          return;
        }

        logHeartbeatWarning(options.logger, registerUrl, options.payload, error);
      })
      .finally(() => {
        if (inFlight === request) {
          inFlight = null;
        }

        if (inFlightController === controller) {
          inFlightController = null;
        }
      });

    inFlight = request;
    await request;
  }

  return {
    start(): void {
      if (started || stopped) {
        return;
      }

      started = true;
      timer = setInterval(() => {
        void emitHeartbeat();
      }, intervalMs);
      timer.unref();
      void emitHeartbeat();
    },

    async stop(): Promise<void> {
      if (stopped) {
        await inFlight?.catch(() => undefined);
        return;
      }

      stopped = true;
      started = false;

      if (timer) {
        clearInterval(timer);
        timer = null;
      }

      inFlightController?.abort();
      await inFlight?.catch(() => undefined);
    },
  };
}
