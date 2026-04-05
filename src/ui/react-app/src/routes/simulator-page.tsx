import { useMutation, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { asConfigSnapshot, configQueryOptions, recentEventsQueryOptions } from '../lib/api.js';
import { cn, formatNumber, parseJsonObject, safeJsonStringify } from '../lib/format.js';
import { buildSimulationTargetOptions, getLoggingConfig, parseSimulationTargetValue } from '../lib/runtime.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  DisclosureSection,
  EmptyState,
  Field,
  KeyValueList,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
  SelectInput,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { api } from '../lib/api.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
  INLINE_BADGE_LIST_CLASS,
  RUNTIME_CODE_BLOCK_CLASS,
  RUNTIME_METRIC_STRIP_CARD_CLASS,
  RUNTIME_METRIC_STRIP_CLASS,
  RUNTIME_PAGE_CLASS,
  RUNTIME_WORKSPACE_CARD_CLASS,
  SECTION_COPY_CLASS,
  SECTION_TITLE_CLASS,
  STACK_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_COPY_CLASS,
  SURFACE_SECTION_CLASS,
  SURFACE_SECTION_HEAD_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';

type SimulatorSource = 'recent' | 'sample';
type EvidenceViewId = 'target' | 'shaped' | 'canonical' | 'routing';

interface SimulatorSample {
  eventType: string;
  channel: string;
  method: string;
  path: string;
  statusCode: string;
  requestBody: string;
  responseBody: string;
  requestHeaders: string;
  responseHeaders: string;
  state: string;
}

const DEFAULT_SAMPLE: SimulatorSample = {
  eventType: 'http.response',
  channel: 'http',
  method: 'POST',
  path: '/orders',
  statusCode: '200',
  requestBody: '{\n  "customerId": "cust-123",\n  "orderId": "ord-42"\n}',
  responseBody: '{\n  "ok": true,\n  "orderId": "ord-42"\n}',
  requestHeaders: '{\n  "content-type": "application/json"\n}',
  responseHeaders: '{\n  "content-type": "application/json"\n}',
  state: '{\n  "_log.tenant": "acme"\n}',
};

interface SimulationPreview {
  source?: {
    type?: string;
    summary?: string;
    seq?: number;
    eventType?: string;
    channel?: string;
    method?: string;
    path?: string;
    statusCode?: number;
  };
  policy?: {
    schemaProfile?: string;
    enrichmentProfiles?: string[];
    processorTemplates?: string[];
    processors?: Array<{
      id?: string;
      name?: string;
      type?: string;
    }>;
    privacy?: {
      redaction?: {
        profile?: string;
        template?: string;
        headers?: string[];
        queryParams?: string[];
        bodyFields?: string[];
      };
      masking?: {
        enabled?: boolean;
        template?: string;
        builtinPatterns?: unknown[];
        customPatterns?: string[];
        maskFields?: string[];
      };
    };
  };
  baseEvent?: unknown;
  canonicalEvent?: unknown | null;
  shapedEvent?: unknown | null;
  droppedByProcessor?: unknown | null;
  routing?: unknown;
  targetPreview?: unknown | null;
}

interface SimulationRoutingEntry {
  id?: string;
  label?: string;
  transport?: string;
  matched?: boolean;
  profile?: string;
  template?: string;
}

interface EvidenceView {
  id: EvidenceViewId;
  tabLabel: string;
  stageTitle: string;
  stageSummary: string;
  value: unknown | null;
  codeClassName: string;
  emptyTitle: string;
  emptyMessage: string;
  meta: string;
}

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
}

