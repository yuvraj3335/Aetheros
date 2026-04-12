import type { PlugContext } from './context.js';
import type { AetherosConfig } from '../config/schema.js';
import {
  mergeLoggingConfig,
  normalizeConfig,
  type LoggingConfig,
} from '../plugins/logging.plugin.js';
import { getLoggingBaseConfig as getSharedLoggingBaseConfig } from '../plugins/logging/base-config.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import type { PluginRegistry } from '../plugins/registry.js';
import type { RuntimeMetricsRecorder } from '../telemetry/runtime-metrics.js';

export interface LoggingBodyCapturePolicy {
  maxSize: number;
  excludeContentTypes: string[];
}

export interface LoggingRuntimePolicyShape {
  capture: {
    request: {
      enabled: boolean;
      body: boolean;
    };
    response: {
      enabled: boolean;
      body: boolean;
    };
    body: LoggingBodyCapturePolicy;
  };
  audit: {
    enabled: boolean;
    include: {
      request: boolean;
      response: boolean;
    };
    capture: {
      request: {
        enabled: boolean;
        body: boolean;
      };
      response: {
        enabled: boolean;
        body: boolean;
      };
      body: LoggingBodyCapturePolicy;
    };
  };
}

export interface ServerLoggingState {
  registry: PluginRegistry;
  config?: AetherosConfig;
  runtimeMetrics?: RuntimeMetricsRecorder | null;
  policyCache?: LoggingPolicyResolutionCache | null;
}

interface RuleDeliveryStateShape {
  delivery?: {
    outputs?: Array<{
      channel?: unknown;
    }>;
  };
}

const DEFAULT_MAX_REQUEST_BODY_BYTES = 1024 * 1024;
const DEFAULT_POLICY_CACHE_ENTRIES = 512;
const BASE_POLICY_CACHE_KEY = '__base__';

export class LoggingPolicyResolutionCache {
  private readonly maxEntries: number;
  private readonly entries = new Map<string, LoggingRuntimePolicyShape>();
  private readonly overrideTokens = new WeakMap<object, string>();
  private currentBaseConfigToken: string | null = null;

  constructor(maxEntries = DEFAULT_POLICY_CACHE_ENTRIES) {
    this.maxEntries = Number.isInteger(maxEntries) && maxEntries > 0
      ? maxEntries
      : DEFAULT_POLICY_CACHE_ENTRIES;
  }

  syncBaseConfigToken(token: string): void {
    if (this.currentBaseConfigToken === token) {
      return;
    }

    this.currentBaseConfigToken = token;
    this.entries.clear();
  }

  get(override: PluginConfig | null | undefined): LoggingRuntimePolicyShape | undefined {
    const key = this.getOverrideToken(override);
    const cached = this.entries.get(key);
    if (!cached) {
      return undefined;
    }

    // Refresh insertion order so the oldest untouched entry becomes the next eviction candidate.
    this.entries.delete(key);
    this.entries.set(key, cached);
    return cached;
  }

  set(
    override: PluginConfig | null | undefined,
    policy: LoggingRuntimePolicyShape,
  ): void {
    const key = this.getOverrideToken(override);
    if (this.entries.has(key)) {
      this.entries.delete(key);
    }

    this.entries.set(key, policy);
    while (this.entries.size > this.maxEntries) {
      const oldestKey = this.entries.keys().next().value;
      if (oldestKey === undefined) {
        return;
      }
      this.entries.delete(oldestKey);
    }
  }

  clear(): void {
    this.currentBaseConfigToken = null;
    this.entries.clear();
  }

  private getOverrideToken(override: PluginConfig | null | undefined): string {
    if (!override || isEmptyPluginConfig(override)) {
      return BASE_POLICY_CACHE_KEY;
    }

    if (typeof override === 'object') {
      const cachedToken = this.overrideTokens.get(override);
      if (cachedToken) {
        return cachedToken;
      }

      const token = stableSerializeConfig(override);
      this.overrideTokens.set(override, token);
      return token;
    }

    return stableSerializeConfig(override);
  }
}

export function mergeRequestPluginConfig(
  pluginName: string,
  baseConfig: PluginConfig,
  override: PluginConfig | null | undefined,
): PluginConfig {
  if (!override) {
    return { ...baseConfig };
  }

  if (pluginName === 'logging') {
    return mergeLoggingConfig(baseConfig, override);
  }

  return { ...baseConfig, ...override };
}

export function getLoggingBaseConfig(state: ServerLoggingState): PluginConfig {
  return getSharedLoggingBaseConfig(state.registry, state.config);
}

export function applyAuditEnabledOverride(
  policy: LoggingRuntimePolicyShape,
  auditEnabledOverride: unknown,
): LoggingRuntimePolicyShape {
  if (typeof auditEnabledOverride !== 'boolean') {
    return policy;
  }

  return {
    ...policy,
    audit: {
      ...policy.audit,
      enabled: auditEnabledOverride,
    },
  };
}

function hasAuditDeliveryRule(ctx: Pick<PlugContext, 'state'>): boolean {
  const selectedRule = ctx.state.get('_pluginRule.logging') as RuleDeliveryStateShape | undefined;
  const outputs = selectedRule?.delivery?.outputs;

  return Array.isArray(outputs)
    && outputs.some((output) => (output?.channel ?? 'default') === 'audit');
}

