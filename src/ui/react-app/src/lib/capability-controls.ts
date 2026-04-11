import type {
  LoggingPluginDetail,
  PluginConfigApplyRequest,
} from '../types/api.js';
import { cloneLoggingConfig } from './logging-config.js';

export type CapabilityStatusTone = 'muted' | 'success' | 'warning';

export interface CapabilityControlState {
  kind: 'toggle' | 'readonly';
  badgeLabel: string;
  badgeTone: CapabilityStatusTone;
  detail: string;
  enabled?: boolean;
  actionLabel?: string;
  actionAriaLabel?: string;
  request?: CapabilityToggleRequest;
  successMessage?: string;
  errorMessage?: string;
}

export type CapabilityToggleRequest =
  | {
    kind: 'plugin';
    nextEnabled: boolean;
  }
  | {
    kind: 'config';
    nextEnabled: boolean;
    payload: PluginConfigApplyRequest;
  };

interface CapabilityControlContext {
  capabilityId: string;
  capabilityName: string;
  plugin?: LoggingPluginDetail;
  pluginState: 'ready' | 'loading' | 'unavailable';
}

type CapabilityResolver = (plugin: LoggingPluginDetail, capabilityName: string) => CapabilityControlState;

const DEFAULT_READONLY_DETAIL =
  'This catalog entry describes a workflow or multi-step feature rather than a direct on/off control.';

function buildToggleState(params: {
  enabled: boolean;
  detail: string;
  actionLabel: string;
  actionAriaLabel: string;
  request: CapabilityToggleRequest;
  successMessage: string;
  errorMessage: string;
}): CapabilityControlState {
  return {
    kind: 'toggle',
    badgeLabel: params.enabled ? 'Enabled' : 'Disabled',
    badgeTone: params.enabled ? 'success' : 'muted',
    detail: params.detail,
    enabled: params.enabled,
    actionLabel: params.actionLabel,
    actionAriaLabel: params.actionAriaLabel,
    request: params.request,
    successMessage: params.successMessage,
    errorMessage: params.errorMessage,
  };
}

function buildConfigToggleState(params: {
  capabilityName: string;
  enabled: boolean;
  detail: string;
  nextConfig: LoggingPluginDetail['config'];
  successMessage: string;
  errorMessage: string;
  changeSummary: string;
}): CapabilityControlState {
  const nextEnabled = !params.enabled;
  return buildToggleState({
    enabled: params.enabled,
    detail: params.detail,
    actionLabel: nextEnabled ? 'Enable' : 'Disable',
    actionAriaLabel: `${nextEnabled ? 'Enable' : 'Disable'} ${params.capabilityName}`,
    request: {
      kind: 'config',
      nextEnabled,
      payload: {
        actor: 'operator-ui',
        changeSummary: params.changeSummary,
        config: params.nextConfig,
      },
    },
    successMessage: params.successMessage,
    errorMessage: params.errorMessage,
  });
}

