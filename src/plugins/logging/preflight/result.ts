import type {
  LoggingPreflightCategoryKey,
  LoggingPreflightCategoryResult,
  LoggingPreflightCheck,
  LoggingPreflightCheckStatus,
  LoggingPreflightResult,
} from './types.js';
import { LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS } from './types.js';

export function finalizePreflightResult(input: {
  scope: 'live' | 'draft';
  checkedAt: string;
  maxConnectivityChecks: number;
  categories: Record<LoggingPreflightCategoryKey, LoggingPreflightCheck[]>;
  connectivityChecksRun: number;
  connectivityChecksSkipped: number;
}): LoggingPreflightResult {
  const categoryResults = Object.fromEntries(
    Object.entries(input.categories).map(([name, checks]) => [name, summarizeCategory(checks)]),
  ) as Record<LoggingPreflightCategoryKey, LoggingPreflightCategoryResult>;
  const allChecks = Object.values(input.categories).flat();
  const passed = allChecks.filter((check) => check.status === 'pass').length;
  const failed = allChecks.filter((check) => check.status === 'fail').length;
  const warnings = allChecks.filter((check) => check.status === 'warn').length;
  const skipped = allChecks.filter((check) => check.status === 'skip').length;

  return {
    ok: failed === 0,
    scope: input.scope,
    checkedAt: input.checkedAt,
    summary: {
      totalChecks: allChecks.length,
      passed,
      failed,
      warnings,
      skipped,
      destinationChecks: allChecks.filter((check) => check.target.kind === 'destination').length,
      reusableChecks: allChecks.filter((check) => check.target.kind === 'reusable').length,
      connectivityChecksRun: input.connectivityChecksRun,
      connectivityChecksSkipped: input.connectivityChecksSkipped,
    },
    limits: {
      maxConnectivityChecks: input.maxConnectivityChecks,
    },
    categories: categoryResults,
  };
}

export function summarizeCategory(checks: LoggingPreflightCheck[]): LoggingPreflightCategoryResult {
  const failed = checks.filter((check) => check.status === 'fail').length;
  const warnings = checks.filter((check) => check.status === 'warn').length;
  const passed = checks.filter((check) => check.status === 'pass').length;
  const skipped = checks.filter((check) => check.status === 'skip').length;
  const status: LoggingPreflightCheckStatus = failed > 0
    ? 'fail'
    : warnings > 0
      ? 'warn'
      : passed > 0
        ? 'pass'
        : 'skip';

  const parts: string[] = [];
  if (passed > 0) parts.push(`${passed} passed`);
  if (failed > 0) parts.push(`${failed} failed`);
  if (warnings > 0) parts.push(`${warnings} warning${warnings === 1 ? '' : 's'}`);
  if (skipped > 0) parts.push(`${skipped} skipped`);

  return {
    status,
    summary: parts.length > 0 ? parts.join(', ') : 'No checks ran',
    checks,
  };
}

export function skippedCheck(
  id: string,
  label: string,
  summary: string,
  target: LoggingPreflightCheck['target'],
  remediation: string[] = [],
): LoggingPreflightCheck {
  return {
    id,
    status: 'skip',
    label,
    summary,
    details: [],
    remediation,
    target,
  };
}

export function clampConnectivityLimit(value: number | undefined): number {
  if (value === undefined || !Number.isFinite(value)) {
    return LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS;
  }

  return Math.max(1, Math.min(LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS, Math.floor(value)));
}

export function channelLabel(channel: 'default' | 'audit'): string {
  return channel === 'audit' ? 'Audit channel' : 'Default channel';
}

export function connectivityRemediation(statusCode: number, profile?: string): string[] {
  if (statusCode === 401 || statusCode === 403) {
    return [
      `Verify the configured ${profile ?? 'destination'} credentials and auth header settings.`,
      'Confirm that any referenced environment variables or TLS materials are available to Aetheros.',
    ];
  }

  if (statusCode === 404) {
    return [
      'Check the remote intake URL and path.',
      'Confirm that the endpoint is the correct logs ingestion path for this vendor or collector.',
    ];
  }

  if (statusCode === 408 || statusCode === 429 || statusCode >= 500) {
    return [
      'Check remote service availability and network reachability.',
      'Review retry, queue, and spillover settings if this destination is expected to be intermittently unavailable.',
    ];
  }

  return [
    'Inspect the destination configuration, endpoint expectations, and any partner-specific requirements.',
  ];
}
