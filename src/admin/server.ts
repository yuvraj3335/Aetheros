import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import { createAdminPluginCatalog, type PluginRuntimeSource } from '../plugins/admin-plugin-catalog.js';
import { HealthTransitionTracker } from '../plugins/logging/delivery-metrics.js';
import type { RuleMatchStats } from '../rules/engine.js';
import { createAdminHttpsOptions, isAdminTlsEnabled, registerAdminSecurity } from './auth.js';
import { asLoggingPluginRuntime, type IPluginCatalog } from './interfaces/plugins.js';
import { AdminLifecycleTracker } from './lifecycle.js';
import { registerAdminOpenApi } from './openapi.js';
import { registerConfigRoutes } from './routes/config.js';
import { registerEventRoutes } from './routes/events.js';
import { registerHealthRoutes } from './routes/health.js';
import { registerMetricsRoutes } from './routes/metrics.js';
import { registerPluginRoutes } from './routes/plugins.js';
import { registerRecipeRoutes } from './routes/recipes.js';
import { registerRulesRoutes } from './routes/rules.js';
import { registerSseRoutes } from './routes/sse.js';
import { registerUiRoutes } from './routes/ui.js';
import { createAdminServices } from './services/index.js';
import { registerOperatorUiStatic } from './ui-static.js';

export interface AdminServerOptions {
  port?: number;
  host?: string;
  logger?: Logger;
  plugins?: IPluginCatalog;
  registry?: PluginRuntimeSource;
  config?: PlugCoreConfig;
  ruleEngineUpdater?: (rules: RuleConfig[]) => Promise<void> | void;
  rulesGetter?: () => RuleConfig[];
  ruleStatsGetter?: () => RuleMatchStats[];
  ruleMatchTester?: (ctx: { path: string; method: string; headers: Record<string, string>; clientIp: string }) => string[];
  proxyConfigUpdater?: (proxyConfig: Partial<PlugCoreConfig['proxy']>) => Promise<void> | void;
}

export class AdminServer {
  private readonly app: FastifyInstance;
  private readonly options: AdminServerOptions;
  private readonly startTime = Date.now();
  private readonly tlsEnabled: boolean;
  private readonly plugins: IPluginCatalog;
  private readonly lifecycleTracker = new AdminLifecycleTracker();
  private stopPromise: Promise<void> | null = null;

  constructor(options: AdminServerOptions) {
    this.options = options;
    this.plugins = this.resolvePluginCatalog(options);
    const httpsOptions = createAdminHttpsOptions(this.options.config?.admin);
    this.tlsEnabled = isAdminTlsEnabled(this.options.config?.admin);
    this.app = Fastify({
      logger: false,
      ajv: {
        customOptions: {
          removeAdditional: false,
        },
      },
      ...(httpsOptions ? { https: httpsOptions } : {}),
    });
    this.lifecycleTracker.attach(this.app.server);
    this.configureValidationErrors();
    registerAdminSecurity(this.app, {
      getAdminConfig: () => this.options.config?.admin,
      logger: this.options.logger,
    });
    registerAdminOpenApi(this.app);
    registerOperatorUiStatic(this.app);
    this.registerRoutes();
  }

  private resolvePluginCatalog(options: AdminServerOptions): IPluginCatalog {
    if (options.plugins) {
      return options.plugins;
    }

    if (options.registry) {
      return createAdminPluginCatalog(options.registry);
    }

    throw new Error('AdminServer requires either plugins or registry');
  }

