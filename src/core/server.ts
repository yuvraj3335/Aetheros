import http from 'node:http';
import pino, { type Logger } from 'pino';
import {
  readRequestBody,
  RequestBodyTooLargeError,
  resolveProxyResponsePlan,
  resolveRequestBodyBufferPlan,
} from './body-handling.js';
import { createContext, extractTraceInfo } from './context.js';
import { PluginPipeline } from './pipeline.js';
import {
  getLoggingBaseConfig,
  LoggingPolicyResolutionCache,
  mergeRequestPluginConfig,
  resolveEffectiveTraceHeaderPriority,
  resolveMaxRequestBodyBytes,
} from './policy-resolution.js';
import {
  PROXY_UPSTREAM_REACHABILITY_STATE_KEY,
  ProxyManager,
  parseContentLength,
  type ProxyOptions,
  stripHopByHopHeaders,
} from './proxy.js';
import {
  RequestMetricsCollector,
  type RequestErrorCategory,
  type RequestHookObservation,
} from './request-metrics.js';
import { RuntimeMetricsCollector, type RuntimeMetricsRecorder } from '../telemetry/runtime-metrics.js';
import { loadConfig } from '../config/loader.js';
import { DEFAULT_MAX_RULES } from '../config/schema.js';
import type { AetherosConfig, RuleConfig } from '../config/schema.js';
import { validateConfig, validateRules } from '../config/validator.js';
import { createLoggingPlugin } from '../plugins/logging.plugin.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import { PluginRegistry } from '../plugins/registry.js';
import { RuleEngine, type RuleMatchStats } from '../rules/engine.js';

export interface ServerOptions {
  port?: number;
  host?: string;
  trustProxy?: boolean;
  bufferRequestBody?: boolean;
  maxRequestBodyBytes?: number;
  maxRules?: number;
  proxy: ProxyOptions;
  logger?: Logger;
  registry?: PluginRegistry;
  rules?: RuleConfig[];
  runtimeMetrics?: RuntimeMetricsRecorder | null;
}

export interface RuleRuntimeSnapshot {
  rules: RuleConfig[];
  stats: RuleMatchStats[];
}

interface RuleRuntimeState {
  rules: RuleConfig[];
  engine: RuleEngine | null;
}

const BUILTIN_PLUGIN_FACTORIES = {
  logging: () => createLoggingPlugin(),
} as const;

function configureRegistryFromConfig(config: AetherosConfig, registry: PluginRegistry): void {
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
    registry.primeConfig(pluginName, { ...pluginEntry.config });
    if (pluginEntry.enabled) {
      registry.enable(pluginName);
    } else {
      registry.disable(pluginName);
    }
  }
}

export class AetherosServer {
  private readonly server: http.Server;
  private readonly proxyManager: ProxyManager;
  private readonly pipeline: PluginPipeline;
  private readonly requestMetrics = new RequestMetricsCollector();
  private readonly runtimeMetrics: RuntimeMetricsRecorder;
  private readonly registry: PluginRegistry;
  private readonly loggingPolicyCache = new LoggingPolicyResolutionCache();
  private readonly logger: Logger;
  private readonly options: ServerOptions;
  private config?: AetherosConfig;
  private ruleState: RuleRuntimeState;
  private upstreamReachable: boolean | null = null;
  private readonly activeConnections = new Set<import('node:net').Socket>();
  private shuttingDown = false;

  constructor(options: ServerOptions) {
    this.options = options;
    this.logger = options.logger ?? pino({ level: 'info' });
    this.runtimeMetrics = options.runtimeMetrics ?? new RuntimeMetricsCollector();
    this.proxyManager = new ProxyManager(options.proxy);
    this.pipeline = new PluginPipeline();
    this.registry = options.registry ?? new PluginRegistry();
    const initialRules = [...(options.rules ?? [])];
    this.assertValidRules(initialRules);
    this.ruleState = this.createRuleState(initialRules);

    this.server = http.createServer((req, res) => {
      if (this.shuttingDown) {
        res.writeHead(503, { 'content-type': 'application/json', connection: 'close' });
        res.end(JSON.stringify({ error: 'Service Unavailable', message: 'Server is shutting down' }));
        return;
      }

      this.handleRequest(req, res).catch((error) => {
        this.handleUnhandledRequestError(req, res, error);
      });
    });

    this.server.on('connection', (socket) => {
      this.activeConnections.add(socket);
      socket.on('close', () => this.activeConnections.delete(socket));
    });
  }

