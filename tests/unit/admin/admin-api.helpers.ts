import { expect, vi } from 'vitest';
import { AdminServer, type AdminServerOptions } from '../../../src/admin/server.js';
import { resetAdminOidcStateForTests } from '../../../src/admin/oidc-auth.js';
import type { AetherosConfig } from '../../../src/config/schema.js';
import type { CapturedEvent } from '../../../src/plugins/logging/event-inspector.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import type { ApiErrorCode } from '../../../src/shared/api-types.js';

function cloneRules(
  rules: AetherosConfig['rules'],
): AetherosConfig['rules'] {
  return rules.map((rule) => structuredClone(rule));
}

export function createMockPlugin(name: string, priority = 90): Plugin {
  return {
    metadata: {
      name,
      version: '1.0.0',
      description: `${name} plugin`,
      priority,
    },
    onInit: vi.fn().mockResolvedValue(undefined),
    onDestroy: vi.fn().mockResolvedValue(undefined),
    getRuntimeState: vi.fn(() => ({ mode: 'ok' })),
    controlRuntime: vi.fn(async (action, payload) => {
      if (action === 'inspector-query') {
        return {
          ok: true,
          events: [],
          stats: {
            enabled: true,
            bufferSize: 200,
            currentCount: 0,
            totalCaptured: 0,
            oldestSeq: null,
            newestSeq: null,
          },
        };
      }

      return { ok: true, action, payload };
    }),
  };
}

export function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '0.0.0.0', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

export function createCapturedEvent(
  overrides: Partial<CapturedEvent> & Pick<CapturedEvent, 'eventType' | 'method' | 'path'>,
): CapturedEvent {
  return {
    seq: overrides.seq ?? 1,
    capturedAt: overrides.capturedAt ?? '2026-03-29T00:00:00.000Z',
    channel: overrides.channel ?? 'http',
    eventType: overrides.eventType,
    level: overrides.level ?? 'info',
    method: overrides.method,
    path: overrides.path,
    statusCode: overrides.statusCode,
    durationMs: overrides.durationMs,
    event: overrides.event ?? {
      'http.response.status_code': overrides.statusCode ?? 200,
    },
  };
}

export interface AdminApiHarness {
  registry: PluginRegistry;
  plugin: Plugin;
  admin: AdminServer;
  config: AetherosConfig;
  proxyUpdateSpy: ReturnType<typeof vi.fn<(proxyConfig: Partial<AetherosConfig['proxy']>) => void>>;
  adminLogger: {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    child: ReturnType<typeof vi.fn>;
  };
  adminAuditLogger: {
    info: ReturnType<typeof vi.fn>;
    warn: ReturnType<typeof vi.fn>;
    error: ReturnType<typeof vi.fn>;
    child: ReturnType<typeof vi.fn>;
  };
  get updatedRules(): AetherosConfig['rules'];
  set updatedRules(rules: AetherosConfig['rules']);
  createAdminServer(overrides?: Partial<AdminServerOptions>): AdminServer;
  restartAdmin(overrides?: Partial<AdminServerOptions>): Promise<AdminServer>;
  cleanup(): Promise<void>;
}

export async function createAdminApiHarness(): Promise<AdminApiHarness> {
  const registry = new PluginRegistry();
  const plugin = createMockPlugin('logging');
  registry.register(plugin);
  await registry.updateConfig('logging', { preset: 'service' });

  const config = createBaseConfig();
  const proxyUpdateSpy = vi.fn<(proxyConfig: Partial<AetherosConfig['proxy']>) => void>();
  const adminAuditLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(),
  };
  adminAuditLogger.child.mockReturnValue(adminAuditLogger);
  const adminLogger = {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    child: vi.fn(),
  };
  adminLogger.child.mockReturnValue(adminAuditLogger);

  const state = {
    admin: null as AdminServer | null,
    updatedRules: [] as AetherosConfig['rules'],
  };

  function createAdminServer(overrides: Partial<AdminServerOptions> = {}): AdminServer {
    return new AdminServer({
      registry,
      config,
      logger: adminLogger as never,
      ruleEngineUpdater: (rules) => {
        state.updatedRules = cloneRules(rules);
      },
      rulesGetter: () => cloneRules(state.updatedRules),
      proxyConfigUpdater: proxyUpdateSpy,
      ...overrides,
    });
  }

  state.admin = createAdminServer();

  return {
    registry,
    plugin,
    config,
    proxyUpdateSpy,
    adminLogger,
    adminAuditLogger,
    get admin() {
      return state.admin as AdminServer;
    },
    set admin(admin) {
      state.admin = admin;
    },
    get updatedRules() {
      return cloneRules(state.updatedRules);
    },
    set updatedRules(rules) {
      state.updatedRules = cloneRules(rules);
    },
    createAdminServer,
    async restartAdmin(overrides = {}) {
      await state.admin?.stop().catch(() => undefined);
      state.admin = createAdminServer(overrides);
      return state.admin;
    },
    async cleanup() {
      await state.admin?.stop().catch(() => undefined);
      state.admin = null;
      resetAdminOidcStateForTests();
    },
  };
}

export function expectApiErrorResponse(
  body: unknown,
  options: {
    code: ApiErrorCode;
    message: string | RegExp;
  },
): void {
  expect(body).toEqual(expect.objectContaining({
    error: expect.objectContaining({
      code: options.code,
      requestId: expect.any(String),
    }),
  }));

  const error = body as {
    error?: {
      message?: unknown;
    };
  };
  const message = error.error?.message;
  if (options.message instanceof RegExp) {
    expect(message).toEqual(expect.stringMatching(options.message));
    return;
  }

  expect(message).toBe(options.message);
}
