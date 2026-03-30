import type {
  RuleConfig,
  RuleDeliveryChannel,
  RuleDeliveryTarget,
  RuleDeliveryTransport,
} from '../../config/schema.js';
import {
  resolveHttpOutputs,
  type ResolvedHttpOutputConfig,
} from './http-delivery.js';
import {
  resolveOtlpOutputs,
  type ResolvedOtlpOutputConfig,
} from './otlp-delivery.js';
import {
  resolveLoggingSinkConfigs,
  validateLoggingSinkConfigs,
  type ResolvedLoggingSinkConfig,
} from './sinks.js';
import {
  cloneOutputRouting,
  intersectOutputRouting,
  normalizeOutputRouting,
  type ResolvedOutputRouting,
} from './routing.js';
import { deepMergeValues } from './shared.js';
import {
  resolveReusableLoggingConfig,
  type LoggingRemoteDefaultsConfig,
  type LoggingTemplatesConfig,
} from './template-resolution.js';
import type {
  HttpOutputConfig,
  OtlpOutputConfig,
  OutputConfig,
  SinkOutputConfig,
} from './transports.js';

interface RuleDeliveryBranchConfig {
  enabled?: boolean;
  outputs?: OutputConfig;
  remoteDefaults?: LoggingRemoteDefaultsConfig;
  templates?: LoggingTemplatesConfig;
}

export interface RuleDeliveryConfigSource extends RuleDeliveryBranchConfig {
  audit?: RuleDeliveryBranchConfig;
}

export interface RuleDeliveryResolvedTarget {
  key: string;
  channel: RuleDeliveryChannel;
  transport: RuleDeliveryTransport;
  runtimeDestinationId: string;
  source: 'destination' | 'template';
  destinationId?: string;
  template?: string;
  displayName: string;
  routing: ResolvedOutputRouting;
  profile?: string;
  type?: string;
  url?: string;
  defaultsApplied?: boolean;
}

export interface RuleDeliverySummary {
  hasOverrides: boolean;
  outputs: RuleDeliveryResolvedTarget[];
}

export interface RuleDeliveryTransportTargeting {
  destinationIds: string[];
  routingByDestinationId: Record<string, ResolvedOutputRouting>;
}

export interface RuleDeliveryChannelTargeting {
  http?: RuleDeliveryTransportTargeting;
  otlp?: RuleDeliveryTransportTargeting;
  sinks?: RuleDeliveryTransportTargeting;
}

const RULE_TEMPLATE_ID_PREFIX = '__rule_template__';

export function buildRuleTemplateDestinationId(
  channel: RuleDeliveryChannel,
  transport: RuleDeliveryTransport,
  template: string,
): string {
  return `${RULE_TEMPLATE_ID_PREFIX}${channel}__${transport}__${template}`;
}

export function hasRuleDeliveryTargetsForChannel(
  rule: Pick<RuleConfig, 'delivery'>,
  channel: RuleDeliveryChannel,
): boolean {
  return (rule.delivery?.outputs ?? []).some((output) => (output.channel ?? 'default') === channel);
}

export function describeRuleDeliveryIntent(
  rule: Pick<RuleConfig, 'delivery'>,
  config: RuleDeliveryConfigSource,
): RuleDeliverySummary {
  const outputs = resolveRuleDeliveryTargets(rule, config);
  return {
    hasOverrides: outputs.length > 0,
    outputs,
  };
}

export function resolveRuleDeliveryTargeting(
  rule: Pick<RuleConfig, 'delivery'>,
  config: RuleDeliveryConfigSource,
  channel: RuleDeliveryChannel,
): RuleDeliveryChannelTargeting | null {
  const targets = resolveRuleDeliveryTargets(rule, config)
    .filter((target) => target.channel === channel);

  if (targets.length === 0) {
    return null;
  }

  const targeting: RuleDeliveryChannelTargeting = {};
  for (const target of targets) {
    const current = targeting[target.transport] ?? {
      destinationIds: [],
      routingByDestinationId: {},
    };
    current.destinationIds.push(target.runtimeDestinationId);
    current.routingByDestinationId[target.runtimeDestinationId] = cloneOutputRouting(target.routing);
    targeting[target.transport] = current;
  }

  return targeting;
}

