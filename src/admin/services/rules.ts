import { randomUUID } from 'node:crypto';
import type { RuleConfig, RuleMatch } from '../../config/schema.js';
import { validateRules } from '../../config/validator.js';
import { matchesOutputRouting } from '../../plugins/logging/routing.js';
import { describeRuleDeliveryIntent } from '../../plugins/logging/rule-delivery-intent.js';
import { compileMatcher } from '../../rules/matchers.js';
import type { RulesServiceContext } from '../context.js';
import type {
  EventsRecentResponse,
  RuleCreateRequest,
  RuleDeleteResponse,
  RulesListResponse,
  RuleTestRequest,
  RuleTestResponse,
  RuleUpdateRequest,
} from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { AdminServiceError } from './errors.js';
import { parseEventsRecentResponse } from './logging-runtime-responses.js';
import { createMutationQueue } from './mutation-queue.js';

type InspectorEvent = EventsRecentResponse['events'][number];

export interface RulesService {
  listRules(): RulesListResponse;
  testRule(request: RuleTestRequest): Promise<RuleTestResponse>;
  createRule(request: RuleCreateRequest): Promise<RuleConfig>;
  updateRule(id: string, request: RuleUpdateRequest): Promise<RuleConfig>;
  deleteRule(id: string): Promise<RuleDeleteResponse>;
}

