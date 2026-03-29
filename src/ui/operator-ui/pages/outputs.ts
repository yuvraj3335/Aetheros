import type { OperatorUiAppState } from '../app-state.js';
import {
  renderUiReuseTags,
  renderUiRoutingTags,
  renderUiSecretPostureCell,
  renderUiSecretSummarySection,
  renderUiTableCard,
} from '../components/library.js';
import type { ReactivePageDeps } from '../framework/page-deps.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

declare let showAddDest: boolean;
declare function navigate(): void;
declare function renderAddDestForm(): string;

type OutputRowRecord = Record<string, unknown> & {
  _channel: string;
  _sinkId?: string;
  _sinkType?: string;
  _sinkProfile?: string;
};

function collectDestinationSecretEntries(runtime: NonNullable<NonNullable<OperatorUiAppState['plugin']>['runtime']>) {
  const entries: Array<{ label: string; posture: Record<string, unknown> | null | undefined }> = [];

  (['default', 'audit'] as const).forEach((channelName) => {
    const channel = runtime.channels?.[channelName];
    if (!channel) {
      return;
    }

    (channel.remote?.http?.destinations ?? []).forEach((destination) => {
      const destinationRecord = destination as unknown as Record<string, unknown>;
      if (destinationRecord.secretPosture) {
        entries.push({
          label: `${channelName.toUpperCase()} HTTP ${String(destinationRecord.id ?? 'destination')}`,
          posture: destinationRecord.secretPosture as Record<string, unknown>,
        });
      }
    });

    (channel.remote?.otlp?.destinations ?? []).forEach((destination) => {
      const destinationRecord = destination as unknown as Record<string, unknown>;
      if (destinationRecord.secretPosture) {
        entries.push({
          label: `${channelName.toUpperCase()} OTLP ${String(destinationRecord.id ?? 'destination')}`,
          posture: destinationRecord.secretPosture as Record<string, unknown>,
        });
      }
    });

    (channel.remote?.sinks ?? []).forEach((sink) => {
      (sink.destinations ?? []).forEach((destination) => {
        const destinationRecord = destination as unknown as Record<string, unknown>;
        if (destinationRecord.secretPosture) {
          entries.push({
            label: `${channelName.toUpperCase()} Sink ${String(sink.id ?? 'sink')} / ${String(destinationRecord.id ?? destinationRecord.url ?? 'destination')}`,
            posture: destinationRecord.secretPosture as Record<string, unknown>,
          });
        }
      });
    });
  });

  return entries;
}

function isAddDestinationOpen(): boolean {
  return typeof showAddDest !== 'undefined' ? showAddDest : false;
}

function setFormActive(value: boolean): void {
  if (typeof globalThis !== 'undefined') {
    (globalThis as unknown as Record<string, unknown>).formActive = value;
  }
}

function collectOutputs(state: OperatorUiAppState) {
  const runtime = state.plugin?.runtime;
  const http: OutputRowRecord[] = [];
  const otlp: OutputRowRecord[] = [];
  const sinks: OutputRowRecord[] = [];

  (['default', 'audit'] as const).forEach((channelName) => {
    const channel = runtime?.channels?.[channelName];
    if (!channel) {
      return;
    }

    (channel.remote?.http?.destinations ?? []).forEach((destination) => {
      http.push({
        ...(destination as unknown as Record<string, unknown>),
        _channel: channelName,
      });
    });

    (channel.remote?.otlp?.destinations ?? []).forEach((destination) => {
      otlp.push({
        ...(destination as unknown as Record<string, unknown>),
        _channel: channelName,
      });
    });

    (channel.remote?.sinks ?? []).forEach((sink) => {
      (sink.destinations ?? []).forEach((destination) => {
        sinks.push({
          ...(destination as Record<string, unknown>),
          _channel: channelName,
          _sinkId: sink.id,
          _sinkType: sink.type,
          _sinkProfile: sink.profile,
        });
      });
    });
  });

  return { http, otlp, sinks };
}

