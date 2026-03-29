import type { FastifyReply } from 'fastify';
import type { ApiErrorResponse } from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { isAdminServiceError } from '../services/errors.js';

export function sendServiceError(
  reply: FastifyReply,
  error: unknown,
  fallback: {
    action?: string;
    message?: string;
    statusCode?: number;
  } = {},
): FastifyReply {
  if (isAdminServiceError(error)) {
    return reply.status(error.statusCode).send({
      error: error.message,
    } satisfies ApiErrorResponse);
  }

  const message = fallback.message
    ?? (fallback.action
      ? `Failed to ${fallback.action}: ${getErrorMessage(error)}`
      : getErrorMessage(error));

  return reply.status(fallback.statusCode ?? 500).send({
    error: message,
  } satisfies ApiErrorResponse);
}
