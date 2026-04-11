import SwaggerParser from '@apidevtools/swagger-parser';

const HTTP_METHODS = ['get', 'put', 'post', 'delete', 'patch', 'head', 'options'] as const;

type HttpMethod = (typeof HTTP_METHODS)[number];
type JsonSchema = Record<string, unknown>;
type ComparisonMode = 'request' | 'response';

export interface OpenApiParameter {
  name?: string;
  in?: 'path' | 'query' | 'header' | 'cookie';
  required?: boolean;
  schema?: JsonSchema;
}

export interface OpenApiMediaType {
  schema?: JsonSchema;
}

export interface OpenApiRequestBody {
  required?: boolean;
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiResponse {
  content?: Record<string, OpenApiMediaType>;
}

export interface OpenApiOperation {
  parameters?: OpenApiParameter[];
  requestBody?: OpenApiRequestBody;
  responses?: Record<string, OpenApiResponse>;
}

export interface OpenApiPathItem {
  parameters?: OpenApiParameter[];
  get?: OpenApiOperation;
  put?: OpenApiOperation;
  post?: OpenApiOperation;
  delete?: OpenApiOperation;
  patch?: OpenApiOperation;
  head?: OpenApiOperation;
  options?: OpenApiOperation;
}

export interface OpenApiDocument {
  paths?: Record<string, OpenApiPathItem>;
}

export interface OpenApiBreakingChange {
  location: string;
  problem: string;
}

type SeenPairs = WeakMap<object, WeakSet<object>>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return value != null && typeof value === 'object' && !Array.isArray(value);
}

export async function loadOpenApiDocument(specPath: string): Promise<OpenApiDocument> {
  return await SwaggerParser.validate(specPath) as OpenApiDocument;
}

function mergeParameters(
  pathParameters?: OpenApiParameter[],
  operationParameters?: OpenApiParameter[],
): Map<string, OpenApiParameter> {
  const merged = new Map<string, OpenApiParameter>();

  for (const parameter of [...(pathParameters ?? []), ...(operationParameters ?? [])]) {
    if (!parameter.name || !parameter.in) {
      continue;
    }

    merged.set(`${parameter.in}:${parameter.name}`, parameter);
  }

  return merged;
}

function addChange(
  changes: OpenApiBreakingChange[],
  location: string,
  problem: string,
): void {
  changes.push({ location, problem });
}

function normalizeTypes(schema: JsonSchema): string[] {
  const explicitType = schema.type;
  if (typeof explicitType === 'string') {
    return [explicitType];
  }
  if (Array.isArray(explicitType)) {
    return explicitType.filter((value): value is string => typeof value === 'string');
  }
  if (schema.properties && isRecord(schema.properties)) {
    return ['object'];
  }
  if (schema.items && isRecord(schema.items)) {
    return ['array'];
  }
  return [];
}

function isNullable(schema: JsonSchema): boolean {
  if (schema.nullable === true) {
    return true;
  }

  const type = schema.type;
  return Array.isArray(type) && type.includes('null');
}

function markCompared(seen: SeenPairs, baseSchema: JsonSchema, currentSchema: JsonSchema): boolean {
  let currentSchemas = seen.get(baseSchema);
  if (!currentSchemas) {
    currentSchemas = new WeakSet<object>();
    seen.set(baseSchema, currentSchemas);
  }

  if (currentSchemas.has(currentSchema)) {
    return true;
  }

  currentSchemas.add(currentSchema);
  return false;
}

function compareEnumValues(
  baseSchema: JsonSchema,
  currentSchema: JsonSchema,
  location: string,
  mode: ComparisonMode,
  changes: OpenApiBreakingChange[],
): void {
  if (mode !== 'request') {
    return;
  }

  const baseEnum = Array.isArray(baseSchema.enum) ? baseSchema.enum : undefined;
  const currentEnum = Array.isArray(currentSchema.enum) ? currentSchema.enum : undefined;
  if (!baseEnum || !currentEnum) {
    return;
  }

  const missingValues = baseEnum.filter((value) =>
    !currentEnum.some((candidate) => Object.is(candidate, value)),
  );
  if (missingValues.length > 0) {
    addChange(
      changes,
      location,
      `removed allowed enum values: ${missingValues.map((value) => JSON.stringify(value)).join(', ')}`,
    );
  }
}