export function createRulesService(ctx: RulesServiceContext): RulesService {
  const mutationQueue = ctx.mutationQueue ?? createMutationQueue();

  function ensureRuleUpdatesEnabled(): NonNullable<RulesServiceContext['ruleEngineUpdater']> {
    if (!ctx.ruleEngineUpdater) {
      throw new AdminServiceError(501, 'Runtime rule updates are not enabled for this admin server');
    }

    return ctx.ruleEngineUpdater;
  }

  function formatValidationMessage(ruleErrors: ReturnType<typeof validateRules>['errors']): string {
    return ruleErrors.map((error) => `${error.path}: ${error.message}`).join('; ');
  }

  function getRuleValidationBaseConfig() {
    if (ctx.logging) {
      return ctx.logging.getConfig() as Record<string, unknown>;
    }

    const loggingConfig = ctx.config?.plugins.logging?.config;
    return loggingConfig && typeof loggingConfig === 'object' ? { ...loggingConfig } : {};
  }

  function resolveRuleMatch(match: unknown, errorMessage: string): RuleMatch {
    if (!match || typeof match !== 'object' || Array.isArray(match)) {
      throw new AdminServiceError(400, errorMessage);
    }

    return match as RuleMatch;
  }

  function getRuleTestHeaders(eventRecord: Record<string, unknown>): Record<string, string | string[] | undefined> {
    const rawHeaders = eventRecord.requestHeaders ?? eventRecord['http.request.header'];
    if (!rawHeaders || typeof rawHeaders !== 'object' || Array.isArray(rawHeaders)) {
      return {};
    }

    const headers: Record<string, string | string[] | undefined> = {};
    for (const [key, value] of Object.entries(rawHeaders)) {
      if (typeof value === 'string') {
        headers[key] = value;
        continue;
      }

      if (Array.isArray(value) && value.every((entry) => typeof entry === 'string')) {
        headers[key] = value;
      }
    }

    return headers;
  }

  function toRuleTestRoutingEvent(evt: InspectorEvent): {
    channel: 'http' | 'audit';
    eventType: 'http.request' | 'http.response' | 'http.error';
    level: 'debug' | 'info' | 'warn' | 'error';
    outcome: 'received' | 'success' | 'failure';
    method: string;
    path: string;
    statusCode?: number;
  } {
    const eventRecord = evt.event && typeof evt.event === 'object'
      ? evt.event as Record<string, unknown>
      : {};

    const statusCode = typeof eventRecord.statusCode === 'number'
      ? eventRecord.statusCode
      : typeof eventRecord['http.response.status_code'] === 'number'
        ? eventRecord['http.response.status_code']
        : undefined;
    const eventType = evt.eventType === 'http.request' || evt.eventType === 'http.response' || evt.eventType === 'http.error'
      ? evt.eventType
      : 'http.response';
    const level = evt.level === 'debug' || evt.level === 'info' || evt.level === 'warn' || evt.level === 'error'
      ? evt.level
      : 'info';
    const outcome = eventRecord.outcome === 'received' || eventRecord.outcome === 'success' || eventRecord.outcome === 'failure'
      ? eventRecord.outcome
      : eventRecord['event.outcome'] === 'received' || eventRecord['event.outcome'] === 'success' || eventRecord['event.outcome'] === 'failure'
        ? eventRecord['event.outcome']
        : eventType === 'http.request'
          ? 'received'
          : (statusCode ?? 200) >= 400
            ? 'failure'
            : 'success';

    return {
      channel: evt.channel === 'audit' ? 'audit' : 'http',
      eventType,
      level,
      outcome,
      method: evt.method,
      path: evt.path,
      ...(statusCode !== undefined ? { statusCode } : {}),
    };
  }

  return {
    listRules(): RulesListResponse {
      const snapshot = ctx.getRuleSnapshot?.();
      const rules = snapshot?.rules ?? ctx.getRules();
      const stats = snapshot?.stats ?? ctx.getRuleStats?.() ?? [];
      const loggingBaseConfig = getRuleValidationBaseConfig();

      return rules.map((rule, index) => {
        const stat = stats[index];
        return {
          ...rule,
          stats: {
            totalMatches: stat?.totalMatches ?? 0,
            lastMatchAt: stat?.lastMatchAt ?? null,
          },
          deliverySummary: describeRuleDeliveryIntent(rule, loggingBaseConfig),
        };
      });
      },

    async testRule(request: RuleTestRequest): Promise<RuleTestResponse> {
      const matchDef = resolveRuleMatch(request.match, 'Body must include a "match" object');

      let compiled: ReturnType<typeof compileMatcher>;
      try {
        compiled = compileMatcher(matchDef);
      } catch {
        throw new AdminServiceError(400, 'Invalid match pattern');
      }

      const plugin = ctx.logging;
      if (!plugin || !plugin.supportsRuntimeControl()) {
        return {
          matchedEvents: [],
          totalTested: 0,
        };
      }

      let inspectorResult: EventsRecentResponse | null;
      try {
        inspectorResult = parseEventsRecentResponse(
          await plugin.controlRuntime('inspector-query', { limit: 500 }),
        );
      } catch (error) {
        throw new AdminServiceError(500, `Failed to load recent events for rule testing: ${getErrorMessage(error)}`);
      }

      const events = inspectorResult?.events ?? [];
      const matchedEvents: InspectorEvent[] = [];

      for (const evt of events) {
        const eventRecord = evt.event && typeof evt.event === 'object'
          ? evt.event as Record<string, unknown>
          : {};
        const matchContext = {
          path: evt.path,
          method: evt.method,
          headers: getRuleTestHeaders(eventRecord),
          clientIp: typeof eventRecord.clientIp === 'string'
            ? eventRecord.clientIp
            : typeof eventRecord['client.ip'] === 'string'
              ? eventRecord['client.ip']
              : typeof eventRecord['net.peer.ip'] === 'string'
                ? eventRecord['net.peer.ip']
                : '127.0.0.1',
        };

        if (compiled.match(matchContext)) {
          matchedEvents.push(evt);
        }
      }

      const ruleDraft: RuleConfig = {
        id: request.id || 'preview-rule',
        plugin: 'logging',
        match: matchDef as RuleConfig['match'],
        config: request.config ?? undefined,
        delivery: request.delivery ?? undefined,
        enabled: typeof request.enabled === 'boolean' ? request.enabled : true,
      };

      const validation = validateRules([ruleDraft], getRuleValidationBaseConfig());
      if (!validation.valid) {
        ctx.runtimeMetrics?.recordValidationErrors('rules', validation.errors.length);
        throw new AdminServiceError(400, formatValidationMessage(validation.errors));
      }

      let deliverySummary;
      try {
        deliverySummary = describeRuleDeliveryIntent(ruleDraft, getRuleValidationBaseConfig());
      } catch (error) {
        throw new AdminServiceError(400, `Invalid rule delivery intent: ${getErrorMessage(error)}`);
      }

      const outputMatches: NonNullable<RuleTestResponse['outputMatches']> = deliverySummary.outputs.map((output) => ({
        key: output.key,
        channel: output.channel,
        transport: output.transport,
        destinationId: output.destinationId ?? null,
        template: output.template ?? null,
        displayName: output.displayName,
        matchCount: 0,
      }));
      const outputMatchesByKey = new Map(outputMatches.map((output) => [output.key, output]));

      const enrichedMatchedEvents: RuleTestResponse['matchedEvents'] = matchedEvents.map((evt) => {
        const routingEvent = toRuleTestRoutingEvent(evt);
        const matchedOutputs = deliverySummary.outputs
          .filter((output) => matchesOutputRouting(output.routing, routingEvent))
          .map((output) => ({
            key: output.key,
            transport: output.transport,
            channel: output.channel,
            displayName: output.displayName,
            destinationId: output.destinationId ?? null,
            template: output.template ?? null,
          }));

        for (const output of matchedOutputs) {
          const aggregate = outputMatchesByKey.get(output.key);
          if (aggregate) {
            aggregate.matchCount += 1;
          }
        }

        return {
          ...evt,
          matchedOutputs,
        };
      });

      return {
        matchedEvents: enrichedMatchedEvents,
        totalTested: events.length,
        deliverySummary,
        outputMatches,
      };
    },

    async createRule(request: RuleCreateRequest): Promise<RuleConfig> {
      return mutationQueue.enqueue(async () => {
        const updateRuleEngine = ensureRuleUpdatesEnabled();
        const match = resolveRuleMatch(request.match, 'Rule must have a "match" object');

        if (request.plugin !== 'logging') {
          throw new AdminServiceError(400, 'Rules may only target the "logging" plugin');
        }

        const rule: RuleConfig = {
          id: request.id || randomUUID(),
          plugin: 'logging',
          match,
          config: request.config ?? undefined,
          delivery: request.delivery ?? undefined,
          enabled: typeof request.enabled === 'boolean' ? request.enabled : undefined,
        };

        const nextRules = [...ctx.getRules(), rule];
        const validation = validateRules(nextRules, getRuleValidationBaseConfig(), {
          maxRules: ctx.maxRules,
        });
        if (!validation.valid) {
          ctx.runtimeMetrics?.recordValidationErrors('rules', validation.errors.length);
          throw new AdminServiceError(400, formatValidationMessage(validation.errors));
        }

        try {
          await updateRuleEngine(nextRules);
        } catch (error) {
          throw new AdminServiceError(500, `Failed to create runtime rule: ${getErrorMessage(error)}`);
        }

        ctx.setRules(nextRules);
        return rule;
      });
    },

    async updateRule(id: string, request: RuleUpdateRequest): Promise<RuleConfig> {
      return mutationQueue.enqueue(async () => {
        const updateRuleEngine = ensureRuleUpdatesEnabled();
        const currentRules = ctx.getRules();
        const index = currentRules.findIndex((rule) => rule.id === id);

        if (index === -1) {
          throw new AdminServiceError(404, `Rule "${id}" not found`);
        }

        const existing = currentRules[index];
        const plugin = request.plugin ?? existing.plugin;
        if (plugin !== 'logging') {
          throw new AdminServiceError(400, 'Rules may only target the "logging" plugin');
        }

        const nextMatch = request.match === undefined
          ? existing.match
          : resolveRuleMatch(request.match, 'Rule must have a "match" object');

        const updatedRule: RuleConfig = {
          id,
          plugin: 'logging',
          match: nextMatch,
          config: request.config ?? existing.config,
          delivery: request.delivery ?? existing.delivery,
          enabled: typeof request.enabled === 'boolean' ? request.enabled : existing.enabled,
        };

        const nextRules = [...currentRules];
        nextRules[index] = updatedRule;
        const validation = validateRules(nextRules, getRuleValidationBaseConfig(), {
          maxRules: ctx.maxRules,
        });
        if (!validation.valid) {
          ctx.runtimeMetrics?.recordValidationErrors('rules', validation.errors.length);
          throw new AdminServiceError(400, formatValidationMessage(validation.errors));
        }

        try {
          await updateRuleEngine(nextRules);
        } catch (error) {
          throw new AdminServiceError(500, `Failed to update rule "${id}": ${getErrorMessage(error)}`);
        }

        ctx.setRules(nextRules);
        return updatedRule;
      });
    },

    async deleteRule(id: string): Promise<RuleDeleteResponse> {
      return mutationQueue.enqueue(async () => {
        const updateRuleEngine = ensureRuleUpdatesEnabled();
        const currentRules = ctx.getRules();
        const index = currentRules.findIndex((rule) => rule.id === id);

        if (index === -1) {
          throw new AdminServiceError(404, `Rule "${id}" not found`);
        }

        const nextRules = currentRules.filter((_, ruleIndex) => ruleIndex !== index);
        try {
          await updateRuleEngine(nextRules);
        } catch (error) {
          throw new AdminServiceError(500, `Failed to delete rule "${id}": ${getErrorMessage(error)}`);
        }

        ctx.setRules(nextRules);
        return {
          ok: true,
          id,
        };
      });
    },
  };
}
