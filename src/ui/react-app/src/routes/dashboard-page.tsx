import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CapturedEvent, LoggingConfig } from '../../../../shared/api-types.js';
import { AuthoringGuide } from '../components/authoring.js';
import {
  Badge,
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  DisclosureSection,
  EmptyState,
  HealthBadge,
  KeyValueList,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
  WorkflowHandoff,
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
  RUNTIME_WORKSPACE_CARD_CLASS,
  SECTION_TITLE_CLASS,
  STRIP_METRIC_GRID_CLASS,
  TABLE_SUBTLE_CLASS,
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
const PRIMARY_LAYOUT_CLASS =
  'grid items-start gap-4 min-[961px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]';
const STORY_SHELL_CLASS = 'grid gap-4';
const STORY_MAIN_CLASS = 'grid gap-4';
const STORY_SIDE_CLASS = 'grid content-start gap-4';
const FIRST_RUN_HERO_CLASS =
  'grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1.25fr)_minmax(300px,0.95fr)]';
const RUNTIME_HERO_CLASS =
  'grid items-start gap-4 min-[1101px]:grid-cols-[minmax(0,1.42fr)_minmax(280px,0.78fr)]';
const SECTION_HEADER_CLASS =
  'flex flex-col gap-4 min-[721px]:flex-row min-[721px]:items-start min-[721px]:justify-between';
const SECTION_COPY_CLASS = 'grid min-w-0 gap-2';
const STAGE_STATUS_CLASS = 'grid shrink-0 gap-2 text-left min-[721px]:justify-items-end min-[721px]:text-right';
const STAGE_META_CLASS =
  'm-0 text-[var(--text-muted)] text-[var(--type-secondary-label)] font-semibold leading-[1.5] tracking-[0.04em]';
const STAGE_SUMMARY_CLASS = 'max-w-[48rem]';
const GUIDE_CLASS = 'grid gap-4 px-[var(--route-content-inline)] py-4';
const GUIDE_SECTION_CLASS =
  'grid gap-2 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const GUIDE_COPY_CLASS = 'grid gap-2';
const QUICK_LINK_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(148px,1fr))]';
const LIST_STACK_CLASS = 'grid gap-2';
const LIST_ROW_CLASS =
  'flex flex-wrap items-start justify-between gap-4 border-b border-[var(--border-subtle)] py-4 last:border-b-0';
const LIST_ROW_TAGS_CLASS = 'flex flex-wrap items-center gap-2';
const CAPABILITY_SUMMARY_CLASS =
  'flex flex-col gap-4 min-[721px]:flex-row min-[721px]:items-start min-[721px]:justify-between';
const FIRST_RUN_PATHS_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';
const WELCOME_PATH_GRID_CLASS =
  'grid gap-2 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]';
const WELCOME_PATH_CARD_CLASS =
  'grid gap-2 border-t border-[var(--border-subtle)] py-4 text-inherit no-underline transition-colors first:border-t-0 first:pt-0 hover:text-[var(--accent-deep)]';
const NEXT_STEP_PANEL_CLASS =
  'grid gap-4 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const FOLLOW_UP_LIST_CLASS = 'grid gap-2';
const FOLLOW_UP_ITEM_CLASS =
  'grid gap-2 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0';
const LIVE_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]';
const CHECK_ITEM_CLASS =
  'flex flex-col gap-4 border-t border-[var(--border-subtle)] pt-4 first:border-t-0 first:pt-0 min-[721px]:flex-row min-[721px]:items-start min-[721px]:justify-between';
