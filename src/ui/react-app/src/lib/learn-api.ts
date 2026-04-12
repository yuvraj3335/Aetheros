import { HTTP_METHOD_ORDER, getLearnApiAnchorId } from './learn-content.js';
import { buildAdminAuthHeaders, reportAdminAuthFailure } from './admin-auth.js';
import type {
  LearnApiDraft,
  LearnApiExecutionResult,
  LearnApiOperation,
  OpenApiDocument,
  OpenApiOperation,
  OpenApiParameter,
  OpenApiPathItem,
  OpenApiReference,
  OpenApiRequestBody,
  OpenApiResponseObject,
  OpenApiSchema,
} from './learn-types.js';

export function buildLearnApiOperations(document: OpenApiDocument | null | undefined): LearnApiOperation[] {
  if (!document?.paths) {
    return [];
  }

  const operations: LearnApiOperation[] = [];

  Object.entries(document.paths).forEach(([path, pathItem]) => {
    const resolvedPathItem = pathItem as OpenApiPathItem;
    HTTP_METHOD_ORDER.forEach((method) => {
      const rawOperation = getOperationForMethod(resolvedPathItem, method);
      if (!rawOperation?.operationId || rawOperation.tags?.includes('Auth')) {
        return;
      }

      const parameters = resolveOperationParameters(document, resolvedPathItem, rawOperation);
      const requestBody = resolveRequestBody(document, rawOperation.requestBody);
      const successResponse = pickSuccessResponse(document, rawOperation.responses);
      const pathParamsExample = buildParameterExample(parameters.filter((parameter) => parameter.in === 'path'));
      const queryExample = buildParameterExample(parameters.filter((parameter) => parameter.in === 'query'));
      const requestBodyExample = requestBody
        ? buildSchemaExample(document, pickJsonSchema(requestBody.content))
        : undefined;
      const responseExample = successResponse
        ? buildSchemaExample(document, pickJsonSchema(successResponse.content))
        : undefined;
      const description = rawOperation.summary
        ?? rawOperation.description
        ?? successResponse?.description
        ?? `${method} ${path}`;

      operations.push({
        id: rawOperation.operationId,
        anchorId: getLearnApiAnchorId(rawOperation.operationId),
        tag: rawOperation.tags?.[0] ?? 'General',
        method,
        path,
        label: `${method} ${path}`,
        description,
        requiresAuth: Array.isArray(rawOperation.security) && rawOperation.security.length > 0,
        pathParamsExample,
        queryExample,
        requestBodyExample,
        responseExample,
      });
    });
  });

  return operations.sort((left, right) => {
    const tagOrder = left.tag.localeCompare(right.tag);
    if (tagOrder !== 0) {
      return tagOrder;
    }

    const methodOrder = HTTP_METHOD_ORDER.indexOf(left.method) - HTTP_METHOD_ORDER.indexOf(right.method);
    if (methodOrder !== 0) {
      return methodOrder;
    }

    return left.path.localeCompare(right.path);
  });
}

export function filterLearnApiOperations(
  operations: LearnApiOperation[],
  searchTerm: string,
): LearnApiOperation[] {
  const normalized = searchTerm.trim().toLowerCase();
  if (!normalized) {
    return operations;
  }

  return operations.filter((operation) => (
    `${operation.label} ${operation.description} ${operation.tag}`.toLowerCase().includes(normalized)
  ));
}

export function createLearnApiDraft(operation: LearnApiOperation): LearnApiDraft {
  const hasStoredApiKey = buildAdminAuthHeaders().has('x-api-key');

  return {
    pathParamsText: stringifyEditableJson(operation.pathParamsExample),
    queryText: stringifyEditableJson(operation.queryExample),
    headersText: stringifyEditableJson(operation.requiresAuth && !hasStoredApiKey ? { 'X-API-Key': 'set-me' } : {}),
    bodyText: stringifyEditableJson(operation.requestBodyExample),
  };
}