function compareObjectSchema(
  baseSchema: JsonSchema,
  currentSchema: JsonSchema,
  location: string,
  mode: ComparisonMode,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): void {
  const baseProperties = isRecord(baseSchema.properties)
    ? baseSchema.properties as Record<string, JsonSchema>
    : {};
  const currentProperties = isRecord(currentSchema.properties)
    ? currentSchema.properties as Record<string, JsonSchema>
    : {};

  if (mode === 'request') {
    const baseRequired = new Set(Array.isArray(baseSchema.required) ? baseSchema.required.filter((value): value is string => typeof value === 'string') : []);
    const currentRequired = Array.isArray(currentSchema.required)
      ? currentSchema.required.filter((value): value is string => typeof value === 'string')
      : [];

    for (const propertyName of currentRequired) {
      if (!baseRequired.has(propertyName)) {
        addChange(changes, `${location}.${propertyName}`, 'property became required');
      }
    }

    if (baseSchema.additionalProperties !== false && currentSchema.additionalProperties === false) {
      addChange(changes, location, 'object no longer allows additional properties');
    }
  } else {
    for (const propertyName of Object.keys(baseProperties)) {
      if (!(propertyName in currentProperties)) {
        addChange(changes, `${location}.${propertyName}`, 'response property was removed');
      }
    }
  }

  for (const [propertyName, baseProperty] of Object.entries(baseProperties)) {
    const currentProperty = currentProperties[propertyName];
    if (!isRecord(currentProperty)) {
      continue;
    }

    compareSchema(
      baseProperty,
      currentProperty,
      `${location}.${propertyName}`,
      mode,
      changes,
      seen,
    );
  }
}

function compareCompositeSchema(
  keyword: 'allOf' | 'anyOf' | 'oneOf',
  baseSchema: JsonSchema,
  currentSchema: JsonSchema,
  location: string,
  mode: ComparisonMode,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): boolean {
  const baseVariants = Array.isArray(baseSchema[keyword]) ? baseSchema[keyword].filter(isRecord) : undefined;
  const currentVariants = Array.isArray(currentSchema[keyword]) ? currentSchema[keyword].filter(isRecord) : undefined;

  if (!baseVariants && !currentVariants) {
    return false;
  }

  if (!baseVariants || !currentVariants) {
    addChange(changes, location, `${keyword} schema shape changed`);
    return true;
  }

  if (baseVariants.length !== currentVariants.length) {
    addChange(changes, location, `${keyword} schema branch count changed`);
  }

  for (const [index, baseVariant] of baseVariants.entries()) {
    const currentVariant = currentVariants[index];
    if (!currentVariant) {
      continue;
    }

    compareSchema(
      baseVariant,
      currentVariant,
      `${location}.${keyword}[${index}]`,
      mode,
      changes,
      seen,
    );
  }

  return true;
}

function compareSchema(
  baseSchema: JsonSchema,
  currentSchema: JsonSchema,
  location: string,
  mode: ComparisonMode,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): void {
  if (markCompared(seen, baseSchema, currentSchema)) {
    return;
  }

  for (const keyword of ['allOf', 'anyOf', 'oneOf'] as const) {
    if (compareCompositeSchema(keyword, baseSchema, currentSchema, location, mode, changes, seen)) {
      return;
    }
  }

  const baseTypes = normalizeTypes(baseSchema);
  const currentTypes = normalizeTypes(currentSchema);
  if (
    baseTypes.length > 0
    && currentTypes.length > 0
    && (baseTypes.length !== currentTypes.length || baseTypes.some((type) => !currentTypes.includes(type)))
  ) {
    addChange(
      changes,
      location,
      `schema type changed from ${baseTypes.join('|')} to ${currentTypes.join('|')}`,
    );
    return;
  }

  if (mode === 'request' && isNullable(baseSchema) && !isNullable(currentSchema)) {
    addChange(changes, location, 'schema no longer accepts null');
  }

  compareEnumValues(baseSchema, currentSchema, location, mode, changes);

  if (baseTypes.includes('object') || currentTypes.includes('object')) {
    compareObjectSchema(baseSchema, currentSchema, location, mode, changes, seen);
    return;
  }

  if (baseTypes.includes('array') || currentTypes.includes('array')) {
    const baseItems = isRecord(baseSchema.items) ? baseSchema.items as JsonSchema : undefined;
    const currentItems = isRecord(currentSchema.items) ? currentSchema.items as JsonSchema : undefined;
    if (baseItems && currentItems) {
      compareSchema(baseItems, currentItems, `${location}[]`, mode, changes, seen);
    } else if (baseItems && !currentItems) {
      addChange(changes, location, 'array item schema was removed');
    }
  }
}

