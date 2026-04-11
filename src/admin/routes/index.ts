import type { FastifyInstance } from 'fastify';
import type { AdminConfig } from '../../config/schema.js';
import type { AdminLifecycleTracker } from '../lifecycle.js';
import { registerAdminOidcRoutes } from '../oidc-auth.js';
import type { AdminServices } from '../services/index.js';
import { registerConfigRoutes } from './config.js';
import { registerEventRoutes } from './events.js';
import { registerHealthRoutes } from './health.js';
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
    getAdminConfig?: () => AdminConfig | undefined;
  } = {},
): void {
  registerAdminControlPlaneRoutes(app, services);
  registerAdminOperatorSurfaceRoutes(app, services, lifecycleTracker, options);
}

export function registerAdminControlPlaneRoutes(
  app: FastifyInstance,
  services: AdminServices,
): void {
  registerHealthRoutes(app, services.health);
  registerMetricsRoutes(app, services.metrics);
  registerEventRoutes(app, services.events);
  registerPluginRoutes(app, {
    plugins: services.plugins,
    configHistory: services.configHistory,
  });
  registerRecipeRoutes(app, services.recipes);
  registerConfigRoutes(app, services.config);
  registerRulesRoutes(app, services.rules);
}

export function registerAdminOperatorSurfaceRoutes(
  app: FastifyInstance,
  services: Pick<AdminServices, 'ui' | 'sse'>,
  lifecycleTracker: AdminLifecycleTracker,
  options: {
    getAdminConfig?: () => AdminConfig | undefined;
  } = {},
): void {
  if (options.getAdminConfig) {
    registerAdminOidcRoutes(app, {
      getAdminConfig: options.getAdminConfig,
    });
  }

  registerUiRoutes(app, services.ui, {
    getAdminConfig: options.getAdminConfig,
  });
  registerSseRoutes(app, services.sse, {
    getAdminConfig: options.getAdminConfig,
    registerLongLivedConnection: (close) => lifecycleTracker.registerLongLivedConnection(close),
  });
}