export async function executeLearnApiRequest(
  operation: LearnApiOperation,
  draft: LearnApiDraft,
): Promise<LearnApiExecutionResult> {
  const pathParams = parseEditableJson(draft.pathParamsText, 'Path params');
  const queryParams = parseEditableJson(draft.queryText, 'Query params');
  const headers = parseEditableJson(draft.headersText, 'Headers');
  const body = parseEditableJson(draft.bodyText, 'Request body');

  const resolvedPath = replacePathParameters(operation.path, pathParams);
  const url = new URL(resolvedPath, typeof window !== 'undefined' ? window.location.origin : 'http://localhost');
  Object.entries(asStringRecord(queryParams)).forEach(([key, value]) => {
    url.searchParams.set(key, value);
  });

  const requestHeaders = buildAdminAuthHeaders();
  requestHeaders.set('accept', 'application/json');
  Object.entries(asStringRecord(headers)).forEach(([key, value]) => {
    requestHeaders.set(key, value);
  });

  const hasBody = body !== undefined && body !== null && operation.method !== 'GET' && operation.method !== 'HEAD';
  if (hasBody && !requestHeaders.has('content-type')) {
    requestHeaders.set('content-type', 'application/json');
  }

  const response = await fetch(url.pathname + url.search, {
    method: operation.method,
    headers: requestHeaders,
    ...(hasBody ? { body: JSON.stringify(body) } : {}),
  });

  const contentType = response.headers.get('content-type') ?? '';
  const responseHeaders = Object.fromEntries(response.headers.entries());
  const rawText = await response.text();
  const bodyText = formatLearnApiResponseBody(rawText, contentType);

  if (response.status === 401 || response.status === 403) {
    reportAdminAuthFailure({
      message: extractApiErrorMessage(rawText, contentType),
    });
  }

  return {
    method: operation.method,
    url: url.pathname + url.search,
    ok: response.ok,
    status: response.status,
    contentType,
    bodyText,
    responseHeaders,
  };
}

function formatLearnApiResponseBody(rawText: string, contentType: string): string {
  if (!rawText) {
    return '(empty response)';
  }

  if (!contentType.includes('application/json')) {
    return rawText;
  }

  try {
    return stringifyEditableJson(JSON.parse(rawText));
  } catch {
    return rawText;
  }
}

function extractApiErrorMessage(rawText: string, contentType: string): string | null {
  if (!rawText || !contentType.includes('application/json')) {
    return null;
  }

  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || !('error' in parsed)) {
      return null;
    }

    const errorValue = parsed.error;
    if (typeof errorValue === 'string') {
      return errorValue;
    }

    if (errorValue && typeof errorValue === 'object' && typeof errorValue.message === 'string') {
      return errorValue.message;
    }
  } catch {
    return null;
  }

  return null;
}

function getOperationForMethod(pathItem: OpenApiPathItem, method: LearnApiOperation['method']): OpenApiOperation | undefined {
  switch (method) {
    case 'GET':
      return pathItem.get;
    case 'POST':
      return pathItem.post;
    case 'PUT':
      return pathItem.put;
    case 'PATCH':
      return pathItem.patch;
    case 'DELETE':
      return pathItem.delete;
    case 'HEAD':
      return pathItem.head;
    case 'OPTIONS':
      return pathItem.options;
    default:
      return undefined;
  }
}

function resolveOperationParameters(
  document: OpenApiDocument,
  pathItem: OpenApiPathItem,
  operation: OpenApiOperation,
): OpenApiParameter[] {
  const resolved = new Map<string, OpenApiParameter>();
  [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]
    .map((parameter) => resolveParameterReference(document, parameter))
    .forEach((parameter) => {
      if (!parameter) {
        return;
      }
      resolved.set(`${parameter.in}:${parameter.name}`, parameter);
    });

  return [...resolved.values()];
}

