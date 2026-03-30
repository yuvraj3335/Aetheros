import { dump } from 'js-yaml';
import type { To } from 'react-router-dom';
import { buildCapabilityLearnMoreTo } from './capability-help.js';
import { buildSimulationTargetOptions } from './runtime.js';
import type {
  CapabilitiesResponse,
  OpenApiDocument,
  OpenApiOperation,
  OpenApiParameter,
  OpenApiPathItem,
  OpenApiReference,
  OpenApiRequestBody,
  OpenApiResponseObject,
  OpenApiSchema,
  RecipesResponse,
  SimulateRequest,
} from '../types/api.js';

type LearnTutorialId =
  | 'local-dev'
  | 'datadog'
  | 'elastic'
  | 'otlp-collector'
  | 'compliance-audit';

type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

interface TutorialSpec {
  id: LearnTutorialId;
  recipeId: RecipesResponse['recipes'][number]['id'];
  titleOverride?: string;
  landingRoute: string;
  landingLabel: string;
  verifyRoute: string;
  verifyLabel: string;
  helpCapabilityId: string;
  questions: string[];
  sample: SimulateRequest['source'];
}

interface PageLearnContextSpec {
  tutorialId: LearnTutorialId;
  apiOperationId: string;
  questions: string[];
}

export interface LearnTutorial {
  id: LearnTutorialId;
  anchorId: string;
  recipeId: RecipesResponse['recipes'][number]['id'];
  config: RecipesResponse['recipes'][number]['config'];
  title: string;
  summary: string;
  enables: string[];
  routeTo: string;
  routeLabel: string;
  verifyTo: string;
  verifyLabel: string;
  helpCapabilityId: string;
  capabilityTo: To;
  yamlExample: string;
  envExample: string;
  envVars: string[];
  previewTarget: string | undefined;
  previewLabel: string;
  sample: SimulateRequest['source'];
  steps: Array<{
    title: string;
    description: string;
    to: string;
    label: string;
  }>;
  searchTerms: string[];
}

export interface LearnHowToEntry {
  id: string;
  question: string;
  summary: string;
  kind: 'tutorial' | 'workflow' | 'api';
  primaryLabel: string;
  primaryTo: To;
  secondaryLabel?: string;
  secondaryTo?: To;
  keywords: string[];
}

export interface LearnApiOperation {
  id: string;
  anchorId: string;
  tag: string;
  method: HttpMethod;
  path: string;
  label: string;
  description: string;
  requiresAuth: boolean;
  pathParamsExample: Record<string, unknown>;
  queryExample: Record<string, unknown>;
  requestBodyExample: unknown;
  responseExample: unknown;
}

export interface LearnApiDraft {
  pathParamsText: string;
  queryText: string;
  headersText: string;
  bodyText: string;
}

export interface LearnApiExecutionResult {
  method: HttpMethod;
  url: string;
  ok: boolean;
  status: number;
  contentType: string;
  bodyText: string;
  responseHeaders: Record<string, string>;
}

const HTTP_METHOD_ORDER: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

