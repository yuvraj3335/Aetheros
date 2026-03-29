import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import type { HealthTransitionTracker } from '../plugins/logging/delivery-metrics.js';
import type { PluginRegistry } from '../plugins/registry.js';
import type { RuleMatchStats } from '../rules/engine.js';

export interface HealthServiceContext {
  registry: PluginRegistry;
  getUptime: () => number;
}

export interface PluginServiceContext {
  registry: PluginRegistry;
  config?: PlugCoreConfig;
}

export interface ConfigHistoryServiceContext {
  registry: PluginRegistry;
}

export interface RulesServiceContext {
  registry: PluginRegistry;
  config?: PlugCoreConfig;
  getRules: () => RuleConfig[];
  setRules: (rules: RuleConfig[]) => void;
  ruleEngineUpdater?: (rules: RuleConfig[]) => Promise<void> | void;
  getRuleStats?: () => RuleMatchStats[];
}

export interface EventsServiceContext {
  registry: PluginRegistry;
}

export interface ConfigServiceContext {
  registry: PluginRegistry;
  config?: PlugCoreConfig;
  getRules: () => RuleConfig[];
  proxyConfigUpdater?: (proxyConfig: Partial<PlugCoreConfig['proxy']>) => Promise<void> | void;
}

export interface MetricsServiceContext {
  registry: PluginRegistry;
  metricsTracker: HealthTransitionTracker;
  getUptime: () => number;
}

export type UiServiceContext = Record<string, never>;
