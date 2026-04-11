import type { LoggingConfig } from '../../../../shared/api-types.js';
import type {
  CapabilitiesResponse,
  ConfigResponse,
  ConfigSnapshotResponse,
  RulesResponse,
} from '../types/api.js';
import { findCapabilityHelp } from './capability-help.js';
import { getLoggingConfig } from './runtime.js';

type SetupMilestoneId =
  | 'upstream'
  | 'localOutputs'
  | 'remoteDestinations'
  | 'privacy'
  | 'rules';

interface SetupMilestoneDefinition {
  id: SetupMilestoneId;
  label: string;
  route: string;
  capabilityId: string;
  fallbackSummary: string;
  incompleteMessage: string;
}

export interface SetupProgressMilestone {
  id: SetupMilestoneId;
  label: string;
  route: string;
  capabilityId: string;
  complete: boolean;
  summary: string;
  whyItMatters?: string;
  example?: string;
  incompleteMessage: string;
}

export interface SetupRecommendation {
  title: string;
  route: string;
  capabilityId: string;
  message: string;
  summary: string;
  whyItMatters?: string;
  example?: string;
}

export interface SetupProgressSummary {
  percentComplete: number;
  completedCount: number;
  totalCount: number;
  milestones: SetupProgressMilestone[];
  incompleteMilestones: SetupProgressMilestone[];
  recommendation: SetupRecommendation | null;
}

interface SetupProgressInputs {
  config: ConfigResponse | null | undefined;
  rules: RulesResponse | null | undefined;
  capabilities?: CapabilitiesResponse | null | undefined;
}

type RedactionSettings = NonNullable<LoggingConfig['redaction']>;
type MaskingSettings = NonNullable<RedactionSettings['masking']>;

const SETUP_MILESTONES: SetupMilestoneDefinition[] = [
  {
    id: 'upstream',
    label: 'Upstream target',
    route: '/setup',
    capabilityId: 'guided-setup',
    fallbackSummary: 'Point Aetheros at the upstream service you want to observe.',
    incompleteMessage: 'Connect Aetheros to the upstream service you want to observe first.',
  },
  {
    id: 'localOutputs',
    label: 'Local outputs',
    route: '/setup',
    capabilityId: 'stdout',
    fallbackSummary: 'Keep a local stdout or file output so you can verify logs before shipping them remotely.',
    incompleteMessage: 'Turn on a local output so you can confirm the first logs without relying on remote delivery.',
  },
  {
    id: 'remoteDestinations',
    label: 'Remote destinations',
    route: '/outputs',
    capabilityId: 'destination-workflows',
    fallbackSummary: 'Add HTTP, OTLP, or sink destinations when you are ready to ship logs out of Aetheros.',
    incompleteMessage: 'You have no remote destinations yet. Set one up to ship logs to your monitoring stack.',
  },
  {
    id: 'privacy',
    label: 'Privacy & redaction',
    route: '/processing',
    capabilityId: 'redaction',
    fallbackSummary: 'Protect sensitive fields with redaction or masking before logs leave Aetheros.',
    incompleteMessage: 'Add redaction or masking so sensitive fields are protected before logs leave the sidecar.',
  },
  {
    id: 'rules',
    label: 'Rules',
    route: '/rules',
    capabilityId: 'rule-overrides',
    fallbackSummary: 'Use rules to tune logging on noisy routes, hot paths, and audit-sensitive traffic.',
    incompleteMessage: 'Add a first rule so route-specific logging behavior is visible and intentional.',
  },
];

