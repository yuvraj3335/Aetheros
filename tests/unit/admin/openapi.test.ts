import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminServer } from '../../../src/admin/server.js';
import {
  MAX_CONFIG_BODY_LIMIT_BYTES,
  MAX_NETWORK_PORT,
  MAX_PROXY_TIMEOUT_MS,
  type AetherosConfig,
} from '../../../src/config/schema.js';
import type { Plugin } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import { expectApiErrorResponse } from './admin-api.helpers.js';

function createBaseConfig(): AetherosConfig {
  return {
    server: { port: 3000, host: '127.0.0.1', trustProxy: false, bufferRequestBody: false, maxRequestBodyBytes: 1048576 },
    proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
    admin: { port: 9090, enabled: true },
    plugins: {
      logging: { enabled: true, priority: 90, config: { preset: 'service' } },
    },
    rules: [],
  };
}

function createMockPlugin(name: string): Plugin {
  return {
    metadata: {
      name,
      version: '1.0.0',
      description: `${name} plugin`,
      priority: 90,
    },
    onInit: vi.fn().mockResolvedValue(undefined),
    onDestroy: vi.fn().mockResolvedValue(undefined),
    getRuntimeState: vi.fn(() => ({
      deliveryHealth: {
        overallHealth: 'unconfigured',
        pressure: 'idle',
        channels: {
          default: {
            enabled: false,
            overallHealth: 'disabled',
            pressure: 'idle',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
            totalDestinations: 0,
            activeDestinations: 0,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 0,
            sentEvents: 0,
            droppedEvents: 0,
            filteredEvents: 0,
            maxQueueUtilizationPct: 0,
            transports: {
              http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
            },
          },
          audit: {
            enabled: false,
            overallHealth: 'disabled',
            pressure: 'idle',
            pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' },
            totalDestinations: 0,
            activeDestinations: 0,
            pausedDestinations: 0,
            retryingDestinations: 0,
            degradedDestinations: 0,
            saturatedDestinations: 0,
            queuedDestinations: 0,
            totalQueueSize: 0,
            totalQueuedBytes: 0,
            totalSpooledItems: 0,
            totalSpooledBytes: 0,
            acceptedEvents: 0,
            sentEvents: 0,
            droppedEvents: 0,
            filteredEvents: 0,
            maxQueueUtilizationPct: 0,
            transports: {
              http: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              otlp: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
              sinks: { configured: false, overallHealth: 'unconfigured', pressure: 'idle', pressurePolicy: { overflow: 'drop-newest', requestPathBehavior: 'never-block', queueFullBehavior: 'drop-newest' }, destinationCount: 0, activeDestinations: 0, pausedDestinations: 0, retryingDestinations: 0, degradedDestinations: 0, saturatedDestinations: 0, queuedDestinations: 0, totalQueueSize: 0, totalQueuedBytes: 0, totalSpooledItems: 0, totalSpooledBytes: 0, acceptedEvents: 0, sentEvents: 0, droppedEvents: 0, filteredEvents: 0, maxQueueUtilizationPct: 0, destinations: [] },
            },
          },
        },
      },
      channels: {
        default: {
          enabled: true,
          privacy: { redaction: { profile: 'strict', headers: [], queryParams: [], bodyFields: [] }, masking: { enabled: false, builtinPatterns: [], customPatterns: [], maskFields: [], replacement: '[MASKED]' } },
          enrichment: { profiles: [], processorTemplates: [], staticFields: {} },
          processors: [],
          sampling: { policy: { successRate: 1, errorRate: 1, slowRequests: { thresholdMs: 1000, rate: 1, level: 'warn' } }, counters: { totalRequests: 0, sampledResponses: 0, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 } },
          local: { enabled: true, mode: 'shared-request-logger' },
          delivery: { queue: { maxItems: 1000, maxBytes: 1048576, overflow: 'drop-newest' }, batch: { maxItems: 100, maxBytes: 262144, flushIntervalMs: 1000 }, retry: { maxAttempts: 3, backoffMs: 1000, maxBackoffMs: 10000, jitterMs: 250, statusCodes: [429, 500, 502, 503, 504] }, spillover: { enabled: false, maxItems: 0, maxBytes: 0, directory: '.aetheros-spillover' } },
          remote: { summary: { enabled: false }, http: { supportedActions: [], destinations: [] }, otlp: { supportedActions: [], destinations: [] }, sinks: [] },
        },
        audit: {
          enabled: false,
          include: [],
          privacy: { redaction: { profile: 'strict', headers: [], queryParams: [], bodyFields: [] }, masking: { enabled: false, builtinPatterns: [], customPatterns: [], maskFields: [], replacement: '[MASKED]' } },
          enrichment: { profiles: [], processorTemplates: [], staticFields: {} },
          processors: [],
          sampling: { policy: { successRate: 1, errorRate: 1, slowRequests: { thresholdMs: 1000, rate: 1, level: 'warn' } }, counters: { totalRequests: 0, sampledResponses: 0, droppedBySuccessRate: 0, droppedByErrorRate: 0, droppedBySlowRate: 0 } },
          local: { enabled: false, mode: 'disabled' },
          delivery: { queue: { maxItems: 1000, maxBytes: 1048576, overflow: 'drop-newest' }, batch: { maxItems: 100, maxBytes: 262144, flushIntervalMs: 1000 }, retry: { maxAttempts: 3, backoffMs: 1000, maxBackoffMs: 10000, jitterMs: 250, statusCodes: [429, 500, 502, 503, 504] }, spillover: { enabled: false, maxItems: 0, maxBytes: 0, directory: '.aetheros-spillover' } },
          remote: { summary: { enabled: false }, http: { supportedActions: [], destinations: [] }, otlp: { supportedActions: [], destinations: [] }, sinks: [] },
        },
      },
      processorRegistry: { builtIn: [], custom: [] },
      sinkRegistry: { builtIn: [], custom: [] },
      vendorProfileRegistry: { builtIn: [], custom: [] },
      secretReferenceHealth: {},
      deliveryThresholds: { policy: { channels: { default: { queueDepthPct: { warning: 75, critical: 90 }, spilloverDepthPct: { warning: 60, critical: 85 }, consecutiveFailures: { warning: 3, critical: 6 }, dropRatePct: { warning: 1, critical: 5, minEvents: 50 }, replayLagMs: { warning: 300000, critical: 900000 }, degradedDestinations: { warning: 1, critical: 2 } }, audit: { queueDepthPct: { warning: 75, critical: 90 }, spilloverDepthPct: { warning: 60, critical: 85 }, consecutiveFailures: { warning: 3, critical: 6 }, dropRatePct: { warning: 1, critical: 5, minEvents: 50 }, replayLagMs: { warning: 300000, critical: 900000 }, degradedDestinations: { warning: 1, critical: 2 } } }, auditOverridesConfigured: false }, summary: { observed: false, status: 'healthy', activeAlerts: 0, warningAlerts: 0, criticalAlerts: 0, noisy: false, noisyTransitions: 0, guidance: [] }, channels: { default: { observed: false, status: 'healthy', activeAlerts: 0, warningAlerts: 0, criticalAlerts: 0, guidance: [], alerts: [] }, audit: { observed: false, status: 'healthy', activeAlerts: 0, warningAlerts: 0, criticalAlerts: 0, guidance: [], alerts: [] } }, alerts: [] },
      spilloverOperations: { summary: { totalSpooledItems: 0, totalSpooledBytes: 0, replayableDestinations: 0, blockedDestinations: 0 }, destinations: [] },
      simulator: { enabled: true },
      inspector: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null },
    })),
    controlRuntime: vi.fn(async () => ({ ok: true, events: [], stats: { enabled: true, bufferSize: 200, currentCount: 0, totalCaptured: 0, oldestSeq: null, newestSeq: null } })),
  };
}

