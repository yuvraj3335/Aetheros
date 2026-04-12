import type { FastifyReply } from 'fastify';
import type {
  ApiErrorCode,
} from '../../shared/api-types.js';
import { getErrorMessage } from '../../utils/errors.js';
import { sendApiError } from '../api-errors.js';
import { isAdminServiceError } from '../services/errors.js';

export function sendServiceError(
  reply: FastifyReply,
  error: unknown,
  fallback: {
    action?: string;
    code?: ApiErrorCode;
    message?: string;
    statusCode?: number;
  } = {},
): FastifyReply {
  if (isAdminServiceError(error)) {
    return sendApiError(reply, {
      statusCode: error.statusCode,
      message: error.message,
      ...(error.errorCode ? { code: error.errorCode } : {}),
    });
  }

  const message = fallback.message
    ?? (fallback.action
      ? `Failed to ${fallback.action}: ${getErrorMessage(error)}`
      : getErrorMessage(error));

  return sendApiError(reply, {
    statusCode: fallback.statusCode ?? 500,
    message,
    ...(fallback.code ? { code: fallback.code } : {}),
  });
}
