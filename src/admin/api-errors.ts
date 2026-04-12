import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
} from 'fastify';
import type { Logger } from 'pino';
import type {
  ApiErrorCode,
  ApiErrorResponse,
} from '../shared/api-types.js';

interface FastifyValidationIssue {
  instancePath?: string;
  message?: string;
  keyword?: string;
  params?: {
    additionalProperty?: string;
    missingProperty?: string;
    pattern?: string;
    type?: string;
    allowedValue?: unknown;
  };
}

type FastifyValidationError = FastifyError & {
  validation?: FastifyValidationIssue[];
  validationContext?: 'body' | 'headers' | 'params' | 'querystring';
};

export function resolveApiErrorCode(statusCode: number): ApiErrorCode {
  switch (statusCode) {
    case 400:
      return 'bad_request';
    case 401:
      return 'unauthorized';
    case 403:
      return 'forbidden';
    case 404:
      return 'not_found';
    case 405:
      return 'method_not_allowed';
    case 409:
      return 'conflict';
    case 413:
      return 'payload_too_large';
    case 415:
      return 'unsupported_media_type';
    case 422:
      return 'unprocessable_entity';
    case 429:
      return 'rate_limited';
    case 501:
      return 'not_implemented';
    case 502:
      return 'bad_gateway';
    case 503:
      return 'service_unavailable';
    case 504:
      return 'gateway_timeout';
    default:
      return 'internal_error';
  }
}

export function createApiErrorResponse(input: {
  requestId: string;
  statusCode: number;
  message: string;
  code?: ApiErrorCode;
}): ApiErrorResponse {
  return {
    error: {
      code: input.code ?? resolveApiErrorCode(input.statusCode),
      message: input.message,
      requestId: input.requestId,
    },
  };
}

export function sendApiError(
  reply: FastifyReply,
  input: {
    statusCode: number;
    message: string;
    code?: ApiErrorCode;
    requestId?: string;
  },
): FastifyReply {
  return reply.status(input.statusCode).send(createApiErrorResponse({
    requestId: input.requestId ?? reply.request.id,
    statusCode: input.statusCode,
    message: input.message,
    ...(input.code ? { code: input.code } : {}),
  }));
}

export function registerApiErrorHandling(
  app: FastifyInstance,
  logger?: Logger,
  options: {
    notFoundMessage?: string;
    unhandledMessage?: string;
  } = {},
): void {
  app.setErrorHandler((error, request, reply) => {
    const fastifyError = error as FastifyValidationError;

    if (Array.isArray(fastifyError.validation)) {
      return sendApiError(reply, {
        statusCode: 400,
        message: buildValidationErrorMessage(fastifyError),
        requestId: request.id,
      });
    }

    if (fastifyError.statusCode === 413 || fastifyError.code === 'FST_ERR_CTP_BODY_TOO_LARGE') {
      return sendApiError(reply, {
        statusCode: 413,
        message: 'Payload Too Large',
        requestId: request.id,
      });
    }

    const requestError = resolveRequestError(fastifyError);
    if (requestError) {
      return sendApiError(reply, {
        statusCode: requestError.statusCode,
        message: requestError.message,
        requestId: request.id,
      });
    }

    logger?.error?.({
      err: error,
      requestId: request.id,
      method: request.method,
      route: request.routeOptions.url,
      url: request.url,
    }, 'Unhandled admin API error');

    return sendApiError(reply, {
      statusCode: 500,
      message: options.unhandledMessage ?? 'Internal server error',
      requestId: request.id,
    });
  });

  app.setNotFoundHandler((request, reply) => sendApiError(reply, {
    statusCode: 404,
    message: options.notFoundMessage ?? 'Route not found',
    requestId: request.id,
  }));
}

function buildValidationErrorMessage(error: FastifyValidationError): string {
  return error.validation!
    .map((issue) => {
      const params = issue.params;
      const rawField = params?.additionalProperty
        ?? params?.missingProperty
        ?? (issue.instancePath && issue.instancePath !== '/'
          ? issue.instancePath.slice(1).replaceAll('/', '.')
          : 'request');
      const contextLabel = error.validationContext === 'querystring'
        ? 'Query parameter'
        : error.validationContext === 'params'
          ? 'Route parameter'
          : error.validationContext === 'headers'
            ? 'Request header'
            : rawField === 'request'
              ? 'Request body'
              : 'Request body field';

      if (error.validationContext === 'querystring') {
        if (issue.keyword === 'additionalProperties' && params?.additionalProperty) {
          return `Query parameter "${params.additionalProperty}" is not supported`;
        }

        if (issue.keyword === 'pattern' && params?.pattern === '^[0-9]+$' && rawField !== 'request') {
          return `Query parameter "${rawField}" must be an integer`;
        }

        if (issue.keyword === 'required' && params?.missingProperty) {
          return `Query parameter "${params.missingProperty}" is required`;
        }
      }

      if (issue.keyword === 'const' && rawField !== 'request' && 'allowedValue' in (params ?? {})) {
        return `${contextLabel} "${rawField}" must be ${JSON.stringify(params?.allowedValue)}`;
      }

      if (issue.keyword === 'required' && params?.missingProperty) {
        return `${contextLabel} "${params.missingProperty}" is required`;
      }

      if (issue.keyword === 'type' && rawField !== 'request' && params?.type) {
        return `${contextLabel} "${rawField}" must be a ${params.type}`;
      }

      if (rawField === 'request') {
        return `${contextLabel} ${issue.message ?? 'is invalid'}`;
      }

      return `${contextLabel} "${rawField}" ${issue.message ?? 'is invalid'}`;
    })
    .join('; ');
}

function resolveRequestError(error: FastifyValidationError): {
  statusCode: number;
  message: string;
} | null {
  if (error.code === 'FST_ERR_CTP_INVALID_JSON_BODY') {
    return {
      statusCode: 400,
      message: 'Request body contains invalid JSON',
    };
  }

  if (error.code === 'FST_ERR_CTP_EMPTY_JSON_BODY') {
    return {
      statusCode: 400,
      message: 'Request body must not be empty',
    };
  }

  if (error.code === 'FST_ERR_CTP_INVALID_MEDIA_TYPE') {
    return {
      statusCode: 415,
      message: error.message || 'Unsupported Media Type',
    };
  }

  if (
    typeof error.code === 'string'
    && error.code.startsWith('FST_')
    && typeof error.statusCode === 'number'
    && error.statusCode >= 400
    && error.statusCode < 500
  ) {
    return {
      statusCode: error.statusCode,
      message: error.message || 'Request failed',
    };
  }

  return null;
}
