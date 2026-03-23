import type { Command } from 'commander';
import { apiRequest, ensureApiSuccess } from '../api-client.js';

interface PluginInfo {
  name: string;
  version: string;
  description: string;
  priority: number;
  enabled: boolean;
  config?: Record<string, unknown>;
}

export function registerPluginsCommand(program: Command): void {
  const plugins = program
    .command('plugins')
    .description('Manage plugins');

  plugins
    .command('list')
    .description('List all plugins and their state')
    .action(async () => {
      try {
        const response = await apiRequest('/plugins');
        ensureApiSuccess(response, 'Failed to list plugins');
        const pluginList = response.data as PluginInfo[];

        if (pluginList.length === 0) {
          console.log('No plugins registered.');
          return;
        }

        console.log('Plugins');
        console.log('───────');
        for (const p of pluginList) {
          const status = p.enabled ? '\x1b[32menabled\x1b[0m ' : '\x1b[31mdisabled\x1b[0m';
          console.log(`  ${p.name.padEnd(20)} ${status}  v${p.version}  priority:${p.priority}`);
        }
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });

  plugins
    .command('enable <name>')
    .description('Enable a plugin')
    .action(async (name: string) => {
      try {
        const response = await apiRequest(`/plugins/${name}/enable`, 'POST');
        ensureApiSuccess(response, `Failed to enable plugin "${name}"`);
        console.log(`Plugin "${name}" enabled`);
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });

  plugins
    .command('disable <name>')
    .description('Disable a plugin')
    .action(async (name: string) => {
      try {
        const response = await apiRequest(`/plugins/${name}/disable`, 'POST');
        ensureApiSuccess(response, `Failed to disable plugin "${name}"`);
        console.log(`Plugin "${name}" disabled`);
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });

  plugins
    .command('config <name>')
    .description('Show plugin config')
    .action(async (name: string) => {
      try {
        const response = await apiRequest(`/plugins/${name}`);
        ensureApiSuccess(response, `Failed to fetch plugin "${name}"`);
        const plugin = response.data as PluginInfo;
        console.log(`Plugin: ${plugin.name} (v${plugin.version})`);
        console.log(`Status: ${plugin.enabled ? 'enabled' : 'disabled'}`);
        console.log('Config:');
        console.log(JSON.stringify(plugin.config, null, 2));
      } catch (err) {
        console.error(`Error: ${(err as Error).message}`);
        process.exit(1);
      }
    });
}
