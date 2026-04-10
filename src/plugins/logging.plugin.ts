import type { PlugContext } from '../core/context.js';
import type { Plugin, PluginConfig } from './plugin.interface.js';
import {
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  resetLoggingProcessorRegistry,
  unregisterLoggingProcessor,
} from './logging/processors.js';
import {
  createBufferedHttpLoggingSink,
  listLoggingSinkTypes,
  registerLoggingSink,
  resetLoggingSinkRegistry,
  unregisterLoggingSink,
} from './logging/sinks.js';
import {
  listLoggingVendorProfileTypes,
  registerLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
  unregisterLoggingVendorProfile,
} from './logging/vendor-profiles.js';
import {
  inspectRequestScopedLoggingConfigOverride,
  assertSafeLogFieldName,
  mergeLoggingConfig,
  normalizeConfig,
  sanitizeRequestScopedLoggingConfigOverride,
  sanitizeLoggingConfigView,
  shouldBufferRequestBody,
  validateLoggingConfig,
} from './logging/config-resolution.js';
import type { LoggingConfig } from './logging/types.js';
import {
  buildLoggingPluginRuntimeState,
  createLoggingPluginState,
  initializeLoggingPluginState,
  resetLoggingPluginState,
} from './logging/plugin-lifecycle.js';
import {
  runLoggingOnError,
  runLoggingOnRequest,
  runLoggingOnResponse,
} from './logging/plugin-hooks.js';
import { controlLoggingRuntime } from './logging/plugin-runtime-controls.js';

export function setLogFields(ctx: PlugContext, fields: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(fields)) {
    assertSafeLogFieldName(key, 'Logging enrichment field');
    ctx.state.set(`_log.${key}`, value);
  }
}

export function setAuditFields(ctx: PlugContext, fields: Record<string, unknown>): void {
  for (const [key, value] of Object.entries(fields)) {
    assertSafeLogFieldName(key, 'Audit enrichment field');
    ctx.state.set(`_audit.${key}`, value);
  }
}

export function setAuditEnabled(ctx: PlugContext, enabled = true): void {
  ctx.state.set('_logging.audit.enabled', enabled);
}

export {
  listLoggingProcessorTypes,
  registerLoggingProcessor,
  unregisterLoggingProcessor,
  resetLoggingProcessorRegistry,
  listLoggingSinkTypes,
  createBufferedHttpLoggingSink,
  registerLoggingSink,
  unregisterLoggingSink,
  resetLoggingSinkRegistry,
  listLoggingVendorProfileTypes,
  registerLoggingVendorProfile,
  unregisterLoggingVendorProfile,
  resetLoggingVendorProfileRegistry,
  mergeLoggingConfig,
  inspectRequestScopedLoggingConfigOverride,
  normalizeConfig,
  sanitizeRequestScopedLoggingConfigOverride,
  shouldBufferRequestBody,
  validateLoggingConfig,
};
export type {
  AuditConfig,
  AuditIncludeConfig,
  BodyCaptureConfig,
  CaptureConfig,
  CaptureErrorConfig,
  CaptureEventConfig,
  CanonicalLogEvent,
  EnrichmentConfig,
  LogLevel,
  LoggingConfig,
  LoggingPreset,
  RedactionConfig,
  RedactionProfile,
  SamplingConfig,
  SchemaProfile,
  ServiceConfig,
  SlowRequestSamplingConfig,
  TraceConfig,
} from './logging/types.js';
export type {
  LoggingProcessorDefinition,
  LoggingProcessorExecutionContext,
  LoggingProcessorRuntimeState,
  LoggingProcessorTemplateReferenceConfig,
} from './logging/processors.js';
export type { EnrichmentProfileConfig } from './logging/enrichment-resolution.js';
export type {
  LoggingSinkDefinition,
  LoggingSinkRuntimeState,
} from './logging/sinks.js';
export type { LoggingVendorProfileDefinition } from './logging/vendor-profiles.js';
export type {
  CapturedEvent,
  EventBufferStats,
  EventFilterOptions,
  InspectorConfig,
} from './logging/event-inspector.js';

export const createLoggingPlugin = (defaultConfig?: LoggingConfig): Plugin => {
  const state = createLoggingPluginState(defaultConfig);

  return {
    metadata: {
      name: 'logging',
      version: '4.0.0',
      description: 'Enterprise-grade HTTP logging with presets, canonical events, local and remote outputs, OTLP export, audit channel separation, strong redaction, and rule-driven overrides',
      priority: 90,
    },

    onInit: async (config: PluginConfig) => {
      await initializeLoggingPluginState(state, config as LoggingConfig);
    },

    onConfigChange: async (config: PluginConfig) => {
      await initializeLoggingPluginState(state, config as LoggingConfig);
    },

    onRequest: async (ctx: PlugContext) => {
      await runLoggingOnRequest(state, ctx);
    },

    onResponse: async (ctx: PlugContext) => {
      await runLoggingOnResponse(state, ctx);
    },

    onError: async (ctx: PlugContext, error: Error) => {
      await runLoggingOnError(state, ctx, error);
    },

    onDestroy: async () => {
      await resetLoggingPluginState(state);
    },

    getPublicConfig: (config: PluginConfig) => {
      const sourceConfig = Object.keys(config).length > 0 ? config as LoggingConfig : state.storedConfig;
      return sanitizeLoggingConfigView(sourceConfig);
    },

    controlRuntime: async (action, payload) => {
      return await controlLoggingRuntime(state, action, payload);
    },

    getRuntimeState: () => buildLoggingPluginRuntimeState(state),
  };
};
