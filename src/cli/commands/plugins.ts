import type { Command } from 'commander';
import { apiRequest, ensureApiSuccess } from '../api-client.js';
import {
  resolveAdminApiRequestOptions,
  withAdminApiCommandOptions,
  type AdminApiCommandOptions,
} from '../admin-api-command-options.js';
import { cliOutput } from '../logging.js';
import { getErrorMessage } from '../../utils/errors.js';

interface PluginInfo {
  name: string;
  version: string;
  description: string;
  priority: number;
  enabled: boolean;
  config?: Record<string, unknown>;
  runtime?: Record<string, unknown>;
}

interface PluginActionOptions {
  channel?: string;
  transport?: string;
  destination?: string;
  sink?: string;
  confirmPurge?: boolean;
  confirmAll?: boolean;
  json?: boolean;
}

type PluginAdminCommandOptions = AdminApiCommandOptions;
type PluginRuntimeCommandOptions = AdminApiCommandOptions & { json?: boolean };
type PluginMetricsCommandOptions = AdminApiCommandOptions & {
  json?: boolean;
  prometheus?: boolean;
  alerts?: boolean;
};
type PluginRuntimeActionCommandOptions = PluginActionOptions & AdminApiCommandOptions;

interface LoggingDeliveryChannelSummary {
  enabled: boolean;
  overallHealth: string;
  pressure: string;
  pressurePolicy: {
    overflow: string;
    requestPathBehavior: string;
    blockTimeoutMs?: number;
    queueFullBehavior: string;
  };
  totalDestinations: number;
  totalQueueSize: number;
  totalSpooledItems?: number;
  sentEvents: number;
  droppedEvents: number;
  filteredEvents: number;
  transports: Record<string, {
    overallHealth: string;
    pressure: string;
    destinationCount: number;
    totalQueueSize: number;
    totalSpooledItems?: number;
    sentEvents: number;
    droppedEvents: number;
    filteredEvents: number;
  }>;
}

interface LoggingSamplingCounters {
  totalRequests: number;
  sampledResponses: number;
  droppedBySuccessRate: number;
  droppedByErrorRate: number;
  droppedBySlowRate: number;
}

interface LoggingSamplingPolicy {
  successRate: number;
  errorRate: number;
  slowRequests: { thresholdMs: number; rate: number; level: string };
}

interface LoggingChannelSampling {
  policy: LoggingSamplingPolicy;
  counters: LoggingSamplingCounters;
}

interface LoggingRuntimeChannel {
  enabled?: boolean;
  sampling?: LoggingChannelSampling;
}

interface LoggingRuntimeSummary {
  deliveryHealth?: {
    overallHealth: string;
    pressure: string;
    channels: Record<string, LoggingDeliveryChannelSummary>;
  };
  channels?: Record<string, LoggingRuntimeChannel>;
}

function printJson(value: unknown): void {
  cliOutput.json(value);
}

function isLoggingRuntimeSummary(value: unknown): value is LoggingRuntimeSummary {
  return typeof value === 'object'
    && value !== null
    && 'deliveryHealth' in value
    && typeof (value as { deliveryHealth?: unknown }).deliveryHealth === 'object'
    && (value as { deliveryHealth?: unknown }).deliveryHealth !== null;
}

function printSamplingStats(sampling: LoggingChannelSampling): void {
  const p = sampling.policy;
  const c = sampling.counters;
  const pct = c.totalRequests > 0 ? ((c.sampledResponses / c.totalRequests) * 100).toFixed(1) : '—';
  cliOutput.info(
    `  sampling: success=${p.successRate} error=${p.errorRate} slow=${p.slowRequests.rate}`
    + ` (threshold=${p.slowRequests.thresholdMs}ms)`,
  );
  cliOutput.info(
    `  counters: total=${c.totalRequests} sampled=${c.sampledResponses} (${pct}%)`
    + ` | dropped: success=${c.droppedBySuccessRate} error=${c.droppedByErrorRate} slow=${c.droppedBySlowRate}`,
  );
}

