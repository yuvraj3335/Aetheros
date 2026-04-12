import type { ApiErrorCode } from '../../shared/api-types.js';

export class AdminServiceError extends Error {
  readonly statusCode: number;
  readonly errorCode?: ApiErrorCode;

  constructor(statusCode: number, message: string, errorCode?: ApiErrorCode) {
    super(message);
    this.name = 'AdminServiceError';
    this.statusCode = statusCode;
    this.errorCode = errorCode;
  }
}

export function isAdminServiceError(error: unknown): error is AdminServiceError {
  return error instanceof AdminServiceError;
}
