import type { CapturedEvent, EventBufferStats } from '../../plugins/logging/event-inspector.js';
import type { OperatorUiBootstrapResponseMap } from '../../shared/api-types.js';

export interface OperatorUiDataState {
  health: OperatorUiBootstrapResponseMap['health'] | null;
  plugin: OperatorUiBootstrapResponseMap['plugin'] | null;
  config: OperatorUiBootstrapResponseMap['config'] | null;
  rules: OperatorUiBootstrapResponseMap['rules'] | null;
  caps: OperatorUiBootstrapResponseMap['caps'] | null;
  metricsJson: OperatorUiBootstrapResponseMap['metricsJson'] | null;
  alerts: OperatorUiBootstrapResponseMap['alerts'] | null;
  configHistory: OperatorUiBootstrapResponseMap['configHistory'] | null;
  loading: boolean;
}

export interface EventInspectorFilterState {
  channel: string;
  eventType: string;
  level: string;
  method: string;
  path: string;
  search: string;
  statusMin: string;
  statusMax: string;
}

export interface EventInspectorBucket {
  key: string;
  count: number;
}

export interface EventInspectorPathSummary {
  path: string;
  count: number;
  errorCount: number;
  avgMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

export interface EventInspectorDurationSummary {
  avgMs: number | null;
  p95Ms: number | null;
  maxMs: number | null;
}

export interface EventInspectorSummary {
  totalMatches: number;
  channels: EventInspectorBucket[];
  eventTypes: EventInspectorBucket[];
  levels: EventInspectorBucket[];
  methods: EventInspectorBucket[];
  statusClasses: EventInspectorBucket[];
  outcomes: EventInspectorBucket[];
  topPaths: EventInspectorPathSummary[];
  duration: EventInspectorDurationSummary;
}

export interface EventInspectorUiState {
  filter: EventInspectorFilterState;
  paused: boolean;
  loaded: boolean;
  baseEvents: CapturedEvent[];
  events: CapturedEvent[];
  stats: EventBufferStats | null;
  summary: EventInspectorSummary | null;
  openRows: Record<string, boolean>;
}

export interface OperatorUiAppState extends OperatorUiDataState {
  eventsPage: EventInspectorUiState;
}

export function createInitialEventInspectorFilterState(): EventInspectorFilterState {
  return {
    channel: '',
    eventType: '',
    level: '',
    method: '',
    path: '',
    search: '',
    statusMin: '',
    statusMax: '',
  };
}

export function createInitialEventInspectorState(): EventInspectorUiState {
  return {
    filter: createInitialEventInspectorFilterState(),
    paused: false,
    loaded: false,
    baseEvents: [],
    events: [],
    stats: null,
    summary: null,
    openRows: {},
  };
}

export function createInitialOperatorUiAppState(): OperatorUiAppState {
  return {
    health: null,
    plugin: null,
    config: null,
    rules: null,
    caps: null,
    metricsJson: null,
    alerts: null,
    configHistory: null,
    loading: true,
    eventsPage: createInitialEventInspectorState(),
  };
}