export function buildSetupProgress(inputs: SetupProgressInputs): SetupProgressSummary {
  const configSnapshot = asConfigSnapshot(inputs.config);
  const loggingConfig = getLoggingConfig(configSnapshot);
  const rules = Array.isArray(inputs.rules) ? inputs.rules : [];

  const status = {
    upstream: hasUpstreamTarget(configSnapshot),
    localOutputs: hasLocalOutputs(loggingConfig),
    remoteDestinations: countRemoteDestinations(loggingConfig) > 0,
    privacy: hasPrivacyControls(loggingConfig),
    rules: rules.length > 0,
  } satisfies Record<SetupMilestoneId, boolean>;

  const milestones = SETUP_MILESTONES.map((definition) => {
    const capability = findCapabilityHelp(inputs.capabilities, definition.capabilityId);

    return {
      id: definition.id,
      label: definition.label,
      route: definition.route,
      capabilityId: definition.capabilityId,
      complete: status[definition.id],
      summary: capability?.capability.summary ?? definition.fallbackSummary,
      whyItMatters: capability?.capability.help?.whyItMatters,
      example: capability?.capability.help?.example,
      incompleteMessage: definition.incompleteMessage,
    } satisfies SetupProgressMilestone;
  });

  const completedCount = milestones.filter((milestone) => milestone.complete).length;
  const totalCount = milestones.length;
  const percentComplete = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);
  const incompleteMilestones = milestones.filter((milestone) => !milestone.complete);
  const nextMilestone = incompleteMilestones[0] ?? null;

  return {
    percentComplete,
    completedCount,
    totalCount,
    milestones,
    incompleteMilestones,
    recommendation: nextMilestone
      ? {
        title: nextMilestone.label,
        route: nextMilestone.route,
        capabilityId: nextMilestone.capabilityId,
        message: nextMilestone.incompleteMessage,
        summary: nextMilestone.summary,
        whyItMatters: nextMilestone.whyItMatters,
        example: nextMilestone.example,
      }
      : null,
  };
}

function asConfigSnapshot(config: ConfigResponse | null | undefined): ConfigSnapshotResponse | null {
  if (!config || typeof config !== 'object' || !('plugins' in config)) {
    return null;
  }

  return config;
}

function hasUpstreamTarget(config: ConfigSnapshotResponse | null | undefined): boolean {
  if (!config) {
    return false;
  }

  return typeof config.proxy.target === 'string' && config.proxy.target.trim().length > 0;
}

function hasLocalOutputs(config: LoggingConfig | null | undefined): boolean {
  const outputs = config?.outputs;
  if (!outputs) {
    return false;
  }

  return outputs.stdout?.enabled !== false
    || outputs.file?.enabled === true
    || outputs.errorFile?.enabled === true;
}

function countRemoteDestinations(config: LoggingConfig | null | undefined): number {
  const outputs = config?.outputs;
  if (!outputs) {
    return 0;
  }

  return (outputs.http?.length ?? 0)
    + (outputs.otlp?.length ?? 0)
    + (outputs.sinks?.length ?? 0);
}

function hasPrivacyControls(config: LoggingConfig | null | undefined): boolean {
  if (!config) {
    return false;
  }

  return hasRedactionSettings(config.redaction)
    || hasRedactionSettings(config.audit?.redaction)
    || hasMaskingSettings(config.redaction?.masking)
    || hasMaskingSettings(config.audit?.redaction?.masking)
    || Object.keys(config.templates?.redactionProfiles ?? {}).length > 0
    || Object.keys(config.templates?.maskingProfiles ?? {}).length > 0;
}

function hasRedactionSettings(
  redaction: RedactionSettings | undefined,
): boolean {
  if (!redaction) {
    return false;
  }

  return Boolean(
    (redaction.profile && redaction.profile !== 'default')
      || redaction.template
      || redaction.headers?.length
      || redaction.queryParams?.length
      || redaction.bodyFields?.length,
  );
}

function hasMaskingSettings(masking: MaskingSettings | undefined): boolean {
  if (!masking) {
    return false;
  }

  return Boolean(
    masking.enabled
      || masking.template
      || masking.builtinPatterns?.length
      || masking.customPatterns?.length
      || masking.maskFields?.length,
  );
}
