import { dump } from 'js-yaml';
import { buildCapabilityLearnMoreTo } from './capability-help.js';
import {
  PAGE_LEARN_CONTEXTS,
  TUTORIAL_SPECS,
  getLearnApiAnchorId,
  getLearnTutorialAnchorId,
} from './learn-content.js';
import { getOperatorRouteLabel } from '../navigation-model.js';
import { buildSimulationTargetOptions } from './runtime.js';
import type {
  CapabilitiesResponse,
  LearnApiOperation,
  LearnHowToEntry,
  LearnTutorial,
  PageLearnContext,
  RecipesResponse,
} from './learn-types.js';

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
        label: `Open ${getOperatorRouteLabel('/configuration')}`,
      },
      {
        title: 'Preview the expected output',
        description: capability?.summary
          ?? 'Use the simulator-backed preview to inspect the shaped event or target payload before you apply the config.',
        to: '/simulator',
        label: `Open ${getOperatorRouteLabel('/simulator')}`,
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
        primaryLabel: pathname === '/learn'
          ? `Stay on ${getOperatorRouteLabel('/learn')}`
          : `Open ${getOperatorRouteLabel(pathname, pathname === '/' ? 'Dashboard' : pathname.slice(1))}`,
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
