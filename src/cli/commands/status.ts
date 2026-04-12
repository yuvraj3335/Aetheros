import type { Command } from 'commander';
import { apiRequest, ensureApiSuccess, getAdminUrl } from '../api-client.js';
import {
  resolveAdminApiRequestOptions,
  withAdminApiCommandOptions,
  type AdminApiCommandOptions,
} from '../admin-api-command-options.js';
import { cliOutput } from '../logging.js';
import { getErrorMessage } from '../../utils/errors.js';

export function registerStatusCommand(program: Command): void {
  withAdminApiCommandOptions(
    program
      .command('status')
      .description('Show running proxy status'),
  )
    .action(async (options: AdminApiCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest('/health', 'GET', undefined, requestOptions)
          : await apiRequest('/health');
        ensureApiSuccess(response, 'Failed to fetch admin health');
        const health = response.data as Record<string, unknown>;

        cliOutput.info('Aetheros Status');
        cliOutput.info('───────────────');
        cliOutput.info(`Status:  ${health.status}`);
        cliOutput.info(`Uptime:  ${formatUptime(health.uptime as number)}`);
        cliOutput.info(`Plugins: ${health.plugins}`);
        cliOutput.info(`Admin:   ${getAdminUrl(requestOptions)}`);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });
}

function formatUptime(ms: number): string {
  const secs = Math.floor(ms / 1000);
  const mins = Math.floor(secs / 60);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) return `${days}d ${hours % 24}h ${mins % 60}m`;
  if (hours > 0) return `${hours}h ${mins % 60}m ${secs % 60}s`;
  if (mins > 0) return `${mins}m ${secs % 60}s`;
  return `${secs}s`;
}