describe('admin OpenAPI integration', () => {
  let registry: PluginRegistry;
  let admin: AdminServer;

  beforeEach(async () => {
    registry = new PluginRegistry();
    registry.register(createMockPlugin('logging'));
    await registry.updateConfig('logging', { preset: 'service' });

    admin = new AdminServer({
      registry,
      config: createBaseConfig(),
      rulesGetter: () => [],
    });
  });

  afterEach(async () => {
    await admin.stop().catch(() => undefined);
  });

  it('serves the generated OpenAPI document through Swagger UI routes', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      openapi: '3.1.0',
      paths: expect.objectContaining({
        '/health': expect.any(Object),
        '/hub/register': expect.any(Object),
        '/hub/instances': expect.any(Object),
        '/hub/instances/{id}/health': expect.any(Object),
        '/hub/push-config': expect.any(Object),
        '/audit': expect.any(Object),
        '/config/validate': expect.any(Object),
        '/config/import': expect.any(Object),
        '/config/export/{format}': expect.any(Object),
        '/metrics/alerts/{id}/mute': expect.any(Object),
        '/metrics/alerts/{id}/threshold': expect.any(Object),
        '/recipes': expect.any(Object),
        '/recipes/apply': expect.any(Object),
        '/plugins/{name}': expect.any(Object),
        '/ui-legacy': expect.any(Object),
        '/sse': expect.any(Object),
      }),
    });
  }, 10_000);

  it('documents admin auth config and mutating operation security', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      components: {
        securitySchemes: {
          AdminApiKeyBearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'API key or JWT' },
          AdminApiKeyHeaderAuth: { type: 'apiKey', in: 'header', name: 'X-API-Key' },
          AdminMutualTlsAuth: { type: 'mutualTLS' },
        },
        schemas: {
          ServerConfig: {
            properties: expect.objectContaining({
              port: expect.objectContaining({
                type: 'integer',
                minimum: 0,
                maximum: MAX_NETWORK_PORT,
              }),
              maxRequestBodyBytes: expect.objectContaining({
                type: 'integer',
                minimum: 1,
                maximum: MAX_CONFIG_BODY_LIMIT_BYTES,
              }),
              maxRules: expect.objectContaining({
                type: 'integer',
                description: expect.stringContaining('Defaults to 500'),
              }),
            }),
          },
          ProxyConfig: {
            properties: expect.objectContaining({
              timeout: expect.objectContaining({
                type: 'integer',
                minimum: 0,
                maximum: MAX_PROXY_TIMEOUT_MS,
              }),
              allowInternalTargets: expect.objectContaining({
                type: 'boolean',
                description: expect.stringContaining('request-scoped proxy target overrides'),
              }),
            }),
          },
          AdminApiKeyConfig: {
            properties: expect.objectContaining({
              role: expect.objectContaining({
                type: 'string',
                enum: ['admin', 'viewer'],
                default: 'admin',
              }),
            }),
          },
          AdminConfig: {
            properties: expect.objectContaining({
              port: expect.objectContaining({
                type: 'integer',
                minimum: 0,
                maximum: MAX_NETWORK_PORT,
              }),
              host: expect.objectContaining({
                type: 'string',
              }),
              auth: expect.objectContaining({
                $ref: '#/components/schemas/AdminAuthConfig',
              }),
              keys: expect.objectContaining({
                $ref: '#/components/schemas/AdminKeysConfig',
              }),
              hub: expect.objectContaining({
                $ref: '#/components/schemas/AdminHubConfig',
              }),
              audit: expect.objectContaining({
                $ref: '#/components/schemas/AdminAuditConfig',
              }),
              oidc: expect.objectContaining({
                $ref: '#/components/schemas/AdminOidcConfig',
              }),
              http: expect.objectContaining({
                $ref: '#/components/schemas/AdminHttpConfig',
              }),
              rateLimit: expect.objectContaining({
                $ref: '#/components/schemas/AdminRateLimitConfig',
              }),
            }),
          },
          AdminKeysConfig: {
            properties: expect.objectContaining({
              storePath: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              rotationGracePeriodMs: expect.objectContaining({
                type: 'integer',
                minimum: 0,
              }),
            }),
          },
          AdminHubConfig: {
            required: ['url'],
            properties: expect.objectContaining({
              url: expect.objectContaining({
                type: 'string',
              }),
              heartbeatIntervalMs: expect.objectContaining({
                type: 'integer',
                minimum: 1,
                default: 30000,
              }),
            }),
          },
          AdminHubHeartbeatPayload: {
            required: ['instanceId', 'adminUrl', 'version', 'startedAt', 'heartbeatIntervalMs'],
          },
          HubInstancesResponse: {
            properties: expect.objectContaining({
              instances: expect.objectContaining({
                type: 'array',
              }),
            }),
          },
          AdminAuditConfig: {
            properties: expect.objectContaining({
              filePath: expect.objectContaining({
                type: 'string',
              }),
              maxSizeBytes: expect.objectContaining({
                type: 'integer',
                minimum: 1,
              }),
              siem: expect.objectContaining({
                $ref: '#/components/schemas/AdminAuditSiemConfig',
              }),
            }),
          },
          AdminAuditSiemConfig: {
            required: ['type', 'url'],
            properties: expect.objectContaining({
              type: expect.objectContaining({
                type: 'string',
                enum: ['webhook', 'syslog'],
              }),
              url: expect.objectContaining({
                type: 'string',
              }),
              authHeader: expect.objectContaining({
                type: 'string',
                description: expect.stringContaining('Authorization header'),
              }),
              facility: expect.objectContaining({
                type: 'string',
                enum: expect.arrayContaining(['user', 'local4', 'local7']),
              }),
            }),
          },
          AdminOidcConfig: {
            properties: expect.objectContaining({
              issuerUrl: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              clientId: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              clientSecret: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              redirectUri: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              jwksUri: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              sessionMaxAgeSec: expect.objectContaining({
                type: 'integer',
                minimum: 60,
                default: 3600,
              }),
              roleClaimPath: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              adminGroup: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              viewerGroup: expect.objectContaining({
                type: 'string',
                minLength: 1,
              }),
              scopes: expect.objectContaining({
                type: 'array',
              }),
            }),
            required: ['issuerUrl', 'clientId', 'clientSecret', 'redirectUri'],
          },
          AdminHttpConfig: {
            properties: expect.objectContaining({
              bodyLimitBytes: expect.objectContaining({
                type: 'integer',
                minimum: 1,
                maximum: MAX_CONFIG_BODY_LIMIT_BYTES,
              }),
              sse: expect.objectContaining({
                $ref: '#/components/schemas/AdminSseConfig',
              }),
              cors: expect.objectContaining({
                $ref: '#/components/schemas/AdminCorsConfig',
              }),
            }),
          },
          AdminSseConfig: {
            properties: expect.objectContaining({
              idleTimeoutMs: expect.objectContaining({
                type: 'integer',
                minimum: 1,
              }),
            }),
          },
          NullableBoolean: {
            oneOf: [
              { type: 'boolean' },
              { type: 'null' },
            ],
          },
          HealthResponse: {
            properties: expect.objectContaining({
              upstreamReachable: {
                $ref: '#/components/schemas/NullableBoolean',
                description: expect.stringContaining('most recent proxied upstream attempt'),
              },
            }),
            required: expect.arrayContaining(['upstreamReachable']),
          },
          RuleStatsResponse: {
            description: expect.stringContaining('Best-effort'),
            properties: expect.objectContaining({
              totalMatches: expect.objectContaining({
                description: expect.stringContaining('Approximate count'),
              }),
              lastMatchAt: expect.objectContaining({
                description: expect.stringContaining('Approximate Unix epoch timestamp'),
              }),
            }),
          },
        },
      },
      paths: {
        '/config': {
          put: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
        },
        '/config/import': {
          post: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '401': expect.any(Object),
            }),
          }),
        },
        '/admin/login': {
          get: expect.objectContaining({
            parameters: expect.arrayContaining([
              expect.objectContaining({
                $ref: '#/components/parameters/OidcReturnToQuery',
              }),
            ]),
            responses: expect.objectContaining({
              '302': expect.any(Object),
            }),
          }),
        },
        '/admin/oidc/callback': {
          get: expect.objectContaining({
            responses: expect.objectContaining({
              '302': expect.any(Object),
            }),
          }),
        },
        '/admin/logout': {
          get: expect.objectContaining({
            responses: expect.objectContaining({
              '204': expect.any(Object),
            }),
          }),
        },
        '/recipes/apply': {
          post: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
        },
        '/plugins/{name}/preflight': {
          post: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
        },
        '/metrics/alerts/{id}/mute': {
          post: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
        },
        '/metrics/alerts/{id}/threshold': {
          patch: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
        },
      },
    });
  });

  it('documents admin key management routes and schemas', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      paths: {
        '/admin/keys': {
          get: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '200': expect.objectContaining({
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/AdminKeysListResponse' },
                  },
                },
              }),
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
          post: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '201': expect.objectContaining({
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/AdminKeyCreateResponse' },
                  },
                },
              }),
              '401': expect.any(Object),
              '403': expect.any(Object),
            }),
          }),
        },
        '/admin/keys/{id}': {
          delete: expect.objectContaining({
            responses: expect.objectContaining({
              '200': expect.objectContaining({
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/AdminKeyRevokeResponse' },
                  },
                },
              }),
              '404': expect.any(Object),
            }),
          }),
        },
        '/admin/keys/{id}/rotate': {
          post: expect.objectContaining({
            security: [
              { AdminApiKeyBearerAuth: [] },
              { AdminApiKeyHeaderAuth: [] },
              { AdminMutualTlsAuth: [] },
            ],
            responses: expect.objectContaining({
              '201': expect.objectContaining({
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/AdminKeyCreateResponse' },
                  },
                },
              }),
              '409': expect.any(Object),
            }),
          }),
        },
      },
      components: {
        schemas: {
          AdminKeyResponse: {
            properties: expect.objectContaining({
              scopes: expect.any(Object),
              revokedAt: { $ref: '#/components/schemas/NullableString' },
            }),
          },
          AdminKeyCreateRequest: {
            properties: expect.objectContaining({
              expiresAt: expect.objectContaining({
                type: 'string',
              }),
            }),
          },
          AdminKeyCreateResponse: {
            properties: expect.objectContaining({
              plaintextKey: expect.objectContaining({
                type: 'string',
                minLength: 16,
              }),
            }),
          },
        },
      },
    });
  });

  it('documents bounded request-path blocking in the delivery pressure-policy contract', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      components: {
        schemas: {
          DeliveryPressurePolicyRuntimeState: {
            properties: expect.objectContaining({
              requestPathBehavior: {
                type: 'string',
                enum: ['never-block', 'bounded-block'],
              },
              blockTimeoutMs: {
                type: 'integer',
                minimum: 0,
              },
            }),
          },
        },
      },
    });
  });

  it('documents default JSON error responses for read routes and 503 HTML fallbacks for UI entrypoints', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      paths: {
        '/health': {
          get: {
            responses: expect.objectContaining({
              default: expect.objectContaining({
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/ApiErrorResponse' },
                  },
                },
              }),
            }),
          },
        },
        '/audit': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/config': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/recipes': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/plugins': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/rules': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/metrics': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/metrics/json': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/metrics/transitions': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/metrics/alerts': {
          get: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/metrics/alerts/{id}/mute': {
          post: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/metrics/alerts/{id}/threshold': {
          patch: {
            responses: expect.objectContaining({
              default: expect.any(Object),
            }),
          },
        },
        '/ui': {
          get: {
            responses: expect.objectContaining({
              '503': expect.objectContaining({
                content: {
                  'text/html': {
                    schema: { $ref: '#/components/schemas/OperatorUiHtmlResponse' },
                  },
                },
              }),
            }),
          },
        },
        '/ui-legacy': {
          get: {
            responses: expect.objectContaining({
              '503': expect.any(Object),
            }),
          },
        },
      },
    });
  });

  it('documents structured API error envelopes with machine-readable codes and request IDs', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      components: {
        schemas: {
          ApiErrorCode: {
            type: 'string',
            enum: expect.arrayContaining([
              'bad_request',
              'unauthorized',
              'forbidden',
              'not_found',
              'rate_limited',
              'internal_error',
            ]),
          },
          ApiErrorDetail: {
            type: 'object',
            required: ['code', 'message', 'requestId'],
            additionalProperties: false,
            properties: {
              code: { $ref: '#/components/schemas/ApiErrorCode' },
              message: { type: 'string' },
              requestId: expect.objectContaining({
                type: 'string',
              }),
            },
          },
          ApiErrorResponse: {
            type: 'object',
            required: ['error'],
            additionalProperties: false,
            properties: {
              error: { $ref: '#/components/schemas/ApiErrorDetail' },
            },
          },
        },
      },
    });
  });

  it('documents audit history filters and pagination metadata', async () => {
    const res = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      paths: {
        '/audit': {
          get: {
            parameters: expect.arrayContaining([
              expect.objectContaining({ $ref: '#/components/parameters/AuditActorQuery' }),
              expect.objectContaining({ $ref: '#/components/parameters/AuditActionQuery' }),
              expect.objectContaining({ $ref: '#/components/parameters/AuditSinceQuery' }),
              expect.objectContaining({ $ref: '#/components/parameters/AuditUntilQuery' }),
              expect.objectContaining({ $ref: '#/components/parameters/AuditLimitQuery' }),
            ]),
            responses: expect.objectContaining({
              '200': expect.objectContaining({
                content: {
                  'application/json': {
                    schema: { $ref: '#/components/schemas/AuditEntriesResponse' },
                  },
                },
              }),
            }),
          },
        },
      },
      components: {
        schemas: {
          AuditEntriesResponse: {
            properties: expect.objectContaining({
              entries: expect.any(Object),
              page: { $ref: '#/components/schemas/AuditEntriesPage' },
            }),
          },
          AuditEntriesPage: {
            properties: expect.objectContaining({
              nextUntil: {
                $ref: '#/components/schemas/NullableString',
                description: expect.stringContaining('next older page'),
              },
            }),
          },
        },
      },
    });
  });

  it('returns Aetheros-style validation errors when schema validation fails', async () => {
    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?statusMin=abc',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: 'Query parameter "statusMin" must be an integer',
    });
  });

  it('rejects undeclared query params from the OpenAPI contract before service execution', async () => {
    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/events/recent?unexpected=1',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: 'Query parameter "unexpected" is not supported',
    });
  });

  it('allows omitted optional request bodies defined in the OpenAPI contract', async () => {
    const runtimeAction = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/runtime/actions/pause',
    });

    expect(runtimeAction.statusCode).toBe(200);
    expect(runtimeAction.json()).toMatchObject({
      ok: true,
      events: [],
    });

    const preflight = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
    });

    expect(preflight.statusCode).toBe(200);
    expect(preflight.json()).toMatchObject({
      ok: true,
      events: [],
    });

    const updateConfig = await admin.fastify.inject({
      method: 'PUT',
      url: '/plugins/logging/config',
      payload: { preset: 'dev' },
    });

    expect(updateConfig.statusCode).toBe(200);

    const rollback = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/logging-cfg-1/rollback',
    });

    expect(rollback.statusCode).toBe(200);
    expect(rollback.json()).toMatchObject({
      ok: true,
      rolledBackToRevisionId: 'logging-cfg-1',
    });
  });

  it('keeps generic plugin control payloads open while requiring config apply payloads to include config', async () => {
    const specRes = await admin.fastify.inject({ method: 'GET', url: '/api-docs/json' });

    expect(specRes.statusCode).toBe(200);
    expect(specRes.json()).toMatchObject({
      components: {
        schemas: {
          PluginRuntimeActionRequest: {
            type: 'object',
            additionalProperties: true,
          },
          PluginConfigHistoryApplyRequest: {
            required: expect.arrayContaining(['config']),
          },
        },
      },
    });

    const runtimeAction = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/runtime/actions/pause',
      payload: {
        channel: 'default',
        customActionContext: {
          reason: 'contract-audit',
        },
      },
    });

    expect(runtimeAction.statusCode).toBe(200);
    const loggingPlugin = registry.get('logging');
    const controlRuntime = loggingPlugin?.controlRuntime as ReturnType<typeof vi.fn> | undefined;
    expect(controlRuntime).toHaveBeenCalledWith('pause', {
      channel: 'default',
      customActionContext: {
        reason: 'contract-audit',
      },
    });

    const apply = await admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      payload: {
        actor: 'operator-ui',
      },
    });

    expect(apply.statusCode).toBe(400);
    expectApiErrorResponse(apply.json(), {
      code: 'bad_request',
      message: 'Request body field "config" is required',
    });
  });

  it('enforces required config-history diff query params from the OpenAPI contract', async () => {
    const res = await admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history/diff',
    });

    expect(res.statusCode).toBe(400);
    expectApiErrorResponse(res.json(), {
      code: 'bad_request',
      message: /Query parameter/,
    });
    expect(res.json().error.message).toContain('"from"');
  });

  it('rejects OpenAPI specs that exceed the YAML alias safety limit', async () => {
    const maliciousSpec = `openapi: 3.1.0\ninfo:\n  title: Alias DoS\n  version: 1.0.0\npaths:\n  /health:\n    get: &health\n      operationId: getHealth\n      responses:\n        "200":\n          description: ok\n${Array.from({ length: 60 }, (_, index) => `  /health-${index}:\n    get: *health`).join('\n')}\n`;

    vi.resetModules();
    vi.doMock('node:fs', async () => {
      const actualFs = await vi.importActual<typeof import('node:fs')>('node:fs');
      return {
        ...actualFs,
        readFileSync: ((filePath: Parameters<typeof actualFs.readFileSync>[0], options?: Parameters<typeof actualFs.readFileSync>[1]) => {
          if (typeof filePath === 'string' && filePath.endsWith('openapi/admin-api.yaml')) {
            return maliciousSpec;
          }

          return actualFs.readFileSync(filePath, options as never);
        }) as typeof actualFs.readFileSync,
      };
    });

    try {
      const { getAdminRouteSchema } = await import('../../../src/admin/openapi.js');

      expect(() => getAdminRouteSchema('getHealth')).toThrow('Failed to parse OpenAPI document');
      expect(() => getAdminRouteSchema('getHealth')).toThrow('resource exhaustion attack');
    } finally {
      vi.doUnmock('node:fs');
      vi.resetModules();
    }
  });
});
