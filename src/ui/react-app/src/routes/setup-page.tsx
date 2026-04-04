import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dump as toYaml } from 'js-yaml';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { ConfigResponse, LoggingConfig } from '../../../../shared/api-types.js';
import { AuthoringLeadBand, AuthoringSection, AuthoringStatStrip } from '../components/authoring.js';
import { AuthoringPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  DisclosureSection,
  EmptyState,
  Field,
  KeyValueList,
  Notice,
  PageHeader,
  SelectInput,
  TextInput,
  WorkflowHandoff,
} from '../components/ui.js';
import {
  applyLoggingConfig,
  asConfigSnapshot,
  configQueryOptions,
  OPERATOR_QUERY_KEYS,
  runPreflight,
} from '../lib/api.js';
import { deepClone, downloadTextFile, safeJsonStringify } from '../lib/format.js';
import { getLoggingConfig } from '../lib/runtime.js';
import {
  BUTTON_ROW_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
  SURFACE_CARD_CLASS,
} from '../lib/ui-classnames.js';
import type { PreflightResponse } from '../types/api.js';
import { useOperatorUiState } from '../lib/ui-state.js';

const STEPS = ['Basics', 'Local Outputs', 'Remote Destination', 'Delivery', 'Privacy', 'Audit', 'Review'] as const;
const WELCOME_QUERY_PARAM = 'welcome';
const STEP_CARD_HELP_IDS = ['guided-setup', 'stdout', 'destination-workflows', 'delivery-config', 'redaction', 'audit-channel', 'config-history'] as const;
const STEP_SUMMARIES = [
  'Set the baseline logging posture and signal shape before you touch destinations.',
  'Keep local safety nets intentional so operators always have a fallback view.',
  'Add or tune the remote destination without losing the live config context.',
  'Shape queueing, batching, and spillover so delivery stays predictable under load.',
  'Lock down redaction and masking before logs leave the sidecar.',
  'Decide how much high-signal traffic should land in the audit channel.',
  'Validate the merged draft, export it, and apply it through the standard config-history path.',
] as const;
const PREFLIGHT_CATEGORY_ORDER = ['validation', 'reusable', 'secrets', 'spillover', 'connectivity'] as const;
const WORKFLOW_SECTION_STACK_CLASS = 'grid gap-4';
const STEP_CHECKLIST_CLASS = 'border-t border-[var(--border-subtle)] pt-4';
const STEP_PILLS_CLASS = 'flex flex-wrap items-center gap-2';
const STEP_FACTS_CLASS = 'grid gap-4 min-[960px]:grid-cols-[minmax(0,0.95fr)_minmax(0,1.05fr)]';
const COMPACT_LIST_CLASS = 'm-0 mt-2 list-disc grid gap-2 pl-4 text-[var(--text-muted)]';
const STEP_CARD_CLASS = `${SURFACE_CARD_CLASS} min-w-0`;
const WORKSPACE_HEADER_CLASS = 'grid gap-5 border-b border-[var(--border-subtle)] pb-5';
const WORKSPACE_SUMMARY_CLASS =
  'grid items-start gap-4 min-[960px]:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]';
const WORKSPACE_SUMMARY_COPY_CLASS = 'min-w-0';
const WORKSPACE_SUMMARY_FACTS_CLASS = 'grid gap-4';
const STEP_NAV_SCROLL_CLASS = 'overflow-x-auto pb-1';
const STEP_NAV_LIST_CLASS = 'flex min-w-max gap-2 min-[960px]:grid min-[960px]:min-w-0 min-[960px]:grid-cols-7';
const STEP_NAV_BUTTON_BASE_CLASS =
  'grid min-w-[8.75rem] gap-1 rounded-[var(--radius-md)] border px-3 py-3 text-left transition-[border-color,background-color,color] min-[960px]:min-w-0';
const STEP_NAV_BUTTON_ACTIVE_CLASS =
  `${STEP_NAV_BUTTON_BASE_CLASS} border-[var(--accent-border)] bg-[var(--surface-accent-soft)] text-[var(--accent-deep)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.4)]`;
const STEP_NAV_BUTTON_COMPLETE_CLASS =
  `${STEP_NAV_BUTTON_BASE_CLASS} border-[var(--border-subtle)] bg-[var(--surface-subtle)] text-[var(--text-soft)] hover:border-[var(--border)] hover:text-[var(--text)]`;
const STEP_NAV_BUTTON_PENDING_CLASS =
  `${STEP_NAV_BUTTON_BASE_CLASS} border-[var(--border-subtle)] bg-[var(--surface)] text-[var(--text-soft)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]`;
const STEP_NAV_LABEL_CLASS = 'text-xs font-semibold uppercase tracking-[0.16em] text-[var(--text-dim)]';
const STEP_NAV_TITLE_CLASS = 'text-sm font-semibold leading-snug';
const STEP_WELCOME_CLASS =
  'grid gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-4';
const ACTION_ROW_CLASS = `${BUTTON_ROW_CLASS} pt-2`;
const REVIEW_GRID_CLASS =
  'grid items-start gap-4 min-[960px]:grid-cols-[minmax(0,1.15fr)_minmax(15rem,0.85fr)]';
const PREVIEW_PANEL_CLASS = 'grid gap-4';
const REVIEW_DISCLOSURE_CLASS = 'border-t border-[var(--border-subtle)] pt-4';

type WelcomeSetupPath = 'datadog' | 'elastic' | 'loki' | 'otlp' | 'local';
type SetupDestinationTransport = Exclude<SetupDraft['destinationType'], 'none'>;
type PreflightCategoryKey = typeof PREFLIGHT_CATEGORY_ORDER[number];
type PreflightStatus = PreflightResponse['categories'][PreflightCategoryKey]['status'];