export function applyAuditStateOverrides(
  ctx: Pick<PlugContext, 'state'>,
  policy: LoggingRuntimePolicyShape,
): LoggingRuntimePolicyShape {
  const auditEnabledOverride = ctx.state.get('_logging.audit.enabled');
  if (typeof auditEnabledOverride === 'boolean') {
    return applyAuditEnabledOverride(policy, auditEnabledOverride);
  }

  if (!hasAuditDeliveryRule(ctx)) {
    return policy;
  }

  return applyAuditEnabledOverride(policy, true);
}

export function collectRequestBodyCapturePolicies(policy: LoggingRuntimePolicyShape): LoggingBodyCapturePolicy[] {
  const capturePolicies: LoggingBodyCapturePolicy[] = [];

  if (policy.capture.request.enabled && policy.capture.request.body) {
    capturePolicies.push(policy.capture.body);
  }

  if (policy.audit.enabled && policy.audit.include.request && policy.audit.capture.request.enabled && policy.audit.capture.request.body) {
    capturePolicies.push(policy.audit.capture.body);
  }

  return capturePolicies;
}

export function collectResponseBodyCapturePolicies(policy: LoggingRuntimePolicyShape): LoggingBodyCapturePolicy[] {
  const capturePolicies: LoggingBodyCapturePolicy[] = [];

  if (policy.capture.response.enabled && policy.capture.response.body) {
    capturePolicies.push(policy.capture.body);
  }

  if (policy.audit.enabled && policy.audit.include.response && policy.audit.capture.response.enabled && policy.audit.capture.response.body) {
    capturePolicies.push(policy.audit.capture.body);
  }

  return capturePolicies;
}

export function resolveMaxRequestBodyBytes(configuredLimit: number | undefined): number {
  return typeof configuredLimit === 'number' && Number.isInteger(configuredLimit) && configuredLimit > 0
    ? configuredLimit
    : DEFAULT_MAX_REQUEST_BODY_BYTES;
}

export function shouldCaptureLoggingResponseBody(policy: LoggingRuntimePolicyShape): boolean {
  return (policy.capture.response.enabled && policy.capture.response.body)
    || (
      policy.audit.enabled
      && policy.audit.include.response
      && policy.audit.capture.response.enabled
      && policy.audit.capture.response.body
    );
}

export function resolveResponseBodyCaptureLimit(policy: LoggingRuntimePolicyShape): number | undefined {
  const capturePolicies = collectResponseBodyCapturePolicies(policy);
  if (capturePolicies.length === 0) {
    return undefined;
  }

  return Math.max(...capturePolicies.map((capturePolicy) => capturePolicy.maxSize));
}

export function resolveCachedLoggingPolicy(
  ctx: PlugContext,
  plugins: Plugin[],
  overrides: Map<string, PluginConfig | null>,
  state: ServerLoggingState,
): LoggingRuntimePolicyShape | null {
  if (!plugins.some((plugin) => plugin.metadata.name === 'logging')) {
    return null;
  }

  const cachedPolicy = ctx.state.get('_pluginPolicy.logging') as LoggingRuntimePolicyShape | undefined;
  if (cachedPolicy) {
    state.runtimeMetrics?.recordPolicyCacheLookup(true);
    return cachedPolicy;
  }

  const override = overrides.get('logging');
  const policyCache = state.policyCache ?? null;
  const baseConfigToken = resolveLoggingBaseConfigToken(state);
  policyCache?.syncBaseConfigToken(baseConfigToken);

  const sharedPolicy = policyCache?.get(override);
  if (sharedPolicy) {
    state.runtimeMetrics?.recordPolicyCacheLookup(true);
    ctx.state.set('_pluginPolicy.logging', sharedPolicy);
    return sharedPolicy;
  }

  state.runtimeMetrics?.recordPolicyCacheLookup(false);

  const effectiveConfig = (ctx.state.get('_pluginConfig.logging') as PluginConfig | undefined)
    ?? mergeRequestPluginConfig(
      'logging',
      getLoggingBaseConfig(state),
      override,
    );
  const policy = normalizeConfig(effectiveConfig as LoggingConfig) as LoggingRuntimePolicyShape;
  policyCache?.set(override, policy);
  ctx.state.set('_pluginPolicy.logging', policy);
  return policy;
}

export function resolveEffectiveTraceHeaderPriority(
  override: PluginConfig | null | undefined,
  state: ServerLoggingState,
): string[] | undefined {
  const effectiveConfig = mergeRequestPluginConfig(
    'logging',
    getLoggingBaseConfig(state),
    override,
  ) as Record<string, unknown>;

  const trace = effectiveConfig.trace as { headerPriority?: string[] } | undefined;
  return Array.isArray(trace?.headerPriority) && trace.headerPriority.every((header) => typeof header === 'string')
    ? [...trace.headerPriority]
    : undefined;
}

function isEmptyPluginConfig(value: PluginConfig): boolean {
  return typeof value === 'object'
    && !Array.isArray(value)
    && Object.keys(value).length === 0;
}

function resolveLoggingBaseConfigToken(state: ServerLoggingState): string {
  if (state.registry.get('logging')) {
    return `registry:${state.registry.getConfigGeneration('logging')}`;
  }

  const configuredLogging = state.config?.plugins.logging?.config;
  return `config:${stableSerializeConfig(configuredLogging ?? null)}`;
}

function stableSerializeConfig(value: unknown): string {
  if (value === null || value === undefined) {
    return 'null';
  }

  if (Array.isArray(value)) {
    return `[${value.map((entry) => stableSerializeConfig(entry)).join(',')}]`;
  }

  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([left], [right]) => left.localeCompare(right));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${stableSerializeConfig(entry)}`).join(',')}}`;
  }

  return JSON.stringify(value);
}
