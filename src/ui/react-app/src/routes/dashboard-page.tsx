import { Fragment, type ReactElement } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CapturedEvent, LoggingConfig } from '../../../../shared/api-types.js';
import {
  Badge,
  Button,
  ButtonLink,
  ConfigViewer,
  EmptyState,
  HealthBadge,
  KeyValueList,
  Notice,
  PageHeader,
} from '../components/ui.js';
import { OverviewPageTemplate } from '../components/page-templates.js';
import {
  useAlertsQuery,
  useCapabilitiesQuery,
  useConfigQuery,
  useHealthQuery,
  useLoggingPluginQuery,
  useMetricsQuery,
  useRulesQuery,
} from '../hooks/use-operator-data.js';
import { asConfigSnapshot, recentEventsQueryOptions } from '../lib/api.js';
import { cn, formatNumber, formatRelativeTime, formatUptimeMs, safeJsonStringify } from '../lib/format.js';
import { countRemoteDestinations } from '../lib/runtime.js';
import { buildSetupProgress } from '../lib/setup-progress.js';
import {
  PANEL_LINK_CLASS,
} from '../lib/ui-classnames.js';
import { getOperatorRouteLabel } from '../navigation-model.js';
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '../components/ui/sheet.js';

const FIRST_RUN_WELCOME_STORAGE_PREFIX = 'aetheros:first-run-welcome';

const FIRST_RUN_PATHS = [
  {
    id: 'datadog',
    label: 'Send to Datadog',
    summary: 'Preload the setup wizard with the Datadog profile, intake URL, and DD API key env wiring.',
  },
  {
    id: 'elastic',
    label: 'Send to Elastic',
    summary: 'Preload Elastic bulk delivery with the common endpoint and basic-auth env placeholders.',
  },
  {
    id: 'loki',
    label: 'Send to Loki',
    summary: 'Start with the Loki partner profile and push endpoint Aetheros already knows how to shape.',
  },
  {
    id: 'otlp',
    label: 'Send to OTLP Collector',
    summary: 'Prefill OTLP/HTTP defaults with a collector URL and bearer-token env wiring.',
  },
  {
    id: 'local',
    label: 'Just local logs',
    summary: 'Stay on the local-only path with JSON stdout enabled and no remote destinations added yet.',
  },
] as const;

const DASHBOARD_QUICK_PATHS = [
  { to: '/setup', label: getOperatorRouteLabel('/setup') },
  { to: '/events', label: getOperatorRouteLabel('/events') },
  { to: '/outputs', label: getOperatorRouteLabel('/outputs') },
  { to: '/processing', label: getOperatorRouteLabel('/processing') },
  { to: '/metrics', label: getOperatorRouteLabel('/metrics') },
  { to: '/configuration', label: getOperatorRouteLabel('/configuration') },
] as const;

// ─── Design tokens / visual primitives ───────────────────────────────────────
// Flat composition: sections separated by thin border-b + tight vertical rhythm.
// No heavy card-in-card. One subtle surface for the evidence inset.

const PAGE_FLOW_CLASS = 'grid gap-0';

// Primary status section
const PRIMARY_SECTION_CLASS = 'grid gap-5 py-6 border-b border-[var(--border-subtle)]';
const SECTION_HEAD_CLASS = 'flex flex-wrap items-start justify-between gap-3';

// Headings
const HERO_TITLE_CLASS =
  'm-0 text-[1.12rem] font-semibold leading-snug tracking-[-0.02em] text-[var(--text)]';
const SECTION_LABEL_CLASS =
  'text-[0.7rem] font-medium tracking-[0.06em] uppercase text-[var(--text-muted)] opacity-70';

// Meta / fact rows
const META_ROW_CLASS =
  'flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[0.8rem] text-[var(--text-muted)] leading-[1.5]';
const META_DOT_CLASS = 'text-[var(--border-strong)] select-none';
const STAT_ROW_CLASS = 'grid grid-cols-[auto_1fr] items-baseline gap-x-5 gap-y-1.5';
const STAT_LABEL_CLASS =
  'text-[0.73rem] font-medium tracking-[0.05em] uppercase text-[var(--text-muted)] whitespace-nowrap';
const STAT_VALUE_CLASS =
  'text-[0.875rem] text-[var(--text-soft)] font-[460] tracking-[-0.005em]';

// Evidence inset
const EVIDENCE_INSET_CLASS =
  'grid gap-4 rounded-[var(--radius-sm)] bg-[var(--surface-muted)] p-4';

// Split layout
const SPLIT_CLASS = 'grid items-start gap-6 sm:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]';
const COPY_COL_CLASS = 'grid gap-4 min-w-0';

