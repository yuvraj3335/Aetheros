import type { OperatorUiAppState } from '../app-state.js';
import type { ReactivePageDeps } from '../framework/page-deps.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

function countDashboardDestinations(runtime: NonNullable<OperatorUiAppState['plugin']>['runtime'] | null | undefined): number {
  if (!runtime?.channels) {
    return 0;
  }

  return ['default', 'audit'].reduce((count, channelName) => {
    const channel = runtime.channels[channelName as 'default' | 'audit'];
    if (!channel?.remote) {
      return count;
    }

    const sinkDestinations = (channel.remote.sinks ?? []).reduce((sinkCount, sink) => {
      return sinkCount + (sink.destinations?.length ?? 0);
    }, 0);

    return count
      + (channel.remote.http?.destinations?.length ?? 0)
      + (channel.remote.otlp?.destinations?.length ?? 0)
      + sinkDestinations;
  }, 0);
}

export function renderDashboardPage(state: OperatorUiAppState, deps: ReactivePageDeps) {
  const runtime = state.plugin?.runtime;
  const deliveryHealth = runtime?.deliveryHealth;
  const destinationCount = countDashboardDestinations(runtime);
  const ruleCount = state.rules?.length ?? 0;
  const totalRuleMatches = (state.rules ?? []).reduce((total, rule) => total + (rule.stats?.totalMatches ?? 0), 0);

  const exploreLinks = [
    { hash: 'setup', label: 'Get Started', description: 'Guided setup wizard for new deployments' },
    { hash: 'capabilities', label: 'Capabilities', description: 'Discover what PlugCore can do' },
    { hash: 'channels', label: 'Channels', description: 'View default and audit channel state' },
    { hash: 'events', label: 'Event Inspector', description: 'View recent canonical events live' },
    { hash: 'simulator', label: 'Payload Simulator', description: 'Preview processing, shaping, routing, and destination payloads' },
    { hash: 'outputs', label: 'Outputs', description: 'Inspect remote destination health' },
    { hash: 'delivery', label: 'Delivery & Controls', description: 'Monitor health and run actions' },
    { hash: 'reuse', label: 'Reusable Config', description: 'Manage defaults and templates for HTTP, OTLP, sinks, and delivery' },
    { hash: 'processing', label: 'Processing', description: 'Enrichment, processors, masking' },
    { hash: 'config', label: 'Configuration', description: 'View current config and rules' },
  ];

  return deps.h(
    'div',
    { className: 'dashboard-page' },
    deps.h(
      'div',
      { className: 'dashboard-hero' },
      deps.h('h1', null, 'PlugCore'),
      deps.h('p', null, 'Drop-in observability sidecar — structured logging for any HTTP service in 5 minutes'),
    ),
    deps.h(
      'div',
      { className: 'metric-grid' },
      deps.metricCard(
        'System',
        state.health ? 'Running' : 'Unknown',
        state.health ? `${deps.fmtUp(state.health.uptime)} uptime` : '',
        state.health ? 'success' : 'muted',
      ),
      deps.metricCard(
        'Logging',
        state.plugin ? (state.plugin.enabled ? 'Active' : 'Disabled') : 'N/A',
        state.plugin?.version ? `v${state.plugin.version}` : '',
        state.plugin?.enabled ? 'success' : 'warning',
      ),
      deps.metricCard(
        'Delivery Health',
        deliveryHealth ? deps.healthBadge(deliveryHealth.overallHealth) : 'No data',
        deliveryHealth?.pressure ? deps.pressureBadge(deliveryHealth.pressure) : '',
      ),
      deps.metricCard(
        'Destinations',
        destinationCount > 0 ? String(destinationCount) : 'None',
        destinationCount > 0 ? 'active outputs' : 'local only',
      ),
      runtime?.inspector
        ? deps.metricCard(
          'Inspector',
          runtime.inspector.enabled
            ? `${deps.fmtN(runtime.inspector.currentCount)} / ${deps.fmtN(runtime.inspector.bufferSize)}`
            : 'Disabled',
          runtime.inspector.enabled
            ? `${deps.fmtN(runtime.inspector.totalCaptured)} total captured`
            : '',
          'info',
        )
        : null,
      deps.metricCard(
        'Rules',
        ruleCount > 0 ? `${ruleCount} active` : 'None',
        totalRuleMatches > 0 ? `${deps.fmtN(totalRuleMatches)} total matches` : 'no matches yet',
      ),
    ),
    deps.section(
      'Explore',
      deps.h(
        'div',
        { className: 'quick-links' },
        exploreLinks.map((link) => deps.h(
          'a',
          { key: link.hash, href: `#${link.hash}`, className: 'quick-link-card' },
          deps.h('div', { className: 'ql-label' }, link.label),
          deps.h('div', { className: 'ql-desc' }, link.description),
        )),
      ),
    ),
    runtime?.channels
      ? deps.section(
        'Channel Summary',
        deps.h(
          'div',
          { className: 'grid-2' },
          ['default', 'audit'].map((channelName) => {
            const channel = runtime.channels[channelName as 'default' | 'audit'];
            const title = `${channelName.charAt(0).toUpperCase()}${channelName.slice(1)} Channel`;
            if (!channel) {
              return deps.card(title, deps.emptyState('Not configured'));
            }

            const httpCount = channel.remote?.http?.destinations?.length ?? 0;
            const otlpCount = channel.remote?.otlp?.destinations?.length ?? 0;
            const sinkCount = (channel.remote?.sinks ?? []).reduce((count, sink) => count + (sink.destinations?.length ?? 0), 0);
            const sampling = channel.sampling;
            const samplingPercent = sampling?.counters.totalRequests
              ? `${((sampling.counters.sampledResponses / sampling.counters.totalRequests) * 100).toFixed(1)}%`
              : '—';

            return deps.card(
              title,
              deps.h(
                'div',
                { className: 'kv-list' },
                deps.kvRow('Local Mode', channel.local?.mode ?? 'N/A'),
                deps.kvRow('HTTP Outputs', String(httpCount)),
                deps.kvRow('OTLP Outputs', String(otlpCount)),
                deps.kvRow('Sinks', String(sinkCount)),
                deps.kvRow('Processors', `${channel.processors?.length ?? 0} active`),
                sampling
                  ? deps.h(
                    'div',
                    { style: { marginTop: '8px', paddingTop: '8px', borderTop: '1px solid var(--border-light)', fontSize: '12px' } },
                    deps.h(
                      'div',
                      { style: { fontWeight: '600', marginBottom: '4px', color: 'var(--text-secondary)' } },
                      'Sampling',
                    ),
                    deps.kvRow(
                      'Rates',
                      `success=${sampling.policy.successRate} error=${sampling.policy.errorRate} slow=${sampling.policy.slowRequests.rate}`,
                    ),
                    deps.kvRow('Slow Threshold', `${sampling.policy.slowRequests.thresholdMs}ms`),
                    deps.kvRow('Total Evaluated', String(sampling.counters.totalRequests)),
                    deps.kvRow(
                      'Sampled',
                      `${sampling.counters.sampledResponses} (${samplingPercent})`,
                    ),
                    deps.kvRow(
                      'Dropped',
                      `success=${sampling.counters.droppedBySuccessRate} error=${sampling.counters.droppedByErrorRate} slow=${sampling.counters.droppedBySlowRate}`,
                    ),
                  )
                  : null,
              ),
            );
          }),
        ),
      )
      : null,
  );
}

export function getDashboardPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Dashboard ── */
const countDashboardDestinations=${countDashboardDestinations.toString()};
const renderDashboardPage=${renderDashboardPage.toString()};
registerReactivePage('dashboard',function(){
  let deps=createReactivePageDeps({h:h,html:html});
  let createDashboardComponent=component(function(){
    return renderDashboardPage(getUiState(),deps);
  },{});
  let dashboardComponent=createDashboardComponent({});
  dashboardComponent.onCleanup(operatorUiStore.subscribe(function(state){
    return[state.health,state.plugin,state.rules];
  },function(){
    dashboardComponent.update();
  }));
  return dashboardComponent;
});`);
}
