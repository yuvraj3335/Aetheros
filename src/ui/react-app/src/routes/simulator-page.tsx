import { useMutation, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { asConfigSnapshot, configQueryOptions, recentEventsQueryOptions } from '../lib/api.js';
import { buildSimulationTargetOptions, getLoggingConfig } from '../lib/runtime.js';
import { safeJsonStringify } from '../lib/format.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Button, Card, CodeBlock, EmptyState, Field, PageHeader, SelectInput, TextArea, TextInput } from '../components/ui.js';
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

  const mutation = useMutation({
    mutationFn: async () => {
      const configOverride = overrideConfig.trim() ? JSON.parse(overrideConfig) : undefined;
      if (sourceType === 'recent') {
        if (!selectedSeq) {
          throw new Error('Choose a recent event to simulate');
        }
        return await api.simulateEvent({
          source: { type: 'recent', seq: Number(selectedSeq) },
          configOverride,
          target: target || undefined,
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
              headers: sample.requestHeaders ? JSON.parse(sample.requestHeaders) : undefined,
            },
            response: sample.eventType === 'http.request' ? undefined : {
              statusCode: sample.statusCode ? Number(sample.statusCode) : undefined,
              body: sample.responseBody || undefined,
              headers: sample.responseHeaders ? JSON.parse(sample.responseHeaders) : undefined,
            },
            state: sample.state ? JSON.parse(sample.state) : undefined,
          },
        },
        configOverride,
        target: target || undefined,
      });
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Simulation failed', 'error');
    },
    onSuccess: () => {
      pushToast('Simulation preview ready', 'success');
    },
  });

  return (
    <div className="page-layout">
      <PageHeader
        {...withHelpId({
          title: 'Payload Simulator',
          subtitle: 'Run a recent event or a guided sample through PlugCore’s processing, shaping, and routing logic without performing real delivery.',
        }, 'payload-simulator')}
      />

      <Card {...withHelpId({ title: 'Simulator input' }, 'payload-simulator')}>
        <div className="form-grid">
          <Field {...withHelpId({ label: 'Source type' }, 'payload-simulator')}>
            <SelectInput value={sourceType} onChange={(event) => setSourceType(event.currentTarget.value as SimulatorSource)}>
              <option value="recent">Recent event</option>
              <option value="sample">Guided sample</option>
            </SelectInput>
          </Field>
          <Field {...withHelpId({ label: 'Target output / template' }, 'payload-simulator')}>
            <SelectInput value={target} onChange={(event) => setTarget(event.currentTarget.value)}>
              {targetOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </SelectInput>
          </Field>
        </div>

        {sourceType === 'recent' ? (
          <Field {...withHelpId({ label: 'Recent event' }, 'payload-simulator')}>
            <SelectInput value={selectedSeq} onChange={(event) => setSelectedSeq(event.currentTarget.value)}>
              <option value="">Choose an event</option>
              {(recentEventsQuery.data?.events ?? []).map((entry) => (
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
              <Field {...withHelpId({ label: 'Status code' }, 'payload-simulator')}>
                <TextInput value={sample.statusCode} onChange={(event) => setSample((current) => ({ ...current, statusCode: event.currentTarget.value }))} />
              </Field>
            </div>
            <div className="form-grid">
              <Field {...withHelpId({ label: 'Request headers JSON' }, 'payload-simulator')}>
                <TextArea rows={4} value={sample.requestHeaders} onChange={(event) => setSample((current) => ({ ...current, requestHeaders: event.currentTarget.value }))} />
              </Field>
              <Field {...withHelpId({ label: 'Response headers JSON' }, 'payload-simulator')}>
                <TextArea rows={4} value={sample.responseHeaders} onChange={(event) => setSample((current) => ({ ...current, responseHeaders: event.currentTarget.value }))} />
              </Field>
              <Field {...withHelpId({ label: 'State JSON' }, 'payload-simulator')}>
                <TextArea rows={4} value={sample.state} onChange={(event) => setSample((current) => ({ ...current, state: event.currentTarget.value }))} />
              </Field>
            </div>
            <div className="form-grid">
              <Field {...withHelpId({ label: 'Request body' }, 'payload-simulator')}>
                <TextArea rows={5} value={sample.requestBody} onChange={(event) => setSample((current) => ({ ...current, requestBody: event.currentTarget.value }))} />
              </Field>
              <Field {...withHelpId({ label: 'Response body' }, 'payload-simulator')}>
                <TextArea rows={5} value={sample.responseBody} onChange={(event) => setSample((current) => ({ ...current, responseBody: event.currentTarget.value }))} />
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
          <Button tone="primary" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
            Run simulation
          </Button>
        </div>
      </Card>

      {!mutation.data ? (
        <EmptyState title="No simulation run yet" message="Choose a recent event or guided sample and run the simulator." />
      ) : (
        <>
          <Card {...withHelpId({ title: 'Routing summary' }, 'payload-simulator')}>
            <CodeBlock language="json" value={safeJsonStringify(mutation.data.routing)} />
          </Card>
          <Card {...withHelpId({ title: 'Canonical event preview' }, 'canonical-events')}>
            <CodeBlock language="json" value={safeJsonStringify(mutation.data.event)} />
          </Card>
          <Card {...withHelpId({ title: 'Destination payload preview' }, 'destination-workflows')}>
            <CodeBlock language="json" value={safeJsonStringify(mutation.data.target)} />
          </Card>
        </>
      )}
    </div>
  );
}
