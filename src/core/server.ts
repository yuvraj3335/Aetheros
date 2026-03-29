import http from 'node:http';
import pino, { type Logger } from 'pino';
import { createContext, extractTraceInfo } from './context.js';
import { PluginPipeline } from './pipeline.js';
import { ProxyManager, type ProxyOptions, stripHopByHopHeaders } from './proxy.js';
import { loadConfig } from '../config/loader.js';
import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import { validateConfig, validateRules } from '../config/validator.js';
import {
  createLoggingPlugin,
  mergeLoggingConfig,
  normalizeConfig,
  type LoggingConfig,
} from '../plugins/logging.plugin.js';
import { getLoggingBaseConfig as getSharedLoggingBaseConfig } from '../plugins/logging/base-config.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import { PluginRegistry } from '../plugins/registry.js';
import { RuleEngine } from '../rules/engine.js';

export interface ServerOptions {
  port?: number;
  host?: string;
  trustProxy?: boolean;
  bufferRequestBody?: boolean;
  maxRequestBodyBytes?: number;
  proxy: ProxyOptions;
  logger?: Logger;
  registry?: PluginRegistry;
  rules?: RuleConfig[];
}

const BUILTIN_PLUGIN_FACTORIES = {
  logging: () => createLoggingPlugin(),
} as const;

interface LoggingBodyCapturePolicy {
  maxSize: number;
  excludeContentTypes: string[];
}

interface LoggingRuntimePolicyShape {
  capture: {
    request: {
      enabled: boolean;
      body: boolean;
    };
    response: {
      enabled: boolean;
      body: boolean;
    };
    body: LoggingBodyCapturePolicy;
  };
  audit: {
    enabled: boolean;
    include: {
      request: boolean;
      response: boolean;
    };
    capture: {
      request: {
        enabled: boolean;
        body: boolean;
      };
      response: {
        enabled: boolean;
        body: boolean;
      };
      body: LoggingBodyCapturePolicy;
    };
  };
}

interface RequestBodyBufferPlan {
  shouldBuffer: boolean;
  omittedReason?: {
    kind: 'too-large';
    bytes: number;
    maxBytes: number;
    source?: 'buffer-limit' | 'capture-limit';
  };
}

interface ProxyResponsePlan {
  streamResponse: boolean;
  captureResponseBody: boolean;
  maxCaptureBytes?: number;
}

const DEFAULT_MAX_REQUEST_BODY_BYTES = 1024 * 1024;

class RequestBodyTooLargeError extends Error {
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
    registry.primeConfig(pluginName, { ...pluginEntry.config });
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
    this.assertValidRules(this.currentRules);
    this.ruleEngine = this.currentRules.length > 0 ? new RuleEngine(this.currentRules) : null;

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

  getConfig(): PlugCoreConfig | undefined {
    return this.config;
  }

  getRules(): RuleConfig[] {
    return [...this.currentRules];
  }

  getRuleEngine(): RuleEngine | null {
    return this.ruleEngine;
  }

  updateRules(rules: RuleConfig[]): void {
    this.assertValidRules(rules);
    const previousStats = this.ruleEngine?.exportStats();
    this.currentRules = [...rules];
    this.ruleEngine = rules.length > 0 ? new RuleEngine(rules, previousStats) : null;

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
    return getSharedLoggingBaseConfig(this.registry, this.config);
  }

  private applyAuditEnabledOverride(
    policy: LoggingRuntimePolicyShape,
    auditEnabledOverride: unknown,
  ): LoggingRuntimePolicyShape {
    if (typeof auditEnabledOverride !== 'boolean') {
      return policy;
    }

    return {
      ...policy,
      audit: {
        ...policy.audit,
        enabled: auditEnabledOverride,
      },
    };
  }

  private collectRequestBodyCapturePolicies(policy: LoggingRuntimePolicyShape): LoggingBodyCapturePolicy[] {
    const capturePolicies: LoggingBodyCapturePolicy[] = [];

    if (policy.capture.request.enabled && policy.capture.request.body) {
      capturePolicies.push(policy.capture.body);
    }

    if (policy.audit.enabled && policy.audit.include.request && policy.audit.capture.request.enabled && policy.audit.capture.request.body) {
      capturePolicies.push(policy.audit.capture.body);
    }

    return capturePolicies;
  }

