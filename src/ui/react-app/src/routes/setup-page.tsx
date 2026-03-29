import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dump as toYaml } from 'js-yaml';
import { useMemo, useState } from 'react';
import type { LoggingConfig } from '../../../../shared/api-types.js';
import {
  Button,
  Card,
  CodeBlock,
  Field,
  PageHeader,
  SelectInput,
  TextInput,
} from '../components/ui.js';
import {
  applyLoggingConfig,
  asConfigSnapshot,
  configQueryOptions,
  OPERATOR_QUERY_KEYS,
  runPreflight,
} from '../lib/api.js';
import { deepClone, downloadTextFile, safeJsonStringify } from '../lib/format.js';
import { getLoggingConfig } from '../lib/runtime.js';
import { useOperatorUiState } from '../lib/ui-state.js';

const STEPS = ['Basics', 'Local Outputs', 'Remote Destination', 'Delivery', 'Privacy', 'Audit', 'Review'] as const;

interface SetupDraft {
  preset: string;
  level: string;
  schemaProfile: string;
  successRate: string;
  errorRate: string;
  slowRate: string;
  slowThresholdMs: string;
  stdoutEnabled: boolean;
  stdoutFormat: string;
  fileEnabled: boolean;
  filePath: string;
  fileFrequency: string;
  fileMaxFiles: string;
  destinationType: 'none' | 'http' | 'otlp' | 'sinks';
  destinationId: string;
  destinationUrl: string;
  destinationProfile: string;
  destinationTemplate: string;
  authType: 'none' | 'bearer' | 'basic' | 'header';
  authTokenEnv: string;
  authUsernameEnv: string;
  authPasswordEnv: string;
  authHeader: string;
  authValueEnv: string;
  routingChannels: string;
  routingEvents: string;
  routingLevels: string;
  routingOutcomes: string;
  queueMaxItems: string;
  queueOverflow: string;
  batchMaxItems: string;
  batchFlushMs: string;
  spilloverEnabled: boolean;
  spilloverPath: string;
  spilloverMaxItems: string;
  spilloverMaxBytes: string;
  redactionTemplate: string;
  redactionProfile: string;
  redactionHeaders: string;
  redactionQuery: string;
  maskingEnabled: boolean;
  maskingTemplate: string;
  maskingPatterns: string;
  maskingFields: string;
  auditEnabled: boolean;
  auditPreset: string;
  auditCaptureResponse: boolean;
  auditCaptureErrors: boolean;
  changeSummary: string;
}

const DEFAULT_DRAFT: SetupDraft = {
  preset: 'service',
  level: 'info',
  schemaProfile: 'plugcore',
  successRate: '1',
  errorRate: '1',
  slowRate: '1',
  slowThresholdMs: '5000',
  stdoutEnabled: true,
  stdoutFormat: 'json',
  fileEnabled: false,
  filePath: './logs/app.log',
  fileFrequency: 'daily',
  fileMaxFiles: '14',
  destinationType: 'none',
  destinationId: 'http-dest-1',
  destinationUrl: '',
  destinationProfile: '',
  destinationTemplate: '',
  authType: 'none',
  authTokenEnv: '',
  authUsernameEnv: '',
  authPasswordEnv: '',
  authHeader: 'authorization',
  authValueEnv: '',
  routingChannels: '',
  routingEvents: '',
  routingLevels: '',
  routingOutcomes: '',
  queueMaxItems: '',
  queueOverflow: '',
  batchMaxItems: '',
  batchFlushMs: '',
  spilloverEnabled: false,
  spilloverPath: './data/logging-spillover',
  spilloverMaxItems: '',
  spilloverMaxBytes: '',
  redactionTemplate: '',
  redactionProfile: '',
  redactionHeaders: '',
  redactionQuery: '',
  maskingEnabled: false,
  maskingTemplate: '',
  maskingPatterns: '',
  maskingFields: '',
  auditEnabled: false,
  auditPreset: 'compliance',
  auditCaptureResponse: false,
  auditCaptureErrors: true,
  changeSummary: '',
};