export function SimulatorPage(): JSX.Element {
  const { pushToast } = useOperatorUiState();
  const configQuery = useQuery(configQueryOptions());
  const recentEventsQuery = useQuery(recentEventsQueryOptions(50));
  const [sourceType, setSourceType] = useState<SimulatorSource>('recent');
  const [selectedSeq, setSelectedSeq] = useState('');
  const [target, setTarget] = useState('');
  const [overrideConfig, setOverrideConfig] = useState('');
  const [sample, setSample] = useState<SimulatorSample>(DEFAULT_SAMPLE);
  const [selectedEvidenceView, setSelectedEvidenceView] = useState<EvidenceViewId>('routing');

  const loggingConfig = getLoggingConfig(asConfigSnapshot(configQuery.data));
  const targetOptions = buildSimulationTargetOptions(loggingConfig);
  const recentEvents = recentEventsQuery.data?.events ?? [];
  const recentEventsLoading = recentEventsQuery.isPending && !recentEventsQuery.data;
  const recentEventsUnavailable = recentEventsQuery.isError && !recentEventsQuery.data;
  const configLoading = configQuery.isPending && !configQuery.data;
  const configUnavailable = configQuery.isError && !configQuery.data;

  const mutation = useMutation({
    mutationFn: async () => {
      const configOverride = parseJsonObject<Record<string, unknown>>(overrideConfig, 'Config override JSON');
      const parsedTarget = parseSimulationTargetValue(target);
      if (sourceType === 'recent') {
        if (!selectedSeq) {
          throw new Error('Choose a recent event to simulate');
        }
        return await api.simulateEvent({
          source: { type: 'recent', seq: Number(selectedSeq) },
          configOverride,
          target: parsedTarget,
        });
      }

      return await api.simulateEvent({
        source: {
          type: 'sample',
          sample: {
            eventType: sample.eventType as 'http.request' | 'http.response' | 'http.error',
            channel: sample.channel === 'audit' ? 'audit' : 'http',
            request: {
              method: sample.method,
              path: sample.path,
              body: sample.requestBody || undefined,
              headers: parseJsonObject<Record<string, unknown>>(sample.requestHeaders, 'Request headers JSON'),
            },
            response: sample.eventType === 'http.request' ? undefined : {
              statusCode: parseOptionalStatusCode(sample.statusCode),
              body: sample.responseBody || undefined,
              headers: parseJsonObject<Record<string, unknown>>(sample.responseHeaders, 'Response headers JSON'),
            },
            state: parseJsonObject<Record<string, unknown>>(sample.state, 'State JSON'),
          },
        },
        configOverride,
        target: parsedTarget,
      });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Simulation failed', 'error');
    },
    onSuccess: () => {
      pushToast('Simulation preview ready', 'success');
    },
  });

  const simulation = mutation.data as SimulationPreview | undefined;
  const responseFieldsDisabled = sample.eventType === 'http.request';
  const runDisabled = mutation.isPending || (sourceType === 'recent' && (!selectedSeq || recentEventsLoading || recentEventsUnavailable));
  const routingEntries = getRoutingEntries(simulation);
  const evidenceViews = buildEvidenceViews(simulation, routingEntries);
  const activeEvidence = evidenceViews.find((view) => view.id === selectedEvidenceView) ?? evidenceViews[0];
  const matchedRouteCount = routingEntries.filter((entry) => entry.matched).length;
  const targetOptionCount = Math.max(targetOptions.length - 1, 0);
  const sourceSummary = simulation?.source?.summary ?? buildSimulationSourceSummary(simulation?.source);
  const processorCount = simulation?.policy?.processors?.length ?? 0;
  const payloadDetailsMeta = responseFieldsDisabled ? 'Request sample' : 'Request + response';

  useEffect(() => {
    setSelectedEvidenceView(getDefaultEvidenceView(simulation));
  }, [simulation]);

  const simulatorInput = (
    <Card
      {...withHelpId({
        title: simulation ? 'Adjust and rerun' : 'Simulator input',
        subtitle: simulation
          ? 'Keep the result in view while you tweak the source, target, or override config.'
          : 'Choose the source and target that should drive the preview.',
        className: cn(
          'border border-[var(--border-subtle)] bg-[hsl(0_0%_100%_/_0.9)] px-[var(--route-content-inline)] py-4 shadow-none',
          '[&_[data-slot=card-header]]:px-0 [&_[data-slot=card-content]]:px-0 [&_[data-slot=card-content]]:gap-4',
        ),
      }, 'payload-simulator')}
    >
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
        <Field {...withHelpId({ label: 'Source type' }, 'payload-simulator')}>
          <SelectInput value={sourceType} onChange={(event) => setSourceType(event.currentTarget.value as SimulatorSource)}>
            <option value="recent">Recent event</option>
            <option value="sample">Guided sample</option>
          </SelectInput>
        </Field>
        <Field
          {...withHelpId({
            label: 'Target output / template',
            hint: configUnavailable
              ? 'Current config unavailable. Routing summary is still available while PlugCore reconnects.'
              : undefined,
          }, 'payload-simulator')}
        >
          <SelectInput value={target} onChange={(event) => setTarget(event.currentTarget.value)}>
            {targetOptions.map((option) => (
              <option key={option.value} value={option.value}>{option.label}</option>
            ))}
          </SelectInput>
        </Field>
      </div>

      {sourceType === 'recent' ? (
        <Field
          {...withHelpId({
            label: 'Recent event',
            hint: recentEventsLoading
              ? 'Loading recent events…'
              : recentEventsUnavailable
                ? 'Recent event replay is unavailable until the admin API reconnects.'
                : recentEvents.length
                  ? `Pick from ${recentEvents.length} buffered event(s).`
                  : 'No recent events are buffered yet.',
          }, 'payload-simulator')}
        >
          <SelectInput
            disabled={recentEventsLoading || recentEventsUnavailable || recentEvents.length === 0}
            value={selectedSeq}
            onChange={(event) => setSelectedSeq(event.currentTarget.value)}
          >
            <option value="">Choose an event</option>
            {recentEvents.map((entry) => (
              <option key={entry.seq} value={String(entry.seq)}>
                #{entry.seq} {entry.method} {entry.path} [{entry.eventType}]
              </option>
            ))}
          </SelectInput>
        </Field>
      ) : (
        <>
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
            <Field {...withHelpId({ label: 'Event type' }, 'payload-simulator')}>
              <SelectInput value={sample.eventType} onChange={(event) => setSample((current) => ({ ...current, eventType: event.currentTarget.value }))}>
                <option value="http.request">http.request</option>
                <option value="http.response">http.response</option>
                <option value="http.error">http.error</option>
              </SelectInput>
            </Field>
            <Field {...withHelpId({ label: 'Channel' }, 'payload-simulator')}>
              <SelectInput value={sample.channel} onChange={(event) => setSample((current) => ({ ...current, channel: event.currentTarget.value }))}>
                <option value="http">default</option>
                <option value="audit">audit</option>
              </SelectInput>
            </Field>
            <Field {...withHelpId({ label: 'Method' }, 'payload-simulator')}>
              <TextInput value={sample.method} onChange={(event) => setSample((current) => ({ ...current, method: event.currentTarget.value }))} />
            </Field>
            <Field {...withHelpId({ label: 'Path' }, 'payload-simulator')}>
              <TextInput value={sample.path} onChange={(event) => setSample((current) => ({ ...current, path: event.currentTarget.value }))} />
            </Field>
            <Field
              {...withHelpId({
                label: 'Status code',
                hint: responseFieldsDisabled ? 'Ignored for request samples.' : 'Use an HTTP status code for response and error samples.',
              }, 'payload-simulator')}
            >
              <TextInput
                disabled={responseFieldsDisabled}
                inputMode="numeric"
                placeholder="200"
                value={sample.statusCode}
                onChange={(event) => setSample((current) => ({ ...current, statusCode: event.currentTarget.value }))}
              />
            </Field>
          </div>

          <DisclosureSection
            key={`simulator-payload-details-${simulation ? 'result' : 'empty'}`}
            className={SURFACE_SECTION_CLASS}
            panelClassName={STACK_CLASS}
            title="Payload details"
            summary="Headers, bodies, and runtime state stay available here without crowding the main evaluation surface."
            meta={payloadDetailsMeta}
            defaultOpen={!simulation}
            openLabel="Show payload details"
            closeLabel="Hide payload details"
          >
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
              <Field {...withHelpId({ label: 'Request headers JSON' }, 'payload-simulator')}>
                <TextArea rows={4} value={sample.requestHeaders} onChange={(event) => setSample((current) => ({ ...current, requestHeaders: event.currentTarget.value }))} />
              </Field>
              <Field
                {...withHelpId({
                  label: 'Response headers JSON',
                  hint: responseFieldsDisabled ? 'Ignored for request samples.' : undefined,
                }, 'payload-simulator')}
              >
                <TextArea
                  disabled={responseFieldsDisabled}
                  rows={4}
                  value={sample.responseHeaders}
                  onChange={(event) => setSample((current) => ({ ...current, responseHeaders: event.currentTarget.value }))}
                />
              </Field>
              <Field {...withHelpId({ label: 'State JSON' }, 'payload-simulator')}>
                <TextArea rows={4} value={sample.state} onChange={(event) => setSample((current) => ({ ...current, state: event.currentTarget.value }))} />
              </Field>
            </div>
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(220px,1fr))]">
              <Field {...withHelpId({ label: 'Request body' }, 'payload-simulator')}>
                <TextArea rows={5} value={sample.requestBody} onChange={(event) => setSample((current) => ({ ...current, requestBody: event.currentTarget.value }))} />
              </Field>
              <Field
                {...withHelpId({
                  label: 'Response body',
                  hint: responseFieldsDisabled ? 'Ignored for request samples.' : undefined,
                }, 'payload-simulator')}
              >
                <TextArea
                  disabled={responseFieldsDisabled}
                  rows={5}
                  value={sample.responseBody}
                  onChange={(event) => setSample((current) => ({ ...current, responseBody: event.currentTarget.value }))}
                />
              </Field>
            </div>
          </DisclosureSection>
        </>
      )}

      <DisclosureSection
        key={`simulator-override-${simulation ? 'result' : 'empty'}-${overrideConfig.trim() ? 'override' : 'persisted'}`}
        className={SURFACE_SECTION_CLASS}
        panelClassName={STACK_CLASS}
        title="Override config"
        summary="Inject a draft logging config when you want the simulator to evaluate a proposed change before you apply it."
        meta={overrideConfig.trim() ? 'Draft loaded' : 'Using persisted config'}
        defaultOpen={!simulation || overrideConfig.trim().length > 0}
        openLabel="Show override config"
        closeLabel="Hide override config"
      >
        <Field
          {...withHelpId({
            label: 'Config override JSON',
            hint: 'Optional override config to simulate a proposed change without applying it.',
          }, 'payload-simulator')}
        >
          <TextArea rows={8} value={overrideConfig} onChange={(event) => setOverrideConfig(event.currentTarget.value)} />
        </Field>
      </DisclosureSection>

      <div className={BUTTON_ROW_CLASS}>
        <Button tone="primary" disabled={runDisabled} onClick={() => mutation.mutate()}>
          Run simulation
        </Button>
      </div>
    </Card>
  );

  return (
    <OperationsPageTemplate
      className={RUNTIME_PAGE_CLASS}
      header={(
        <PageHeader
          {...withHelpId({
            title: 'Payload Simulator',
            subtitle: 'Run a recent event or a guided sample through PlugCore’s processing, shaping, and routing logic without performing real delivery.',
          }, 'payload-simulator')}
        />
      )}
      lead={simulation ? (
        <MetricGrid className={RUNTIME_METRIC_STRIP_CLASS}>
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Source"
            value={simulation.source?.type === 'recent'
              ? `Recent #${simulation.source?.seq ?? '?'}`
              : 'Guided sample'}
            detail={buildLeadSourceDetail(simulation.source)}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Primary Evidence"
            value={activeEvidence?.tabLabel ?? 'Routing summary'}
            detail={activeEvidence?.meta ?? 'Review the currently selected evidence stage.'}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Matched Routes"
            value={routingEntries.length > 0 ? `${formatNumber(matchedRouteCount)} / ${formatNumber(routingEntries.length)}` : '0'}
            detail={buildMatchedRouteDetail(routingEntries)}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Schema Profile"
            value={simulation.policy?.schemaProfile ?? 'plugcore'}
            detail={simulation.droppedByProcessor
              ? `Processor dropped the event${typeof simulation.droppedByProcessor === 'string' ? ` (${simulation.droppedByProcessor})` : ''} before emission.`
              : `${formatNumber(processorCount)} processor${processorCount === 1 ? '' : 's'} active in the simulated path`}
          />
        </MetricGrid>
      ) : (
        <MetricGrid className={cn(RUNTIME_METRIC_STRIP_CLASS, 'hidden min-[721px]:grid')}>
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Source Mode"
            value={sourceType === 'recent' ? 'Recent event' : 'Guided sample'}
            detail={sourceType === 'recent'
              ? `${formatNumber(recentEvents.length)} buffered event(s) are currently available for replay.`
              : 'Shape a request or response manually before traffic exists.'}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Replay Buffer"
            value={recentEventsUnavailable ? 'Unavailable' : formatNumber(recentEvents.length)}
            detail={recentEventsUnavailable
              ? 'The live recent-event buffer is unavailable until the admin API reconnects.'
              : recentEventsLoading
                ? 'Loading the recent-event buffer for replay.'
                : 'The simulator uses the same live buffer as Live events.'}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Preview Targets"
            value={configUnavailable ? 'Loading' : formatNumber(targetOptionCount)}
            detail={configUnavailable
              ? 'Routing-only previews remain available while PlugCore reloads config.'
              : 'Concrete outputs and reusable templates appear here when the live config exposes them.'}
          />
          <MetricCard
            className={RUNTIME_METRIC_STRIP_CARD_CLASS}
            label="Override Config"
            value={overrideConfig.trim() ? 'Loaded' : 'Off'}
            detail={overrideConfig.trim()
              ? 'The next run will simulate against the draft override JSON in the rail.'
              : 'Runs currently use the persisted config unless you add an override.'}
          />
        </MetricGrid>
      )}
      notices={(
        <>
          {configUnavailable ? (
            <Notice tone="warning">
              PlugCore could not load the current logging config. You can still run a routing summary, but output and template choices may be incomplete until the config reloads.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void configQuery.refetch()}>Retry loading config</Button>
              </div>
            </Notice>
          ) : configLoading ? (
            <Notice tone="info">
              Loading the current logging config so the simulator can offer the right outputs and templates.
            </Notice>
          ) : null}

          {sourceType === 'recent' ? (
            recentEventsUnavailable ? (
              <Notice tone="danger">
                PlugCore could not load recent events for replay. Retry the live buffer or switch to the guided sample path.
                <div className={BUTTON_ROW_CLASS}>
                  <Button onClick={() => void recentEventsQuery.refetch()}>Retry loading events</Button>
                </div>
              </Notice>
            ) : recentEventsLoading ? (
              <Notice tone="info">
                Loading recent events so you can replay a real request or response through the simulator.
              </Notice>
            ) : recentEvents.length === 0 ? (
              <Notice tone="info">
                No recent events are buffered yet. Send traffic through PlugCore or use the guided sample to preview routing.
              </Notice>
            ) : null
          ) : null}
        </>
      )}
      workspace={!simulation ? (
        <div className="grid items-start gap-5 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(15rem,17rem)]">
          <Card className={RUNTIME_WORKSPACE_CARD_CLASS}>
            <section className={SURFACE_SECTION_CLASS}>
              <div className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <p className={EYEBROW_CLASS}>Ready to simulate</p>
                  <h2 className={SECTION_TITLE_CLASS}>Replay live traffic or shape a guided sample</h2>
                  <p className={BODY_TEXT_CLASS}>
                    Choose the source on the right, then run the simulator to preview routing, canonical events,
                    schema shaping, and destination payloads without performing real delivery.
                  </p>
                </div>
              </div>
              <div className="grid gap-5 min-[960px]:grid-cols-[minmax(0,1.08fr)_minmax(0,0.92fr)]">
                <div className="grid gap-4">
                  <section className={SURFACE_SECTION_CLASS}>
                    <div className={SURFACE_COPY_CLASS}>
                      <h3 className={SECTION_TITLE_CLASS}>Promote one dominant result</h3>
                      <p className={BODY_TEXT_CLASS}>
                        Every run promotes one summary first, keeps run facts directly beneath it, and only then opens
                        the JSON evidence tabs. You never have to decode four equal-weight payload blocks before you
                        understand what PlugCore decided.
                      </p>
                    </div>
                  </section>
                  <section className={SURFACE_SECTION_CLASS}>
                    <div className={SURFACE_COPY_CLASS}>
                      <h3 className={SECTION_TITLE_CLASS}>Use it before traffic exists</h3>
                      <p className={BODY_TEXT_CLASS}>
                        Recent events reuse the same live buffer as Event Inspector. Guided samples stay useful when
                        you need to validate routing, privacy, and serialization before production traffic reaches the sidecar.
                      </p>
                    </div>
                  </section>
                </div>

                <section className={SURFACE_SECTION_CLASS}>
                  <div className={SURFACE_SECTION_HEAD_CLASS}>
                    <div className={SECTION_COPY_CLASS}>
                      <h3 className={SECTION_TITLE_CLASS}>Next run snapshot</h3>
                      <p className={TABLE_SUBTLE_CLASS}>The rail owns the input; this summary tells you what the next run will inspect.</p>
                    </div>
                  </div>
                  <KeyValueList
                    entries={buildPreviewSnapshotEntries(
                      sourceType,
                      recentEventsLoading,
                      recentEventsUnavailable,
                      recentEvents.length,
                      targetOptionCount,
                      overrideConfig.trim().length > 0,
                    )}
                  />
                </section>
              </div>
            </section>
          </Card>

          <aside className={cn(SUPPORT_RAIL_CLASS, 'min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.2rem)]')}>
            {simulatorInput}
            <section className={SURFACE_SECTION_CLASS}>
              <div className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <h3 className={SECTION_TITLE_CLASS}>What the next run checks</h3>
                  <p className={BODY_TEXT_CLASS}>
                    The simulator always returns routing evidence first, then canonical and schema-shaped payloads,
                    and finally destination-specific serialization when you choose a concrete target.
                  </p>
                </div>
              </div>
              <KeyValueList
                entries={[
                  { label: 'Summary', value: 'Source, target, and matched-route posture' },
                  { label: 'Run facts', value: 'Route, result, and routing coverage' },
                  { label: 'Evidence', value: 'Routing, canonical, schema, and target payload tabs' },
                ]}
              />
            </section>
          </aside>
        </div>
      ) : (
        <div className="grid items-start gap-5 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(15rem,17rem)]">
          <Card className={RUNTIME_WORKSPACE_CARD_CLASS}>
            <section className={SURFACE_SECTION_CLASS}>
              <div className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <p className={EYEBROW_CLASS}>Simulation result</p>
                  <h2 className={SECTION_TITLE_CLASS}>Routing and payload preview</h2>
                  <p className={BODY_TEXT_CLASS}>{sourceSummary}</p>
                </div>
              </div>
              <div className={INLINE_BADGE_LIST_CLASS}>
                <Badge tone="default">{getTargetLabel(target, targetOptions)}</Badge>
                <Badge tone={matchedRouteCount > 0 ? 'success' : 'warning'}>
                  {routingEntries.length > 0
                    ? `${formatNumber(matchedRouteCount)} of ${formatNumber(routingEntries.length)} matched`
                    : 'No routes configured'}
                </Badge>
                <Badge tone="info">{activeEvidence?.tabLabel ?? 'Routing summary'}</Badge>
                {simulation.droppedByProcessor ? <Badge tone="warning">Dropped before emission</Badge> : null}
              </div>
            </section>

            {simulation.droppedByProcessor ? (
              <Notice tone="warning">
                A processor dropped this event before PlugCore emitted a canonical log event. Review the routing summary and processor result below before changing production config.
              </Notice>
            ) : null}

            <section className={SURFACE_SECTION_CLASS}>
              <div className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SECTION_COPY_CLASS}>
                  <h3 className={SECTION_TITLE_CLASS}>Run facts</h3>
                  <p className={TABLE_SUBTLE_CLASS}>Keep the operator decision points visible before you dive into the full JSON evidence.</p>
                </div>
              </div>
              <KeyValueList entries={buildRunFactEntries(simulation, routingEntries, getTargetLabel(target, targetOptions))} />
            </section>

            <section className={SURFACE_SECTION_CLASS}>
              <Tabs
                className="grid gap-4"
                value={activeEvidence?.id ?? selectedEvidenceView}
                onValueChange={(nextValue) => setSelectedEvidenceView(nextValue as EvidenceViewId)}
              >
                <div className={SURFACE_SECTION_HEAD_CLASS}>
                  <div className={SECTION_COPY_CLASS}>
                    <h3 className={SECTION_TITLE_CLASS}>{activeEvidence?.stageTitle ?? 'Routing summary'}</h3>
                    <p className={TABLE_SUBTLE_CLASS}>{activeEvidence?.stageSummary ?? 'Inspect the exact routing outcome for this simulation.'}</p>
                  </div>
                </div>

                <TabsList
                  aria-label="Simulation evidence views"
                  className="simulator-evidence-tabs grid h-auto w-full grid-cols-[repeat(auto-fit,minmax(180px,1fr))] gap-4 rounded-none border-0 bg-transparent p-0"
                >
                  {evidenceViews.map((view) => (
                    <TabsTrigger
                      key={view.id}
                      className="simulator-evidence-tab h-auto w-full flex-col items-start justify-start gap-2 rounded-none border-0 border-t border-[var(--border-subtle)] bg-transparent px-0 py-4 text-left text-[var(--text)] shadow-none hover:border-[var(--border-strong)] hover:text-[var(--accent-deep)] data-[state=active]:border-[var(--accent-border)] data-[state=active]:bg-[hsl(204_66%_47%_/_0.05)] data-[state=active]:text-[var(--accent-deep)]"
                      id={`simulation-evidence-tab-${view.id}`}
                      onClick={() => setSelectedEvidenceView(view.id)}
                      value={view.id}
                    >
                      <span className="text-base font-semibold leading-[1.35]">{view.tabLabel}</span>
                      <span className="text-[var(--type-secondary-label)] font-[var(--weight-secondary-label)] uppercase tracking-[0.1em] text-[var(--text-muted)]">
                        {view.meta}
                      </span>
                    </TabsTrigger>
                  ))}
                </TabsList>

                {evidenceViews.map((view) => (
                  <TabsContent
                    key={view.id}
                    className="mt-0"
                    id={`simulation-evidence-panel-${view.id}`}
                    value={view.id}
                  >
                    {view.value ? (
                      <CodeBlock className={`${view.codeClassName} min-h-[22rem]`} language="json" value={safeJsonStringify(view.value)} />
                    ) : (
                      <EmptyState title={view.emptyTitle} message={view.emptyMessage} />
                    )}
                  </TabsContent>
                ))}
              </Tabs>
            </section>
          </Card>

          <aside className={cn(SUPPORT_RAIL_CLASS, 'min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.2rem)]')}>
            {simulatorInput}
            <section className={SURFACE_SECTION_CLASS}>
              <div className={SURFACE_SECTION_HEAD_CLASS}>
                <div className={SURFACE_COPY_CLASS}>
                  <h3 className={SECTION_TITLE_CLASS}>Policy context</h3>
                  <p className={BODY_TEXT_CLASS}>Schema, processors, enrichment, and privacy posture that shaped this preview.</p>
                </div>
              </div>
              <KeyValueList entries={buildPolicyEntries(simulation.policy)} />
            </section>
          </aside>
        </div>
      )}
    />
  );
}

