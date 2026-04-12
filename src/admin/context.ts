import type { AetherosConfig, RuleConfig } from '../config/schema.js';
import type { ILoggingPluginRuntime, IPluginCatalog } from './interfaces/plugins.js';
import type { HealthTransitionTracker } from '../plugins/logging/delivery-metrics.js';
import type { RuleMatchStats } from '../rules/engine.js';
import type { AdminKeyStore } from './key-store.js';
import type { RequestMetricsSource } from '../core/request-metrics.js';
import type { RuntimeMetricsRecorder } from '../telemetry/runtime-metrics.js';
import type { MutationQueue } from './services/mutation-queue.js';

export interface RuleSnapshot {
  rules: RuleConfig[];
  stats: RuleMatchStats[];
}

export interface AuditServiceContext {
  adminConfig?: AetherosConfig['admin'];
}

export interface HealthServiceContext {
  plugins: IPluginCatalog;
  getUptime: () => number;
  getUpstreamReachability?: () => boolean | null;
}

export interface PluginServiceContext {
  plugins: IPluginCatalog;
  config?: AetherosConfig;
  runtimeMetrics?: RuntimeMetricsRecorder | null;
  mutationQueue?: MutationQueue;
}

export interface KeysServiceContext {
  keyStore: AdminKeyStore;
  rotationGracePeriodMs?: number;
}

export interface ConfigHistoryServiceContext {
  plugins: IPluginCatalog;
}

export interface RulesServiceContext {
  plugins: IPluginCatalog;
  logging: ILoggingPluginRuntime | null;
  config?: AetherosConfig;
  maxRules?: number;
  runtimeMetrics?: RuntimeMetricsRecorder | null;
  mutationQueue?: MutationQueue;
  getRules: () => RuleConfig[];
  getRuleSnapshot?: () => RuleSnapshot;
  setRules: (rules: RuleConfig[]) => void;
  ruleEngineUpdater?: (rules: RuleConfig[]) => Promise<void> | void;
  getRuleStats?: () => RuleMatchStats[];
}

export interface EventsServiceContext {
  logging: ILoggingPluginRuntime | null;
}

export interface ConfigServiceContext {
  plugins: IPluginCatalog;
  config?: AetherosConfig;
  runtimeMetrics?: RuntimeMetricsRecorder | null;
  getRules: () => RuleConfig[];
  proxyConfigUpdater?: (proxyConfig: Partial<AetherosConfig['proxy']>) => Promise<void> | void;
}

export interface MetricsServiceContext {
  logging: ILoggingPluginRuntime | null;
  metricsTracker: HealthTransitionTracker;
  getUptime: () => number;
  requestMetrics?: RequestMetricsSource | null;
  runtimeMetrics?: RuntimeMetricsRecorder | null;
  mutationQueue?: MutationQueue;
}

export type UiServiceContext = Record<string, never>;