function printLoggingRuntimeSummary(runtime: LoggingRuntimeSummary): void {
  const summary = runtime.deliveryHealth;
  if (!summary) {
    printJson(runtime);
    return;
  }

  cliOutput.info(`Delivery health: ${summary.overallHealth}`);
  cliOutput.info(`Pressure: ${summary.pressure}`);

  for (const channelName of ['default', 'audit']) {
    const channel = summary.channels[channelName];
    if (!channel) {
      continue;
    }

    cliOutput.info(
      `Channel ${channelName}: ${channel.enabled ? channel.overallHealth : 'disabled'} | `
      + `pressure:${channel.pressure} | destinations:${channel.totalDestinations} | `
      + `queued:${channel.totalQueueSize} | spooled:${channel.totalSpooledItems ?? 0} | sent:${channel.sentEvents} | `
      + `dropped:${channel.droppedEvents} | filtered:${channel.filteredEvents}`,
    );
    cliOutput.info(
      `  policy: request-path=${formatRequestPathBehavior(channel.pressurePolicy)}, `
      + `queue-full=${channel.pressurePolicy.queueFullBehavior}, `
      + `configured-overflow=${channel.pressurePolicy.overflow}`,
    );

    const channelSampling = runtime.channels?.[channelName]?.sampling;
    if (channelSampling) {
      printSamplingStats(channelSampling);
    }

    for (const transportName of ['http', 'otlp', 'sinks']) {
      const transport = channel.transports[transportName];
      if (!transport) {
        continue;
      }

      cliOutput.info(
        `  ${transportName}: ${transport.overallHealth} | pressure:${transport.pressure} | `
        + `destinations:${transport.destinationCount} | queued:${transport.totalQueueSize} | `
        + `spooled:${transport.totalSpooledItems ?? 0} | `
        + `sent:${transport.sentEvents} | dropped:${transport.droppedEvents} | `
        + `filtered:${transport.filteredEvents}`,
      );
    }
  }
}

function formatRequestPathBehavior(
  pressurePolicy: LoggingDeliveryChannelSummary['pressurePolicy'],
): string {
  if (
    pressurePolicy.requestPathBehavior === 'bounded-block'
    && typeof pressurePolicy.blockTimeoutMs === 'number'
  ) {
    return `${pressurePolicy.requestPathBehavior} (${pressurePolicy.blockTimeoutMs}ms)`;
  }

  return pressurePolicy.requestPathBehavior;
}

function printPluginRuntime(plugin: PluginInfo, jsonOnly: boolean | undefined): void {
  const runtime = plugin.runtime ?? {};
  if (jsonOnly) {
    printJson(runtime);
    return;
  }

  cliOutput.info(`Plugin: ${plugin.name} (v${plugin.version})`);
  cliOutput.info(`Status: ${plugin.enabled ? 'enabled' : 'disabled'}`);
  if (plugin.name === 'logging' && isLoggingRuntimeSummary(runtime)) {
    printLoggingRuntimeSummary(runtime);
    return;
  }

  cliOutput.info('Runtime:');
  printJson(runtime);
}

function printPluginActionResult(
  name: string,
  action: string,
  responseData: unknown,
  jsonOnly: boolean | undefined,
): void {
  if (jsonOnly) {
    printJson(responseData);
    return;
  }

  cliOutput.info(`Plugin "${name}" action "${action}" executed`);
  if (
    name === 'logging'
    && typeof responseData === 'object'
    && responseData !== null
    && 'runtime' in responseData
    && isLoggingRuntimeSummary((responseData as { runtime?: unknown }).runtime)
  ) {
    printLoggingRuntimeSummary((responseData as { runtime: LoggingRuntimeSummary }).runtime);
    return;
  }

  printJson(responseData);
}

function buildRuntimeActionPayload(action: string, options: PluginActionOptions): Record<string, unknown> | undefined {
  const payload: Record<string, unknown> = {};

  if (options.channel) {
    payload.channel = options.channel;
  }
  if (options.transport) {
    payload.transport = options.transport;
  }
  if (options.destination) {
    payload.destinationId = options.destination;
  }
  if (options.sink) {
    payload.sinkId = options.sink;
  }
  if (action === 'purge' && options.confirmPurge) {
    payload.confirmPurge = true;
  }
  if (action === 'purge' && options.confirmAll) {
    payload.confirmAll = true;
  }

  return Object.keys(payload).length > 0 ? payload : undefined;
}

