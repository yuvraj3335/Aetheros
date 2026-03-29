import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import type { ILoggingPluginRuntime, IPluginCatalog } from './interfaces/plugins.js';
import type { HealthTransitionTracker } from '../plugins/logging/delivery-metrics.js';
import type { RuleMatchStats } from '../rules/engine.js';

export interface HealthServiceContext {
  plugins: IPluginCatalog;
  getUptime: () => number;
}

export interface PluginServiceContext {
  plugins: IPluginCatalog;
  config?: PlugCoreConfig;
}

export interface ConfigHistoryServiceContext {
  plugins: IPluginCatalog;
}

export interface RulesServiceContext {
  plugins: IPluginCatalog;
  logging: ILoggingPluginRuntime | null;
  config?: PlugCoreConfig;
  getRules: () => RuleConfig[];
  setRules: (rules: RuleConfig[]) => void;
  ruleEngineUpdater?: (rules: RuleConfig[]) => Promise<void> | void;
  getRuleStats?: () => RuleMatchStats[];
}

export interface EventsServiceContext {
  logging: ILoggingPluginRuntime | null;
}

export interface ConfigServiceContext {
  plugins: IPluginCatalog;
  config?: PlugCoreConfig;
  getRules: () => RuleConfig[];
  proxyConfigUpdater?: (proxyConfig: Partial<PlugCoreConfig['proxy']>) => Promise<void> | void;
}

export interface MetricsServiceContext {
  logging: ILoggingPluginRuntime | null;
  metricsTracker: HealthTransitionTracker;
  getUptime: () => number;
}

export type UiServiceContext = Record<string, never>;
