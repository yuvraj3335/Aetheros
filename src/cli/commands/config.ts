import type { Command } from 'commander';
import { apiRequest, ensureApiSuccess } from '../api-client.js';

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
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });

  config
    .command('set <path> <value>')
    .description('Update a config value (e.g. proxy.timeout 5000)')
    .action(async (path: string, value: string) => {
      try {
        // Build nested object from dot-notation path
        const parts = path.split('.');
        const body: Record<string, unknown> = {};
        let current: Record<string, unknown> = body;

        for (let i = 0; i < parts.length - 1; i++) {
          const nested: Record<string, unknown> = {};
          current[parts[i]] = nested;
          current = nested;
        }

        // Try to parse value as number or boolean
        let parsed: unknown = value;
        if (value === 'true') parsed = true;
        else if (value === 'false') parsed = false;
        else if (!isNaN(Number(value))) parsed = Number(value);

        current[parts[parts.length - 1]] = parsed;

        const { statusCode, data } = await apiRequest('/config', 'PUT', body);
        if (statusCode >= 400) {
          const err = data as Record<string, string>;
          console.error(`Error: ${err.error}`);
          process.exit(1);
        }

        console.log(`Updated ${path} = ${value}`);
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });
}
