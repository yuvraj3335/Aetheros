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
    .option('--target <url>', 'Upstream service URL (quick-start mode, no config file needed)')
    .option('--port <port>', 'Override server port', parseInt)
    .option('--host <host>', 'Override server host')
    .option('--preset <preset>', 'Logging preset for quick-start mode (dev, service, high-volume, compliance)')
    .action(async (opts) => {
      try {
        const configPath = opts.target ? undefined : resolveStartupConfigPath(opts.config);
        const { AdminServer } = await import('../../admin/server.js');
        const { PlugCoreServer } = await import('../../core/server.js');
        const { createAdminPluginCatalog } = await import('../../plugins/admin-plugin-catalog.js');

        let server: InstanceType<typeof PlugCoreServer>;

        if (configPath) {
          server = PlugCoreServer.fromConfig(configPath, {
            port: opts.port,
            host: opts.host,
          });
        } else {
          const { createLoggingPlugin } = await import('../../plugins/logging.plugin.js');
          const { PluginRegistry } = await import('../../plugins/registry.js');

          const target = opts.target ?? process.env.PLUGCORE_TARGET ?? process.env.PLUGCORE_PROXY_TARGET;
          if (!target) {
            console.error('');
            console.error('  No upstream target specified.');
            console.error('');
            console.error('  Quick start (no config file):');
            console.error('    plugcore start --target http://localhost:8080');
            console.error('');
            console.error('  With a config file:');
            console.error('    plugcore start --config ./config.yaml');
            console.error('');
            console.error('  With an environment variable:');
            console.error('    PLUGCORE_TARGET=http://localhost:8080 plugcore start');
            console.error('');
            process.exit(1);
          }

          const registry = new PluginRegistry();
          registry.register(createLoggingPlugin());
          if (opts.preset) {
            registry.primeConfig('logging', { preset: opts.preset });
          }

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
            plugins: createAdminPluginCatalog(server.getRegistry()),
            config,
            port: adminPort,
            host: opts.host ?? '0.0.0.0',
            ruleEngineUpdater: (rules) => server.updateRules(rules),
            rulesGetter: () => server.getRules(),
            ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
            ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
            proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
          });

          await adminServer.start();

          const proxyPort = server.address?.port ?? opts.port ?? 3000;
          const adminHost = opts.host ?? 'localhost';
          const adminProtocol = adminServer.protocol ?? 'http';

          console.log('');
          console.log('  PlugCore is running');
          console.log('');
          console.log(`  Proxy:    http://${adminHost}:${proxyPort}`);
          console.log(`  Admin:    ${adminProtocol}://${adminHost}:${adminPort}`);
          console.log(`  UI:       ${adminProtocol}://${adminHost}:${adminPort}/ui`);
          console.log('');
          console.log('  Open the UI to configure logging, inspect events, and manage delivery.');
          console.log('');

          const shutdown = async () => {
            console.log('\nShutting down...');
            await adminServer.stop();
            await server.stop();
            process.exit(0);
          };

          process.on('SIGINT', shutdown);
          process.on('SIGTERM', shutdown);
          return;
        }

        const proxyPort = server.address?.port ?? opts.port ?? 3000;
        console.log('');
        console.log('  PlugCore is running');
        console.log(`  Proxy: http://localhost:${proxyPort}`);
        console.log('');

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
