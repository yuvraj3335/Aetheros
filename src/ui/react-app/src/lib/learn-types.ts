import type { To } from 'react-router-dom';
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

export type LearnTutorialId =
  | 'local-dev'
  | 'datadog'
  | 'elastic'
  | 'otlp-collector'
  | 'compliance-audit';

export type HttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

export interface TutorialSpec {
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

export interface PageLearnContextSpec {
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

export interface PageLearnContext {
  tutorialLabel: string;
  tutorialTo: To;
  apiLabel: string;
  apiTo: To;
}

export type {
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
};
