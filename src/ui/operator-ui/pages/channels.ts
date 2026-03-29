import type { OperatorUiAppState } from '../app-state.js';
import {
  renderUiBadgeList,
  renderUiReuseTags,
  renderUiRoutingTags,
  renderUiTableCard,
} from '../components/library.js';
import type { ReactivePageDeps } from '../framework/page-deps.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

type ChannelName = 'default' | 'audit';

function transportRows(
  deps: ReactivePageDeps,
  transport: Record<string, unknown> | null | undefined,
) {
  const destinations = Array.isArray(transport?.destinations)
    ? transport.destinations as Array<Record<string, unknown>>
    : [];

  return destinations.map((destination, index) => ({
    key: `${String(destination.id ?? destination.url ?? index)}`,
    cells: {
      id: deps.code(String(destination.id ?? destination.url ?? '-')),
      endpoint: destination.url ? deps.code(String(destination.url)) : deps.code(String(destination.protocol ?? '-')),
      health: deps.healthBadge(destination.health as string | null | undefined),
      queue: `${deps.fmtN(destination.queueSize as number | null | undefined)}/${deps.fmtN(destination.queueCapacity as number | null | undefined)}`,
      reuse: renderUiReuseTags(deps, destination),
      routing: renderUiRoutingTags(deps, destination.routing as Record<string, unknown> | null | undefined),
    },
  }));
}

function sinkRows(
  deps: ReactivePageDeps,
  sink: Record<string, unknown>,
) {
  const destinations = Array.isArray(sink.destinations)
    ? sink.destinations as Array<Record<string, unknown>>
    : [];

  return destinations.map((destination, index) => ({
    key: `${String(destination.id ?? destination.url ?? index)}`,
    cells: {
      destination: deps.code(String(destination.id ?? destination.url ?? '-')),
      health: destination.health
        ? deps.healthBadge(destination.health as string | null | undefined)
        : deps.badge('N/A', 'muted'),
      queue: destination.queueSize !== undefined
        ? `${deps.fmtN(destination.queueSize as number | null | undefined)}/${deps.fmtN(destination.queueCapacity as number | null | undefined)}`
        : '-',
      reuse: renderUiReuseTags(deps, destination),
      routing: renderUiRoutingTags(
        deps,
        (destination.routing as Record<string, unknown> | null | undefined)
          ?? (sink.routing as Record<string, unknown> | null | undefined),
      ),
    },
  }));
}

