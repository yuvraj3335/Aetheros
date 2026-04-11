import http from 'node:http';
import pino from 'pino';
import type {
  LoggingConfig,
  LoggingPluginDetailResponse,
  PluginConfigHistoryListResponse,
  PluginConfigMutationResponse,
} from '../../src/shared/api-types.js';
import type { AetherosConfig } from '../../src/config/schema.js';
import { AdminServer } from '../../src/admin/server.js';
import { AetherosServer } from '../../src/core/server.js';
import { createLoggingPlugin } from '../../src/plugins/logging.plugin.js';
import { PluginRegistry } from '../../src/plugins/registry.js';
import { createTestBackend } from './test-backend.js';

interface LogIntakeRequest {
  path: string;
  body: string;
}

interface LogIntakeHarness {
  requests: LogIntakeRequest[];
  url: string;
  close(): Promise<void>;
}

export interface OperatorUiBrowserHarness {
  adminBaseUrl: string;
  adminApiKey: string;
  uiBaseUrl: string;
  proxyBaseUrl: string;
  intakeUrl: string;
  initialRevisionId: string;
  requestProxy(path: string, init?: RequestInit): Promise<{ status: number; body: string }>;
  listConfigHistory(): Promise<PluginConfigHistoryListResponse>;
  getLoggingPlugin(): Promise<LoggingPluginDetailResponse>;
  applyLoggingConfig(config: LoggingConfig, changeSummary: string): Promise<PluginConfigMutationResponse>;
  seedRemoteHttpOutput(): Promise<string>;
  waitForIntakeRequests(count: number, timeoutMs?: number): Promise<LogIntakeRequest[]>;
  stop(): Promise<void>;
}

function createBaseConfig(target: string): AetherosConfig {
  return {
    server: {
      port: 0,
      host: '127.0.0.1',
      trustProxy: false,
      bufferRequestBody: false,
      maxRequestBodyBytes: 1048576,
    },
    proxy: {
      target,
      timeout: 30000,
      changeOrigin: true,
      xfwd: true,
    },
    admin: {
      port: 0,
      enabled: true,
    },
    plugins: {
      logging: {
        enabled: true,
        priority: 90,
        config: {
          preset: 'service',
        },
      },
    },
    rules: [],
  };
}

async function createLogIntake(status = 202): Promise<LogIntakeHarness> {
  const requests: LogIntakeRequest[] = [];
  const server = http.createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on('data', (chunk) => chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)));
    req.on('end', () => {
      requests.push({
        path: req.url ?? '/',
        body: Buffer.concat(chunks).toString(),
      });
      res.writeHead(status, { 'content-type': 'application/json' });
      res.end('{}');
    });
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address();
  if (!address || typeof address === 'string') {
    throw new Error('Failed to start browser E2E intake server');
  }

  return {
    requests,
    url: `http://127.0.0.1:${address.port}`,
    async close() {
      await new Promise<void>((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
      });
    },
  };
}