export function validateRuleDeliveryIntent(
  rule: Pick<RuleConfig, 'delivery'>,
  config: RuleDeliveryConfigSource,
  basePath = '/rules/0/delivery',
): Array<{ path: string; message: string }> {
  const outputs = rule.delivery?.outputs;
  if (outputs === undefined) {
    return [];
  }

  if (!Array.isArray(outputs)) {
    return [{ path: `${basePath}/outputs`, message: 'must be an array' }];
  }

  const errors: Array<{ path: string; message: string }> = [];
  for (const [index, target] of outputs.entries()) {
    const targetPath = `${basePath}/outputs/${index}`;
    if (!target || typeof target !== 'object' || Array.isArray(target)) {
      errors.push({ path: targetPath, message: 'must be an object' });
      continue;
    }

    const typedTarget = target as RuleDeliveryTarget;
    const hasDestinationId = typeof typedTarget.destinationId === 'string' && typedTarget.destinationId.trim().length > 0;
    const hasTemplate = typeof typedTarget.template === 'string' && typedTarget.template.trim().length > 0;

    if (!hasDestinationId && !hasTemplate) {
      errors.push({
        path: targetPath,
        message: 'must include either destinationId or template',
      });
      continue;
    }

    if (hasDestinationId && hasTemplate) {
      errors.push({
        path: targetPath,
        message: 'cannot include both destinationId and template',
      });
      continue;
    }

    try {
      resolveRuleDeliveryTarget(typedTarget, config);
    } catch (error) {
      errors.push({
        path: targetPath,
        message: error instanceof Error ? error.message : String(error),
      });
    }
  }

  return errors;
}

export function buildRuleTemplateRuntimeOutputs(
  config: RuleDeliveryConfigSource,
  channel: RuleDeliveryChannel,
): OutputConfig {
  const branch = getBranchConfig(config, channel);
  return {
    http: resolveRuleTemplateTransportOutputs(branch, channel, 'http'),
    otlp: resolveRuleTemplateTransportOutputs(branch, channel, 'otlp'),
    sinks: resolveRuleTemplateTransportOutputs(branch, channel, 'sinks'),
  };
}

function resolveRuleDeliveryTargets(
  rule: Pick<RuleConfig, 'delivery'>,
  config: RuleDeliveryConfigSource,
): RuleDeliveryResolvedTarget[] {
  const outputs = rule.delivery?.outputs;
  if (!Array.isArray(outputs) || outputs.length === 0) {
    return [];
  }

  return outputs.map((target) => resolveRuleDeliveryTarget(target, config));
}

function resolveRuleDeliveryTarget(
  target: RuleDeliveryTarget,
  config: RuleDeliveryConfigSource,
): RuleDeliveryResolvedTarget {
  const channel = target.channel ?? 'default';
  const branch = getBranchCatalog(config, channel);
  const routingOverride = target.routing ? normalizeOutputRouting(target.routing) : undefined;

  if (target.destinationId) {
    return resolveConfiguredDestinationTarget(target, branch, routingOverride, channel);
  }

  if (target.template) {
    return resolveTemplateTarget(target, branch, routingOverride, channel);
  }

  throw new Error('must include either destinationId or template');
}

function resolveConfiguredDestinationTarget(
  target: RuleDeliveryTarget,
  branch: RuleDeliveryBranchCatalog,
  routingOverride: ResolvedOutputRouting | undefined,
  channel: RuleDeliveryChannel,
): RuleDeliveryResolvedTarget {
  const output = branch.outputs[target.transport].get(target.destinationId ?? '');
  if (!output) {
    throw new Error(`${target.transport} destination "${target.destinationId}" was not found on the ${channel} channel`);
  }

  const routing = routingOverride
    ? intersectOutputRouting(output.routing, routingOverride)
    : cloneOutputRouting(output.routing);

  return {
    key: `${channel}:${target.transport}:destination:${output.id}`,
    channel,
    transport: target.transport,
    runtimeDestinationId: output.id,
    source: 'destination',
    destinationId: output.id,
    template: output.template,
    displayName: output.id,
    routing,
    profile: output.profile,
    type: output.type,
    url: output.url,
    defaultsApplied: output.defaultsApplied,
  };
}

