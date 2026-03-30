import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import { createAdminPluginCatalog, type PluginRuntimeSource } from '../plugins/admin-plugin-catalog.js';
import { HealthTransitionTracker } from '../plugins/logging/delivery-metrics.js';
import type { RuleMatchStats } from '../rules/engine.js';
import { asLoggingPluginRuntime, type IPluginCatalog } from './interfaces/plugins.js';
import { createAdminServices, type AdminServices } from './services/index.js';

export interface AdminBootstrapOptions {
  plugins?: IPluginCatalog;
  registry?: PluginRuntimeSource;
  config?: PlugCoreConfig;
  ruleEngineUpdater?: (rules: RuleConfig[]) => Promise<void> | void;
  rulesGetter?: () => RuleConfig[];
  ruleStatsGetter?: () => RuleMatchStats[];
  ruleMatchTester?: (ctx: { path: string; method: string; headers: Record<string, string>; clientIp: string }) => string[];
  proxyConfigUpdater?: (proxyConfig: Partial<PlugCoreConfig['proxy']>) => Promise<void> | void;
}

export interface AdminBootstrapResult {
  plugins: IPluginCatalog;
  services: AdminServices;
}

export function createAdminBootstrap(
  options: AdminBootstrapOptions,
  startTime = Date.now(),
): AdminBootstrapResult {
  const plugins = resolveAdminPluginCatalog(options);
  let localRules = options.rulesGetter
    ? [...options.rulesGetter()]
    : [...(options.config?.rules ?? [])];
  const metricsTracker = new HealthTransitionTracker();
  const getRules = () => (options.rulesGetter ? options.rulesGetter() : localRules);
  const setRules = (rules: RuleConfig[]) => {
    localRules = [...rules];
    if (options.config) {
      options.config.rules = [...rules];
    }
  };
  const getUptime = () => Date.now() - startTime;
  const logging = asLoggingPluginRuntime(plugins.get('logging'));

  return {
    plugins,
    services: createAdminServices({
      health: {
        plugins,
        getUptime,
      },
      config: {
        plugins,
        config: options.config,
        getRules,
        proxyConfigUpdater: options.proxyConfigUpdater,
      },
      configHistory: {
        plugins,
      },
      events: {
        logging,
      },
      metrics: {
        logging,
        metricsTracker,
        getUptime,
      },
      plugins: {
        plugins,
        config: options.config,
      },
      rules: {
        plugins,
        logging,
        config: options.config,
        getRules,
        setRules,
        ruleEngineUpdater: options.ruleEngineUpdater,
        getRuleStats: options.ruleStatsGetter,
      },
      ui: {},
    }),
  };
}

export function resolveAdminPluginCatalog(options: Pick<AdminBootstrapOptions, 'plugins' | 'registry'>): IPluginCatalog {
  if (options.plugins) {
    return options.plugins;
  }

  if (options.registry) {
    return createAdminPluginCatalog(options.registry);
  }

  throw new Error('AdminServer requires either plugins or registry');
}
