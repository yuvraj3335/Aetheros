import type { FastifyInstance } from 'fastify';
import type { AdminConfig } from '../../config/schema.js';
import type { AdminAuditLog } from '../audit-log.js';
import type { AdminLifecycleTracker } from '../lifecycle.js';
import { registerAdminOidcRoutes } from '../oidc-auth.js';
import type { AdminServices } from '../services/index.js';
import { registerAuditRoutes } from './audit.js';
import { registerConfigRoutes } from './config.js';
import { registerEventRoutes } from './events.js';
import { registerHealthRoutes } from './health.js';
import { registerKeyRoutes } from './keys.js';
import { registerMetricsRoutes } from './metrics.js';
import { registerPluginRoutes } from './plugins.js';
import { registerRecipeRoutes } from './recipes.js';
import { registerRulesRoutes } from './rules.js';
import { registerSseRoutes } from './sse.js';
import { registerUiRoutes } from './ui.js';

export function registerAdminRoutes(
  app: FastifyInstance,
  services: AdminServices,
  lifecycleTracker: AdminLifecycleTracker,
  options: {
    auditLog?: AdminAuditLog;
    getAdminConfig?: () => AdminConfig | undefined;
    getAdminOidcSessionNamespace?: () => string;
  } = {},
): void {
  registerAdminControlPlaneRoutes(app, services, options);
  registerAdminOperatorSurfaceRoutes(app, services, lifecycleTracker, options);
}

export function registerAdminControlPlaneRoutes(
  app: FastifyInstance,
  services: AdminServices,
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  registerAuditRoutes(app, services.audit);
  registerKeyRoutes(app, services.keys, {
    auditLog: options.auditLog,
  });
  registerHealthRoutes(app, services.health);
  registerMetricsRoutes(app, services.metrics, {
    auditLog: options.auditLog,
  });
  registerEventRoutes(app, {
    events: services.events,
    plugins: services.plugins,
  }, {
    auditLog: options.auditLog,
  });
  registerPluginRoutes(app, {
    plugins: services.plugins,
    configHistory: services.configHistory,
  }, {
    auditLog: options.auditLog,
  });
  registerRecipeRoutes(app, {
    recipes: services.recipes,
    plugins: services.plugins,
  }, {
    auditLog: options.auditLog,
  });
  registerConfigRoutes(app, services.config, {
    auditLog: options.auditLog,
  });
  registerRulesRoutes(app, services.rules, {
    auditLog: options.auditLog,
  });
}

export function registerAdminOperatorSurfaceRoutes(
  app: FastifyInstance,
  services: Pick<AdminServices, 'ui' | 'sse'>,
  lifecycleTracker: AdminLifecycleTracker,
  options: {
    getAdminConfig?: () => AdminConfig | undefined;
    getAdminOidcSessionNamespace?: () => string;
  } = {},
): void {
  if (options.getAdminConfig) {
    registerAdminOidcRoutes(app, {
      getAdminConfig: options.getAdminConfig,
      sessionNamespace: options.getAdminOidcSessionNamespace?.() ?? 'admin-oidc',
    });
  }

  registerUiRoutes(app, services.ui, {
    getAdminConfig: options.getAdminConfig,
    getAdminOidcSessionNamespace: options.getAdminOidcSessionNamespace,
  });
  registerSseRoutes(app, services.sse, {
    getAdminConfig: options.getAdminConfig,
    registerLongLivedConnection: (close) => lifecycleTracker.registerLongLivedConnection(close),
  });
}