  private collectResponseBodyCapturePolicies(policy: LoggingRuntimePolicyShape): LoggingBodyCapturePolicy[] {
    const capturePolicies: LoggingBodyCapturePolicy[] = [];

    if (policy.capture.response.enabled && policy.capture.response.body) {
      capturePolicies.push(policy.capture.body);
    }

    if (policy.audit.enabled && policy.audit.include.response && policy.audit.capture.response.enabled && policy.audit.capture.response.body) {
      capturePolicies.push(policy.audit.capture.body);
    }

    return capturePolicies;
  }

  private resolveMaxRequestBodyBytes(): number {
    const configuredLimit = this.options.maxRequestBodyBytes;
    return typeof configuredLimit === 'number' && Number.isInteger(configuredLimit) && configuredLimit > 0
      ? configuredLimit
      : DEFAULT_MAX_REQUEST_BODY_BYTES;
  }

  private shouldCaptureLoggingResponseBody(policy: LoggingRuntimePolicyShape): boolean {
    return (policy.capture.response.enabled && policy.capture.response.body)
      || (
        policy.audit.enabled
        && policy.audit.include.response
        && policy.audit.capture.response.enabled
        && policy.audit.capture.response.body
      );
  }

  private resolveResponseBodyCaptureLimit(policy: LoggingRuntimePolicyShape): number | undefined {
    const capturePolicies = this.collectResponseBodyCapturePolicies(policy);
    if (capturePolicies.length === 0) {
      return undefined;
    }

    return Math.max(...capturePolicies.map((capturePolicy) => capturePolicy.maxSize));
  }

  private resolveCachedLoggingPolicy(
    ctx: import('./context.js').PlugContext,
    plugins: Plugin[],
    overrides: Map<string, PluginConfig | null>,
  ): LoggingRuntimePolicyShape | null {
    if (!plugins.some((plugin) => plugin.metadata.name === 'logging')) {
      return null;
    }

    const cachedPolicy = ctx.state.get('_pluginPolicy.logging') as LoggingRuntimePolicyShape | undefined;
    if (cachedPolicy) {
      return cachedPolicy;
    }

    const effectiveConfig = (ctx.state.get('_pluginConfig.logging') as PluginConfig | undefined)
      ?? mergeRequestPluginConfig(
        'logging',
        this.getLoggingBaseConfig(),
        overrides.get('logging'),
      );
    const policy = normalizeConfig(effectiveConfig as LoggingConfig) as LoggingRuntimePolicyShape;
    ctx.state.set('_pluginPolicy.logging', policy);
    return policy;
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
    return Array.isArray(trace?.headerPriority) && trace.headerPriority.every((header) => typeof header === 'string')
      ? [...trace.headerPriority]
      : undefined;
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
    return PlugCoreServer.fromConfigObject(loadConfig(configPath), overrides);
  }