function resolveParameterReference(
  document: OpenApiDocument,
  parameter: OpenApiParameter | OpenApiReference | undefined,
): OpenApiParameter | null {
  if (!parameter) {
    return null;
  }

  if ('$ref' in parameter) {
    const resolved = resolveReference(document, parameter.$ref) as OpenApiParameter | null;
    return resolved ? { ...resolved } : null;
  }

  return parameter;
}

function resolveRequestBody(
  document: OpenApiDocument,
  requestBody: OpenApiRequestBody | OpenApiReference | undefined,
): OpenApiRequestBody | null {
  if (!requestBody) {
    return null;
  }

  if ('$ref' in requestBody) {
    return resolveReference(document, requestBody.$ref) as OpenApiRequestBody | null;
  }

  return requestBody;
}

function resolveResponse(
  document: OpenApiDocument,
  response: OpenApiResponseObject | OpenApiReference | undefined,
): OpenApiResponseObject | null {
  if (!response) {
    return null;
  }

  if ('$ref' in response) {
    return resolveReference(document, response.$ref) as OpenApiResponseObject | null;
  }

  return response;
}

function pickSuccessResponse(
  document: OpenApiDocument,
  responses: Record<string, OpenApiResponseObject | OpenApiReference> | undefined,
): OpenApiResponseObject | null {
  if (!responses) {
    return null;
  }

  const firstSuccessStatus = Object.keys(responses)
    .filter((status) => status.startsWith('2'))
    .sort()[0];

  if (firstSuccessStatus) {
    return resolveResponse(document, responses[firstSuccessStatus]);
  }

  return resolveResponse(document, responses.default);
}

function resolveReference(document: OpenApiDocument, ref: string): unknown {
  if (ref.startsWith('#/components/schemas/')) {
    return document.components?.schemas?.[ref.slice('#/components/schemas/'.length)] ?? null;
  }
  if (ref.startsWith('#/components/parameters/')) {
    return document.components?.parameters?.[ref.slice('#/components/parameters/'.length)] ?? null;
  }
  if (ref.startsWith('#/components/requestBodies/')) {
    return document.components?.requestBodies?.[ref.slice('#/components/requestBodies/'.length)] ?? null;
  }
  if (ref.startsWith('#/components/responses/')) {
    return document.components?.responses?.[ref.slice('#/components/responses/'.length)] ?? null;
  }

  return null;
}

function pickJsonSchema(
  content: Record<string, { schema?: OpenApiSchema }> | undefined,
): OpenApiSchema | undefined {
  if (!content) {
    return undefined;
  }

  return content['application/json']?.schema
    ?? content['text/plain']?.schema
    ?? Object.values(content)[0]?.schema;
}

function buildParameterExample(parameters: OpenApiParameter[]): Record<string, unknown> {
  return Object.fromEntries(
    parameters.map((parameter) => [parameter.name, buildParameterValue(parameter)]),
  );
}

function buildParameterValue(parameter: OpenApiParameter): unknown {
  const schema = parameter.schema;
  if (!schema) {
    return defaultParameterValue(parameter.name);
  }

  const example = buildSchemaExample({ openapi: '3.1.0', paths: {} }, schema);
  if (example === undefined || example === null || example === 'example') {
    return defaultParameterValue(parameter.name);
  }

  return example;
}

function defaultParameterValue(name: string): unknown {
  switch (name) {
    case 'name':
      return 'logging';
    case 'revisionId':
      return 'logging-cfg-1';
    case 'action':
      return 'pause';
    case 'format':
      return 'yaml';
    case 'id':
      return 'rule-checkout';
    case 'limit':
      return 20;
    case 'topPaths':
      return 5;
    case 'statusMin':
      return 400;
    case 'statusMax':
      return 599;
    case 'from':
      return 'logging-cfg-1';
    case 'to':
      return 'logging-cfg-2';
    case 'since':
      return 300000;
    default:
      return 'example';
  }
}