  getRegistry(): PluginRegistry {
    return this.registry;
  }

  getConfig(): AetherosConfig | undefined {
    return this.config;
  }

  getRules(): RuleConfig[] {
    return [...this.ruleState.rules];
  }

  getRuleEngine(): RuleEngine | null {
    return this.ruleState.engine;
  }

  getRuleSnapshot(): RuleRuntimeSnapshot {
    const { rules, engine } = this.ruleState;

    return {
      rules: [...rules],
      stats: engine?.getStats() ?? [],
    };
  }

  updateRules(rules: RuleConfig[]): void {
    this.assertValidRules(rules);
    const previousStats = this.ruleState.engine?.exportStats();
    this.ruleState = this.createRuleState(rules, previousStats);
    this.loggingPolicyCache.clear();

    if (this.config) {
      this.config.rules = [...this.ruleState.rules];
    }

    this.logger.info({ ruleCount: this.ruleState.rules.length }, 'Rule engine updated via admin API');
  }

  getMaxRules(): number {
    return this.options.maxRules ?? this.config?.server.maxRules ?? DEFAULT_MAX_RULES;
  }

  getUpstreamReachability(): boolean | null {
    return this.upstreamReachable;
  }

  getRequestMetricsCollector(): RequestMetricsCollector {
    return this.requestMetrics;
  }

  getRuntimeMetricsCollector(): RuntimeMetricsRecorder {
    return this.runtimeMetrics;
  }