function parseOptionalStatusCode(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  const parsed = Number(trimmed);
  if (!Number.isInteger(parsed) || parsed < 100 || parsed > 599) {
    throw new Error('Status code must be a whole number between 100 and 599');
  }

  return parsed;
}

function getRoutingEntries(simulation: SimulationPreview | undefined): SimulationRoutingEntry[] {
  return Array.isArray(simulation?.routing)
    ? simulation.routing as SimulationRoutingEntry[]
    : [];
}

function getDefaultEvidenceView(simulation: SimulationPreview | undefined): EvidenceViewId {
  if (simulation?.targetPreview) {
    return 'target';
  }
  if (simulation?.shapedEvent) {
    return 'shaped';
  }
  if (simulation?.canonicalEvent) {
    return 'canonical';
  }
  return 'routing';
}

function buildEvidenceViews(
  simulation: SimulationPreview | undefined,
  routingEntries: SimulationRoutingEntry[],
): EvidenceView[] {
  const matchedRouteCount = routingEntries.filter((entry) => entry.matched).length;

  return [
    {
      id: 'target',
      tabLabel: 'Destination payload',
      stageTitle: 'Destination payload preview',
      stageSummary: 'Inspect the final request body PlugCore would deliver after schema shaping, routing, and target-specific payload formatting.',
      value: simulation?.targetPreview ?? null,
      codeClassName: EMPHASIS_CODE_BLOCK_CLASS,
      emptyTitle: 'Routing summary only',
      emptyMessage: 'Choose a concrete output or reusable template to preview the final destination payload.',
      meta: getTargetPreviewMeta(simulation?.targetPreview),
    },
    {
      id: 'shaped',
      tabLabel: 'Schema-shaped event',
      stageTitle: 'Schema-shaped preview',
      stageSummary: 'Validate the event after PlugCore applies the active schema profile and before any target-specific serialization kicks in.',
      value: simulation?.shapedEvent ?? null,
      codeClassName: RUNTIME_CODE_BLOCK_CLASS,
      emptyTitle: 'No shaped preview available',
      emptyMessage: 'PlugCore did not produce a schema-shaped event for this simulation.',
      meta: simulation?.policy?.schemaProfile ?? 'Schema profile',
    },
    {
      id: 'canonical',
      tabLabel: 'Canonical event',
      stageTitle: 'Canonical event preview',
      stageSummary: 'Inspect the emitted PlugCore event before schema shaping or delivery-specific transformations change the payload.',
      value: simulation?.canonicalEvent ?? null,
      codeClassName: RUNTIME_CODE_BLOCK_CLASS,
      emptyTitle: 'No canonical event emitted',
      emptyMessage: 'This simulation did not produce a canonical event preview.',
      meta: simulation?.droppedByProcessor ? 'Dropped before emission' : 'Pre-schema evidence',
    },
    {
      id: 'routing',
      tabLabel: 'Routing summary',
      stageTitle: 'Routing summary',
      stageSummary: 'See which configured outputs or templates matched this event before you inspect the payload details.',
      value: simulation?.routing ?? null,
      codeClassName: RUNTIME_CODE_BLOCK_CLASS,
      emptyTitle: 'No routing summary available',
      emptyMessage: 'PlugCore did not return routing details for this simulation.',
      meta: routingEntries.length > 0
        ? `${formatNumber(matchedRouteCount)} of ${formatNumber(routingEntries.length)} matched`
        : 'No outputs configured',
    },
  ];
}

