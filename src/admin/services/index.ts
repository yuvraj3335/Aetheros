import type {
  AuditServiceContext,
  ConfigHistoryServiceContext,
  ConfigServiceContext,
  EventsServiceContext,
  HealthServiceContext,
  KeysServiceContext,
  MetricsServiceContext,
  PluginServiceContext,
  RulesServiceContext,
  UiServiceContext,
} from '../context.js';
import { createAuditService, type AuditService } from './audit.js';
import {
  createConfigHistoryService,
  type ConfigHistoryService,
} from './config-history.js';
import { createConfigService, type ConfigService } from './config.js';
import { createEventsService, type EventsService } from './events.js';
import { createHealthService, type HealthService } from './health.js';
import { createKeysService, type KeysService } from './keys.js';
import { createMetricsService, type MetricsService } from './metrics.js';
import { createMutationQueue } from './mutation-queue.js';
import { createPluginService, type PluginService } from './plugins.js';
import { createRecipesService, type RecipesService } from './recipes.js';
import { createRulesService, type RulesService } from './rules.js';
import { createSseService, type SseService } from './sse.js';
import { createUiService, type UiService } from './ui.js';

export interface AdminServices {
  audit: AuditService;
  keys: KeysService;
  health: HealthService;
  config: ConfigService;
  configHistory: ConfigHistoryService;
  events: EventsService;
  metrics: MetricsService;
  plugins: PluginService;
  recipes: RecipesService;
  rules: RulesService;
  sse: SseService;
  ui: UiService;
}

export interface AdminServiceContexts {
  audit: AuditServiceContext;
  keys: KeysServiceContext;
  health: HealthServiceContext;
  config: ConfigServiceContext;
  configHistory: ConfigHistoryServiceContext;
  events: EventsServiceContext;
  metrics: MetricsServiceContext;
  plugins: PluginServiceContext;
  rules: RulesServiceContext;
  ui?: UiServiceContext;
}

export function createAdminServices(contexts: AdminServiceContexts): AdminServices {
  const mutationQueue = createMutationQueue();
  const audit = createAuditService(contexts.audit);
  const keys = createKeysService(contexts.keys);
  const configHistory = createConfigHistoryService(contexts.configHistory);
  const health = createHealthService(contexts.health);
  const config = createConfigService(contexts.config);
  const events = createEventsService(contexts.events);
  const metrics = createMetricsService({
    ...contexts.metrics,
    mutationQueue,
  });
  const plugins = createPluginService({
    ...contexts.plugins,
    mutationQueue,
  }, configHistory);
  const recipes = createRecipesService(plugins);
  const rules = createRulesService({
    ...contexts.rules,
    mutationQueue,
  });
  const ui = createUiService();

  return {
    audit,
    keys,
    health,
    config,
    configHistory,
    events,
    metrics,
    plugins,
    recipes,
    rules,
    sse: createSseService({
      health,
      events,
      metrics,
      plugins,
      rules,
    }),
    ui,
  };
}
