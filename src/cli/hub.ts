import type { Command } from 'commander';
import { HubServer } from '../hub/server.js';
import { cliOutput } from './logging.js';
import { parsePortOption } from './port-options.js';
import { getErrorMessage } from '../utils/errors.js';

const DEFAULT_HUB_HOST = '127.0.0.1';
const DEFAULT_HUB_PORT = 9191;

interface HubStartCommandOptions {
  host?: string;
  port?: number;
}

function resolveDisplayHost(host: string | undefined): string {
  if (!host || host === '0.0.0.0' || host === '::' || host === '127.0.0.1' || host === '::1') {
    return 'localhost';
  }

  return host;
}

function installShutdownHandlers(server: HubServer): void {
  let shutdownPromise: Promise<void> | null = null;

  const shutdown = async (): Promise<void> => {
    if (shutdownPromise) {
      return shutdownPromise;
    }

    process.off('SIGINT', shutdown);
    process.off('SIGTERM', shutdown);

    shutdownPromise = (async () => {
      cliOutput.info('\nShutting down hub...');

      try {
        await server.stop();
      } catch (error) {
        cliOutput.error(`Hub shutdown failed: ${getErrorMessage(error)}`);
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

function printHubBanner(hubUrl: string, uiUrl: string): void {
  cliOutput.info('');
  cliOutput.info('  Fleet hub is running');
  cliOutput.info('');
  cliOutput.info(`  Hub:     ${hubUrl}`);
  cliOutput.info(`  UI:      ${uiUrl}`);
  cliOutput.info('');
  cliOutput.info('  Open the Fleet Overview page to inspect registered Aetheros instances.');
  cliOutput.info('');
}

async function runHubStartCommand(options: HubStartCommandOptions): Promise<void> {
  const server = new HubServer({
    host: options.host,
    port: options.port,
  });

  try {
    await server.start();
  } catch (error) {
    cliOutput.error(`Failed to start fleet hub: ${getErrorMessage(error)}`);
    process.exit(1);
    return;
  }

  const address = server.address;
  const host = resolveDisplayHost(address?.host ?? options.host ?? DEFAULT_HUB_HOST);
  const port = address?.port ?? options.port ?? DEFAULT_HUB_PORT;
  const hubUrl = `http://${host}:${port}`;
  const uiUrl = `${hubUrl}/ui`;

  printHubBanner(hubUrl, uiUrl);
  installShutdownHandlers(server);
}

export function registerHubCommand(program: Command): void {
  const hub = program
    .command('hub')
    .description('Run the Aetheros fleet hub');

  hub
    .command('start')
    .description('Start the fleet hub server and operator UI')
    .option('--port <port>', 'Override hub server port', parsePortOption)
    .option('--host <host>', 'Override hub server host')
    .action(async (options: HubStartCommandOptions) => {
      await runHubStartCommand(options);
    });
}
