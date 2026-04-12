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

interface LoggingPluginSnapshot {
  storedConfig: LoggingConfig;
  policy: RuntimePolicy;
  defaultRuntime: ChannelRuntime;
  auditRuntime: ChannelRuntime;
  defaultShutdownFlushTimeoutMs: number;
  auditShutdownFlushTimeoutMs: number;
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
    ...buildEmptyLoggingPluginSnapshot(baseConfig),
  };
}

export async function resetLoggingPluginState(state: LoggingPluginState): Promise<void> {
  const currentSnapshot = captureRuntimeSnapshot(state);
  await closeRuntimeSnapshot(currentSnapshot, { useShutdownTimeouts: true });
  applyLoggingPluginSnapshot(state, buildEmptyLoggingPluginSnapshot(state.defaultConfig));
}

export async function initializeLoggingPluginState(
  state: LoggingPluginState,
  config: LoggingConfig,
): Promise<void> {
  const nextSnapshot = await buildInitializedLoggingPluginSnapshot(state.defaultConfig, config);
  const previousSnapshot = captureRuntimeSnapshot(state);

  applyLoggingPluginSnapshot(state, nextSnapshot);
  await closeRuntimeSnapshot(previousSnapshot);
}

function buildEmptyLoggingPluginSnapshot(defaultConfig: LoggingConfig): LoggingPluginSnapshot {
  const storedConfig = cloneValue(defaultConfig);
  return {
    storedConfig,
    policy: normalizeConfig(storedConfig),
    defaultRuntime: createEmptyChannelRuntime(),
    auditRuntime: createEmptyChannelRuntime(),
    defaultShutdownFlushTimeoutMs: 5_000,
    auditShutdownFlushTimeoutMs: 5_000,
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

async function buildInitializedLoggingPluginSnapshot(
  defaultConfig: LoggingConfig,
  config: LoggingConfig,
): Promise<LoggingPluginSnapshot> {
  const storedConfig = mergeLoggingConfig(defaultConfig, config);
  validateLoggingConfig(storedConfig);

  const inspectorConfig = resolveInspectorConfig(storedConfig.inspector);
  const policy = normalizeConfig(storedConfig);
  const defaultMasker = policy.redaction.masking?.enabled
    ? createMasker(policy.redaction.masking)
    : null;
  const auditMasker = policy.audit.redaction.masking?.enabled
    ? createMasker(policy.audit.redaction.masking)
    : null;
  const defaultProcessors = compileLoggingProcessors(policy.processors, 'logging.processors');
  const auditProcessors = compileLoggingProcessors(policy.audit.processors, 'logging.audit.processors');
  let defaultRuntime: ChannelRuntime | null = null;
  let auditRuntime: ChannelRuntime | null = null;

  try {
    defaultRuntime = createChannelRuntime(
      policy,
      'default',
      buildRuleTemplateRuntimeOutputs(storedConfig, 'default'),
    );
    auditRuntime = createChannelRuntime(
      policy.audit,
      'audit',
      buildRuleTemplateRuntimeOutputs(storedConfig, 'audit'),
    );

    return {
      storedConfig,
      policy,
      defaultRuntime,
      auditRuntime,
      defaultShutdownFlushTimeoutMs: policy.delivery.shutdownFlushTimeoutMs,
      auditShutdownFlushTimeoutMs: policy.audit.delivery.shutdownFlushTimeoutMs,
      defaultMasker,
      auditMasker,
      defaultProcessors,
      auditProcessors,
      defaultSamplingCounters: emptySamplingCounters(),
      auditSamplingCounters: emptySamplingCounters(),
      inspectorEnabled: inspectorConfig.enabled,
      eventBuffer: new EventRingBuffer(inspectorConfig.bufferSize),
    };
  } catch (error) {
    await Promise.allSettled([
      defaultRuntime ? closeChannelRuntime(defaultRuntime, { ignoreErrors: true }) : Promise.resolve(),
      auditRuntime ? closeChannelRuntime(auditRuntime, { ignoreErrors: true }) : Promise.resolve(),
    ]);
    throw error;
  }
}

function applyLoggingPluginSnapshot(
  state: LoggingPluginState,
  snapshot: LoggingPluginSnapshot,
): void {
  state.storedConfig = snapshot.storedConfig;
  state.policy = snapshot.policy;
  state.defaultRuntime = snapshot.defaultRuntime;
  state.auditRuntime = snapshot.auditRuntime;
  state.defaultMasker = snapshot.defaultMasker;
  state.auditMasker = snapshot.auditMasker;
  state.defaultProcessors = snapshot.defaultProcessors;
  state.auditProcessors = snapshot.auditProcessors;
  state.defaultSamplingCounters = snapshot.defaultSamplingCounters;
  state.auditSamplingCounters = snapshot.auditSamplingCounters;
  state.inspectorEnabled = snapshot.inspectorEnabled;
  state.eventBuffer = snapshot.eventBuffer;
}

function captureRuntimeSnapshot(
  state: LoggingPluginState,
): Pick<
  LoggingPluginSnapshot,
  'defaultRuntime' | 'auditRuntime' | 'defaultShutdownFlushTimeoutMs' | 'auditShutdownFlushTimeoutMs'
> {
  return {
    defaultRuntime: state.defaultRuntime,
    auditRuntime: state.auditRuntime,
    defaultShutdownFlushTimeoutMs: state.policy.delivery.shutdownFlushTimeoutMs,
    auditShutdownFlushTimeoutMs: state.policy.audit.delivery.shutdownFlushTimeoutMs,
  };
}

async function closeRuntimeSnapshot(
  snapshot: Pick<
    LoggingPluginSnapshot,
    'defaultRuntime' | 'auditRuntime' | 'defaultShutdownFlushTimeoutMs' | 'auditShutdownFlushTimeoutMs'
  >,
  options: { ignoreErrors?: boolean; useShutdownTimeouts?: boolean } = {},
): Promise<void> {
  const errors: Error[] = [];
  const results = await Promise.allSettled([
    closeChannelRuntime(snapshot.defaultRuntime, {
      ignoreErrors: options.ignoreErrors,
      flushTimeoutMs: options.useShutdownTimeouts ? snapshot.defaultShutdownFlushTimeoutMs : undefined,
    }),
    closeChannelRuntime(snapshot.auditRuntime, {
      ignoreErrors: options.ignoreErrors,
      flushTimeoutMs: options.useShutdownTimeouts ? snapshot.auditShutdownFlushTimeoutMs : undefined,
    }),
  ]);

  results.forEach((result) => {
    if (result.status === 'rejected') {
      errors.push(result.reason instanceof Error ? result.reason : new Error(String(result.reason)));
    }
  });

  if (!options.ignoreErrors && errors.length > 0) {
    throw new AggregateError(errors, 'Failed to close logging plugin runtime');
  }
}

export function resolveEffectiveLoggingPolicy(
  state: LoggingPluginState,
  ctx: PlugContext,
): RuntimePolicy {
  const perRequest = ctx.state.get('_pluginConfig.logging') as LoggingConfig | undefined;
  const selectedRule = getSelectedLoggingRule(ctx);
  const cachedPolicy = ctx.state.get('_pluginPolicy.logging') as RuntimePolicy | undefined;
  const resolved = cachedPolicy
    ? (() => {
      const runtimeDifferences = findRequestScopedRuntimeTopologyDifferences(state.policy, cachedPolicy);
      if (runtimeDifferences.length > 0) {
        throw new Error(formatRequestScopedRuntimeTopologyError(runtimeDifferences));
      }
      return cachedPolicy;
    })()
    : perRequest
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