  static fromConfigObject(config: PlugCoreConfig, overrides: Partial<ServerOptions> = {}): PlugCoreServer {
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
      trustProxy: overrides.trustProxy ?? config.server.trustProxy,
      bufferRequestBody: overrides.bufferRequestBody ?? config.server.bufferRequestBody,
      maxRequestBodyBytes: overrides.maxRequestBodyBytes ?? config.server.maxRequestBodyBytes,
      proxy: {
        target: overrides.proxy?.target ?? config.proxy.target,
        timeout: overrides.proxy?.timeout ?? config.proxy.timeout,
        changeOrigin: overrides.proxy?.changeOrigin ?? config.proxy.changeOrigin,
        xfwd: overrides.proxy?.xfwd ?? config.proxy.xfwd,
      },
      logger,
      registry,
      rules: overrides.rules ?? config.rules,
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
    const pluginRuleSelections = new Map<string, RuleConfig | undefined>();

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
          pluginRuleSelections.set(result.plugin.metadata.name, result.rule);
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
    for (const [pluginName, rule] of pluginRuleSelections.entries()) {
      if (rule) {
        ctx.state.set(`_pluginRule.${pluginName}`, rule);
      }
    }

    try {
      const requestBodyBufferPlan = this.resolveRequestBodyBufferPlan(ctx, plugins, pluginConfigOverrides);
      if (requestBodyBufferPlan.omittedReason) {
        ctx.state.set('_logging.requestBodyOmitted', requestBodyBufferPlan.omittedReason);
      }

      if (requestBodyBufferPlan.shouldBuffer) {
        ctx.request.body = await this.readRequestBody(req, this.resolveMaxRequestBodyBytes());
      }
    } catch (err) {
      this.logger.error({ err, requestId: ctx.request.id }, 'Failed to buffer request body');
      if (!res.headersSent && !res.writableEnded && !res.destroyed) {
        const statusCode = err instanceof RequestBodyTooLargeError ? err.statusCode : 400;
        res.writeHead(statusCode, { 'content-type': 'application/json' });
        res.end(JSON.stringify({
          error: statusCode === 413 ? 'Payload Too Large' : 'Bad Request',
          message: err instanceof RequestBodyTooLargeError ? err.message : 'Unable to read request body',
        }));
      }
      return;
    }

    try {
      await this.pipeline.runOnRequest(ctx, plugins);

      if (!ctx.skipProxy && !ctx.response.sent) {
        await this.proxyManager.forward(ctx, this.resolveProxyResponsePlan(ctx, plugins));
      }

      await this.pipeline.runOnResponse(ctx, plugins);
      ctx.timing.totalDuration = Number(process.hrtime.bigint() - ctx.request.startTime) / 1e6;

      if (!ctx.raw.res.headersSent) {
        this.sendResponse(ctx);
      }
    } catch (err) {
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
        const errorHeaders = stripHopByHopHeaders({ ...ctx.response.headers });
        // Remove body-framing headers that belonged to the proxied response —
        // the error body has its own size and is not compressed.
        delete errorHeaders['content-length'];
        delete errorHeaders['content-encoding'];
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
    if (ctx.response.body) {
      headers['content-length'] = String(ctx.response.body.length);
    } else {
      delete headers['content-length'];
    }

    res.writeHead(ctx.response.statusCode, headers);
    if (ctx.response.body) {
      res.end(ctx.response.body);
    } else {
      res.end();
    }

    ctx.response.sent = true;
  }

  private resolveRequestBodyBufferPlan(
    ctx: import('./context.js').PlugContext,
    plugins: Plugin[],
    overrides: Map<string, PluginConfig | null>,
  ): RequestBodyBufferPlan {
    const maxRequestBodyBytes = this.resolveMaxRequestBodyBytes();
    const contentLength = parseContentLength(ctx.request.headers['content-length']);
    if (this.options.bufferRequestBody) {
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

    const policy = this.resolveCachedLoggingPolicy(ctx, plugins, overrides);
    if (!policy) {
      return { shouldBuffer: false };
    }
    const capturePolicies = this.collectRequestBodyCapturePolicies(policy);

    if (capturePolicies.length === 0) {
      return { shouldBuffer: false };
    }

    const contentType = getSingleHeaderValue(ctx.request.headers['content-type']);
    if (capturePolicies.every((capturePolicy) => contentTypeExcluded(contentType, capturePolicy))) {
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

  private resolveProxyResponsePlan(
    ctx: import('./context.js').PlugContext,
    plugins: Plugin[],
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

    const basePolicy = this.resolveCachedLoggingPolicy(ctx, plugins, new Map());
    if (!basePolicy) {
      return {
        streamResponse: true,
        captureResponseBody: false,
      };
    }
    const policy = this.applyAuditEnabledOverride(basePolicy, ctx.state.get('_logging.audit.enabled'));
    const captureResponseBody = this.shouldCaptureLoggingResponseBody(policy);

    return {
      streamResponse: true,
      captureResponseBody,
      maxCaptureBytes: captureResponseBody ? this.resolveResponseBodyCaptureLimit(policy) : undefined,
    };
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
      res.end(JSON.stringify({ error: 'Internal Server Error', message: 'Request processing failed' }));
      return;
    }

    if (!res.writableEnded && !res.destroyed) {
      res.destroy(error instanceof Error ? error : new Error(String(error)));
    }
  }

  private readRequestBody(req: http.IncomingMessage, maxBytes: number): Promise<Buffer | null> {
    return new Promise((resolve, reject) => {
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
      req.on('end', onEnd);
      req.on('error', onError);
      req.on('close', onClose);
    });
  }

  private assertValidRules(rules: RuleConfig[]): void {
    const validation = validateRules(rules, this.getLoggingBaseConfig());
    if (validation.valid) {
      return;
    }

    const messages = validation.errors.map((error) => `  ${error.path}: ${error.message}`).join('\n');
    throw new Error(`Invalid rules:\n${messages}`);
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