function renderChannelSection(state: OperatorUiAppState, deps: ReactivePageDeps, channelName: ChannelName) {
  const channel = state.plugin?.runtime?.channels?.[channelName];
  const title = `${channelName.charAt(0).toUpperCase()}${channelName.slice(1)} Channel`;

  if (!channel) {
    return deps.section(title, deps.card(title, deps.emptyState('Not configured')));
  }

  const delivery = channel.delivery;
  const enrichment = channel.enrichment;
  const remote = channel.remote;
  const processors = channel.processors ?? [];
  const staticFields = enrichment?.staticFields ?? {};
  const staticFieldTags = Object.entries(staticFields).map(([key, value]) => `${key}=${String(value)}`);
  const processorTags = processors.map((processor) => {
    const processorRecord = processor as unknown as Record<string, unknown>;
    const resolvedFrom = processorRecord.resolvedFrom as Record<string, unknown> | undefined;
    if (resolvedFrom?.enrichmentProfile) {
      return `${String(processorRecord.type ?? processorRecord.id ?? 'processor')} (profile: ${String(resolvedFrom.enrichmentProfile)})`;
    }
    if (resolvedFrom?.templateChain) {
      return `${String(processorRecord.type ?? processorRecord.id ?? 'processor')} (template: ${String(resolvedFrom.templateChain)})`;
    }
    return String(processorRecord.type ?? processorRecord.id ?? 'processor');
  });

  return deps.section(
    title,
    deps.h(
      'div',
      null,
      deps.card(
        'Runtime Summary',
        deps.h(
          'div',
          { className: 'kv-list' },
          deps.kvRow('Local Mode', channel.local?.mode ?? 'N/A'),
          deps.kvRow('Channel Health', deps.healthBadge(channel.remote?.summary?.overallHealth as string | null | undefined)),
          deps.kvRow('Pressure', channel.remote?.summary?.pressure ? deps.pressureBadge(channel.remote.summary.pressure) : deps.h('span', { className: 'text-muted' }, 'idle')),
          delivery?.template
            ? deps.kvRow('Delivery Template', renderUiReuseTags(deps, { template: delivery.template }))
            : null,
          delivery?.queue
            ? deps.kvRow(
              'Queue Capacity',
              `${deps.fmtN(delivery.queue.maxItems as number | null | undefined)} items / ${deps.fmtB(delivery.queue.maxBytes as number | null | undefined)}`,
            )
            : null,
          delivery?.batch
            ? deps.kvRow(
              'Batch',
              `${deps.fmtN(delivery.batch.maxItems as number | null | undefined)} items / ${deps.fmtN(delivery.batch.flushIntervalMs as number | null | undefined)}ms`,
            )
            : null,
          delivery?.spillover
            ? deps.kvRow(
              'Spillover',
              delivery.spillover.enabled
                ? `Enabled (${deps.fmtB(delivery.spillover.maxBytes as number | null | undefined)})`
                : 'Disabled',
            )
            : null,
          enrichment?.profiles?.length
            ? deps.kvRow('Enrichment Profiles', renderUiBadgeList(deps, enrichment.profiles))
            : null,
          staticFieldTags.length
            ? deps.kvRow('Static Fields', renderUiBadgeList(deps, staticFieldTags))
            : null,
          processorTags.length
            ? deps.kvRow('Processors', renderUiBadgeList(deps, processorTags))
            : deps.kvRow('Processors', deps.h('span', { className: 'text-muted' }, 'none')),
        ),
      ),
      renderUiTableCard(
        deps,
        'HTTP Destinations',
        [
          { key: 'id', label: 'ID', className: 'mono' },
          { key: 'endpoint', label: 'Endpoint' },
          { key: 'health', label: 'Health' },
          { key: 'queue', label: 'Queue' },
          { key: 'reuse', label: 'Reuse' },
          { key: 'routing', label: 'Routing' },
        ],
        transportRows(deps, remote?.http as unknown as Record<string, unknown> | null | undefined),
        { emptyMessage: 'No HTTP destinations configured in this channel.' },
      ),
      renderUiTableCard(
        deps,
        'OTLP Destinations',
        [
          { key: 'id', label: 'ID', className: 'mono' },
          { key: 'endpoint', label: 'Endpoint' },
          { key: 'health', label: 'Health' },
          { key: 'queue', label: 'Queue' },
          { key: 'reuse', label: 'Reuse' },
          { key: 'routing', label: 'Routing' },
        ],
        transportRows(deps, remote?.otlp as unknown as Record<string, unknown> | null | undefined),
        { emptyMessage: 'No OTLP destinations configured in this channel.' },
      ),
      (remote?.sinks ?? []).map((sink) => {
        const sinkRecord = sink as unknown as Record<string, unknown>;
        return renderUiTableCard(
          deps,
          `Sink: ${String(sinkRecord.id ?? 'unknown')} (${String(sinkRecord.type ?? '?')})${sinkRecord.profile ? ` / ${String(sinkRecord.profile)}` : ''}`,
          [
            { key: 'destination', label: 'Destination', className: 'mono' },
            { key: 'health', label: 'Health' },
            { key: 'queue', label: 'Queue' },
            { key: 'reuse', label: 'Reuse' },
            { key: 'routing', label: 'Routing' },
          ],
          sinkRows(deps, sinkRecord),
          { emptyMessage: 'No sink destinations configured for this sink.' },
        );
      }),
    ),
  );
}

export function renderChannelsPage(state: OperatorUiAppState, deps: ReactivePageDeps) {
  if (!state.plugin?.runtime?.channels) {
    return deps.h(
      'div',
      { className: 'channels-page' },
      deps.pageHeader('Channels', 'Default and audit logging channel runtime state.'),
      deps.emptyState('No channel data available. Is the logging plugin enabled?'),
    );
  }

  return deps.h(
    'div',
    { className: 'channels-page' },
    deps.pageHeader('Channels', 'Default and audit logging channel runtime state.'),
    renderChannelSection(state, deps, 'default'),
    renderChannelSection(state, deps, 'audit'),
  );
}

export function getChannelsPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Channels ── */
const renderChannelsPage=${renderChannelsPage.toString()};
registerStoreReactivePage('channels',function(){
  let deps=createReactivePageDeps({h:h,html:html});
  return renderChannelsPage(getUiState(),deps);
},{select:function(state){return[state.plugin];}});`);
}
