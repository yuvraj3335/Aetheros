import type { OperatorUiAppState } from '../app-state.js';
import type { ReactivePageDeps } from '../framework/page-deps.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

export interface DeliveryPageActions {
  runRuntimeAction(action: string, payload: Record<string, unknown>, button?: unknown): unknown;
}

export function renderDeliveryPage(
  state: OperatorUiAppState,
  deps: ReactivePageDeps,
  actions: DeliveryPageActions,
) {
  const runtime = state.plugin?.runtime;
  const deliveryHealth = runtime?.deliveryHealth;
  const alertSummary = state.alerts?.summary ?? null;

  function renderDestinationCard(
    channelName: 'default' | 'audit',
    transport: string,
    destination: Record<string, unknown>,
    sinkId?: string,
  ) {
    const destinationId = String(destination.id ?? destination.url ?? 'destination');
    const health = typeof destination.health === 'string' ? destination.health : 'unknown';
    const queueUtilization = destination.queueUtilizationPct as number | null | undefined;
    const spillover = destination.spillover as Record<string, unknown> | undefined;

    const reusableTags = [];
    if (destination.template) {
      reusableTags.push(deps.badge(`template:${String(destination.template)}`, 'info'));
    }
    if (destination.defaultsApplied) {
      reusableTags.push(deps.badge('defaults', 'info'));
    }

    const actionPayload = {
      channel: channelName,
      transport: sinkId ? undefined : transport,
      destinationId,
      sinkId,
    };

    const actionButtons = [
      destination.paused
        ? deps.actionButton('resume', {
          tone: 'success',
          onClick: (event) => actions.runRuntimeAction('resume', actionPayload, event?.currentTarget),
        })
        : deps.actionButton('pause', {
          tone: 'warning',
          onClick: (event) => actions.runRuntimeAction('pause', actionPayload, event?.currentTarget),
        }),
      deps.actionButton('flush', {
        tone: 'primary',
        onClick: (event) => actions.runRuntimeAction('flush', actionPayload, event?.currentTarget),
      }),
      deps.actionButton('test', {
        onClick: (event) => actions.runRuntimeAction('test', actionPayload, event?.currentTarget),
      }),
    ];

    if (spillover?.enabled && Number(spillover.storedItems ?? 0) > 0) {
      actionButtons.push(
        deps.actionButton('replay', {
          tone: 'success',
          onClick: (event) => actions.runRuntimeAction('replay', actionPayload, event?.currentTarget),
        }),
        deps.actionButton('purge', {
          tone: 'error',
          onClick: (event) => actions.runRuntimeAction('purge', actionPayload, event?.currentTarget),
        }),
      );
    }

    return deps.card(
      destinationId,
      deps.h(
        'div',
        null,
        deps.h(
          'div',
          { className: 'grid-2' },
          deps.h(
            'div',
            null,
            deps.h(
              'div',
              { className: 'kv-list' },
              deps.kvRow('Transport', sinkId ? `${transport} / ${sinkId}` : transport),
              destination.url ? deps.kvRow('URL', deps.code(String(destination.url))) : null,
              destination.profile ? deps.kvRow('Profile', String(destination.profile)) : null,
              deps.kvRow('Health', deps.healthBadge(health)),
              deps.kvRow('Reusable Config', reusableTags.length ? reusableTags : deps.h('span', { className: 'text-muted' }, 'direct')),
              deps.kvRow('In-Flight', deps.fmtN(destination.inFlight as number | null | undefined)),
              deps.kvRow(
                'Queue',
                `${deps.fmtN(destination.queueSize as number | null | undefined)} / ${deps.fmtN(destination.queueCapacity as number | null | undefined)} (${deps.fmtPct(queueUtilization)})`,
              ),
              deps.kvRow('Queue Bytes', deps.fmtB(destination.queuedBytes as number | null | undefined)),
            ),
          ),
          deps.h(
            'div',
            null,
            deps.h(
              'div',
              { className: 'kv-list' },
              deps.kvRow('Accepted', deps.fmtN(destination.acceptedEvents as number | null | undefined)),
              deps.kvRow('Sent', deps.fmtN(destination.sentEvents as number | null | undefined)),
              deps.kvRow('Dropped', deps.fmtN(destination.droppedEvents as number | null | undefined)),
              deps.kvRow('Filtered', deps.fmtN(destination.filteredEvents as number | null | undefined)),
              deps.kvRow('Failures', deps.fmtN(destination.consecutiveFailures as number | null | undefined)),
              destination.lastErrorAt ? deps.kvRow('Last Error', deps.fmtTime(String(destination.lastErrorAt))) : null,
              destination.lastError
                ? deps.kvRow('Error', deps.h('span', { className: 'text-error', style: { fontSize: '11px' } }, String(destination.lastError)))
                : null,
            ),
          ),
        ),
        spillover
          ? deps.h(
            'div',
            { style: { marginTop: '14px', paddingTop: '14px', borderTop: '1px solid var(--border-light)' } },
            deps.h(
              'strong',
              { style: { fontSize: '12px', color: 'var(--text-secondary)' } },
              'Spillover',
            ),
            deps.h(
              'div',
              { className: 'kv-list', style: { marginTop: '8px' } },
              deps.kvRow('Enabled', spillover.enabled ? 'Yes' : 'No'),
              spillover.enabled
                ? [
                  deps.kvRow(
                    'Stored',
                    `${deps.fmtN(spillover.storedItems as number | null | undefined)} items / ${deps.fmtB(spillover.storedBytes as number | null | undefined)}`,
                  ),
                  deps.kvRow('Utilization', deps.fmtPct(spillover.utilizationPct as number | null | undefined)),
                  deps.kvRow('Replaying', spillover.replaying ? 'Yes' : 'No'),
                  deps.kvRow('Spooled', deps.fmtN(spillover.spooledEvents as number | null | undefined)),
                  deps.kvRow('Replayed', deps.fmtN(spillover.replayedEvents as number | null | undefined)),
                  deps.kvRow('Purged', deps.fmtN(spillover.purgedEvents as number | null | undefined)),
                ]
                : null,
            ),
          )
          : null,
        deps.h('div', { className: 'action-bar' }, actionButtons),
      ),
      deps.join([
        deps.healthBadge(health),
        destination.paused ? deps.badge('paused', 'info') : null,
      ]),
    );
  }

  function renderChannel(channelName: 'default' | 'audit') {
    const channel = runtime?.channels?.[channelName];
    if (!channel) {
      return null;
    }

    const destinations: Array<{ destination: Record<string, unknown>; transport: string; sinkId?: string }> = [];
    (channel.remote?.http?.destinations ?? []).forEach((destination) => {
      destinations.push({ destination: destination as unknown as Record<string, unknown>, transport: 'http' });
    });
    (channel.remote?.otlp?.destinations ?? []).forEach((destination) => {
      destinations.push({ destination: destination as unknown as Record<string, unknown>, transport: 'otlp' });
    });
    (channel.remote?.sinks ?? []).forEach((sink) => {
      (sink.destinations ?? []).forEach((destination) => {
        destinations.push({
          destination: destination as unknown as Record<string, unknown>,
          transport: 'sinks',
          sinkId: sink.id,
        });
      });
    });

    const reusableDelivery = channel.delivery?.template
      ? deps.badge(String(channel.delivery.template), 'info')
      : deps.h('span', { className: 'text-muted' }, 'direct');

    return deps.section(
      `${channelName.charAt(0).toUpperCase()}${channelName.slice(1)} Channel Destinations`,
      deps.h(
        'div',
        null,
        deps.card(
          'Delivery Template',
          deps.h('div', { className: 'kv-list' }, deps.kvRow('Reusable Delivery Config', reusableDelivery)),
        ),
        destinations.length
          ? destinations.map((entry) => renderDestinationCard(channelName, entry.transport, entry.destination, entry.sinkId))
          : deps.emptyState('No remote destinations in this channel.'),
      ),
    );
  }

  return deps.h(
    'div',
    { className: 'delivery-page' },
    deps.pageHeader('Delivery & Controls', 'Monitor delivery health and execute runtime control actions.'),
    !deliveryHealth
      ? deps.emptyState('No delivery health data available.')
      : deps.h(
        'div',
        null,
        deps.h(
          'div',
          { className: 'metric-grid' },
          deps.metricCard('Overall Health', deps.healthBadge(deliveryHealth.overallHealth), deps.pressureBadge(deliveryHealth.pressure)),
          alertSummary
            ? deps.metricCard(
              'Threshold Posture',
              deps.thresholdStatusBadge(alertSummary.status),
              `${alertSummary.activeAlerts} active alerts`,
              alertSummary.status === 'critical'
                ? 'error'
                : alertSummary.status === 'warning'
                  ? 'warning'
                  : 'success',
            )
            : null,
          alertSummary
            ? deps.metricCard(
              'Alert Noise',
              alertSummary.noisy ? deps.badge('noisy', 'warning') : deps.h('span', { className: 'text-muted' }, 'quiet'),
              alertSummary.noisy
                ? `${deps.fmtN(alertSummary.noisyTransitions)} transitions in 15m`
                : 'stable posture',
              alertSummary.noisy ? 'warning' : 'muted',
            )
            : null,
          ['default', 'audit'].map((channelName) => {
            const summary = deliveryHealth.channels?.[channelName as 'default' | 'audit'];
            if (!summary) {
              return null;
            }
            return deps.metricCard(
              `${channelName.charAt(0).toUpperCase()}${channelName.slice(1)} Channel`,
              deps.healthBadge(summary.overallHealth),
              deps.pressureBadge(summary.pressure),
            );
          }),
        ),
        alertSummary?.observed
          ? deps.card(
            'Threshold Guidance',
            deps.h(
              'div',
              { className: 'kv-list' },
              (alertSummary.guidance ?? []).slice(0, 3).map((message, index) => deps.kvRow(index === 0 ? 'Guidance' : '', String(message))),
              deps.kvRow('Workflow', deps.actionButton('Open Metrics & Alerts', { href: '#metrics', tone: 'primary' })),
            ),
          )
          : null,
        runtime?.spilloverOperations
          ? deps.card(
            'Spillover Ops Center',
            deps.h(
              'div',
              { className: 'grid-2' },
              deps.h(
                'div',
                null,
                deps.h(
                  'div',
                  { className: 'kv-list' },
                  deps.kvRow('Status', deps.spillBadge(runtime.spilloverOperations.summary?.status as string | null | undefined)),
                  deps.kvRow('Backlogged Destinations', deps.fmtN(runtime.spilloverOperations.summary?.backloggedDestinations as number | null | undefined)),
                  deps.kvRow('Spooled Events', deps.fmtN(runtime.spilloverOperations.summary?.totalSpooledItems as number | null | undefined)),
                ),
              ),
              deps.h(
                'div',
                null,
                deps.h(
                  'p',
                  { style: { color: 'var(--text-secondary)', fontSize: '13px', margin: '0 0 12px' } },
                  'Open the dedicated operations workflow for backlog age, retention posture, provenance, and targeted recovery actions.',
                ),
                deps.actionButton('Open Spillover Ops', { href: '#spillover', tone: 'primary' }),
              ),
            ),
          )
          : null,
        renderChannel('default'),
        renderChannel('audit'),
      ),
  );
}

export function getDeliveryPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Delivery & Controls ── */
const renderDeliveryPage=${renderDeliveryPage.toString()};
registerReactivePage('delivery',function(){
  let deps=createReactivePageDeps({h:h,html:html});
  let actions={runRuntimeAction:runRuntimeAction};
  let createDeliveryComponent=component(function(){
    return renderDeliveryPage(getUiState(),deps,actions);
  },{});
  let deliveryComponent=createDeliveryComponent({});
  deliveryComponent.onCleanup(operatorUiStore.subscribe(function(state){
    return[state.plugin,state.alerts];
  },function(){
    deliveryComponent.update();
  }));
  return deliveryComponent;
});`);
}