const TUTORIAL_SPECS: TutorialSpec[] = [
  {
    id: 'local-dev',
    recipeId: 'local-dev',
    landingRoute: '/setup?welcome=local',
    landingLabel: 'Open Setup wizard',
    verifyRoute: '/events',
    verifyLabel: 'Open Event Inspector',
    helpCapabilityId: 'guided-setup',
    questions: [
      'How do I get started locally?',
      'How do I see my first structured log?',
    ],
    sample: {
      type: 'sample',
      sample: {
        eventType: 'http.response',
        channel: 'http',
        request: {
          method: 'POST',
          path: '/orders',
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "orderId": "ord-42",\n  "customerId": "cust-7"\n}',
        },
        response: {
          statusCode: 200,
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "ok": true,\n  "orderId": "ord-42"\n}',
        },
        state: {
          '_log.tenant': 'acme',
        },
      },
    },
  },
  {
    id: 'datadog',
    recipeId: 'datadog',
    landingRoute: '/setup?welcome=datadog',
    landingLabel: 'Open Datadog path',
    verifyRoute: '/delivery',
    verifyLabel: 'Open Delivery & Controls',
    helpCapabilityId: 'http-destinations',
    questions: [
      'How do I ship logs to Datadog?',
      'How do I wire DD_API_KEY into PlugCore?',
    ],
    sample: {
      type: 'sample',
      sample: {
        eventType: 'http.error',
        channel: 'http',
        request: {
          method: 'POST',
          path: '/checkout',
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "cartId": "cart-9",\n  "customerId": "cust-7"\n}',
        },
        response: {
          statusCode: 502,
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "error": "upstream timeout"\n}',
        },
        state: {
          '_log.team': 'payments',
        },
      },
    },
  },
  {
    id: 'elastic',
    recipeId: 'elastic',
    landingRoute: '/setup?welcome=elastic',
    landingLabel: 'Open Elastic path',
    verifyRoute: '/outputs',
    verifyLabel: 'Open Outputs',
    helpCapabilityId: 'http-destinations',
    questions: [
      'How do I ship ECS logs to Elastic?',
      'How do I configure Elastic auth placeholders?',
    ],
    sample: {
      type: 'sample',
      sample: {
        eventType: 'http.response',
        channel: 'http',
        request: {
          method: 'GET',
          path: '/inventory',
          headers: {
            accept: 'application/json',
          },
        },
        response: {
          statusCode: 200,
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "items": 12,\n  "warehouse": "blr-1"\n}',
        },
        state: {
          '_log.serviceTier': 'catalog',
        },
      },
    },
  },
  {
    id: 'otlp-collector',
    recipeId: 'otlp-collector',
    landingRoute: '/setup?welcome=otlp',
    landingLabel: 'Open OTLP path',
    verifyRoute: '/delivery',
    verifyLabel: 'Open Delivery & Controls',
    helpCapabilityId: 'destination-workflows',
    questions: [
      'How do I send logs to an OTLP collector?',
      'How do I add OTLP bearer auth and resource attributes?',
    ],
    sample: {
      type: 'sample',
      sample: {
        eventType: 'http.response',
        channel: 'http',
        request: {
          method: 'POST',
          path: '/payments',
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "paymentId": "pay-1",\n  "amount": 4200\n}',
        },
        response: {
          statusCode: 201,
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "ok": true,\n  "paymentId": "pay-1"\n}',
        },
        state: {
          '_log.pipeline': 'collector',
        },
      },
    },
  },
  {
    id: 'compliance-audit',
    recipeId: 'compliance-audit',
    landingRoute: '/recipes',
    landingLabel: 'Open Recipes',
    verifyRoute: '/processing',
    verifyLabel: 'Open Processing',
    helpCapabilityId: 'redaction',
    questions: [
      'How do I enable compliance audit logging?',
      'How do I keep a durable local audit trail with strict redaction?',
    ],
    sample: {
      type: 'sample',
      sample: {
        eventType: 'http.error',
        channel: 'audit',
        request: {
          method: 'POST',
          path: '/claims',
          headers: {
            'content-type': 'application/json',
            authorization: 'Bearer secret-token',
          },
          body: '{\n  "customerEmail": "jane@example.com",\n  "ssn": "123-45-6789"\n}',
        },
        response: {
          statusCode: 403,
          headers: {
            'content-type': 'application/json',
          },
          body: '{\n  "error": "forbidden"\n}',
        },
        state: {
          '_audit.actor': 'compliance-reviewer',
        },
      },
    },
  },
];

