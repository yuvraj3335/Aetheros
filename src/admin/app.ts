import Fastify, { type FastifyError, type FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import type { AdminConfig } from '../config/schema.js';
import { createAdminHttpsOptions, isAdminTlsEnabled, registerAdminSecurity } from './auth.js';
import { registerAdminHttpHardening, resolveAdminBodyLimit } from './http-hardening.js';
import type { AdminKeyStore } from './key-store.js';
import type { AdminLifecycleTracker } from './lifecycle.js';
import { registerAdminOpenApi } from './openapi.js';
import { registerOperatorUiStatic } from './ui-static.js';

export interface CreateAdminAppOptions {
  getAdminConfig: () => AdminConfig | undefined;
  getAdminKeyStore?: () => AdminKeyStore | undefined;
  getAdminOidcSessionNamespace?: () => string;
  logger?: Logger;
  lifecycleTracker: AdminLifecycleTracker;
}

export interface AdminAppRuntime {
  app: FastifyInstance;
  tlsEnabled: boolean;
}

export function createAdminApp(options: CreateAdminAppOptions): AdminAppRuntime {
  const httpsOptions = createAdminHttpsOptions(options.getAdminConfig());
  const tlsEnabled = isAdminTlsEnabled(options.getAdminConfig());
  const bodyLimit = resolveAdminBodyLimit(options.getAdminConfig());
  const app = Fastify({
    logger: false,
    bodyLimit,
    ajv: {
      customOptions: {
        removeAdditional: false,
      },
    },
    ...(httpsOptions ? { https: httpsOptions } : {}),
  });

  options.lifecycleTracker.attach(app.server);
  configureAdminValidationErrors(app, options.logger);
  registerAdminHttpHardening(app, {
    getAdminConfig: options.getAdminConfig,
    tlsEnabled,
  });
  registerAdminSecurity(app, {
    getAdminConfig: options.getAdminConfig,
    getAdminKeyStore: options.getAdminKeyStore,
    getAdminOidcSessionNamespace: options.getAdminOidcSessionNamespace,
    logger: options.logger,
  });
  registerAdminOpenApi(app);
  registerOperatorUiStatic(app);

  return {
    app,
    tlsEnabled,
  };
}

function configureAdminValidationErrors(
  app: FastifyInstance,
  logger?: Logger,
): void {
  app.setErrorHandler((error, request, reply) => {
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

    if (fastifyError.statusCode === 413 || fastifyError.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      reply.status(413).send({
        error: 'Payload Too Large',
      });
      return;
    }

    logger?.error?.({
      err: error,
      requestId: request.id,
      method: request.method,
      route: request.routeOptions.url,
      url: request.url,
    }, 'Unhandled admin API error');

    reply.status(500).send({
      error: 'Internal server error',
    });
  });
}
