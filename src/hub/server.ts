import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import type { Logger } from 'pino';
import { matchesIfNoneMatch } from '../admin/http-cache.js';
import { getAdminRouteSchema } from '../admin/openapi.js';
import { createUiService } from '../admin/services/ui.js';
import {
  getOperatorUiUnavailableHtml,
  hasBuiltOperatorUi,
  registerOperatorUiStatic,
} from '../admin/ui-static.js';
import { apiRequest, ensureApiSuccess } from '../cli/api-client.js';
import type { AdminHubHeartbeatPayload } from '../shared/api-types.js';
import type {
  ApiErrorResponse,
  CapabilitiesResponse,
  ConfigGetResponse,
  HealthResponse,
  HubInstanceHealthResponse,
  HubInstanceHealthSummary,
  HubInstanceSummary,
  HubInstancesResponse,
  OperatorUiHtmlResponse,
} from '../shared/api-types.js';
import { getErrorMessage } from '../utils/errors.js';
import { HubInstanceRegistry } from './registry.js';

const DEFAULT_HUB_HOST = '127.0.0.1';
const DEFAULT_HUB_PORT = 9191;
const HUB_CONFIG_UNAVAILABLE_MESSAGE =
  'Fleet hub mode does not expose a single sidecar config snapshot.';

function isHealthResponse(value: unknown): value is HealthResponse {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return false;
  }

  const record = value as Record<string, unknown>;
  return record.status === 'ok'
    && typeof record.uptime === 'number'
    && Number.isFinite(record.uptime)
    && typeof record.plugins === 'number'
    && Number.isInteger(record.plugins)
    && (typeof record.upstreamReachable === 'boolean' || record.upstreamReachable === null);
}

function buildUnavailableHealth(error: unknown): HubInstanceHealthSummary {
  return {
    ok: false,
    status: 'unavailable',
    uptime: null,
    plugins: null,
    upstreamReachable: null,
    checkedAt: new Date().toISOString(),
    error: getErrorMessage(error),
  };
}

async function probeInstanceHealth(
  instance: Omit<HubInstanceSummary, 'health'>,
): Promise<HubInstanceHealthSummary> {
  try {
    const response = await apiRequest('/health', 'GET', undefined, {
      baseUrl: instance.adminUrl,
    });
    ensureApiSuccess(response, `Failed to fetch health from ${instance.adminUrl}`);

    if (!isHealthResponse(response.data)) {
      throw new Error(`Registered instance ${instance.instanceId} returned an invalid health payload`);
    }

    return {
      ok: true,
      status: response.data.status,
      uptime: response.data.uptime,
      plugins: response.data.plugins,
      upstreamReachable: response.data.upstreamReachable,
      checkedAt: new Date().toISOString(),
    };
  } catch (error) {
    return buildUnavailableHealth(error);
  }
}

export interface HubServerOptions {
  host?: string;
  logger?: Logger;
  port?: number;
}

export class HubServer {
  private readonly app: FastifyInstance;
  private readonly options: HubServerOptions;
  private readonly registry = new HubInstanceRegistry();
  private readonly startTime = Date.now();
  private readonly uiService = createUiService();
  private stopPromise: Promise<void> | null = null;

  constructor(options: HubServerOptions = {}) {
    this.options = options;
    this.app = Fastify({
      logger: false,
      ajv: {
        customOptions: {
          removeAdditional: false,
        },
      },
    });

    registerOperatorUiStatic(this.app);
    this.registerRoutes();
  }

  async start(): Promise<void> {
    const port = this.options.port ?? DEFAULT_HUB_PORT;
    const host = this.options.host ?? DEFAULT_HUB_HOST;

    await this.app.listen({ port, host });
    this.options.logger?.info?.({ port, host }, 'Fleet hub server started');
  }

