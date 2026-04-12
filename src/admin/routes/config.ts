import type { FastifyInstance } from 'fastify';
import type {
  ConfigGetResponse,
  ApiErrorResponse,
  ConfigExportResponse,
  ConfigImportRequest,
  ConfigImportResponse,
  ConfigValidateRequest,
  ConfigValidationResponse,
  ConfigUpdateRequest,
  ConfigUpdateResponse,
} from '../../shared/api-types.js';
import {
  type AdminAuditLog,
  buildAdminMutationAuditContext,
  resolveAdminAuditAction,
} from '../audit-log.js';
import { sendApiError } from '../api-errors.js';
import { getAdminRouteSchema } from '../openapi.js';
import type { ConfigService } from '../services/config.js';
import {
  resolveConfigExportFormat,
  resolveConfigImportRequest,
  resolveConfigValidationRequest,
  resolveRuntimeConfigUpdate,
} from '../services/config.js';
import { sendServiceError } from './service-errors.js';

export function registerConfigRoutes(
  app: FastifyInstance,
  configService: ConfigService,
  options: {
    auditLog?: AdminAuditLog;
  } = {},
): void {
  const auditLog = options.auditLog;

  app.get<{ Reply: ConfigGetResponse | ApiErrorResponse }>('/config', {
    schema: getAdminRouteSchema('getConfig'),
  }, async (_request, reply) => {
    try {
      return reply.send(configService.getConfig());
    } catch (error) {
      return sendServiceError(reply, error, { action: 'fetch config' });
    }
  });

  app.post<{
    Body: ConfigValidateRequest;
    Reply: ConfigValidationResponse | ApiErrorResponse;
  }>('/config/validate', {
    schema: getAdminRouteSchema('validateConfigDraft'),
  }, async (request, reply) => {
    try {
      const validationRequest = resolveConfigValidationRequest(request.body);
      return reply.send(configService.validateConfigDraft(validationRequest));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.post<{
    Body: ConfigImportRequest;
    Reply: ConfigImportResponse | ApiErrorResponse;
  }>('/config/import', {
    schema: getAdminRouteSchema('importConfig'),
  }, async (request, reply) => {
    try {
      const importRequest = resolveConfigImportRequest(request.body);
      return reply.send(configService.importConfig(importRequest));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.get<{
    Params: { format: string };
    Reply: ConfigExportResponse | ApiErrorResponse;
  }>('/config/export/:format', {
    schema: getAdminRouteSchema('exportConfig'),
  }, async (request, reply) => {
    try {
      return reply.send(configService.exportConfig(resolveConfigExportFormat(request.params.format)));
    } catch (error) {
      return sendServiceError(reply, error);
    }
  });

  app.put<{
    Body: ConfigUpdateRequest;
    Reply: ConfigUpdateResponse | ApiErrorResponse;
  }>('/config', {
    schema: getAdminRouteSchema('updateConfig'),
  }, async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: 'Request body must be a JSON object',
      });
    }

    try {
      const beforeConfig = auditLog?.enabled
        ? getRuntimeConfigAuditSnapshot(configService.getConfig())
        : null;
      const update = resolveRuntimeConfigUpdate(body);
      const result = await configService.updateRuntimeConfig(update);
      if (auditLog?.enabled) {
        const auditContext = buildAdminMutationAuditContext(request);
        await auditLog.recordMutation({
          actor: auditContext.actor,
          action: resolveAdminAuditAction(request),
          before: beforeConfig,
          after: result.config,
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

function getRuntimeConfigAuditSnapshot(config: ConfigGetResponse): {
  proxy: {
    timeout: number;
  };
} | null {
  if (!('proxy' in config)) {
    return null;
  }

  return {
    proxy: {
      timeout: config.proxy.timeout,
    },
  };
}
