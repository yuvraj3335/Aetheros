import Fastify, { type FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import type { PluginRegistry } from '../plugins/registry.js';
import type { AdminContext } from './context.js';
import { registerConfigRoutes } from './routes/config.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerPluginRoutes } from './routes/plugins.js';
import { registerRulesRoutes } from './routes/rules.js';

export interface AdminServerOptions {
  port?: number;
  host?: string;
  logger?: Logger;
  registry: PluginRegistry;
  config?: PlugCoreConfig;
  ruleEngineUpdater?: (rules: RuleConfig[]) => void;
  rulesGetter?: () => RuleConfig[];
  proxyConfigUpdater?: (proxyConfig: Partial<PlugCoreConfig['proxy']>) => Promise<void> | void;
}

export class AdminServer {
  private readonly app: FastifyInstance;
  private readonly options: AdminServerOptions;
  private readonly startTime = Date.now();

  constructor(options: AdminServerOptions) {
    this.options = options;
    this.app = Fastify({ logger: false });
    this.registerRoutes();
  }

  private registerRoutes(): void {
    let localRules = this.options.rulesGetter
      ? [...this.options.rulesGetter()]
      : [...(this.options.config?.rules ?? [])];

    const ctx: AdminContext = {
      registry: this.options.registry,
      config: this.options.config,
      logger: this.options.logger,
      ruleEngineUpdater: this.options.ruleEngineUpdater,
      getRules: () => (this.options.rulesGetter ? this.options.rulesGetter() : localRules),
      setRules: (rules) => {
        localRules = [...rules];
        if (this.options.config) {
          this.options.config.rules = [...rules];
        }
      },
      proxyConfigUpdater: this.options.proxyConfigUpdater,
      getUptime: () => Date.now() - this.startTime,
    };

    registerHealthRoutes(this.app, ctx);
    registerPluginRoutes(this.app, ctx);
    registerConfigRoutes(this.app, ctx);
    registerRulesRoutes(this.app, ctx);
  }

  async start(): Promise<void> {
    const port = this.options.port ?? 9090;
    const host = this.options.host ?? '0.0.0.0';

    await this.app.listen({ port, host });
    this.options.logger?.info({ port, host }, 'Admin API server started');
  }

  async stop(): Promise<void> {
    await this.app.close();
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
}
