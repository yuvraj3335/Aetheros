import Fastify, { type FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import type { AdminConfig } from '../config/schema.js';
import { registerApiErrorHandling } from './api-errors.js';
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
  registerApiErrorHandling(app, options.logger, {
    notFoundMessage: 'Admin API route not found',
  });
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
