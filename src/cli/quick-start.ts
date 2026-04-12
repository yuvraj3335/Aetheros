import type { CapturedEvent } from '../plugins/logging/event-inspector.js';

interface QuickStartLoggingPlugin {
  getRuntimeState?(): Record<string, unknown> | undefined;
  controlRuntime?(action: string, payload?: Record<string, unknown>): Promise<Record<string, unknown>>;
}

interface LoggingPluginRegistryLike {
  get?(name: string): QuickStartLoggingPlugin | undefined;
}

interface FirstLogWatcherOptions {
  intervalMs?: number;
  onFirstLog?: (message: string, event?: CapturedEvent) => void;
  onWarning?: (message: string) => void;
}

interface InspectorState {
  totalCaptured: number;
  newestSeq: number;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function readInspectorState(plugin: QuickStartLoggingPlugin): InspectorState | null {
  const runtimeState = plugin.getRuntimeState?.();
  if (!isRecord(runtimeState) || !isRecord(runtimeState.inspector)) {
    return null;
  }

  const totalCaptured = runtimeState.inspector.totalCaptured;
  const newestSeq = runtimeState.inspector.newestSeq;
  if (typeof totalCaptured !== 'number' || !Number.isFinite(totalCaptured) || totalCaptured < 1) {
    return null;
  }

  if (typeof newestSeq !== 'number' || !Number.isFinite(newestSeq) || newestSeq < 1) {
    return null;
  }

  return {
    totalCaptured,
    newestSeq,
  };
}

function asCapturedEvent(value: unknown): CapturedEvent | undefined {
  if (!isRecord(value)) {
    return undefined;
  }

  if (
    typeof value.seq !== 'number'
    || !Number.isInteger(value.seq)
    || typeof value.capturedAt !== 'string'
    || typeof value.channel !== 'string'
    || typeof value.level !== 'string'
    || typeof value.method !== 'string'
    || typeof value.path !== 'string'
    || typeof value.eventType !== 'string'
    || !isRecord(value.event)
  ) {
    return undefined;
  }

  return {
    seq: value.seq,
    capturedAt: value.capturedAt,
    channel: value.channel,
    eventType: value.eventType,
    level: value.level,
    method: value.method,
    path: value.path,
    ...(typeof value.statusCode === 'number' && Number.isFinite(value.statusCode)
      ? { statusCode: value.statusCode }
      : {}),
    ...(typeof value.durationMs === 'number' && Number.isFinite(value.durationMs)
      ? { durationMs: value.durationMs }
      : {}),
    event: Object.fromEntries(Object.entries(value.event)),
  };
}

async function readFirstNewEvent(
  plugin: QuickStartLoggingPlugin,
  since: number,
  totalCaptured: number,
): Promise<CapturedEvent | undefined> {
  if (typeof plugin.controlRuntime !== 'function') {
    return undefined;
  }

  const result = await plugin.controlRuntime('inspector-query', {
    since,
    limit: Math.max(1, Math.min(200, totalCaptured)),
  });

  const events = isRecord(result) && Array.isArray(result.events)
    ? result.events.filter((event): event is CapturedEvent => asCapturedEvent(event) !== undefined).map((event) => event)
    : [];

  return events.at(-1);
}

export function formatFirstLogMessage(event?: CapturedEvent): string {
  if (!event) {
    return 'Your first log has arrived. Open the Event Inspector to inspect it live.';
  }

  const method = event.method.toUpperCase();
  const status = typeof event.statusCode === 'number' ? ` -> ${event.statusCode}` : '';
  return `Your first log: ${method} ${event.path}${status} (${event.eventType})`;
}

export function startQuickStartFirstLogWatcher(
  registry: LoggingPluginRegistryLike | null | undefined,
  options: FirstLogWatcherOptions = {},
): { stop: () => void } {
  const plugin = registry?.get?.('logging');
  if (!plugin?.getRuntimeState) {
    return { stop: () => undefined };
  }

  let stopped = false;
  let lastSeenSeq = 0;
  let inFlight = false;
  const intervalMs = options.intervalMs ?? 250;

  const stop = () => {
    stopped = true;
    clearInterval(timer);
  };

  const timer = setInterval(() => {
    if (stopped || inFlight) {
      return;
    }

    const inspector = readInspectorState(plugin);
    if (!inspector || inspector.newestSeq <= lastSeenSeq) {
      return;
    }

    inFlight = true;
    void readFirstNewEvent(plugin, lastSeenSeq, inspector.totalCaptured)
      .then((event) => {
        if (stopped) {
          return;
        }

        options.onFirstLog?.(formatFirstLogMessage(event), event);
        lastSeenSeq = inspector.newestSeq;
        stop();
      })
      .catch((error) => {
        if (!stopped) {
          const message = error instanceof Error ? error.message : String(error);
          options.onWarning?.(`Unable to read the first captured log from the inspector: ${message}`);
          lastSeenSeq = inspector.newestSeq;
          stop();
        }
      })
      .finally(() => {
        inFlight = false;
      });
  }, intervalMs);

  timer.unref?.();
  return { stop };
}