function compareParameters(
  baseParameters: Map<string, OpenApiParameter>,
  currentParameters: Map<string, OpenApiParameter>,
  operationLocation: string,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): void {
  for (const [key, currentParameter] of currentParameters) {
    const baseParameter = baseParameters.get(key);
    const parameterLocation = `${operationLocation} parameter ${currentParameter.in}.${currentParameter.name}`;

    if (!baseParameter) {
      if (currentParameter.required) {
        addChange(changes, parameterLocation, 'new required parameter was added');
      }
      continue;
    }

    if (!baseParameter.required && currentParameter.required) {
      addChange(changes, parameterLocation, 'parameter became required');
    }

    if (isRecord(baseParameter.schema) && isRecord(currentParameter.schema)) {
      compareSchema(baseParameter.schema, currentParameter.schema, parameterLocation, 'request', changes, seen);
    }
  }
}

function compareRequestBody(
  baseRequestBody: OpenApiRequestBody | undefined,
  currentRequestBody: OpenApiRequestBody | undefined,
  operationLocation: string,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): void {
  if (currentRequestBody?.required && !baseRequestBody?.required) {
    addChange(changes, `${operationLocation} requestBody`, 'request body became required');
  }

  const baseContent = baseRequestBody?.content ?? {};
  const currentContent = currentRequestBody?.content ?? {};

  for (const [contentType, baseMediaType] of Object.entries(baseContent)) {
    const currentMediaType = currentContent[contentType];
    const contentLocation = `${operationLocation} requestBody ${contentType}`;
    if (!currentMediaType) {
      addChange(changes, contentLocation, 'request content type was removed');
      continue;
    }

    if (isRecord(baseMediaType.schema) && isRecord(currentMediaType.schema)) {
      compareSchema(baseMediaType.schema, currentMediaType.schema, contentLocation, 'request', changes, seen);
    }
  }
}

function compareResponses(
  baseResponses: Record<string, OpenApiResponse> | undefined,
  currentResponses: Record<string, OpenApiResponse> | undefined,
  operationLocation: string,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): void {
  for (const [statusCode, baseResponse] of Object.entries(baseResponses ?? {})) {
    const currentResponse = currentResponses?.[statusCode];
    const responseLocation = `${operationLocation} response ${statusCode}`;
    if (!currentResponse) {
      addChange(changes, responseLocation, 'response status was removed');
      continue;
    }

    const baseContent = baseResponse.content ?? {};
    const currentContent = currentResponse.content ?? {};

    for (const [contentType, baseMediaType] of Object.entries(baseContent)) {
      const currentMediaType = currentContent[contentType];
      const contentLocation = `${responseLocation} ${contentType}`;
      if (!currentMediaType) {
        addChange(changes, contentLocation, 'response content type was removed');
        continue;
      }

      if (isRecord(baseMediaType.schema) && isRecord(currentMediaType.schema)) {
        compareSchema(baseMediaType.schema, currentMediaType.schema, contentLocation, 'response', changes, seen);
      }
    }
  }
}

function compareOperation(
  pathName: string,
  method: HttpMethod,
  basePathItem: OpenApiPathItem,
  currentPathItem: OpenApiPathItem,
  changes: OpenApiBreakingChange[],
  seen: SeenPairs,
): void {
  const baseOperation = basePathItem[method];
  if (!baseOperation) {
    return;
  }

  const currentOperation = currentPathItem[method];
  const operationLocation = `${method.toUpperCase()} ${pathName}`;
  if (!currentOperation) {
    addChange(changes, operationLocation, 'operation was removed');
    return;
  }

  compareParameters(
    mergeParameters(basePathItem.parameters, baseOperation.parameters),
    mergeParameters(currentPathItem.parameters, currentOperation.parameters),
    operationLocation,
    changes,
    seen,
  );
  compareRequestBody(baseOperation.requestBody, currentOperation.requestBody, operationLocation, changes, seen);
  compareResponses(baseOperation.responses, currentOperation.responses, operationLocation, changes, seen);
}

export function collectOpenApiBreakingChanges(
  baseDocument: OpenApiDocument,
  currentDocument: OpenApiDocument,
): OpenApiBreakingChange[] {
  const changes: OpenApiBreakingChange[] = [];
  const seen: SeenPairs = new WeakMap<object, WeakSet<object>>();
  const basePaths = baseDocument.paths ?? {};
  const currentPaths = currentDocument.paths ?? {};

  for (const [pathName, basePathItem] of Object.entries(basePaths)) {
    const currentPathItem = currentPaths[pathName];
    if (!currentPathItem) {
      addChange(changes, pathName, 'path was removed');
      continue;
    }

    for (const method of HTTP_METHODS) {
      compareOperation(pathName, method, basePathItem, currentPathItem, changes, seen);
    }
  }

  return changes;
}