  updateProxyOptions(proxyOptions: Partial<ProxyOptions>): void {
    this.options.proxy = { ...this.options.proxy, ...proxyOptions };
    this.proxyManager.updateOptions(proxyOptions);

    if (proxyOptions.target !== undefined) {
      this.upstreamReachable = null;
    }

    if (this.config) {
      this.config.proxy = { ...this.config.proxy, ...proxyOptions };
    }

    this.logger.info({ proxyOptions }, 'Proxy configuration updated via admin API');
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

  private updateUpstreamReachabilityFromContext(
    ctx: import('./context.js').PlugContext,
  ): void {
    const reachable = ctx.state.get(PROXY_UPSTREAM_REACHABILITY_STATE_KEY);
    if (typeof reachable === 'boolean') {
      this.upstreamReachable = reachable;
    }
  }

  static fromConfig(configPath?: string, overrides: Partial<ServerOptions> = {}): AetherosServer {
    const runtimeMetrics = overrides.runtimeMetrics ?? new RuntimeMetricsCollector();
    return AetherosServer.fromConfigObject(loadConfig(configPath, { metrics: runtimeMetrics }), {
      ...overrides,
      runtimeMetrics,
    });
  }

  static fromConfigObject(config: AetherosConfig, overrides: Partial<ServerOptions> = {}): AetherosServer {
    const runtimeMetrics = overrides.runtimeMetrics ?? new RuntimeMetricsCollector();
    const result = validateConfig(config);
    if (!result.valid) {
      runtimeMetrics.recordValidationErrors('bootstrap', result.errors.length);
    }

    if (!result.valid) {
      const messages = result.errors.map((error) => `  ${error.path}: ${error.message}`).join('\n');
      throw new Error(`Invalid configuration:\n${messages}`);
    }

    const logger = overrides.logger ?? pino({ level: 'info' });
    const registry = overrides.registry ?? new PluginRegistry();
    configureRegistryFromConfig(config, registry);

    const server = new AetherosServer({
      port: overrides.port ?? config.server.port,
      host: overrides.host ?? config.server.host,
      trustProxy: overrides.trustProxy ?? config.server.trustProxy,
      bufferRequestBody: overrides.bufferRequestBody ?? config.server.bufferRequestBody,
      maxRequestBodyBytes: overrides.maxRequestBodyBytes ?? config.server.maxRequestBodyBytes,
      maxRules: overrides.maxRules ?? config.server.maxRules,
      proxy: {
        target: overrides.proxy?.target ?? config.proxy.target,
        timeout: overrides.proxy?.timeout ?? config.proxy.timeout,
        changeOrigin: overrides.proxy?.changeOrigin ?? config.proxy.changeOrigin,
        xfwd: overrides.proxy?.xfwd ?? config.proxy.xfwd,
        allowInternalTargets: overrides.proxy?.allowInternalTargets ?? config.proxy.allowInternalTargets ?? false,
      },
      logger,
      registry,
      rules: overrides.rules ?? config.rules,
      runtimeMetrics,
    });

    server.config = config;
    return server;
  }

  private async handleRequest(req: http.IncomingMessage, res: http.ServerResponse): Promise<void> {
    let ctx: import('./context.js').PlugContext;
    try {
      const traceHeaderPriority = resolveEffectiveTraceHeaderPriority(undefined, {
        registry: this.registry,
        config: this.config,
      });

      ctx = createContext(req, res, {
        logger: this.logger,
        trustProxy: this.options.trustProxy,
        correlationHeaders: traceHeaderPriority,
      });
    } catch (err) {
      this.logger.error({ err, url: req.url, method: req.method }, 'Failed to create request context');
      if (!res.headersSent) {
        const payload = JSON.stringify({ error: 'Bad Request', message: 'Malformed request' });
        res.writeHead(400, { 'content-type': 'application/json' });
        res.end(payload);
        this.recordRawRequestMetrics(req, {
          statusCode: 400,
          responseBytes: Buffer.byteLength(payload),
          errorCategory: 'request',
        });
      }
      return;
    }

    ctx.timing.requestBytes = this.resolveRequestBytes(ctx);

    const allPlugins = this.registry.getEnabled();
    let plugins = allPlugins;
    const pluginConfigOverrides = new Map<string, PluginConfig | null>();
    const pluginRuleSelections = new Map<string, RuleConfig | undefined>();
    const ruleEngine = this.ruleState.engine;

    try {
      if (ruleEngine) {
        const startedAt = process.hrtime.bigint();
        let evalResults: ReturnType<RuleEngine['evaluate']>;
        try {
          evalResults = ruleEngine.evaluate(
            {
              path: ctx.request.path,
              method: ctx.request.method,
              headers: ctx.request.headers as Record<string, string | string[] | undefined>,
              clientIp: ctx.request.clientIp,
            },
            allPlugins,
          );
        } finally {
          this.runtimeMetrics.recordRuleEvaluation(Number(process.hrtime.bigint() - startedAt) / 1e6);
        }

        plugins = evalResults.map((result) => result.plugin);
        for (const result of evalResults) {
          pluginConfigOverrides.set(result.plugin.metadata.name, result.config);
          pluginRuleSelections.set(result.plugin.metadata.name, result.rule);
        }
      }
    } catch (err) {
      this.logger.error({ err, requestId: ctx.request.id }, 'Rule engine error, using default plugin chain');
      plugins = allPlugins;
    }

    this.refreshRequestTraceContext(
      ctx,
      resolveEffectiveTraceHeaderPriority(pluginConfigOverrides.get('logging'), {
        registry: this.registry,
        config: this.config,
      }),
    );
    this.seedRequestPluginConfig(ctx, plugins, pluginConfigOverrides);
    for (const [pluginName, rule] of pluginRuleSelections.entries()) {
      if (rule) {
        ctx.state.set(`_pluginRule.${pluginName}`, rule);
      }
    }

    try {
      const requestBodyBufferPlan = resolveRequestBodyBufferPlan(ctx, plugins, pluginConfigOverrides, {
        registry: this.registry,
        config: this.config,
        runtimeMetrics: this.runtimeMetrics,
        policyCache: this.loggingPolicyCache,
        bufferRequestBody: this.options.bufferRequestBody,
        maxRequestBodyBytes: this.options.maxRequestBodyBytes,
      });
      if (requestBodyBufferPlan.omittedReason) {
        ctx.state.set('_logging.requestBodyOmitted', requestBodyBufferPlan.omittedReason);
      }

      if (requestBodyBufferPlan.shouldBuffer) {
        ctx.request.body = await readRequestBody(req, resolveMaxRequestBodyBytes(this.options.maxRequestBodyBytes));
        ctx.timing.requestBytes = this.resolveRequestBytes(ctx);
      }
    } catch (err) {
      this.logger.error({ err, requestId: ctx.request.id }, 'Failed to buffer request body');
      if (!res.headersSent && !res.writableEnded && !res.destroyed) {
        const statusCode = err instanceof RequestBodyTooLargeError ? err.statusCode : 400;
        const payload = JSON.stringify({
          error: statusCode === 413 ? 'Payload Too Large' : 'Bad Request',
          message: err instanceof RequestBodyTooLargeError ? err.message : 'Unable to read request body',
        });
        res.writeHead(statusCode, { 'content-type': 'application/json' });
        res.end(payload);
        ctx.response.statusCode = statusCode;
        ctx.timing.responseBytes = Buffer.byteLength(payload);
        ctx.timing.totalDuration = Number(process.hrtime.bigint() - ctx.request.startTime) / 1e6;
        this.recordRequestMetrics(ctx, 'request');
      }
      return;
    }

    try {
      await this.pipeline.runOnRequest(ctx, plugins);

      if (!ctx.skipProxy && !ctx.response.sent) {
        await this.proxyManager.forward(ctx, resolveProxyResponsePlan(ctx, plugins, {
          registry: this.registry,
          config: this.config,
          runtimeMetrics: this.runtimeMetrics,
          policyCache: this.loggingPolicyCache,
        }));
        this.updateUpstreamReachabilityFromContext(ctx);
      }

      await this.pipeline.runOnResponse(ctx, plugins);
      ctx.timing.totalDuration = Number(process.hrtime.bigint() - ctx.request.startTime) / 1e6;

      if (!ctx.raw.res.headersSent) {
        this.sendResponse(ctx);
      }

      this.recordRequestMetrics(ctx);
    } catch (err) {
      this.updateUpstreamReachabilityFromContext(ctx);
      ctx.error = err as Error;

      // If the proxy never responded, the context still carries the default 200.
      // Correct it to 502 so error hooks (and log events) see the real status.
      if (Object.keys(ctx.response.headers).length === 0 && !ctx.response.sent) {
        ctx.response.statusCode = 502;
      }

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
        const hasCustomErrorResponse = ctx.response.body !== null || ctx.response.statusCode !== 502;
        if (hasCustomErrorResponse) {
          this.sendResponse(ctx);
          this.recordRequestMetrics(ctx, 'upstream');
          return;
        }

        const errorHeaders = stripHopByHopHeaders({ ...ctx.response.headers });
        // Remove body-framing headers that belonged to the proxied response —
        // the error body has its own size and is not compressed.
        delete errorHeaders['content-length'];
        delete errorHeaders['content-encoding'];
        errorHeaders['content-type'] = 'application/json';
        errorHeaders['x-request-id'] = ctx.request.id;

        const payload = JSON.stringify({ error: 'Bad Gateway', message: 'Upstream connection failed' });
        res.writeHead(502, errorHeaders);
        res.end(payload);
        ctx.timing.responseBytes = Buffer.byteLength(payload);
      }

      this.recordRequestMetrics(ctx, 'upstream');
    }
  }