export function registerPluginsCommand(program: Command): void {
  const plugins = program
    .command('plugins')
    .description('Manage plugins');

  withAdminApiCommandOptions(
    plugins
      .command('list')
      .description('List all plugins and their state'),
  )
    .action(async (options: PluginAdminCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest('/plugins', 'GET', undefined, requestOptions)
          : await apiRequest('/plugins');
        ensureApiSuccess(response, 'Failed to list plugins');
        const pluginList = response.data as PluginInfo[];

        if (pluginList.length === 0) {
          cliOutput.info('No plugins registered.');
          return;
        }

        cliOutput.info('Plugins');
        cliOutput.info('───────');
        for (const p of pluginList) {
          const status = p.enabled ? '\x1b[32menabled\x1b[0m ' : '\x1b[31mdisabled\x1b[0m';
          cliOutput.info(`  ${p.name.padEnd(20)} ${status}  v${p.version}  priority:${p.priority}`);
        }
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    plugins
      .command('enable <name>')
      .description('Enable a plugin'),
  )
    .action(async (name: string, options: PluginAdminCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest(`/plugins/${name}/enable`, 'POST', undefined, requestOptions)
          : await apiRequest(`/plugins/${name}/enable`, 'POST');
        ensureApiSuccess(response, `Failed to enable plugin "${name}"`);
        cliOutput.info(`Plugin "${name}" enabled`);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    plugins
      .command('disable <name>')
      .description('Disable a plugin'),
  )
    .action(async (name: string, options: PluginAdminCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest(`/plugins/${name}/disable`, 'POST', undefined, requestOptions)
          : await apiRequest(`/plugins/${name}/disable`, 'POST');
        ensureApiSuccess(response, `Failed to disable plugin "${name}"`);
        cliOutput.info(`Plugin "${name}" disabled`);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    plugins
      .command('config <name>')
      .description('Show plugin config'),
  )
    .action(async (name: string, options: PluginAdminCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest(`/plugins/${name}`, 'GET', undefined, requestOptions)
          : await apiRequest(`/plugins/${name}`);
        ensureApiSuccess(response, `Failed to fetch plugin "${name}"`);
        const plugin = response.data as PluginInfo;
        cliOutput.info(`Plugin: ${plugin.name} (v${plugin.version})`);
        cliOutput.info(`Status: ${plugin.enabled ? 'enabled' : 'disabled'}`);
        cliOutput.info('Config:');
        cliOutput.json(plugin.config);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    plugins
      .command('runtime <name>')
      .description('Show plugin runtime state')
      .option('--json', 'Print runtime state as JSON only'),
  )
    .action(async (name: string, options: PluginRuntimeCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        const response = requestOptions
          ? await apiRequest(`/plugins/${name}`, 'GET', undefined, requestOptions)
          : await apiRequest(`/plugins/${name}`);
        ensureApiSuccess(response, `Failed to fetch plugin "${name}"`);
        const plugin = response.data as PluginInfo;
        printPluginRuntime(plugin, options.json);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    plugins
      .command('metrics')
      .description('Show delivery metrics and alert recommendations')
      .option('--json', 'Print raw JSON metrics')
      .option('--prometheus', 'Print Prometheus text format')
      .option('--alerts', 'Show alert rule recommendations'),
  )
    .action(async (options: PluginMetricsCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        if (options.alerts) {
          const response = requestOptions
            ? await apiRequest('/metrics/alerts', 'GET', undefined, requestOptions)
            : await apiRequest('/metrics/alerts');
          ensureApiSuccess(response, 'Failed to fetch alert recommendations');
          const data = response.data as { recommendations: Array<{ name: string; severity: string; metric: string; condition: string; description: string; promqlExample: string }> };
          if (options.json) {
            printJson(data);
            return;
          }
          cliOutput.info('Alert Recommendations');
          cliOutput.info('─────────────────────');
          for (const r of data.recommendations) {
            const sev = r.severity === 'critical' ? '\x1b[31mcritical\x1b[0m' : '\x1b[33mwarning\x1b[0m ';
            cliOutput.info(`  ${sev}  ${r.name}`);
            cliOutput.info(`           metric: ${r.metric}`);
            cliOutput.info(`           condition: ${r.condition}`);
            cliOutput.info(`           promql: ${r.promqlExample}`);
            cliOutput.info(`           ${r.description}`);
            cliOutput.info();
          }
          return;
        }

        if (options.prometheus) {
          const response = requestOptions
            ? await apiRequest('/metrics', 'GET', undefined, requestOptions)
            : await apiRequest('/metrics');
          ensureApiSuccess(response, 'Failed to fetch metrics');
          cliOutput.info(typeof response.data === 'string' ? response.data : JSON.stringify(response.data));
          return;
        }

        const response = requestOptions
          ? await apiRequest('/metrics/json', 'GET', undefined, requestOptions)
          : await apiRequest('/metrics/json');
        ensureApiSuccess(response, 'Failed to fetch metrics');
        const data = response.data as { overallHealth: string; overallPressure: string; metrics: Array<{ name: string; labels: Record<string, string>; value: number }>; recentTransitions: Array<{ timestamp: string; channel: string; transport: string; destinationId: string; from: string; to: string }> };

        if (options.json) {
          printJson(data);
          return;
        }

        cliOutput.info(`Delivery: ${data.overallHealth} | pressure: ${data.overallPressure}`);
        cliOutput.info();

        const destMetrics = data.metrics.filter((m) => m.labels.destination);
        const byDest = new Map<string, typeof destMetrics>();
        for (const m of destMetrics) {
          const key = `${m.labels.channel}/${m.labels.transport}/${m.labels.destination}`;
          const arr = byDest.get(key) ?? [];
          arr.push(m);
          byDest.set(key, arr);
        }

        for (const [key, metrics] of byDest) {
          const val = (name: string) => metrics.find((m) => m.name === name)?.value ?? 0;
          const health = (['healthy', 'retrying', 'degraded', 'paused'] as const).find(
            (s) => metrics.find((m) => m.name === 'aetheros_delivery_health' && m.labels.state === s)?.value === 1,
          ) ?? 'unknown';
          cliOutput.info(`  ${key}: ${health} | queue:${val('aetheros_delivery_queue_depth')} | sent:${val('aetheros_delivery_sent_events_total')} | dropped:${val('aetheros_delivery_dropped_events_total')} | spilled:${val('aetheros_delivery_spillover_depth')}`);
        }

        // Sampling metrics
        const samplingMetrics = data.metrics.filter((m) => m.name.startsWith('aetheros_sampling_'));
        if (samplingMetrics.length > 0) {
          cliOutput.info();
          cliOutput.info('Sampling:');
          for (const ch of ['default', 'audit']) {
            const chMetrics = samplingMetrics.filter((m) => m.labels.channel === ch);
            if (chMetrics.length === 0) continue;
            const val = (name: string) => chMetrics.find((m) => m.name === name)?.value ?? 0;
            const total = val('aetheros_sampling_total_requests');
            const sampled = val('aetheros_sampling_sampled_responses');
            const pct = total > 0 ? ((sampled / total) * 100).toFixed(1) : '—';
            cliOutput.info(
              `  ${ch}: rates success=${val('aetheros_sampling_success_rate')} error=${val('aetheros_sampling_error_rate')} slow=${val('aetheros_sampling_slow_rate')}`
              + ` | total=${total} sampled=${sampled} (${pct}%)`
              + ` | dropped: success=${val('aetheros_sampling_dropped_by_success_rate')} error=${val('aetheros_sampling_dropped_by_error_rate')} slow=${val('aetheros_sampling_dropped_by_slow_rate')}`,
            );
          }
        }

        if (data.recentTransitions.length > 0) {
          cliOutput.info();
          cliOutput.info(`Recent transitions (${data.recentTransitions.length}):`);
          for (const t of data.recentTransitions.slice(-10)) {
            cliOutput.info(`  ${t.timestamp}  ${t.channel}/${t.transport}/${t.destinationId}  ${t.from} -> ${t.to}`);
          }
        }
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });

  withAdminApiCommandOptions(
    plugins
      .command('action <name> <action>')
      .description('Execute a plugin runtime action')
      .option('--channel <channel>', 'Runtime channel selector')
      .option('--transport <transport>', 'Runtime transport selector')
      .option('--destination <id>', 'Destination id for transport-backed delivery')
      .option('--sink <id>', 'Sink id for sink-backed delivery')
      .option('--confirm-purge', 'Acknowledge destructive spillover purge actions')
      .option('--confirm-all', 'Allow a destructive action to apply across all matched destinations')
      .option('--json', 'Print the raw action response as JSON only'),
  )
    .action(async (name: string, action: string, options: PluginRuntimeActionCommandOptions) => {
      try {
        const requestOptions = resolveAdminApiRequestOptions(options);
        if (action === 'purge') {
          if (!options.destination && !options.confirmAll) {
            throw new Error('Purge across multiple destinations requires --confirm-all or a specific --destination target');
          }
          if (!options.confirmPurge) {
            throw new Error('Purge is destructive. Re-run with --confirm-purge after reviewing the targeted spillover backlog');
          }
        }

        const response = requestOptions
          ? await apiRequest(
            `/plugins/${name}/runtime/actions/${action}`,
            'POST',
            buildRuntimeActionPayload(action, options),
            requestOptions,
          )
          : await apiRequest(
            `/plugins/${name}/runtime/actions/${action}`,
            'POST',
            buildRuntimeActionPayload(action, options),
          );
        ensureApiSuccess(response, `Failed to execute runtime action "${action}" for plugin "${name}"`);
        printPluginActionResult(name, action, response.data, options.json);
      } catch (err) {
        cliOutput.error(`Error: ${getErrorMessage(err)}`);
        process.exit(1);
      }
    });
}