const PAGE_LEARN_CONTEXTS: Record<string, PageLearnContextSpec> = {
  '/': {
    tutorialId: 'local-dev',
    apiOperationId: 'getHealth',
    questions: ['How do I understand the current runtime posture?'],
  },
  '/capabilities': {
    tutorialId: 'local-dev',
    apiOperationId: 'getCapabilities',
    questions: ['How do I browse what PlugCore can do?'],
  },
  '/setup': {
    tutorialId: 'local-dev',
    apiOperationId: 'runPluginPreflight',
    questions: ['How do I configure PlugCore with the guided setup wizard?'],
  },
  '/recipes': {
    tutorialId: 'datadog',
    apiOperationId: 'listRecipes',
    questions: ['How do I start from a built-in recipe?'],
  },
  '/channels': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'getPluginDetail',
    questions: ['How do I inspect default versus audit channel behavior?'],
  },
  '/outputs': {
    tutorialId: 'datadog',
    apiOperationId: 'getPluginDetail',
    questions: ['How do I add or inspect remote destinations?'],
  },
  '/events': {
    tutorialId: 'local-dev',
    apiOperationId: 'getRecentEvents',
    questions: ['How do I inspect recent events?', 'How do I search the event buffer?'],
  },
  '/simulator': {
    tutorialId: 'otlp-collector',
    apiOperationId: 'simulateEvent',
    questions: ['How do I preview a payload before delivery?'],
  },
  '/delivery': {
    tutorialId: 'datadog',
    apiOperationId: 'runPluginRuntimeAction',
    questions: ['How do I pause, resume, or flush delivery?'],
  },
  '/spillover': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'runPluginRuntimeAction',
    questions: ['How do I replay or purge spillover data?'],
  },
  '/metrics': {
    tutorialId: 'otlp-collector',
    apiOperationId: 'getMetricsJson',
    questions: ['How do I inspect delivery telemetry and alerts?'],
  },
  '/reuse': {
    tutorialId: 'datadog',
    apiOperationId: 'getConfig',
    questions: ['How do I manage reusable delivery defaults and templates?'],
  },
  '/processing': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'previewPrivacy',
    questions: ['How do I preview redaction and masking changes?'],
  },
  '/configuration': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'validateConfigDraft',
    questions: ['How do I edit the logging config and validate it safely?'],
  },
  '/learn': {
    tutorialId: 'local-dev',
    apiOperationId: 'getCapabilities',
    questions: ['How do I learn PlugCore without leaving the product?'],
  },
};

export interface PageLearnContext {
  tutorialLabel: string;
  tutorialTo: To;
  apiLabel: string;
  apiTo: To;
}

export function getLearnTutorialAnchorId(tutorialId: LearnTutorialId): string {
  return `tutorial-${tutorialId}`;
}

export function getLearnApiAnchorId(operationId: string): string {
  return `api-${operationId}`;
}

export function buildLearnTutorials(
  recipes: RecipesResponse | null | undefined,
  capabilities: CapabilitiesResponse | null | undefined,
): LearnTutorial[] {
  const recipeMap = new Map((recipes?.recipes ?? []).map((recipe) => [recipe.id, recipe]));

  return TUTORIAL_SPECS.flatMap((spec) => {
    const recipe = recipeMap.get(spec.recipeId);
    if (!recipe) {
      return [];
    }

    const envVars = extractEnvVarNames(recipe.config);
    const previewOption = buildSimulationTargetOptions(recipe.config).find((option) => option.value !== '');
    const capability = findCapability(capabilities, spec.helpCapabilityId);
    const yamlExample = dump({
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
          config: recipe.config,
        },
      },
    }, { noRefs: true, lineWidth: -1 });

    const steps = [
      {
        title: `Start from ${recipe.name}`,
        description: recipe.description,
        to: spec.landingRoute,
        label: spec.landingLabel,
      },
      {
        title: 'Set the environment',
        description: envVars.length > 1
          ? `PlugCore needs ${envVars.join(', ')} before you apply this recipe.`
          : 'Set the upstream target and any required secret placeholders before you apply this recipe.',
        to: spec.landingRoute,
        label: 'Open the guided workflow',
      },
      {
        title: 'Copy the YAML escape hatch',
        description: 'The same recipe can be pasted into a bootstrap config if you want to start from YAML instead of the UI.',
        to: '/configuration',
        label: 'Open Configuration',
      },
      {
        title: 'Preview the expected output',
        description: capability?.summary
          ?? 'Use the simulator-backed preview to inspect the shaped event or target payload before you apply the config.',
        to: '/simulator',
        label: 'Open Payload Simulator',
      },
      {
        title: 'Verify live behavior',
        description: capability?.help?.whyItMatters
          ?? 'Use the runtime surfaces to confirm that the config behaves the way you expect once traffic starts flowing.',
        to: spec.verifyRoute,
        label: spec.verifyLabel,
      },
    ];

    return [{
      id: spec.id,
      anchorId: getLearnTutorialAnchorId(spec.id),
      recipeId: recipe.id,
      config: recipe.config,
      title: spec.titleOverride ?? recipe.name,
      summary: recipe.description,
      enables: recipe.enables,
      routeTo: spec.landingRoute,
      routeLabel: spec.landingLabel,
      verifyTo: spec.verifyRoute,
      verifyLabel: spec.verifyLabel,
      helpCapabilityId: spec.helpCapabilityId,
      capabilityTo: buildCapabilityLearnMoreTo(spec.helpCapabilityId),
      yamlExample,
      envExample: buildEnvExample(envVars),
      envVars,
      previewTarget: previewOption?.value,
      previewLabel: previewOption?.label ?? 'Canonical event preview',
      sample: spec.sample,
      steps,
      searchTerms: [
        recipe.name,
        recipe.description,
        ...recipe.enables,
        ...spec.questions,
        ...(capability ? [capability.name, capability.summary] : []),
      ],
    }];
  });
}