function buildSchemaExample(
  document: OpenApiDocument,
  schema: OpenApiSchema | undefined,
  depth = 0,
  seenRefs = new Set<string>(),
): unknown {
  if (!schema) {
    return undefined;
  }

  if (depth > 4) {
    return '[truncated]';
  }

  if ('$ref' in schema) {
    if (seenRefs.has(schema.$ref)) {
      return '[circular]';
    }

    const resolved = resolveReference(document, schema.$ref) as OpenApiSchema | null;
    return buildSchemaExample(document, resolved ?? undefined, depth + 1, new Set([...seenRefs, schema.$ref]));
  }

  if (schema.example !== undefined) {
    return schema.example;
  }
  if (Array.isArray(schema.examples) && schema.examples.length > 0) {
    return schema.examples[0];
  }
  if (schema.const !== undefined) {
    return schema.const;
  }
  if (Array.isArray(schema.enum) && schema.enum.length > 0) {
    return schema.enum[0];
  }
  if (schema.default !== undefined) {
    return schema.default;
  }
  if (Array.isArray(schema.oneOf) && schema.oneOf[0]) {
    return buildSchemaExample(document, schema.oneOf[0], depth + 1, seenRefs);
  }
  if (Array.isArray(schema.anyOf) && schema.anyOf[0]) {
    return buildSchemaExample(document, schema.anyOf[0], depth + 1, seenRefs);
  }
  if (Array.isArray(schema.allOf) && schema.allOf.length > 0) {
    return schema.allOf.reduce<Record<string, unknown>>((accumulator, child) => {
      const next = buildSchemaExample(document, child, depth + 1, seenRefs);
      if (next && typeof next === 'object' && !Array.isArray(next)) {
        return {
          ...accumulator,
          ...next as Record<string, unknown>,
        };
      }
      return accumulator;
    }, {});
  }

  switch (schema.type) {
    case 'object': {
      const properties = Object.entries(schema.properties ?? {}).slice(0, 8);
      if (properties.length === 0) {
        if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
          return {
            exampleKey: buildSchemaExample(document, schema.additionalProperties, depth + 1, seenRefs),
          };
        }

        return {};
      }

      return Object.fromEntries(
        properties.map(([key, value]) => [key, buildSchemaExample(document, value, depth + 1, seenRefs)]),
      );
    }
    case 'array':
      return schema.items ? [buildSchemaExample(document, schema.items, depth + 1, seenRefs)] : [];
    case 'integer':
      return 1;
    case 'number':
      return 1;
    case 'boolean':
      return true;
    case 'string':
      return exampleStringForSchema(schema);
    default:
      return 'example';
  }
}

function exampleStringForSchema(schema: Exclude<OpenApiSchema, OpenApiReference>): string {
  switch (schema.format) {
    case 'uri':
      return 'https://example.com';
    case 'date-time':
      return '2026-03-30T00:00:00.000Z';
    case 'email':
      return 'operator@example.com';
    default:
      return 'example';
  }
}

function stringifyEditableJson(value: unknown): string {
  if (
    value === undefined
    || value === null
    || (typeof value === 'object' && !Array.isArray(value) && Object.keys(value as Record<string, unknown>).length === 0)
  ) {
    return '';
  }

  return `${JSON.stringify(value, null, 2)}\n`;
}

function parseEditableJson(value: string, label: string): unknown {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  try {
    return JSON.parse(trimmed);
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON';
    throw new Error(`${label} must be valid JSON: ${message}`, {
      cause: error,
    });
  }
}

function replacePathParameters(path: string, pathParams: unknown): string {
  const params = asStringRecord(pathParams);
  return path.replace(/\{([^}]+)\}/g, (_full, key: string) => {
    const fallback = defaultParameterValue(key);
    return encodeURIComponent(params[key] ?? String(fallback));
  });
}

function asStringRecord(value: unknown): Record<string, string> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(value)
      .filter(([, entry]) => entry !== undefined && entry !== null && entry !== '')
      .map(([key, entry]) => [key, typeof entry === 'string' ? entry : JSON.stringify(entry)]),
  );
}
