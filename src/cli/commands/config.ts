import type { Command } from 'commander';
import { buildRuntimeConfigUpdateRequest } from '../../admin/services/config.js';
import { isAdminServiceError } from '../../admin/services/errors.js';
import { apiRequest, ensureApiSuccess } from '../api-client.js';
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
}