  private configureValidationErrors(): void {
    this.app.setErrorHandler((error, _request, reply) => {
      const fastifyError = error as FastifyError & {
        validation?: Array<{
          instancePath?: string;
          message?: string;
          keyword?: string;
          params?: { missingProperty?: string };
        }>;
        validationContext?: 'body' | 'headers' | 'params' | 'querystring';
      };

      if (Array.isArray(fastifyError.validation)) {
        const message = fastifyError.validation
          .map((issue) => {
            const params = issue.params as {
              additionalProperty?: string;
              missingProperty?: string;
              pattern?: string;
              type?: string;
            } | undefined;
            const rawField = params?.additionalProperty
              ?? params?.missingProperty
              ?? (issue.instancePath && issue.instancePath !== '/'
                ? issue.instancePath.slice(1).replaceAll('/', '.')
                : 'request');
            const contextLabel = fastifyError.validationContext === 'querystring'
              ? 'Query parameter'
              : fastifyError.validationContext === 'params'
                ? 'Route parameter'
                : fastifyError.validationContext === 'headers'
                  ? 'Request header'
                  : rawField === 'request'
                    ? 'Request body'
                    : 'Request body field';

            if (fastifyError.validationContext === 'querystring') {
              if (issue.keyword === 'additionalProperties' && params?.additionalProperty) {
                return `Query parameter "${params.additionalProperty}" is not supported`;
              }

              if (issue.keyword === 'pattern' && params?.pattern === '^[0-9]+$' && rawField !== 'request') {
                return `Query parameter "${rawField}" must be an integer`;
              }

              if (issue.keyword === 'required' && params?.missingProperty) {
                return `Query parameter "${params.missingProperty}" is required`;
              }
            }

            if (issue.keyword === 'const' && rawField !== 'request' && 'allowedValue' in (params ?? {})) {
              return `${contextLabel} "${rawField}" must be ${JSON.stringify((params as { allowedValue: unknown }).allowedValue)}`;
            }

            if (issue.keyword === 'required' && params?.missingProperty) {
              return `${contextLabel} "${params.missingProperty}" is required`;
            }

            if (issue.keyword === 'type' && rawField !== 'request' && params?.type) {
              return `${contextLabel} "${rawField}" must be a ${params.type}`;
            }

            if (rawField === 'request') {
              return `${contextLabel} ${issue.message ?? 'is invalid'}`;
            }

            return `${contextLabel} "${rawField}" ${issue.message ?? 'is invalid'}`;
          })
          .join('; ');

        reply.status(400).send({
          error: message,
        });
        return;
      }

      reply.send(error);
    });
  }

  private registerRoutes(): void {
    let localRules = this.options.rulesGetter
      ? [...this.options.rulesGetter()]
      : [...(this.options.config?.rules ?? [])];
    const metricsTracker = new HealthTransitionTracker();
    const getRules = () => (this.options.rulesGetter ? this.options.rulesGetter() : localRules);
    const setRules = (rules: RuleConfig[]) => {
      localRules = [...rules];
      if (this.options.config) {
        this.options.config.rules = [...rules];
      }
    };
    const getUptime = () => Date.now() - this.startTime;
    const logging = asLoggingPluginRuntime(this.plugins.get('logging'));

    const services = createAdminServices({
      health: {
        plugins: this.plugins,
        getUptime,
      },
      config: {
        plugins: this.plugins,
        config: this.options.config,
        getRules,
        proxyConfigUpdater: this.options.proxyConfigUpdater,
      },
      configHistory: {
        plugins: this.plugins,
      },
      events: {
        logging,
      },
      metrics: {
        logging,
        metricsTracker,
        getUptime,
      },
      plugins: {
        plugins: this.plugins,
        config: this.options.config,
      },
      rules: {
        plugins: this.plugins,
        logging,
        config: this.options.config,
        getRules,
        setRules,
        ruleEngineUpdater: this.options.ruleEngineUpdater,
        getRuleStats: this.options.ruleStatsGetter,
      },
      ui: {},
    });

    registerHealthRoutes(this.app, services.health);
    registerMetricsRoutes(this.app, services.metrics);
    registerEventRoutes(this.app, services.events);
    registerPluginRoutes(this.app, {
      plugins: services.plugins,
      configHistory: services.configHistory,
    });
    registerRecipeRoutes(this.app, services.recipes);
    registerConfigRoutes(this.app, services.config);
    registerRulesRoutes(this.app, services.rules);
    registerUiRoutes(this.app, services.ui);
    registerSseRoutes(this.app, services.sse, {
      registerLongLivedConnection: (close) => this.lifecycleTracker.registerLongLivedConnection(close),
    });
  }

  async start(): Promise<void> {
    const port = this.options.port ?? 9090;
    const host = this.options.host ?? '0.0.0.0';

    await this.app.listen({ port, host });
    this.options.logger?.info({ port, host, protocol: this.protocol }, 'Admin API server started');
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

  private async stopWithTimeout(timeoutMs: number): Promise<void> {
    this.options.logger?.info('Admin API graceful shutdown initiated');
    this.lifecycleTracker.closeLongLivedConnections();

    const closeIdleConnections = () => {
      this.lifecycleTracker.closeIdleConnections(this.app.server);
    };

    const timer = setTimeout(() => {
      this.options.logger?.warn(
        { remaining: this.lifecycleTracker.remainingConnections },
        'Admin shutdown timeout reached, destroying remaining connections',
      );
      this.lifecycleTracker.destroyRemainingConnections(this.app.server);
    }, timeoutMs);
    timer.unref();

    const idleConnectionSweep = setInterval(closeIdleConnections, 100);
    idleConnectionSweep.unref();
    closeIdleConnections();

    try {
      await this.app.close();
      this.options.logger?.info('Admin API server stopped');
    } finally {
      clearInterval(idleConnectionSweep);
      clearTimeout(timer);
    }
  }
}
