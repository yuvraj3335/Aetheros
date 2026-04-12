import type { Command } from 'commander';
import { buildRuntimeConfigUpdateRequest } from '../../admin/services/config.js';
import { isAdminServiceError } from '../../admin/services/errors.js';
import { apiRequest, ensureApiSuccess } from '../api-client.js';
import {
  resolveAdminApiRequestOptions,
  withAdminApiCommandOptions,
  type AdminApiCommandOptions,
} from '../admin-api-command-options.js';
import { cliOutput } from '../logging.js';
import { loadConfigFile } from '../../config/loader.js';
import { getConfigDiagnostics, type ConfigValidationScope } from '../../config/diagnostics.js';
import { getErrorMessage } from '../../utils/errors.js';

export function registerConfigCommand(program: Command): void {
  const config = program
    .command('config')
    .description('Manage configuration');

  withAdminApiCommandOptions(
    config
      .command('show')
      .description('Show current merged config'),
  )
    .action(async (options: AdminApiCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest('/config', 'GET', undefined, requestOptions)
          : await apiRequest('/config');
        ensureApiSuccess(response, 'Failed to fetch config');
        cliOutput.json(response.data);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    config
      .command('set <path> <value>')
      .description('Update a config value (e.g. proxy.timeout 5000)'),
  )
    .action(async (path: string, value: string, options: AdminApiCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const body = buildRuntimeConfigUpdateRequest(path, value);
        const response = requestOptions
          ? await apiRequest('/config', 'PUT', body as Record<string, unknown>, requestOptions)
          : await apiRequest('/config', 'PUT', body as Record<string, unknown>);
        ensureApiSuccess(response, `Failed to update ${path}`);

        cliOutput.info(`Updated ${path} = ${value}`);
      } catch (err) {
        if (isAdminServiceError(err)) {
          cliOutput.error(`Error: ${err.message}`);
          process.exit(1);
        }
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  config
    .command('validate <file>')
    .description('Validate a Aetheros bootstrap file or logging config draft')
    .option('--scope <scope>', 'Validation scope: auto, bootstrap, or logging', 'auto')
    .action(async (file: string, options: { scope?: string }) => {
      let diagnostics: ReturnType<typeof getConfigDiagnostics>;

      try {
        const parsed = loadConfigFile(file);
        const requestedScope = typeof options.scope === 'string' ? options.scope.trim().toLowerCase() : 'auto';
        if (!['auto', 'bootstrap', 'logging'].includes(requestedScope)) {
          throw new Error('scope must be one of: auto, bootstrap, logging');
        }

        const scope = requestedScope === 'auto'
          ? inferValidationScope(parsed)
          : requestedScope as ConfigValidationScope;
        diagnostics = getConfigDiagnostics(scope, parsed);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
        return;
      }

      printValidationDiagnostics(file, diagnostics);

      if (!diagnostics.valid) {
        process.exit(1);
      }
    });
}

function inferValidationScope(config: Record<string, unknown>): ConfigValidationScope {
  const bootstrapKeys = ['server', 'proxy', 'admin', 'plugins', 'rules'];
  return bootstrapKeys.some((key) => key in config) ? 'bootstrap' : 'logging';
}

function printValidationDiagnostics(
  file: string,
  diagnostics: ReturnType<typeof getConfigDiagnostics>,
): void {
  const writer = diagnostics.valid ? cliOutput.info : cliOutput.error;
  const { errorCount, warningCount } = diagnostics.summary;
  const summaryParts = [
    `${errorCount} error${errorCount === 1 ? '' : 's'}`,
    `${warningCount} warning${warningCount === 1 ? '' : 's'}`,
  ];

  if (errorCount === 0 && warningCount === 0) {
    cliOutput.info(`Validation passed for ${file} (${diagnostics.scope} scope).`);
    return;
  }

  writer(`Validation summary for ${file} (${diagnostics.scope} scope): ${summaryParts.join(', ')}.`);
  for (const group of diagnostics.groups) {
    writer('');
    writer(group.title);
    for (const diagnostic of group.diagnostics) {
      const label = diagnostic.severity === 'error' ? 'Error' : 'Warning';
      writer(`- ${label}: ${diagnostic.message}`);
      if (diagnostic.suggestion) {
        writer(`  Suggestion: ${diagnostic.suggestion}`);
      }
    }
  }
}
