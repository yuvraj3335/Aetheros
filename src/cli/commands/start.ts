import fs from 'node:fs';
import type { Command } from 'commander';
import { openUrlInBrowser } from '../browser.js';
import { startQuickStartFirstLogWatcher } from '../quick-start.js';
import type { PlugCoreConfig } from '../../config/schema.js';
import { getErrorMessage } from '../../utils/errors.js';

const DEFAULT_CONFIG_PATH = 'config/default.yaml';
const QUICK_START_DEFAULT_PRESET = 'service';
const DEFAULT_PROXY_PORT = 3000;
const DEFAULT_ADMIN_PORT = 9090;
const DEFAULT_HOST = '0.0.0.0';

interface StopHandle {
  stop(): void;
}

const NOOP_FIRST_LOG_WATCHER: StopHandle = { stop: () => undefined };

interface StartCommandOptions {
  config?: string;
  target?: string;
  port?: number;
  host?: string;
  preset?: string;
  open?: boolean;
}

function parseIntegerOption(value: string): number {
  return Number.parseInt(value, 10);
}

function resolveStartupConfigPath(configPath?: string): string | undefined {
  if (configPath) {
    return configPath;
  }

  return fs.existsSync(DEFAULT_CONFIG_PATH) ? DEFAULT_CONFIG_PATH : undefined;
}