// Next step section
const NEXT_STEP_SECTION_CLASS = 'grid gap-3 py-5 border-b border-[var(--border-subtle)]';
const NEXT_STEP_LABEL_CLASS = SECTION_LABEL_CLASS;
const NEXT_STEP_TITLE_CLASS =
  'm-0 text-[0.95rem] font-semibold leading-snug tracking-[-0.01em] text-[var(--text)]';

// Progress row
const PROGRESS_ROW_CLASS = 'flex items-center gap-2';
const PROGRESS_BAR_CLASS =
  'h-[2.5px] w-20 rounded-full bg-[var(--border-subtle)] overflow-hidden';
const PROGRESS_FILL_CLASS = 'h-full rounded-full bg-[var(--accent)]';

// Status strip — 5-column metric row at bottom
const STATUS_STRIP_CLASS =
  'grid grid-cols-2 gap-x-6 gap-y-5 py-5 border-t border-[var(--border-subtle)] sm:grid-cols-3 lg:grid-cols-5';
const STATUS_ITEM_CLASS = 'grid gap-0.5 min-w-0';
const STATUS_LABEL_CLASS =
  'text-[0.69rem] font-medium tracking-[0.05em] uppercase text-[var(--text-muted)] truncate';
const STATUS_VALUE_CLASS =
  'text-[0.9rem] font-[580] text-[var(--text-soft)] leading-snug tracking-[-0.01em]';
const STATUS_DETAIL_CLASS =
  'text-[0.73rem] text-[var(--text-muted)] leading-[1.4] truncate';

// Context sheet internals
const SHEET_BODY_CLASS = 'flex flex-col gap-0 overflow-y-auto px-5 pb-6 pt-2';
const SHEET_SECTION_CLASS =
  'grid gap-3 border-t border-[var(--border-subtle)] py-4 first:border-t-0 first:pt-0';
const LIST_STACK_CLASS = 'grid gap-1.5';
const LIST_ROW_CLASS =
  'flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] py-3 last:border-b-0';
const LIST_ROW_TAGS_CLASS = 'flex flex-wrap items-center gap-1.5';
const WELCOME_PATH_GRID_CLASS = 'grid gap-2';
const WELCOME_PATH_CARD_CLASS =
  'grid gap-1 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] px-3 py-2.5 text-inherit no-underline text-[0.875rem] transition-colors hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--accent-deep)]';
const QUICK_LINK_GRID_CLASS = 'grid gap-0';

function isDefaultLocalOnlyConfig(config: LoggingConfig | undefined): boolean {
  if (!config) {
    return false;
  }

  return (config.preset ?? 'service') === 'service'
    && (config.outputs?.stdout?.enabled ?? true) !== false
    && (config.outputs?.stdout?.format ?? 'json') === 'json'
    && !config.outputs?.file?.enabled
    && !config.outputs?.errorFile?.enabled;
}

function buildDismissalStorageKey(target: string | undefined): string {
  const normalizedTarget = typeof target === 'string' && target.trim() ? target.trim() : 'unknown-target';
  return `${FIRST_RUN_WELCOME_STORAGE_PREFIX}:${encodeURIComponent(normalizedTarget)}`;
}

function formatEventSummary(event: CapturedEvent | undefined): string {
  if (!event) {
    return 'No traffic captured yet.';
  }

  const method = event.method.toUpperCase();
  const status = typeof event.statusCode === 'number' ? ` → ${event.statusCode}` : '';
  return `${method} ${event.path}${status} (${event.eventType})`;
}

function getLatestReachabilityEvent(events: CapturedEvent[]): CapturedEvent | undefined {
  return events.find((event) => event.eventType === 'http.response' || event.eventType === 'http.error');
}

function countCapabilities(
  categories: NonNullable<ReturnType<typeof useCapabilitiesQuery>['data']>['categories'] | undefined,
): number {
  return categories?.reduce((total, category) => total + category.capabilities.length, 0) ?? 0;
}

function getChannelConfigSummary(
  channelName: 'default' | 'audit',
  config: LoggingConfig | undefined,
): {
  preset: string;
  schemaProfile: string;
  level: string;
} {
  if (channelName === 'audit') {
    return {
      preset: config?.audit?.preset ?? config?.preset ?? 'service',
      schemaProfile: config?.audit?.schemaProfile ?? config?.schemaProfile ?? 'aetheros',
      level: config?.audit?.level ?? config?.level ?? 'info',
    };
  }

  return {
    preset: config?.preset ?? 'service',
    schemaProfile: config?.schemaProfile ?? 'aetheros',
    level: config?.level ?? 'info',
  };
}

