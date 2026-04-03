import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { asConfigSnapshot, configQueryOptions, recentEventsQueryOptions } from '../lib/api.js';
import { buildSimulationTargetOptions, getLoggingConfig, parseSimulationTargetValue } from '../lib/runtime.js';
import { parseJsonObject, safeJsonStringify } from '../lib/format.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Button, Card, CodeBlock, EmptyState, Field, Notice, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';
import { api } from '../lib/api.js';

type SimulatorSource = 'recent' | 'sample';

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
  };
  baseEvent?: unknown;
  canonicalEvent?: unknown | null;
  shapedEvent?: unknown | null;
  droppedByProcessor?: unknown | null;
  routing?: unknown;
  targetPreview?: unknown | null;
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
  const simulatorInput = (
    <Card
      {...withHelpId({
        title: 'Simulator input',
        className: simulation ? 'simulator-input-card simulator-input-card-rail' : 'simulator-input-card simulator-input-card-primary',
      }, 'payload-simulator')}
    >
      <div className="form-grid">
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
          <div className="form-grid">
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
          <div className="form-grid">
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
          <div className="form-grid">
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
        </>
      )}

      <Field
        {...withHelpId({
          label: 'Config override JSON',
          hint: 'Optional override config to simulate a proposed change without applying it.',
        }, 'payload-simulator')}
      >
        <TextArea rows={8} value={overrideConfig} onChange={(event) => setOverrideConfig(event.currentTarget.value)} />
      </Field>

      <div className="button-row">
        <Button tone="primary" disabled={runDisabled} onClick={() => mutation.mutate()}>
          Run simulation
        </Button>
      </div>
    </Card>
  );

  return (
    <OperationsPageTemplate
      className="simulator-page"
      header={(
        <PageHeader
          {...withHelpId({
            title: 'Payload Simulator',
            subtitle: 'Run a recent event or a guided sample through PlugCore’s processing, shaping, and routing logic without performing real delivery.',
          }, 'payload-simulator')}
        />
      )}
      notices={(
        <>
          {configUnavailable ? (
            <Notice tone="warning">
              PlugCore could not load the current logging config. You can still run a routing summary, but output and template choices may be incomplete until the config reloads.
              <div className="button-row">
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
                <div className="button-row">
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
        <div className="simulator-layout simulator-layout-empty">
          <section className="discovery-focus-card simulator-empty-workspace">
            <div className="discovery-section-heading">
              <div>
                <p className="eyebrow">Ready to simulate</p>
                <h2>Run a recent event or guided sample</h2>
                <p className="muted-copy">
                  Choose the source on the right, then run the simulator to preview routing, canonical events, schema shaping, and destination payloads.
                </p>
              </div>
            </div>
            <EmptyState title="No simulation run yet" message="Choose a recent event or guided sample and run the simulator." />
          </section>
          <div className="simulator-support-rail">
            {simulatorInput}
          </div>
        </div>
      ) : (
        <div className="simulator-layout simulator-layout-results">
          <section className="discovery-focus-card simulator-results-workspace">
            <div className="discovery-section-heading">
              <div>
                <p className="eyebrow">Simulation result</p>
                <h2>Routing and payload preview</h2>
                <p className="muted-copy">{simulation.source?.summary ?? 'Inspect exactly how PlugCore would route and shape this event.'}</p>
              </div>
            </div>

            {simulation.droppedByProcessor ? (
              <Notice tone="warning">
                A processor dropped this event before PlugCore emitted a canonical log event. Review the routing summary and processor result below before changing production config.
              </Notice>
            ) : null}

            <section className="simulator-result-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Routing summary</h3>
                  <p className="table-subtle">See the exact channel, destination, and template selection for this run.</p>
                </div>
              </div>
              <CodeBlock language="json" value={safeJsonStringify(simulation.routing)} />
            </section>

            <section className="simulator-result-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Canonical event preview</h3>
                  <p className="table-subtle">Inspect the emitted PlugCore event before schema shaping and delivery.</p>
                </div>
              </div>
              {simulation.canonicalEvent ? (
                <CodeBlock language="json" value={safeJsonStringify(simulation.canonicalEvent)} />
              ) : (
                <EmptyState title="No canonical event emitted" message="This simulation did not produce a canonical event preview." />
              )}
            </section>

            <section className="simulator-result-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Schema-shaped preview</h3>
                  <p className="table-subtle">Validate the payload after PlugCore applies the configured schema profile.</p>
                </div>
              </div>
              {simulation.shapedEvent ? (
                <CodeBlock language="json" value={safeJsonStringify(simulation.shapedEvent)} />
              ) : (
                <EmptyState title="No shaped preview available" message="PlugCore did not produce a schema-shaped event for this simulation." />
              )}
            </section>

            <section className="simulator-result-section">
              <div className="runtime-section-head">
                <div className="runtime-section-copy">
                  <h3>Destination payload preview</h3>
                  <p className="table-subtle">Preview the final payload when you target a concrete output or reusable template.</p>
                </div>
              </div>
              {simulation.targetPreview ? (
                <CodeBlock language="json" value={safeJsonStringify(simulation.targetPreview)} />
              ) : (
                <EmptyState title="Routing summary only" message="Choose a target output or template to preview the final destination payload." />
              )}
            </section>
          </section>

          <div className="simulator-support-rail">
            {simulatorInput}
          </div>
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
