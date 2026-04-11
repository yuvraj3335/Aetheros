import type { Command } from 'commander';
import { HubServer } from '../hub/server.js';
import { getErrorMessage } from '../utils/errors.js';

const DEFAULT_HUB_HOST = '127.0.0.1';
const DEFAULT_HUB_PORT = 9191;

interface HubStartCommandOptions {
  host?: string;
  port?: number;
}

function parseIntegerOption(value: string): number {
  return Number.parseInt(value, 10);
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
      console.log('\nShutting down hub...');

      try {
        await server.stop();
      } catch (error) {
        console.error(`Hub shutdown failed: ${getErrorMessage(error)}`);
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
  console.log('');
  console.log('  Fleet hub is running');
  console.log('');
  console.log(`  Hub:     ${hubUrl}`);
  console.log(`  UI:      ${uiUrl}`);
  console.log('');
  console.log('  Open the Fleet Overview page to inspect registered Aetheros instances.');
  console.log('');
}

async function runHubStartCommand(options: HubStartCommandOptions): Promise<void> {
  const server = new HubServer({
    host: options.host,
    port: options.port,
  });

  try {
    await server.start();
  } catch (error) {
    console.error(`Failed to start fleet hub: ${getErrorMessage(error)}`);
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
    .option('--port <port>', 'Override hub server port', parseIntegerOption)
    .option('--host <host>', 'Override hub server host')
    .action(async (options: HubStartCommandOptions) => {
      await runHubStartCommand(options);
    });
}
