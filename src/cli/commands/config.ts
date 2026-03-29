import type { Command } from 'commander';
import { buildRuntimeConfigUpdateRequest } from '../../admin/services/config.js';
import { isAdminServiceError } from '../../admin/services/errors.js';
import { apiRequest, ensureApiSuccess } from '../api-client.js';
import { loadConfigFile } from '../../config/loader.js';
import { getConfigDiagnostics, type ConfigValidationScope } from '../../config/diagnostics.js';
import { getErrorMessage } from '../../utils/errors.js';

export function registerConfigCommand(program: Command): void {
  const config = program
    .command('config')
    .description('Manage configuration');

  config
    .command('show')
    .description('Show current merged config')
    .action(async () => {
      try {
        const response = await apiRequest('/config');
        ensureApiSuccess(response, 'Failed to fetch config');
        console.log(JSON.stringify(response.data, null, 2));
      } catch (err) {
        console.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  config
    .command('set <path> <value>')
    .description('Update a config value (e.g. proxy.timeout 5000)')
    .action(async (path: string, value: string) => {
      try {
        const body = buildRuntimeConfigUpdateRequest(path, value);
        const { statusCode, data } = await apiRequest('/config', 'PUT', body as Record<string, unknown>);
        if (statusCode >= 400) {
          const err = data as Record<string, string>;
          console.error(`Error: ${err.error}`);
          process.exit(1);
        }

        console.log(`Updated ${path} = ${value}`);
      } catch (err) {
        if (isAdminServiceError(err)) {
          console.error(`Error: ${err.message}`);
          process.exit(1);
        }
        console.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  config
    .command('validate <file>')
    .description('Validate a PlugCore bootstrap file or logging config draft')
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
        console.error(`Error: ${getErrorMessage(err)}`);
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
  const writer = diagnostics.valid ? console.log : console.error;
  const { errorCount, warningCount } = diagnostics.summary;
  const summaryParts = [
    `${errorCount} error${errorCount === 1 ? '' : 's'}`,
    `${warningCount} warning${warningCount === 1 ? '' : 's'}`,
  ];

  if (errorCount === 0 && warningCount === 0) {
    console.log(`Validation passed for ${file} (${diagnostics.scope} scope).`);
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