function buildSimulationSourceSummary(source: SimulationPreview['source']): string {
  if (!source) {
    return 'Inspect exactly how PlugCore would route and shape this event.';
  }

  const sourceLabel = source.type === 'recent'
    ? `Recent event #${source.seq ?? '?'}`
    : 'Guided sample';
  const routeLabel = [source.method, source.path].filter(Boolean).join(' ');
  const statusLabel = typeof source.statusCode === 'number' ? ` -> ${source.statusCode}` : '';
  const channelLabel = source.channel ? ` on the ${source.channel} channel` : '';

  return `${sourceLabel}${routeLabel ? ` replaying ${routeLabel}` : ''}${statusLabel}${channelLabel}.`;
}

function buildLeadSourceDetail(source: SimulationPreview['source']): string {
  const routeLabel = [source?.method, source?.path].filter(Boolean).join(' ');
  const channelLabel = source?.channel ? `${source.channel} channel` : 'Runtime source';
  if (!routeLabel) {
    return channelLabel;
  }
  if (typeof source?.statusCode === 'number') {
    return `${routeLabel} -> ${source.statusCode} on the ${channelLabel}`;
  }
  return `${routeLabel} on the ${channelLabel}`;
}

function buildMatchedRouteDetail(routingEntries: SimulationRoutingEntry[]): string {
  const matchedLabels = routingEntries
    .filter((entry) => entry.matched)
    .map((entry) => entry.label ?? entry.id ?? 'matched output');

  if (matchedLabels.length === 0) {
    return routingEntries.length > 0
      ? 'Configured outputs stay visible even when none of them matched this event.'
      : 'Routing-only preview until the live config exposes outputs or templates.';
  }

  return summarizeList(matchedLabels, 'Matched outputs');
}