export function SetupPage(): JSX.Element {
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<SetupDraft>(DEFAULT_DRAFT);
  const [preflightResult, setPreflightResult] = useState<Record<string, unknown> | null>(null);
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const configQuery = useQuery(configQueryOptions());

  const previewConfig = useMemo(() => buildSetupConfig(draft, getLoggingConfig(asConfigSnapshot(configQuery.data))), [configQuery.data, draft]);

  const applyMutation = useMutation({
    mutationFn: async () => {
      return await applyLoggingConfig({
        actor: 'operator-ui',
        changeSummary: draft.changeSummary || 'Apply guided setup changes',
        config: previewConfig,
      });
    },
    onSuccess: async () => {
      pushToast('Guided setup applied successfully', 'success');
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
      ]);
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Failed to apply guided setup', 'error');
    },
  });

  const preflightMutation = useMutation({
    mutationFn: async () => {
      return await runPreflight({
        includeConnectivity: true,
        config: previewConfig,
      });
    },
    onSuccess: (result) => {
      setPreflightResult(result as unknown as Record<string, unknown>);
      pushToast('Preflight checks completed', 'success');
    },
    onError: (error) => {
      pushToast(error instanceof Error ? error.message : 'Preflight failed', 'error');
    },
  });

  return (
    <div className="page-stack">
      <PageHeader
        title="Setup"
        subtitle="Guided logging setup with smart defaults, config preview, preflight checks, and one-click apply."
      />

      <Card title="Wizard Progress">
        <div className="wizard-steps">
          {STEPS.map((label, index) => (
            <button
              key={label}
              className={index === step ? 'wizard-step wizard-step-active' : index < step ? 'wizard-step wizard-step-complete' : 'wizard-step'}
              onClick={() => setStep(index)}
              type="button"
            >
              <span>{index + 1}</span>
              <strong>{label}</strong>
            </button>
          ))}
        </div>
      </Card>

      <Card title={STEPS[step]}>
        {step === 0 ? renderBasicsStep(draft, setDraft) : null}
        {step === 1 ? renderLocalStep(draft, setDraft) : null}
        {step === 2 ? renderRemoteStep(draft, setDraft) : null}
        {step === 3 ? renderDeliveryStep(draft, setDraft) : null}
        {step === 4 ? renderPrivacyStep(draft, setDraft) : null}
        {step === 5 ? renderAuditStep(draft, setDraft) : null}
        {step === 6 ? renderReviewStep(draft, setDraft, previewConfig, preflightResult) : null}

        <div className="button-row">
          {step > 0 ? <Button onClick={() => setStep(step - 1)}>Back</Button> : null}
          {step < STEPS.length - 1 ? (
            <Button tone="primary" onClick={() => setStep(step + 1)}>
              Next
            </Button>
          ) : (
            <>
              <Button onClick={() => preflightMutation.mutate()} disabled={preflightMutation.isPending}>
                Run Preflight
              </Button>
              <Button
                onClick={() => {
                  const yaml = toYaml({ plugins: { logging: previewConfig } });
                  downloadTextFile('plugcore-logging-config.yaml', yaml);
                }}
              >
                Export YAML
              </Button>
              <Button tone="primary" onClick={() => applyMutation.mutate()} disabled={applyMutation.isPending}>
                Apply Setup
              </Button>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

function renderBasicsStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field label="Preset" hint="Controls PlugCore's default local outputs and capture posture.">
        <SelectInput value={draft.preset} onChange={(event) => setDraft((current) => ({ ...current, preset: event.currentTarget.value }))}>
          <option value="service">Service</option>
          <option value="dev">Development</option>
          <option value="high-volume">High Volume</option>
          <option value="compliance">Compliance</option>
        </SelectInput>
      </Field>
      <Field label="Log level">
        <SelectInput value={draft.level} onChange={(event) => setDraft((current) => ({ ...current, level: event.currentTarget.value }))}>
          <option value="debug">debug</option>
          <option value="info">info</option>
          <option value="warn">warn</option>
          <option value="error">error</option>
        </SelectInput>
      </Field>
      <Field label="Schema profile">
        <SelectInput value={draft.schemaProfile} onChange={(event) => setDraft((current) => ({ ...current, schemaProfile: event.currentTarget.value }))}>
          <option value="plugcore">plugcore</option>
          <option value="ecs">ecs</option>
          <option value="otel-flat">otel-flat</option>
        </SelectInput>
      </Field>
      <Field label="Success rate">
        <TextInput value={draft.successRate} onChange={(event) => setDraft((current) => ({ ...current, successRate: event.currentTarget.value }))} />
      </Field>
      <Field label="Error rate">
        <TextInput value={draft.errorRate} onChange={(event) => setDraft((current) => ({ ...current, errorRate: event.currentTarget.value }))} />
      </Field>
      <Field label="Slow request rate">
        <TextInput value={draft.slowRate} onChange={(event) => setDraft((current) => ({ ...current, slowRate: event.currentTarget.value }))} />
      </Field>
      <Field label="Slow threshold (ms)">
        <TextInput value={draft.slowThresholdMs} onChange={(event) => setDraft((current) => ({ ...current, slowThresholdMs: event.currentTarget.value }))} />
      </Field>
    </div>
  );
}

function renderLocalStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field label="Stdout enabled">
        <SelectInput value={draft.stdoutEnabled ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, stdoutEnabled: event.currentTarget.value === 'yes' }))}>
          <option value="yes">yes</option>
          <option value="no">no</option>
        </SelectInput>
      </Field>
      <Field label="Stdout format">
        <SelectInput value={draft.stdoutFormat} onChange={(event) => setDraft((current) => ({ ...current, stdoutFormat: event.currentTarget.value }))}>
          <option value="json">json</option>
          <option value="pretty">pretty</option>
        </SelectInput>
      </Field>
      <Field label="File logging enabled">
        <SelectInput value={draft.fileEnabled ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, fileEnabled: event.currentTarget.value === 'yes' }))}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field label="File path">
        <TextInput value={draft.filePath} onChange={(event) => setDraft((current) => ({ ...current, filePath: event.currentTarget.value }))} />
      </Field>
      <Field label="Rotation frequency">
        <SelectInput value={draft.fileFrequency} onChange={(event) => setDraft((current) => ({ ...current, fileFrequency: event.currentTarget.value }))}>
          <option value="daily">daily</option>
          <option value="hourly">hourly</option>
        </SelectInput>
      </Field>
      <Field label="Max files">
        <TextInput value={draft.fileMaxFiles} onChange={(event) => setDraft((current) => ({ ...current, fileMaxFiles: event.currentTarget.value }))} />
      </Field>
    </div>
  );
}

function renderRemoteStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field label="Destination type">
        <SelectInput value={draft.destinationType} onChange={(event) => setDraft((current) => ({ ...current, destinationType: event.currentTarget.value as SetupDraft['destinationType'] }))}>
          <option value="none">None</option>
          <option value="http">HTTP</option>
          <option value="otlp">OTLP</option>
          <option value="sinks">Sink</option>
        </SelectInput>
      </Field>
      <Field label="Destination id">
        <TextInput value={draft.destinationId} onChange={(event) => setDraft((current) => ({ ...current, destinationId: event.currentTarget.value }))} />
      </Field>
      <Field label="Destination URL">
        <TextInput value={draft.destinationUrl} onChange={(event) => setDraft((current) => ({ ...current, destinationUrl: event.currentTarget.value }))} />
      </Field>
      <Field label="Profile or sink type" hint="Use Datadog, Elastic, Loki, buffered-http, or a compatible runtime profile.">
        <TextInput value={draft.destinationProfile} onChange={(event) => setDraft((current) => ({ ...current, destinationProfile: event.currentTarget.value }))} />
      </Field>
      <Field label="Reusable template">
        <TextInput value={draft.destinationTemplate} onChange={(event) => setDraft((current) => ({ ...current, destinationTemplate: event.currentTarget.value }))} />
      </Field>
      <Field label="Auth type">
        <SelectInput value={draft.authType} onChange={(event) => setDraft((current) => ({ ...current, authType: event.currentTarget.value as SetupDraft['authType'] }))}>
          <option value="none">none</option>
          <option value="bearer">bearer</option>
          <option value="basic">basic</option>
          <option value="header">header</option>
        </SelectInput>
      </Field>
      {draft.authType === 'bearer' ? (
        <Field label="Token env var">
          <TextInput value={draft.authTokenEnv} onChange={(event) => setDraft((current) => ({ ...current, authTokenEnv: event.currentTarget.value }))} />
        </Field>
      ) : null}
      {draft.authType === 'basic' ? (
        <>
          <Field label="Username env var">
            <TextInput value={draft.authUsernameEnv} onChange={(event) => setDraft((current) => ({ ...current, authUsernameEnv: event.currentTarget.value }))} />
          </Field>
          <Field label="Password env var">
            <TextInput value={draft.authPasswordEnv} onChange={(event) => setDraft((current) => ({ ...current, authPasswordEnv: event.currentTarget.value }))} />
          </Field>
        </>
      ) : null}
      {draft.authType === 'header' ? (
        <>
          <Field label="Header name">
            <TextInput value={draft.authHeader} onChange={(event) => setDraft((current) => ({ ...current, authHeader: event.currentTarget.value }))} />
          </Field>
          <Field label="Header value env var">
            <TextInput value={draft.authValueEnv} onChange={(event) => setDraft((current) => ({ ...current, authValueEnv: event.currentTarget.value }))} />
          </Field>
        </>
      ) : null}
      <Field label="Routing channels">
        <TextInput value={draft.routingChannels} onChange={(event) => setDraft((current) => ({ ...current, routingChannels: event.currentTarget.value }))} />
      </Field>
      <Field label="Routing events">
        <TextInput value={draft.routingEvents} onChange={(event) => setDraft((current) => ({ ...current, routingEvents: event.currentTarget.value }))} />
      </Field>
      <Field label="Routing levels">
        <TextInput value={draft.routingLevels} onChange={(event) => setDraft((current) => ({ ...current, routingLevels: event.currentTarget.value }))} />
      </Field>
      <Field label="Routing outcomes">
        <TextInput value={draft.routingOutcomes} onChange={(event) => setDraft((current) => ({ ...current, routingOutcomes: event.currentTarget.value }))} />
      </Field>
    </div>
  );
}

function renderDeliveryStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field label="Queue max items">
        <TextInput value={draft.queueMaxItems} onChange={(event) => setDraft((current) => ({ ...current, queueMaxItems: event.currentTarget.value }))} />
      </Field>
      <Field label="Queue overflow">
        <SelectInput value={draft.queueOverflow} onChange={(event) => setDraft((current) => ({ ...current, queueOverflow: event.currentTarget.value }))}>
          <option value="">runtime default</option>
          <option value="drop-oldest">drop-oldest</option>
          <option value="drop-newest">drop-newest</option>
          <option value="block">block</option>
        </SelectInput>
      </Field>
      <Field label="Batch max items">
        <TextInput value={draft.batchMaxItems} onChange={(event) => setDraft((current) => ({ ...current, batchMaxItems: event.currentTarget.value }))} />
      </Field>
      <Field label="Batch flush interval (ms)">
        <TextInput value={draft.batchFlushMs} onChange={(event) => setDraft((current) => ({ ...current, batchFlushMs: event.currentTarget.value }))} />
      </Field>
      <Field label="Disk spillover enabled">
        <SelectInput value={draft.spilloverEnabled ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, spilloverEnabled: event.currentTarget.value === 'yes' }))}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field label="Spillover path">
        <TextInput value={draft.spilloverPath} onChange={(event) => setDraft((current) => ({ ...current, spilloverPath: event.currentTarget.value }))} />
      </Field>
      <Field label="Spillover max items">
        <TextInput value={draft.spilloverMaxItems} onChange={(event) => setDraft((current) => ({ ...current, spilloverMaxItems: event.currentTarget.value }))} />
      </Field>
      <Field label="Spillover max bytes">
        <TextInput value={draft.spilloverMaxBytes} onChange={(event) => setDraft((current) => ({ ...current, spilloverMaxBytes: event.currentTarget.value }))} />
      </Field>
    </div>
  );
}

function renderPrivacyStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field label="Reusable redaction profile">
        <TextInput value={draft.redactionTemplate} onChange={(event) => setDraft((current) => ({ ...current, redactionTemplate: event.currentTarget.value }))} />
      </Field>
      <Field label="Built-in redaction profile">
        <SelectInput value={draft.redactionProfile} onChange={(event) => setDraft((current) => ({ ...current, redactionProfile: event.currentTarget.value }))}>
          <option value="">none</option>
          <option value="default">default</option>
          <option value="strict">strict</option>
        </SelectInput>
      </Field>
      <Field label="Headers to redact">
        <TextInput value={draft.redactionHeaders} onChange={(event) => setDraft((current) => ({ ...current, redactionHeaders: event.currentTarget.value }))} />
      </Field>
      <Field label="Query params to redact">
        <TextInput value={draft.redactionQuery} onChange={(event) => setDraft((current) => ({ ...current, redactionQuery: event.currentTarget.value }))} />
      </Field>
      <Field label="Masking enabled">
        <SelectInput value={draft.maskingEnabled ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, maskingEnabled: event.currentTarget.value === 'yes' }))}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field label="Reusable masking profile">
        <TextInput value={draft.maskingTemplate} onChange={(event) => setDraft((current) => ({ ...current, maskingTemplate: event.currentTarget.value }))} />
      </Field>
      <Field label="Mask builtin patterns">
        <TextInput value={draft.maskingPatterns} onChange={(event) => setDraft((current) => ({ ...current, maskingPatterns: event.currentTarget.value }))} />
      </Field>
      <Field label="Mask fields">
        <TextInput value={draft.maskingFields} onChange={(event) => setDraft((current) => ({ ...current, maskingFields: event.currentTarget.value }))} />
      </Field>
    </div>
  );
}

function renderAuditStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field label="Audit channel enabled">
        <SelectInput value={draft.auditEnabled ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, auditEnabled: event.currentTarget.value === 'yes' }))}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field label="Audit preset">
        <SelectInput value={draft.auditPreset} onChange={(event) => setDraft((current) => ({ ...current, auditPreset: event.currentTarget.value }))}>
          <option value="compliance">compliance</option>
          <option value="service">service</option>
          <option value="high-volume">high-volume</option>
          <option value="dev">dev</option>
        </SelectInput>
      </Field>
      <Field label="Capture response bodies">
        <SelectInput value={draft.auditCaptureResponse ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, auditCaptureResponse: event.currentTarget.value === 'yes' }))}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field label="Capture error details">
        <SelectInput value={draft.auditCaptureErrors ? 'yes' : 'no'} onChange={(event) => setDraft((current) => ({ ...current, auditCaptureErrors: event.currentTarget.value === 'yes' }))}>
          <option value="yes">yes</option>
          <option value="no">no</option>
        </SelectInput>
      </Field>
    </div>
  );
}

function renderReviewStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
  config: LoggingConfig,
  preflightResult: Record<string, unknown> | null,
): JSX.Element {
  return (
    <div className="page-stack">
      <Field label="Change summary" hint="Stored with the config revision for audit and rollback context.">
        <TextInput value={draft.changeSummary} onChange={(event) => setDraft((current) => ({ ...current, changeSummary: event.currentTarget.value }))} />
      </Field>

      <Card title="JSON Preview">
        <CodeBlock language="json" value={safeJsonStringify(config)} />
      </Card>

      <Card title="YAML Preview">
        <CodeBlock language="yaml" value={toYaml({ plugins: { logging: config } })} />
      </Card>

      {preflightResult ? (
        <Card title="Preflight Result">
          <CodeBlock language="json" value={safeJsonStringify(preflightResult)} />
        </Card>
      ) : null}
    </div>
  );
}

