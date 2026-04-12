import fs from 'node:fs';
import path from 'node:path';
import type { Command } from 'commander';
import { openUrlInBrowser } from '../browser.js';
import { cliOutput } from '../logging.js';
import { parsePortOption } from '../port-options.js';
import { parseQuickStartTargetOption, validateQuickStartTargetUrl } from '../url-validation.js';
import { startQuickStartFirstLogWatcher } from '../quick-start.js';
import type { AetherosConfig } from '../../config/schema.js';
import { getErrorMessage } from '../../utils/errors.js';

const DEFAULT_CONFIG_PATH = 'config/default.yaml';
const QUICK_START_DEFAULT_PRESET = 'service';
const DEFAULT_PROXY_PORT = 3000;
const DEFAULT_ADMIN_PORT = 9090;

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

function resolveStartupConfigPath(configPath?: string): string | undefined {
  const explicitPath = trimOption(configPath);
  if (explicitPath) {
    return path.resolve(explicitPath);
  }

  return fs.existsSync(DEFAULT_CONFIG_PATH) ? path.resolve(DEFAULT_CONFIG_PATH) : undefined;
}

function trimOption(value: string | undefined): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }

  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function resolveQuickStartTarget(opts: StartCommandOptions): string | undefined {
  if (trimOption(opts.config)) {
    return undefined;
  }

  const cliTarget = trimOption(opts.target);
  if (cliTarget) {
    return validateQuickStartTargetUrl(cliTarget);
  }

  const envTarget = trimOption(process.env.AETHEROS_TARGET)
    ?? trimOption(process.env.AETHEROS_PROXY_TARGET);
  return envTarget ? validateQuickStartTargetUrl(envTarget) : undefined;
}

function resolveQuickStartPreset(opts: StartCommandOptions): string | undefined {
  return trimOption(opts.preset) ?? trimOption(process.env.AETHEROS_PRESET);
}

function resolveDisplayHost(host: string | undefined): string {
  if (!host || host === '0.0.0.0' || host === '::' || host === '127.0.0.1' || host === '::1') {
    return 'localhost';
  }

  return host;
}