export function buildLearnHowToEntries(
  tutorials: LearnTutorial[],
  operations: LearnApiOperation[],
): LearnHowToEntry[] {
  const tutorialMap = new Map(tutorials.map((tutorial) => [tutorial.id, tutorial]));
  const operationMap = new Map(operations.map((operation) => [operation.id, operation]));
  const entries: LearnHowToEntry[] = [];

  tutorials.forEach((tutorial) => {
    const tutorialQuestions = TUTORIAL_SPECS.find((spec) => spec.id === tutorial.id)?.questions ?? [];
    tutorialQuestions.forEach((question) => {
      entries.push({
        id: `${tutorial.id}:${question}`,
        question,
        summary: tutorial.summary,
        kind: 'tutorial',
        primaryLabel: tutorial.title,
        primaryTo: { pathname: '/learn', hash: `#${tutorial.anchorId}` },
        secondaryLabel: tutorial.routeLabel,
        secondaryTo: tutorial.routeTo,
        keywords: tutorial.searchTerms,
      });
    });
  });

  Object.entries(PAGE_LEARN_CONTEXTS).forEach(([pathname, context]) => {
    const tutorial = tutorialMap.get(context.tutorialId);
    const operation = operationMap.get(context.apiOperationId);
    if (!tutorial) {
      return;
    }

    context.questions.forEach((question) => {
      entries.push({
        id: `${pathname}:${question}`,
        question,
        summary: operation
          ? `${operation.method} ${operation.path} backs this workflow in the admin API.`
          : `${tutorial.title} is the fastest guided path for this workflow.`,
        kind: operation ? 'workflow' : 'tutorial',
        primaryLabel: pathname === '/learn' ? 'Stay on Learn' : `Open ${pathname === '/' ? 'Dashboard' : pathname.slice(1)}`,
        primaryTo: pathname,
        secondaryLabel: operation ? 'Open API reference' : tutorial.title,
        secondaryTo: operation
          ? { pathname: '/learn', hash: `#${operation.anchorId}` }
          : { pathname: '/learn', hash: `#${tutorial.anchorId}` },
        keywords: [
          question,
          tutorial.title,
          tutorial.summary,
          pathname,
          operation?.label ?? '',
          operation?.description ?? '',
        ],
      });
    });
  });

  operations
    .filter((operation) => operation.method === 'GET')
    .slice(0, 10)
    .forEach((operation) => {
      entries.push({
        id: `api:${operation.id}`,
        question: `How do I call ${operation.method} ${operation.path}?`,
        summary: operation.description,
        kind: 'api',
        primaryLabel: operation.label,
        primaryTo: { pathname: '/learn', hash: `#${operation.anchorId}` },
        secondaryLabel: 'Open Swagger UI',
        secondaryTo: '/api-docs',
        keywords: [operation.method, operation.path, operation.label, operation.description, operation.tag],
      });
    });

  return entries.sort((left, right) => left.question.localeCompare(right.question));
}