function buildSetupConfig(draft: SetupDraft, baseConfig: LoggingConfig | null): LoggingConfig {
  const config = baseConfig ? deepClone(baseConfig) : { preset: 'service' };
  config.preset = draft.preset as LoggingConfig['preset'];
  config.level = draft.level as LoggingConfig['level'];
  config.schemaProfile = draft.schemaProfile as LoggingConfig['schemaProfile'];
  config.sampling = {
    successRate: numberOrUndefined(draft.successRate),
    errorRate: numberOrUndefined(draft.errorRate),
    slowRequests: {
      rate: numberOrUndefined(draft.slowRate) ?? 1,
      thresholdMs: numberOrUndefined(draft.slowThresholdMs) ?? 5000,
    },
  };

  config.outputs = config.outputs ?? {};
  config.outputs.stdout = {
    enabled: draft.stdoutEnabled,
    format: draft.stdoutFormat as 'json' | 'pretty',
  };
  if (draft.fileEnabled) {
    config.outputs.file = {
      enabled: true,
      path: draft.filePath,
      frequency: draft.fileFrequency as 'hourly' | 'daily',
      maxFiles: numberOrUndefined(draft.fileMaxFiles) ?? 14,
    };
  }

  removeWizardOutputs(config);
  const destination = buildDestinationFromDraft(draft);
  if (destination) {
    if (draft.destinationType === 'http') {
      config.outputs.http = [...(config.outputs.http ?? []), destination as LoggingConfig['outputs']['http'][number]];
    }
    if (draft.destinationType === 'otlp') {
      config.outputs.otlp = [...(config.outputs.otlp ?? []), destination as LoggingConfig['outputs']['otlp'][number]];
    }
    if (draft.destinationType === 'sinks') {
      config.outputs.sinks = [...(config.outputs.sinks ?? []), destination as LoggingConfig['outputs']['sinks'][number]];
    }
  }

  config.delivery = {
    ...(config.delivery ?? {}),
    ...(numberOrUndefined(draft.queueMaxItems) || draft.queueOverflow || numberOrUndefined(draft.batchMaxItems) || numberOrUndefined(draft.batchFlushMs) || draft.spilloverEnabled
      ? {
        queue: {
          ...(config.delivery?.queue ?? {}),
          ...(numberOrUndefined(draft.queueMaxItems) ? { maxItems: numberOrUndefined(draft.queueMaxItems) } : {}),
          ...(draft.queueOverflow ? { overflow: draft.queueOverflow as NonNullable<LoggingConfig['delivery']>['queue']['overflow'] } : {}),
        },
        batch: {
          ...(config.delivery?.batch ?? {}),
          ...(numberOrUndefined(draft.batchMaxItems) ? { maxItems: numberOrUndefined(draft.batchMaxItems) } : {}),
          ...(numberOrUndefined(draft.batchFlushMs) ? { flushIntervalMs: numberOrUndefined(draft.batchFlushMs) } : {}),
        },
        spillover: {
          ...(config.delivery?.spillover ?? {}),
          enabled: draft.spilloverEnabled,
          path: draft.spilloverPath,
          ...(numberOrUndefined(draft.spilloverMaxItems) ? { maxItems: numberOrUndefined(draft.spilloverMaxItems) } : {}),
          ...(numberOrUndefined(draft.spilloverMaxBytes) ? { maxBytes: numberOrUndefined(draft.spilloverMaxBytes) } : {}),
        },
      }
      : {}),
  };

  config.redaction = {
    ...(config.redaction ?? {}),
    ...(draft.redactionProfile ? { profile: draft.redactionProfile as 'default' | 'strict' } : {}),
    ...(draft.redactionTemplate ? { template: draft.redactionTemplate } : {}),
    ...(draft.redactionHeaders ? { headers: splitCsv(draft.redactionHeaders) } : {}),
    ...(draft.redactionQuery ? { queryParams: splitCsv(draft.redactionQuery) } : {}),
    ...(draft.maskingEnabled || draft.maskingTemplate || draft.maskingPatterns || draft.maskingFields
      ? {
        masking: {
          ...(config.redaction?.masking ?? {}),
          enabled: draft.maskingEnabled,
          ...(draft.maskingTemplate ? { template: draft.maskingTemplate } : {}),
          ...(draft.maskingPatterns ? { builtinPatterns: splitCsv(draft.maskingPatterns) } : {}),
          ...(draft.maskingFields ? { maskFields: splitCsv(draft.maskingFields) } : {}),
        },
      }
      : {}),
  };

  if (draft.auditEnabled) {
    config.audit = {
      ...(config.audit ?? {}),
      preset: draft.auditPreset as LoggingConfig['preset'],
      capture: {
        ...(config.audit?.capture ?? {}),
        response: {
          ...(config.audit?.capture?.response ?? {}),
          enabled: draft.auditCaptureResponse,
        },
        errors: {
          ...(config.audit?.capture?.errors ?? {}),
          enabled: draft.auditCaptureErrors,
        },
      },
    };
  }

  return config;
}

