import type { Logger } from 'pino';
import type { PlugCoreConfig, RuleConfig } from '../config/schema.js';
import type { PluginRegistry } from '../plugins/registry.js';

export interface AdminContext {
  registry: PluginRegistry;
  config?: PlugCoreConfig;
  logger?: Logger;
  ruleEngineUpdater?: (rules: RuleConfig[]) => void;
  getRules: () => RuleConfig[];
  setRules: (rules: RuleConfig[]) => void;
  proxyConfigUpdater?: (proxyConfig: Partial<PlugCoreConfig['proxy']>) => Promise<void> | void;
  getUptime: () => number;
}