export function renderOutputsPage(state: OperatorUiAppState, deps: ReactivePageDeps) {
  const runtime = state.plugin?.runtime;
  const outputs = collectOutputs(state);
  const secretHealth = runtime?.secretReferenceHealth as {
    destinations?: {
      summary?: Record<string, unknown>;
    };
  } | undefined;

  return deps.h(
    'div',
    { className: 'outputs-page' },
    deps.h(
      'div',
      { className: 'page-header', style: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px' } },
      deps.h(
        'div',
        null,
        deps.h('h1', null, 'Outputs'),
        deps.h('p', { className: 'page-subtitle' }, 'All remote HTTP, OTLP, and sink destinations across channels.'),
      ),
      !isAddDestinationOpen()
        ? deps.actionButton('Add Destination', {
          tone: 'primary',
          onClick: () => {
            showAddDest = true;
            setFormActive(true);
            navigate();
          },
        })
        : null,
    ),
    isAddDestinationOpen()
      ? deps.html([renderAddDestForm()])
      : !runtime?.channels
      ? deps.emptyState('No output data available.')
      : deps.h(
        'div',
        null,
        renderUiSecretSummarySection(
          deps,
          'Credential Posture',
          secretHealth?.destinations?.summary ?? null,
          collectDestinationSecretEntries(runtime),
        ),
        !outputs.http.length && !outputs.otlp.length && !outputs.sinks.length
          ? deps.emptyState('No remote outputs configured. Logs are being written locally only.')
          : null,
        renderUiTableCard(
          deps,
          `HTTP Destinations (${outputs.http.length})`,
          [
            { key: 'id', label: 'ID', className: 'mono' },
            { key: 'channel', label: 'Channel' },
            { key: 'url', label: 'URL' },
            { key: 'profile', label: 'Profile' },
            { key: 'credentials', label: 'Credential Posture' },
            { key: 'health', label: 'Health' },
            { key: 'queue', label: 'Queue' },
            { key: 'sent', label: 'Sent' },
            { key: 'dropped', label: 'Dropped' },
            { key: 'reuse', label: 'Reuse' },
            { key: 'routing', label: 'Routing' },
          ],
          outputs.http.map((destination) => ({
            key: String(destination.id ?? destination.url ?? destination._channel),
            cells: {
              id: deps.code(String(destination.id ?? '-')),
              channel: deps.badge(destination._channel, 'info'),
              url: deps.code(String(destination.url ?? '-')),
              profile: destination.profile ? deps.badge(String(destination.profile), null) : '-',
              credentials: renderUiSecretPostureCell(deps, destination.secretPosture as Record<string, unknown> | null | undefined),
              health: deps.healthBadge(destination.health as string | null | undefined),
              queue: `${deps.fmtN(destination.queueSize as number | null | undefined)}/${deps.fmtN(destination.queueCapacity as number | null | undefined)}`,
              sent: deps.fmtN(destination.sentEvents as number | null | undefined),
              dropped: deps.fmtN(destination.droppedEvents as number | null | undefined),
              reuse: renderUiReuseTags(deps, destination),
              routing: renderUiRoutingTags(deps, destination.routing as Record<string, unknown> | null | undefined),
            },
          })),
          { emptyMessage: 'No HTTP destinations configured.' },
        ),
        renderUiTableCard(
          deps,
          `OTLP Destinations (${outputs.otlp.length})`,
          [
            { key: 'id', label: 'ID', className: 'mono' },
            { key: 'channel', label: 'Channel' },
            { key: 'url', label: 'URL' },
            { key: 'protocol', label: 'Protocol' },
            { key: 'credentials', label: 'Credential Posture' },
            { key: 'health', label: 'Health' },
            { key: 'queue', label: 'Queue' },
            { key: 'sent', label: 'Sent' },
            { key: 'reuse', label: 'Reuse' },
            { key: 'routing', label: 'Routing' },
          ],
          outputs.otlp.map((destination) => ({
            key: String(destination.id ?? destination.url ?? destination._channel),
            cells: {
              id: deps.code(String(destination.id ?? '-')),
              channel: deps.badge(destination._channel, 'info'),
              url: deps.code(String(destination.url ?? '-')),
              protocol: destination.protocol ? deps.badge(String(destination.protocol), null) : '-',
              credentials: renderUiSecretPostureCell(deps, destination.secretPosture as Record<string, unknown> | null | undefined),
              health: deps.healthBadge(destination.health as string | null | undefined),
              queue: `${deps.fmtN(destination.queueSize as number | null | undefined)}/${deps.fmtN(destination.queueCapacity as number | null | undefined)}`,
              sent: deps.fmtN(destination.sentEvents as number | null | undefined),
              reuse: renderUiReuseTags(deps, destination),
              routing: renderUiRoutingTags(deps, destination.routing as Record<string, unknown> | null | undefined),
            },
          })),
          { emptyMessage: 'No OTLP destinations configured.' },
        ),
        renderUiTableCard(
          deps,
          `Sink Destinations (${outputs.sinks.length})`,
          [
            { key: 'destination', label: 'Destination', className: 'mono' },
            { key: 'channel', label: 'Channel' },
            { key: 'sink', label: 'Sink', className: 'mono' },
            { key: 'type', label: 'Type' },
            { key: 'profile', label: 'Profile' },
            { key: 'credentials', label: 'Credential Posture' },
            { key: 'health', label: 'Health' },
            { key: 'queue', label: 'Queue' },
            { key: 'reuse', label: 'Reuse' },
            { key: 'routing', label: 'Routing' },
          ],
          outputs.sinks.map((destination) => ({
            key: String(destination.id ?? destination.url ?? destination._sinkId ?? destination._channel),
            cells: {
              destination: deps.code(String(destination.id ?? destination.url ?? '-')),
              channel: deps.badge(destination._channel, 'info'),
              sink: deps.code(String(destination._sinkId ?? '-')),
              type: String(destination._sinkType ?? '-'),
              profile: destination._sinkProfile ? deps.badge(String(destination._sinkProfile), null) : '-',
              credentials: renderUiSecretPostureCell(deps, destination.secretPosture as Record<string, unknown> | null | undefined),
              health: destination.health
                ? deps.healthBadge(destination.health as string | null | undefined)
                : deps.badge('N/A', 'muted'),
              queue: destination.queueSize !== undefined
                ? `${deps.fmtN(destination.queueSize as number | null | undefined)}/${deps.fmtN(destination.queueCapacity as number | null | undefined)}`
                : '-',
              reuse: renderUiReuseTags(deps, destination),
              routing: renderUiRoutingTags(deps, destination.routing as Record<string, unknown> | null | undefined),
            },
          })),
          { emptyMessage: 'No sink destinations configured.' },
        ),
      ),
  );
}

export function getOutputsPageScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Outputs ── */
const renderOutputsPage=${renderOutputsPage.toString()};
registerStoreReactivePage('outputs',function(){
  let deps=createReactivePageDeps({h:h,html:html});
  return renderOutputsPage(getUiState(),deps);
},{
  select:function(state){return[state.plugin];},
  afterRender:function(){if(showAddDest)bindForms();}
});`);
}