function buildDestinationFromDraft(draft: SetupDraft): Record<string, unknown> | null {
  if (draft.destinationType === 'none') {
    return null;
  }

  const base: Record<string, unknown> = {
    id: draft.destinationId || `${draft.destinationType}-dest-1`,
  };

  if (draft.destinationTemplate) {
    base.template = draft.destinationTemplate;
  }
  if (draft.destinationUrl) {
    base.url = draft.destinationUrl;
  }
  if (draft.destinationProfile) {
    if (draft.destinationType === 'sinks') {
      base.type = draft.destinationProfile;
    } else {
      base.profile = draft.destinationProfile;
    }
  }

  const auth = buildAuth(draft);
  if (auth) {
    base.auth = auth;
  }

  const routing = buildRouting(draft);
  if (routing) {
    base.routing = routing;
  }

  return base;
}

function buildAuth(draft: SetupDraft): Record<string, unknown> | null {
  if (draft.authType === 'none') {
    return null;
  }
  if (draft.authType === 'bearer' && draft.authTokenEnv) {
    return { type: 'bearer', tokenEnv: draft.authTokenEnv, header: draft.authHeader };
  }
  if (draft.authType === 'basic' && draft.authUsernameEnv && draft.authPasswordEnv) {
    return { type: 'basic', usernameEnv: draft.authUsernameEnv, passwordEnv: draft.authPasswordEnv };
  }
  if (draft.authType === 'header' && draft.authHeader && draft.authValueEnv) {
    return { type: 'header', header: draft.authHeader, valueEnv: draft.authValueEnv };
  }
  return null;
}

function buildRouting(draft: SetupDraft): Record<string, unknown> | null {
  const routing: Record<string, unknown> = {};
  if (draft.routingChannels) {
    routing.channels = splitCsv(draft.routingChannels);
  }
  if (draft.routingEvents) {
    routing.events = splitCsv(draft.routingEvents);
  }
  if (draft.routingLevels) {
    routing.levels = splitCsv(draft.routingLevels);
  }
  if (draft.routingOutcomes) {
    routing.outcomes = splitCsv(draft.routingOutcomes);
  }
  return Object.keys(routing).length ? routing : null;
}

function removeWizardOutputs(config: LoggingConfig): void {
  config.outputs.http = (config.outputs.http ?? []).filter((output) => !String(output.id).startsWith('http-dest-'));
  config.outputs.otlp = (config.outputs.otlp ?? []).filter((output) => !String(output.id).startsWith('otlp-dest-'));
  config.outputs.sinks = (config.outputs.sinks ?? []).filter((output) => !String(output.id).startsWith('sink-dest-'));
}

function numberOrUndefined(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function splitCsv(value: string): string[] {
  return value.split(',').map((entry) => entry.trim()).filter(Boolean);
}
