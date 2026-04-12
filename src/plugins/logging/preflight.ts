import { normalizeConfig, validateLoggingConfig } from './config-resolution.js';
import { cloneValue } from './shared.js';
import type { LoggingConfig, RuntimePolicy } from './types.js';
import { collectConnectivityChecks } from './preflight/connectivity.js';
import { clampConnectivityLimit, finalizePreflightResult, skippedCheck } from './preflight/result.js';
import { collectReusableChecks, collectSecretChecks } from './preflight/secrets.js';
import { collectSpilloverChecks } from './preflight/spillover.js';
import type {
  LoggingPreflightCategoryKey,
  LoggingPreflightCheck,
  LoggingPreflightRequest,
  LoggingPreflightResult,
} from './preflight/types.js';

export { LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS } from './preflight/types.js';
export type {
  BufferedHttpSinkConfigShape,
  LoggingPreflightCategoryKey,
  LoggingPreflightCategoryResult,
  LoggingPreflightCheck,
  LoggingPreflightCheckStatus,
  LoggingPreflightRequest,
  LoggingPreflightResult,
} from './preflight/types.js';

export async function runLoggingPreflight(input: {
  storedConfig: LoggingConfig;
  request?: LoggingPreflightRequest;
}): Promise<LoggingPreflightResult> {
  const request = input.request ?? {};
  const scope = request.config ? 'draft' : 'live';
  const checkedAt = new Date().toISOString();
  const categories: Record<LoggingPreflightCategoryKey, LoggingPreflightCheck[]> = {
    validation: [],
    reusable: [],
    secrets: [],
    spillover: [],
    connectivity: [],
  };

  const config = cloneValue(request.config ?? input.storedConfig);
  const includeConnectivity = request.includeConnectivity !== false;
  const maxConnectivityChecks = clampConnectivityLimit(request.maxConnectivityChecks);

  let policy: RuntimePolicy;
  try {
    validateLoggingConfig(config);
    policy = normalizeConfig(config);
    categories.validation.push({
      id: 'validation-ok',
      status: 'pass',
      label: 'Logging configuration validation',
      summary: 'The logging config resolved successfully and is safe to preflight.',
      details: [
        'Config shape, delivery settings, reusable templates/defaults, and runtime logging options all passed validation.',
      ],
      remediation: [],
      target: { kind: 'config' },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    categories.validation.push({
      id: 'validation-failed',
      status: 'fail',
      label: 'Logging configuration validation',
      summary: message,
      details: [
        'Fix the config validation error before running delivery readiness checks.',
      ],
      remediation: [
        'Correct the invalid field shown above and run the preflight again.',
      ],
      target: { kind: 'config' },
    });

    categories.reusable.push(skippedCheck(
      'reusable-skipped',
      'Reusable config resolution',
      'Skipped because the logging config did not validate.',
      { kind: 'reusable' },
    ));
    categories.secrets.push(skippedCheck(
      'secrets-skipped',
      'Credential readiness',
      'Skipped because the logging config did not validate.',
      { kind: 'reusable' },
    ));
    categories.spillover.push(skippedCheck(
      'spillover-skipped',
      'Spillover readiness',
      'Skipped because the logging config did not validate.',
      { kind: 'delivery' },
    ));
    categories.connectivity.push(skippedCheck(
      'connectivity-skipped',
      'Destination connectivity',
      'Skipped because the logging config did not validate.',
      { kind: 'destination' },
    ));

    return finalizePreflightResult({
      scope,
      checkedAt,
      maxConnectivityChecks,
      categories,
      connectivityChecksRun: 0,
      connectivityChecksSkipped: 0,
    });
  }

  categories.reusable.push(...collectReusableChecks(config));
  categories.secrets.push(...collectSecretChecks(policy));
  categories.spillover.push(...await collectSpilloverChecks(policy));

  const connectivity = await collectConnectivityChecks(policy, maxConnectivityChecks, includeConnectivity);
  categories.connectivity.push(...connectivity.checks);

  return finalizePreflightResult({
    scope,
    checkedAt,
    maxConnectivityChecks,
    categories,
    connectivityChecksRun: connectivity.checksRun,
    connectivityChecksSkipped: connectivity.checksSkipped,
  });
}
