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
  EmptyState,
  HealthBadge,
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
    <CodeBlock className="dashboard-evidence-code" language="json" value={safeJsonStringify(latestEvent)} />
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
      className="dashboard-primary-guide authoring-sidebar-rail authoring-support-rail"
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
      <section className="dashboard-guide-section">
        <div className="dashboard-guide-section-copy">
          <p className="eyebrow">Quick paths</p>
          <h3>Quick paths</h3>
          <p className="muted-copy">Jump straight into the operator workflow you need.</p>
        </div>
        <div className="dashboard-quick-links">
          {DASHBOARD_QUICK_PATHS.map((link) => (
            <Link key={link.to} className="panel-link" to={link.to}>
              {link.label}
            </Link>
          ))}
        </div>
      </section>

      <section className="dashboard-guide-section">
        <div className="dashboard-guide-section-copy">
          <p className="eyebrow">Channel posture</p>
          <h3>Channel posture</h3>
          <p className="muted-copy">Default and audit runtime policy at a glance.</p>
        </div>
        {!runtime?.channels ? (
          <p className="muted-copy">
            {pluginQuery.isError
              ? 'PlugCore could not load default and audit channel posture. Retry after the admin API reconnects.'
              : 'Loading default and audit channel runtime.'}
          </p>
        ) : (
          <div className="stack-list">
            {(['default', 'audit'] as const).map((channelName) => {
              const channel = runtime.channels[channelName];
              if (!channel) {
                return null;
              }
              return (
                <div key={channelName} className="list-row">
                  <div>
                    <strong>{channelName === 'default' ? 'Default channel' : 'Audit channel'}</strong>
                    <p className="muted-copy">
                      {channel.preset} preset · {channel.schemaProfile} schema · {channel.level} level
                    </p>
                  </div>
                  <div className="list-row-tags">
                    <Badge tone="info">{channel.local.enabled ? channel.local.mode : 'local disabled'}</Badge>
                    <HealthBadge value={channel.remote.summary.overallHealth} />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="dashboard-guide-section">
        <div className="dashboard-capability-summary">
          <div className="dashboard-guide-section-copy">
            <p className="eyebrow">Capability catalog</p>
            <h3>Capability catalog</h3>
            <p className="muted-copy">What PlugCore exposes through the operator surface today.</p>
          </div>
          <Link className="panel-link dashboard-inline-link" to="/capabilities">
            Open full catalog
          </Link>
        </div>
        {!capabilitiesQuery.data ? (
          <p className="muted-copy">
            {capabilitiesQuery.isError
              ? 'PlugCore could not load the capability catalog. Inline help links will return when the admin API responds again.'
              : 'Pulling the current guided workflows and help content from the admin API.'}
          </p>
        ) : (
          <div className="dashboard-capability-stack">
            <p className="muted-copy">
              {formatNumber(capabilitiesQuery.data.categories.length)} categories · {formatNumber(totalCapabilities)} capabilities
            </p>
            <div className="stack-list">
              {capabilityHighlights.map((category) => (
                <div key={category.id} className="list-row">
                  <div>
                    <strong>{category.name}</strong>
                    <p className="muted-copy">{category.description}</p>
                  </div>
                  <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {showWelcome ? (
        <section className="dashboard-first-run-paths">
          <div className="dashboard-first-run-paths-copy">
            <p className="eyebrow">Optional presets</p>
            <h3>Start Setup with a prefilled partner path</h3>
            <p className="muted-copy">
              These shortcuts open the existing setup wizard with partner-specific defaults so you can review, tweak,
              and apply without starting from a blank form.
            </p>
          </div>

          <div className="welcome-path-grid">
            {FIRST_RUN_PATHS.map((path) => (
              <Link
                key={path.id}
                className="welcome-path-card"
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
    <section className="dashboard-next-step-panel">
      <div className="dashboard-next-step-header">
        <div className="dashboard-next-step-copy">
          <p className="eyebrow">Next recommended workflow</p>
          <h3>{setupProgress.recommendation.title}</h3>
          <p className="muted-copy">{setupProgress.recommendation.message}</p>
        </div>
        <Badge tone="info">{setupProgress.percentComplete}% complete</Badge>
      </div>
      <p className="table-subtle">{setupProgress.recommendation.summary}</p>
      {setupProgress.recommendation.whyItMatters ? (
        <p className="muted-copy">{setupProgress.recommendation.whyItMatters}</p>
      ) : null}
      {setupProgress.recommendation.example ? (
        <p className="muted-copy">{setupProgress.recommendation.example}</p>
      ) : null}
      {setupProgress.incompleteMilestones.slice(1, 3).length > 0 ? (
        <div className="dashboard-follow-up-list">
          {setupProgress.incompleteMilestones.slice(1, 3).map((milestone) => (
            <div key={milestone.id} className="dashboard-follow-up-item">
              <strong>{milestone.label}</strong>
              <p className="muted-copy">{milestone.summary}</p>
            </div>
          ))}
        </div>
      ) : null}
      <div className="button-row">
        <ButtonLink to={setupProgress.recommendation.route} tone="primary">
          {`Open ${recommendedRouteLabel ?? 'workflow'}`}
        </ButtonLink>
      </div>
    </section>
  ) : (
    <section className="dashboard-next-step-panel">
      <div className="dashboard-next-step-copy">
        <p className="eyebrow">Next recommended workflow</p>
        <h3>Core onboarding is complete</h3>
        <p className="muted-copy">
          Use PlugCore&apos;s runtime pages to keep tuning delivery, privacy, and rule-driven behavior now that the baseline setup is in place.
        </p>
      </div>
      <div className="button-row">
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
      className="dashboard-page"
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
        <Card className="runtime-workspace-card runtime-primary-workspace dashboard-primary-workspace">
          {showWelcome ? (
            <div className="dashboard-primary-layout">
              <div className="dashboard-primary-main">
                <div className="dashboard-story-shell dashboard-first-run-hero">
                  <div className="dashboard-first-run-main dashboard-story-main">
                    <div className="dashboard-first-run-header">
                      <div className="dashboard-first-run-copy">
                        <p className="eyebrow">First Run</p>
                        <div className="dashboard-first-run-heading">
                          <h2>Get Started</h2>
                          <p className="muted-copy">
                            PlugCore is still on the zero-config local defaults. Confirm the upstream target, watch
                            the first live event arrive, and then choose the delivery path you want to ship next.
                          </p>
                        </div>
                      </div>
                      <div className="dashboard-stage-status dashboard-first-run-actions">
                        <Badge tone={firstRunTrafficTone}>
                          {firstRunTrafficLabel}
                        </Badge>
                        <p className="dashboard-stage-meta">
                          {proxyTarget ? `Target ${proxyTarget}` : 'Waiting for proxy target'} · local-only mode
                        </p>
                        <Button aria-label="Dismiss welcome" tone="ghost" onClick={dismissWelcome}>
                          Dismiss
                        </Button>
                      </div>
                    </div>

                    <div className="dashboard-first-run-steps">
                      <article className="dashboard-check-item">
                        <div className="dashboard-check-copy">
                          <strong>1. Confirm the upstream target</strong>
                          <p className="muted-copy">
                            {proxyTarget ? `Target: ${proxyTarget}. ` : 'Target: waiting for the config query to resolve. '}
                            {reachabilitySummary}
                          </p>
                        </div>
                        <Badge tone={firstRunTrafficTone}>
                          {upstreamConfirmed ? 'Confirmed' : recentEventsUnavailable ? 'Unavailable' : latestReachabilityEvent?.eventType === 'http.error' ? 'Waiting' : recentEventsLoading ? 'Loading' : 'Pending'}
                        </Badge>
                      </article>

                      <article className="dashboard-check-item">
                        <div className="dashboard-check-copy">
                          <strong>2. Watch your first log</strong>
                          <p className="muted-copy">
                            {recentEventsUnavailable
                              ? 'PlugCore could not load the recent-event buffer, so the first-log preview is temporarily unavailable.'
                              : latestEvent
                                ? `Your live preview updates from the same recent-event buffer that powers the Event Inspector. Latest event: ${latestTrafficSummary}.`
                                : recentEventsLoading
                                  ? 'Loading the recent-event buffer so the first captured event can appear here.'
                                  : 'Once traffic reaches PlugCore, the first captured event will appear here automatically.'}
                          </p>
                        </div>
                        <div className="dashboard-check-actions">
                          <Badge tone={firstRunPreviewTone}>
                            {firstRunPreviewLabel}
                          </Badge>
                          <Link className="panel-link dashboard-inline-link" to="/events">
                            {`Open ${getOperatorRouteLabel('/events')}`}
                          </Link>
                        </div>
                      </article>
                    </div>

                    <WorkflowHandoff
                      className="dashboard-first-run-handoff"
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

                  <aside className="dashboard-story-side">
                    <section className="dashboard-first-log-panel" aria-labelledby="dashboard-first-log-title">
                      <div className="dashboard-first-log-header">
                        <div className="dashboard-first-log-copy">
                          <p className="eyebrow">Live preview</p>
                          <h2 id="dashboard-first-log-title">Your first log</h2>
                          <p className="muted-copy">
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

              <aside className="dashboard-primary-rail">
                {dashboardSupportRail}
              </aside>
            </div>
          ) : (
            <div className="dashboard-primary-layout">
              <div className="dashboard-primary-main">
                <div className="dashboard-story-shell dashboard-runtime-shell">
                  <div className="dashboard-story-main">
                    <div className="dashboard-story-stage">
                      <div className="dashboard-next-step-copy">
                        <p className="eyebrow">{latestEvent ? 'Live evidence' : 'Configured'}</p>
                        <h2>{configuredStoryTitle}</h2>
                        <p className="muted-copy dashboard-stage-summary">{configuredStorySummary}</p>
                      </div>
                      <div className="dashboard-stage-status">
                        {runtime?.deliveryHealth ? <HealthBadge value={runtime.deliveryHealth.overallHealth} /> : <span>{deliveryHealthLabel}</span>}
                        <p className="dashboard-stage-meta">{configuredStoryMeta}</p>
                      </div>
                    </div>

                    <div className="dashboard-live-grid">
                      <MetricCard
                        className="dashboard-live-card"
                        label="Delivery"
                        value={deliveryHealthValue}
                        detail={deliveryHealthDetail}
                      />
                      <MetricCard
                        className="dashboard-live-card"
                        label="Latest traffic"
                        value={latestEvent ? latestTrafficSummary : 'Waiting for traffic'}
                        detail={reachabilitySummary}
                      />
                      <MetricCard
                        className="dashboard-live-card"
                        label="Alert posture"
                        value={alertsStatusLabel}
                        detail={alertsMetricDetail}
                        tone={alertsSummary?.status === 'critical' ? 'error' : alertsSummary?.status === 'warning' ? 'warning' : 'default'}
                      />
                    </div>

                    <section className="dashboard-evidence-surface" aria-labelledby="dashboard-latest-evidence-title">
                      <div className="dashboard-evidence-header">
                        <div className="dashboard-next-step-copy">
                          <p className="eyebrow">Evidence</p>
                          <h3 id="dashboard-latest-evidence-title">{latestEvent ? 'Latest captured event' : 'Waiting for live traffic'}</h3>
                          <p className="muted-copy">
                            {recentEventsUnavailable
                              ? 'Recent event preview unavailable'
                              : latestEvent
                                ? `${formatRelativeTime(latestEvent.capturedAt)} · ${latestTrafficSummary}`
                                : reachabilitySummary}
                          </p>
                        </div>
                        <div className="button-row">
                          <ButtonLink to="/events" tone="primary">
                            {`Open ${getOperatorRouteLabel('/events')}`}
                          </ButtonLink>
                        </div>
                      </div>

                      {latestEvidencePanel}
                    </section>
                  </div>

                  <aside className="dashboard-story-side">
                    {nextStepPanel}

                    {recentTransitions.length > 0 ? (
                      <section className="dashboard-next-step-panel dashboard-transition-panel">
                        <div className="dashboard-next-step-copy">
                          <p className="eyebrow">Delivery movement</p>
                          <h3>Recent health transitions</h3>
                          <p className="muted-copy">Latest destination health changes from the delivery plane.</p>
                        </div>
                        <div className="stack-list">
                          {recentTransitions.map((transition) => (
                            <div key={`${transition.timestamp}-${transition.destinationId}-${transition.to}`} className="list-row">
                              <div>
                                <strong>{transition.destinationId}</strong>
                                <p className="muted-copy">
                                  {transition.channel} / {transition.transport} · {formatRelativeTime(transition.timestamp)}
                                </p>
                              </div>
                              <div className="list-row-tags">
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

              <aside className="dashboard-primary-rail">
                {dashboardSupportRail}
              </aside>
            </div>
          )}
        </Card>
      )}
      summary={(
        <MetricGrid className="dashboard-status-strip">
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
