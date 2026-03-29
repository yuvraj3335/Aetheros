import type {
  OutputRoutingChannel,
  OutputRoutingConfig,
  OutputRoutingEvent,
  OutputRoutingLevel,
  OutputRoutingOutcome,
} from './transports.js';
import type { CanonicalLogEvent } from '../logging.plugin.js';

export interface ResolvedOutputRouting {
  channels: OutputRoutingChannel[];
  events: OutputRoutingEvent[];
  levels: OutputRoutingLevel[];
  outcomes: OutputRoutingOutcome[];
}

const ALL_CHANNELS: OutputRoutingChannel[] = ['http', 'audit'];
const ALL_EVENTS: OutputRoutingEvent[] = ['http.request', 'http.response', 'http.error'];
const ALL_LEVELS: OutputRoutingLevel[] = ['debug', 'info', 'warn', 'error'];
const ALL_OUTCOMES: OutputRoutingOutcome[] = ['received', 'success', 'failure'];

export function normalizeOutputRouting(config: OutputRoutingConfig | undefined): ResolvedOutputRouting {
  return {
    channels: normalizeRoutingDimension(config?.channels, ALL_CHANNELS),
    events: normalizeRoutingDimension(config?.events, ALL_EVENTS),
    levels: normalizeRoutingDimension(config?.levels, ALL_LEVELS),
    outcomes: normalizeRoutingDimension(config?.outcomes, ALL_OUTCOMES),
  };
}

export function cloneOutputRouting(routing: ResolvedOutputRouting): ResolvedOutputRouting {
  return {
    channels: [...routing.channels],
    events: [...routing.events],
    levels: [...routing.levels],
    outcomes: [...routing.outcomes],
  };
}

export function intersectOutputRouting(
  base: ResolvedOutputRouting,
  override: ResolvedOutputRouting,
): ResolvedOutputRouting {
  return {
    channels: intersectRoutingDimension(base.channels, override.channels),
    events: intersectRoutingDimension(base.events, override.events),
    levels: intersectRoutingDimension(base.levels, override.levels),
    outcomes: intersectRoutingDimension(base.outcomes, override.outcomes),
  };
}

export function matchesOutputRouting(
  routing: ResolvedOutputRouting,
  event: Pick<CanonicalLogEvent, 'channel' | 'eventType' | 'level' | 'outcome'>,
): boolean {
  return routing.channels.includes(event.channel)
    && routing.events.includes(event.eventType)
    && routing.levels.includes(event.level)
    && routing.outcomes.includes(event.outcome);
}

function normalizeRoutingDimension<T extends string>(values: unknown, allowed: readonly T[]): T[] {
  if (!Array.isArray(values) || values.length === 0) {
    return [...allowed];
  }

  const allowedSet = new Set<string>(allowed);
  const filtered = values.filter((value): value is T => typeof value === 'string' && allowedSet.has(value));
  return filtered;
}

function intersectRoutingDimension<T extends string>(left: T[], right: T[]): T[] {
  const rightSet = new Set(right);
  return left.filter((value) => rightSet.has(value));
}
