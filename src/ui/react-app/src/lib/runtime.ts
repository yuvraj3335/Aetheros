import type {
  ConfigSnapshotResponse,
  LoggingConfig,
  LoggingPluginRuntimeState,
} from '../../../../shared/api-types.js';

export type RuntimeChannelName = 'default' | 'audit';
export type RuntimeTransportName = 'http' | 'otlp' | 'sinks';

export interface DestinationRecord {
  key: string;
  channel: RuntimeChannelName;
  transport: RuntimeTransportName;
  id: string;
  label: string;
  url?: string;
  profile?: string;
  sinkId?: string;
  sinkType?: string;
  template?: string;
  defaultsApplied?: boolean;
  routing?: Record<string, unknown>;
  health?: string;
  pressure?: string;
  queueSize?: number;
  queueCapacity?: number;
  queueUtilizationPct?: number;
  queuedBytes?: number;
  sentEvents?: number;
  droppedEvents?: number;
  filteredEvents?: number;
  consecutiveFailures?: number;
  spillover?: Record<string, unknown>;
  paused?: boolean;
  actions?: Record<string, unknown>;
  secretPosture?: Record<string, unknown>;
  raw: Record<string, unknown>;
}

export interface SimulationTargetOption {
  value: string;
  label: string;
}

export interface SimulationTargetRequest {
  kind: 'output' | 'template';
  transport: 'http' | 'otlp' | 'sink';
  id?: string;
  name?: string;
  sinkType?: string;
}

type SimulationConfigOutputs = NonNullable<LoggingConfig['outputs']>;
type HttpSimulationOutput = NonNullable<SimulationConfigOutputs['http']>[number];
type OtlpSimulationOutput = NonNullable<SimulationConfigOutputs['otlp']>[number];
type SinkSimulationOutput = NonNullable<SimulationConfigOutputs['sinks']>[number];

export function getLoggingConfig(config: ConfigSnapshotResponse | null | undefined): LoggingConfig | null {
  const pluginEntry = config?.plugins.logging;
  if (!pluginEntry?.config || typeof pluginEntry.config !== 'object') {
    return null;
  }

  return pluginEntry.config as LoggingConfig;
}

export function countRemoteDestinations(runtime: LoggingPluginRuntimeState | null | undefined): number {
  return collectDestinationRecords(runtime).length;
}

export function collectDestinationRecords(
  runtime: LoggingPluginRuntimeState | null | undefined,
): DestinationRecord[] {
  if (!runtime?.channels) {
    return [];
  }

  const records: DestinationRecord[] = [];
  const channelNames: RuntimeChannelName[] = ['default', 'audit'];

  channelNames.forEach((channelName) => {
    const channel = runtime.channels[channelName];
    if (!channel?.remote) {
      return;
    }

    const channelPressure = channel.remote.summary?.pressure;

    (channel.remote.http?.destinations ?? []).forEach((destination) => {
      const raw = destination as unknown as Record<string, unknown>;
      const id = String(raw.id ?? raw.url ?? `${channelName}-http`);
      records.push({
        key: `${channelName}:http:${id}`,
        channel: channelName,
        transport: 'http',
        id,
        label: id,
        url: typeof raw.url === 'string' ? raw.url : undefined,
        profile: typeof raw.profile === 'string' ? raw.profile : undefined,
        template: typeof raw.template === 'string' ? raw.template : undefined,
        defaultsApplied: Boolean(raw.defaultsApplied),
        routing: raw.routing as Record<string, unknown> | undefined,
        health: typeof raw.health === 'string' ? raw.health : undefined,
        pressure: channelPressure,
        queueSize: numberValue(raw.queueSize),
        queueCapacity: numberValue(raw.queueCapacity),
        queueUtilizationPct: numberValue(raw.queueUtilizationPct),
        queuedBytes: numberValue(raw.queuedBytes),
        sentEvents: numberValue(raw.sentEvents),
        droppedEvents: numberValue(raw.droppedEvents),
        filteredEvents: numberValue(raw.filteredEvents),
        consecutiveFailures: numberValue(raw.consecutiveFailures),
        spillover: raw.spillover as Record<string, unknown> | undefined,
        paused: Boolean(raw.paused),
        actions: raw.actions as Record<string, unknown> | undefined,
        secretPosture: raw.secretPosture as Record<string, unknown> | undefined,
        raw,
      });
    });

    (channel.remote.otlp?.destinations ?? []).forEach((destination) => {
      const raw = destination as unknown as Record<string, unknown>;
      const id = String(raw.id ?? raw.url ?? `${channelName}-otlp`);
      records.push({
        key: `${channelName}:otlp:${id}`,
        channel: channelName,
        transport: 'otlp',
        id,
        label: id,
        url: typeof raw.url === 'string' ? raw.url : undefined,
        template: typeof raw.template === 'string' ? raw.template : undefined,
        defaultsApplied: Boolean(raw.defaultsApplied),
        routing: raw.routing as Record<string, unknown> | undefined,
        health: typeof raw.health === 'string' ? raw.health : undefined,
        pressure: channelPressure,
        queueSize: numberValue(raw.queueSize),
        queueCapacity: numberValue(raw.queueCapacity),
        queueUtilizationPct: numberValue(raw.queueUtilizationPct),
        queuedBytes: numberValue(raw.queuedBytes),
        sentEvents: numberValue(raw.sentEvents),
        droppedEvents: numberValue(raw.droppedEvents),
        filteredEvents: numberValue(raw.filteredEvents),
        consecutiveFailures: numberValue(raw.consecutiveFailures),
        spillover: raw.spillover as Record<string, unknown> | undefined,
        paused: Boolean(raw.paused),
        actions: raw.actions as Record<string, unknown> | undefined,
        secretPosture: raw.secretPosture as Record<string, unknown> | undefined,
        raw,
      });
    });

    (channel.remote.sinks ?? []).forEach((sink) => {
      (sink.destinations ?? []).forEach((destination) => {
        const raw = destination as unknown as Record<string, unknown>;
        const id = String(raw.id ?? raw.url ?? `${channelName}-${sink.id ?? 'sink'}`);
        records.push({
          key: `${channelName}:sinks:${sink.id ?? 'sink'}:${id}`,
          channel: channelName,
          transport: 'sinks',
          id,
          label: id,
          url: typeof raw.url === 'string' ? raw.url : undefined,
          profile: typeof raw.profile === 'string' ? raw.profile : typeof sink.profile === 'string' ? sink.profile : undefined,
          sinkId: typeof sink.id === 'string' ? sink.id : undefined,
          sinkType: typeof sink.type === 'string' ? sink.type : undefined,
          template: typeof raw.template === 'string' ? raw.template : undefined,
          defaultsApplied: Boolean(raw.defaultsApplied),
          routing: raw.routing as Record<string, unknown> | undefined,
          health: typeof raw.health === 'string' ? raw.health : undefined,
          pressure: channelPressure,
          queueSize: numberValue(raw.queueSize),
          queueCapacity: numberValue(raw.queueCapacity),
          queueUtilizationPct: numberValue(raw.queueUtilizationPct),
          queuedBytes: numberValue(raw.queuedBytes),
          sentEvents: numberValue(raw.sentEvents),
          droppedEvents: numberValue(raw.droppedEvents),
          filteredEvents: numberValue(raw.filteredEvents),
          consecutiveFailures: numberValue(raw.consecutiveFailures),
          spillover: raw.spillover as Record<string, unknown> | undefined,
          paused: Boolean(raw.paused),
          actions: raw.actions as Record<string, unknown> | undefined,
          secretPosture: raw.secretPosture as Record<string, unknown> | undefined,
          raw,
        });
      });
    });
  });

  return records;
}