function buildPreviewSnapshotEntries(
  sourceType: SimulatorSource,
  recentEventsLoading: boolean,
  recentEventsUnavailable: boolean,
  recentEventCount: number,
  targetOptionCount: number,
  hasOverrideConfig: boolean,
): Array<{ label: string; value: string }> {
  return [
    {
      label: 'Source mode',
      value: sourceType === 'recent' ? 'Recent event replay' : 'Guided sample',
    },
    {
      label: 'Replay buffer',
      value: recentEventsUnavailable
        ? 'Unavailable'
        : recentEventsLoading
          ? 'Loading recent events'
          : `${formatNumber(recentEventCount)} buffered event(s)`,
    },
    {
      label: 'Preview targets',
      value: `${formatNumber(targetOptionCount)} concrete output or template option(s)`,
    },
    {
      label: 'Override config',
      value: hasOverrideConfig ? 'Draft override loaded' : 'Using persisted config',
    },
  ];
}

function buildRunFactEntries(
  simulation: SimulationPreview,
  routingEntries: SimulationRoutingEntry[],
  targetLabel: string,
): Array<{ label: string; value: string }> {
  const matchedRouteCount = routingEntries.filter((entry) => entry.matched).length;
  const routeLabel = [simulation.source?.method, simulation.source?.path].filter(Boolean).join(' ');
  const statusLabel = typeof simulation.source?.statusCode === 'number'
    ? ` -> ${simulation.source.statusCode}`
    : '';

  return [
    {
      label: 'Source',
      value: simulation.source?.type === 'recent'
        ? `Recent event #${simulation.source?.seq ?? '?'}`
        : 'Guided sample',
    },
    {
      label: 'Route',
      value: routeLabel ? `${routeLabel}${statusLabel}` : 'Route unavailable',
    },
    {
      label: 'Target',
      value: targetLabel,
    },
    {
      label: 'Result',
      value: simulation.droppedByProcessor
        ? `Dropped by ${String(simulation.droppedByProcessor)}`
        : `${formatNumber(matchedRouteCount)} of ${formatNumber(routingEntries.length)} route${routingEntries.length === 1 ? '' : 's'} matched`,
    },
  ];
}