const CAPABILITY_RESOLVERS: Record<string, CapabilityResolver> = {
  'canonical-events': (plugin, capabilityName) => {
    const nextEnabled = !plugin.enabled;
    return buildToggleState({
      enabled: plugin.enabled,
      detail: 'Uses the top-level logging plugin control, so disabling it pauses the entire logging workflow.',
      actionLabel: nextEnabled ? 'Enable' : 'Disable',
      actionAriaLabel: `${nextEnabled ? 'Enable' : 'Disable'} ${capabilityName}`,
      request: {
        kind: 'plugin',
        nextEnabled,
      },
      successMessage: `Logging ${nextEnabled ? 'enabled' : 'disabled'}.`,
      errorMessage: `Failed to ${nextEnabled ? 'enable' : 'disable'} logging.`,
    });
  },

  stdout: (plugin, capabilityName) => {
    const nextConfig = cloneLoggingConfig(plugin.config);
    const enabled = nextConfig.outputs?.stdout?.enabled !== false;

    nextConfig.outputs ??= {};
    nextConfig.outputs.stdout = {
      ...nextConfig.outputs.stdout,
      enabled: !enabled,
    };

    return buildConfigToggleState({
      capabilityName,
      enabled,
      detail: 'Uses the live logging config and preserves the current stdout format and level settings.',
      nextConfig,
      successMessage: `Stdout logging ${enabled ? 'disabled' : 'enabled'}.`,
      errorMessage: `Failed to ${enabled ? 'disable' : 'enable'} stdout logging.`,
      changeSummary: `${enabled ? 'Disabled' : 'Enabled'} stdout logging from the capability catalog`,
    });
  },

  'file-outputs': (plugin, capabilityName) => {
    const nextConfig = cloneLoggingConfig(plugin.config);
    const hasFileOutput = Boolean(nextConfig.outputs?.file?.path);
    const hasErrorFileOutput = Boolean(nextConfig.outputs?.errorFile?.path);

    if (!hasFileOutput && !hasErrorFileOutput) {
      return {
        kind: 'readonly',
        badgeLabel: 'Read-only',
        badgeTone: 'muted',
        detail: 'Configure a file or error-file path first, then return here to toggle those outputs.',
      };
    }

    const enabled = nextConfig.outputs?.file?.enabled === true
      || nextConfig.outputs?.errorFile?.enabled === true;

    if (nextConfig.outputs?.file) {
      nextConfig.outputs.file = {
        ...nextConfig.outputs.file,
        enabled: !enabled,
      };
    }

    if (nextConfig.outputs?.errorFile) {
      nextConfig.outputs.errorFile = {
        ...nextConfig.outputs.errorFile,
        enabled: !enabled,
      };
    }

    return buildConfigToggleState({
      capabilityName,
      enabled,
      detail: 'Toggles any configured file and error-file outputs together while preserving their current paths and rotation settings.',
      nextConfig,
      successMessage: `Rolling file outputs ${enabled ? 'disabled' : 'enabled'}.`,
      errorMessage: `Failed to ${enabled ? 'disable' : 'enable'} rolling file outputs.`,
      changeSummary: `${enabled ? 'Disabled' : 'Enabled'} rolling file outputs from the capability catalog`,
    });
  },

  'audit-channel': (plugin, capabilityName) => {
    const nextConfig = cloneLoggingConfig(plugin.config);
    const enabled = nextConfig.audit?.enabled === true;

    nextConfig.audit = {
      ...nextConfig.audit,
      enabled: !enabled,
    };

    return buildConfigToggleState({
      capabilityName,
      enabled,
      detail: 'Uses the audit channel flag in the live logging config and preserves the current audit capture and delivery settings.',
      nextConfig,
      successMessage: `Audit channel ${enabled ? 'disabled' : 'enabled'}.`,
      errorMessage: `Failed to ${enabled ? 'disable' : 'enable'} the audit channel.`,
      changeSummary: `${enabled ? 'Disabled' : 'Enabled'} the audit channel from the capability catalog`,
    });
  },

  spillover: (plugin, capabilityName) => {
    const nextConfig = cloneLoggingConfig(plugin.config);
    const enabled = nextConfig.delivery?.spillover?.enabled === true;

    nextConfig.delivery = {
      ...nextConfig.delivery,
      spillover: {
        ...nextConfig.delivery?.spillover,
        enabled: !enabled,
      },
    };

    return buildConfigToggleState({
      capabilityName,
      enabled,
      detail: 'Uses the shared delivery spillover toggle and keeps the configured path or the backend default when one is not set yet.',
      nextConfig,
      successMessage: `Spillover ${enabled ? 'disabled' : 'enabled'}.`,
      errorMessage: `Failed to ${enabled ? 'disable' : 'enable'} spillover.`,
      changeSummary: `${enabled ? 'Disabled' : 'Enabled'} spillover from the capability catalog`,
    });
  },

  'event-inspector': (plugin, capabilityName) => {
    const nextConfig = cloneLoggingConfig(plugin.config);
    const enabled = nextConfig.inspector?.enabled !== false;

    nextConfig.inspector = {
      ...nextConfig.inspector,
      enabled: !enabled,
    };

    return buildConfigToggleState({
      capabilityName,
      enabled,
      detail: 'Uses the live inspector flag and preserves the current buffer size so you can pause capture without losing the existing tuning.',
      nextConfig,
      successMessage: `Event inspector ${enabled ? 'disabled' : 'enabled'}.`,
      errorMessage: `Failed to ${enabled ? 'disable' : 'enable'} the event inspector.`,
      changeSummary: `${enabled ? 'Disabled' : 'Enabled'} the event inspector from the capability catalog`,
    });
  },
};

export function getCapabilityControlState(
  context: CapabilityControlContext,
): CapabilityControlState {
  const resolver = CAPABILITY_RESOLVERS[context.capabilityId];

  if (!resolver) {
    return {
      kind: 'readonly',
      badgeLabel: 'Read-only',
      badgeTone: 'muted',
      detail: DEFAULT_READONLY_DETAIL,
    };
  }

  if (!context.plugin) {
    return {
      kind: 'readonly',
      badgeLabel: context.pluginState === 'loading' ? 'Loading state' : 'State unavailable',
      badgeTone: 'warning',
      detail: 'Reload the logging plugin details before changing this capability.',
    };
  }

  return resolver(context.plugin, context.capabilityName);
}
