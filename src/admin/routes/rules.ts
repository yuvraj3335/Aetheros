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
import { getAdminRouteSchema } from '../openapi.js';
import type { RulesService } from '../services/rules.js';
import { sendServiceError } from './service-errors.js';

export function registerRulesRoutes(app: FastifyInstance, rulesService: RulesService): void {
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
      return reply.status(400).send({
        error: 'Request body must be a JSON object',
      } satisfies ApiErrorResponse);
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
      return reply.status(400).send({
        error: 'Request body must be a JSON object',
      } satisfies ApiErrorResponse);
    }

    try {
      return reply.status(201).send(await rulesService.createRule(body));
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
        return reply.status(400).send({
          error: 'Request body must be a JSON object',
        } satisfies ApiErrorResponse);
      }

      try {
        return reply.send(await rulesService.updateRule(request.params.id, body));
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
      return reply.send(await rulesService.deleteRule(request.params.id));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });
}
