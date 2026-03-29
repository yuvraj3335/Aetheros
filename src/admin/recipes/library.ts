import { validatePluginConfig } from '../../config/validator.js';
import { cloneValue } from '../../plugins/logging/shared.js';
import type { LoggingConfig } from '../../plugins/logging/types.js';

export type BuiltInConfigRecipeId =
  | 'local-dev'
  | 'datadog'
  | 'elastic'
  | 'loki'
  | 'otlp-collector'
  | 'compliance-audit'
  | 'high-volume-production';

export interface BuiltInConfigRecipe {
  id: BuiltInConfigRecipeId;
  name: string;
  description: string;
  enables: string[];
  config: LoggingConfig;
}

const BUILT_IN_CONFIG_RECIPES = createBuiltInConfigRecipes();

export function listBuiltInConfigRecipes(): BuiltInConfigRecipe[] {
  return BUILT_IN_CONFIG_RECIPES.map(cloneRecipe);
}

export function getBuiltInConfigRecipe(id: string): BuiltInConfigRecipe | null {
  const recipe = BUILT_IN_CONFIG_RECIPES.find((entry) => entry.id === id);
  return recipe ? cloneRecipe(recipe) : null;
}

function createBuiltInConfigRecipes(): BuiltInConfigRecipe[] {
  const recipes: BuiltInConfigRecipe[] = [
    {
      id: 'local-dev',
      name: 'Local Dev',
      description:
        'Pretty stdout, full request and response capture, and zero sampling so you can see every log while iterating locally.',
      enables: [
        'Human-readable pretty logs on stdout',
        'Full request and response capture for debugging',
        'No sampling so every response is visible',
      ],
      config: {
        preset: 'dev',
        level: 'debug',
        schemaProfile: 'plugcore',
        outputs: {
          stdout: {
            enabled: true,
            format: 'pretty',
          },
        },
        capture: {
          request: {
            enabled: true,
            headers: true,
            body: true,
          },
          response: {
            enabled: true,
            headers: true,
            body: true,
          },
          error: {
            enabled: true,
            includeStack: true,
          },
          body: {
            maxSize: 65536,
            excludeContentTypes: ['image/', 'application/octet-stream'],
          },
        },
        sampling: {
          successRate: 1,
          errorRate: 1,
          slowRequests: {
            thresholdMs: 1500,
            rate: 1,
            level: 'warn',
          },
        },
        redaction: {
          profile: 'default',
        },
        service: {
          name: 'local-dev-service',
          version: '1.0.0',
          environment: 'development',
        },
      },
    },
    {
      id: 'datadog',
      name: 'Send to Datadog',
      description:
        'Ship ECS-shaped logs to Datadog over HTTP with an env-backed API key, production-friendly sampling, and local JSON visibility.',
      enables: [
        'Datadog HTTP delivery with DD_API_KEY wiring',
        'ECS schema for Datadog-friendly fields',
        'Sensible production sampling for success traffic',
      ],
      config: {
        preset: 'service',
        level: 'info',
        schemaProfile: 'ecs',
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          http: [
            {
              id: 'datadog-main',
              profile: 'datadog',
              url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
              compression: 'gzip',
              datadog: {
                apiKeyEnv: 'DD_API_KEY',
                source: 'plugcore',
                tags: ['team:platform', 'env:production'],
              },
              profileConfig: {
                service: 'orders-api',
                environment: 'production',
                tags: ['team:platform', 'env:production'],
              },
              routing: {
                channels: ['http'],
                events: ['http.response', 'http.error'],
                outcomes: ['success', 'failure'],
              },
            },
          ],
        },
        sampling: {
          successRate: 0.25,
          errorRate: 1,
          slowRequests: {
            thresholdMs: 3000,
            rate: 1,
            level: 'warn',
          },
        },
        redaction: {
          profile: 'strict',
        },
        service: {
          name: 'orders-api',
          version: '1.0.0',
          environment: 'production',
        },
      },
    },
    {
      id: 'elastic',
      name: 'Send to Elastic',
      description:
        'Send bulk ECS logs to Elasticsearch with data-stream defaults, gzip compression, and env-backed basic auth placeholders.',
      enables: [
        'Elastic bulk ingest with data-stream defaults',
        'ECS-compatible event shaping',
        'Environment-variable basic auth wiring',
      ],
      config: {
        preset: 'service',
        level: 'info',
        schemaProfile: 'ecs',
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          http: [
            {
              id: 'elastic-main',
              profile: 'elastic',
              url: 'https://elastic.example.com/_bulk',
              compression: 'gzip',
              auth: {
                type: 'basic',
                usernameEnv: 'ELASTIC_USERNAME',
                passwordEnv: 'ELASTIC_PASSWORD',
              },
              profileConfig: {
                dataStream: {
                  type: 'logs',
                  dataset: 'plugcore.http',
                  namespace: 'production',
                },
                pipeline: 'plugcore-http',
              },
              routing: {
                channels: ['http'],
                events: ['http.response', 'http.error'],
              },
            },
          ],
        },
        sampling: {
          successRate: 0.5,
          errorRate: 1,
          slowRequests: {
            thresholdMs: 3000,
            rate: 1,
            level: 'warn',
          },
        },
        redaction: {
          profile: 'strict',
        },
        service: {
          name: 'orders-api',
          version: '1.0.0',
          environment: 'production',
        },
      },
    },
    {
      id: 'loki',
      name: 'Send to Loki',
      description:
        'Push logs to Loki with label extraction, tenant-aware profile config, and local JSON output left on for quick verification.',
      enables: [
        'Loki push delivery with a ready-made endpoint shape',
        'Static and field-derived labels for log streams',
        'Service logs remain visible locally while remote delivery comes online',
      ],
      config: {
        preset: 'service',
        level: 'info',
        schemaProfile: 'plugcore',
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          http: [
            {
              id: 'loki-main',
              profile: 'loki',
              url: 'https://loki.example.com/loki/api/v1/push',
              compression: 'gzip',
              profileConfig: {
                tenantId: 'platform-team',
                labels: {
                  job: 'plugcore',
                  service: 'orders-api',
                },
                labelFields: {
                  'service.environment': 'environment',
                  'tenant.id': 'tenant',
                  'request.method': 'method',
                },
              },
              routing: {
                channels: ['http'],
                events: ['http.response', 'http.error'],
              },
            },
          ],
        },
        sampling: {
          successRate: 0.5,
          errorRate: 1,
          slowRequests: {
            thresholdMs: 3000,
            rate: 1,
            level: 'warn',
          },
        },
        redaction: {
          profile: 'strict',
        },
        service: {
          name: 'orders-api',
          version: '1.0.0',
          environment: 'production',
        },
      },
    },
    {
      id: 'otlp-collector',
      name: 'Send to OTLP Collector',
      description:
        'Forward logs to an OTLP/HTTP collector with gzip compression, resource attributes, and bearer-token env wiring.',
      enables: [
        'OTLP/HTTP delivery with collector-friendly defaults',
        'Resource attributes and scope metadata for downstream pipelines',
        'OTLP_TOKEN bearer auth placeholder for secured collectors',
      ],
      config: {
        preset: 'service',
        level: 'info',
        schemaProfile: 'otel-flat',
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          otlp: [
            {
              id: 'otlp-collector',
              url: 'https://otel-collector.internal:4318/v1/logs',
              protocol: 'http/json',
              compression: 'gzip',
              auth: {
                type: 'bearer',
                tokenEnv: 'OTLP_TOKEN',
              },
              resourceAttributes: {
                'service.name': 'orders-api',
                'deployment.environment': 'production',
                'service.namespace': 'payments',
              },
              scopeName: 'plugcore.logging',
              scopeVersion: '1.0.0',
              routing: {
                channels: ['http'],
                events: ['http.response', 'http.error'],
              },
            },
          ],
        },
        sampling: {
          successRate: 0.35,
          errorRate: 1,
          slowRequests: {
            thresholdMs: 3000,
            rate: 1,
            level: 'warn',
          },
        },
        redaction: {
          profile: 'strict',
        },
        service: {
          name: 'orders-api',
          version: '1.0.0',
          environment: 'production',
        },
      },
    },
    {
      id: 'compliance-audit',
      name: 'Compliance Audit',
      description:
        'Enable the audit channel with stricter redaction and dedicated rolling files for operators who need a durable local audit trail.',
      enables: [
        'Dedicated audit channel with request, response, and error coverage',
        'Strict redaction tuned for compliance-sensitive fields',
        'Rolling local file output for both standard and audit logs',
      ],
      config: {
        preset: 'service',
        level: 'info',
        outputs: {
          stdout: {
            enabled: false,
            format: 'json',
          },
          file: {
            enabled: true,
            path: './logs/service.log',
            frequency: 'daily',
            maxFiles: 14,
          },
        },
        redaction: {
          profile: 'strict',
        },
        audit: {
          enabled: true,
          preset: 'compliance',
          include: {
            request: true,
            response: true,
            error: true,
          },
          outputs: {
            file: {
              enabled: true,
              path: './logs/compliance-audit.log',
              frequency: 'daily',
              maxFiles: 30,
            },
          },
          capture: {
            request: {
              enabled: true,
              headers: true,
              body: false,
            },
            response: {
              enabled: true,
              headers: true,
              body: false,
            },
            error: {
              enabled: true,
              includeStack: true,
            },
          },
          redaction: {
            profile: 'strict',
            headers: ['authorization', 'cookie', 'set-cookie', 'x-api-key', 'x-session-id'],
            queryParams: ['token', 'secret', 'password', 'ssn'],
            bodyFields: ['password', 'ssn', 'cardNumber', 'creditCard'],
          },
        },
        service: {
          name: 'orders-api',
          version: '1.0.0',
          environment: 'production',
        },
      },
    },
    {
      id: 'high-volume-production',
      name: 'High-Volume Production',
      description:
        'Use aggressive sampling, larger delivery buffers, spillover, and multiple remote outputs for busy production workloads.',
      enables: [
        'Aggressive success sampling with full error coverage',
        'Disk-backed spillover for prolonged downstream pressure',
        'Multiple remote outputs for hot and cold log paths',
      ],
      config: {
        preset: 'high-volume',
        level: 'info',
        schemaProfile: 'ecs',
        outputs: {
          stdout: {
            enabled: true,
            format: 'json',
          },
          http: [
            {
              id: 'datadog-primary',
              profile: 'datadog',
              url: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
              compression: 'gzip',
              datadog: {
                apiKeyEnv: 'DD_API_KEY',
                source: 'plugcore',
                tags: ['team:platform', 'env:production'],
              },
              routing: {
                channels: ['http'],
                events: ['http.response', 'http.error'],
                outcomes: ['success', 'failure'],
              },
            },
          ],
          otlp: [
            {
              id: 'otlp-cold-storage',
              url: 'https://otel-collector.internal:4318/v1/logs',
              protocol: 'http/json',
              compression: 'gzip',
              auth: {
                type: 'bearer',
                tokenEnv: 'OTLP_TOKEN',
              },
              resourceAttributes: {
                'service.name': 'orders-api',
                'deployment.environment': 'production',
              },
              routing: {
                channels: ['http'],
                events: ['http.error'],
                outcomes: ['failure'],
              },
            },
          ],
        },
        delivery: {
          queue: {
            maxItems: 20000,
            overflow: 'drop-oldest',
            blockTimeoutMs: 150,
          },
          batch: {
            maxItems: 500,
            flushIntervalMs: 1000,
          },
          retry: {
            maxAttempts: 5,
            initialDelayMs: 1000,
            maxDelayMs: 30000,
            statusCodes: [429, 500, 502, 503, 504],
          },
          spillover: {
            enabled: true,
            path: './data/logging-spillover',
            maxItems: 200000,
            maxBytes: 536870912,
            purgeOnStartup: false,
          },
        },
        sampling: {
          successRate: 0.05,
          errorRate: 1,
          slowRequests: {
            thresholdMs: 5000,
            rate: 0.25,
            level: 'warn',
          },
        },
        redaction: {
          profile: 'strict',
        },
        service: {
          name: 'orders-api',
          version: '1.0.0',
          environment: 'production',
        },
      },
    },
  ];

  recipes.forEach(assertValidRecipe);
  return recipes;
}

function assertValidRecipe(recipe: BuiltInConfigRecipe): void {
  const validation = validatePluginConfig('logging', recipe.config);
  if (validation.valid) {
    return;
  }

  const details = validation.errors
    .map((error) => `${error.path}: ${error.message}`)
    .join('; ');

  throw new Error(`Built-in recipe "${recipe.id}" is invalid: ${details}`);
}

function cloneRecipe(recipe: BuiltInConfigRecipe): BuiltInConfigRecipe {
  return {
    ...recipe,
    enables: [...recipe.enables],
    config: cloneValue(recipe.config),
  };
}
