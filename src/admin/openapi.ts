import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifySwagger from '@fastify/swagger';
import fastifySwaggerUi from '@fastify/swagger-ui';
import type { FastifyInstance, FastifySchema } from 'fastify';
import { parse as parseYaml } from 'yaml';

type JsonSchema = Record<string, unknown>;

interface OpenApiParameter {
  $ref?: string;
  name: string;
  in: 'path' | 'query' | 'header';
  required?: boolean;
  description?: string;
  schema?: JsonSchema;
}

interface OpenApiMediaType {
  schema?: JsonSchema;
}

interface OpenApiRequestBody {
  required?: boolean;
  content?: Record<string, OpenApiMediaType>;
}

interface OpenApiResponse {
  description?: string;
  content?: Record<string, OpenApiMediaType>;
}

interface OpenApiOperation {
  operationId?: string;
  tags?: string[];
  summary?: string;
  description?: string;
  security?: Array<Record<string, unknown>>;
  parameters?: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses?: Record<string, OpenApiResponse>;
}

interface OpenApiPathItem {
  parameters?: OpenApiParameter[];
  get?: OpenApiOperation;
  put?: OpenApiOperation;
  post?: OpenApiOperation;
  delete?: OpenApiOperation;
  patch?: OpenApiOperation;
  head?: OpenApiOperation;
  options?: OpenApiOperation;
}

interface OpenApiDocument {
  paths?: Record<string, OpenApiPathItem>;
  components?: {
    schemas?: Record<string, JsonSchema>;
    parameters?: Record<string, OpenApiParameter>;
  };
}

interface LocatedOperation {
  operation: OpenApiOperation;
  parameters?: OpenApiParameter[];
}

const ADMIN_OPENAPI_SPEC_PATH = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../openapi/admin-api.yaml',
);

const PREFERRED_CONTENT_TYPES = [
  'application/json',
  'text/plain',
  'text/html',
  'text/event-stream',
] as const;
const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'] as const;
const YAML_ALIAS_LIMIT = 50;

let cachedDocument: OpenApiDocument | null = null;
const cachedOperationSchemas = new Map<string, FastifySchema>();