function trimOption(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveQuickStartTarget(opts: StartCommandOptions): string | undefined {
  const cliTarget = trimOption(opts.target);
  if (cliTarget) {
    return cliTarget;
  }

  if (opts.config) {
    return undefined;
  }

  return trimOption(process.env.PLUGCORE_TARGET)
    ?? trimOption(process.env.PLUGCORE_PROXY_TARGET);
}

function resolveQuickStartPreset(opts: StartCommandOptions): string | undefined {
  return trimOption(opts.preset) ?? trimOption(process.env.PLUGCORE_PRESET);
}

function resolveDisplayHost(host: string | undefined): string {
  if (!host || host === '0.0.0.0' || host === '::') {
    return 'localhost';
  }

  return host;
}

function ensureQuickStartLoggingConfig(config: PlugCoreConfig, preset?: string): void {
  const loggingEntry = config.plugins.logging ?? {
    enabled: true,
    priority: 90,
    config: {},
  };
  loggingEntry.enabled = true;

  if (preset) {
    loggingEntry.config = {
      ...loggingEntry.config,
      preset,
    };
  } else if (loggingEntry.config.preset === undefined) {
    loggingEntry.config = {
      ...loggingEntry.config,
      preset: QUICK_START_DEFAULT_PRESET,
    };
  }

  config.plugins.logging = loggingEntry;
}

function registerStartOptions(command: Command): Command {
  return command
    .option('--config <path>', 'Path to config file')
    .option('--target <url>', 'Upstream service URL (quick-start mode, no config file needed)')
    .option('--port <port>', 'Override server port', parseIntegerOption)
    .option('--host <host>', 'Override server host')
    .option('--preset <preset>', 'Logging preset for quick-start mode (dev, service, high-volume, compliance)')
    .option('--no-open', 'Do not open the Operator UI automatically in quick-start mode');
}

function printMissingTargetHelp(): never {
  console.error('');
  console.error('  No upstream target specified.');
  console.error('');
  console.error('  Quick start (no config file):');
  console.error('    plugcore --target http://localhost:8080');
  console.error('    npx plugcore --target http://localhost:8080');
  console.error('');
  console.error('  With a config file:');
  console.error('    plugcore --config ./config.yaml');
  console.error('    plugcore start --config ./config.yaml');
  console.error('');
  console.error('  With environment variables:');
  console.error('    PLUGCORE_TARGET=http://localhost:8080 plugcore');
  console.error('    PLUGCORE_TARGET=http://localhost:8080 PLUGCORE_PRESET=dev plugcore');
  console.error('');
  process.exit(1);
}

function printStartupBanner(options: {
  quickStart: boolean;
  target?: string;
  preset?: string;
  proxyUrl: string;
  adminUrl?: string;
  uiUrl?: string;
  uiAutoOpen: boolean;
}): void {
  console.log('');
  console.log('  PlugCore is running');
  console.log('');

  if (options.quickStart) {
    console.log('  Mode:     quick start');
    console.log(`  Target:   ${options.target}`);
    console.log(`  Preset:   ${options.preset ?? QUICK_START_DEFAULT_PRESET}`);
  }

  console.log(`  Proxy:    ${options.proxyUrl}`);

  if (options.adminUrl && options.uiUrl) {
    console.log(`  Admin:    ${options.adminUrl}`);
    console.log(`  UI:       ${options.uiUrl}`);
  }

  console.log('');

  if (options.quickStart) {
    if (options.uiAutoOpen && options.uiUrl) {
      console.log('  Opening the Operator UI in your default browser...');
    }
    console.log('  Your first log will appear here as soon as traffic reaches PlugCore.');
    console.log('');
    return;
  }

  console.log('  Open the UI to configure logging, inspect events, and manage delivery.');
  console.log('');
}

async function runStartCommand(opts: StartCommandOptions): Promise<void> {
  let startedServer: { stop(): Promise<void> } | undefined;
  let serverStarted = false;
  let cleanupAdminServer: { stop(): Promise<void> } | undefined;
  let stopFirstLogWatcher: StopHandle = NOOP_FIRST_LOG_WATCHER;

  try {
    const quickStartTarget = resolveQuickStartTarget(opts);
    const configPath = quickStartTarget ? undefined : resolveStartupConfigPath(opts.config);
    const quickStartPreset = quickStartTarget ? resolveQuickStartPreset(opts) : undefined;
    const { AdminServer } = await import('../../admin/server.js');
    const { PlugCoreServer } = await import('../../core/server.js');
    const { loadConfig } = await import('../../config/loader.js');
    const { createAdminPluginCatalog } = await import('../../plugins/admin-plugin-catalog.js');

    let server: InstanceType<typeof PlugCoreServer>;

    if (configPath) {
      server = PlugCoreServer.fromConfig(configPath, {
        port: opts.port,
        host: opts.host,
      });
    } else {
      const target = quickStartTarget;
      if (!target) {
        printMissingTargetHelp();
      }

      const resolvedConfig = loadConfig();
      resolvedConfig.proxy.target = target;
      ensureQuickStartLoggingConfig(resolvedConfig, quickStartPreset);

      server = PlugCoreServer.fromConfigObject(resolvedConfig, {
        port: opts.port ?? DEFAULT_PROXY_PORT,
        host: opts.host ?? DEFAULT_HOST,
      });
    }

    startedServer = server;
    await server.start();
    serverStarted = true;

    const config = server.getConfig();
    const adminPort = config?.admin?.port ?? DEFAULT_ADMIN_PORT;
    const adminEnabled = config?.admin?.enabled ?? true;
    const proxyPort = server.address?.port ?? opts.port ?? DEFAULT_PROXY_PORT;
    const displayHost = resolveDisplayHost(opts.host ?? server.address?.host);
    const proxyUrl = `http://${displayHost}:${proxyPort}`;
    const quickStart = !configPath;
    const uiAutoOpen = quickStart && opts.open !== false;
    stopFirstLogWatcher = quickStart
      ? startQuickStartFirstLogWatcher(server.getRegistry(), {
        onFirstLog: (message) => {
          console.log(`  ${message}`);
          console.log('');
        },
        onWarning: (message) => {
          console.warn(`  ${message}`);
        },
      })
      : NOOP_FIRST_LOG_WATCHER;

    if (adminEnabled) {
      const adminServer = new AdminServer({
        plugins: createAdminPluginCatalog(server.getRegistry()),
        config,
        port: adminPort,
        host: opts.host ?? DEFAULT_HOST,
        ruleEngineUpdater: (rules) => server.updateRules(rules),
        rulesGetter: () => server.getRules(),
        ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
        ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
        proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
      });
      cleanupAdminServer = adminServer;

      await adminServer.start();

      const adminProtocol = adminServer.protocol ?? 'http';
      const adminUrl = `${adminProtocol}://${displayHost}:${adminPort}`;
      const uiUrl = `${adminUrl}/ui`;

      printStartupBanner({
        quickStart,
        target: quickStartTarget,
        preset: quickStartPreset,
        proxyUrl,
        adminUrl,
        uiUrl,
        uiAutoOpen,
      });

      if (uiAutoOpen) {
        void openUrlInBrowser(uiUrl).catch((error) => {
          const message = error instanceof Error ? error.message : String(error);
          console.warn(`  Unable to open the Operator UI automatically: ${message}`);
          console.warn(`  Open it manually at ${uiUrl}`);
        });
      }

      const shutdown = async () => {
        stopFirstLogWatcher.stop();
        console.log('\nShutting down...');
        await adminServer.stop();
        await server.stop();
        process.exit(0);
      };

      process.on('SIGINT', shutdown);
      process.on('SIGTERM', shutdown);
      return;
    }

    printStartupBanner({
      quickStart,
      target: quickStartTarget,
      preset: quickStartPreset,
      proxyUrl,
      uiAutoOpen: false,
    });

    const shutdown = async () => {
      stopFirstLogWatcher.stop();
      console.log('\nShutting down...');
      await server.stop();
      process.exit(0);
    };

    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  } catch (err) {
    stopFirstLogWatcher.stop();

    await Promise.allSettled([
      cleanupAdminServer?.stop(),
      serverStarted ? startedServer?.stop() : undefined,
    ]);

    console.error(`Failed to start: ${getErrorMessage(err)}`);
    process.exit(1);
  }
}

export function registerRootStartAction(program: Command): void {
  registerStartOptions(program)
    .action(async (opts) => {
      await runStartCommand(opts as StartCommandOptions);
    });
}

export function registerStartCommand(program: Command): void {
  registerStartOptions(
    program
      .command('start')
      .description('Start the PlugCore logging proxy'),
  )
    .action(async (opts) => {
      await runStartCommand(opts as StartCommandOptions);
    });
}