function resolveTemplateTarget(
  target: RuleDeliveryTarget,
  branch: RuleDeliveryBranchCatalog,
  routingOverride: ResolvedOutputRouting | undefined,
  channel: RuleDeliveryChannel,
): RuleDeliveryResolvedTarget {
  const template = target.template ?? '';
  if (!branch.templates[target.transport].has(template)) {
    throw new Error(`${target.transport} template "${template}" was not found on the ${channel} channel`);
  }

  const runtimeDestinationId = buildRuleTemplateDestinationId(channel, target.transport, template);
  const output = branch.templateOutputs[target.transport].get(runtimeDestinationId);
  if (!output) {
    throw new Error(`${target.transport} template "${template}" could not be resolved for the ${channel} channel`);
  }

  const routing = routingOverride
    ? intersectOutputRouting(output.routing, routingOverride)
    : cloneOutputRouting(output.routing);

  return {
    key: `${channel}:${target.transport}:template:${template}`,
    channel,
    transport: target.transport,
    runtimeDestinationId,
    source: 'template',
    template,
    displayName: template,
    routing,
    profile: output.profile,
    type: output.type,
    url: output.url,
    defaultsApplied: output.defaultsApplied,
  };
}

interface BranchResolvedOutputSummary {
  id: string;
  template?: string;
  defaultsApplied: boolean;
  routing: ResolvedOutputRouting;
  profile?: string;
  type?: string;
  url?: string;
}

interface RuleDeliveryBranchCatalog {
  outputs: {
    http: Map<string, BranchResolvedOutputSummary>;
    otlp: Map<string, BranchResolvedOutputSummary>;
    sinks: Map<string, BranchResolvedOutputSummary>;
  };
  templateOutputs: {
    http: Map<string, BranchResolvedOutputSummary>;
    otlp: Map<string, BranchResolvedOutputSummary>;
    sinks: Map<string, BranchResolvedOutputSummary>;
  };
  templates: {
    http: Set<string>;
    otlp: Set<string>;
    sinks: Set<string>;
  };
}

function getBranchCatalog(
  config: RuleDeliveryConfigSource,
  channel: RuleDeliveryChannel,
): RuleDeliveryBranchCatalog {
  const branch = getBranchConfig(config, channel);
  const resolvedOutputs = resolveReusableLoggingConfig({
    outputs: branch.outputs,
    remoteDefaults: branch.remoteDefaults,
    templates: branch.templates,
  }, `logging.ruleDelivery.${channel}`).outputs ?? {};
  const templateRuntimeOutputs = buildRuleTemplateRuntimeOutputs(config, channel);

  return {
    outputs: {
      http: buildHttpOutputMap(resolvedOutputs.http),
      otlp: buildOtlpOutputMap(resolvedOutputs.otlp),
      sinks: buildSinkOutputMap(resolvedOutputs.sinks),
    },
    templateOutputs: {
      http: buildHttpOutputMap(templateRuntimeOutputs.http),
      otlp: buildOtlpOutputMap(templateRuntimeOutputs.otlp),
      sinks: buildSinkOutputMap(templateRuntimeOutputs.sinks),
    },
    templates: {
      http: new Set(Object.keys(branch.templates?.outputs?.http ?? {})),
      otlp: new Set(Object.keys(branch.templates?.outputs?.otlp ?? {})),
      sinks: new Set(Object.keys(branch.templates?.outputs?.sinks ?? {})),
    },
  };
}

