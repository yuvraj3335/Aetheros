import type { Dispatch, SetStateAction } from 'react';
import type { LoggingConfig } from '../../../../../shared/api-types.js';
import { SURFACE_CARD_CLASS } from '../../lib/ui-classnames.js';

export const STEPS = ['Basics', 'Local Outputs', 'Remote Destination', 'Delivery', 'Privacy', 'Audit', 'Review'] as const;
export const WELCOME_QUERY_PARAM = 'welcome';
export const STEP_CARD_HELP_IDS = ['guided-setup', 'stdout', 'destination-workflows', 'delivery-config', 'redaction', 'audit-channel', 'config-history'] as const;
export const PREFLIGHT_CATEGORY_ORDER = ['validation', 'reusable', 'secrets', 'spillover', 'connectivity'] as const;

export const WORKFLOW_SECTION_STACK_CLASS = 'grid gap-6';
export const STEP_CHECKLIST_CLASS = 'border-t border-[var(--border-subtle)] pt-4 mt-2';
export const STEP_FACTS_CLASS = 'grid gap-6 min-[960px]:grid-cols-2 mt-3';
export const COMPACT_LIST_CLASS = 'm-0 list-none grid gap-1.5 text-[var(--text-muted)] text-sm leading-relaxed';
export const STEP_CARD_CLASS = `${SURFACE_CARD_CLASS} min-w-0`;
export const WORKSPACE_HEADER_CLASS = 'grid gap-5 pb-6 border-b border-[var(--border-subtle)]';
export const STEP_NAV_SCROLL_CLASS = 'overflow-x-auto';
export const STEP_NAV_TRACK_CLASS = 'border-b border-[var(--border-subtle)]';
export const STEP_NAV_LIST_CLASS = 'flex min-w-max items-center gap-0';
export const STEP_NAV_BUTTON_BASE_CLASS =
  'relative flex items-center gap-1.5 border-b-2 -mb-px px-3 py-2 text-sm transition-[border-color,color] whitespace-nowrap bg-transparent cursor-pointer outline-none appearance-none shadow-none rounded-none';
export const STEP_NAV_BUTTON_ACTIVE_CLASS =
  `${STEP_NAV_BUTTON_BASE_CLASS} border-[var(--accent)] text-[var(--accent-deep)] font-medium`;
export const STEP_NAV_BUTTON_COMPLETE_CLASS =
  `${STEP_NAV_BUTTON_BASE_CLASS} border-transparent text-[var(--text-muted)] hover:text-[var(--text-soft)] hover:border-[var(--border-subtle)]`;
export const STEP_NAV_BUTTON_PENDING_CLASS =
  `${STEP_NAV_BUTTON_BASE_CLASS} border-transparent text-[var(--text-dim)] hover:text-[var(--text-muted)]`;
export const STEP_WELCOME_CLASS =
  'flex items-start gap-3 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-3';
export const ACTION_ROW_CLASS = 'flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4 mt-2';
export const REVIEW_SUMMARY_ROW_CLASS = 'flex items-baseline justify-between gap-6 py-3 border-b border-[var(--border-subtle)] last:border-0';

export type WelcomeSetupPath = 'datadog' | 'elastic' | 'loki' | 'otlp' | 'local';
export type SetupDestinationTransport = Exclude<SetupDraft['destinationType'], 'none'>;
export type PreflightCategoryKey = typeof PREFLIGHT_CATEGORY_ORDER[number];
export type SetupOutputs = NonNullable<LoggingConfig['outputs']>;
export type SetupHttpOutput = NonNullable<SetupOutputs['http']>[number];
export type SetupOtlpOutput = NonNullable<SetupOutputs['otlp']>[number];
export type SetupSinkOutput = NonNullable<SetupOutputs['sinks']>[number];
export type SetupRouting = SetupHttpOutput['routing'] | SetupOtlpOutput['routing'] | SetupSinkOutput['routing'];
export type SetupRoutingConfig = NonNullable<SetupRouting>;
export type SetupRoutingChannel = NonNullable<SetupRoutingConfig['channels']>[number];
export type SetupRoutingEvent = NonNullable<SetupRoutingConfig['events']>[number];
export type SetupRoutingLevel = NonNullable<SetupRoutingConfig['levels']>[number];
export type SetupRoutingOutcome = NonNullable<SetupRoutingConfig['outcomes']>[number];
export type SetupAuthConfig = SetupHttpOutput['auth'];
export type DeliveryQueueOverflow = NonNullable<NonNullable<NonNullable<LoggingConfig['delivery']>['queue']>['overflow']>;