// ── Bottom status strip item ──────────────────────────────────────────────────
function StatusItem({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: string;
  detail?: string;
  tone?: 'default' | 'success' | 'warning' | 'error';
}): ReactElement {
  return (
    <div className={STATUS_ITEM_CLASS}>
      <p className={STATUS_LABEL_CLASS}>{label}</p>
      <p className={cn(
        STATUS_VALUE_CLASS,
        tone === 'success' && 'text-[var(--success)]',
        tone === 'warning' && 'text-[var(--warning)]',
        tone === 'error' && 'text-[var(--error)]',
      )}>
        {value}
      </p>
      {detail ? <p className={STATUS_DETAIL_CLASS}>{detail}</p> : null}
    </div>
  );
}

export function DashboardPage(): ReactElement {
  const healthQuery = useHealthQuery();
  const configQuery = useConfigQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const capabilitiesQuery = useCapabilitiesQuery();
  const metricsQuery = useMetricsQuery();
  const alertsQuery = useAlertsQuery();
  const recentEventsQuery = useQuery(recentEventsQueryOptions());
  const [dismissedWelcomeKey, setDismissedWelcomeKey] = useState<string | null>(null);

  const config = pluginQuery.data?.config;
  const runtime = pluginQuery.data?.runtime;
  const alertsSummary = alertsQuery.data?.summary;
  const remoteDestinations = countRemoteDestinations(runtime);
  const recentEventEntries = recentEventsQuery.data?.events;
  const recentEvents = useMemo(() => recentEventEntries ?? [], [recentEventEntries]);
  const latestEvent = recentEvents[0];
  const latestReachabilityEvent = useMemo(() => getLatestReachabilityEvent(recentEvents), [recentEvents]);
  const configSnapshot = useMemo(() => asConfigSnapshot(configQuery.data), [configQuery.data]);
  const proxyTarget = configSnapshot?.proxy?.target;
  const setupProgress = buildSetupProgress({
    config: configSnapshot,
    rules: rulesQuery.data,
    capabilities: capabilitiesQuery.data,
  });
  const capabilityCategories = Array.isArray(capabilitiesQuery.data?.categories)
    ? capabilitiesQuery.data.categories
    : [];
  const capabilityHighlights = capabilityCategories.slice(0, 3);
  const totalCapabilities = countCapabilities(capabilityCategories);
  const snapshotTransitions = Array.isArray(metricsQuery.data?.recentTransitions)
    ? metricsQuery.data.recentTransitions
    : [];
  const recentTransitions = snapshotTransitions.slice(-6).reverse();
  const recentEventsUnavailable = recentEventsQuery.isError && !recentEventsQuery.data;
  const recentEventsLoading = recentEventsQuery.isPending && !recentEventsQuery.data;
  const setupGuidanceLoading = (!configSnapshot && configQuery.isPending)
    || (!rulesQuery.data && rulesQuery.isPending)
    || (!capabilitiesQuery.data && capabilitiesQuery.isPending);
  const setupGuidanceUnavailable = [
    (configQuery.isError || (configQuery.data && !configSnapshot)) ? 'current config' : null,
    rulesQuery.isError && !rulesQuery.data ? 'rules' : null,
    capabilitiesQuery.isError && !capabilitiesQuery.data ? 'capability catalog' : null,
  ].filter((value): value is string => Boolean(value));
  const welcomeEligible = Boolean(configSnapshot)
    && pluginQuery.data?.enabled === true
    && runtime?.deliveryHealth?.overallHealth === 'unconfigured'
    && remoteDestinations === 0
    && isDefaultLocalOnlyConfig(config);
  const welcomeDismissalKey = buildDismissalStorageKey(proxyTarget);
  const welcomeDismissed = useMemo(() => {
    if (!welcomeEligible) {
      return false;
    }

    try {
      return window.localStorage.getItem(welcomeDismissalKey) === 'dismissed';
    } catch {
      return false;
    }
  }, [welcomeDismissalKey, welcomeEligible]);
  const showWelcome = welcomeEligible && !welcomeDismissed && dismissedWelcomeKey !== welcomeDismissalKey;
  const latestTrafficSummary = formatEventSummary(latestEvent);
  const adminApiStatus = healthQuery.data?.status ?? (healthQuery.isError ? 'Unavailable' : 'Loading');
  const upstreamReachable = healthQuery.data?.upstreamReachable ?? null;
  const upstreamConfirmed = upstreamReachable === true;
  const loggingPluginStatus = pluginQuery.data
    ? pluginQuery.data.enabled
      ? 'Active'
      : 'Disabled'
    : pluginQuery.isError
      ? 'Unavailable'
      : 'Loading';
  const rulesMetricValue = rulesQuery.data
    ? formatNumber(rulesQuery.data.length)
    : rulesQuery.isError
      ? 'Unavailable'
      : 'Loading';
  const rulesMetricDetail = rulesQuery.data
    ? `${formatNumber(rulesQuery.data.reduce((sum, rule) => sum + (rule.stats?.totalMatches ?? 0), 0))} total matches`
    : rulesQuery.isError
      ? 'Rule counts unavailable while the admin API reconnects.'
      : 'Loading rule match totals';
  const inspectorMetricValue = runtime?.inspector
    ? `${formatNumber(runtime.inspector.currentCount)} / ${formatNumber(runtime.inspector.bufferSize)}`
    : pluginQuery.isError
      ? 'Unavailable'
      : 'Loading';
  const inspectorMetricDetail = runtime?.inspector
    ? `${formatNumber(runtime.inspector.totalCaptured)} captured overall`
    : pluginQuery.isError
      ? 'Inspector stats unavailable while runtime data reloads.'
      : 'Loading inspector stats';
  const alertsMetricValue = alertsSummary
    ? formatNumber(alertsSummary.activeAlerts)
    : alertsQuery.isError
      ? 'Unavailable'
      : 'Loading';
  const alertsMetricDetail = alertsSummary
    ? `${alertsSummary.status} posture, ${alertsSummary.noisy ? 'alerts are noisy' : 'not noisy'}`
    : alertsQuery.isError
      ? 'Alert posture unavailable while metrics alerts reload.'
      : 'Waiting for metrics alerts';
  const reachabilitySummary = upstreamReachable === true
    ? `Confirmed through live traffic: ${formatEventSummary(latestReachabilityEvent ?? latestEvent)}.`
    : upstreamReachable === false
      ? latestReachabilityEvent
        ? `Aetheros recently failed to reach the upstream target. Latest event: ${formatEventSummary(latestReachabilityEvent)}.`
        : 'Aetheros recently failed to reach the upstream target. Check the upstream service, then send another request to confirm recovery.'
      : 'Send any request through Aetheros to confirm the upstream target.';
  const firstRunTrafficTone = upstreamConfirmed
    ? 'success'
    : upstreamReachable === false
      ? 'warning'
      : 'info';
  const firstRunTrafficLabel = upstreamConfirmed
    ? 'Upstream confirmed'
    : upstreamReachable === false
      ? 'Upstream unreachable'
      : recentEventsLoading
        ? 'Loading traffic'
        : 'Waiting for traffic';
  const dashboardMode = latestEvent ? 'with-traffic' : showWelcome ? 'first-run' : 'configured-no-traffic';
  const showingFirstRunLanding = dashboardMode === 'first-run';
  const showingWithTraffic = dashboardMode === 'with-traffic';
  const deliveryHealthLabel = runtime?.deliveryHealth?.overallHealth ?? (pluginQuery.isError ? 'Unavailable' : 'Loading');

  const latestEvidencePanel = recentEventsUnavailable ? (
    <EmptyState
      actions={<Button onClick={() => void recentEventsQuery.refetch()}>Retry loading preview</Button>}
      title="Recent events unavailable"
      message="Aetheros could not load the recent-event buffer. Check the admin API or inspector status, then retry."
      tone="error"
    />
  ) : latestEvent ? (
    <div className="grid gap-4">
      <KeyValueList
        entries={[
          { label: 'Event type', value: latestEvent.eventType },
          { label: 'Channel', value: latestEvent.channel },
          { label: 'Request', value: `${latestEvent.method.toUpperCase()} ${latestEvent.path}` },
          { label: 'Captured', value: formatRelativeTime(latestEvent.capturedAt) },
        ]}
      />
      <ConfigViewer
        title="Raw event"
        meta="JSON"
        value={safeJsonStringify(latestEvent)}
      />
    </div>
  ) : (
    <EmptyState
      title={recentEventsLoading
        ? 'Loading recent events'
        : showingFirstRunLanding
          ? 'Waiting for the first captured event'
          : 'Waiting for live traffic'}
      message={recentEventsLoading
        ? 'Connecting to the recent-event buffer so this panel can show the first captured canonical event.'
        : showingFirstRunLanding
          ? 'Send a request through Aetheros and this panel becomes the first canonical event you can inspect before choosing where logs ship.'
          : 'Send a request through Aetheros and this panel will switch to the latest captured canonical event automatically.'}
      tone={recentEventsLoading ? 'loading' : 'default'}
    />
  );

  const recommendedRouteLabel = setupProgress.recommendation
    ? getOperatorRouteLabel(setupProgress.recommendation.route, 'workflow')
    : null;

  const heroTitle = showingFirstRunLanding
    ? 'Get started'
    : showingWithTraffic
      ? 'Traffic is flowing through Aetheros'
      : 'Shipping is configured — confirm live traffic next';
  const heroSummary = showingFirstRunLanding
    ? 'Aetheros is on local defaults. Confirm the upstream target, then move into Setup when you are ready to choose where logs go.'
    : showingWithTraffic
      ? showWelcome
        ? 'The first captured event is here. Open Setup when you want to choose the delivery path that moves beyond local-only mode.'
        : 'The dashboard keeps one captured event in focus so you can verify what Aetheros is shaping before branching into runtime tools.'
      : 'Remote delivery is configured. Send one request through Aetheros so this page can switch to the live evidence view.';
  const heroStatusLabel = showingFirstRunLanding
    ? 'Local-only defaults'
    : showingWithTraffic
      ? showWelcome
        ? 'First evidence captured'
        : `${formatNumber(remoteDestinations)} destination${remoteDestinations === 1 ? '' : 's'}`
      : remoteDestinations > 0
        ? 'Ready for live verification'
        : 'Waiting for remote delivery';
  const primaryActionLabel = showingFirstRunLanding || (showingWithTraffic && showWelcome)
    ? 'Open Setup'
    : `Open ${getOperatorRouteLabel('/events')}`;
  const primaryActionTo = showingFirstRunLanding || (showingWithTraffic && showWelcome) ? '/setup' : '/events';

  const noTrafficFacts = showingFirstRunLanding
    ? [
      { label: 'Upstream target', value: proxyTarget ?? 'Not set' },
      { label: 'Mode', value: 'Local-only defaults' },
    ]
    : [
      { label: 'Upstream target', value: proxyTarget ?? 'Not set' },
      { label: 'Destinations', value: formatNumber(remoteDestinations) },
    ];

  const dismissWelcome = (): void => {
    try {
      window.localStorage.setItem(welcomeDismissalKey, 'dismissed');
    } catch {
      // Ignore storage failures.
    }
    setDismissedWelcomeKey(welcomeDismissalKey);
  };

  // ── Supporting context Sheet ──────────────────────────────────────────────
  const supportingContextSheet = (
    <Sheet>
      <SheetTrigger asChild>
        <Button tone="ghost" aria-label="Open supporting context">
          Context
        </Button>
      </SheetTrigger>
      <SheetContent
        side="right"
        className="w-[min(420px,calc(100vw-2rem))] overflow-hidden p-0 flex flex-col"
        aria-label="Supporting operator context"
      >
        <SheetHeader className="shrink-0 border-b border-[var(--border-subtle)] px-5 py-4">
          <SheetTitle>Supporting context</SheetTitle>
        </SheetHeader>

        <div className={SHEET_BODY_CLASS}>
          <section className={SHEET_SECTION_CLASS}>
            <p className="m-0 text-xs font-medium text-[var(--text-muted)]">Quick paths</p>
            <div className={QUICK_LINK_GRID_CLASS}>
              {DASHBOARD_QUICK_PATHS.map((link) => (
                <Link key={link.to} className={PANEL_LINK_CLASS} to={link.to}>
                  {link.label}
                </Link>
              ))}
            </div>
          </section>

          <section className={SHEET_SECTION_CLASS}>
            <p className="m-0 text-xs font-medium text-[var(--text-muted)]">Channel posture</p>
            {!runtime?.channels ? (
              <p className="m-0 text-sm text-[var(--text-muted)] leading-snug">
                {pluginQuery.isError
                  ? 'Aetheros could not load default and audit channel posture. Retry after the admin API reconnects.'
                  : 'Loading default and audit channel runtime.'}
              </p>
            ) : (
              <div className={LIST_STACK_CLASS}>
                {(['default', 'audit'] as const).map((channelName) => {
                  const channel = runtime.channels[channelName];
                  const channelConfigSummary = getChannelConfigSummary(channelName, config);
                  if (!channel) {
                    return null;
                  }
                  return (
                    <div key={channelName} className={LIST_ROW_CLASS}>
                      <div>
                        <strong className="text-[0.88rem]">{channelName === 'default' ? 'Default channel' : 'Audit channel'}</strong>
                        <p className="m-0 text-sm text-[var(--text-muted)] leading-snug">
                          {channelConfigSummary.preset} preset · {channelConfigSummary.schemaProfile} schema · {channelConfigSummary.level} level
                        </p>
                      </div>
                      <div className={LIST_ROW_TAGS_CLASS}>
                        <Badge tone="info">{channel.local.enabled ? channel.local.mode : 'local disabled'}</Badge>
                        <HealthBadge value={channel.remote.summary.overallHealth} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <section className={SHEET_SECTION_CLASS}>
            <p className="m-0 text-xs font-medium text-[var(--text-muted)]">Capability catalog</p>
            {!capabilitiesQuery.data ? (
              <p className="m-0 text-sm text-[var(--text-muted)] leading-snug">
                {capabilitiesQuery.isError
                  ? 'Aetheros could not load the capability catalog. Inline help links will return when the admin API responds again.'
                  : 'Pulling the current guided workflows and help content from the admin API.'}
              </p>
            ) : (
              <div className={LIST_STACK_CLASS}>
                <p className="m-0 text-sm text-[var(--text-muted)] leading-snug">
                  {formatNumber(capabilityCategories.length)} categories · {formatNumber(totalCapabilities)} capabilities
                </p>
                {capabilityHighlights.map((category) => (
                  <div key={category.id} className={LIST_ROW_CLASS}>
                    <div>
                      <strong className="text-[0.88rem]">{category.name}</strong>
                      <p className="m-0 text-sm text-[var(--text-muted)] leading-snug">{category.description}</p>
                    </div>
                    <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                  </div>
                ))}
                <Link className={PANEL_LINK_CLASS} to="/capabilities">
                  Open full catalog
                </Link>
              </div>
            )}
          </section>

          {showWelcome ? (
            <section className={SHEET_SECTION_CLASS}>
              <p className="m-0 text-xs font-medium text-[var(--text-muted)]">Partner presets</p>
              <div className={WELCOME_PATH_GRID_CLASS}>
                {FIRST_RUN_PATHS.map((path) => (
                  <Link
                    key={path.id}
                    className={WELCOME_PATH_CARD_CLASS}
                    to={{ pathname: '/setup', search: `?welcome=${path.id}` }}
                  >
                    <strong className="text-[0.88rem]">{path.label}</strong>
                    <p className="text-[0.8rem] text-[var(--text-muted)] leading-snug">{path.summary}</p>
                  </Link>
                ))}
              </div>
            </section>
          ) : null}

          {showingWithTraffic && recentTransitions.length > 0 ? (
            <section className={SHEET_SECTION_CLASS}>
              <p className="m-0 text-xs font-medium text-[var(--text-muted)]">Recent delivery movement</p>
              <div className={LIST_STACK_CLASS}>
                {recentTransitions.map((transition) => (
                  <div key={`${transition.timestamp}-${transition.destinationId}-${transition.to}`} className={LIST_ROW_CLASS}>
                    <div>
                      <strong className="text-[0.88rem]">{transition.destinationId}</strong>
                      <p className="m-0 text-sm text-[var(--text-muted)] leading-snug">
                        {transition.channel} / {transition.transport} · {formatRelativeTime(transition.timestamp)}
                      </p>
                    </div>
                    <div className={LIST_ROW_TAGS_CLASS}>
                      <Badge tone="default">{transition.from}</Badge>
                      <Badge tone={transition.to === 'healthy' ? 'success' : transition.to === 'degraded' ? 'warning' : 'danger'}>
                        {transition.to}
                      </Badge>
                    </div>
                  </div>
                ))}
              </div>
            </section>
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );

  // ── Progress percent for next step ───────────────────────────────────────
  const pct = setupProgress.percentComplete ?? 0;

  return (
    <OverviewPageTemplate
      header={(
        <PageHeader
          title="Overview"
          subtitle="Monitor runtime health and verify live traffic."
          helpId="guided-setup"
        />
      )}
      notices={healthQuery.isError
        ? <Notice tone="danger">The admin API health request failed. Some data on this page may be stale.</Notice>
        : undefined}
      workspace={(
        <div className={PAGE_FLOW_CLASS}>

          {/* ── Primary section: flat, no outer card ──────────────────── */}
          <section className={PRIMARY_SECTION_CLASS}>
            {showingWithTraffic ? (
              // With-traffic: single-column — title, meta, evidence inset
              <div className="grid gap-4">
                <div className={SECTION_HEAD_CLASS}>
                  <div className="grid gap-1">
                    <h2 className={HERO_TITLE_CLASS}>{heroTitle}</h2>
                    <div className={META_ROW_CLASS}>
                      <Badge tone={showWelcome ? 'success' : 'info'}>
                        {showWelcome ? 'First evidence captured' : 'Live evidence'}
                      </Badge>
                      <span className={META_DOT_CLASS}>·</span>
                      <span>{heroStatusLabel}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <ButtonLink to={primaryActionTo} tone="primary">
                      {primaryActionLabel}
                    </ButtonLink>
                    {supportingContextSheet}
                  </div>
                </div>

                <p className="m-0 text-[0.85rem] text-[var(--text-muted)] leading-relaxed max-w-2xl">
                  {heroSummary}
                </p>

                {/* Evidence inset — subtle bg, no border */}
                <section className={EVIDENCE_INSET_CLASS} aria-labelledby="dashboard-latest-evidence-title">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="grid gap-0.5">
                      <h3 id="dashboard-latest-evidence-title" className={cn('m-0', SECTION_LABEL_CLASS)}>
                        Latest event
                      </h3>
                      <p className="m-0 text-[0.8rem] text-[var(--text-muted)] leading-snug">
                        {recentEventsUnavailable
                          ? 'Recent event preview unavailable'
                          : `${formatRelativeTime(latestEvent.capturedAt)} · ${latestTrafficSummary}`}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {runtime?.deliveryHealth
                        ? <HealthBadge value={runtime.deliveryHealth.overallHealth} />
                        : <span className="text-[0.82rem] text-[var(--text-muted)]">{deliveryHealthLabel}</span>}
                      {runtime?.inspector
                        ? <span className="text-[0.8rem] text-[var(--text-muted)]">{formatNumber(runtime.inspector.currentCount)} buffered</span>
                        : null}
                    </div>
                  </div>
                  {latestEvidencePanel}
                </section>
              </div>
            ) : (
              // No-traffic: split — copy left, evidence inset right
              <div className={SPLIT_CLASS}>
                <div className={COPY_COL_CLASS}>
                  <div className={SECTION_HEAD_CLASS}>
                    <div className="grid gap-1">
                      <h2 className={HERO_TITLE_CLASS}>{heroTitle}</h2>
                      <div className={META_ROW_CLASS}>
                        <Badge tone={firstRunTrafficTone}>
                          {showingFirstRunLanding ? firstRunTrafficLabel : deliveryHealthLabel}
                        </Badge>
                        <span className={META_DOT_CLASS}>·</span>
                        <span>{heroStatusLabel}</span>
                      </div>
                    </div>
                    {showingFirstRunLanding ? (
                      <Button aria-label="Dismiss welcome" tone="ghost" onClick={dismissWelcome}>
                        Dismiss
                      </Button>
                    ) : null}
                  </div>

                  <p className="m-0 text-[0.88rem] text-[var(--text-muted)] leading-relaxed">
                    {heroSummary}
                  </p>

                  {/* Compact stat rows */}
                  <dl className={STAT_ROW_CLASS}>
                    {noTrafficFacts.map((fact) => (
                      <Fragment key={fact.label}>
                        <dt className={STAT_LABEL_CLASS}>{fact.label}</dt>
                        <dd className={STAT_VALUE_CLASS}>{fact.value}</dd>
                      </Fragment>
                    ))}
                  </dl>

                  <p className="m-0 text-[0.82rem] text-[var(--text-muted)] leading-relaxed">
                    {reachabilitySummary}
                  </p>

                  <div className="flex items-center gap-2 flex-wrap">
                    <ButtonLink to={primaryActionTo} tone="primary">
                      {primaryActionLabel}
                    </ButtonLink>
                    {supportingContextSheet}
                  </div>
                </div>

                {/* Evidence inset — right column */}
                <section className={EVIDENCE_INSET_CLASS} aria-labelledby="dashboard-first-log-title">
                  <div className="grid gap-0.5">
                    <h3 id="dashboard-first-log-title" className={cn('m-0', SECTION_LABEL_CLASS)}>
                      Live preview
                    </h3>
                    <p className="m-0 text-[0.8rem] text-[var(--text-muted)] leading-snug">
                      {recentEventsUnavailable
                        ? 'Preview unavailable'
                        : recentEventsLoading
                          ? 'Connecting to event buffer'
                          : 'Waiting for first event'}
                    </p>
                  </div>
                  {latestEvidencePanel}
                </section>
              </div>
            )}
          </section>

          {/* ── Next step: flat section, separated by border-t ─────────── */}
          {showingWithTraffic && showWelcome ? (
            <section className={NEXT_STEP_SECTION_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="grid gap-1">
                  <p className={NEXT_STEP_LABEL_CLASS}>Next move</p>
                  <p className={NEXT_STEP_TITLE_CLASS}>First evidence captured — choose where logs ship next.</p>
                  <p className="m-0 text-[0.82rem] text-[var(--text-muted)] leading-snug mt-0.5">
                    Open Setup to move beyond local-only defaults.
                  </p>
                </div>
                <ButtonLink to="/setup" tone="primary">Open Setup</ButtonLink>
              </div>
            </section>
          ) : setupGuidanceLoading ? (
            <section className={NEXT_STEP_SECTION_CLASS}>
              <EmptyState
                title="Loading setup guidance"
                message="Pulling the current config, rules, and capability catalog to calculate the next recommended step."
                tone="loading"
              />
            </section>
          ) : setupGuidanceUnavailable.length > 0 ? (
            <section className={NEXT_STEP_SECTION_CLASS}>
              <p className={NEXT_STEP_LABEL_CLASS}>Next step</p>
              <p className={NEXT_STEP_TITLE_CLASS}>Setup guidance temporarily unavailable</p>
              <Notice tone="warning">
                Aetheros could not load {setupGuidanceUnavailable.join(', ')}. Setup guidance will return once the admin API responds again.
              </Notice>
            </section>
          ) : setupProgress.recommendation ? (
            <section className={NEXT_STEP_SECTION_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="grid gap-1.5">
                  <p className={NEXT_STEP_LABEL_CLASS}>Next step</p>
                  <p className={NEXT_STEP_TITLE_CLASS}>{setupProgress.recommendation.title}</p>
                  <p className="m-0 text-[0.82rem] text-[var(--text-muted)] leading-snug">
                    {setupProgress.recommendation.summary}
                  </p>
                  <div className={PROGRESS_ROW_CLASS}>
                    <div className={PROGRESS_BAR_CLASS}>
                      <div
                        className={PROGRESS_FILL_CLASS}
                        style={{ width: `${pct}%` }}
                        role="progressbar"
                        aria-valuenow={pct}
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-label={`${pct}% complete`}
                      />
                    </div>
                    <span className="text-[0.75rem] text-[var(--text-muted)] tabular-nums">{pct}%</span>
                  </div>
                </div>
                <ButtonLink to={setupProgress.recommendation.route} tone="primary">
                  {`Open ${recommendedRouteLabel ?? 'workflow'}`}
                </ButtonLink>
              </div>
            </section>
          ) : (
            <section className={NEXT_STEP_SECTION_CLASS}>
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="grid gap-1">
                  <p className={NEXT_STEP_LABEL_CLASS}>Next step</p>
                  <p className={NEXT_STEP_TITLE_CLASS}>Core onboarding complete</p>
                  <p className="m-0 text-[0.82rem] text-[var(--text-muted)] leading-snug">
                    Use runtime pages to keep tuning delivery, privacy, and rule behavior.
                  </p>
                </div>
                <ButtonLink to="/delivery" tone="primary">Open Delivery</ButtonLink>
              </div>
            </section>
          )}

          {/* ── Status strip: compact inline row, no MetricGrid cards ── */}
          <div className={STATUS_STRIP_CLASS}>
            <StatusItem
              label="Admin API"
              value={adminApiStatus}
              detail={healthQuery.data
                ? `${healthQuery.data.plugins} plugin(s), up ${formatUptimeMs(healthQuery.data.uptime)}`
                : healthQuery.isError
                  ? 'Check the admin API connection and retry.'
                  : 'Connecting'}
              tone={healthQuery.data?.status === 'ok' ? 'success' : 'default'}
            />
            <StatusItem
              label="Logging plugin"
              value={loggingPluginStatus}
              detail={pluginQuery.data?.version
                ? `v${pluginQuery.data.version}`
                : pluginQuery.isError
                  ? 'Runtime detail unavailable.'
                  : 'Waiting for plugin detail'}
              tone={pluginQuery.data?.enabled ? 'success' : pluginQuery.isError ? 'warning' : 'default'}
            />
            <StatusItem
              label="Rules"
              value={rulesMetricValue}
              detail={rulesMetricDetail}
            />
            <StatusItem
              label="Event buffer"
              value={inspectorMetricValue}
              detail={inspectorMetricDetail}
            />
            <StatusItem
              label="Alerts"
              value={alertsMetricValue}
              detail={alertsMetricDetail}
              tone={alertsSummary?.status === 'critical'
                ? 'error'
                : alertsSummary?.status === 'warning'
                  ? 'warning'
                  : alertsQuery.isError
                    ? 'warning'
                    : 'default'}
            />
          </div>

        </div>
      )}
    />
  );
}
