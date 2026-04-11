import type { HttpMethod, LearnTutorialId, PageLearnContextSpec, TutorialSpec } from './learn-types.js';
import { getOperatorRouteLabel } from '../navigation-model.js';

export const HTTP_METHOD_ORDER: HttpMethod[] = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS'];

export const TUTORIAL_SPECS: TutorialSpec[] = [
  {
    id: 'local-dev',
    recipeId: 'local-dev',
    landingRoute: '/setup?welcome=local',
    landingLabel: `Open ${getOperatorRouteLabel('/setup')}`,
    verifyRoute: '/events',
    verifyLabel: `Open ${getOperatorRouteLabel('/events')}`,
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
    verifyLabel: `Open ${getOperatorRouteLabel('/delivery')}`,
    helpCapabilityId: 'http-destinations',
    questions: [
      'How do I ship logs to Datadog?',
      'How do I wire DD_API_KEY into Aetheros?',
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
    verifyLabel: `Open ${getOperatorRouteLabel('/outputs')}`,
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
    verifyLabel: `Open ${getOperatorRouteLabel('/delivery')}`,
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
    landingLabel: `Open ${getOperatorRouteLabel('/recipes')}`,
    verifyRoute: '/processing',
    verifyLabel: `Open ${getOperatorRouteLabel('/processing')}`,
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

export const PAGE_LEARN_CONTEXTS: Record<string, PageLearnContextSpec> = {
  '/': {
    tutorialId: 'local-dev',
    apiOperationId: 'getHealth',
    questions: ['How do I understand the current runtime posture?'],
  },
  '/capabilities': {
    tutorialId: 'local-dev',
    apiOperationId: 'getCapabilities',
    questions: ['How do I browse what Aetheros can do?'],
  },
  '/fleet': {
    tutorialId: 'local-dev',
    apiOperationId: 'listHubInstances',
    questions: ['How do I inspect registered fleet instances?'],
  },
  '/setup': {
    tutorialId: 'local-dev',
    apiOperationId: 'runPluginPreflight',
    questions: ['How do I configure Aetheros with the guided setup wizard?'],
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
  '/rules': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'listRules',
    questions: ['How do I create and test route-specific logging rules?'],
  },
  '/configuration': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'validateConfigDraft',
    questions: ['How do I edit the logging config and validate it safely?'],
  },
  '/plugins': {
    tutorialId: 'datadog',
    apiOperationId: 'listPlugins',
    questions: ['How do I inspect installed plugins and manage plugin config history?'],
  },
  '/audit': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'getAuditEntries',
    questions: ['How do I review the durable admin audit trail?'],
  },
  '/admin/keys': {
    tutorialId: 'compliance-audit',
    apiOperationId: 'getAdminKeys',
    questions: ['How do I create, rotate, or revoke admin API keys safely?'],
  },
  '/learn': {
    tutorialId: 'local-dev',
    apiOperationId: 'getCapabilities',
    questions: ['How do I learn Aetheros without leaving the product?'],
  },
};

export function getLearnTutorialAnchorId(tutorialId: LearnTutorialId): string {
  return `tutorial-${tutorialId}`;
}

export function getLearnApiAnchorId(operationId: string): string {
  return `api-${operationId}`;
}
