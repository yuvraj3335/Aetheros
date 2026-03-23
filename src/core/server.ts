import http from 'node:http';
import pino, { type Logger } from 'pino';
import { createContext, extractTraceInfo } from './context.js';
import { PluginPipeline } from './pipeline.js';
import { ProxyManager, type ProxyOptions, stripHopByHopHeaders } from './proxy.js';
import { loadConfig } from '../config/loader.js';
import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import { validateConfig } from '../config/validator.js';
import { createLoggingPlugin, mergeLoggingConfig, shouldBufferRequestBody as shouldLoggingBufferRequestBody } from '../plugins/logging.plugin.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import { PluginRegistry } from '../plugins/registry.js';
import { RuleEngine } from '../rules/engine.js';

export interface ServerOptions {
  port?: number;
  host?: string;
  trustProxy?: boolean;
  bufferRequestBody?: boolean;
  proxy: ProxyOptions;
  logger?: Logger;
  registry?: PluginRegistry;
  rules?: RuleConfig[];
}

const BUILTIN_PLUGIN_FACTORIES = {
  logging: () => createLoggingPlugin(),
} as const;

function configureRegistryFromConfig(config: PlugCoreConfig, registry: PluginRegistry): void {
  for (const [pluginName, pluginEntry] of Object.entries(config.plugins)) {
    if (!pluginEntry) {
      continue;
    }

    if (!registry.get(pluginName)) {
      const factory = BUILTIN_PLUGIN_FACTORIES[pluginName as keyof typeof BUILTIN_PLUGIN_FACTORIES];
      if (!factory) {
        throw new Error(`Plugin "${pluginName}" is configured but no implementation is registered`);
      }

      registry.register(factory());
    }

    registry.setPriority(pluginName, pluginEntry.priority);
    if (pluginEntry.enabled) {
      registry.enable(pluginName);
    } else {
      registry.disable(pluginName);
    }
  }
}

function mergeRequestPluginConfig(pluginName: string, baseConfig: PluginConfig, override: PluginConfig | null | undefined): PluginConfig {
  if (!override) {
    return { ...baseConfig };
  }

  if (pluginName === 'logging') {
    return mergeLoggingConfig(baseConfig, override);
  }

  return { ...baseConfig, ...override };
}

export class PlugCoreServer {
  private readonly server: http.Server;
  private readonly proxyManager: ProxyManager;
  private readonly pipeline: PluginPipeline;
  private readonly registry: PluginRegistry;
  private readonly logger: Logger;
  private readonly options: ServerOptions;
  private config?: PlugCoreConfig;
  private ruleEngine: RuleEngine | null;
  private currentRules: RuleConfig[];
  private readonly activeConnections = new Set<import('node:net').Socket>();
  private shuttingDown = false;

  constructor(options: ServerOptions) {
    this.options = options;
    this.logger = options.logger ?? pino({ level: 'info' });
    this.proxyManager = new ProxyManager(options.proxy);
    this.pipeline = new PluginPipeline();
    this.registry = options.registry ?? new PluginRegistry();
    this.currentRules = [...(options.rules ?? [])];
    this.ruleEngine = this.currentRules.length > 0 ? new RuleEngine(this.currentRules) : null;

    this.server = http.createServer((req, res) => {
      if (this.shuttingDown) {
        res.writeHead(503, { 'content-type': 'application/json', connection: 'close' });
        res.end(JSON.stringify({ error: 'Service Unavailable', message: 'Server is shutting down' }));
        return;
      }

      void this.handleRequest(req, res);
    });

    this.server.on('connection', (socket) => {
      this.activeConnections.add(socket);
      socket.on('close', () => this.activeConnections.delete(socket));
    });
  }

  getRegistry(): PluginRegistry {
    return this.registry;
  }

  getConfig(): PlugCoreConfig | undefined {
    return this.config;
  }

  getRules(): RuleConfig[] {
    return [...this.currentRules];
  }

  updateRules(rules: RuleConfig[]): void {
    this.currentRules = [...rules];
    this.ruleEngine = rules.length > 0 ? new RuleEngine(rules) : null;

    if (this.config) {
      this.config.rules = [...rules];
    }

    this.logger.info({ ruleCount: rules.length }, 'Rule engine updated via admin API');
  }

  updateProxyOptions(proxyOptions: Partial<ProxyOptions>): void {
    this.options.proxy = { ...this.options.proxy, ...proxyOptions };
    this.proxyManager.updateOptions(proxyOptions);

    if (this.config) {
      this.config.proxy = { ...this.config.proxy, ...proxyOptions };
    }

    this.logger.info({ proxyOptions }, 'Proxy configuration updated via admin API');
  }

  private getLoggingBaseConfig(): PluginConfig {
    if (this.registry.get('logging')) {
      return this.registry.getConfig('logging');
    }

    const config = this.config?.plugins.logging?.config;
    return config && typeof config === 'object' ? { ...config } : {};
  }