  private sendResponse(ctx: import('./context.js').PlugContext): void {
    const { res } = ctx.raw;
    if (res.headersSent) {
      return;
    }

    const headers = stripHopByHopHeaders({ ...ctx.response.headers });
    headers['x-request-id'] = ctx.request.id;
    if (ctx.response.body) {
      headers['content-length'] = String(ctx.response.body.length);
    } else {
      delete headers['content-length'];
    }

    res.writeHead(ctx.response.statusCode, headers);
    if (ctx.response.body) {
      ctx.timing.responseBytes = ctx.response.body.length;
      res.end(ctx.response.body);
    } else {
      ctx.timing.responseBytes = 0;
      res.end();
    }

    ctx.response.sent = true;
  }

  private handleUnhandledRequestError(
    req: http.IncomingMessage,
    res: http.ServerResponse,
    error: unknown,
  ): void {
    this.logger.error({ err: error, method: req.method, url: req.url }, 'Unhandled request processing error');

    if (!res.headersSent && !res.writableEnded && !res.destroyed) {
      const headers: Record<string, string> = {
        'content-type': 'application/json',
      };
      const incomingRequestId = req.headers['x-request-id'];
      const requestId = Array.isArray(incomingRequestId) ? incomingRequestId[0] : incomingRequestId;
      if (typeof requestId === 'string' && requestId.trim().length > 0) {
        headers['x-request-id'] = requestId;
      }

      res.writeHead(500, headers);
      const payload = JSON.stringify({ error: 'Internal Server Error', message: 'Request processing failed' });
      res.end(payload);
      this.recordRawRequestMetrics(req, {
        statusCode: 500,
        responseBytes: Buffer.byteLength(payload),
        errorCategory: 'internal',
      });
      return;
    }

    if (!res.writableEnded && !res.destroyed) {
      res.destroy(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private resolveRequestBytes(ctx: import('./context.js').PlugContext): number {
    if (ctx.request.body !== null) {
      return ctx.request.body.length;
    }

    return parseContentLength(ctx.request.headers['content-length']) ?? 0;
  }

  private resolveResponseBytes(ctx: import('./context.js').PlugContext): number {
    if (ctx.timing.responseBytes > 0) {
      return ctx.timing.responseBytes;
    }

    if (ctx.response.body !== null) {
      return ctx.response.body.length;
    }

    const rawContentLength = typeof ctx.raw.res.getHeader === 'function'
      ? ctx.raw.res.getHeader('content-length')
      : undefined;
    if (typeof rawContentLength === 'string' || Array.isArray(rawContentLength)) {
      return parseContentLength(rawContentLength) ?? 0;
    }

    return parseContentLength(ctx.response.headers['content-length']) ?? 0;
  }

  private buildHookObservations(
    ctx: import('./context.js').PlugContext,
  ): RequestHookObservation[] {
    return Array.from(ctx.timing.pluginDurations.entries())
      .map(([key, durationMs]) => {
        const [plugin, hook] = key.split(':') as [string, RequestHookObservation['hook']];
        return {
          plugin,
          hook,
          durationMs,
          failed: ctx.timing.pluginErrors.has(key),
        };
      })
      .sort((left, right) => (
        left.plugin.localeCompare(right.plugin)
        || left.hook.localeCompare(right.hook)
      ));
  }

  private resolveErrorCategory(
    ctx: import('./context.js').PlugContext,
    explicitCategory?: RequestErrorCategory | null,
  ): RequestErrorCategory | null {
    if (explicitCategory) {
      return explicitCategory;
    }

    if (ctx.response.statusCode >= 500) {
      return 'http-5xx';
    }

    if (ctx.response.statusCode >= 400) {
      return 'http-4xx';
    }

    return ctx.timing.pluginErrors.size > 0 ? 'plugin' : null;
  }

  private recordRequestMetrics(
    ctx: import('./context.js').PlugContext,
    explicitCategory?: RequestErrorCategory | null,
  ): void {
    const statusCode = ctx.raw.res.statusCode || ctx.response.statusCode;

    this.requestMetrics.record({
      timestamp: Date.now(),
      method: ctx.request.method,
      statusCode,
      durationMs: ctx.timing.totalDuration,
      requestBytes: ctx.timing.requestBytes,
      responseBytes: this.resolveResponseBytes(ctx),
      errorCategory: this.resolveErrorCategory(ctx, explicitCategory),
      hookDurations: this.buildHookObservations(ctx),
    });
  }

  private recordRawRequestMetrics(
    req: http.IncomingMessage,
    options: {
      statusCode: number;
      responseBytes: number;
      errorCategory: RequestErrorCategory;
    },
  ): void {
    this.requestMetrics.record({
      timestamp: Date.now(),
      method: (req.method ?? 'GET').toUpperCase(),
      statusCode: options.statusCode,
      durationMs: 0,
      requestBytes: parseContentLength(req.headers['content-length']) ?? 0,
      responseBytes: options.responseBytes,
      errorCategory: options.errorCategory,
      hookDurations: [],
    });
  }

  private assertValidRules(rules: RuleConfig[]): void {
    const validation = validateRules(rules, getLoggingBaseConfig({
      registry: this.registry,
      config: this.config,
      runtimeMetrics: this.runtimeMetrics,
    }), {
      maxRules: this.getMaxRules(),
    });
    if (!validation.valid) {
      this.runtimeMetrics.recordValidationErrors('rules', validation.errors.length);
    }
    if (validation.valid) {
      return;
    }

    const messages = validation.errors.map((error) => `  ${error.path}: ${error.message}`).join('\n');
    throw new Error(`Invalid rules:\n${messages}`);
  }

  private createRuleState(
    rules: RuleConfig[],
    previousStats?: ReturnType<RuleEngine['exportStats']>,
  ): RuleRuntimeState {
    const nextRules = [...rules];

    return {
      rules: nextRules,
      engine: nextRules.length > 0 ? new RuleEngine(nextRules, previousStats) : null,
    };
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
          this.logger.info({ port, host }, 'Aetheros server started');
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
      const closeIdleConnections = () => {
        this.server.closeIdleConnections?.();
      };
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
      const idleConnectionSweep = setInterval(closeIdleConnections, 100);
      idleConnectionSweep.unref();
      closeIdleConnections();

      this.server.close(() => {
        clearInterval(idleConnectionSweep);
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
