import fs from 'node:fs';
import path from 'node:path';
import type { Command } from 'commander';
import { cliOutput } from './logging.js';
import { loadConfigFile } from '../config/loader.js';
import { apiRequest, ensureApiSuccess } from './api-client.js';
import { validateAdminApiUrl } from './url-validation.js';
import { getErrorMessage } from '../utils/errors.js';

type FleetOperationStatus = 'ok' | 'error';

interface ApplyTargetResult {
  target: string;
  status: FleetOperationStatus;
  statusCode: string;
  details: string;
}

interface StatusTargetResult {
  target: string;
  status: string;
  upstream: string;
  plugins: string;
  uptime: string;
  details: string;
  failed: boolean;
}

interface TableColumn<Row> {
  header: string;
  key: Extract<keyof Row, string>;
  align?: 'left' | 'right';
}

interface FleetHealthSnapshot {
  status: string;
  uptime: number | null;
  plugins: number | null;
  upstreamReachable: boolean | null;
}

interface FleetCommandOptions {
  targets: string;
  insecure?: boolean;
}

export function registerFleetCommand(program: Command): void {
  const fleet = program
    .command('fleet')
    .description('Manage multiple Aetheros admin instances');

  fleet
    .command('apply <configFile>')
    .description('Apply a JSON/YAML config payload to each admin target')
    .requiredOption('--targets <targetsFile>', 'Path to a newline-delimited targets file')
    .option('--insecure', 'Disable TLS certificate verification for HTTPS admin API requests')
    .action(async (configFile: string, options: FleetCommandOptions) => {
      try {
        const config = loadConfigFile(configFile);
        const targets = loadTargetsFile(options.targets);
        const results = await runFleetApply(targets, config, options.insecure === true);

        printTable('Fleet Apply', [
          { header: 'Target', key: 'target' },
          { header: 'Result', key: 'status' },
          { header: 'HTTP', key: 'statusCode', align: 'right' },
          { header: 'Details', key: 'details' },
        ], results);

        finishFleetOperation('Fleet apply', results.some((result) => result.status === 'error'));
      } catch (error) {
        cliOutput.error(`Error: ${getErrorMessage(error)}`);
        process.exit(1);
      }
    });

  fleet
    .command('status')
    .description('Fetch health status from each admin target')
    .requiredOption('--targets <targetsFile>', 'Path to a newline-delimited targets file')
    .option('--insecure', 'Disable TLS certificate verification for HTTPS admin API requests')
    .action(async (options: FleetCommandOptions) => {
      try {
        const targets = loadTargetsFile(options.targets);
        const results = await runFleetStatus(targets, options.insecure === true);

        printTable('Fleet Status', [
          { header: 'Target', key: 'target' },
          { header: 'Status', key: 'status' },
          { header: 'Upstream', key: 'upstream' },
          { header: 'Plugins', key: 'plugins', align: 'right' },
          { header: 'Uptime', key: 'uptime', align: 'right' },
          { header: 'Details', key: 'details' },
        ], results);

        finishFleetOperation('Fleet status', results.some((result) => result.failed));
      } catch (error) {
        cliOutput.error(`Error: ${getErrorMessage(error)}`);
        process.exit(1);
      }
    });
}

function finishFleetOperation(operation: string, hasFailures: boolean): void {
  if (!hasFailures) {
    cliOutput.info(`${operation} completed successfully.`);
    return;
  }

  cliOutput.error(`${operation} completed with one or more failed targets.`);
  process.exit(1);
}

function loadTargetsFile(filePath: string): string[] {
  const resolvedPath = path.resolve(filePath);
  let content: string;

  try {
    content = fs.readFileSync(resolvedPath, 'utf-8');
  } catch (error) {
    throw new Error(`Failed to read targets file "${filePath}": ${getErrorMessage(error)}`, { cause: error });
  }

  const targets = content
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (targets.length === 0) {
    throw new Error(`Targets file "${filePath}" must contain at least one admin URL`);
  }

  for (const [index, target] of targets.entries()) {
    validateTargetUrl(target, index + 1, filePath);
  }

  return targets;
}

function validateTargetUrl(target: string, lineNumber: number, filePath: string): void {
  try {
    validateAdminApiUrl(target);
  } catch (error) {
    throw new Error(
      `Invalid admin URL on line ${lineNumber} of "${filePath}": ${getErrorMessage(error)}`,
      { cause: error },
    );
  }
}