function ensureQuickStartLoggingConfig(config: AetherosConfig, preset?: string): void {
  const loggingEntry = config.plugins.logging ?? {
    enabled: true,
    priority: 90,
    config: {},
  };
  loggingEntry.enabled = true;

  if (preset) {
      loggingEntry.config = {
        ...loggingEntry.config,
        preset: preset as NonNullable<typeof loggingEntry.config.preset>,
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
    .option('--target <url>', 'Upstream service URL (quick-start mode, no config file needed)', parseQuickStartTargetOption)
    .option('--port <port>', 'Override server port', parsePortOption)
    .option('--host <host>', 'Override server host')
    .option('--preset <preset>', 'Logging preset for quick-start mode (dev, service, high-volume, compliance)')
    .option('--no-open', 'Do not open the Operator UI automatically in quick-start mode');
}

function printMissingTargetHelp(): never {
  cliOutput.error('');
  cliOutput.error('  No upstream target specified.');
  cliOutput.error('');
  cliOutput.error('  Quick start (no config file):');
  cliOutput.error('    aetheros --target http://localhost:8080');
  cliOutput.error('    npx aetheros --target http://localhost:8080');
  cliOutput.error('');
  cliOutput.error('  With a config file:');
  cliOutput.error('    aetheros --config ./config.yaml');
  cliOutput.error('    aetheros start --config ./config.yaml');
  cliOutput.error('');
  cliOutput.error('  With environment variables:');
  cliOutput.error('    AETHEROS_TARGET=http://localhost:8080 aetheros');
  cliOutput.error('    AETHEROS_TARGET=http://localhost:8080 AETHEROS_PRESET=dev aetheros');
  cliOutput.error('');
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
  cliOutput.info('');
  cliOutput.info('  Aetheros is running');
  cliOutput.info('');

  if (options.quickStart) {
    cliOutput.info('  Mode:     quick start');
    cliOutput.info(`  Target:   ${options.target}`);
    cliOutput.info(`  Preset:   ${options.preset ?? QUICK_START_DEFAULT_PRESET}`);
  }

  cliOutput.info(`  Proxy:    ${options.proxyUrl}`);

  if (options.adminUrl && options.uiUrl) {
    cliOutput.info(`  Admin:    ${options.adminUrl}`);
    cliOutput.info(`  UI:       ${options.uiUrl}`);
  }

  cliOutput.info('');

  if (options.quickStart) {
    if (options.uiAutoOpen && options.uiUrl) {
      cliOutput.info('  Opening the Operator UI in your default browser...');
    }
    cliOutput.info('  Your first log will appear here as soon as traffic reaches Aetheros.');
    cliOutput.info('');
    return;
  }

  cliOutput.info('  Open the UI to configure logging, inspect events, and manage delivery.');
  cliOutput.info('');
}

interface ShutdownHandlerOptions {
  stopFirstLogWatcher: StopHandle;
  server: { stop(): Promise<void> };
  adminServer?: { stop(): Promise<void> };
}

function installShutdownHandlers(options: ShutdownHandlerOptions): void {
  let shutdownPromise: Promise<void> | null = null;

  const shutdown = async () => {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);

    shutdownPromise = (async () => {
      options.stopFirstLogWatcher.stop();
      cliOutput.info('\nShutting down...');

      const shutdownErrors: string[] = [];

      if (options.adminServer) {
        try {
          await options.adminServer.stop();
        } catch (error) {
          shutdownErrors.push(`admin: ${getErrorMessage(error)}`);
        }
      }

      try {
        await options.server.stop();
      } catch (error) {
        shutdownErrors.push(`proxy: ${getErrorMessage(error)}`);
      }

      if (shutdownErrors.length > 0) {
        cliOutput.error(`Shutdown failed: ${shutdownErrors.join('; ')}`);
        process.exit(1);
        return;
      }

      process.exit(0);
    })();

    return shutdownPromise;
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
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
    const { AetherosServer } = await import('../../core/server.js');
    const { loadConfig } = await import('../../config/loader.js');
    const { createAdminPluginCatalog } = await import('../../plugins/admin-plugin-catalog.js');
    const { RuntimeMetricsCollector } = await import('../../telemetry/runtime-metrics.js');
    const runtimeMetrics = new RuntimeMetricsCollector();

    let server: InstanceType<typeof AetherosServer>;

    if (configPath) {
      server = AetherosServer.fromConfig(configPath, {
        port: opts.port,
        host: opts.host,
        runtimeMetrics,
      });
    } else {
      const target = quickStartTarget;
      if (!target) {
        printMissingTargetHelp();
      }

      const resolvedConfig = loadConfig(undefined, { metrics: runtimeMetrics });
      resolvedConfig.proxy.target = target;
      ensureQuickStartLoggingConfig(resolvedConfig, quickStartPreset);

      server = AetherosServer.fromConfigObject(resolvedConfig, {
        port: opts.port,
        host: opts.host,
        runtimeMetrics,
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
          cliOutput.info(`  ${message}`);
          cliOutput.info('');
        },
        onWarning: (message) => {
          cliOutput.warn(`  ${message}`);
        },
      })
      : NOOP_FIRST_LOG_WATCHER;

    if (adminEnabled) {
      const adminServer = new AdminServer({
        plugins: createAdminPluginCatalog(server.getRegistry()),
        config,
        port: adminPort,
        upstreamReachabilityGetter: () => server.getUpstreamReachability(),
        maxRules: server.getMaxRules(),
        ruleEngineUpdater: (rules) => server.updateRules(rules),
        ruleSnapshotGetter: () => server.getRuleSnapshot(),
        rulesGetter: () => server.getRules(),
        ruleStatsGetter: () => server.getRuleEngine()?.getStats() ?? [],
        ruleMatchTester: (ctx) => server.getRuleEngine()?.testMatch(ctx) ?? [],
        proxyConfigUpdater: (proxyConfig) => server.updateProxyOptions(proxyConfig),
        requestMetrics: typeof server.getRequestMetricsCollector === 'function'
          ? server.getRequestMetricsCollector()
          : undefined,
        runtimeMetrics: typeof server.getRuntimeMetricsCollector === 'function'
          ? server.getRuntimeMetricsCollector()
          : runtimeMetrics,
      });
      cleanupAdminServer = adminServer;

      await adminServer.start();

      const adminAddress = adminServer.address;
      const adminProtocol = adminServer.protocol ?? 'http';
      const adminDisplayHost = resolveDisplayHost(
        adminAddress?.host
          ?? config?.admin?.host,
      );
      const adminUrl = `${adminProtocol}://${adminDisplayHost}:${adminAddress?.port ?? adminPort}`;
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
          cliOutput.warn(`  Unable to open the Operator UI automatically: ${message}`);
          cliOutput.warn(`  Open it manually at ${uiUrl}`);
        });
      }

      installShutdownHandlers({
        stopFirstLogWatcher,
        adminServer,
        server,
      });
      return;
    }

    printStartupBanner({
      quickStart,
      target: quickStartTarget,
      preset: quickStartPreset,
      proxyUrl,
      uiAutoOpen: false,
    });

    installShutdownHandlers({
      stopFirstLogWatcher,
      server,
    });
  } catch (err) {
    stopFirstLogWatcher.stop();

    await Promise.allSettled([
      cleanupAdminServer?.stop(),
      serverStarted ? startedServer?.stop() : undefined,
    ]);

    cliOutput.error(`Failed to start: ${getErrorMessage(err)}`);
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
      .description('Start the Aetheros logging proxy'),
  )
    .action(async (opts) => {
      await runStartCommand(opts as StartCommandOptions);
    });
}