  private resolveEffectiveTraceHeaderPriority(
    override: PluginConfig | null | undefined,
  ): string[] | undefined {
    const effectiveConfig = mergeRequestPluginConfig(
      'logging',
      this.getLoggingBaseConfig(),
      override,
    ) as Record<string, unknown>;

    const trace = effectiveConfig.trace as { headerPriority?: string[] } | undefined;
    return Array.isArray(trace?.headerPriority) ? [...trace.headerPriority] : undefined;
  }

  private refreshRequestTraceContext(
    ctx: import('./context.js').PlugContext,
    traceHeaderPriority: string[] | undefined,
  ): void {
    if (traceHeaderPriority === undefined) {
      return;
    }

    const trace = extractTraceInfo(ctx.request.headers, traceHeaderPriority);
    const correlationId = trace.correlationId ?? ctx.request.id;

    ctx.request.correlationId = correlationId;
    ctx.request.traceId = trace.traceId ?? undefined;
    ctx.request.spanId = trace.spanId ?? undefined;
    ctx.logger = this.logger.child({ requestId: ctx.request.id, correlationId });
  }

  private seedRequestPluginConfig(
    ctx: import('./context.js').PlugContext,
    plugins: Plugin[],
    overrides = new Map<string, PluginConfig | null>(),
  ): void {
    for (const plugin of plugins) {
      const pluginName = plugin.metadata.name;
      const baseConfig = this.registry.getConfig(pluginName);
      const override = overrides.get(pluginName);
      const effectiveConfig = mergeRequestPluginConfig(pluginName, baseConfig, override);

      if (Object.keys(effectiveConfig).length > 0) {
        ctx.state.set(`_pluginConfig.${pluginName}`, effectiveConfig);
      }
    }
  }

  static fromConfig(configPath?: string, overrides: Partial<ServerOptions> = {}): PlugCoreServer {
    const config = loadConfig(configPath);
    const result = validateConfig(config);

    if (!result.valid) {
      const messages = result.errors.map((error) => `  ${error.path}: ${error.message}`).join('\n');
      throw new Error(`Invalid configuration:\n${messages}`);
    }

    const logger = overrides.logger ?? pino({ level: 'info' });
    const registry = overrides.registry ?? new PluginRegistry();
    configureRegistryFromConfig(config, registry);

    const server = new PlugCoreServer({
      port: overrides.port ?? config.server.port,
      host: overrides.host ?? config.server.host,
      trustProxy: config.server.trustProxy,
      bufferRequestBody: config.server.bufferRequestBody,
      proxy: {
        target: config.proxy.target,
        timeout: config.proxy.timeout,
        changeOrigin: config.proxy.changeOrigin,
        xfwd: config.proxy.xfwd,
      },
      logger,
      registry,
      rules: config.rules,
    });

    server.config = config;
    return server;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let ctx: import('./context.js').PlugContext;
    try {
      const traceHeaderPriority = this.resolveEffectiveTraceHeaderPriority(undefined);

      ctx = createContext(req, res, {
        logger: this.logger,
        trustProxy: this.options.trustProxy,
        correlationHeaders: traceHeaderPriority,
      });
    } catch (err) {
      this.logger.error({ err, url: req.url, method: req.method }, 'Failed to create request context');
      if (!res.headersSent) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Request', message: 'Malformed request' }));
      }
      return;
    }

    const allPlugins = this.registry.getEnabled();
    let plugins = allPlugins;
    const pluginConfigOverrides = new Map<string, PluginConfig | null>();

    try {
      if (this.ruleEngine) {
        const evalResults = this.ruleEngine.evaluate(
          {
            path: ctx.request.path,
            method: ctx.request.method,
            headers: ctx.request.headers as Record<string, string | string[] | undefined>,
            clientIp: ctx.request.clientIp,
          },
          allPlugins,
        );

        plugins = evalResults.map((result) => result.plugin);
        for (const result of evalResults) {
          pluginConfigOverrides.set(result.plugin.metadata.name, result.config);
        }
      }
    } catch (err) {
      this.logger.error({ err, requestId: ctx.request.id }, 'Rule engine error, using default plugin chain');
      plugins = allPlugins;
    }

    this.refreshRequestTraceContext(
      ctx,
      this.resolveEffectiveTraceHeaderPriority(pluginConfigOverrides.get('logging')),
    );
    this.seedRequestPluginConfig(ctx, plugins, pluginConfigOverrides);