function loadAdminOpenApiDocument(): OpenApiDocument {
  if (!cachedDocument) {
    let parsed: unknown;
    try {
      parsed = parseYaml(readFileSync(ADMIN_OPENAPI_SPEC_PATH, 'utf8'), {
        maxAliasCount: YAML_ALIAS_LIMIT,
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      throw new Error(`Failed to parse OpenAPI document at ${ADMIN_OPENAPI_SPEC_PATH}: ${message}`, {
        cause: error,
      });
    }

    if (!parsed || typeof parsed !== 'object') {
      throw new Error(`Failed to parse OpenAPI document at ${ADMIN_OPENAPI_SPEC_PATH}`);
    }

    cachedDocument = parsed as OpenApiDocument;
  }

  return cachedDocument;
}

function deepClone<T>(value: T): T {
  return structuredClone(value);
}

function resolveSchemaReferences(schema: unknown, stack: string[] = []): unknown {
  if (Array.isArray(schema)) {
    return schema.map((item) => resolveSchemaReferences(item, stack));
  }

  if (!schema || typeof schema !== 'object') {
    return schema;
  }

  const schemaRecord = schema as Record<string, unknown>;
  const ref = typeof schemaRecord.$ref === 'string' ? schemaRecord.$ref : undefined;
  if (ref) {
    if (!ref.startsWith('#/components/schemas/')) {
      throw new Error(`Unsupported OpenAPI schema reference: ${ref}`);
    }

    if (stack.includes(ref)) {
      throw new Error(`Circular OpenAPI schema reference detected: ${[...stack, ref].join(' -> ')}`);
    }

    const schemaName = ref.slice('#/components/schemas/'.length);
    const componentSchema = loadAdminOpenApiDocument().components?.schemas?.[schemaName];
    if (!componentSchema) {
      throw new Error(`Unknown OpenAPI schema reference: ${ref}`);
    }

    const resolved = resolveSchemaReferences(componentSchema, [...stack, ref]);
    const siblingEntries = Object.fromEntries(
      Object.entries(schemaRecord).filter(([key]) => key !== '$ref'),
    );

    return {
      ...(resolved as Record<string, unknown>),
      ...Object.fromEntries(
        Object.entries(siblingEntries).map(([key, value]) => [key, resolveSchemaReferences(value, stack)]),
      ),
    };
  }

  return Object.fromEntries(
    Object.entries(schemaRecord).map(([key, value]) => [key, resolveSchemaReferences(value, stack)]),
  );
}

function resolveParameterReferences(parameter: OpenApiParameter, stack: string[] = []): OpenApiParameter {
  const ref = typeof parameter.$ref === 'string' ? parameter.$ref : undefined;
  if (ref) {
    if (!ref.startsWith('#/components/parameters/')) {
      throw new Error(`Unsupported OpenAPI parameter reference: ${ref}`);
    }

    if (stack.includes(ref)) {
      throw new Error(`Circular OpenAPI parameter reference detected: ${[...stack, ref].join(' -> ')}`);
    }

    const parameterName = ref.slice('#/components/parameters/'.length);
    const componentParameter = loadAdminOpenApiDocument().components?.parameters?.[parameterName];
    if (!componentParameter) {
      throw new Error(`Unknown OpenAPI parameter reference: ${ref}`);
    }

    const resolved = resolveParameterReferences(componentParameter, [...stack, ref]);
    const siblingEntries = Object.fromEntries(
      Object.entries(parameter).filter(([key]) => key !== '$ref'),
    );

    return resolveParameterReferences({
      ...resolved,
      ...siblingEntries,
    }, stack);
  }

  return {
    ...parameter,
    ...(parameter.schema
      ? { schema: deepClone(resolveSchemaReferences(parameter.schema) as JsonSchema) }
      : {}),
  };
}

function pickMediaTypeSchema(content?: Record<string, OpenApiMediaType>): JsonSchema | undefined {
  if (!content) {
    return undefined;
  }

  for (const contentType of PREFERRED_CONTENT_TYPES) {
    const schema = content[contentType]?.schema;
    if (schema) {
      return deepClone(resolveSchemaReferences(schema) as JsonSchema);
    }
  }

  const firstSchema = Object.values(content)[0]?.schema;
  return firstSchema ? deepClone(resolveSchemaReferences(firstSchema) as JsonSchema) : undefined;
}

function buildParameterSchema(parameters: OpenApiParameter[] | undefined, location: OpenApiParameter['in']): JsonSchema | undefined {
  const selected = (parameters ?? []).filter((parameter) => parameter.in === location);
  if (selected.length === 0) {
    return undefined;
  }

  const properties: Record<string, JsonSchema> = {};
  const required: string[] = [];

  for (const parameter of selected) {
    properties[parameter.name] = parameter.schema
      ? deepClone(resolveSchemaReferences(parameter.schema) as JsonSchema)
      : {};

    if (parameter.required) {
      required.push(parameter.name);
    }
  }

  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
    additionalProperties: location === 'header',
  };
}

function mergeParameters(...parameterSets: Array<OpenApiParameter[] | undefined>): OpenApiParameter[] | undefined {
  const merged = new Map<string, OpenApiParameter>();

  for (const parameterSet of parameterSets) {
    for (const parameter of parameterSet ?? []) {
      const resolved = resolveParameterReferences(parameter);
      merged.set(`${resolved.in}:${resolved.name}`, resolved);
    }
  }

  return merged.size > 0 ? [...merged.values()] : undefined;
}

function findOperation(operationId: string): LocatedOperation {
  const document = loadAdminOpenApiDocument();

  for (const pathItem of Object.values(document.paths ?? {})) {
    for (const method of HTTP_METHODS) {
      const operation = pathItem[method];
      if (operation?.operationId === operationId) {
        return {
          operation,
          parameters: mergeParameters(pathItem.parameters, operation.parameters),
        };
      }
    }
  }

  throw new Error(`OpenAPI operation "${operationId}" was not found in ${ADMIN_OPENAPI_SPEC_PATH}`);
}

export function getAdminRouteSchema(operationId: string): FastifySchema {
  const cached = cachedOperationSchemas.get(operationId);
  if (cached) {
    return deepClone(cached);
  }

  const locatedOperation = findOperation(operationId);
  const params = buildParameterSchema(locatedOperation.parameters, 'path');
  const querystring = buildParameterSchema(locatedOperation.parameters, 'query');
  const headers = buildParameterSchema(locatedOperation.parameters, 'header');
  let body = pickMediaTypeSchema(locatedOperation.operation.requestBody?.content);
  if (body && locatedOperation.operation.requestBody?.required === false) {
    body = {
      anyOf: [
        body,
        { type: 'null' },
      ],
    };
  }

  const response = Object.fromEntries(
    Object.entries(locatedOperation.operation.responses ?? {})
      .map(([statusCode, responseObject]) => {
        const schema = pickMediaTypeSchema(responseObject.content);
        if (!schema) {
          return null;
        }

        if (responseObject.description) {
          schema.description = responseObject.description;
        }

        return [statusCode, schema];
      })
      .filter((entry): entry is [string, JsonSchema] => entry !== null),
  );

  const schema: FastifySchema = {
    ...(params ? { params } : {}),
    ...(querystring ? { querystring } : {}),
    ...(headers ? { headers } : {}),
    ...(body ? { body } : {}),
    ...(Object.keys(response).length > 0 ? { response } : {}),
  };
  (schema as Record<string, unknown>).operationId = operationId;

  cachedOperationSchemas.set(operationId, deepClone(schema));
  return schema;
}

export function registerAdminOpenApi(app: FastifyInstance): void {
  app.register(fastifySwagger, {
    mode: 'static',
    specification: {
      path: ADMIN_OPENAPI_SPEC_PATH,
      baseDir: path.dirname(ADMIN_OPENAPI_SPEC_PATH),
    },
  });

  app.register(fastifySwaggerUi, {
    routePrefix: '/api-docs',
    staticCSP: true,
    uiConfig: {
      docExpansion: 'list',
      deepLinking: false,
    },
  });
}