  async stop(): Promise<void> {
    if (!this.stopPromise) {
      this.stopPromise = this.app.close().catch((error) => {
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

  private registerRoutes(): void {
    const sendOperatorUi = async (
      _request: FastifyRequest,
      reply: FastifyReply,
    ): Promise<void> => {
      if (!hasBuiltOperatorUi()) {
        reply
          .code(503)
          .type('text/html; charset=utf-8')
          .send(getOperatorUiUnavailableHtml());
        return;
      }

      reply.type('text/html; charset=utf-8').sendFile('index.html');
    };

    this.app.post<{ Body: AdminHubHeartbeatPayload; Reply: '' | ApiErrorResponse }>('/hub/register', {
      schema: getAdminRouteSchema('registerHubInstance'),
    }, async (request, reply) => {
      this.registry.register(request.body);
      return reply.code(204).send('');
    });

    this.app.get<{ Reply: HubInstancesResponse | ApiErrorResponse }>('/hub/instances', {
      schema: getAdminRouteSchema('listHubInstances'),
    }, async (_request, reply) => {
      const instances = await Promise.all(
        this.registry.list().map(async (instance) => ({
          ...instance,
          health: await probeInstanceHealth(instance),
        })),
      );

      return reply.send({ instances });
    });

    this.app.get<{ Params: { id: string }; Reply: HubInstanceHealthResponse | ApiErrorResponse }>('/hub/instances/:id/health', {
      schema: getAdminRouteSchema('getHubInstanceHealth'),
    }, async (request, reply) => {
      const instance = this.registry.get(request.params.id);
      if (!instance) {
        return reply.code(404).send({
          error: `Hub instance "${request.params.id}" not found`,
        });
      }

      return reply.send({
        instance,
        health: await probeInstanceHealth(instance),
      });
    });

    this.app.get<{ Reply: HealthResponse }>('/health', {
      schema: getAdminRouteSchema('getHealth'),
    }, async (_request, reply) => reply.send({
      status: 'ok',
      uptime: Date.now() - this.startTime,
      plugins: this.registry.count(),
      upstreamReachable: null,
    }));

    this.app.get<{ Reply: ConfigGetResponse | ApiErrorResponse }>('/config', {
      schema: getAdminRouteSchema('getConfig'),
    }, async (_request, reply) => reply.send({
      message: HUB_CONFIG_UNAVAILABLE_MESSAGE,
    }));

    this.app.get<{ Reply: CapabilitiesResponse | ApiErrorResponse | '' }>('/capabilities', {
      schema: getAdminRouteSchema('getCapabilities'),
    }, async (request, reply) => {
      const capabilities = this.uiService.getCapabilitiesDocument();
      reply.header('ETag', capabilities.etag);
      if (matchesIfNoneMatch(request.headers['if-none-match'], capabilities.etag)) {
        return reply.code(304).send('');
      }

      return reply.send(capabilities.body);
    });

    this.app.get('/rules', {
      schema: getAdminRouteSchema('listRules'),
    }, async (_request, reply) => reply.send([]));

    this.app.get<{ Reply: OperatorUiHtmlResponse }>('/ui', {
      schema: getAdminRouteSchema('getOperatorUiHtml'),
    }, async (request, reply) => {
      await sendOperatorUi(request, reply);
    });

    this.app.get<{ Reply: OperatorUiHtmlResponse }>('/ui-legacy', {
      schema: getAdminRouteSchema('getLegacyOperatorUiHtml'),
    }, async (request, reply) => {
      await sendOperatorUi(request, reply);
    });

    this.app.get('/ui/*', async (request, reply) => {
      const pathOnly = request.url.split('?')[0] ?? '/ui';
      const requestedPath = decodeURIComponent(pathOnly.slice('/ui/'.length));

      if (requestedPath.startsWith('assets/')) {
        return reply.sendFile(requestedPath);
      }

      await sendOperatorUi(request, reply);
    });

    this.app.get('/ui-legacy/*', async (request, reply) => {
      await sendOperatorUi(request, reply);
    });
  }
}