function buildPolicyEntries(
  policy: SimulationPreview['policy'],
): Array<{ label: string; value: string }> {
  const enrichmentProfiles = summarizeList(policy?.enrichmentProfiles, 'None');
  const processorLabels = summarizeList(
    policy?.processors?.map((processor) => processor.name ?? processor.id ?? processor.type ?? 'processor'),
    'No processors',
  );
  const redactionLabel = policy?.privacy?.redaction?.template
    ?? policy?.privacy?.redaction?.profile
    ?? 'Default redaction';
  const maskingLabel = policy?.privacy?.masking?.enabled
    ? policy.privacy.masking.template ?? `${formatNumber(policy.privacy.masking.maskFields?.length ?? 0)} masked field rule(s)`
    : 'Masking disabled';

  return [
    {
      label: 'Schema profile',
      value: policy?.schemaProfile ?? 'plugcore',
    },
    {
      label: 'Enrichment',
      value: enrichmentProfiles,
    },
    {
      label: 'Processors',
      value: processorLabels,
    },
    {
      label: 'Privacy',
      value: `${redactionLabel} / ${maskingLabel}`,
    },
  ];
}

function getTargetLabel(value: string, options: Array<{ value: string; label: string }>): string {
  const selectedOption = options.find((option) => option.value === value);
  return selectedOption?.label ?? 'Routing summary only';
}

function getTargetPreviewMeta(targetPreview: unknown): string {
  if (!targetPreview || typeof targetPreview !== 'object') {
    return 'No target selected';
  }

  const previewRecord = targetPreview as Record<string, unknown>;
  const transport = typeof previewRecord.transport === 'string' ? previewRecord.transport.toUpperCase() : 'Target';
  const label = typeof previewRecord.label === 'string'
    ? previewRecord.label
    : typeof previewRecord.id === 'string'
      ? previewRecord.id
      : 'preview';

  return `${transport} · ${label}`;
}

function summarizeList(values: string[] | undefined, emptyLabel: string, limit = 2): string {
  if (!values || values.length === 0) {
    return emptyLabel;
  }

  if (values.length <= limit) {
    return values.join(', ');
  }

  return `${values.slice(0, limit).join(', ')} +${values.length - limit} more`;
}