function getBranchConfig(
  config: RuleDeliveryConfigSource,
  channel: RuleDeliveryChannel,
): RuleDeliveryBranchConfig {
  if (channel === 'audit') {
    const auditBranch = config.audit;
    return {
      enabled: auditBranch?.enabled,
      outputs: deepMergeValues(config.outputs, auditBranch?.outputs) as OutputConfig | undefined,
      remoteDefaults: deepMergeValues(
        config.remoteDefaults,
        auditBranch?.remoteDefaults,
      ) as LoggingRemoteDefaultsConfig | undefined,
      templates: deepMergeValues(config.templates, auditBranch?.templates) as LoggingTemplatesConfig | undefined,
    };
  }

  return {
    enabled: true,
    outputs: config.outputs,
    remoteDefaults: config.remoteDefaults,
    templates: config.templates,
  };
}

function resolveRuleTemplateTransportOutputs(
  branch: RuleDeliveryBranchConfig,
  channel: RuleDeliveryChannel,
  transport: RuleDeliveryTransport,
): HttpOutputConfig[] | OtlpOutputConfig[] | SinkOutputConfig[] | undefined {
  const templateNames = Object.keys(branch.templates?.outputs?.[transport] ?? {});
  if (templateNames.length === 0) {
    return undefined;
  }

  const resolvedOutputs: Array<HttpOutputConfig | OtlpOutputConfig | SinkOutputConfig> = [];
  for (const templateName of templateNames) {
    try {
      const resolvedConfig = resolveReusableLoggingConfig({
        outputs: {
          [transport]: [
            {
              id: buildRuleTemplateDestinationId(channel, transport, templateName),
              template: templateName,
              __ruleOnly: true,
            },
          ],
        },
        remoteDefaults: branch.remoteDefaults,
        templates: branch.templates,
      }, `logging.ruleTemplates.${channel}.${transport}.${templateName}`).outputs?.[transport];

      const candidate = resolvedConfig?.[0];
      if (!candidate) {
        continue;
      }

      if (transport === 'http') {
        resolveHttpOutputs([candidate as HttpOutputConfig]);
      } else if (transport === 'otlp') {
        resolveOtlpOutputs([candidate as OtlpOutputConfig]);
      } else {
        validateLoggingSinkConfigs([candidate as SinkOutputConfig], `${channel}.outputs.sinks`);
      }

      resolvedOutputs.push(candidate);
    } catch {
      // Partial templates remain valid for normal config reuse, but they cannot
      // be materialized as direct rule targets until they resolve standalone.
    }
  }

  return resolvedOutputs.length > 0
    ? resolvedOutputs as HttpOutputConfig[] | OtlpOutputConfig[] | SinkOutputConfig[]
    : undefined;
}

function buildHttpOutputMap(configs: HttpOutputConfig[] | undefined): Map<string, BranchResolvedOutputSummary> {
  return new Map(
    resolveHttpOutputs(configs).map((output: ResolvedHttpOutputConfig) => [
      output.id,
      {
        id: output.id,
        template: output.template,
        defaultsApplied: output.defaultsApplied,
        routing: cloneOutputRouting(output.routing),
        profile: output.profile,
        url: output.url,
      },
    ]),
  );
}

function buildOtlpOutputMap(configs: OtlpOutputConfig[] | undefined): Map<string, BranchResolvedOutputSummary> {
  return new Map(
    resolveOtlpOutputs(configs).map((output: ResolvedOtlpOutputConfig) => [
      output.id,
      {
        id: output.id,
        template: output.template,
        defaultsApplied: output.defaultsApplied,
        routing: cloneOutputRouting(output.routing),
        url: output.url,
      },
    ]),
  );
}

function buildSinkOutputMap(configs: SinkOutputConfig[] | undefined): Map<string, BranchResolvedOutputSummary> {
  return new Map(
    resolveLoggingSinkConfigs(configs).map((output: ResolvedLoggingSinkConfig) => [
      output.id,
      {
        id: output.id,
        template: output.template,
        defaultsApplied: output.defaultsApplied,
        routing: cloneOutputRouting(output.routing),
        profile: output.profile,
        type: output.type,
      },
    ]),
  );
}