interface SetupDraft {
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

interface SetupDestinationRef {
  transport: SetupDestinationTransport;
  id: string | null;
  url: string | null;
}

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

const DEFAULT_DRAFT: SetupDraft = {
  preset: 'service',
  level: 'info',
  schemaProfile: 'plugcore',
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

function createDefaultDraft(): SetupDraft {
  return { ...DEFAULT_DRAFT };
}

function setDraftValue<TKey extends keyof SetupDraft>(
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
  key: TKey,
  value: SetupDraft[TKey],
): void {
  setDraft((current) => ({
    ...current,
    [key]: value,
  } as SetupDraft));
}

function resolveWelcomeSetupPath(search: string): WelcomeSetupPath | null {
  const value = new URLSearchParams(search).get(WELCOME_QUERY_PARAM);
  if (value === 'datadog' || value === 'elastic' || value === 'loki' || value === 'otlp' || value === 'local') {
    return value;
  }

  return null;
}

function buildWelcomeDraftOverrides(path: WelcomeSetupPath): Partial<SetupDraft> {
  if (path === 'datadog') {
    return {
      schemaProfile: 'ecs',
      destinationType: 'http',
      destinationId: 'http-dest-datadog',
      destinationUrl: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
      destinationProfile: 'datadog',
      authType: 'header',
      authHeader: 'dd-api-key',
      authValueEnv: 'DD_API_KEY',
      changeSummary: 'Prepare Datadog delivery from the first-run welcome flow',
    };
  }

  if (path === 'elastic') {
    return {
      schemaProfile: 'ecs',
      destinationType: 'http',
      destinationId: 'http-dest-elastic',
      destinationUrl: 'https://elastic.example.com/_bulk',
      destinationProfile: 'elastic',
      authType: 'basic',
      authUsernameEnv: 'ELASTIC_USERNAME',
      authPasswordEnv: 'ELASTIC_PASSWORD',
      changeSummary: 'Prepare Elastic delivery from the first-run welcome flow',
    };
  }

  if (path === 'loki') {
    return {
      destinationType: 'http',
      destinationId: 'http-dest-loki',
      destinationUrl: 'https://loki.example.com/loki/api/v1/push',
      destinationProfile: 'loki',
      changeSummary: 'Prepare Loki delivery from the first-run welcome flow',
    };
  }

  if (path === 'otlp') {
    return {
      schemaProfile: 'otel-flat',
      destinationType: 'otlp',
      destinationId: 'otlp-dest-collector',
      destinationUrl: 'https://otel-collector.internal:4318/v1/logs',
      authType: 'bearer',
      authTokenEnv: 'OTLP_TOKEN',
      changeSummary: 'Prepare OTLP collector delivery from the first-run welcome flow',
    };
  }

  return {
    destinationType: 'none',
    changeSummary: 'Keep PlugCore on local JSON logs from the first-run welcome flow',
  };
}

function getWelcomeSetupStep(path: WelcomeSetupPath): number {
  return path === 'local' ? 1 : 2;
}

function describeWelcomePath(path: WelcomeSetupPath): string {
  if (path === 'datadog') {
    return 'Datadog path loaded. The remote-destination step is prefilled with the Datadog profile, intake URL, and DD API key env placeholder.';
  }
  if (path === 'elastic') {
    return 'Elastic path loaded. The wizard is prefilled with the bulk endpoint and common basic-auth env placeholders.';
  }
  if (path === 'loki') {
    return 'Loki path loaded. The wizard is prefilled with the Loki partner profile and push endpoint so you can review it before apply.';
  }
  if (path === 'otlp') {
    return 'OTLP Collector path loaded. The wizard is prefilled with OTLP/HTTP defaults, a collector URL, and bearer-token env wiring.';
  }

  return 'Local-only path loaded. The wizard stays on the local JSON logging defaults with no remote destination selected yet.';
}

function getWelcomePathLabel(path: WelcomeSetupPath): string {
  if (path === 'datadog') {
    return 'Datadog';
  }
  if (path === 'elastic') {
    return 'Elastic';
  }
  if (path === 'loki') {
    return 'Loki';
  }
  if (path === 'otlp') {
    return 'OTLP Collector';
  }

  return 'Local-only';
}

function normalizeProbeHost(host: string | undefined): string {
  if (!host || host === '0.0.0.0' || host === '::') {
    return '127.0.0.1';
  }

  return host.includes(':') && !host.startsWith('[') ? `[${host}]` : host;
}

function buildProxyProbeCommand(configSnapshot: ConfigResponse | null): string {
  const host = normalizeProbeHost(configSnapshot?.server?.host);
  const port = typeof configSnapshot?.server?.port === 'number' ? configSnapshot.server.port : 3000;
  return `curl -i http://${host}:${port}/`;
}

function describeDestinationChoice(draft: SetupDraft): string {
  if (draft.destinationType === 'none') {
    return 'No remote destination selected';
  }

  return draft.destinationId.trim() || draft.destinationType.toUpperCase();
}

function describeAuthChoice(draft: SetupDraft): string {
  if (draft.authType === 'none') {
    return 'No auth';
  }

  return draft.authType;
}

function describeRoutingChoice(draft: SetupDraft): string {
  const filters = [
    draft.routingChannels,
    draft.routingEvents,
    draft.routingLevels,
    draft.routingOutcomes,
  ].filter((value) => value.trim().length > 0);

  return filters.length > 0 ? `${filters.length} filter set${filters.length === 1 ? '' : 's'}` : 'All matching events';
}

function describeMaskingChoice(draft: SetupDraft): string {
  if (!draft.maskingEnabled && !draft.maskingTemplate && !draft.maskingPatterns && !draft.maskingFields) {
    return 'No masking';
  }

  return draft.maskingTemplate.trim() || (draft.maskingEnabled ? 'Inline masking' : 'Masking template only');
}

function describeLocalSafetyChoice(draft: SetupDraft): string {
  if (draft.stdoutEnabled && draft.fileEnabled) {
    return `${draft.stdoutFormat} stdout + file fallback`;
  }
  if (draft.stdoutEnabled) {
    return `stdout ${draft.stdoutFormat}`;
  }
  if (draft.fileEnabled) {
    return 'File fallback only';
  }

  return 'No local fallback';
}

function describeDeliveryChoice(draft: SetupDraft): string {
  const queue = draft.queueOverflow.trim() || 'runtime default queue';
  const spillover = draft.spilloverEnabled ? 'spillover on' : 'spillover off';
  return `${queue} / ${spillover}`;
}

function describePrivacyChoice(draft: SetupDraft): string {
  const redaction = draft.redactionTemplate.trim()
    || draft.redactionProfile
    || (splitCsv(draft.redactionHeaders).length + splitCsv(draft.redactionQuery).length > 0 ? 'inline redaction' : '');
  const masking = describeMaskingChoice(draft);

  if (!redaction && masking === 'No masking') {
    return 'No privacy controls';
  }

  if (!redaction) {
    return masking;
  }

  return masking === 'No masking' ? redaction : `${redaction} + ${masking}`;
}

function formatPreflightCategoryLabel(category: PreflightCategoryKey): string {
  if (category === 'validation') {
    return 'Validation';
  }
  if (category === 'reusable') {
    return 'Reusable config';
  }
  if (category === 'secrets') {
    return 'Credential posture';
  }
  if (category === 'spillover') {
    return 'Spillover readiness';
  }
  return 'Connectivity';
}

function formatPreflightStatusLabel(status: PreflightStatus): string {
  if (status === 'pass') {
    return 'Pass';
  }
  if (status === 'fail') {
    return 'Fail';
  }
  if (status === 'warn') {
    return 'Warn';
  }
  return 'Skip';
}

function getPreflightBadgeTone(status: PreflightStatus): 'success' | 'warning' | 'error' | 'info' {
  if (status === 'pass') {
    return 'success';
  }
  if (status === 'fail') {
    return 'error';
  }
  if (status === 'warn') {
    return 'warning';
  }
  return 'info';
}

function getPreflightNoticeTone(result: PreflightResponse): 'info' | 'warning' | 'danger' {
  if (result.summary.failed > 0) {
    return 'danger';
  }
  if (result.summary.warnings > 0 || result.summary.skipped > 0) {
    return 'warning';
  }
  return 'info';
}

function getPreflightHeadline(result: PreflightResponse): string {
  if (result.summary.failed > 0) {
    return `Preflight found ${result.summary.failed} failing check${result.summary.failed === 1 ? '' : 's'} that should be fixed before apply.`;
  }
  if (result.summary.warnings > 0 || result.summary.skipped > 0) {
    return `Preflight completed with ${result.summary.warnings} warning${result.summary.warnings === 1 ? '' : 's'} and ${result.summary.skipped} skipped check${result.summary.skipped === 1 ? '' : 's'}.`;
  }
  return 'Preflight passed across validation, reusable config, credential, spillover, and connectivity checks.';
}

function buildStepGuide(
  step: number,
  draft: SetupDraft,
  preflightResult: PreflightResponse | null,
): {
  title: string;
  summary: string;
  bullets: string[];
  facts: Array<{ label: string; value: React.ReactNode }>;
} {
  if (step === 0) {
    return {
      title: 'Choose the default posture first',
      summary: 'This step should answer what PlugCore emits by default before any destination-specific tuning begins.',
      bullets: [
        'Presets keep the five-minute path short by seeding the most common capture and output expectations.',
        'Schema profile changes the shape operators and downstream tools will see everywhere.',
        'Sampling is easiest to reason about here before outputs and audit rules add more topology.',
      ],
      facts: [
        { label: 'Preset', value: draft.preset },
        { label: 'Schema', value: draft.schemaProfile },
        { label: 'Sampling', value: `${draft.successRate}/${draft.errorRate}/${draft.slowRate}` },
      ],
    };
  }

  if (step === 1) {
    return {
      title: 'Keep a local safety net',
      summary: 'Stdout and rolling files are the quickest way to verify the sidecar is still telling the truth while remote delivery evolves.',
      bullets: [
        'Stdout stays ideal for first-run checks, local debugging, and container-native collection.',
        'Rolling files are worth enabling only when you want an extra operational breadcrumb trail.',
        'These toggles merge onto the live config, so you can safely disable inherited file output without deleting its path details.',
      ],
      facts: [
        { label: 'Stdout', value: draft.stdoutEnabled ? draft.stdoutFormat : 'disabled' },
        { label: 'File output', value: draft.fileEnabled ? 'enabled' : 'disabled' },
        { label: 'Rotation', value: draft.fileEnabled ? `${draft.fileFrequency} / ${draft.fileMaxFiles || '-'}` : '-' },
      ],
    };
  }

  if (step === 2) {
    return {
      title: 'Add one destination cleanly',
      summary: 'Keep the destination definition readable first, then layer auth and routing only where they actually clarify operator intent.',
      bullets: [
        'The wizard hydrates from the current live destination so review previews do not duplicate the active output.',
        'Reusable templates remain available, but the direct fields stay visible so operators can see what they are changing.',
        'Server-side validation still owns the final contract; this step only keeps the authoring surface calmer.',
      ],
      facts: [
        { label: 'Destination', value: describeDestinationChoice(draft) },
        { label: 'Auth', value: describeAuthChoice(draft) },
        { label: 'Routing', value: describeRoutingChoice(draft) },
      ],
    };
  }

  if (step === 3) {
    return {
      title: 'Tune delivery pressure deliberately',
      summary: 'Queueing and spillover should read like operational posture, not just raw transport knobs.',
      bullets: [
        'Queue settings handle short bursts; spillover is the longer outage safety valve.',
        'Overflow remains a meaningful operator contract because `block` changes how pressure feels on the hot path.',
        'Keep these values sparse unless you are intentionally diverging from the runtime defaults.',
      ],
      facts: [
        { label: 'Queue max', value: draft.queueMaxItems.trim() || 'runtime default' },
        { label: 'Overflow', value: draft.queueOverflow.trim() || 'runtime default' },
        { label: 'Spillover', value: draft.spilloverEnabled ? 'enabled' : 'disabled' },
      ],
    };
  }

  if (step === 4) {
    return {
      title: 'Protect data before it ships',
      summary: 'Redaction and masking need to be obvious enough that operators can trust what leaves the sidecar.',
      bullets: [
        'Use a reusable profile when you want consistent privacy posture across several destinations or environments.',
        'Inline header/query rules are best when you only need a few targeted adjustments.',
        'Masking is separate from redaction so operators can preserve structure while still hiding sensitive values.',
      ],
      facts: [
        { label: 'Redaction', value: draft.redactionTemplate.trim() || draft.redactionProfile || 'none' },
        { label: 'Masking', value: describeMaskingChoice(draft) },
        { label: 'Inline rules', value: `${splitCsv(draft.redactionHeaders).length + splitCsv(draft.redactionQuery).length}` },
      ],
    };
  }

  if (step === 5) {
    return {
      title: 'Decide what earns audit treatment',
      summary: 'The audit channel is for higher-signal or compliance-sensitive traffic, so keep its intent explicit.',
      bullets: [
        'Audit can stay configured but disabled so teams keep the posture visible without paying for it immediately.',
        'Capture response bodies only when that tradeoff is truly worth the extra sensitivity and volume.',
        'Error capture stays separate so operators can preserve high-signal failures even with lighter response logging.',
      ],
      facts: [
        { label: 'Audit channel', value: draft.auditEnabled ? 'enabled' : 'disabled' },
        { label: 'Preset', value: draft.auditPreset },
        { label: 'Capture', value: `${draft.auditCaptureResponse ? 'responses' : 'headers only'} / ${draft.auditCaptureErrors ? 'errors on' : 'errors off'}` },
      ],
    };
  }

  return {
    title: 'Verify the merged draft before it lands',
    summary: 'The review step keeps the config-history workflow intact: inspect the merged config, optionally preflight it, and apply once the diff makes sense.',
    bullets: [
      'JSON and YAML previews are generated from the same merged config the apply mutation sends to the admin API.',
      'Preflight continues to call the live readiness path with connectivity checks enabled.',
      'Change summary stays attached to the config revision so rollback context remains human-readable later.',
    ],
    facts: [
      { label: 'Change record', value: draft.changeSummary.trim() || 'Use default summary' },
      { label: 'Preflight', value: preflightResult ? 'completed' : 'not run' },
      { label: 'Merge model', value: 'Live config + guided edits' },
    ],
  };
}

const SetupFieldSection = AuthoringSection;

function SetupStepChecklist({
  step,
  guide,
  welcomePath,
}: {
  step: number;
  guide: ReturnType<typeof buildStepGuide>;
  welcomePath: WelcomeSetupPath | null;
}): JSX.Element {
  return (
    <DisclosureSection
      className={STEP_CHECKLIST_CLASS}
      defaultOpen={step === STEPS.length - 1}
      eyebrow={`Step ${step + 1} of ${STEPS.length}`}
      meta={(
        <div className={STEP_PILLS_CLASS}>
          <Badge tone="info">{STEPS[step]}</Badge>
          {welcomePath ? <Badge tone="success">{getWelcomePathLabel(welcomePath)}</Badge> : <Badge tone="muted">Live-config merge</Badge>}
        </div>
      )}
      openLabel="Show current-step checklist"
      closeLabel="Hide current-step checklist"
      summary="Keep the step-specific guardrails and merge facts close without leaving the main authoring column."
      title={guide.title}
    >
      <div className={STEP_FACTS_CLASS}>
        <div className="grid gap-2">
          <p className={EYEBROW_CLASS}>What stays true</p>
          <KeyValueList entries={guide.facts} />
        </div>
        <div className="grid gap-2">
          <p className={EYEBROW_CLASS}>Operator checklist</p>
          <ul className={COMPACT_LIST_CLASS}>
            {guide.bullets.map((bullet) => (
              <li key={bullet}>{bullet}</li>
            ))}
          </ul>
        </div>
      </div>
    </DisclosureSection>
  );
}

export function SetupPage(): JSX.Element {
  const location = useLocation();
  const welcomePath = useMemo(() => resolveWelcomeSetupPath(location.search), [location.search]);
  const [step, setStep] = useState(() => (welcomePath ? getWelcomeSetupStep(welcomePath) : 0));
  const [draft, setDraft] = useState<SetupDraft>(() => createDefaultDraft());
  const [hydratedDestinationRef, setHydratedDestinationRef] = useState<SetupDestinationRef | null>(null);
  const [hydrationSignature, setHydrationSignature] = useState(() => serializeSetupDraftForSync(createDefaultDraft()));
  const [hydrationSourceKey, setHydrationSourceKey] = useState<string | null>(null);
  const [preflightResult, setPreflightResult] = useState<PreflightResponse | null>(null);
  const [showApplyHandoff, setShowApplyHandoff] = useState(false);
  const stepButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMountedStepRef = useRef(false);
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const configQuery = useQuery(configQueryOptions());
  const configSnapshot = useMemo(() => asConfigSnapshot(configQuery.data), [configQuery.data]);
  const liveLoggingConfig = useMemo(() => getLoggingConfig(configSnapshot), [configSnapshot]);
  const liveLoggingConfigKey = useMemo(
    () => safeJsonStringify(liveLoggingConfig),
    [liveLoggingConfig],
  );
  const draftSyncSignature = useMemo(() => serializeSetupDraftForSync(draft), [draft]);
  const draftDirty = draftSyncSignature !== hydrationSignature;
  const previewConfig = useMemo(
    () => buildSetupConfig(draft, liveLoggingConfig, hydratedDestinationRef),
    [draft, hydratedDestinationRef, liveLoggingConfig],
  );
  const stepGuide = useMemo(
    () => buildStepGuide(step, draft, preflightResult),
    [draft, preflightResult, step],
  );
  const proxyProbeCommand = useMemo(() => buildProxyProbeCommand(configSnapshot), [configSnapshot]);

  useEffect(() => {
    setStep(welcomePath ? getWelcomeSetupStep(welcomePath) : 0);
    setPreflightResult(null);
    setHydrationSourceKey(null);
    setShowApplyHandoff(false);
  }, [welcomePath]);

  useEffect(() => {
    setPreflightResult(null);
    if (draftDirty) {
      setShowApplyHandoff(false);
    }
  }, [draft, draftDirty]);

  useEffect(() => {
    const nextHydrationSourceKey = `${welcomePath ?? 'default'}:${liveLoggingConfigKey}`;
    if (hydrationSourceKey === nextHydrationSourceKey) {
      return;
    }

    if (draftDirty && hydrationSourceKey !== null) {
      return;
    }

    const hydrated = hydrateSetupDraft(liveLoggingConfig, welcomePath);
    const nextSignature = serializeSetupDraftForSync(hydrated.draft);

    setDraft(hydrated.draft);
    setHydratedDestinationRef(hydrated.destinationRef);
    setHydrationSignature(nextSignature);
    setHydrationSourceKey(nextHydrationSourceKey);
  }, [draftDirty, hydrationSourceKey, liveLoggingConfig, liveLoggingConfigKey, welcomePath]);

  useEffect(() => {
    if (!hasMountedStepRef.current) {
      hasMountedStepRef.current = true;
      return;
    }

    stepButtonRefs.current[step]?.focus();
  }, [step]);

  const moveToStep = (nextStep: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, nextStep)));
  };

  const handleStepKeyDown = (index: number, event: React.KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      moveToStep(index + 1);
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveToStep(index - 1);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      moveToStep(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      moveToStep(STEPS.length - 1);
    }
  };

  const applyMutation = useMutation({
    mutationFn: async () => {
      return await applyLoggingConfig({
        actor: 'operator-ui',
        changeSummary: draft.changeSummary || 'Apply guided setup changes',
        config: previewConfig,
      });
    },
    onSuccess: async () => {
      setHydrationSignature(draftSyncSignature);
      setShowApplyHandoff(true);
      pushToast('Guided setup applied successfully', 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
      ]);
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Failed to apply guided setup', 'error');
    },
  });

  const preflightMutation = useMutation({
    mutationFn: async () => {
      return await runPreflight({
        includeConnectivity: true,
        config: previewConfig,
      });
    },
    onSuccess: (result) => {
      setPreflightResult(result);
      pushToast('Preflight checks completed', 'success');
    },
    onError: (error) => {
      setPreflightResult(null);
      pushToast(error instanceof Error ? error.message : 'Preflight failed', 'error');
    },
  });

  if (!configSnapshot) {
    return (
      <AuthoringPageTemplate
      header={(
        <PageHeader
          {...withHelpId({
              eyebrow: 'Start Here',
              title: 'Setup',
              subtitle: 'Build a safe logging draft from the live config, preview it, and apply when ready.',
            }, 'guided-setup')}
        />
      )}
        main={(
          <EmptyState
            actions={configQuery.isError ? (
              <Button tone="primary" onClick={() => void configQuery.refetch()}>
                Retry loading config
              </Button>
            ) : undefined}
            title={configQuery.isError || configQuery.data ? 'Current config unavailable' : 'Loading current config'}
            message={configQuery.isError || configQuery.data
              ? 'PlugCore could not load the current logging config. The guided setup waits for the live config so it can build a safe merged preview instead of overwriting settings with defaults.'
              : 'Loading the current logging config so the guided setup can merge your changes onto the live settings without overwriting them.'}
            tone={configQuery.isError || configQuery.data ? 'error' : 'loading'}
          />
        )}
      />
    );
  }

  return (
    <AuthoringPageTemplate
      header={(
        <PageHeader
          {...withHelpId({
            eyebrow: 'Start Here',
            title: 'Setup',
            subtitle: 'Build a safe logging draft from the live config, preview it, and apply when ready.',
          }, 'guided-setup')}
        />
      )}
      lead={showApplyHandoff ? (
        <WorkflowHandoff
          eyebrow="Setup applied"
          title="Send one request through PlugCore now"
          summary={welcomePath
            ? `The ${getWelcomePathLabel(welcomePath)} setup path is now live. Run a quick request through the proxy, then confirm the captured payload in Live events.`
            : 'The guided setup draft is now live. Run a quick request through the proxy, then confirm the captured payload in Live events.'}
          detail="Any response status still proves PlugCore saw the request. The goal here is to generate one fresh event you can inspect end to end."
          actions={(
            <>
              <ButtonLink to="/events" tone="primary">
                Open Live events
              </ButtonLink>
              <ButtonLink to="/">
                Open Dashboard
              </ButtonLink>
            </>
          )}
        >
          <CodeBlock language="bash" value={proxyProbeCommand} />
        </WorkflowHandoff>
      ) : (
        <AuthoringLeadBand
          eyebrow={welcomePath ? `${getWelcomePathLabel(welcomePath)} path` : 'Guided setup'}
          title={welcomePath ? 'Review the partner-aware path before you apply it' : 'Move one safe draft from posture to review'}
          summary={welcomePath
            ? describeWelcomePath(welcomePath)
            : 'Each stage merges onto the live logging config so you can tune posture, delivery, privacy, and audit behavior without replacing the rest of the running sidecar.'}
          stats={[
            {
              label: 'Current step',
              value: `${step + 1}/${STEPS.length}`,
              detail: STEPS[step],
            },
            {
              label: 'Draft state',
              value: draftDirty ? 'Unsaved edits' : 'Live config synced',
              detail: preflightResult ? 'Current draft has readiness evidence' : 'Run preflight on the review step when ready',
            },
            {
              label: welcomePath ? 'Partner path' : step < STEPS.length - 1 ? 'Next step' : 'Apply path',
              value: welcomePath ? getWelcomePathLabel(welcomePath) : step < STEPS.length - 1 ? STEPS[step + 1] : 'Config history revision',
              detail: welcomePath ? 'Preset defaults loaded into the draft' : step < STEPS.length - 1 ? 'Continue in sequence to keep the merge model readable' : 'Summary stays primary before raw config evidence below',
            },
          ]}
          sideEyebrow="Keep it in flow"
          sideTitle="Current workflow"
          sideSummary={step === STEPS.length - 1
            ? 'Revision context and apply summary stay inside the primary workspace. Raw config previews move below as supporting evidence once the narrative is clear.'
            : 'Partner-path context, progress, and the current-step checklist stay inside the main workspace so the authoring column remains dominant from start to finish.'}
          sideFacts={[
            {
              label: 'Current focus',
              value: stepGuide.title,
            },
            {
              label: 'Review state',
              value: preflightResult ? 'Preflight evidence ready' : step === STEPS.length - 1 ? 'Summary ready, evidence below' : 'Evidence appears on the review step',
            },
            {
              label: 'Merge model',
              value: welcomePath ? `${getWelcomePathLabel(welcomePath)} defaults + live config` : 'Live config + guided edits',
            },
          ]}
        />
      )}
      main={(
        <Card
          {...withHelpId({
            title: step === STEPS.length - 1 ? 'Review and apply' : STEPS[step],
            subtitle: step === STEPS.length - 1
              ? 'Keep revision context and apply summary above the raw config evidence.'
              : STEP_SUMMARIES[step],
            className: STEP_CARD_CLASS,
          }, STEP_CARD_HELP_IDS[step])}
        >
          <section className={WORKSPACE_HEADER_CLASS}>
            <div className={WORKSPACE_SUMMARY_CLASS}>
              <div className={WORKSPACE_SUMMARY_COPY_CLASS}>
                <p className={EYEBROW_CLASS}>Setup workflow</p>
                <h3 className={SECTION_TITLE_CLASS}>{stepGuide.title}</h3>
                <p className={MUTED_COPY_CLASS}>{stepGuide.summary}</p>
              </div>
              <div className={WORKSPACE_SUMMARY_FACTS_CLASS}>
                <KeyValueList
                  entries={[
                    { label: 'Current step', value: `Step ${step + 1} of ${STEPS.length}` },
                    {
                      label: welcomePath ? 'Loaded path' : 'Merge model',
                      value: welcomePath ? `${getWelcomePathLabel(welcomePath)} defaults` : 'Preserve existing outputs and policy',
                    },
                    {
                      label: 'Next action',
                      value: step < STEPS.length - 1 ? `Continue to ${STEPS[step + 1]}` : 'Preflight, export, or apply this revision',
                    },
                  ]}
                />
              </div>
            </div>
            {welcomePath ? (
              <section className={STEP_WELCOME_CLASS}>
                <p className={EYEBROW_CLASS}>First-run path</p>
                <h4 className={SECTION_TITLE_CLASS}>{`${getWelcomePathLabel(welcomePath)} path loaded`}</h4>
                <p className={MUTED_COPY_CLASS}>
                  {describeWelcomePath(welcomePath)} Keep that partner framing in the same workspace while you move from authoring to review.
                </p>
              </section>
            ) : null}
            <section className="grid gap-3" aria-label="Setup workflow">
              <p className={EYEBROW_CLASS}>Step path</p>
              <div className={STEP_NAV_SCROLL_CLASS}>
                <div className={STEP_NAV_LIST_CLASS}>
                  {STEPS.map((label, index) => (
                    <button
                      key={label}
                      aria-current={index === step ? 'step' : undefined}
                      aria-label={`Step ${index + 1} of ${STEPS.length}: ${label}`}
                      className={index === step
                        ? STEP_NAV_BUTTON_ACTIVE_CLASS
                        : index < step
                          ? STEP_NAV_BUTTON_COMPLETE_CLASS
                          : STEP_NAV_BUTTON_PENDING_CLASS}
                      ref={(node) => {
                        stepButtonRefs.current[index] = node;
                      }}
                      onClick={() => moveToStep(index)}
                      onKeyDown={(event) => handleStepKeyDown(index, event)}
                      type="button"
                    >
                      <span className={STEP_NAV_LABEL_CLASS}>Step {index + 1}</span>
                      <strong className={STEP_NAV_TITLE_CLASS}>{label}</strong>
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </section>

          {step === 0 ? renderBasicsStep(draft, setDraft, welcomePath) : null}
          {step === 1 ? renderLocalStep(draft, setDraft) : null}
          {step === 2 ? renderRemoteStep(draft, setDraft) : null}
          {step === 3 ? renderDeliveryStep(draft, setDraft) : null}
          {step === 4 ? renderPrivacyStep(draft, setDraft) : null}
          {step === 5 ? renderAuditStep(draft, setDraft) : null}
          {step === 6 ? renderReviewStep(draft, setDraft, preflightResult, welcomePath) : null}

          {step < STEPS.length - 1 ? (
            <SetupStepChecklist
              step={step}
              guide={stepGuide}
              welcomePath={welcomePath}
            />
          ) : null}

          <div className={ACTION_ROW_CLASS}>
            {step > 0 ? <Button onClick={() => moveToStep(step - 1)}>Back</Button> : null}
            {step < STEPS.length - 1 ? (
              <Button tone="primary" onClick={() => moveToStep(step + 1)}>
                Next
              </Button>
            ) : (
              <>
                <Button busy={preflightMutation.isPending} onClick={() => preflightMutation.mutate()}>
                  Run Preflight
                </Button>
                <Button
                  onClick={() => {
                    const yaml = toYaml({ plugins: { logging: previewConfig } });
                    downloadTextFile('plugcore-logging-config.yaml', yaml);
                  }}
                >
                  Export YAML
                </Button>
                <Button busy={applyMutation.isPending} tone="primary" onClick={() => applyMutation.mutate()}>
                  Apply Setup
                </Button>
              </>
            )}
          </div>
        </Card>
      )}
      sections={step === STEPS.length - 1 ? renderReviewEvidence(previewConfig, preflightResult) : undefined}
    />
  );
}

function renderBasicsStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
  welcomePath: WelcomeSetupPath | null,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      {welcomePath ? (
        <Notice tone="info">
          {getWelcomePathLabel(welcomePath)} defaults are already loaded into this draft. Use this step to confirm the global posture before you move deeper into outputs or delivery.
        </Notice>
      ) : null}

      <SetupFieldSection
        title="Default policy"
        summary="Choose the baseline preset, level, and schema operators should expect everywhere."
      >
        <Field
          {...withHelpId({
            label: 'Preset',
            hint: "Controls PlugCore's default local outputs and capture posture.",
          }, 'guided-setup')}
        >
          <SelectInput value={draft.preset} onChange={(event) => setDraftValue(setDraft, 'preset', event.currentTarget.value)}>
            <option value="service">Service</option>
            <option value="dev">Development</option>
            <option value="high-volume">High Volume</option>
            <option value="compliance">Compliance</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Log level' }, 'log-levels')}>
          <SelectInput value={draft.level} onChange={(event) => setDraftValue(setDraft, 'level', event.currentTarget.value)}>
            <option value="debug">debug</option>
            <option value="info">info</option>
            <option value="warn">warn</option>
            <option value="error">error</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Schema profile' }, 'schema-profiles')}>
          <SelectInput value={draft.schemaProfile} onChange={(event) => setDraftValue(setDraft, 'schemaProfile', event.currentTarget.value)}>
            <option value="plugcore">plugcore</option>
            <option value="ecs">ecs</option>
            <option value="otel-flat">otel-flat</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Sampling posture"
        summary="Keep these defaults readable so operators understand what gets through before route-level overrides exist."
        collapsible
        defaultOpen={false}
        openLabel="Show sampling posture"
        closeLabel="Hide sampling posture"
      >
        <Field {...withHelpId({ label: 'Success rate' }, 'sampling')}>
          <TextInput value={draft.successRate} onChange={(event) => setDraftValue(setDraft, 'successRate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Error rate' }, 'sampling')}>
          <TextInput value={draft.errorRate} onChange={(event) => setDraftValue(setDraft, 'errorRate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Slow request rate' }, 'sampling')}>
          <TextInput value={draft.slowRate} onChange={(event) => setDraftValue(setDraft, 'slowRate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Slow threshold (ms)' }, 'sampling')}>
          <TextInput value={draft.slowThresholdMs} onChange={(event) => setDraftValue(setDraft, 'slowThresholdMs', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

function renderLocalStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Stdout path"
        summary="Keep the first log visible in the terminal or container logs unless you have a strong reason not to."
      >
        <Field {...withHelpId({ label: 'Stdout enabled' }, 'stdout')}>
          <SelectInput value={draft.stdoutEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'stdoutEnabled', event.currentTarget.value === 'yes')}>
            <option value="yes">yes</option>
            <option value="no">no</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Stdout format' }, 'stdout')}>
          <SelectInput value={draft.stdoutFormat} onChange={(event) => setDraftValue(setDraft, 'stdoutFormat', event.currentTarget.value)}>
            <option value="json">json</option>
            <option value="pretty">pretty</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Rolling file fallback"
        summary="Use local files when the team needs a second breadcrumb trail beyond stdout or remote delivery."
        collapsible
        defaultOpen={draft.fileEnabled}
        openLabel="Show file fallback"
        closeLabel="Hide file fallback"
      >
        <Field {...withHelpId({ label: 'File logging enabled' }, 'file-outputs')}>
          <SelectInput value={draft.fileEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'fileEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'File path' }, 'file-outputs')}>
          <TextInput value={draft.filePath} onChange={(event) => setDraftValue(setDraft, 'filePath', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Rotation frequency' }, 'file-outputs')}>
          <SelectInput value={draft.fileFrequency} onChange={(event) => setDraftValue(setDraft, 'fileFrequency', event.currentTarget.value)}>
            <option value="daily">daily</option>
            <option value="hourly">hourly</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Max files' }, 'file-outputs')}>
          <TextInput value={draft.fileMaxFiles} onChange={(event) => setDraftValue(setDraft, 'fileMaxFiles', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

function renderRemoteStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Destination identity"
        summary="Keep the transport, endpoint, and reusable template visible in one place before you add auth or routing filters."
      >
        <Field {...withHelpId({ label: 'Destination type' }, 'destination-workflows')}>
          <SelectInput value={draft.destinationType} onChange={(event) => setDraftValue(setDraft, 'destinationType', event.currentTarget.value as SetupDraft['destinationType'])}>
            <option value="none">None</option>
            <option value="http">HTTP</option>
            <option value="otlp">OTLP</option>
            <option value="sinks">Sink</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Destination id' }, 'destination-workflows')}>
          <TextInput value={draft.destinationId} onChange={(event) => setDraftValue(setDraft, 'destinationId', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Destination URL' }, 'destination-workflows')}>
          <TextInput value={draft.destinationUrl} onChange={(event) => setDraftValue(setDraft, 'destinationUrl', event.currentTarget.value)} />
        </Field>
        <Field
          {...withHelpId({
            label: 'Profile or sink type',
            hint: 'Use Datadog, Elastic, Loki, buffered-http, or a compatible runtime profile.',
          }, 'destination-workflows')}
        >
          <TextInput value={draft.destinationProfile} onChange={(event) => setDraftValue(setDraft, 'destinationProfile', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Reusable template' }, 'templates-defaults')}>
          <TextInput value={draft.destinationTemplate} onChange={(event) => setDraftValue(setDraft, 'destinationTemplate', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Authentication"
        summary="Only expand the credential shape you need so the transport intent stays readable to the next operator."
        collapsible
        defaultOpen={draft.authType !== 'none'}
        openLabel="Show authentication"
        closeLabel="Hide authentication"
      >
        <Field {...withHelpId({ label: 'Auth type' }, 'transport-auth')}>
          <SelectInput value={draft.authType} onChange={(event) => setDraftValue(setDraft, 'authType', event.currentTarget.value as SetupDraft['authType'])}>
            <option value="none">none</option>
            <option value="bearer">bearer</option>
            <option value="basic">basic</option>
            <option value="header">header</option>
          </SelectInput>
        </Field>
        {draft.authType === 'bearer' ? (
          <Field {...withHelpId({ label: 'Token env var' }, 'transport-auth')}>
            <TextInput value={draft.authTokenEnv} onChange={(event) => setDraftValue(setDraft, 'authTokenEnv', event.currentTarget.value)} />
          </Field>
        ) : null}
        {draft.authType === 'basic' ? (
          <>
            <Field {...withHelpId({ label: 'Username env var' }, 'transport-auth')}>
              <TextInput value={draft.authUsernameEnv} onChange={(event) => setDraftValue(setDraft, 'authUsernameEnv', event.currentTarget.value)} />
            </Field>
            <Field {...withHelpId({ label: 'Password env var' }, 'transport-auth')}>
              <TextInput value={draft.authPasswordEnv} onChange={(event) => setDraftValue(setDraft, 'authPasswordEnv', event.currentTarget.value)} />
            </Field>
          </>
        ) : null}
        {draft.authType === 'header' ? (
          <>
            <Field {...withHelpId({ label: 'Header name' }, 'transport-auth')}>
              <TextInput value={draft.authHeader} onChange={(event) => setDraftValue(setDraft, 'authHeader', event.currentTarget.value)} />
            </Field>
            <Field {...withHelpId({ label: 'Header value env var' }, 'transport-auth')}>
              <TextInput value={draft.authValueEnv} onChange={(event) => setDraftValue(setDraft, 'authValueEnv', event.currentTarget.value)} />
            </Field>
          </>
        ) : null}
      </SetupFieldSection>

      <SetupFieldSection
        title="Routing filters"
        summary="Add filters only when this destination should diverge from the default channel or event mix."
        collapsible
        defaultOpen={[
          draft.routingChannels,
          draft.routingEvents,
          draft.routingLevels,
          draft.routingOutcomes,
        ].some((value) => value.trim().length > 0)}
        openLabel="Show routing filters"
        closeLabel="Hide routing filters"
      >
        <Field {...withHelpId({ label: 'Routing channels' }, 'channel-routing')}>
          <TextInput value={draft.routingChannels} onChange={(event) => setDraftValue(setDraft, 'routingChannels', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Routing events' }, 'event-routing')}>
          <TextInput value={draft.routingEvents} onChange={(event) => setDraftValue(setDraft, 'routingEvents', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Routing levels' }, 'level-routing')}>
          <TextInput value={draft.routingLevels} onChange={(event) => setDraftValue(setDraft, 'routingLevels', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Routing outcomes' }, 'outcome-routing')}>
          <TextInput value={draft.routingOutcomes} onChange={(event) => setDraftValue(setDraft, 'routingOutcomes', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

function renderDeliveryStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Queue and batch posture"
        summary="Keep hot-path controls together so it is obvious whether the runtime should wait, drop, or flush more aggressively."
      >
        <Field {...withHelpId({ label: 'Queue max items' }, 'delivery-config')}>
          <TextInput value={draft.queueMaxItems} onChange={(event) => setDraftValue(setDraft, 'queueMaxItems', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Queue overflow' }, 'delivery-config')}>
          <SelectInput value={draft.queueOverflow} onChange={(event) => setDraftValue(setDraft, 'queueOverflow', event.currentTarget.value)}>
            <option value="">runtime default</option>
            <option value="drop-oldest">drop-oldest</option>
            <option value="drop-newest">drop-newest</option>
            <option value="block">block</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Batch max items' }, 'delivery-config')}>
          <TextInput value={draft.batchMaxItems} onChange={(event) => setDraftValue(setDraft, 'batchMaxItems', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Batch flush interval (ms)' }, 'delivery-config')}>
          <TextInput value={draft.batchFlushMs} onChange={(event) => setDraftValue(setDraft, 'batchFlushMs', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Disk spillover"
        summary="Treat spillover like a longer-outage recovery tool, not just one more transport flag."
        collapsible
        defaultOpen={draft.spilloverEnabled || [
          draft.spilloverPath,
          draft.spilloverMaxItems,
          draft.spilloverMaxBytes,
        ].some((value) => value.trim().length > 0)}
        openLabel="Show disk spillover"
        closeLabel="Hide disk spillover"
      >
        <Field {...withHelpId({ label: 'Disk spillover enabled' }, 'spillover')}>
          <SelectInput value={draft.spilloverEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'spilloverEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Spillover path' }, 'spillover')}>
          <TextInput value={draft.spilloverPath} onChange={(event) => setDraftValue(setDraft, 'spilloverPath', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Spillover max items' }, 'spillover')}>
          <TextInput value={draft.spilloverMaxItems} onChange={(event) => setDraftValue(setDraft, 'spilloverMaxItems', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Spillover max bytes' }, 'spillover')}>
          <TextInput value={draft.spilloverMaxBytes} onChange={(event) => setDraftValue(setDraft, 'spilloverMaxBytes', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

function renderPrivacyStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Redaction"
        summary="Choose the reusable privacy posture first, then add only the inline header or query exceptions that really matter."
      >
        <Field {...withHelpId({ label: 'Reusable redaction profile' }, 'redaction')}>
          <TextInput value={draft.redactionTemplate} onChange={(event) => setDraftValue(setDraft, 'redactionTemplate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Built-in redaction profile' }, 'redaction')}>
          <SelectInput value={draft.redactionProfile} onChange={(event) => setDraftValue(setDraft, 'redactionProfile', event.currentTarget.value)}>
            <option value="">none</option>
            <option value="default">default</option>
            <option value="strict">strict</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Headers to redact' }, 'redaction')}>
          <TextInput value={draft.redactionHeaders} onChange={(event) => setDraftValue(setDraft, 'redactionHeaders', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Query params to redact' }, 'redaction')}>
          <TextInput value={draft.redactionQuery} onChange={(event) => setDraftValue(setDraft, 'redactionQuery', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Masking"
        summary="Mask fields when operators still need structure, but the values themselves should not survive in plaintext."
        collapsible
        defaultOpen={draft.maskingEnabled || [
          draft.maskingTemplate,
          draft.maskingPatterns,
          draft.maskingFields,
        ].some((value) => value.trim().length > 0)}
        openLabel="Show masking"
        closeLabel="Hide masking"
      >
        <Field {...withHelpId({ label: 'Masking enabled' }, 'masking')}>
          <SelectInput value={draft.maskingEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'maskingEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Reusable masking profile' }, 'masking')}>
          <TextInput value={draft.maskingTemplate} onChange={(event) => setDraftValue(setDraft, 'maskingTemplate', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Mask builtin patterns' }, 'masking')}>
          <TextInput value={draft.maskingPatterns} onChange={(event) => setDraftValue(setDraft, 'maskingPatterns', event.currentTarget.value)} />
        </Field>
        <Field {...withHelpId({ label: 'Mask fields' }, 'masking')}>
          <TextInput value={draft.maskingFields} onChange={(event) => setDraftValue(setDraft, 'maskingFields', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>
    </div>
  );
}

function renderAuditStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Audit channel posture"
        summary="Make the audit intent explicit so teams can tell whether it is dormant, active, or deliberately strict."
      >
        <Field {...withHelpId({ label: 'Audit channel enabled' }, 'audit-channel')}>
          <SelectInput value={draft.auditEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditEnabled', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Audit preset' }, 'audit-channel')}>
          <SelectInput value={draft.auditPreset} onChange={(event) => setDraftValue(setDraft, 'auditPreset', event.currentTarget.value)}>
            <option value="compliance">compliance</option>
            <option value="service">service</option>
            <option value="high-volume">high-volume</option>
            <option value="dev">dev</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Capture posture"
        summary="Keep the sensitive parts of audit capture visible so response bodies and error details never feel accidental."
        collapsible
        defaultOpen={draft.auditCaptureResponse || !draft.auditCaptureErrors}
        openLabel="Show capture posture"
        closeLabel="Hide capture posture"
      >
        <Field {...withHelpId({ label: 'Capture response bodies' }, 'audit-channel')}>
          <SelectInput value={draft.auditCaptureResponse ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditCaptureResponse', event.currentTarget.value === 'yes')}>
            <option value="no">no</option>
            <option value="yes">yes</option>
          </SelectInput>
        </Field>
        <Field {...withHelpId({ label: 'Capture error details' }, 'audit-channel')}>
          <SelectInput value={draft.auditCaptureErrors ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditCaptureErrors', event.currentTarget.value === 'yes')}>
            <option value="yes">yes</option>
            <option value="no">no</option>
          </SelectInput>
        </Field>
      </SetupFieldSection>
    </div>
  );
}

function renderReviewStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
  preflightResult: PreflightResponse | null,
  welcomePath: WelcomeSetupPath | null,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      {welcomePath ? (
        <Notice tone="info">
          This review still applies through the same config-history workflow as every other operator edit, even when the wizard started from a first-run {getWelcomePathLabel(welcomePath)} path.
        </Notice>
      ) : null}

      <SetupFieldSection
        title="Revision context"
        summary="Leave a short operator-facing note so the resulting revision is easy to audit or roll back later."
      >
        <Field
          {...withHelpId({
            label: 'Change summary',
            hint: 'Stored with the config revision for audit and rollback context.',
          }, 'config-history')}
        >
          <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue(setDraft, 'changeSummary', event.currentTarget.value)} />
        </Field>
      </SetupFieldSection>

      <SetupFieldSection
        title="Apply summary"
        summary="Confirm the destination, delivery, privacy, and audit posture before the setup draft becomes a config-history revision."
        layout="stack"
      >
        <div className={REVIEW_GRID_CLASS}>
          <div className="min-w-0">
            <AuthoringStatStrip
              stats={[
                { label: 'Destination', value: describeDestinationChoice(draft), detail: describeRoutingChoice(draft) },
                { label: 'Local fallback', value: describeLocalSafetyChoice(draft), detail: draft.fileEnabled ? draft.filePath : 'Use stdout to confirm the first log' },
                { label: 'Delivery', value: describeDeliveryChoice(draft), detail: draft.batchMaxItems.trim() || draft.batchFlushMs.trim() ? 'Custom batch posture' : 'Runtime defaults preserved' },
                { label: 'Privacy', value: describePrivacyChoice(draft), detail: draft.auditEnabled ? `${draft.auditPreset} audit preset active` : 'Audit channel disabled' },
              ]}
            />
          </div>
          <div className="min-w-0">
            <p className={EYEBROW_CLASS}>Before you apply</p>
            <KeyValueList
              entries={[
                { label: 'Change record', value: draft.changeSummary.trim() || 'Uses default apply summary' },
                { label: 'Review state', value: preflightResult ? 'Preflight evidence ready' : 'Config preview ready' },
                { label: 'Merge model', value: welcomePath ? `${getWelcomePathLabel(welcomePath)} defaults + live config` : 'Live config + guided edits' },
              ]}
            />
          </div>
        </div>
      </SetupFieldSection>
    </div>
  );
}

function renderReviewEvidence(
  config: LoggingConfig,
  preflightResult: PreflightResponse | null,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      <SetupFieldSection
        title="Readiness evidence"
        summary="Keep the readiness outcome and next-step guidance ahead of the raw merged payload. The config previews below stay available when you need exact evidence."
        layout="stack"
      >
        {preflightResult ? (
          <>
            <Notice tone={getPreflightNoticeTone(preflightResult)}>
              {getPreflightHeadline(preflightResult)}
            </Notice>
            <div className="grid gap-4 min-[960px]:grid-cols-[minmax(0,1.02fr)_minmax(0,0.98fr)]">
              <div className="grid gap-4 min-w-0">
                <AuthoringStatStrip
                  stats={[
                    {
                      label: 'Checks passed',
                      value: `${preflightResult.summary.passed}/${preflightResult.summary.totalChecks}`,
                      detail: `${preflightResult.summary.failed} failed, ${preflightResult.summary.warnings} warned, ${preflightResult.summary.skipped} skipped`,
                    },
                    {
                      label: 'Connectivity',
                      value: `${preflightResult.summary.connectivityChecksRun} run`,
                      detail: `${preflightResult.summary.connectivityChecksSkipped} skipped after limits or prerequisites`,
                    },
                    {
                      label: 'Scope',
                      value: preflightResult.scope === 'draft' ? 'Draft config' : 'Live config',
                      detail: `Checked ${new Date(preflightResult.checkedAt).toLocaleString()}`,
                    },
                  ]}
                />
                <KeyValueList
                  entries={[
                    { label: 'Destination checks', value: preflightResult.summary.destinationChecks },
                    { label: 'Reusable checks', value: preflightResult.summary.reusableChecks },
                    { label: 'Connectivity limit', value: preflightResult.limits.maxConnectivityChecks },
                  ]}
                />
              </div>
              <div className="grid gap-3 min-w-0">
                <p className={EYEBROW_CLASS}>Category posture</p>
                <div className="grid gap-3">
                  {PREFLIGHT_CATEGORY_ORDER.map((categoryKey) => {
                    const category = preflightResult.categories[categoryKey];
                    return (
                      <section
                        key={categoryKey}
                        className="grid gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-subtle)] px-4 py-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <h3 className={SECTION_TITLE_CLASS}>{formatPreflightCategoryLabel(categoryKey)}</h3>
                          <Badge tone={getPreflightBadgeTone(category.status)}>{formatPreflightStatusLabel(category.status)}</Badge>
                        </div>
                        <p className={MUTED_COPY_CLASS}>{category.summary}</p>
                      </section>
                    );
                  })}
                </div>
              </div>
            </div>
          </>
        ) : (
          <>
            <Notice tone="info">Run Preflight to capture readiness checks for this merged setup draft before you apply it.</Notice>
            <KeyValueList
              entries={[
                { label: 'Scope', value: 'Draft config' },
                { label: 'Connectivity', value: 'Checks run against enabled destinations' },
                { label: 'Next action', value: 'Run preflight or inspect the exact payload previews below' },
              ]}
            />
          </>
        )}
      </SetupFieldSection>

      <DisclosureSection
        className={REVIEW_DISCLOSURE_CLASS}
        defaultOpen={false}
        openLabel="Show JSON preview"
        closeLabel="Hide JSON preview"
        summary="The exact merged logging config payload that the setup apply path sends to the admin API."
        title="JSON Preview"
      >
        <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={safeJsonStringify(config)} />
      </DisclosureSection>

      <DisclosureSection
        className={REVIEW_DISCLOSURE_CLASS}
        defaultOpen={false}
        openLabel="Show YAML preview"
        closeLabel="Hide YAML preview"
        summary="A shareable export of the same merged setup config."
        title="YAML Preview"
      >
        <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="yaml" value={toYaml({ plugins: { logging: config } })} />
      </DisclosureSection>

      <DisclosureSection
        className={REVIEW_DISCLOSURE_CLASS}
        defaultOpen={false}
        openLabel="Show full preflight result"
        closeLabel="Hide full preflight result"
        summary={preflightResult
          ? 'Open the raw preflight JSON only when you need the full check payload.'
          : 'Run preflight from the action row when you want raw readiness evidence in addition to the summary above.'}
        title="Preflight Result"
      >
        {preflightResult ? (
          <section className={PREVIEW_PANEL_CLASS}>
            <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={safeJsonStringify(preflightResult)} />
          </section>
        ) : (
          <Notice tone="info">Run Preflight to capture the latest readiness checks for this merged setup draft.</Notice>
        )}
      </DisclosureSection>
    </div>
  );
}

function buildSetupConfig(
  draft: SetupDraft,
  baseConfig: LoggingConfig | null,
  hydratedDestinationRef: SetupDestinationRef | null,
): LoggingConfig {
  const config = baseConfig ? deepClone(baseConfig) : { preset: 'service' };
  config.preset = draft.preset as LoggingConfig['preset'];
  config.level = draft.level as LoggingConfig['level'];
  config.schemaProfile = draft.schemaProfile as LoggingConfig['schemaProfile'];
  config.sampling = {
    successRate: numberOrUndefined(draft.successRate),
    errorRate: numberOrUndefined(draft.errorRate),
    slowRequests: {
      rate: numberOrUndefined(draft.slowRate) ?? 1,
      thresholdMs: numberOrUndefined(draft.slowThresholdMs) ?? 5000,
    },
  };

  config.outputs = config.outputs ?? {};
  config.outputs.stdout = {
    enabled: draft.stdoutEnabled,
    format: draft.stdoutFormat as 'json' | 'pretty',
  };
  if (draft.fileEnabled) {
    config.outputs.file = {
      enabled: true,
      path: draft.filePath,
      frequency: draft.fileFrequency as 'hourly' | 'daily',
      maxFiles: numberOrUndefined(draft.fileMaxFiles) ?? 14,
    };
  } else if (config.outputs.file) {
    config.outputs.file = {
      ...config.outputs.file,
      enabled: false,
    };
  }

  removeWizardOutputs(config, hydratedDestinationRef);
  const destination = buildDestinationFromDraft(draft);
  if (destination) {
    if (draft.destinationType === 'http') {
      config.outputs.http = [...(config.outputs.http ?? []), destination as LoggingConfig['outputs']['http'][number]];
    }
    if (draft.destinationType === 'otlp') {
      config.outputs.otlp = [...(config.outputs.otlp ?? []), destination as LoggingConfig['outputs']['otlp'][number]];
    }
    if (draft.destinationType === 'sinks') {
      config.outputs.sinks = [...(config.outputs.sinks ?? []), destination as LoggingConfig['outputs']['sinks'][number]];
    }
  }

  config.delivery = {
    ...(config.delivery ?? {}),
    ...(numberOrUndefined(draft.queueMaxItems) || draft.queueOverflow || numberOrUndefined(draft.batchMaxItems) || numberOrUndefined(draft.batchFlushMs) || draft.spilloverEnabled
      ? {
        queue: {
          ...(config.delivery?.queue ?? {}),
          ...(numberOrUndefined(draft.queueMaxItems) ? { maxItems: numberOrUndefined(draft.queueMaxItems) } : {}),
          ...(draft.queueOverflow ? { overflow: draft.queueOverflow as NonNullable<LoggingConfig['delivery']>['queue']['overflow'] } : {}),
        },
        batch: {
          ...(config.delivery?.batch ?? {}),
          ...(numberOrUndefined(draft.batchMaxItems) ? { maxItems: numberOrUndefined(draft.batchMaxItems) } : {}),
          ...(numberOrUndefined(draft.batchFlushMs) ? { flushIntervalMs: numberOrUndefined(draft.batchFlushMs) } : {}),
        },
        spillover: {
          ...(config.delivery?.spillover ?? {}),
          enabled: draft.spilloverEnabled,
          path: draft.spilloverPath,
          ...(numberOrUndefined(draft.spilloverMaxItems) ? { maxItems: numberOrUndefined(draft.spilloverMaxItems) } : {}),
          ...(numberOrUndefined(draft.spilloverMaxBytes) ? { maxBytes: numberOrUndefined(draft.spilloverMaxBytes) } : {}),
        },
      }
      : {}),
  };

  config.redaction = {
    ...(config.redaction ?? {}),
    ...(draft.redactionProfile ? { profile: draft.redactionProfile as 'default' | 'strict' } : {}),
    ...(draft.redactionTemplate ? { template: draft.redactionTemplate } : {}),
    ...(draft.redactionHeaders ? { headers: splitCsv(draft.redactionHeaders) } : {}),
    ...(draft.redactionQuery ? { queryParams: splitCsv(draft.redactionQuery) } : {}),
    ...(draft.maskingEnabled || draft.maskingTemplate || draft.maskingPatterns || draft.maskingFields
      ? {
        masking: {
          ...(config.redaction?.masking ?? {}),
          enabled: draft.maskingEnabled,
          ...(draft.maskingTemplate ? { template: draft.maskingTemplate } : {}),
          ...(draft.maskingPatterns ? { builtinPatterns: splitCsv(draft.maskingPatterns) } : {}),
          ...(draft.maskingFields ? { maskFields: splitCsv(draft.maskingFields) } : {}),
        },
      }
      : {}),
  };

  if (draft.auditEnabled) {
    config.audit = {
      ...(config.audit ?? {}),
      enabled: true,
      preset: draft.auditPreset as LoggingConfig['preset'],
      capture: {
        ...(config.audit?.capture ?? {}),
        response: {
          ...(config.audit?.capture?.response ?? {}),
          enabled: true,
          body: draft.auditCaptureResponse,
        },
        error: {
          ...(config.audit?.capture?.error ?? {}),
          enabled: draft.auditCaptureErrors,
        },
      },
    };
  } else if (config.audit) {
    config.audit = {
      ...config.audit,
      enabled: false,
    };
  }

  return config;
}

function buildDestinationFromDraft(draft: SetupDraft): Record<string, unknown> | null {
  if (draft.destinationType === 'none') {
    return null;
  }

  const base: Record<string, unknown> = {
    id: draft.destinationId || `${draft.destinationType}-dest-1`,
  };

  if (draft.destinationTemplate) {
    base.template = draft.destinationTemplate;
  }
  if (draft.destinationUrl) {
    base.url = draft.destinationUrl;
  }
  if (draft.destinationProfile) {
    if (draft.destinationType === 'sinks') {
      base.type = draft.destinationProfile;
    } else {
      base.profile = draft.destinationProfile;
    }
  }

  const auth = buildAuth(draft);
  if (auth) {
    base.auth = auth;
  }

  const routing = buildRouting(draft);
  if (routing) {
    base.routing = routing;
  }

  return base;
}

function buildAuth(draft: SetupDraft): Record<string, unknown> | null {
  if (draft.authType === 'none') {
    return null;
  }
  if (draft.authType === 'bearer' && draft.authTokenEnv) {
    return { type: 'bearer', tokenEnv: draft.authTokenEnv, header: draft.authHeader };
  }
  if (draft.authType === 'basic' && draft.authUsernameEnv && draft.authPasswordEnv) {
    return { type: 'basic', usernameEnv: draft.authUsernameEnv, passwordEnv: draft.authPasswordEnv };
  }
  if (draft.authType === 'header' && draft.authHeader && draft.authValueEnv) {
    return { type: 'header', header: draft.authHeader, valueEnv: draft.authValueEnv };
  }
  return null;
}

function buildRouting(draft: SetupDraft): Record<string, unknown> | null {
  const routing: Record<string, unknown> = {};
  if (draft.routingChannels) {
    routing.channels = splitCsv(draft.routingChannels);
  }
  if (draft.routingEvents) {
    routing.events = splitCsv(draft.routingEvents);
  }
  if (draft.routingLevels) {
    routing.levels = splitCsv(draft.routingLevels);
  }
  if (draft.routingOutcomes) {
    routing.outcomes = splitCsv(draft.routingOutcomes);
  }
  return Object.keys(routing).length ? routing : null;
}

function removeWizardOutputs(
  config: LoggingConfig,
  hydratedDestinationRef: SetupDestinationRef | null,
): void {
  config.outputs.http = (config.outputs.http ?? []).filter((output) => !shouldRemoveDraftDestination('http', output, hydratedDestinationRef));
  config.outputs.otlp = (config.outputs.otlp ?? []).filter((output) => !shouldRemoveDraftDestination('otlp', output, hydratedDestinationRef));
  config.outputs.sinks = (config.outputs.sinks ?? []).filter((output) => !shouldRemoveDraftDestination('sinks', output, hydratedDestinationRef));
}

function numberOrUndefined(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function splitCsv(value: string): string[] {
  return value.split(',').map((entry) => entry.trim()).filter(Boolean);
}

function serializeSetupDraftForSync(draft: SetupDraft): string {
  return JSON.stringify({
    ...draft,
    changeSummary: '',
  });
}

function hydrateSetupDraft(
  config: LoggingConfig | null,
  welcomePath: WelcomeSetupPath | null,
): {
  draft: SetupDraft;
  destinationRef: SetupDestinationRef | null;
} {
  const draft = createDefaultDraft();

  if (config) {
    draft.preset = config.preset ?? draft.preset;
    draft.level = config.level ?? draft.level;
    draft.schemaProfile = config.schemaProfile ?? draft.schemaProfile;
    draft.successRate = stringifyNumber(config.sampling?.successRate, draft.successRate);
    draft.errorRate = stringifyNumber(config.sampling?.errorRate, draft.errorRate);
    draft.slowRate = stringifyNumber(config.sampling?.slowRequests?.rate, draft.slowRate);
    draft.slowThresholdMs = stringifyNumber(config.sampling?.slowRequests?.thresholdMs, draft.slowThresholdMs);

    draft.stdoutEnabled = config.outputs?.stdout?.enabled !== false;
    draft.stdoutFormat = config.outputs?.stdout?.format ?? draft.stdoutFormat;
    draft.fileEnabled = config.outputs?.file?.enabled === true;
    draft.filePath = config.outputs?.file?.path ?? draft.filePath;
    draft.fileFrequency = config.outputs?.file?.frequency ?? draft.fileFrequency;
    draft.fileMaxFiles = stringifyNumber(config.outputs?.file?.maxFiles, draft.fileMaxFiles);

    draft.queueMaxItems = stringifyNumber(config.delivery?.queue?.maxItems, draft.queueMaxItems);
    draft.queueOverflow = config.delivery?.queue?.overflow ?? '';
    draft.batchMaxItems = stringifyNumber(config.delivery?.batch?.maxItems, draft.batchMaxItems);
    draft.batchFlushMs = stringifyNumber(config.delivery?.batch?.flushIntervalMs, draft.batchFlushMs);
    draft.spilloverEnabled = config.delivery?.spillover?.enabled === true;
    draft.spilloverPath = config.delivery?.spillover?.path ?? draft.spilloverPath;
    draft.spilloverMaxItems = stringifyNumber(config.delivery?.spillover?.maxItems, draft.spilloverMaxItems);
    draft.spilloverMaxBytes = stringifyNumber(config.delivery?.spillover?.maxBytes, draft.spilloverMaxBytes);

    draft.redactionTemplate = config.redaction?.template ?? '';
    draft.redactionProfile = config.redaction?.profile ?? '';
    draft.redactionHeaders = joinCsv(config.redaction?.headers);
    draft.redactionQuery = joinCsv(config.redaction?.queryParams);
    draft.maskingEnabled = config.redaction?.masking?.enabled === true;
    draft.maskingTemplate = config.redaction?.masking?.template ?? '';
    draft.maskingPatterns = joinCsv(config.redaction?.masking?.builtinPatterns);
    draft.maskingFields = joinCsv(config.redaction?.masking?.maskFields);

    draft.auditEnabled = config.audit?.enabled === true;
    draft.auditPreset = config.audit?.preset ?? draft.auditPreset;
    draft.auditCaptureResponse = config.audit?.capture?.response?.body === true;
    draft.auditCaptureErrors = config.audit?.capture?.error?.enabled ?? draft.auditCaptureErrors;
  }

  const hydratedDestination = selectHydratedDestination(config);
  if (hydratedDestination) {
    draft.destinationType = hydratedDestination.transport;
    draft.destinationId = hydratedDestination.id ?? draft.destinationId;
    draft.destinationUrl = hydratedDestination.url ?? '';
    draft.destinationTemplate = hydratedDestination.template ?? '';
    draft.destinationProfile = hydratedDestination.profile ?? '';
    draft.authType = hydratedDestination.authType;
    draft.authHeader = hydratedDestination.authHeader ?? draft.authHeader;
    draft.authTokenEnv = hydratedDestination.authTokenEnv ?? '';
    draft.authUsernameEnv = hydratedDestination.authUsernameEnv ?? '';
    draft.authPasswordEnv = hydratedDestination.authPasswordEnv ?? '';
    draft.authValueEnv = hydratedDestination.authValueEnv ?? '';
    draft.routingChannels = joinCsv(hydratedDestination.routing?.channels);
    draft.routingEvents = joinCsv(hydratedDestination.routing?.events);
    draft.routingLevels = joinCsv(hydratedDestination.routing?.levels);
    draft.routingOutcomes = joinCsv(hydratedDestination.routing?.outcomes);
  }

  if (welcomePath) {
    Object.assign(draft, buildWelcomeDraftOverrides(welcomePath));
  }

  return {
    draft,
    destinationRef: welcomePath ? null : hydratedDestination?.ref ?? null,
  };
}

function selectHydratedDestination(
  config: LoggingConfig | null,
): {
  transport: SetupDestinationTransport;
  id: string | null;
  url: string | null;
  template: string | null;
  profile: string | null;
  authType: SetupDraft['authType'];
  authHeader: string | null;
  authTokenEnv: string | null;
  authUsernameEnv: string | null;
  authPasswordEnv: string | null;
  authValueEnv: string | null;
  routing: LoggingConfig['outputs']['http'][number]['routing'] | LoggingConfig['outputs']['otlp'][number]['routing'] | LoggingConfig['outputs']['sinks'][number]['routing'];
  ref: SetupDestinationRef;
} | null {
  const httpOutput = config?.outputs?.http?.find((output) => output.enabled !== false);
  if (httpOutput) {
    return {
      transport: 'http',
      id: readTrimmedString(httpOutput.id),
      url: readTrimmedString(httpOutput.url),
      template: readTrimmedString(httpOutput.template),
      profile: readTrimmedString(httpOutput.profile),
      ...readAuthDraft(httpOutput.auth),
      routing: httpOutput.routing,
      ref: {
        transport: 'http',
        id: readTrimmedString(httpOutput.id),
        url: readTrimmedString(httpOutput.url),
      },
    };
  }

  const otlpOutput = config?.outputs?.otlp?.find((output) => output.enabled !== false);
  if (otlpOutput) {
    return {
      transport: 'otlp',
      id: readTrimmedString(otlpOutput.id),
      url: readTrimmedString(otlpOutput.url),
      template: readTrimmedString(otlpOutput.template),
      profile: null,
      ...readAuthDraft(otlpOutput.auth),
      routing: otlpOutput.routing,
      ref: {
        transport: 'otlp',
        id: readTrimmedString(otlpOutput.id),
        url: readTrimmedString(otlpOutput.url),
      },
    };
  }

  const sinkOutput = config?.outputs?.sinks?.find((output) => output.enabled !== false);
  if (sinkOutput) {
    return {
      transport: 'sinks',
      id: readTrimmedString(sinkOutput.id),
      url: readTrimmedString((sinkOutput.config as { url?: unknown } | undefined)?.url),
      template: readTrimmedString(sinkOutput.template),
      profile: readTrimmedString(sinkOutput.type ?? sinkOutput.profile),
      authType: 'none',
      authHeader: null,
      authTokenEnv: null,
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
      routing: sinkOutput.routing,
      ref: {
        transport: 'sinks',
        id: readTrimmedString(sinkOutput.id),
        url: readTrimmedString((sinkOutput.config as { url?: unknown } | undefined)?.url),
      },
    };
  }

  return null;
}

function readAuthDraft(auth: LoggingConfig['outputs']['http'][number]['auth']): {
  authType: SetupDraft['authType'];
  authHeader: string | null;
  authTokenEnv: string | null;
  authUsernameEnv: string | null;
  authPasswordEnv: string | null;
  authValueEnv: string | null;
} {
  if (!auth) {
    return {
      authType: 'none',
      authHeader: null,
      authTokenEnv: null,
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
    };
  }

  if (auth.type === 'bearer') {
    return {
      authType: 'bearer',
      authHeader: readTrimmedString(auth.header) ?? 'authorization',
      authTokenEnv: readTrimmedString(auth.tokenEnv),
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
    };
  }

  if (auth.type === 'basic') {
    return {
      authType: 'basic',
      authHeader: readTrimmedString(auth.header),
      authTokenEnv: null,
      authUsernameEnv: readTrimmedString(auth.usernameEnv),
      authPasswordEnv: readTrimmedString(auth.passwordEnv),
      authValueEnv: null,
    };
  }

  return {
    authType: 'header',
    authHeader: readTrimmedString(auth.header) ?? 'authorization',
    authTokenEnv: null,
    authUsernameEnv: null,
    authPasswordEnv: null,
    authValueEnv: readTrimmedString(auth.valueEnv),
  };
}

function stringifyNumber(value: number | undefined, fallback = ''): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : fallback;
}

function joinCsv(values: unknown): string {
  return Array.isArray(values)
    ? values
      .map((value) => (typeof value === 'string' ? value.trim() : String(value)))
      .filter(Boolean)
      .join(', ')
    : '';
}

function readTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function shouldRemoveDraftDestination(
  transport: SetupDestinationTransport,
  output: { id?: string } & Record<string, unknown>,
  hydratedDestinationRef: SetupDestinationRef | null,
): boolean {
  const id = readTrimmedString(output.id);
  const matchesGeneratedId = transport === 'http'
    ? id?.startsWith('http-dest-')
    : transport === 'otlp'
      ? id?.startsWith('otlp-dest-')
      : id?.startsWith('sink-dest-');

  if (matchesGeneratedId) {
    return true;
  }

  if (!hydratedDestinationRef || hydratedDestinationRef.transport !== transport) {
    return false;
  }

  if (hydratedDestinationRef.id && id === hydratedDestinationRef.id) {
    return true;
  }

  if (!hydratedDestinationRef.url) {
    return false;
  }

  const outputUrl = transport === 'sinks'
    ? readTrimmedString((output.config as { url?: unknown } | undefined)?.url)
    : readTrimmedString(output.url);

  return outputUrl === hydratedDestinationRef.url;
}
