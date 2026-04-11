import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import { DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS } from '../config/schema.js';
import { createAdminAuditLog } from './audit-log.js';
import { resolveConfiguredAdminApiKeyRegistrations } from './auth.js';
import { AdminLifecycleTracker } from './lifecycle.js';
import {
  buildAdvertisedAdminUrl,
  createAdminHubHeartbeat,
  type AdminHubHeartbeatHandle,
} from './hub-heartbeat.js';
import { createAdminKeyStore, type AdminKeyStore } from './key-store.js';
import { clearAdminOidcSessions } from './oidc-auth.js';
import { createAdminApp } from './app.js';
import { createAdminBootstrap, type AdminBootstrapOptions } from './bootstrap.js';
import { registerAdminRoutes } from './routes/index.js';
import { stopAdminApp } from './shutdown.js';

const AETHEROS_VERSION = '1.0.0';

export interface AdminServerOptions extends AdminBootstrapOptions {
  port?: number;
  host?: string;
  logger?: Logger;
  keyStore?: AdminKeyStore;
}

export class AdminServer {
  private readonly app: FastifyInstance;
  private readonly options: AdminServerOptions;
  private readonly startTime = Date.now();
  private readonly tlsEnabled: boolean;
  private readonly lifecycleTracker = new AdminLifecycleTracker();
  private readonly keyStoreInstance: AdminKeyStore;
  private readonly instanceId = randomUUID();
  private readonly oidcSessionNamespace = randomUUID();
  private readonly resolveHubConfigVersion: () => string | null;
  private stopPromise: Promise<void> | null = null;
  private hubHeartbeat: AdminHubHeartbeatHandle | null = null;

  constructor(options: AdminServerOptions) {
    this.options = options;
    this.keyStoreInstance = options.keyStore ?? createAdminKeyStore({
      storePath: options.config?.admin.keys?.storePath,
    });
    this.keyStoreInstance.syncBootstrapKeys(resolveConfiguredAdminApiKeyRegistrations(options.config?.admin.auth));
    const bootstrap = createAdminBootstrap({
      ...options,
      keyStore: this.keyStoreInstance,
    }, this.startTime);
    this.resolveHubConfigVersion = () => {
      try {
        return bootstrap.services.configHistory.getSummary('logging').currentRevisionId;
      } catch {
        return null;
      }
    };
    const appRuntime = createAdminApp({
      getAdminConfig: () => this.options.config?.admin,
      getAdminKeyStore: () => this.keyStoreInstance,
      getAdminOidcSessionNamespace: () => this.oidcSessionNamespace,
      logger: this.options.logger,
      lifecycleTracker: this.lifecycleTracker,
    });
    this.app = appRuntime.app;
    this.tlsEnabled = appRuntime.tlsEnabled;
    const auditLog = createAdminAuditLog({
      adminConfig: this.options.config?.admin,
      logger: this.options.logger,
    });
    registerAdminRoutes(this.app, bootstrap.services, this.lifecycleTracker, {
      auditLog,
      getAdminConfig: () => this.options.config?.admin,
      getAdminOidcSessionNamespace: () => this.oidcSessionNamespace,
    });
  }

  async start(): Promise<void> {
    const port = this.options.port ?? 9090;
    const host = this.options.host ?? this.options.config?.admin.host ?? '127.0.0.1';

    await this.app.listen({ port, host });
    this.options.logger?.info({ port, host, protocol: this.protocol }, 'Admin API server started');
    this.startHubHeartbeat(host, port);
  }

  async stop(timeoutMs = 30000): Promise<void> {
    if (!this.stopPromise) {
      this.stopPromise = this.stopWithTimeout(timeoutMs).catch((error) => {
        this.stopPromise = null;
        throw error;
      });
    }

    await this.stopPromise;
  }

  get address(): { port: number; host: string } | null {
    const addr = this.app.server.address();
    if (addr && typeof addr === 'object') {
      return { port: addr.port, host: addr.address };
    }
    return null;
  }

  get fastify(): FastifyInstance {
    return this.app;
  }

  get protocol(): 'http' | 'https' {
    return this.tlsEnabled ? 'https' : 'http';
  }

  get keyStore(): AdminKeyStore {
    return this.keyStoreInstance;
  }

  private async stopWithTimeout(timeoutMs: number): Promise<void> {
    const hubHeartbeat = this.hubHeartbeat;
    this.hubHeartbeat = null;
    await hubHeartbeat?.stop();

    try {
      await stopAdminApp({
        app: this.app,
        lifecycleTracker: this.lifecycleTracker,
        logger: this.options.logger,
        timeoutMs,
      });
    } finally {
      clearAdminOidcSessions({
        sessionNamespace: this.oidcSessionNamespace,
      });
    }
  }

  private startHubHeartbeat(fallbackHost: string, fallbackPort: number): void {
    const hubConfig = this.options.config?.admin.hub;
    if (!hubConfig) {
      return;
    }

    const address = this.address;
    const adminUrl = buildAdvertisedAdminUrl(
      this.protocol,
      address?.host ?? this.options.config?.admin.host ?? fallbackHost,
      address?.port ?? fallbackPort,
    );

    this.hubHeartbeat?.stop().catch(() => undefined);
    this.hubHeartbeat = createAdminHubHeartbeat({
      hub: hubConfig,
      logger: this.options.logger,
      getPayload: () => {
        const configVersion = this.resolveHubConfigVersion();

        return {
          instanceId: this.instanceId,
          adminUrl,
          version: AETHEROS_VERSION,
          startedAt: new Date(this.startTime).toISOString(),
          heartbeatIntervalMs: hubConfig.heartbeatIntervalMs ?? DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS,
          ...(configVersion ? { configVersion } : {}),
        };
      },
    });
    this.hubHeartbeat.start();
  }
}
