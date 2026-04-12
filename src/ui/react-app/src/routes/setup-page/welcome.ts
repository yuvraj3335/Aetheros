import type { ConfigSnapshotResponse } from '../../../../../shared/api-types.js';
import type { SetupDraft, WelcomeSetupPath } from './types.js';
import { WELCOME_QUERY_PARAM } from './types.js';

export function resolveWelcomeSetupPath(search: string): WelcomeSetupPath | null {
  const value = new URLSearchParams(search).get(WELCOME_QUERY_PARAM);
  if (value === 'datadog' || value === 'elastic' || value === 'loki' || value === 'otlp' || value === 'local') {
    return value;
  }

  return null;
}

export function buildWelcomeDraftOverrides(path: WelcomeSetupPath): Partial<SetupDraft> {
  if (path === 'datadog') {
    return {
      schemaProfile: 'ecs',
      destinationType: 'http',
      destinationId: 'http-dest-datadog',
      destinationUrl: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
      destinationProfile: 'datadog',
      authType: 'header',
      authHeader: 'dd-api-key',
      authValueEnv: 'DD_API_KEY',
      changeSummary: 'Prepare Datadog delivery from the first-run welcome flow',
    };
  }

  if (path === 'elastic') {
    return {
      schemaProfile: 'ecs',
      destinationType: 'http',
      destinationId: 'http-dest-elastic',
      destinationUrl: 'https://elastic.example.com/_bulk',
      destinationProfile: 'elastic',
      authType: 'basic',
      authUsernameEnv: 'ELASTIC_USERNAME',
      authPasswordEnv: 'ELASTIC_PASSWORD',
      changeSummary: 'Prepare Elastic delivery from the first-run welcome flow',
    };
  }

  if (path === 'loki') {
    return {
      destinationType: 'http',
      destinationId: 'http-dest-loki',
      destinationUrl: 'https://loki.example.com/loki/api/v1/push',
      destinationProfile: 'loki',
      authType: 'bearer',
      authTokenEnv: 'LOKI_TOKEN',
      changeSummary: 'Prepare Loki delivery from the first-run welcome flow',
    };
  }

  if (path === 'otlp') {
    return {
      schemaProfile: 'otel-flat',
      destinationType: 'otlp',
      destinationId: 'otlp-dest-1',
      destinationUrl: 'https://collector.example.com/v1/logs',
      changeSummary: 'Prepare OTLP delivery from the first-run welcome flow',
    };
  }

  return {
    stdoutEnabled: true,
    fileEnabled: false,
    destinationType: 'none',
    changeSummary: 'Prepare local-first logging from the first-run welcome flow',
  };
}

export function getWelcomeSetupStep(path: WelcomeSetupPath): number {
  return path === 'local' ? 1 : 2;
}

export function describeWelcomePath(path: WelcomeSetupPath): string {
  if (path === 'datadog') {
    return 'Prefills a Datadog-ready HTTP intake destination, API-key header auth, and a change summary so you can verify the path before applying.';
  }

  if (path === 'elastic') {
    return 'Prefills an Elastic-compatible HTTP destination, basic auth env vars, and ECS schema defaults for downstream compatibility.';
  }

  if (path === 'loki') {
    return 'Prefills a Loki push endpoint with bearer-token auth so you can focus on connectivity and routing before apply.';
  }

  if (path === 'otlp') {
    return 'Prefills an OTLP HTTP destination and schema defaults that match collector-first pipelines.';
  }

  return 'Keeps logging local-first so you can confirm stdout behavior before introducing remote delivery.';
}

export function getWelcomePathLabel(path: WelcomeSetupPath): string {
  if (path === 'datadog') {
    return 'Send to Datadog';
  }

  if (path === 'elastic') {
    return 'Send to Elastic';
  }

  if (path === 'loki') {
    return 'Send to Loki';
  }

  if (path === 'otlp') {
    return 'Send to OTLP';
  }

  return 'Local verification';
}

function normalizeProbeHost(host: string | undefined): string {
  if (!host || host.trim().length === 0) {
    return '127.0.0.1';
  }

  return host === '0.0.0.0' ? '127.0.0.1' : host;
}

export function buildProxyProbeCommand(configSnapshot: ConfigSnapshotResponse | null): string {
  const host = normalizeProbeHost(configSnapshot?.server?.host);
  const port = configSnapshot?.server?.port ?? 3000;
  return `curl -i http://${host}:${port}/`;
}
