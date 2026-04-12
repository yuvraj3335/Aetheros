import type { FastifyInstance } from 'fastify';
import type {
  AdminKeyCreateRequest,
  AdminKeyCreateResponse,
  AdminKeyIdParams,
  AdminKeyRotateResponse,
  AdminKeyRevokeResponse,
  AdminKeysListResponse,
  ApiErrorResponse,
} from '../../shared/api-types.js';
import {
  type AdminAuditLog,
  buildAdminMutationAuditContext,
  resolveAdminAuditAction,
} from '../audit-log.js';
import { sendApiError } from '../api-errors.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { KeysService } from '../services/keys.js';
import { sendServiceError } from './service-errors.js';

export function registerKeyRoutes(
  app: FastifyInstance,
  keysService: KeysService,
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  const auditLog = options.auditLog;

  app.get<{ Reply: AdminKeysListResponse | ApiErrorResponse }>('/admin/keys', {
    schema: getAdminRouteSchema('getAdminKeys'),
  }, async (_request, reply) => {
    try {
      return reply.send(keysService.listKeys());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'list admin API keys' });
    }
  });

  app.post<{
    Body: AdminKeyCreateRequest;
    Reply: AdminKeyCreateResponse | ApiErrorResponse;
  }>('/admin/keys', {
    schema: getAdminRouteSchema('createAdminKey'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Request body must be a JSON object',
      });
    }

    try {
      const beforeKeys = auditLog?.enabled
        ? keysService.listKeys()
        : { keys: [] };
      const created = keysService.createKey(body);
      if (auditLog?.enabled) {
        const afterKeys = keysService.listKeys();
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request, created.key.id),
          before: getAdminKeyAuditSnapshot(beforeKeys, { key: null }),
          after: getAdminKeyAuditSnapshot(afterKeys, { key: created.key }),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.status(201).send(created);
    } catch (error) {
      return sendServiceError(reply, error, { action: 'create admin API key' });
    }
  });

  app.post<{
    Params: AdminKeyIdParams;
    Reply: AdminKeyRotateResponse | ApiErrorResponse;
  }>('/admin/keys/:id/rotate', {
    schema: getAdminRouteSchema('rotateAdminKey'),
  }, async (request, reply) => {
    try {
      const beforeKeys = auditLog?.enabled
        ? keysService.listKeys()
        : { keys: [] };
      const rotated = keysService.rotateKey(request.params.id);
      if (auditLog?.enabled) {
        const afterKeys = keysService.listKeys();
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request, request.params.id),
          before: getAdminKeyAuditSnapshot(beforeKeys, {
            key: beforeKeys.keys.find((key) => key.id === request.params.id) ?? null,
          }),
          after: getAdminKeyAuditSnapshot(afterKeys, {
            key: rotated.key,
            rotatedKey: afterKeys.keys.find((key) => key.id === request.params.id) ?? null,
          }),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.status(201).send(rotated);
    } catch (error) {
      return sendServiceError(reply, error, { action: 'rotate admin API key' });
    }
  });

  app.delete<{
    Params: AdminKeyIdParams;
    Reply: AdminKeyRevokeResponse | ApiErrorResponse;
  }>('/admin/keys/:id', {
    schema: getAdminRouteSchema('revokeAdminKey'),
  }, async (request, reply) => {
    try {
      const beforeKeys = auditLog?.enabled
        ? keysService.listKeys()
        : { keys: [] };
      const revoked = keysService.revokeKey(request.params.id);
      if (auditLog?.enabled) {
        const afterKeys = keysService.listKeys();
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request, request.params.id),
          before: getAdminKeyAuditSnapshot(
            beforeKeys,
            {
              key: beforeKeys.keys.find((key) => key.id === request.params.id) ?? null,
            },
          ),
          after: getAdminKeyAuditSnapshot(afterKeys, { key: revoked.key }),
          sourceIp: auditContext.sourceIp,
          requestId: auditContext.requestId,
          operationId: auditContext.operationId,
          route: auditContext.route,
          method: auditContext.method,
        });
      }
      return reply.send(revoked);
    } catch (error) {
      return sendServiceError(reply, error, { action: 'revoke admin API key' });
    }
  });
}

function getAdminKeyAuditSnapshot(
  response: AdminKeysListResponse,
  options: {
    key: AdminKeysListResponse['keys'][number] | null;
    rotatedKey?: AdminKeysListResponse['keys'][number] | null;
  },
): {
  key: AdminKeysListResponse['keys'][number] | null;
  rotatedKey?: AdminKeysListResponse['keys'][number] | null;
  totalKeys: number;
} {
  return {
    key: options.key,
    ...(options.rotatedKey ? { rotatedKey: options.rotatedKey } : {}),
    totalKeys: response.keys.length,
  };
}