const CHECK_COPY_CLASS = 'grid min-w-0 gap-2';
const CHECK_ACTIONS_CLASS = 'flex flex-wrap items-center justify-start gap-2 min-[721px]:justify-end';
const FIRST_LOG_PANEL_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';
const EVIDENCE_SURFACE_CLASS = 'grid gap-4 border-t border-[var(--border-subtle)] pt-4';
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
  const deliveryHealthValue = runtime?.deliveryHealth
    ? <HealthBadge value={runtime.deliveryHealth.overallHealth} />
    : pluginQuery.isError
      ? 'Unavailable'
      : 'Loading';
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
        ? `Send any request through PlugCore to confirm ${proxyTarget}.`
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
  const firstRunPreviewTone = latestEvent
    ? 'success'
    : recentEventsUnavailable
      ? 'warning'
      : 'info';
  const firstRunPreviewLabel = latestEvent
    ? 'Live'
    : recentEventsUnavailable
      ? 'Unavailable'
      : recentEventsLoading
        ? 'Loading'
        : 'Waiting';
  const deliveryHealthLabel = runtime?.deliveryHealth?.overallHealth ?? (pluginQuery.isError ? 'Unavailable' : 'Loading');
  const alertsStatusLabel = alertsSummary
    ? alertsSummary.status
    : alertsQuery.isError
      ? 'Unavailable'
      : 'Loading';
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
      title={recentEventsLoading ? 'Loading recent events' : 'No live events yet'}
      message={recentEventsLoading
        ? 'Connecting to the recent-event buffer so this panel can show the first captured canonical event.'
        : 'Send a request through PlugCore and this panel will fill with the first captured canonical event.'}
      tone={recentEventsLoading ? 'loading' : 'default'}
    />
  );
  const recommendedRouteLabel = setupProgress.recommendation
    ? getOperatorRouteLabel(setupProgress.recommendation.route, 'workflow')
    : null;
  const configuredStoryTitle = latestEvent
    ? 'Traffic is flowing through PlugCore'
    : 'Shipping is configured. Confirm live traffic next';
  const configuredStorySummary = latestEvent
    ? 'The dashboard now centers on current delivery posture plus the latest captured event so you can verify exactly what PlugCore is shaping before you branch into deeper runtime tools.'
    : 'Remote delivery is configured. Send one request through PlugCore so this page can confirm the latest evidence before you tune the rest of the runtime.';
  const configuredStoryMeta = runtime?.inspector
    ? `${deliveryHealthDetail} · ${formatNumber(runtime.inspector.currentCount)} buffered event${runtime.inspector.currentCount === 1 ? '' : 's'}`
    : deliveryHealthDetail;

  const dismissWelcome = (): void => {
    try {
      window.localStorage.setItem(buildDismissalStorageKey(proxyTarget), 'dismissed');
    } catch {
      // Ignore storage failures so the UI can continue even in restricted environments.
    }

    setWelcomeDismissed(true);
  };

  const dashboardSupportRail = (
    <AuthoringGuide
      eyebrow={showWelcome ? 'First-run shortcuts' : 'Operator shortcuts'}
      title={showWelcome ? 'Choose one next move' : 'Keep the next workflow within reach'}
      summary={showWelcome
        ? 'Setup stays primary. This guide keeps the quick route list, live channel posture, and optional partner presets in one supporting surface.'
        : 'Quick route links, live channel posture, and catalog context stay connected to the same dashboard evidence instead of breaking into separate side panels.'}
      className={GUIDE_CLASS}
      facts={[
        {
          label: 'Delivery',
          value: runtime?.deliveryHealth ? <HealthBadge value={runtime.deliveryHealth.overallHealth} /> : deliveryHealthLabel,
        },
        {
          label: 'Destinations',
          value: runtime?.deliveryHealth ? formatNumber(remoteDestinations) : pluginQuery.isError ? 'Unavailable' : 'Loading',
        },
        {
          label: 'Catalog',
          value: capabilitiesQuery.data ? formatNumber(totalCapabilities) : capabilitiesQuery.isError ? 'Unavailable' : 'Loading',
        },
      ]}
    >
      <section className={GUIDE_SECTION_CLASS}>
        <div className={GUIDE_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Quick paths</p>
          <h3 className={SECTION_TITLE_CLASS}>Quick paths</h3>
          <p className={MUTED_COPY_CLASS}>Jump straight into the operator workflow you need.</p>
        </div>
        <div className={QUICK_LINK_GRID_CLASS}>
          {DASHBOARD_QUICK_PATHS.map((link) => (
            <Link key={link.to} className={PANEL_LINK_CLASS} to={link.to}>
              {link.label}
            </Link>
          ))}
        </div>
      </section>

      <section className={GUIDE_SECTION_CLASS}>
        <div className={GUIDE_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Channel posture</p>
          <h3 className={SECTION_TITLE_CLASS}>Channel posture</h3>
          <p className={MUTED_COPY_CLASS}>Default and audit runtime policy at a glance.</p>
        </div>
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
      </section>

      <section className={GUIDE_SECTION_CLASS}>
        <div className={CAPABILITY_SUMMARY_CLASS}>
          <div className={GUIDE_COPY_CLASS}>
            <p className={EYEBROW_CLASS}>Capability catalog</p>
            <h3 className={SECTION_TITLE_CLASS}>Capability catalog</h3>
            <p className={MUTED_COPY_CLASS}>What PlugCore exposes through the operator surface today.</p>
          </div>
          <Link className={PANEL_LINK_CLASS} to="/capabilities">
            Open full catalog
          </Link>
        </div>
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
            <div className={LIST_STACK_CLASS}>
              {capabilityHighlights.map((category) => (
                <div key={category.id} className={LIST_ROW_CLASS}>
                  <div>
                    <strong>{category.name}</strong>
                    <p className={MUTED_COPY_CLASS}>{category.description}</p>
                  </div>
                  <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {showWelcome ? (
        <section className={FIRST_RUN_PATHS_CLASS}>
          <div className={GUIDE_COPY_CLASS}>
            <p className={EYEBROW_CLASS}>Optional presets</p>
            <h3 className={SECTION_TITLE_CLASS}>Start Setup with a prefilled partner path</h3>
            <p className={MUTED_COPY_CLASS}>
              These shortcuts open the existing setup wizard with partner-specific defaults so you can review, tweak,
              and apply without starting from a blank form.
            </p>
          </div>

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
        </section>
      ) : null}
    </AuthoringGuide>
  );

  const nextStepPanel = setupGuidanceLoading ? (
    <EmptyState
      title="Loading setup guidance"
      message="Pulling the current config, rules, and capability catalog to calculate the next recommended step."
      tone="loading"
    />
  ) : setupGuidanceUnavailable.length > 0 ? (
    <Notice tone="warning">
      PlugCore could not load {setupGuidanceUnavailable.join(', ')}. Setup guidance will return once the admin API responds again.
    </Notice>
  ) : setupProgress.recommendation ? (
    <section className={NEXT_STEP_PANEL_CLASS}>
      <div className={SECTION_HEADER_CLASS}>
        <div className={SECTION_COPY_CLASS}>
          <p className={EYEBROW_CLASS}>Next recommended workflow</p>
          <h3 className={SECTION_TITLE_CLASS}>{setupProgress.recommendation.title}</h3>
          <p className={MUTED_COPY_CLASS}>{setupProgress.recommendation.message}</p>
        </div>
        <Badge tone="info">{setupProgress.percentComplete}% complete</Badge>
      </div>
      <p className={TABLE_SUBTLE_CLASS}>{setupProgress.recommendation.summary}</p>
      {setupProgress.recommendation.whyItMatters ? (
        <p className={MUTED_COPY_CLASS}>{setupProgress.recommendation.whyItMatters}</p>
      ) : null}
      {setupProgress.recommendation.example ? (
        <p className={MUTED_COPY_CLASS}>{setupProgress.recommendation.example}</p>
      ) : null}
      {setupProgress.incompleteMilestones.slice(1, 3).length > 0 ? (
        <div className={FOLLOW_UP_LIST_CLASS}>
          {setupProgress.incompleteMilestones.slice(1, 3).map((milestone) => (
            <div key={milestone.id} className={FOLLOW_UP_ITEM_CLASS}>
              <strong>{milestone.label}</strong>
              <p className={MUTED_COPY_CLASS}>{milestone.summary}</p>
            </div>
          ))}
        </div>
      ) : null}
      <div className={BUTTON_ROW_CLASS}>
        <ButtonLink to={setupProgress.recommendation.route} tone="primary">
          {`Open ${recommendedRouteLabel ?? 'workflow'}`}
        </ButtonLink>
      </div>
    </section>
  ) : (
    <section className={NEXT_STEP_PANEL_CLASS}>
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
        <ButtonLink to="/events">
          {`Open ${getOperatorRouteLabel('/events')}`}
        </ButtonLink>
      </div>
    </section>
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
        <Card className={RUNTIME_WORKSPACE_CARD_CLASS}>
          {showWelcome ? (
            <div className={PRIMARY_LAYOUT_CLASS}>
              <div className="min-w-0">
                <div className={`${STORY_SHELL_CLASS} ${FIRST_RUN_HERO_CLASS}`}>
                  <div className={STORY_MAIN_CLASS}>
                    <div className={SECTION_HEADER_CLASS}>
                      <div className={SECTION_COPY_CLASS}>
                        <p className={EYEBROW_CLASS}>First Run</p>
                        <div className="grid gap-2">
                          <h2 className={SECTION_TITLE_CLASS}>Get Started</h2>
                          <p className={MUTED_COPY_CLASS}>
                            PlugCore is still on the zero-config local defaults. Confirm the upstream target, watch
                            the first live event arrive, and then choose the delivery path you want to ship next.
                          </p>
                        </div>
                      </div>
                      <div className={STAGE_STATUS_CLASS}>
                        <Badge tone={firstRunTrafficTone}>
                          {firstRunTrafficLabel}
                        </Badge>
                        <p className={STAGE_META_CLASS}>
                          {proxyTarget ? `Target ${proxyTarget}` : 'Waiting for proxy target'} · local-only mode
                        </p>
                        <Button aria-label="Dismiss welcome" tone="ghost" onClick={dismissWelcome}>
                          Dismiss
                        </Button>
                      </div>
                    </div>

                    <div className={LIST_STACK_CLASS}>
                      <article className={CHECK_ITEM_CLASS}>
                        <div className={CHECK_COPY_CLASS}>
                          <strong>1. Confirm the upstream target</strong>
                          <p className={MUTED_COPY_CLASS}>
                            {proxyTarget ? `Target: ${proxyTarget}. ` : 'Target: waiting for the config query to resolve. '}
                            {reachabilitySummary}
                          </p>
                        </div>
                        <Badge tone={firstRunTrafficTone}>
                          {upstreamConfirmed ? 'Confirmed' : recentEventsUnavailable ? 'Unavailable' : latestReachabilityEvent?.eventType === 'http.error' ? 'Waiting' : recentEventsLoading ? 'Loading' : 'Pending'}
                        </Badge>
                      </article>

                      <article className={CHECK_ITEM_CLASS}>
                        <div className={CHECK_COPY_CLASS}>
                          <strong>2. Watch your first log</strong>
                          <p className={MUTED_COPY_CLASS}>
                            {recentEventsUnavailable
                              ? 'PlugCore could not load the recent-event buffer, so the first-log preview is temporarily unavailable.'
                              : latestEvent
                                ? `Your live preview updates from the same recent-event buffer that powers the Event Inspector. Latest event: ${latestTrafficSummary}.`
                                : recentEventsLoading
                                  ? 'Loading the recent-event buffer so the first captured event can appear here.'
                              : 'Once traffic reaches PlugCore, the first captured event will appear here automatically.'}
                          </p>
                        </div>
                        <div className={CHECK_ACTIONS_CLASS}>
                          <Badge tone={firstRunPreviewTone}>
                            {firstRunPreviewLabel}
                          </Badge>
                          <Link className={PANEL_LINK_CLASS} to="/events">
                            {`Open ${getOperatorRouteLabel('/events')}`}
                          </Link>
                        </div>
                      </article>
                    </div>

                    <WorkflowHandoff
                      eyebrow="Primary path"
                      title="Open Setup to choose where logs go next"
                      titleLevel="h3"
                      summary="The guided setup keeps destination choice, review, and apply in one place before you leave the first-run story."
                      detail="Use the preset shortcuts only when you want the same wizard prefilled for a specific partner path."
                      actions={(
                        <>
                          <ButtonLink to="/setup" tone="primary">
                            Open Setup
                          </ButtonLink>
                          <ButtonLink to="/events">
                            {`Open ${getOperatorRouteLabel('/events')}`}
                          </ButtonLink>
                        </>
                      )}
                    />
                  </div>

                  <aside className={STORY_SIDE_CLASS}>
                    <section className={FIRST_LOG_PANEL_CLASS} aria-labelledby="dashboard-first-log-title">
                      <div className={SECTION_HEADER_CLASS}>
                        <div className={SECTION_COPY_CLASS}>
                          <p className={EYEBROW_CLASS}>Live preview</p>
                          <h2 id="dashboard-first-log-title">Your first log</h2>
                          <p className={MUTED_COPY_CLASS}>
                            {recentEventsUnavailable
                              ? 'Recent event preview unavailable'
                              : latestEvent
                                ? `${formatRelativeTime(latestEvent.capturedAt)} · live preview`
                                : recentEventsLoading
                                  ? 'Loading the recent-event buffer'
                                  : 'Waiting for the first captured event'}
                          </p>
                        </div>
                      </div>

                      {latestEvidencePanel}
                    </section>
                  </aside>
                </div>

              </div>

              <aside className="min-w-0">
                {dashboardSupportRail}
              </aside>
            </div>
          ) : (
            <div className={PRIMARY_LAYOUT_CLASS}>
              <div className="min-w-0">
                <div className={`${STORY_SHELL_CLASS} ${RUNTIME_HERO_CLASS}`}>
                  <div className={STORY_MAIN_CLASS}>
                    <div className={NEXT_STEP_PANEL_CLASS}>
                      <div className={SECTION_HEADER_CLASS}>
                        <div className={SECTION_COPY_CLASS}>
                          <p className={EYEBROW_CLASS}>{latestEvent ? 'Live evidence' : 'Configured'}</p>
                          <h2 className={SECTION_TITLE_CLASS}>{configuredStoryTitle}</h2>
                          <p className={`${MUTED_COPY_CLASS} ${STAGE_SUMMARY_CLASS}`}>{configuredStorySummary}</p>
                        </div>
                        <div className={STAGE_STATUS_CLASS}>
                          {runtime?.deliveryHealth ? <HealthBadge value={runtime.deliveryHealth.overallHealth} /> : <span>{deliveryHealthLabel}</span>}
                          <p className={STAGE_META_CLASS}>{configuredStoryMeta}</p>
                        </div>
                      </div>
                    </div>

                    <div className={LIVE_GRID_CLASS}>
                      <MetricCard
                        className="p-0"
                        label="Delivery"
                        value={deliveryHealthValue}
                        detail={deliveryHealthDetail}
                      />
                      <MetricCard
                        className="p-0"
                        label="Latest traffic"
                        value={latestEvent ? latestTrafficSummary : 'Waiting for traffic'}
                        detail={reachabilitySummary}
                      />
                      <MetricCard
                        className="p-0"
                        label="Alert posture"
                        value={alertsStatusLabel}
                        detail={alertsMetricDetail}
                        tone={alertsSummary?.status === 'critical' ? 'error' : alertsSummary?.status === 'warning' ? 'warning' : 'default'}
                      />
                    </div>

                    <section className={EVIDENCE_SURFACE_CLASS} aria-labelledby="dashboard-latest-evidence-title">
                      <div className={SECTION_HEADER_CLASS}>
                        <div className={SECTION_COPY_CLASS}>
                          <p className={EYEBROW_CLASS}>Evidence</p>
                          <h3 id="dashboard-latest-evidence-title">{latestEvent ? 'Latest captured event' : 'Waiting for live traffic'}</h3>
                          <p className={MUTED_COPY_CLASS}>
                            {recentEventsUnavailable
                              ? 'Recent event preview unavailable'
                              : latestEvent
                                ? `${formatRelativeTime(latestEvent.capturedAt)} · ${latestTrafficSummary}`
                                : reachabilitySummary}
                          </p>
                        </div>
                        <div className={BUTTON_ROW_CLASS}>
                          <ButtonLink to="/events" tone="primary">
                            {`Open ${getOperatorRouteLabel('/events')}`}
                          </ButtonLink>
                        </div>
                      </div>

                      {latestEvidencePanel}
                    </section>
                  </div>

                  <aside className={STORY_SIDE_CLASS}>
                    {nextStepPanel}

                    {recentTransitions.length > 0 ? (
                      <section className={NEXT_STEP_PANEL_CLASS}>
                        <div className={SECTION_COPY_CLASS}>
                          <p className={EYEBROW_CLASS}>Delivery movement</p>
                          <h3 className={SECTION_TITLE_CLASS}>Recent health transitions</h3>
                          <p className={MUTED_COPY_CLASS}>Latest destination health changes from the delivery plane.</p>
                        </div>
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
                      </section>
                    ) : null}
                  </aside>
                </div>
              </div>

              <aside className="min-w-0">
                {dashboardSupportRail}
              </aside>
            </div>
          )}
        </Card>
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