    try {
      if (this.shouldBufferRequestBody(plugins, pluginConfigOverrides)) {
        ctx.request.body = await this.readRequestBody(req);
      }
    } catch (err) {
      this.logger.error({ err, requestId: ctx.request.id }, 'Failed to buffer request body');
      if (!res.headersSent && !res.writableEnded && !res.destroyed) {
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ error: 'Bad Request', message: 'Unable to read request body' }));
      }
      return;
    }

    try {
      await this.pipeline.runOnRequest(ctx, plugins);

      if (!ctx.skipProxy && !ctx.response.sent) {
        await this.proxyManager.forward(ctx);
      }

      await this.pipeline.runOnResponse(ctx, plugins);
      ctx.timing.totalDuration = Number(process.hrtime.bigint() - ctx.request.startTime) / 1e6;

      if (!ctx.raw.res.headersSent) {
        this.sendResponse(ctx);
      }
    } catch (err) {
      ctx.error = err as Error;
      ctx.timing.totalDuration = Number(process.hrtime.bigint() - ctx.request.startTime) / 1e6;

      try {
        await this.pipeline.runOnError(ctx, err as Error, plugins);
      } catch (hookErr) {
        this.logger.error({ err: hookErr, requestId: ctx.request.id }, 'Error in onError hooks');
      }

      this.logger.error(
        { err, requestId: ctx.request.id, method: ctx.request.method, path: ctx.request.path, duration: ctx.timing.totalDuration },
        'Request failed',
      );

      if (!res.headersSent) {
        const errorHeaders = stripHopByHopHeaders({ ...ctx.response.headers });
        errorHeaders['content-type'] = 'application/json';
        errorHeaders['x-request-id'] = ctx.request.id;

        res.writeHead(502, errorHeaders);
        res.end(JSON.stringify({ error: 'Bad Gateway', message: 'Upstream connection failed' }));
      }
    }
  }

  private sendResponse(ctx: import('./context.js').PlugContext): void {
    const { res } = ctx.raw;
    if (res.headersSent) {
      return;
    }

    const headers = stripHopByHopHeaders({ ...ctx.response.headers });
    headers['x-request-id'] = ctx.request.id;
    delete headers['content-length'];

    res.writeHead(ctx.response.statusCode, headers);
    if (ctx.response.body) {
      res.end(ctx.response.body);
    } else {
      res.end();
    }

    ctx.response.sent = true;
  }

  private shouldBufferRequestBody(
    plugins: Plugin[],
    overrides: Map<string, PluginConfig | null>,
  ): boolean {
    if (this.options.bufferRequestBody) {
      return true;
    }

    for (const plugin of plugins) {
      if (plugin.metadata.name !== 'logging') {
        continue;
      }

      const baseConfig = this.registry.getConfig(plugin.metadata.name);
      const override = overrides.get(plugin.metadata.name);
      const effectiveConfig = mergeRequestPluginConfig(plugin.metadata.name, baseConfig, override);

      if (shouldLoggingBufferRequestBody(effectiveConfig)) {
        return true;
      }
    }

    return false;
  }

  private readRequestBody(req: http.IncomingMessage): Promise<Buffer | null> {
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];

      req.on('data', (chunk: Buffer | string) => {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
      });
      req.on('end', () => {
        resolve(chunks.length > 0 ? Buffer.concat(chunks) : null);
      });
      req.on('error', reject);
      req.on('close', () => {
        if (!req.complete) {
          reject(new Error('Request aborted while buffering body'));
        }
      });
    });
  }

  async start(): Promise<void> {
    const port = this.options.port ?? 3000;
    const host = this.options.host ?? '0.0.0.0';

    try {
      if (this.config) {
        for (const [pluginName, pluginEntry] of Object.entries(this.config.plugins)) {
          if (!pluginEntry) {
            continue;
          }

          await this.registry.updateConfig(pluginName, { ...pluginEntry.config });
        }
      }

      await this.registry.initializeAll();

      await new Promise<void>((resolve, reject) => {
        const onError = (error: Error) => {
          this.server.off('listening', onListening);
          reject(error);
        };
        const onListening = () => {
          this.server.off('error', onError);
          this.logger.info({ port, host }, 'PlugCore server started');
          resolve();
        };

        this.server.once('error', onError);
        this.server.once('listening', onListening);
        this.server.listen(port, host);
      });
    } catch (error) {
      await this.cleanupFailedStartup();
      throw error;
    }
  }

  async stop(timeoutMs = 30000): Promise<void> {
    this.shuttingDown = true;
    this.logger.info('Graceful shutdown initiated');

    await new Promise<void>((resolve) => {
      const timer = setTimeout(() => {
        this.logger.warn(
          { remaining: this.activeConnections.size },
          'Shutdown timeout reached, destroying remaining connections',
        );
        for (const socket of this.activeConnections) {
          socket.destroy();
        }
      }, timeoutMs);
      timer.unref();

      this.server.close(() => {
        clearTimeout(timer);
        resolve();
      });
    });

    const destroyErrors = await this.registry.destroyAll();
    for (const { plugin, error } of destroyErrors) {
      this.logger.error({ err: error, plugin }, 'Error destroying plugin');
    }

    this.proxyManager.close();
    this.logger.info('Server stopped');
  }

  get address(): { port: number; host: string } | null {
    const addr = this.server.address();
    if (addr && typeof addr === 'object') {
      return { port: addr.port, host: addr.address };
    }
    return null;
  }

  private async cleanupFailedStartup(): Promise<void> {
    const destroyErrors = await this.registry.destroyAll();
    for (const { plugin, error } of destroyErrors) {
      this.logger.error({ err: error, plugin }, 'Error destroying plugin during failed startup cleanup');
    }

    this.shuttingDown = false;
  }
}
