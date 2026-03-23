import fs from 'node:fs';
import type { Command } from 'commander';

const DEFAULT_CONFIG_PATH = 'config/default.yaml';

function resolveStartupConfigPath(configPath?: string): string | undefined {
  if (configPath) {
    return configPath;
  }

  return fs.existsSync(DEFAULT_CONFIG_PATH) ? DEFAULT_CONFIG_PATH : undefined;
}

export function registerStartCommand(program: Command): void {
  program
    .command('start')
    .description('Start the PlugCore logging proxy')
    .option('--config <path>', 'Path to config file')
    .option('--port <port>', 'Override server port', parseInt)
    .option('--host <host>', 'Override server host')
    .action(async (opts) => {
      try {
        const configPath = resolveStartupConfigPath(opts.config);
        const { AdminServer } = await import('../../admin/server.js');
        const { PlugCoreServer } = await import('../../core/server.js');

        let server: InstanceType<typeof PlugCoreServer>;

        if (configPath) {
          server = PlugCoreServer.fromConfig(configPath, {
            port: opts.port,
            host: opts.host,
          });
        } else {
          const { createLoggingPlugin } = await import('../../plugins/logging.plugin.js');
          const { PluginRegistry } = await import('../../plugins/registry.js');

          const target = process.env.PLUGCORE_PROXY_TARGET;
          if (!target) {
            console.error('Error: No config file and PLUGCORE_PROXY_TARGET not set');
            console.error('Usage: plugcore start --config ./config.yaml');
            console.error('   or: PLUGCORE_PROXY_TARGET=http://localhost:8080 plugcore start');
            process.exit(1);
          }

          const registry = new PluginRegistry();
          registry.register(createLoggingPlugin());

          server = new PlugCoreServer({
            port: opts.port ?? 3000,
            host: opts.host ?? '0.0.0.0',
            proxy: { target },
            registry,
          });
        }

        await server.start();

        const config = server.getConfig();
        const adminPort = config?.admin?.port ?? 9090;
        const adminEnabled = config?.admin?.enabled ?? true;

        if (adminEnabled) {
          const adminServer = new AdminServer({
            registry: server.getRegistry(),
            config,
            port: adminPort,
            host: opts.host ?? '0.0.0.0',
            ruleEngineUpdater: (rules) => server.updateRules(rules),
            rulesGetter: () => server.getRules(),
            proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
          });

          await adminServer.start();
          console.log(`Admin API listening on port ${adminPort}`);

          const shutdown = async () => {
            console.log('\nShutting down...');
            await adminServer.stop();
            await server.stop();
            process.exit(0);
          };

          process.on('SIGINT', shutdown);
          process.on('SIGTERM', shutdown);
          console.log(`PlugCore logging proxy started on port ${server.address?.port ?? opts.port ?? 3000}`);
          return;
        }

        console.log(`PlugCore logging proxy started on port ${server.address?.port ?? opts.port ?? 3000}`);

        const shutdown = async () => {
          console.log('\nShutting down...');
          await server.stop();
          process.exit(0);
        };

        process.on('SIGINT', shutdown);
        process.on('SIGTERM', shutdown);
      } catch (err) {
        console.error('Failed to start:', (err as Error).message);
        process.exit(1);
      }
    });
}
