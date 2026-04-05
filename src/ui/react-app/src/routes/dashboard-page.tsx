import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CapturedEvent, LoggingConfig } from '../../../../shared/api-types.js';
import {
  Badge,
  Button,
  ButtonLink,
  CodeBlock,
  DisclosureSection,
  EmptyState,
  HealthBadge,
  KeyValueList,
  MetricCard,
  MetricGrid,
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
import { formatNumber, formatRelativeTime, formatUptimeMs, safeJsonStringify } from '../lib/format.js';
import { buildSetupProgress } from '../lib/setup-progress.js';
import {
  BUTTON_ROW_CLASS,
  EYEBROW_CLASS,
  MUTED_COPY_CLASS,
  PANEL_LINK_CLASS,
  RUNTIME_CODE_BLOCK_CLASS,
  SECTION_TITLE_CLASS,
  STRIP_METRIC_GRID_CLASS,
} from '../lib/ui-classnames.js';
import { getOperatorRouteLabel } from '../navigation-model.js';

const FIRST_RUN_WELCOME_STORAGE_PREFIX = 'plugcore:first-run-welcome';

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
    summary: 'Start with the Loki partner profile and push endpoint PlugCore already knows how to shape.',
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
const DASHBOARD_LAYOUT_CLASS =
  'grid items-start gap-6 min-[1101px]:gap-8 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(16rem,var(--support-rail-max))]';
const HERO_SURFACE_CLASS =
  'grid gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)]/70 bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.96)_0%,hsl(214_45%_99%_/_0.76)_100%)] px-[var(--route-content-inline)] py-5 shadow-none min-[721px]:gap-5 min-[721px]:py-6';
const HERO_SPLIT_CLASS =
  'grid items-start gap-6 min-[1101px]:grid-cols-[minmax(0,1.2fr)_minmax(300px,0.9fr)]';
const HERO_COPY_CLASS = 'grid gap-4';
const HERO_RAIL_CLASS = 'grid content-start gap-3 min-[721px]:gap-4';
const HERO_HEADER_CLASS =
  'flex flex-col gap-4 min-[721px]:flex-row min-[721px]:items-start min-[721px]:justify-between';
const SECTION_COPY_CLASS = 'grid min-w-0 gap-2';
const STATUS_CLUSTER_CLASS = 'grid shrink-0 gap-2 text-left min-[721px]:justify-items-end min-[721px]:text-right';
const STAGE_META_CLASS =
  'm-0 text-[var(--text-muted)] text-[var(--type-secondary-label)] font-semibold leading-[1.5] tracking-[0.04em]';
const SECTION_STACK_CLASS = 'grid gap-4';
const RAIL_SECTION_CLASS =
  'grid gap-4 rounded-[var(--radius-md)] border border-[var(--border-subtle)]/70 bg-[hsl(0_0%_100%_/_0.56)] px-4 py-4 shadow-none';
const RAIL_DISCLOSURE_STACK_CLASS = 'grid gap-4';
const QUICK_LINK_GRID_CLASS = 'grid gap-3';
const LIST_STACK_CLASS = 'grid gap-2';
const LIST_ROW_CLASS =
  'flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] py-4 last:border-b-0';
const LIST_ROW_TAGS_CLASS = 'flex flex-wrap items-center gap-2';
const WELCOME_PATH_GRID_CLASS = 'grid gap-3';
const WELCOME_PATH_CARD_CLASS =
  'grid gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 py-4 text-inherit no-underline transition-colors hover:border-[var(--border)] hover:text-[var(--accent-deep)]';
const EVIDENCE_PANEL_CLASS =
  'grid gap-4 rounded-[var(--radius-lg)] border border-[var(--border-subtle)]/70 bg-[hsl(0_0%_100%_/_0.82)] px-4 py-4 shadow-none min-[721px]:px-5 min-[721px]:py-5';
function countDestinations(runtime: NonNullable<ReturnType<typeof useLoggingPluginQuery>['data']>['runtime'] | undefined): number {
  if (!runtime?.channels) {
    return 0;
  }

  return (['default', 'audit'] as const).reduce((total, channelName) => {
    const channel = runtime.channels[channelName];
    return total
      + (channel?.remote?.http?.destinations?.length ?? 0)
      + (channel?.remote?.otlp?.destinations?.length ?? 0)
      + (channel?.remote?.sinks?.reduce((count, sink) => count + (sink.destinations?.length ?? 0), 0) ?? 0);
  }, 0);
}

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
  const status = typeof event.statusCode === 'number' ? ` -> ${event.statusCode}` : '';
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

export function DashboardPage(): JSX.Element {
  const healthQuery = useHealthQuery();
  const configQuery = useConfigQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const capabilitiesQuery = useCapabilitiesQuery();
  const metricsQuery = useMetricsQuery();
  const alertsQuery = useAlertsQuery();
  const recentEventsQuery = useQuery(recentEventsQueryOptions());
  const [welcomeDismissed, setWelcomeDismissed] = useState(false);
  const [dismissalLoaded, setDismissalLoaded] = useState(false);

  const config = pluginQuery.data?.config;
  const runtime = pluginQuery.data?.runtime;
  const alertsSummary = alertsQuery.data?.summary;
  const remoteDestinations = countDestinations(runtime);
  const recentEvents = recentEventsQuery.data?.events ?? [];
  const latestEvent = recentEvents[0];
  const latestReachabilityEvent = useMemo(() => getLatestReachabilityEvent(recentEvents), [recentEvents]);
  const configSnapshot = useMemo(() => asConfigSnapshot(configQuery.data), [configQuery.data]);
  const proxyTarget = configSnapshot?.proxy.target;
  const setupProgress = buildSetupProgress({
    config: configSnapshot,
    rules: rulesQuery.data,
    capabilities: capabilitiesQuery.data,
  });
  const capabilityHighlights = capabilitiesQuery.data?.categories.slice(0, 3) ?? [];
  const totalCapabilities = countCapabilities(capabilitiesQuery.data?.categories);
  const recentTransitions = metricsQuery.data?.recentTransitions.slice(-6).reverse() ?? [];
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

  useEffect(() => {
    if (!welcomeEligible) {
      setWelcomeDismissed(false);
      setDismissalLoaded(true);
      return;
    }

    try {
      setWelcomeDismissed(window.localStorage.getItem(buildDismissalStorageKey(proxyTarget)) === 'dismissed');
    } catch {
      setWelcomeDismissed(false);
    }
    setDismissalLoaded(true);
  }, [proxyTarget, welcomeEligible]);

  const showWelcome = welcomeEligible && dismissalLoaded && !welcomeDismissed;
  const latestTrafficSummary = formatEventSummary(latestEvent);
  const adminApiStatus = healthQuery.data?.status ?? (healthQuery.isError ? 'Unavailable' : 'Loading');
  const upstreamConfirmed = latestReachabilityEvent?.eventType === 'http.response';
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
  const deliveryHealthDetail = runtime?.deliveryHealth
    ? `${formatNumber(remoteDestinations)} remote destinations`
    : pluginQuery.isError
      ? 'Remote delivery status unavailable while runtime data reloads.'
      : 'Loading delivery health';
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
  const reachabilitySummary = recentEventsUnavailable
    ? 'PlugCore could not load the recent-event preview. Check the admin API and retry.'
    : upstreamConfirmed
    ? `Confirmed through live traffic: ${formatEventSummary(latestReachabilityEvent)}.`
    : latestReachabilityEvent?.eventType === 'http.error'
      ? `PlugCore captured traffic, but the upstream target has not returned a successful response yet. Latest event: ${formatEventSummary(latestReachabilityEvent)}.`
      : proxyTarget
        ? 'Send any request through PlugCore to confirm the upstream target.'
        : 'Send any request through PlugCore to confirm the upstream target.';
  const firstRunTrafficTone = upstreamConfirmed
    ? 'success'
    : recentEventsUnavailable || latestReachabilityEvent?.eventType === 'http.error'
      ? 'warning'
      : 'info';
  const firstRunTrafficLabel = upstreamConfirmed
    ? 'Upstream confirmed'
    : recentEventsUnavailable
      ? 'Preview unavailable'
      : latestReachabilityEvent?.eventType === 'http.error'
        ? 'Traffic waiting'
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
      message="PlugCore could not load the recent-event buffer. Check the admin API or inspector status, then retry."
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
      <DisclosureSection
        title="Raw canonical event"
        summary="Keep the JSON payload as supporting evidence after you confirm the event type, channel, and request facts above."
        defaultOpen={false}
        openLabel="Show event JSON"
        closeLabel="Hide event JSON"
      >
        <CodeBlock
          className={`${RUNTIME_CODE_BLOCK_CLASS} max-h-[24rem]`}
          language="json"
          value={safeJsonStringify(latestEvent)}
        />
      </DisclosureSection>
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
          ? 'Send a request through PlugCore and this panel becomes the first canonical event you can inspect before choosing where logs ship.'
          : 'Send a request through PlugCore and this panel will switch to the latest captured canonical event automatically.'}
      tone={recentEventsLoading ? 'loading' : 'default'}
    />
  );
  const recommendedRouteLabel = setupProgress.recommendation
    ? getOperatorRouteLabel(setupProgress.recommendation.route, 'workflow')
    : null;
  const heroEyebrow = showingFirstRunLanding
    ? 'First Run'
    : showingWithTraffic
      ? 'Live evidence'
      : 'Configured';
  const heroTitle = showingFirstRunLanding
    ? 'Get Started'
    : showingWithTraffic
      ? 'Traffic is flowing through PlugCore'
      : 'Shipping is configured. Confirm live traffic next';
  const heroSummary = showingFirstRunLanding
    ? 'PlugCore is still on the zero-config local defaults. Confirm the upstream target once, then move into Setup when you are ready to choose where logs go.'
    : showingWithTraffic
      ? showWelcome
        ? 'The first captured event is here. Keep this proof surface in focus, then open Setup when you want to pick the delivery path that leaves local-only mode behind.'
        : 'The dashboard now keeps one captured event in focus so you can verify exactly what PlugCore is shaping before you branch into deeper runtime tools.'
      : 'Remote delivery is configured. Send one request through PlugCore so this page can switch from waiting state into the same fact-first evidence view.';
  const heroMeta = showingFirstRunLanding
    ? 'Local-only defaults active'
    : showingWithTraffic
      ? showWelcome
        ? 'First evidence captured. Delivery is still local-only.'
        : `${formatNumber(remoteDestinations)} destination${remoteDestinations === 1 ? '' : 's'} ready for live verification`
      : remoteDestinations > 0
        ? 'Remote delivery is ready for live verification'
        : 'Waiting for remote delivery configuration';
  const primaryActionLabel = showingFirstRunLanding || (showingWithTraffic && showWelcome)
    ? 'Open Setup'
    : `Open ${getOperatorRouteLabel('/events')}`;
  const primaryActionTo = showingFirstRunLanding || (showingWithTraffic && showWelcome) ? '/setup' : '/events';
  const noTrafficFacts = showingFirstRunLanding
    ? [
      { label: 'Upstream target', value: proxyTarget ?? 'Waiting for proxy target' },
      { label: 'Current mode', value: 'Local-only defaults' },
    ]
    : [
      { label: 'Upstream target', value: proxyTarget ?? 'Waiting for proxy target' },
      { label: 'Destinations', value: formatNumber(remoteDestinations) },
    ];

  const dismissWelcome = (): void => {
    try {
      window.localStorage.setItem(buildDismissalStorageKey(proxyTarget), 'dismissed');
    } catch {
      // Ignore storage failures so the UI can continue even in restricted environments.
    }

    setWelcomeDismissed(true);
  };

  const nextStepPanel = setupGuidanceLoading ? (
    <section className={RAIL_SECTION_CLASS}>
      <EmptyState
        title="Loading setup guidance"
        message="Pulling the current config, rules, and capability catalog to calculate the next recommended step."
        tone="loading"
      />
    </section>
  ) : setupGuidanceUnavailable.length > 0 ? (
    <section className={RAIL_SECTION_CLASS}>
      <div className={SECTION_COPY_CLASS}>
        <p className={EYEBROW_CLASS}>Next recommended workflow</p>
        <h3 className={SECTION_TITLE_CLASS}>Setup guidance is temporarily unavailable</h3>
      </div>
      <Notice tone="warning">
        PlugCore could not load {setupGuidanceUnavailable.join(', ')}. Setup guidance will return once the admin API responds again.
      </Notice>
    </section>
  ) : setupProgress.recommendation ? (
    <section className={RAIL_SECTION_CLASS}>
      <div className={HERO_HEADER_CLASS}>
        <div className={SECTION_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Next recommended workflow</p>
          <h3 className={SECTION_TITLE_CLASS}>{setupProgress.recommendation.title}</h3>
          <p className={MUTED_COPY_CLASS}>{setupProgress.recommendation.message}</p>
        </div>
        <Badge tone="info">{setupProgress.percentComplete}% complete</Badge>
      </div>
      <p className={MUTED_COPY_CLASS}>{setupProgress.recommendation.summary}</p>
      <div className={BUTTON_ROW_CLASS}>
        <ButtonLink to={setupProgress.recommendation.route} tone="primary">
          {`Open ${recommendedRouteLabel ?? 'workflow'}`}
        </ButtonLink>
      </div>
    </section>
  ) : (
    <section className={RAIL_SECTION_CLASS}>
      <div className={SECTION_COPY_CLASS}>
        <p className={EYEBROW_CLASS}>Next recommended workflow</p>
        <h3 className={SECTION_TITLE_CLASS}>Core onboarding is complete</h3>
        <p className={MUTED_COPY_CLASS}>
          Use PlugCore&apos;s runtime pages to keep tuning delivery, privacy, and rule-driven behavior now that the baseline setup is in place.
        </p>
      </div>
      <div className={BUTTON_ROW_CLASS}>
        <ButtonLink to="/delivery" tone="primary">
          Open Delivery
        </ButtonLink>
      </div>
    </section>
  );
  const supportRailLeadPanel = showingWithTraffic && showWelcome ? (
    <section className={RAIL_SECTION_CLASS}>
      <div className={SECTION_COPY_CLASS}>
        <p className={EYEBROW_CLASS}>Next move</p>
        <h3 className={SECTION_TITLE_CLASS}>You have first evidence. Choose where logs ship next.</h3>
        <p className={MUTED_COPY_CLASS}>
          Setup is the next step now that PlugCore has captured live traffic. Use it to move beyond local-only defaults without losing this proof surface.
        </p>
      </div>
      <div className={BUTTON_ROW_CLASS}>
        <ButtonLink to="/setup" tone="primary">
          Open Setup
        </ButtonLink>
      </div>
    </section>
  ) : showingWithTraffic ? (
    nextStepPanel
  ) : (
    <section className={RAIL_SECTION_CLASS}>
      <div className={SECTION_COPY_CLASS}>
        <p className={EYEBROW_CLASS}>Secondary context</p>
        <h3 className={SECTION_TITLE_CLASS}>Keep supporting tools parked until the story changes.</h3>
        <p className={MUTED_COPY_CLASS}>
          Quick paths, channel posture, and the catalog stay behind disclosures so the dashboard can keep one clear next move in focus.
        </p>
      </div>
    </section>
  );
  const dashboardSupportRail = (
    <aside className={HERO_RAIL_CLASS}>
      {supportRailLeadPanel}

      <section className={RAIL_SECTION_CLASS}>
        <div className={SECTION_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Supporting disclosures</p>
          <h3 className={SECTION_TITLE_CLASS}>Keep the surrounding operator context within reach.</h3>
          <p className={MUTED_COPY_CLASS}>
            Quick paths, live channel posture, and catalog context stay available without competing with the dashboard&apos;s main proof surface.
          </p>
        </div>

        <div className={RAIL_DISCLOSURE_STACK_CLASS}>
          <DisclosureSection
            title="Quick paths"
            summary="Jump straight into another operator workflow without promoting shortcuts over the main dashboard story."
            openLabel="Show quick paths"
            closeLabel="Hide quick paths"
          >
            <div className={QUICK_LINK_GRID_CLASS}>
              {DASHBOARD_QUICK_PATHS.map((link) => (
                <Link key={link.to} className={PANEL_LINK_CLASS} to={link.to}>
                  {link.label}
                </Link>
              ))}
            </div>
          </DisclosureSection>

          <DisclosureSection
            title="Channel posture"
            summary="Default and audit runtime policy stay available as a secondary check instead of competing for primary attention."
            openLabel="Show channel posture"
            closeLabel="Hide channel posture"
          >
            {!runtime?.channels ? (
              <p className={MUTED_COPY_CLASS}>
                {pluginQuery.isError
                  ? 'PlugCore could not load default and audit channel posture. Retry after the admin API reconnects.'
                  : 'Loading default and audit channel runtime.'}
              </p>
            ) : (
              <div className={LIST_STACK_CLASS}>
                {(['default', 'audit'] as const).map((channelName) => {
                  const channel = runtime.channels[channelName];
                  if (!channel) {
                    return null;
                  }
                  return (
                    <div key={channelName} className={LIST_ROW_CLASS}>
                      <div>
                        <strong>{channelName === 'default' ? 'Default channel' : 'Audit channel'}</strong>
                        <p className={MUTED_COPY_CLASS}>
                          {channel.preset} preset · {channel.schemaProfile} schema · {channel.level} level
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
          </DisclosureSection>

          <DisclosureSection
            title="Capability catalog"
            summary="Keep the catalog one disclosure away so it helps when needed without taking over the route."
            openLabel="Show catalog context"
            closeLabel="Hide catalog context"
          >
            {!capabilitiesQuery.data ? (
              <p className={MUTED_COPY_CLASS}>
                {capabilitiesQuery.isError
                  ? 'PlugCore could not load the capability catalog. Inline help links will return when the admin API responds again.'
                  : 'Pulling the current guided workflows and help content from the admin API.'}
              </p>
            ) : (
              <div className={LIST_STACK_CLASS}>
                <p className={MUTED_COPY_CLASS}>
                  {formatNumber(capabilitiesQuery.data.categories.length)} categories · {formatNumber(totalCapabilities)} capabilities
                </p>
                {capabilityHighlights.map((category) => (
                  <div key={category.id} className={LIST_ROW_CLASS}>
                    <div>
                      <strong>{category.name}</strong>
                      <p className={MUTED_COPY_CLASS}>{category.description}</p>
                    </div>
                    <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                  </div>
                ))}
                <Link className={PANEL_LINK_CLASS} to="/capabilities">
                  Open full catalog
                </Link>
              </div>
            )}
          </DisclosureSection>

          {showWelcome ? (
            <DisclosureSection
              title="Partner presets"
              summary="Keep prefilled Setup entry points nearby without letting them compete with the one dominant next step."
              openLabel="Show partner presets"
              closeLabel="Hide partner presets"
            >
              <div className={WELCOME_PATH_GRID_CLASS}>
                {FIRST_RUN_PATHS.map((path) => (
                  <Link
                    key={path.id}
                    className={WELCOME_PATH_CARD_CLASS}
                    to={{ pathname: '/setup', search: `?welcome=${path.id}` }}
                  >
                    <strong>{path.label}</strong>
                    <p>{path.summary}</p>
                  </Link>
                ))}
              </div>
            </DisclosureSection>
          ) : null}

          {showingWithTraffic && recentTransitions.length > 0 ? (
            <DisclosureSection
              title="Recent delivery movement"
              summary="Health transitions stay available as supporting context once the main evidence block has already answered the first question."
              openLabel="Show recent delivery movement"
              closeLabel="Hide recent delivery movement"
            >
              <div className={LIST_STACK_CLASS}>
                {recentTransitions.map((transition) => (
                  <div key={`${transition.timestamp}-${transition.destinationId}-${transition.to}`} className={LIST_ROW_CLASS}>
                    <div>
                      <strong>{transition.destinationId}</strong>
                      <p className={MUTED_COPY_CLASS}>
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
            </DisclosureSection>
          ) : null}
        </div>
      </section>
    </aside>
  );

  return (
    <OverviewPageTemplate
      header={(
        <PageHeader
          eyebrow="Start Here"
          title="Dashboard"
          subtitle="Check live posture, confirm first evidence, and move to the next operator workflow."
          helpId="guided-setup"
        />
      )}
      notices={healthQuery.isError ? <Notice tone="danger">The admin API health request failed. Some data on this page may be stale.</Notice> : undefined}
      workspace={(
        <div className={DASHBOARD_LAYOUT_CLASS}>
          <section className={HERO_SURFACE_CLASS}>
            {showingWithTraffic ? (
              <div className={SECTION_STACK_CLASS}>
                <div className={HERO_HEADER_CLASS}>
                  <div className={SECTION_COPY_CLASS}>
                    <p className={EYEBROW_CLASS}>{heroEyebrow}</p>
                    <h2 className={SECTION_TITLE_CLASS}>{heroTitle}</h2>
                    <p className={MUTED_COPY_CLASS}>{heroSummary}</p>
                  </div>
                  <div className={STATUS_CLUSTER_CLASS}>
                    <Badge tone={showWelcome ? 'success' : 'info'}>
                      {showWelcome ? 'First evidence captured' : 'Live evidence'}
                    </Badge>
                    <p className={STAGE_META_CLASS}>{heroMeta}</p>
                    <div className={BUTTON_ROW_CLASS}>
                      <ButtonLink to={primaryActionTo} tone="primary">
                        {primaryActionLabel}
                      </ButtonLink>
                    </div>
                  </div>
                </div>

                <section className={EVIDENCE_PANEL_CLASS} aria-labelledby="dashboard-latest-evidence-title">
                  <div className={HERO_HEADER_CLASS}>
                    <div className={SECTION_COPY_CLASS}>
                      <p className={EYEBROW_CLASS}>Evidence</p>
                      <h3 id="dashboard-latest-evidence-title">Latest captured event</h3>
                      <p className={MUTED_COPY_CLASS}>
                        {recentEventsUnavailable
                          ? 'Recent event preview unavailable'
                          : `${formatRelativeTime(latestEvent.capturedAt)} · ${latestTrafficSummary}`}
                      </p>
                    </div>
                    <div className={STATUS_CLUSTER_CLASS}>
                      {runtime?.deliveryHealth ? <HealthBadge value={runtime.deliveryHealth.overallHealth} /> : <span>{deliveryHealthLabel}</span>}
                      <p className={STAGE_META_CLASS}>
                        {runtime?.inspector
                          ? `${formatNumber(runtime.inspector.currentCount)} buffered event${runtime.inspector.currentCount === 1 ? '' : 's'}`
                          : deliveryHealthDetail}
                      </p>
                    </div>
                  </div>

                  {latestEvidencePanel}
                </section>
              </div>
            ) : (
              <div className={HERO_SPLIT_CLASS}>
                <div className={HERO_COPY_CLASS}>
                  <div className={HERO_HEADER_CLASS}>
                    <div className={SECTION_COPY_CLASS}>
                      <p className={EYEBROW_CLASS}>{heroEyebrow}</p>
                      <h2 className={SECTION_TITLE_CLASS}>{heroTitle}</h2>
                      <p className={MUTED_COPY_CLASS}>{heroSummary}</p>
                    </div>
                    <div className={STATUS_CLUSTER_CLASS}>
                      <Badge tone={firstRunTrafficTone}>
                        {showingFirstRunLanding ? firstRunTrafficLabel : deliveryHealthLabel}
                      </Badge>
                      <p className={STAGE_META_CLASS}>{heroMeta}</p>
                      {showingFirstRunLanding ? (
                        <Button aria-label="Dismiss welcome" tone="ghost" onClick={dismissWelcome}>
                          Dismiss
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <KeyValueList entries={noTrafficFacts} />
                  <p className={MUTED_COPY_CLASS}>{reachabilitySummary}</p>
                  <div className={BUTTON_ROW_CLASS}>
                    <ButtonLink to={primaryActionTo} tone="primary">
                      {primaryActionLabel}
                    </ButtonLink>
                  </div>
                </div>

                <section className={EVIDENCE_PANEL_CLASS} aria-labelledby="dashboard-first-log-title">
                  <div className={SECTION_COPY_CLASS}>
                    <p className={EYEBROW_CLASS}>Live preview</p>
                    <h3 id="dashboard-first-log-title">Your first log</h3>
                    <p className={MUTED_COPY_CLASS}>
                      {recentEventsUnavailable
                        ? 'Recent event preview unavailable'
                        : recentEventsLoading
                          ? 'Loading the recent-event buffer'
                          : 'This evidence panel stays quiet until PlugCore captures the first canonical event.'}
                    </p>
                  </div>

                  {latestEvidencePanel}
                </section>
              </div>
            )}
          </section>

          {dashboardSupportRail}
        </div>
      )}
      summary={(
        <MetricGrid className={STRIP_METRIC_GRID_CLASS}>
          <MetricCard
            label="Admin API"
            value={adminApiStatus}
            detail={healthQuery.data ? `${healthQuery.data.plugins} plugin(s), up ${formatUptimeMs(healthQuery.data.uptime)}` : healthQuery.isError ? 'Check the admin API connection and retry.' : 'Connecting'}
            tone={healthQuery.data?.status === 'ok' ? 'success' : 'default'}
          />
          <MetricCard
            label="Logging Plugin"
            value={loggingPluginStatus}
            detail={pluginQuery.data?.version ? `v${pluginQuery.data.version}` : pluginQuery.isError ? 'Runtime detail unavailable while the admin API reconnects.' : 'Waiting for plugin detail'}
            tone={pluginQuery.data?.enabled ? 'success' : pluginQuery.isError ? 'warning' : 'default'}
          />
          <MetricCard
            label="Rules"
            value={rulesMetricValue}
            detail={rulesMetricDetail}
          />
          <MetricCard
            label="Event Buffer"
            value={inspectorMetricValue}
            detail={inspectorMetricDetail}
          />
          <MetricCard
            label="Alerts"
            value={alertsMetricValue}
            detail={alertsMetricDetail}
            tone={alertsSummary?.status === 'critical' ? 'error' : alertsSummary?.status === 'warning' ? 'warning' : alertsQuery.isError ? 'warning' : 'default'}
          />
        </MetricGrid>
      )}
    />
  );
}
