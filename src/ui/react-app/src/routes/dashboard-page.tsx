import { useQuery } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { CapturedEvent, LoggingConfig } from '../../../../shared/api-types.js';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  EmptyState,
  HealthBadge,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
} from '../components/ui.js';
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

  const dismissWelcome = (): void => {
    try {
      window.localStorage.setItem(buildDismissalStorageKey(proxyTarget), 'dismissed');
    } catch {
      // Ignore storage failures so the UI can continue even in restricted environments.
    }

    setWelcomeDismissed(true);
  };

  return (
    <div className="page-layout">
      <PageHeader
        eyebrow="Runtime Overview"
        title="Dashboard"
        helpId="guided-setup"
        description={(
          <p>
            Delivery posture, event visibility, and the next operator moves all live in one place. This
            React dashboard now reads the same admin-backed runtime data the old UI used.
          </p>
        )}
      />

      {healthQuery.isError ? (
        <Notice tone="danger">The admin API health request failed. Some data on this page may be stale.</Notice>
      ) : null}

      {showWelcome ? (
        <Card
          tone="info"
          title="Get Started"
          subtitle="PlugCore is running with the zero-config local defaults. Confirm the upstream target, watch the first live event arrive, and choose where the logs should go next."
          actions={(
            <Button aria-label="Dismiss welcome" tone="ghost" onClick={dismissWelcome}>
              Dismiss
            </Button>
          )}
        >
          <div className="welcome-grid">
            <div className="welcome-column">
              <article className="welcome-step-card">
                <div className="welcome-step-header">
                  <strong>1. Confirm the upstream target</strong>
                  <Badge tone={upstreamConfirmed ? 'success' : recentEventsUnavailable || latestReachabilityEvent?.eventType === 'http.error' ? 'warning' : 'info'}>
                    {upstreamConfirmed ? 'Confirmed' : recentEventsUnavailable ? 'Unavailable' : latestReachabilityEvent?.eventType === 'http.error' ? 'Waiting' : recentEventsLoading ? 'Loading' : 'Pending'}
                  </Badge>
                </div>
                <p className="muted-copy">
                  {proxyTarget ? `Target: ${proxyTarget}` : 'The current proxy target will appear here once the config query resolves.'}
                </p>
                <p className="muted-copy">{reachabilitySummary}</p>
              </article>

              <article className="welcome-step-card">
                <div className="welcome-step-header">
                  <strong>2. Watch your first log</strong>
                  <Badge tone={latestEvent ? 'success' : recentEventsUnavailable ? 'warning' : 'info'}>
                    {latestEvent ? 'Live' : recentEventsUnavailable ? 'Unavailable' : recentEventsLoading ? 'Loading' : 'Waiting'}
                  </Badge>
                </div>
                <p className="muted-copy">
                  {recentEventsUnavailable
                    ? 'PlugCore could not load the recent-event buffer, so the first-log preview is temporarily unavailable.'
                    : latestEvent
                    ? `Your live preview updates from the same recent-event buffer that powers the Event Inspector. Latest event: ${latestTrafficSummary}.`
                    : recentEventsLoading
                      ? 'Loading the recent-event buffer so the first captured event can appear here.'
                    : 'Once traffic reaches PlugCore, the first captured event will appear here automatically.'}
                </p>
                <div className="button-row">
                  <Link className="panel-link welcome-inline-link" to="/events">
                    Open Event Inspector
                  </Link>
                </div>
              </article>

              <article className="welcome-step-card">
                <div className="welcome-step-header">
                  <strong>3. Pick where logs go next</strong>
                  <Badge tone="info">One-click paths</Badge>
                </div>
                <p className="muted-copy">
                  These shortcuts open the existing setup wizard with partner-specific defaults so you can review, tweak, and apply without starting from a blank form.
                </p>
              </article>
            </div>

            <Card
              title="Your first log"
              subtitle={recentEventsUnavailable
                ? 'Recent event preview unavailable'
                : latestEvent
                  ? `${formatRelativeTime(latestEvent.capturedAt)} · live preview`
                  : recentEventsLoading
                    ? 'Loading the recent-event buffer'
                    : 'Waiting for the first captured event'}
            >
              {recentEventsUnavailable ? (
                <EmptyState
                  title="Recent events unavailable"
                  message="PlugCore could not load the recent-event buffer. Check the admin API or inspector status, then retry."
                />
              ) : latestEvent ? (
                <CodeBlock language="json" value={safeJsonStringify(latestEvent)} />
              ) : (
                <EmptyState
                  title={recentEventsLoading ? 'Loading recent events' : 'No live events yet'}
                  message={recentEventsLoading
                    ? 'Connecting to the recent-event buffer so this panel can show the first captured canonical event.'
                    : 'Send a request through PlugCore and this panel will fill with the first captured canonical event.'}
                />
              )}
            </Card>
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
        </Card>
      ) : null}

      <MetricGrid>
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
          label="Delivery Health"
          value={deliveryHealthValue}
          detail={deliveryHealthDetail}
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

      <div className="dashboard-grid">
        <Card title="Channel posture" subtitle="Default and audit runtime policy at a glance.">
          {!runtime?.channels ? (
            <EmptyState
              title={pluginQuery.isError ? 'Channel posture unavailable' : 'Loading channel posture'}
              message={pluginQuery.isError
                ? 'PlugCore could not load default and audit channel runtime details. Check the admin API and retry.'
                : 'Fetching the default and audit channel runtime so you can confirm the live delivery posture.'}
            />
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
        </Card>

        <Card title="Capability catalog" subtitle="What PlugCore exposes through the operator surface today." helpId="guided-setup">
          {!capabilitiesQuery.data ? (
            <EmptyState
              title={capabilitiesQuery.isError ? 'Capability catalog unavailable' : 'Loading capability catalog'}
              message={capabilitiesQuery.isError
                ? 'PlugCore could not load the capability catalog. Inline help links will return once the admin API responds again.'
                : 'Pulling the current guided workflows and help content from the admin API.'}
            />
          ) : (
            <div className="stack-list">
              {capabilitiesQuery.data.categories.map((category) => (
                <div key={category.id} className="list-row">
                  <div>
                    <strong>{category.name}</strong>
                    <p className="muted-copy">{category.description}</p>
                  </div>
                  <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="What's Next"
          subtitle="The single highest-impact step based on the current config state."
          helpId={setupProgress.recommendation?.capabilityId ?? 'guided-setup'}
        >
          {setupGuidanceLoading ? (
            <EmptyState
              title="Loading setup guidance"
              message="Pulling the current config, rules, and capability catalog to calculate the next recommended step."
            />
          ) : setupGuidanceUnavailable.length > 0 ? (
            <Notice tone="warning">
              PlugCore could not load {setupGuidanceUnavailable.join(', ')}. Setup guidance will return once the admin API responds again.
            </Notice>
          ) : setupProgress.recommendation ? (
            <div className="stack-list">
              <div className="list-row">
                <div>
                  <strong>{setupProgress.recommendation.title}</strong>
                  <p className="muted-copy">{setupProgress.recommendation.message}</p>
                </div>
                <Badge tone="info">{setupProgress.percentComplete}% complete</Badge>
              </div>
              <p className="muted-copy">{setupProgress.recommendation.summary}</p>
              {setupProgress.recommendation.whyItMatters ? (
                <Notice tone="info">{setupProgress.recommendation.whyItMatters}</Notice>
              ) : null}
              {setupProgress.recommendation.example ? (
                <p className="muted-copy">{setupProgress.recommendation.example}</p>
              ) : null}
              <div className="button-row">
                <Link className="panel-link" to={setupProgress.recommendation.route}>
                  Open recommended workflow
                </Link>
              </div>
            </div>
          ) : (
            <Notice tone="info">
              Core onboarding steps are complete. Use PlugCore’s runtime pages to keep tuning delivery, privacy, and rule-driven behavior.
            </Notice>
          )}
        </Card>

        <Card title="Quick paths" subtitle="Jump straight into the workflow you need." helpId="guided-setup">
          <div className="link-grid">
            <Link className="panel-link" to="/setup">Setup wizard</Link>
            <Link className="panel-link" to="/events">Event Inspector</Link>
            <Link className="panel-link" to="/outputs">Outputs</Link>
            <Link className="panel-link" to="/processing">Processing</Link>
            <Link className="panel-link" to="/metrics">Metrics & Alerts</Link>
            <Link className="panel-link" to="/configuration">Configuration</Link>
          </div>
        </Card>
      </div>

      {metricsQuery.data?.recentTransitions?.length ? (
        <Card title="Recent health transitions" subtitle="Latest destination health changes from the delivery plane.">
          <div className="stack-list">
            {metricsQuery.data.recentTransitions.slice(-6).reverse().map((transition) => (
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
        </Card>
      ) : null}
    </div>
  );
}