async function runFleetApply(
  targets: string[],
  config: Record<string, unknown>,
  insecure: boolean,
): Promise<ApplyTargetResult[]> {
  return Promise.all(targets.map(async (target) => {
    try {
      const response = await apiRequest('/config', 'PUT', config, {
        baseUrl: target,
        ...(insecure ? { insecure: true } : {}),
      });
      ensureApiSuccess(response, `Failed to apply config to ${target}`);

      return {
        target,
        status: 'ok',
        statusCode: String(response.statusCode),
        details: 'applied',
      } satisfies ApplyTargetResult;
    } catch (error) {
      return {
        target,
        status: 'error',
        statusCode: '-',
        details: getErrorMessage(error),
      } satisfies ApplyTargetResult;
    }
  }));
}

async function runFleetStatus(targets: string[], insecure: boolean): Promise<StatusTargetResult[]> {
  return Promise.all(targets.map(async (target) => {
    try {
      const response = await apiRequest('/health', 'GET', undefined, {
        baseUrl: target,
        ...(insecure ? { insecure: true } : {}),
      });
      ensureApiSuccess(response, `Failed to fetch health from ${target}`);
      const health = normalizeHealthSnapshot(response.data);

      return {
        target,
        status: health.status,
        upstream: formatUpstreamReachability(health.upstreamReachable),
        plugins: health.plugins == null ? '-' : String(health.plugins),
        uptime: health.uptime == null ? '-' : formatUptime(health.uptime),
        details: '-',
        failed: false,
      } satisfies StatusTargetResult;
    } catch (error) {
      return {
        target,
        status: 'error',
        upstream: '-',
        plugins: '-',
        uptime: '-',
        details: getErrorMessage(error),
        failed: true,
      } satisfies StatusTargetResult;
    }
  }));
}

function normalizeHealthSnapshot(data: unknown): FleetHealthSnapshot {
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      status: 'unknown',
      uptime: null,
      plugins: null,
      upstreamReachable: null,
    };
  }

  const record = data as Record<string, unknown>;
  return {
    status: typeof record.status === 'string' && record.status.trim().length > 0 ? record.status : 'unknown',
    uptime: typeof record.uptime === 'number' && Number.isFinite(record.uptime) ? record.uptime : null,
    plugins: typeof record.plugins === 'number' && Number.isInteger(record.plugins) ? record.plugins : null,
    upstreamReachable: typeof record.upstreamReachable === 'boolean' ? record.upstreamReachable : null,
  };
}

function formatUpstreamReachability(upstreamReachable: boolean | null): string {
  if (upstreamReachable === true) {
    return 'reachable';
  }
  if (upstreamReachable === false) {
    return 'unreachable';
  }

  return 'unknown';
}

function formatUptime(ms: number): string {
  const secs = Math.floor(ms / 1000);
  const mins = Math.floor(secs / 60);
  const hours = Math.floor(mins / 60);
  const days = Math.floor(hours / 24);

  if (days > 0) {
    return `${days}d ${hours % 24}h ${mins % 60}m`;
  }
  if (hours > 0) {
    return `${hours}h ${mins % 60}m ${secs % 60}s`;
  }
  if (mins > 0) {
    return `${mins}m ${secs % 60}s`;
  }

  return `${secs}s`;
}

function printTable<Row extends object>(
  title: string,
  columns: TableColumn<Row>[],
  rows: Row[],
): void {
  cliOutput.info(title);
  cliOutput.info('-'.repeat(title.length));

  const widths = columns.map((column) => {
    const rowWidth = Math.max(
      ...rows.map((row) => String(row[column.key]).length),
      0,
    );
    return Math.max(column.header.length, rowWidth);
  });

  const header = columns
    .map((column, index) => alignCell(column.header, widths[index], 'left'))
    .join(' | ');
  const separator = widths.map((width) => '-'.repeat(width)).join('-+-');

  cliOutput.info(header);
  cliOutput.info(separator);

  for (const row of rows) {
    cliOutput.info(columns.map((column, index) => {
      const value = String(row[column.key]);
      return alignCell(value, widths[index], column.align ?? 'left');
    }).join(' | '));
  }
}

function alignCell(value: string, width: number, align: 'left' | 'right'): string {
  return align === 'right' ? value.padStart(width) : value.padEnd(width);
}
