import type { PlugContext } from '../../core/context.js';
import { createMasker, type Masker } from './masking.js';
import {
  compileLoggingProcessors,
  type CompiledLoggingProcessor,
} from './processors.js';
import {
  createChannelRuntime,
  createEmptyChannelRuntime,
  closeChannelRuntime,
  emptySamplingCounters,
  findRequestScopedRuntimeTopologyDifferences,
  formatRequestScopedRuntimeTopologyError,
} from './channel-runtime.js';
import { EventRingBuffer, resolveInspectorConfig } from './event-inspector.js';
import { hasRuleDeliveryTargetsForChannel } from './rule-delivery-intent.js';
import {
  mergeLoggingConfig,
  normalizeConfig,
  validateLoggingConfig,
} from './config-resolution.js';
import {
  buildLoggingRuntimeState,
  type SamplingCounters,
} from './runtime-state.js';
import { buildLoggingSimulatorState } from './simulation.js';
import { cloneValue } from './shared.js';
import type { LoggingPluginRuntimeState } from '../../shared/api-types.js';
import type {
  ChannelRuntime,
  LoggingConfig,
  RuntimePolicy,
} from './types.js';
import { buildRuleTemplateRuntimeOutputs } from './rule-delivery-intent.js';
import {
  buildDisabledInspectorStats,
  getSelectedLoggingRule,
} from './plugin-shared.js';

export interface LoggingPluginState {
  readonly defaultConfig: LoggingConfig;
  storedConfig: LoggingConfig;
  policy: RuntimePolicy;
  defaultRuntime: ChannelRuntime;
  auditRuntime: ChannelRuntime;
  defaultMasker: Masker | null;
  auditMasker: Masker | null;
  defaultProcessors: CompiledLoggingProcessor[];
  auditProcessors: CompiledLoggingProcessor[];
  defaultSamplingCounters: SamplingCounters;
  auditSamplingCounters: SamplingCounters;
  inspectorEnabled: boolean;
  eventBuffer: EventRingBuffer;
}

export function createLoggingPluginState(defaultConfig?: LoggingConfig): LoggingPluginState {
  const baseConfig = cloneValue(defaultConfig ?? {});
  return {
    defaultConfig: baseConfig,
    storedConfig: cloneValue(baseConfig),
    policy: normalizeConfig(baseConfig),
    defaultRuntime: createEmptyChannelRuntime(),
    auditRuntime: createEmptyChannelRuntime(),
    defaultMasker: null,
    auditMasker: null,
    defaultProcessors: [],
    auditProcessors: [],
    defaultSamplingCounters: emptySamplingCounters(),
    auditSamplingCounters: emptySamplingCounters(),
    inspectorEnabled: true,
    eventBuffer: new EventRingBuffer(),
  };
}

export async function resetLoggingPluginState(state: LoggingPluginState): Promise<void> {
  await Promise.all([
    closeChannelRuntime(state.defaultRuntime),
    closeChannelRuntime(state.auditRuntime),
  ]);

  state.defaultRuntime = createEmptyChannelRuntime();
  state.auditRuntime = createEmptyChannelRuntime();
  state.defaultMasker = null;
  state.auditMasker = null;
  state.defaultProcessors = [];
  state.auditProcessors = [];
  state.defaultSamplingCounters = emptySamplingCounters();
  state.auditSamplingCounters = emptySamplingCounters();
}

export async function initializeLoggingPluginState(
  state: LoggingPluginState,
  config: LoggingConfig,
): Promise<void> {
  const nextConfig = mergeLoggingConfig(state.defaultConfig, config);
  validateLoggingConfig(nextConfig);

  await resetLoggingPluginState(state);

  state.storedConfig = nextConfig;
  const inspectorConfig = resolveInspectorConfig(state.storedConfig.inspector);
  state.inspectorEnabled = inspectorConfig.enabled;
  state.eventBuffer = new EventRingBuffer(inspectorConfig.bufferSize);
  state.policy = normalizeConfig(state.storedConfig);
  state.defaultMasker = state.policy.redaction.masking?.enabled
    ? createMasker(state.policy.redaction.masking)
    : null;
  state.auditMasker = state.policy.audit.redaction.masking?.enabled
    ? createMasker(state.policy.audit.redaction.masking)
    : null;
  state.defaultProcessors = compileLoggingProcessors(state.policy.processors, 'logging.processors');
  state.auditProcessors = compileLoggingProcessors(state.policy.audit.processors, 'logging.audit.processors');
  state.defaultRuntime = createChannelRuntime(
    state.policy,
    'default',
    buildRuleTemplateRuntimeOutputs(state.storedConfig, 'default'),
  );
  state.auditRuntime = createChannelRuntime(
    state.policy.audit,
    'audit',
    buildRuleTemplateRuntimeOutputs(state.storedConfig, 'audit'),
  );
}

export function resolveEffectiveLoggingPolicy(
  state: LoggingPluginState,
  ctx: PlugContext,
): RuntimePolicy {
  const perRequest = ctx.state.get('_pluginConfig.logging') as LoggingConfig | undefined;
  const selectedRule = getSelectedLoggingRule(ctx);
  const resolved = perRequest
    ? (() => {
      const nextConfig = mergeLoggingConfig(state.storedConfig, perRequest);
      validateLoggingConfig(nextConfig);
      const nextPolicy = normalizeConfig(nextConfig);
      const runtimeDifferences = findRequestScopedRuntimeTopologyDifferences(state.policy, nextPolicy);
      if (runtimeDifferences.length > 0) {
        throw new Error(formatRequestScopedRuntimeTopologyError(runtimeDifferences));
      }
      return nextPolicy;
    })()
    : state.policy;
  const auditEnabledOverride = ctx.state.get('_logging.audit.enabled');
  const forceAuditFromRule = selectedRule
    ? hasRuleDeliveryTargetsForChannel(selectedRule, 'audit')
    : false;

  if (typeof auditEnabledOverride !== 'boolean' && !forceAuditFromRule) {
    return resolved;
  }

  return {
    ...resolved,
    audit: {
      ...resolved.audit,
      enabled: typeof auditEnabledOverride === 'boolean' ? auditEnabledOverride : true,
    },
  };
}

export function buildLoggingPluginRuntimeState(
  state: LoggingPluginState,
): LoggingPluginRuntimeState {
  return buildLoggingRuntimeState({
    policy: state.policy,
    storedConfig: state.storedConfig,
    defaultRuntime: state.defaultRuntime,
    auditRuntime: state.auditRuntime,
    defaultProcessors: state.defaultProcessors,
    auditProcessors: state.auditProcessors,
    defaultSamplingCounters: state.defaultSamplingCounters,
    auditSamplingCounters: state.auditSamplingCounters,
    simulatorState: buildLoggingSimulatorState(),
    inspectorState: state.inspectorEnabled
      ? state.eventBuffer.getStats()
      : buildDisabledInspectorStats(),
  });
}