async function requestJson<TResponse>(
  baseUrl: string,
  path: string,
  init?: RequestInit,
  adminApiKey?: string,
): Promise<TResponse> {
  const headers = new Headers(init?.headers);
  headers.set('accept', 'application/json');
  if (init?.body && !headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }
  if (adminApiKey) {
    headers.set('x-api-key', adminApiKey);
  }

  const response = await fetch(new URL(path, baseUrl), {
    ...init,
    headers,
  });

  const body = await response.json().catch(() => null) as TResponse | { error?: string } | null;
  if (!response.ok) {
    const message = body && typeof body === 'object' && 'error' in body && typeof body.error === 'string'
      ? body.error
      : `Request failed with status ${response.status}`;
    throw new Error(message);
  }

  return body as TResponse;
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function withRemoteHttpOutput(config: LoggingConfig, intakeUrl: string): LoggingConfig {
  const nextConfig = structuredClone(config);
  nextConfig.outputs = nextConfig.outputs ?? {};
  nextConfig.outputs.http = (nextConfig.outputs.http ?? []).filter((output) => output.id !== 'browser-e2e-http');
  nextConfig.outputs.http.push({
    id: 'browser-e2e-http',
    enabled: true,
    url: intakeUrl,
    allowInternalTargets: true,
    profile: 'generic',
  });
  return nextConfig;
}

export async function startOperatorUiBrowserHarness(options?: {
  adminApiKey?: string;
  requireAuthForReads?: boolean;
}): Promise<OperatorUiBrowserHarness> {
  const logger = pino({ level: 'silent' });
  const backend = await createTestBackend();
  const intake = await createLogIntake();
  const registry = new PluginRegistry();
  registry.register(createLoggingPlugin());
  const adminApiKey = options?.adminApiKey ?? 'browser-e2e-admin-key';

  const server = new AetherosServer({
    port: 0,
    host: '127.0.0.1',
    proxy: { target: backend.url },
    registry,
    logger,
  });
  await server.getRegistry().updateConfig('logging', { preset: 'service' });
  await server.start();

  const config = createBaseConfig(backend.url);
  config.admin.auth = {
    apiKeys: [
      {
        name: 'browser-e2e',
        value: adminApiKey,
      },
    ],
    ...(options?.requireAuthForReads ? { requireAuthForReads: true } : {}),
  };
  const admin = new AdminServer({
    port: 0,
    host: '127.0.0.1',
    logger,
    registry: server.getRegistry(),
    config,
    upstreamReachabilityGetter: () => server.getUpstreamReachability(),
    ruleEngineUpdater: (rules) => server.updateRules(rules),
    ruleSnapshotGetter: () => server.getRuleSnapshot(),
    rulesGetter: () => server.getRules(),
    ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
    ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
    proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
  });
  await admin.start();

  const proxyAddress = server.address;
  const adminAddress = admin.address;
  if (!proxyAddress || !adminAddress) {
    throw new Error('Failed to start browser E2E servers');
  }

  const proxyBaseUrl = `http://127.0.0.1:${proxyAddress.port}`;
  const adminBaseUrl = `http://127.0.0.1:${adminAddress.port}`;
  const history = await requestJson<PluginConfigHistoryListResponse>(
    adminBaseUrl,
    '/plugins/logging/config/history',
    undefined,
    adminApiKey,
  );
  const initialRevisionId = history.currentRevisionId;
  if (!initialRevisionId) {
    throw new Error('Expected an initial logging config revision for browser E2E harness');
  }

  return {
    adminBaseUrl,
    adminApiKey,
    uiBaseUrl: `${adminBaseUrl}/ui`,
    proxyBaseUrl,
    intakeUrl: intake.url,
    initialRevisionId,
    async requestProxy(path, init) {
      const response = await fetch(new URL(path, proxyBaseUrl), init);
      return {
        status: response.status,
        body: await response.text(),
      };
    },
    async listConfigHistory() {
      return await requestJson<PluginConfigHistoryListResponse>(
        adminBaseUrl,
        '/plugins/logging/config/history',
        undefined,
        adminApiKey,
      );
    },
    async getLoggingPlugin() {
      return await requestJson<LoggingPluginDetailResponse>(
        adminBaseUrl,
        '/plugins/logging',
        undefined,
        adminApiKey,
      );
    },
    async applyLoggingConfig(nextConfig, changeSummary) {
      return await requestJson<PluginConfigMutationResponse>(
        adminBaseUrl,
        '/plugins/logging/config/history/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            actor: 'operator-ui',
            changeSummary,
            config: nextConfig,
          }),
        },
        adminApiKey,
      );
    },
    async seedRemoteHttpOutput() {
      const current = await requestJson<LoggingPluginDetailResponse>(
        adminBaseUrl,
        '/plugins/logging',
        undefined,
        adminApiKey,
      );
      await requestJson<PluginConfigMutationResponse>(
        adminBaseUrl,
        '/plugins/logging/config/history/apply',
        {
          method: 'POST',
          body: JSON.stringify({
            actor: 'browser-e2e',
            changeSummary: 'Seed a remote HTTP destination for browser rollback coverage',
            config: withRemoteHttpOutput(current.config, intake.url),
          }),
        },
        adminApiKey,
      );

      const updatedHistory = await requestJson<PluginConfigHistoryListResponse>(
        adminBaseUrl,
        '/plugins/logging/config/history',
        undefined,
        adminApiKey,
      );
      if (!updatedHistory.currentRevisionId) {
        throw new Error('Expected a current revision after seeding the remote output');
      }

      return updatedHistory.currentRevisionId;
    },
    async waitForIntakeRequests(count, timeoutMs = 10000) {
      const startedAt = Date.now();
      while (Date.now() - startedAt < timeoutMs) {
        if (intake.requests.length >= count) {
          return [...intake.requests];
        }
        await sleep(100);
      }

      throw new Error(`Timed out waiting for ${count} intake request(s); saw ${intake.requests.length}`);
    },
    async stop() {
      await admin.stop().catch(() => undefined);
      await server.stop().catch(() => undefined);
      await intake.close().catch(() => undefined);
      await backend.close().catch(() => undefined);
    },
  };
}
