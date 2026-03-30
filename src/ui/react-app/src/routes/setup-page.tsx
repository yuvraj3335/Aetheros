import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dump as toYaml } from 'js-yaml';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import type { LoggingConfig } from '../../../../shared/api-types.js';
import {
  Badge,
  Button,
  Card,
  CodeBlock,
  Field,
  Notice,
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
const WELCOME_QUERY_PARAM = 'welcome';
const STEP_CARD_HELP_IDS = ['guided-setup', 'stdout', 'destination-workflows', 'delivery-config', 'redaction', 'audit-channel', 'config-history'] as const;

type WelcomeSetupPath = 'datadog' | 'elastic' | 'loki' | 'otlp' | 'local';
type SetupDestinationTransport = Exclude<SetupDraft['destinationType'], 'none'>;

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

interface SetupDestinationRef {
  transport: SetupDestinationTransport;
  id: string | null;
  url: string | null;
}

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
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

function createDefaultDraft(): SetupDraft {
  return { ...DEFAULT_DRAFT };
}

function setDraftValue<TKey extends keyof SetupDraft>(
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
  key: TKey,
  value: SetupDraft[TKey],
): void {
  setDraft((current) => ({
    ...current,
    [key]: value,
  } as SetupDraft));
}

function resolveWelcomeSetupPath(search: string): WelcomeSetupPath | null {
  const value = new URLSearchParams(search).get(WELCOME_QUERY_PARAM);
  if (value === 'datadog' || value === 'elastic' || value === 'loki' || value === 'otlp' || value === 'local') {
    return value;
  }

  return null;
}

function buildWelcomeDraftOverrides(path: WelcomeSetupPath): Partial<SetupDraft> {
  if (path === 'datadog') {
    return {
      schemaProfile: 'ecs',
      destinationType: 'http',
      destinationId: 'http-dest-datadog',
      destinationUrl: 'https://http-intake.logs.datadoghq.com/api/v2/logs',
      destinationProfile: 'datadog',
      authType: 'header',
      authHeader: 'dd-api-key',
      authValueEnv: 'DD_API_KEY',
      changeSummary: 'Prepare Datadog delivery from the first-run welcome flow',
    };
  }

  if (path === 'elastic') {
    return {
      schemaProfile: 'ecs',
      destinationType: 'http',
      destinationId: 'http-dest-elastic',
      destinationUrl: 'https://elastic.example.com/_bulk',
      destinationProfile: 'elastic',
      authType: 'basic',
      authUsernameEnv: 'ELASTIC_USERNAME',
      authPasswordEnv: 'ELASTIC_PASSWORD',
      changeSummary: 'Prepare Elastic delivery from the first-run welcome flow',
    };
  }

  if (path === 'loki') {
    return {
      destinationType: 'http',
      destinationId: 'http-dest-loki',
      destinationUrl: 'https://loki.example.com/loki/api/v1/push',
      destinationProfile: 'loki',
      changeSummary: 'Prepare Loki delivery from the first-run welcome flow',
    };
  }

  if (path === 'otlp') {
    return {
      schemaProfile: 'otel-flat',
      destinationType: 'otlp',
      destinationId: 'otlp-dest-collector',
      destinationUrl: 'https://otel-collector.internal:4318/v1/logs',
      authType: 'bearer',
      authTokenEnv: 'OTLP_TOKEN',
      changeSummary: 'Prepare OTLP collector delivery from the first-run welcome flow',
    };
  }

  return {
    destinationType: 'none',
    changeSummary: 'Keep PlugCore on local JSON logs from the first-run welcome flow',
  };
}

function getWelcomeSetupStep(path: WelcomeSetupPath): number {
  return path === 'local' ? 1 : 2;
}

function describeWelcomePath(path: WelcomeSetupPath): string {
  if (path === 'datadog') {
    return 'Datadog path loaded. The remote-destination step is prefilled with the Datadog profile, intake URL, and DD API key env placeholder.';
  }
  if (path === 'elastic') {
    return 'Elastic path loaded. The wizard is prefilled with the bulk endpoint and common basic-auth env placeholders.';
  }
  if (path === 'loki') {
    return 'Loki path loaded. The wizard is prefilled with the Loki partner profile and push endpoint so you can review it before apply.';
  }
  if (path === 'otlp') {
    return 'OTLP Collector path loaded. The wizard is prefilled with OTLP/HTTP defaults, a collector URL, and bearer-token env wiring.';
  }

  return 'Local-only path loaded. The wizard stays on the local JSON logging defaults with no remote destination selected yet.';
}

function getWelcomePathLabel(path: WelcomeSetupPath): string {
  if (path === 'datadog') {
    return 'Datadog';
  }
  if (path === 'elastic') {
    return 'Elastic';
  }
  if (path === 'loki') {
    return 'Loki';
  }
  if (path === 'otlp') {
    return 'OTLP Collector';
  }

  return 'Local-only';
}

export function SetupPage(): JSX.Element {
  const location = useLocation();
  const welcomePath = useMemo(() => resolveWelcomeSetupPath(location.search), [location.search]);
  const [step, setStep] = useState(() => (welcomePath ? getWelcomeSetupStep(welcomePath) : 0));
  const [draft, setDraft] = useState<SetupDraft>(() => createDefaultDraft());
  const [hydratedDestinationRef, setHydratedDestinationRef] = useState<SetupDestinationRef | null>(null);
  const [hydrationSignature, setHydrationSignature] = useState(() => serializeSetupDraftForSync(createDefaultDraft()));
  const [hydrationSourceKey, setHydrationSourceKey] = useState<string | null>(null);
  const [preflightResult, setPreflightResult] = useState<Record<string, unknown> | null>(null);
  const stepButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMountedStepRef = useRef(false);
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const configQuery = useQuery(configQueryOptions());
  const configSnapshot = useMemo(() => asConfigSnapshot(configQuery.data), [configQuery.data]);
  const liveLoggingConfig = useMemo(() => getLoggingConfig(configSnapshot), [configSnapshot]);
  const liveLoggingConfigKey = useMemo(
    () => safeJsonStringify(liveLoggingConfig),
    [liveLoggingConfig],
  );
  const draftSyncSignature = useMemo(() => serializeSetupDraftForSync(draft), [draft]);
  const draftDirty = draftSyncSignature !== hydrationSignature;
  const previewConfig = useMemo(
    () => buildSetupConfig(draft, liveLoggingConfig, hydratedDestinationRef),
    [draft, hydratedDestinationRef, liveLoggingConfig],
  );

  useEffect(() => {
    setStep(welcomePath ? getWelcomeSetupStep(welcomePath) : 0);
    setPreflightResult(null);
    setHydrationSourceKey(null);
  }, [welcomePath]);

  useEffect(() => {
    setPreflightResult(null);
  }, [draft]);

  useEffect(() => {
    const nextHydrationSourceKey = `${welcomePath ?? 'default'}:${liveLoggingConfigKey}`;
    if (hydrationSourceKey === nextHydrationSourceKey) {
      return;
    }

    if (draftDirty && hydrationSourceKey !== null) {
      return;
    }

    const hydrated = hydrateSetupDraft(liveLoggingConfig, welcomePath);
    const nextSignature = serializeSetupDraftForSync(hydrated.draft);

    setDraft(hydrated.draft);
    setHydratedDestinationRef(hydrated.destinationRef);
    setHydrationSignature(nextSignature);
    setHydrationSourceKey(nextHydrationSourceKey);
  }, [draftDirty, hydrationSourceKey, liveLoggingConfig, liveLoggingConfigKey, welcomePath]);

  useEffect(() => {
    if (!hasMountedStepRef.current) {
      hasMountedStepRef.current = true;
      return;
    }

    stepButtonRefs.current[step]?.focus();
  }, [step]);

  const applyMutation = useMutation({
    mutationFn: async () => {
      return await applyLoggingConfig({
        actor: 'operator-ui',
        changeSummary: draft.changeSummary || 'Apply guided setup changes',
        config: previewConfig,
      });
    },
    onSuccess: async () => {
      setHydrationSignature(draftSyncSignature);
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
      setPreflightResult(null);
      pushToast(error instanceof Error ? error.message : 'Preflight failed', 'error');
    },
  });

  if (!configSnapshot) {
    return (
      <div className="page-layout">
        <PageHeader
          {...withHelpId({
            title: 'Setup',
            subtitle: 'Guided logging setup with smart defaults, config preview, preflight checks, and one-click apply.',
            description: (
              <p>
                Guided setup hydrates the live logging config before preview, preflight, or apply so your
                changes merge safely instead of overwriting the running sidecar with defaults.
              </p>
            ),
          }, 'guided-setup')}
        />

        <Card title={configQuery.isError || configQuery.data ? 'Current config unavailable' : 'Loading current config'}>
          <Notice tone={configQuery.isError || configQuery.data ? 'danger' : 'info'}>
            {configQuery.isError || configQuery.data
              ? 'PlugCore could not load the current logging config. The guided setup waits for the live config so it can build a safe merged preview instead of overwriting settings with defaults.'
              : 'Loading the current logging config so the guided setup can merge your changes onto the live settings without overwriting them.'}
          </Notice>

          {configQuery.isError ? (
            <div className="button-row">
              <Button tone="primary" onClick={() => void configQuery.refetch()}>
                Retry loading config
              </Button>
            </div>
          ) : null}
        </Card>
      </div>
    );
  }

  const welcomeStepIndex = welcomePath ? getWelcomeSetupStep(welcomePath) : null;

  return (
    <div className="page-layout">
      <PageHeader
        {...withHelpId({
          title: 'Setup',
          subtitle: 'Guided logging setup with smart defaults, config preview, preflight checks, and one-click apply.',
          description: (
            <p>
              Guided setup always starts from the current live logging config, so previews, preflight checks,
              and applies keep existing delivery, privacy, and output settings intact unless you change them here.
            </p>
          ),
        }, 'guided-setup')}
      />

      <div className="setup-flow-layout">
        <div className="setup-flow-sidebar">
          <section className="setup-context-panel">
            <div className="setup-context-header">
              <div className="setup-context-copy">
                <p className="eyebrow">{welcomePath ? 'First-run path' : 'Guided setup'}</p>
                <h2>{welcomePath ? `${getWelcomePathLabel(welcomePath)} path loaded` : 'Safe merged preview'}</h2>
                <p className="muted-copy">
                  {welcomePath
                    ? describeWelcomePath(welcomePath)
                    : 'Every step starts from the live logging config. Previews, preflight checks, and applies merge onto what PlugCore is already running instead of replacing it with static defaults.'}
                </p>
              </div>
              <div className="setup-context-badges">
                <Badge tone="info">Step {step + 1} of {STEPS.length}</Badge>
                <Badge tone={welcomePath ? 'success' : 'muted'}>
                  {welcomePath && welcomeStepIndex !== null ? STEPS[welcomeStepIndex] : 'Live config aware'}
                </Badge>
              </div>
            </div>

            <div className="setup-context-facts">
              <div className="setup-context-fact">
                <span>Current focus</span>
                <strong>{STEPS[step]}</strong>
              </div>
              <div className="setup-context-fact">
                <span>Live merge model</span>
                <strong>Preserve existing outputs and policy</strong>
              </div>
              <div className="setup-context-fact">
                <span>{welcomePath ? 'Loaded path' : 'Workflow'}</span>
                <strong>{welcomePath ? getWelcomePathLabel(welcomePath) : 'Guided logging setup'}</strong>
              </div>
            </div>
          </section>

          <Card {...withHelpId({ title: 'Wizard Progress' }, 'guided-setup')}>
            <div className="wizard-steps">
              {STEPS.map((label, index) => (
                <button
                  key={label}
                  aria-current={index === step ? 'step' : undefined}
                  aria-label={`Step ${index + 1} of ${STEPS.length}: ${label}`}
                  className={index === step ? 'wizard-step wizard-step-active' : index < step ? 'wizard-step wizard-step-complete' : 'wizard-step'}
                  ref={(node) => {
                    stepButtonRefs.current[index] = node;
                  }}
                  onClick={() => setStep(index)}
                  type="button"
                >
                  <span>{index + 1}</span>
                  <strong>{label}</strong>
                </button>
              ))}
            </div>
          </Card>
        </div>

        <div className="setup-flow-main">
          <Card {...withHelpId({ title: STEPS[step] }, STEP_CARD_HELP_IDS[step])}>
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
      </div>
    </div>
  );
}

function renderBasicsStep(
  draft: SetupDraft,
  setDraft: React.Dispatch<React.SetStateAction<SetupDraft>>,
): JSX.Element {
  return (
    <div className="form-grid">
      <Field
        {...withHelpId({
          label: 'Preset',
          hint: "Controls PlugCore's default local outputs and capture posture.",
        }, 'guided-setup')}
      >
        <SelectInput value={draft.preset} onChange={(event) => setDraftValue(setDraft, 'preset', event.currentTarget.value)}>
          <option value="service">Service</option>
          <option value="dev">Development</option>
          <option value="high-volume">High Volume</option>
          <option value="compliance">Compliance</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Log level' }, 'log-levels')}>
        <SelectInput value={draft.level} onChange={(event) => setDraftValue(setDraft, 'level', event.currentTarget.value)}>
          <option value="debug">debug</option>
          <option value="info">info</option>
          <option value="warn">warn</option>
          <option value="error">error</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Schema profile' }, 'schema-profiles')}>
        <SelectInput value={draft.schemaProfile} onChange={(event) => setDraftValue(setDraft, 'schemaProfile', event.currentTarget.value)}>
          <option value="plugcore">plugcore</option>
          <option value="ecs">ecs</option>
          <option value="otel-flat">otel-flat</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Success rate' }, 'sampling')}>
        <TextInput value={draft.successRate} onChange={(event) => setDraftValue(setDraft, 'successRate', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Error rate' }, 'sampling')}>
        <TextInput value={draft.errorRate} onChange={(event) => setDraftValue(setDraft, 'errorRate', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Slow request rate' }, 'sampling')}>
        <TextInput value={draft.slowRate} onChange={(event) => setDraftValue(setDraft, 'slowRate', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Slow threshold (ms)' }, 'sampling')}>
        <TextInput value={draft.slowThresholdMs} onChange={(event) => setDraftValue(setDraft, 'slowThresholdMs', event.currentTarget.value)} />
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
      <Field {...withHelpId({ label: 'Stdout enabled' }, 'stdout')}>
        <SelectInput value={draft.stdoutEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'stdoutEnabled', event.currentTarget.value === 'yes')}>
          <option value="yes">yes</option>
          <option value="no">no</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Stdout format' }, 'stdout')}>
        <SelectInput value={draft.stdoutFormat} onChange={(event) => setDraftValue(setDraft, 'stdoutFormat', event.currentTarget.value)}>
          <option value="json">json</option>
          <option value="pretty">pretty</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'File logging enabled' }, 'file-outputs')}>
        <SelectInput value={draft.fileEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'fileEnabled', event.currentTarget.value === 'yes')}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'File path' }, 'file-outputs')}>
        <TextInput value={draft.filePath} onChange={(event) => setDraftValue(setDraft, 'filePath', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Rotation frequency' }, 'file-outputs')}>
        <SelectInput value={draft.fileFrequency} onChange={(event) => setDraftValue(setDraft, 'fileFrequency', event.currentTarget.value)}>
          <option value="daily">daily</option>
          <option value="hourly">hourly</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Max files' }, 'file-outputs')}>
        <TextInput value={draft.fileMaxFiles} onChange={(event) => setDraftValue(setDraft, 'fileMaxFiles', event.currentTarget.value)} />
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
      <Field {...withHelpId({ label: 'Destination type' }, 'destination-workflows')}>
        <SelectInput value={draft.destinationType} onChange={(event) => setDraftValue(setDraft, 'destinationType', event.currentTarget.value as SetupDraft['destinationType'])}>
          <option value="none">None</option>
          <option value="http">HTTP</option>
          <option value="otlp">OTLP</option>
          <option value="sinks">Sink</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Destination id' }, 'destination-workflows')}>
        <TextInput value={draft.destinationId} onChange={(event) => setDraftValue(setDraft, 'destinationId', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Destination URL' }, 'destination-workflows')}>
        <TextInput value={draft.destinationUrl} onChange={(event) => setDraftValue(setDraft, 'destinationUrl', event.currentTarget.value)} />
      </Field>
      <Field
        {...withHelpId({
          label: 'Profile or sink type',
          hint: 'Use Datadog, Elastic, Loki, buffered-http, or a compatible runtime profile.',
        }, 'destination-workflows')}
      >
        <TextInput value={draft.destinationProfile} onChange={(event) => setDraftValue(setDraft, 'destinationProfile', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Reusable template' }, 'templates-defaults')}>
        <TextInput value={draft.destinationTemplate} onChange={(event) => setDraftValue(setDraft, 'destinationTemplate', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Auth type' }, 'transport-auth')}>
        <SelectInput value={draft.authType} onChange={(event) => setDraftValue(setDraft, 'authType', event.currentTarget.value as SetupDraft['authType'])}>
          <option value="none">none</option>
          <option value="bearer">bearer</option>
          <option value="basic">basic</option>
          <option value="header">header</option>
        </SelectInput>
      </Field>
      {draft.authType === 'bearer' ? (
        <Field {...withHelpId({ label: 'Token env var' }, 'transport-auth')}>
          <TextInput value={draft.authTokenEnv} onChange={(event) => setDraftValue(setDraft, 'authTokenEnv', event.currentTarget.value)} />
        </Field>
      ) : null}
      {draft.authType === 'basic' ? (
        <>
          <Field {...withHelpId({ label: 'Username env var' }, 'transport-auth')}>
            <TextInput value={draft.authUsernameEnv} onChange={(event) => setDraftValue(setDraft, 'authUsernameEnv', event.currentTarget.value)} />
          </Field>
          <Field {...withHelpId({ label: 'Password env var' }, 'transport-auth')}>
            <TextInput value={draft.authPasswordEnv} onChange={(event) => setDraftValue(setDraft, 'authPasswordEnv', event.currentTarget.value)} />
          </Field>
        </>
      ) : null}
      {draft.authType === 'header' ? (
        <>
          <Field {...withHelpId({ label: 'Header name' }, 'transport-auth')}>
            <TextInput value={draft.authHeader} onChange={(event) => setDraftValue(setDraft, 'authHeader', event.currentTarget.value)} />
          </Field>
          <Field {...withHelpId({ label: 'Header value env var' }, 'transport-auth')}>
            <TextInput value={draft.authValueEnv} onChange={(event) => setDraftValue(setDraft, 'authValueEnv', event.currentTarget.value)} />
          </Field>
        </>
      ) : null}
      <Field {...withHelpId({ label: 'Routing channels' }, 'channel-routing')}>
        <TextInput value={draft.routingChannels} onChange={(event) => setDraftValue(setDraft, 'routingChannels', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Routing events' }, 'event-routing')}>
        <TextInput value={draft.routingEvents} onChange={(event) => setDraftValue(setDraft, 'routingEvents', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Routing levels' }, 'level-routing')}>
        <TextInput value={draft.routingLevels} onChange={(event) => setDraftValue(setDraft, 'routingLevels', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Routing outcomes' }, 'outcome-routing')}>
        <TextInput value={draft.routingOutcomes} onChange={(event) => setDraftValue(setDraft, 'routingOutcomes', event.currentTarget.value)} />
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
      <Field {...withHelpId({ label: 'Queue max items' }, 'delivery-config')}>
        <TextInput value={draft.queueMaxItems} onChange={(event) => setDraftValue(setDraft, 'queueMaxItems', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Queue overflow' }, 'delivery-config')}>
        <SelectInput value={draft.queueOverflow} onChange={(event) => setDraftValue(setDraft, 'queueOverflow', event.currentTarget.value)}>
          <option value="">runtime default</option>
          <option value="drop-oldest">drop-oldest</option>
          <option value="drop-newest">drop-newest</option>
          <option value="block">block</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Batch max items' }, 'delivery-config')}>
        <TextInput value={draft.batchMaxItems} onChange={(event) => setDraftValue(setDraft, 'batchMaxItems', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Batch flush interval (ms)' }, 'delivery-config')}>
        <TextInput value={draft.batchFlushMs} onChange={(event) => setDraftValue(setDraft, 'batchFlushMs', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Disk spillover enabled' }, 'spillover')}>
        <SelectInput value={draft.spilloverEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'spilloverEnabled', event.currentTarget.value === 'yes')}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Spillover path' }, 'spillover')}>
        <TextInput value={draft.spilloverPath} onChange={(event) => setDraftValue(setDraft, 'spilloverPath', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Spillover max items' }, 'spillover')}>
        <TextInput value={draft.spilloverMaxItems} onChange={(event) => setDraftValue(setDraft, 'spilloverMaxItems', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Spillover max bytes' }, 'spillover')}>
        <TextInput value={draft.spilloverMaxBytes} onChange={(event) => setDraftValue(setDraft, 'spilloverMaxBytes', event.currentTarget.value)} />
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
      <Field {...withHelpId({ label: 'Reusable redaction profile' }, 'redaction')}>
        <TextInput value={draft.redactionTemplate} onChange={(event) => setDraftValue(setDraft, 'redactionTemplate', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Built-in redaction profile' }, 'redaction')}>
        <SelectInput value={draft.redactionProfile} onChange={(event) => setDraftValue(setDraft, 'redactionProfile', event.currentTarget.value)}>
          <option value="">none</option>
          <option value="default">default</option>
          <option value="strict">strict</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Headers to redact' }, 'redaction')}>
        <TextInput value={draft.redactionHeaders} onChange={(event) => setDraftValue(setDraft, 'redactionHeaders', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Query params to redact' }, 'redaction')}>
        <TextInput value={draft.redactionQuery} onChange={(event) => setDraftValue(setDraft, 'redactionQuery', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Masking enabled' }, 'masking')}>
        <SelectInput value={draft.maskingEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'maskingEnabled', event.currentTarget.value === 'yes')}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Reusable masking profile' }, 'masking')}>
        <TextInput value={draft.maskingTemplate} onChange={(event) => setDraftValue(setDraft, 'maskingTemplate', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Mask builtin patterns' }, 'masking')}>
        <TextInput value={draft.maskingPatterns} onChange={(event) => setDraftValue(setDraft, 'maskingPatterns', event.currentTarget.value)} />
      </Field>
      <Field {...withHelpId({ label: 'Mask fields' }, 'masking')}>
        <TextInput value={draft.maskingFields} onChange={(event) => setDraftValue(setDraft, 'maskingFields', event.currentTarget.value)} />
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
      <Field {...withHelpId({ label: 'Audit channel enabled' }, 'audit-channel')}>
        <SelectInput value={draft.auditEnabled ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditEnabled', event.currentTarget.value === 'yes')}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Audit preset' }, 'audit-channel')}>
        <SelectInput value={draft.auditPreset} onChange={(event) => setDraftValue(setDraft, 'auditPreset', event.currentTarget.value)}>
          <option value="compliance">compliance</option>
          <option value="service">service</option>
          <option value="high-volume">high-volume</option>
          <option value="dev">dev</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Capture response bodies' }, 'audit-channel')}>
        <SelectInput value={draft.auditCaptureResponse ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditCaptureResponse', event.currentTarget.value === 'yes')}>
          <option value="no">no</option>
          <option value="yes">yes</option>
        </SelectInput>
      </Field>
      <Field {...withHelpId({ label: 'Capture error details' }, 'audit-channel')}>
        <SelectInput value={draft.auditCaptureErrors ? 'yes' : 'no'} onChange={(event) => setDraftValue(setDraft, 'auditCaptureErrors', event.currentTarget.value === 'yes')}>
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
      <Field
        {...withHelpId({
          label: 'Change summary',
          hint: 'Stored with the config revision for audit and rollback context.',
        }, 'config-history')}
      >
        <TextInput value={draft.changeSummary} onChange={(event) => setDraftValue(setDraft, 'changeSummary', event.currentTarget.value)} />
      </Field>

      <Card {...withHelpId({ title: 'JSON Preview' }, 'guided-setup')}>
        <CodeBlock language="json" value={safeJsonStringify(config)} />
      </Card>

      <Card {...withHelpId({ title: 'YAML Preview' }, 'guided-setup')}>
        <CodeBlock language="yaml" value={toYaml({ plugins: { logging: config } })} />
      </Card>

      {preflightResult ? (
        <Card {...withHelpId({ title: 'Preflight Result' }, 'guided-setup')}>
          <CodeBlock language="json" value={safeJsonStringify(preflightResult)} />
        </Card>
      ) : null}
    </div>
  );
}

function buildSetupConfig(
  draft: SetupDraft,
  baseConfig: LoggingConfig | null,
  hydratedDestinationRef: SetupDestinationRef | null,
): LoggingConfig {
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
  } else if (config.outputs.file) {
    config.outputs.file = {
      ...config.outputs.file,
      enabled: false,
    };
  }

  removeWizardOutputs(config, hydratedDestinationRef);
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
      enabled: true,
      preset: draft.auditPreset as LoggingConfig['preset'],
      capture: {
        ...(config.audit?.capture ?? {}),
        response: {
          ...(config.audit?.capture?.response ?? {}),
          enabled: true,
          body: draft.auditCaptureResponse,
        },
        error: {
          ...(config.audit?.capture?.error ?? {}),
          enabled: draft.auditCaptureErrors,
        },
      },
    };
  } else if (config.audit) {
    config.audit = {
      ...config.audit,
      enabled: false,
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

function removeWizardOutputs(
  config: LoggingConfig,
  hydratedDestinationRef: SetupDestinationRef | null,
): void {
  config.outputs.http = (config.outputs.http ?? []).filter((output) => !shouldRemoveDraftDestination('http', output, hydratedDestinationRef));
  config.outputs.otlp = (config.outputs.otlp ?? []).filter((output) => !shouldRemoveDraftDestination('otlp', output, hydratedDestinationRef));
  config.outputs.sinks = (config.outputs.sinks ?? []).filter((output) => !shouldRemoveDraftDestination('sinks', output, hydratedDestinationRef));
}

function numberOrUndefined(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function splitCsv(value: string): string[] {
  return value.split(',').map((entry) => entry.trim()).filter(Boolean);
}

function serializeSetupDraftForSync(draft: SetupDraft): string {
  return JSON.stringify({
    ...draft,
    changeSummary: '',
  });
}

function hydrateSetupDraft(
  config: LoggingConfig | null,
  welcomePath: WelcomeSetupPath | null,
): {
  draft: SetupDraft;
  destinationRef: SetupDestinationRef | null;
} {
  const draft = createDefaultDraft();

  if (config) {
    draft.preset = config.preset ?? draft.preset;
    draft.level = config.level ?? draft.level;
    draft.schemaProfile = config.schemaProfile ?? draft.schemaProfile;
    draft.successRate = stringifyNumber(config.sampling?.successRate, draft.successRate);
    draft.errorRate = stringifyNumber(config.sampling?.errorRate, draft.errorRate);
    draft.slowRate = stringifyNumber(config.sampling?.slowRequests?.rate, draft.slowRate);
    draft.slowThresholdMs = stringifyNumber(config.sampling?.slowRequests?.thresholdMs, draft.slowThresholdMs);

    draft.stdoutEnabled = config.outputs?.stdout?.enabled !== false;
    draft.stdoutFormat = config.outputs?.stdout?.format ?? draft.stdoutFormat;
    draft.fileEnabled = config.outputs?.file?.enabled === true;
    draft.filePath = config.outputs?.file?.path ?? draft.filePath;
    draft.fileFrequency = config.outputs?.file?.frequency ?? draft.fileFrequency;
    draft.fileMaxFiles = stringifyNumber(config.outputs?.file?.maxFiles, draft.fileMaxFiles);

    draft.queueMaxItems = stringifyNumber(config.delivery?.queue?.maxItems, draft.queueMaxItems);
    draft.queueOverflow = config.delivery?.queue?.overflow ?? '';
    draft.batchMaxItems = stringifyNumber(config.delivery?.batch?.maxItems, draft.batchMaxItems);
    draft.batchFlushMs = stringifyNumber(config.delivery?.batch?.flushIntervalMs, draft.batchFlushMs);
    draft.spilloverEnabled = config.delivery?.spillover?.enabled === true;
    draft.spilloverPath = config.delivery?.spillover?.path ?? draft.spilloverPath;
    draft.spilloverMaxItems = stringifyNumber(config.delivery?.spillover?.maxItems, draft.spilloverMaxItems);
    draft.spilloverMaxBytes = stringifyNumber(config.delivery?.spillover?.maxBytes, draft.spilloverMaxBytes);

    draft.redactionTemplate = config.redaction?.template ?? '';
    draft.redactionProfile = config.redaction?.profile ?? '';
    draft.redactionHeaders = joinCsv(config.redaction?.headers);
    draft.redactionQuery = joinCsv(config.redaction?.queryParams);
    draft.maskingEnabled = config.redaction?.masking?.enabled === true;
    draft.maskingTemplate = config.redaction?.masking?.template ?? '';
    draft.maskingPatterns = joinCsv(config.redaction?.masking?.builtinPatterns);
    draft.maskingFields = joinCsv(config.redaction?.masking?.maskFields);

    draft.auditEnabled = config.audit?.enabled === true;
    draft.auditPreset = config.audit?.preset ?? draft.auditPreset;
    draft.auditCaptureResponse = config.audit?.capture?.response?.body === true;
    draft.auditCaptureErrors = config.audit?.capture?.error?.enabled ?? draft.auditCaptureErrors;
  }

  const hydratedDestination = selectHydratedDestination(config);
  if (hydratedDestination) {
    draft.destinationType = hydratedDestination.transport;
    draft.destinationId = hydratedDestination.id ?? draft.destinationId;
    draft.destinationUrl = hydratedDestination.url ?? '';
    draft.destinationTemplate = hydratedDestination.template ?? '';
    draft.destinationProfile = hydratedDestination.profile ?? '';
    draft.authType = hydratedDestination.authType;
    draft.authHeader = hydratedDestination.authHeader ?? draft.authHeader;
    draft.authTokenEnv = hydratedDestination.authTokenEnv ?? '';
    draft.authUsernameEnv = hydratedDestination.authUsernameEnv ?? '';
    draft.authPasswordEnv = hydratedDestination.authPasswordEnv ?? '';
    draft.authValueEnv = hydratedDestination.authValueEnv ?? '';
    draft.routingChannels = joinCsv(hydratedDestination.routing?.channels);
    draft.routingEvents = joinCsv(hydratedDestination.routing?.events);
    draft.routingLevels = joinCsv(hydratedDestination.routing?.levels);
    draft.routingOutcomes = joinCsv(hydratedDestination.routing?.outcomes);
  }

  if (welcomePath) {
    Object.assign(draft, buildWelcomeDraftOverrides(welcomePath));
  }

  return {
    draft,
    destinationRef: welcomePath ? null : hydratedDestination?.ref ?? null,
  };
}

function selectHydratedDestination(
  config: LoggingConfig | null,
): {
  transport: SetupDestinationTransport;
  id: string | null;
  url: string | null;
  template: string | null;
  profile: string | null;
  authType: SetupDraft['authType'];
  authHeader: string | null;
  authTokenEnv: string | null;
  authUsernameEnv: string | null;
  authPasswordEnv: string | null;
  authValueEnv: string | null;
  routing: LoggingConfig['outputs']['http'][number]['routing'] | LoggingConfig['outputs']['otlp'][number]['routing'] | LoggingConfig['outputs']['sinks'][number]['routing'];
  ref: SetupDestinationRef;
} | null {
  const httpOutput = config?.outputs?.http?.find((output) => output.enabled !== false);
  if (httpOutput) {
    return {
      transport: 'http',
      id: readTrimmedString(httpOutput.id),
      url: readTrimmedString(httpOutput.url),
      template: readTrimmedString(httpOutput.template),
      profile: readTrimmedString(httpOutput.profile),
      ...readAuthDraft(httpOutput.auth),
      routing: httpOutput.routing,
      ref: {
        transport: 'http',
        id: readTrimmedString(httpOutput.id),
        url: readTrimmedString(httpOutput.url),
      },
    };
  }

  const otlpOutput = config?.outputs?.otlp?.find((output) => output.enabled !== false);
  if (otlpOutput) {
    return {
      transport: 'otlp',
      id: readTrimmedString(otlpOutput.id),
      url: readTrimmedString(otlpOutput.url),
      template: readTrimmedString(otlpOutput.template),
      profile: null,
      ...readAuthDraft(otlpOutput.auth),
      routing: otlpOutput.routing,
      ref: {
        transport: 'otlp',
        id: readTrimmedString(otlpOutput.id),
        url: readTrimmedString(otlpOutput.url),
      },
    };
  }

  const sinkOutput = config?.outputs?.sinks?.find((output) => output.enabled !== false);
  if (sinkOutput) {
    return {
      transport: 'sinks',
      id: readTrimmedString(sinkOutput.id),
      url: readTrimmedString((sinkOutput.config as { url?: unknown } | undefined)?.url),
      template: readTrimmedString(sinkOutput.template),
      profile: readTrimmedString(sinkOutput.type ?? sinkOutput.profile),
      authType: 'none',
      authHeader: null,
      authTokenEnv: null,
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
      routing: sinkOutput.routing,
      ref: {
        transport: 'sinks',
        id: readTrimmedString(sinkOutput.id),
        url: readTrimmedString((sinkOutput.config as { url?: unknown } | undefined)?.url),
      },
    };
  }

  return null;
}

function readAuthDraft(auth: LoggingConfig['outputs']['http'][number]['auth']): {
  authType: SetupDraft['authType'];
  authHeader: string | null;
  authTokenEnv: string | null;
  authUsernameEnv: string | null;
  authPasswordEnv: string | null;
  authValueEnv: string | null;
} {
  if (!auth) {
    return {
      authType: 'none',
      authHeader: null,
      authTokenEnv: null,
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
    };
  }

  if (auth.type === 'bearer') {
    return {
      authType: 'bearer',
      authHeader: readTrimmedString(auth.header) ?? 'authorization',
      authTokenEnv: readTrimmedString(auth.tokenEnv),
      authUsernameEnv: null,
      authPasswordEnv: null,
      authValueEnv: null,
    };
  }

  if (auth.type === 'basic') {
    return {
      authType: 'basic',
      authHeader: readTrimmedString(auth.header),
      authTokenEnv: null,
      authUsernameEnv: readTrimmedString(auth.usernameEnv),
      authPasswordEnv: readTrimmedString(auth.passwordEnv),
      authValueEnv: null,
    };
  }

  return {
    authType: 'header',
    authHeader: readTrimmedString(auth.header) ?? 'authorization',
    authTokenEnv: null,
    authUsernameEnv: null,
    authPasswordEnv: null,
    authValueEnv: readTrimmedString(auth.valueEnv),
  };
}

function stringifyNumber(value: number | undefined, fallback = ''): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : fallback;
}

function joinCsv(values: unknown): string {
  return Array.isArray(values)
    ? values
      .map((value) => (typeof value === 'string' ? value.trim() : String(value)))
      .filter(Boolean)
      .join(', ')
    : '';
}

function readTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function shouldRemoveDraftDestination(
  transport: SetupDestinationTransport,
  output: { id?: string } & Record<string, unknown>,
  hydratedDestinationRef: SetupDestinationRef | null,
): boolean {
  const id = readTrimmedString(output.id);
  const matchesGeneratedId = transport === 'http'
    ? id?.startsWith('http-dest-')
    : transport === 'otlp'
      ? id?.startsWith('otlp-dest-')
      : id?.startsWith('sink-dest-');

  if (matchesGeneratedId) {
    return true;
  }

  if (!hydratedDestinationRef || hydratedDestinationRef.transport !== transport) {
    return false;
  }

  if (hydratedDestinationRef.id && id === hydratedDestinationRef.id) {
    return true;
  }

  if (!hydratedDestinationRef.url) {
    return false;
  }

  const outputUrl = transport === 'sinks'
    ? readTrimmedString((output.config as { url?: unknown } | undefined)?.url)
    : readTrimmedString(output.url);

  return outputUrl === hydratedDestinationRef.url;
}