export function filterLearnHowToEntries(
  entries: LearnHowToEntry[],
  searchTerm: string,
): LearnHowToEntry[] {
  const normalized = searchTerm.trim().toLowerCase();
  if (!normalized) {
    return entries;
  }

  return entries.filter((entry) => {
    const haystack = [
      entry.question,
      entry.summary,
      ...entry.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(normalized);
  });
}

export function buildLearnApiOperations(document: OpenApiDocument | null | undefined): LearnApiOperation[] {
  if (!document?.paths) {
    return [];
  }

  const operations: LearnApiOperation[] = [];

  Object.entries(document.paths).forEach(([path, pathItem]) => {
    const resolvedPathItem = pathItem as OpenApiPathItem;
    HTTP_METHOD_ORDER.forEach((method) => {
      const rawOperation = getOperationForMethod(resolvedPathItem, method);
      if (!rawOperation?.operationId) {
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
  return {
    pathParamsText: stringifyEditableJson(operation.pathParamsExample),
    queryText: stringifyEditableJson(operation.queryExample),
    headersText: stringifyEditableJson(operation.requiresAuth ? { 'X-API-Key': 'set-me' } : {}),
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

  const requestHeaders: Record<string, string> = {
    accept: 'application/json',
    ...asStringRecord(headers),
  };

  const hasBody = body !== undefined && body !== null && operation.method !== 'GET' && operation.method !== 'HEAD';
  if (hasBody) {
    requestHeaders['content-type'] = 'application/json';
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

export function getPageLearnContext(
  pathname: string,
  tutorials: LearnTutorial[],
): PageLearnContext | null {
  const context = PAGE_LEARN_CONTEXTS[pathname];
  if (!context) {
    return null;
  }

  const tutorial = tutorials.find((entry) => entry.id === context.tutorialId);
  if (!tutorial) {
    return null;
  }

  return {
    tutorialLabel: tutorial.title,
    tutorialTo: { pathname: '/learn', hash: `#${tutorial.anchorId}` },
    apiLabel: 'API reference',
    apiTo: { pathname: '/learn', hash: `#${getLearnApiAnchorId(context.apiOperationId)}` },
  };
}

function buildEnvExample(envVars: string[]): string {
  const lines = [
    `export PLUGCORE_TARGET="${defaultExampleValue('PLUGCORE_TARGET')}"`,
    ...envVars
      .filter((value) => value !== 'PLUGCORE_TARGET')
      .map((name) => `export ${name}="${defaultExampleValue(name)}"`),
    'npx plugcore --target "$PLUGCORE_TARGET"',
  ];

  return lines.join('\n');
}

function extractEnvVarNames(value: unknown, found = new Set<string>()): string[] {
  if (Array.isArray(value)) {
    value.forEach((entry) => {
      extractEnvVarNames(entry, found);
    });
  } else if (value && typeof value === 'object') {
    Object.entries(value).forEach(([key, entry]) => {
      if (key.endsWith('Env') && typeof entry === 'string' && entry.trim()) {
        found.add(entry.trim());
        return;
      }

      extractEnvVarNames(entry, found);
    });
  }

  return [...found].sort();
}

function defaultExampleValue(name: string): string {
  switch (name) {
    case 'PLUGCORE_TARGET':
      return 'http://localhost:8080';
    case 'DD_API_KEY':
      return 'set-me';
    case 'ELASTIC_USERNAME':
      return 'elastic';
    case 'ELASTIC_PASSWORD':
      return 'change-me';
    case 'OTLP_TOKEN':
      return 'set-me';
    default:
      return 'set-me';
  }
}

function findCapability(
  capabilities: CapabilitiesResponse | null | undefined,
  capabilityId: string,
) {
  for (const category of capabilities?.categories ?? []) {
    const capability = category.capabilities.find((entry) => entry.id === capabilityId);
    if (capability) {
      return capability;
    }
  }

  return null;
}

function getOperationForMethod(pathItem: OpenApiPathItem, method: HttpMethod): OpenApiOperation | undefined {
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
  return path.replace(/\{([^}]+)\}/g, (_full, key: string) => encodeURIComponent(params[key] ?? defaultParameterValue(key).toString()));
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