export const SETUP_ROUTING_CHANNELS = ['http', 'audit'] as const satisfies readonly SetupRoutingChannel[];
export const SETUP_ROUTING_EVENTS = ['http.request', 'http.response', 'http.error'] as const satisfies readonly SetupRoutingEvent[];
export const SETUP_ROUTING_LEVELS = ['debug', 'info', 'warn', 'error'] as const satisfies readonly SetupRoutingLevel[];
export const SETUP_ROUTING_OUTCOMES = ['received', 'success', 'failure'] as const satisfies readonly SetupRoutingOutcome[];

export interface SetupDraft {
  preset: string;
  level: string;
  schemaProfile: string;
  successRate: string;
  errorRate: string;
  slowRate: string;
  slowThresholdMs: string;
  stdoutEnabled: boolean;
  stdoutFormat: string;
  fileEnabled: boolean;
  filePath: string;
  fileFrequency: string;
  fileMaxFiles: string;
  destinationType: 'none' | 'http' | 'otlp' | 'sinks';
  destinationId: string;
  destinationUrl: string;
  destinationProfile: string;
  destinationTemplate: string;
  authType: 'none' | 'bearer' | 'basic' | 'header';
  authTokenEnv: string;
  authUsernameEnv: string;
  authPasswordEnv: string;
  authHeader: string;
  authValueEnv: string;
  routingChannels: string;
  routingEvents: string;
  routingLevels: string;
  routingOutcomes: string;
  queueMaxItems: string;
  queueOverflow: string;
  batchMaxItems: string;
  batchFlushMs: string;
  spilloverEnabled: boolean;
  spilloverPath: string;
  spilloverMaxItems: string;
  spilloverMaxBytes: string;
  redactionTemplate: string;
  redactionProfile: string;
  redactionHeaders: string;
  redactionQuery: string;
  maskingEnabled: boolean;
  maskingTemplate: string;
  maskingPatterns: string;
  maskingFields: string;
  auditEnabled: boolean;
  auditPreset: string;
  auditCaptureResponse: boolean;
  auditCaptureErrors: boolean;
  changeSummary: string;
}

export interface SetupDestinationRef {
  transport: SetupDestinationTransport;
  id: string | null;
  url: string | null;
}

export function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

export const DEFAULT_DRAFT: SetupDraft = {
  preset: 'service',
  level: 'info',
  schemaProfile: 'aetheros',
  successRate: '1',
  errorRate: '1',
  slowRate: '1',
  slowThresholdMs: '5000',
  stdoutEnabled: true,
  stdoutFormat: 'json',
  fileEnabled: false,
  filePath: './logs/app.log',
  fileFrequency: 'daily',
  fileMaxFiles: '14',
  destinationType: 'none',
  destinationId: 'http-dest-1',
  destinationUrl: '',
  destinationProfile: '',
  destinationTemplate: '',
  authType: 'none',
  authTokenEnv: '',
  authUsernameEnv: '',
  authPasswordEnv: '',
  authHeader: 'authorization',
  authValueEnv: '',
  routingChannels: '',
  routingEvents: '',
  routingLevels: '',
  routingOutcomes: '',
  queueMaxItems: '',
  queueOverflow: '',
  batchMaxItems: '',
  batchFlushMs: '',
  spilloverEnabled: false,
  spilloverPath: './data/logging-spillover',
  spilloverMaxItems: '',
  spilloverMaxBytes: '',
  redactionTemplate: '',
  redactionProfile: '',
  redactionHeaders: '',
  redactionQuery: '',
  maskingEnabled: false,
  maskingTemplate: '',
  maskingPatterns: '',
  maskingFields: '',
  auditEnabled: false,
  auditPreset: 'compliance',
  auditCaptureResponse: false,
  auditCaptureErrors: true,
  changeSummary: '',
};

export function createDefaultDraft(): SetupDraft {
  return { ...DEFAULT_DRAFT };
}

export function setDraftValue<TKey extends keyof SetupDraft>(
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
  key: TKey,
  value: SetupDraft[TKey],
): void {
  setDraft((current) => ({
    ...current,
    [key]: value,
  } as SetupDraft));
}