export function buildSimulationTargetOptions(config: LoggingConfig | null | undefined): SimulationTargetOption[] {
  const options: SimulationTargetOption[] = [
    { value: '', label: 'Routing summary only' },
  ];

  const outputs: SimulationConfigOutputs = config?.outputs ?? {};
  (outputs.http ?? []).forEach((output: HttpSimulationOutput) => {
    options.push({
      value: `output|http|${output.id}`,
      label: `HTTP output: ${output.id}${output.profile ? ` (${output.profile})` : ''}`,
    });
  });
  (outputs.otlp ?? []).forEach((output: OtlpSimulationOutput) => {
    options.push({
      value: `output|otlp|${output.id}`,
      label: `OTLP output: ${output.id}`,
    });
  });
  (outputs.sinks ?? []).forEach((output: SinkSimulationOutput) => {
    options.push({
      value: `output|sink|${output.id}`,
      label: `Sink output: ${output.id}${output.type ? ` (${output.type})` : ''}`,
    });
  });

  const templates = config?.templates?.outputs;
  Object.keys(templates?.http ?? {}).forEach((name) => {
    options.push({
      value: `template|http|${name}`,
      label: `HTTP template: ${name}`,
    });
  });
  Object.keys(templates?.otlp ?? {}).forEach((name) => {
    options.push({
      value: `template|otlp|${name}`,
      label: `OTLP template: ${name}`,
    });
  });
  Object.entries(templates?.sinks ?? {}).forEach(([name, template]) => {
    options.push({
      value: `template|sink|${name}${template.type ? `|${template.type}` : ''}`,
      label: `Sink template: ${name}${template.type ? ` (${template.type})` : ''}`,
    });
  });

  return options;
}

export function parseSimulationTargetValue(value: string): SimulationTargetRequest | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const [kind, transport, primary, extra] = trimmed.split('|');
  if ((kind !== 'output' && kind !== 'template') || (transport !== 'http' && transport !== 'otlp' && transport !== 'sink') || !primary) {
    return undefined;
  }

  if (kind === 'output') {
    return {
      kind,
      transport,
      id: primary,
    };
  }

  return {
    kind,
    transport,
    name: primary,
    ...(transport === 'sink' && extra ? { sinkType: extra } : {}),
  };
}

function numberValue(value: unknown): number | undefined {
  return typeof value === 'number' && Number.isFinite(value) ? value : undefined;
}
