import type { AetherosConfig, RuleConfig } from '../config/schema.js';
import type { RequestMetricsSource } from '../core/request-metrics.js';
import { RuntimeMetricsCollector, type RuntimeMetricsRecorder } from '../telemetry/runtime-metrics.js';
import { createAdminPluginCatalog, type PluginRuntimeSource } from '../plugins/admin-plugin-catalog.js';
import { HealthTransitionTracker } from '../plugins/logging/delivery-metrics.js';
import type { RuleMatchStats } from '../rules/engine.js';
import type { RuleSnapshot } from './context.js';
import { asLoggingPluginRuntime, type IPluginCatalog } from './interfaces/plugins.js';
import { createAdminKeyStore, type AdminKeyStore } from './key-store.js';
import { createAdminServices, type AdminServices } from './services/index.js';

export interface AdminBootstrapOptions {
  plugins?: IPluginCatalog;
  registry?: PluginRuntimeSource;
  config?: AetherosConfig;
  keyStore?: AdminKeyStore;
  upstreamReachabilityGetter?: () => boolean | null;
  maxRules?: number;
  ruleEngineUpdater?: (rules: RuleConfig[]) => Promise<void> | void;
  rulesGetter?: () => RuleConfig[];
  ruleSnapshotGetter?: () => RuleSnapshot;
  ruleStatsGetter?: () => RuleMatchStats[];
  ruleMatchTester?: (ctx: { path: string; method: string; headers: Record<string, string>; clientIp: string }) => string[];
  proxyConfigUpdater?: (proxyConfig: Partial<AetherosConfig['proxy']>) => Promise<void> | void;
  requestMetrics?: RequestMetricsSource | null;
  runtimeMetrics?: RuntimeMetricsRecorder | null;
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
  const keyStore = options.keyStore ?? createAdminKeyStore();
  const runtimeMetrics = options.runtimeMetrics ?? new RuntimeMetricsCollector();
  let localRules = options.ruleSnapshotGetter
    ? [...options.ruleSnapshotGetter().rules]
    : options.rulesGetter
      ? [...options.rulesGetter()]
      : [...(options.config?.rules ?? [])];
  const metricsTracker = new HealthTransitionTracker();
  const getRules = () => (
    options.rulesGetter
      ? options.rulesGetter()
      : options.ruleSnapshotGetter
        ? options.ruleSnapshotGetter().rules
        : localRules
  );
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
      audit: {
        adminConfig: options.config?.admin,
      },
      keys: {
        keyStore,
        rotationGracePeriodMs: options.config?.admin.keys?.rotationGracePeriodMs,
      },
      health: {
        plugins,
        getUptime,
        getUpstreamReachability: options.upstreamReachabilityGetter,
      },
      config: {
        plugins,
        config: options.config,
        runtimeMetrics,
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
        requestMetrics: options.requestMetrics,
        runtimeMetrics,
      },
      plugins: {
        plugins,
        config: options.config,
        runtimeMetrics,
      },
      rules: {
        plugins,
        logging,
        config: options.config,
        maxRules: options.maxRules ?? options.config?.server.maxRules,
        runtimeMetrics,
        getRules,
        getRuleSnapshot: options.ruleSnapshotGetter
          ? () => {
            const snapshot = options.ruleSnapshotGetter?.();
            return snapshot
              ? {
                rules: [...snapshot.rules],
                stats: [...snapshot.stats],
              }
              : { rules: [], stats: [] };
          }
          : undefined,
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
