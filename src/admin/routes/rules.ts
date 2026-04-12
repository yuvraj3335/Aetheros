import type { FastifyInstance } from 'fastify';
import type { RuleConfig } from '../../config/schema.js';
import type {
  ApiErrorResponse,
  RuleCreateRequest,
  RuleDeleteResponse,
  RuleIdParams,
  RulesListResponse,
  RuleTestRequest,
  RuleTestResponse,
  RuleUpdateRequest,
} from '../../shared/api-types.js';
import {
  type AdminAuditLog,
  buildAdminMutationAuditContext,
  resolveAdminAuditAction,
} from '../audit-log.js';
import { sendApiError } from '../api-errors.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { RulesService } from '../services/rules.js';
import { sendServiceError } from './service-errors.js';

export function registerRulesRoutes(
  app: FastifyInstance,
  rulesService: RulesService,
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  const auditLog = options.auditLog;

  app.get<{ Reply: RulesListResponse | ApiErrorResponse }>('/rules', {
    schema: getAdminRouteSchema('listRules'),
  }, async (_request, reply) => {
    try {
      return reply.send(rulesService.listRules());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'list rules' });
    }
  });

  app.post<{
    Body: RuleTestRequest;
    Reply: RuleTestResponse | ApiErrorResponse;
  }>('/rules/test', {
    schema: getAdminRouteSchema('testRule'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Request body must be a JSON object',
      });
    }

    try {
      return reply.send(await rulesService.testRule(body));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.post<{
    Body: RuleCreateRequest;
    Reply: RuleConfig | ApiErrorResponse;
  }>('/rules', {
    schema: getAdminRouteSchema('createRule'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Request body must be a JSON object',
      });
    }

    try {
      const beforeRules = auditLog?.enabled
        ? rulesService.listRules()
        : [];
      const createdRule = await rulesService.createRule(body);
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request),
          before: getRuleAuditSnapshot(beforeRules),
          after: getRuleAuditSnapshot(beforeRules, createdRule, beforeRules.length + 1),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.status(201).send(createdRule);
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.put<{
    Params: RuleIdParams;
    Body: RuleUpdateRequest;
    Reply: RuleConfig | ApiErrorResponse;
  }>(
    '/rules/:id',
    {
      schema: getAdminRouteSchema('updateRule'),
    },
    async (request, reply) => {
      const body = request.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return sendApiError(reply, {
          statusCode: 400,
          message: 'Request body must be a JSON object',
        });
      }

      try {
        const beforeRules = auditLog?.enabled
          ? rulesService.listRules()
          : [];
        const updatedRule = await rulesService.updateRule(request.params.id, body);
        if (auditLog?.enabled) {
          const auditContext = buildAdminMutationAuditContext(request);
          await auditLog.recordMutation({
            actor: auditContext.actor,
            action: resolveAdminAuditAction(request),
            before: getRuleAuditSnapshot(beforeRules, undefined, beforeRules.length, request.params.id),
            after: getRuleAuditSnapshot(beforeRules, updatedRule, beforeRules.length),
            sourceIp: auditContext.sourceIp,
            requestId: auditContext.requestId,
            operationId: auditContext.operationId,
            route: auditContext.route,
            method: auditContext.method,
          });
        }
        return reply.send(updatedRule);
      } catch (error) {
        return sendServiceError(reply, error);
      }
    },
  );

  app.delete<{
    Params: RuleIdParams;
    Reply: RuleDeleteResponse | ApiErrorResponse;
  }>('/rules/:id', {
    schema: getAdminRouteSchema('deleteRule'),
  }, async (request, reply) => {
    try {
      const beforeRules = auditLog?.enabled
        ? rulesService.listRules()
        : [];
      const deletedRule = auditLog?.enabled
        ? beforeRules.find((rule) => rule.id === request.params.id) ?? null
        : null;
      const result = await rulesService.deleteRule(request.params.id);
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request),
          before: getRuleAuditSnapshot(beforeRules, deletedRule, beforeRules.length),
          after: getRuleAuditSnapshot(beforeRules, null, Math.max(0, beforeRules.length - 1)),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.send(result);
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}

function getRuleAuditSnapshot(
  rules: RulesListResponse,
  rule: RuleConfig | RulesListResponse[number] | null = null,
  totalRules = rules.length,
  ruleId?: string,
): {
  rule: RuleConfig | RulesListResponse[number] | null;
  totalRules: number;
} {
  if (ruleId && rule === null) {
    rule = rules.find((candidate) => candidate.id === ruleId) ?? null;
  }

  return {
    rule,
    totalRules,
  };
}
