import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { dump as toYaml } from 'js-yaml';
import { useEffect, useMemo, useRef, useState, type Dispatch, type JSX, type KeyboardEvent, type SetStateAction } from 'react';
import { useLocation } from 'react-router-dom';
import { AuthoringPageTemplate } from '../components/page-templates.js';
import {
  Button,
  ButtonLink,
  Card,
  CodeBlock,
  EmptyState,
  PageHeader,
  WorkflowHandoff,
} from '../components/ui.js';
import {
  applyLoggingConfig,
  asConfigSnapshot,
  configQueryOptions,
  OPERATOR_QUERY_KEYS,
  runPreflight,
} from '../lib/api.js';
import { downloadTextFile } from '../lib/format.js';
import { getLoggingConfig } from '../lib/runtime.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type { PreflightResponse } from '../types/api.js';
import { buildSetupConfig, hydrateSetupDraft, serializeSetupDraftForSync } from './setup-page/config.js';
import { buildStepGuide } from './setup-page/guide.js';
import { renderReviewEvidence, renderReviewStep } from './setup-page/review.js';
import {
  SetupStepChecklist,
  renderAuditStep,
  renderBasicsStep,
  renderDeliveryStep,
  renderLocalStep,
  renderPrivacyStep,
  renderRemoteStep,
} from './setup-page/steps.js';
import {
  ACTION_ROW_CLASS,
  STEP_CARD_CLASS,
  STEP_CARD_HELP_IDS,
  STEPS,
  STEP_NAV_BUTTON_ACTIVE_CLASS,
  STEP_NAV_BUTTON_COMPLETE_CLASS,
  STEP_NAV_BUTTON_PENDING_CLASS,
  STEP_NAV_LIST_CLASS,
  STEP_NAV_SCROLL_CLASS,
  STEP_NAV_TRACK_CLASS,
  STEP_WELCOME_CLASS,
  WORKSPACE_HEADER_CLASS,
  type SetupDraft,
  withHelpId,
} from './setup-page/types.js';
import { readTrimmedString } from './setup-page/utils.js';
import {
  buildProxyProbeCommand,
  describeWelcomePath,
  getWelcomePathLabel,
  getWelcomeSetupStep,
  resolveWelcomeSetupPath,
} from './setup-page/welcome.js';

export function SetupPage(): JSX.Element {
  const location = useLocation();
  const welcomePath = useMemo(() => resolveWelcomeSetupPath(location.search), [location.search]);

  return <SetupPageSession key={welcomePath ?? 'default'} welcomePath={welcomePath} />;
}

function SetupPageSession({
  welcomePath,
}: {
  welcomePath: ReturnType<typeof resolveWelcomeSetupPath>;
}): JSX.Element {
  const [step, setStep] = useState(() => (welcomePath ? getWelcomeSetupStep(welcomePath) : 0));
  const [draftOverride, setDraftOverride] = useState<SetupDraft | null>(null);
  const [preflightResultState, setPreflightResultState] = useState<{
    draftSignature: string;
    result: PreflightResponse;
  } | null>(null);
  const [appliedDraftSignature, setAppliedDraftSignature] = useState<string | null>(null);
  const [showApplyHandoff, setShowApplyHandoff] = useState(false);
  const stepButtonRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const hasMountedStepRef = useRef(false);
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const configQuery = useQuery(configQueryOptions());
  const configSnapshot = useMemo(() => asConfigSnapshot(configQuery.data), [configQuery.data]);
  const proxyTarget = useMemo(() => readTrimmedString(configSnapshot?.proxy?.target), [configSnapshot]);
  const liveLoggingConfig = useMemo(() => getLoggingConfig(configSnapshot), [configSnapshot]);
  const hydrated = useMemo(
    () => hydrateSetupDraft(liveLoggingConfig, welcomePath),
    [liveLoggingConfig, welcomePath],
  );
  const liveHydrationSignature = useMemo(
    () => serializeSetupDraftForSync(hydrated.draft),
    [hydrated],
  );
  const effectiveBaselineSignature = showApplyHandoff && appliedDraftSignature
    ? appliedDraftSignature
    : liveHydrationSignature;
  const draft = draftOverride ?? hydrated.draft;
  const draftSyncSignature = useMemo(() => serializeSetupDraftForSync(draft), [draft]);
  const draftDirty = draftSyncSignature !== effectiveBaselineSignature;
  const preflightResult = preflightResultState?.draftSignature === draftSyncSignature
    ? preflightResultState.result
    : null;
  const previewConfig = useMemo(
    () => buildSetupConfig(draft, liveLoggingConfig, hydrated.destinationRef),
    [draft, hydrated, liveLoggingConfig],
  );
  const stepGuide = useMemo(
    () => buildStepGuide(step, draft, preflightResult),
    [draft, preflightResult, step],
  );
  const proxyProbeCommand = useMemo(() => buildProxyProbeCommand(configSnapshot), [configSnapshot]);

  useEffect(() => {
    if (!hasMountedStepRef.current) {
      hasMountedStepRef.current = true;
      return;
    }

    stepButtonRefs.current[step]?.focus();
  }, [step]);

  const setDraft: Dispatch<SetStateAction<SetupDraft>> = (nextDraft) => {
    const resolvedDraft = typeof nextDraft === 'function'
      ? nextDraft(draft)
      : nextDraft;
    const nextSignature = serializeSetupDraftForSync(resolvedDraft);

    setPreflightResultState(null);
    if (showApplyHandoff && appliedDraftSignature && nextSignature !== appliedDraftSignature) {
      setShowApplyHandoff(false);
    }
    setDraftOverride(nextSignature === effectiveBaselineSignature ? null : resolvedDraft);
  };

  const moveToStep = (nextStep: number) => {
    setStep(Math.max(0, Math.min(STEPS.length - 1, nextStep)));
  };

  const handleStepKeyDown = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
      event.preventDefault();
      moveToStep(index + 1);
      return;
    }

    if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveToStep(index - 1);
      return;
    }

    if (event.key === 'Home') {
      event.preventDefault();
      moveToStep(0);
      return;
    }

    if (event.key === 'End') {
      event.preventDefault();
      moveToStep(STEPS.length - 1);
    }
  };

  const applyMutation = useMutation({
    mutationFn: async () => {
      return await applyLoggingConfig({
        actor: 'operator-ui',
        changeSummary: draft.changeSummary || 'Apply guided setup changes',
        config: previewConfig,
      });
    },
    onSuccess: async () => {
      setAppliedDraftSignature(draftSyncSignature);
      setShowApplyHandoff(true);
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
      setPreflightResultState({
        draftSignature: draftSyncSignature,
        result,
      });
      pushToast('Preflight checks completed', 'success');
    },
    onError: (error) => {
      setPreflightResultState(null);
      pushToast(error instanceof Error ? error.message : 'Preflight failed', 'error');
    },
  });

  if (!configSnapshot) {
    return (
      <AuthoringPageTemplate
        header={(
          <PageHeader
            title="Setup"
            subtitle="Configure and apply a logging draft."
            helpId="guided-setup"
          />
        )}
        main={(
          <EmptyState
            actions={configQuery.isError ? (
              <Button tone="primary" onClick={() => void configQuery.refetch()}>
                Retry loading config
              </Button>
            ) : undefined}
            title={configQuery.isError || configQuery.data ? 'Current config unavailable' : 'Loading current config'}
            message={configQuery.isError || configQuery.data
              ? 'Aetheros could not load the current logging config. The guided setup waits for the live config so it can build a safe merged preview instead of overwriting settings with defaults.'
              : 'Loading the current logging config so the guided setup can merge your changes onto the live settings without overwriting them.'}
            tone={configQuery.isError || configQuery.data ? 'error' : 'loading'}
          />
        )}
      />
    );
  }

  return (
    <AuthoringPageTemplate
      header={(
        <PageHeader
          title="Setup"
          subtitle="Configure outputs and review before applying."
          helpId="guided-setup"
        />
      )}
      lead={showApplyHandoff ? (
        <WorkflowHandoff
          eyebrow="Setup applied"
          title="Send one request through Aetheros now"
          summary={welcomePath
            ? `The ${getWelcomePathLabel(welcomePath)} setup path is now live. Run a quick request through the proxy, then confirm the captured payload in Live events.`
            : 'The guided setup draft is now live. Run a quick request through the proxy, then confirm the captured payload in Live events.'}
          detail="Any response status still proves Aetheros saw the request. The goal here is to generate one fresh event you can inspect end to end."
          actions={(
            <>
              <ButtonLink to="/events" tone="primary">
                Open Live events
              </ButtonLink>
              <ButtonLink to="/">
                Open Dashboard
              </ButtonLink>
            </>
          )}
        >
          <CodeBlock language="bash" value={proxyProbeCommand} />
        </WorkflowHandoff>
      ) : (
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 pb-1">
          <div className="min-w-0">
            <h2 className="m-0 text-base font-semibold tracking-tight text-[var(--text)]">
              {welcomePath ? 'Review the partner path before applying' : 'Build a safe logging draft'}
            </h2>
            <p className="m-0 mt-0.5 text-sm text-[var(--text-muted)]">
              {welcomePath
                ? `${getWelcomePathLabel(welcomePath)} defaults loaded. Review before applying.`
                : 'Edit this draft on top of the live config and review changes before publishing.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[var(--text-muted)] shrink-0">
            <span>Step {step + 1} of {STEPS.length}</span>
            <span className="text-[var(--border)]" aria-hidden>·</span>
            <span className="text-[var(--text-soft)]">{STEPS[step]}</span>
            <span className="text-[var(--border)]" aria-hidden>·</span>
            <span>{draftDirty ? 'Unsaved edits' : 'Synced with live config'}</span>
            {step < STEPS.length - 1 ? (
              <>
                <span className="text-[var(--border)]" aria-hidden>·</span>
                <span>Next: {STEPS[step + 1]}</span>
              </>
            ) : null}
          </div>
        </div>
      )}
      main={(
        <Card
          {...withHelpId({
            className: STEP_CARD_CLASS,
          }, STEP_CARD_HELP_IDS[step])}
        >
          <section className={WORKSPACE_HEADER_CLASS}>
            {welcomePath ? (
              <div className={STEP_WELCOME_CLASS}>
                <span className="mt-0.5 h-2 w-2 shrink-0 rounded-full bg-[var(--accent)] opacity-70" />
                <div>
                  <p className="m-0 text-xs font-medium text-[var(--text-soft)]">{getWelcomePathLabel(welcomePath)}</p>
                  <p className="m-0 mt-0.5 text-xs text-[var(--text-muted)] leading-relaxed max-w-[48rem]">
                    {describeWelcomePath(welcomePath)}
                  </p>
                </div>
              </div>
            ) : null}
            <div className="min-w-0">
              <h3 className="m-0 text-base font-semibold tracking-tight text-[var(--text)]">{stepGuide.title}</h3>
              <p className="m-0 mt-1 text-sm text-[var(--text-muted)] leading-relaxed max-w-[44rem]">{stepGuide.summary}</p>
            </div>
            <nav aria-label="Setup steps">
              <div className={STEP_NAV_SCROLL_CLASS}>
                <div className={STEP_NAV_TRACK_CLASS}>
                  <div className={STEP_NAV_LIST_CLASS}>
                    {STEPS.map((label, index) => (
                      <button
                        key={label}
                        aria-current={index === step ? 'step' : undefined}
                        aria-label={`Step ${index + 1} of ${STEPS.length}: ${label}`}
                        className={index === step
                          ? STEP_NAV_BUTTON_ACTIVE_CLASS
                          : index < step
                            ? STEP_NAV_BUTTON_COMPLETE_CLASS
                            : STEP_NAV_BUTTON_PENDING_CLASS}
                        ref={(node) => {
                          stepButtonRefs.current[index] = node;
                        }}
                        onClick={() => moveToStep(index)}
                        onKeyDown={(event) => handleStepKeyDown(index, event)}
                        type="button"
                      >
                        <span className="text-[10px] tabular-nums opacity-60">{index + 1}</span>
                        <span>{label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </nav>
          </section>

          {step === 0 ? renderBasicsStep(draft, setDraft, welcomePath, proxyTarget) : null}
          {step === 1 ? renderLocalStep(draft, setDraft) : null}
          {step === 2 ? renderRemoteStep(draft, setDraft) : null}
          {step === 3 ? renderDeliveryStep(draft, setDraft) : null}
          {step === 4 ? renderPrivacyStep(draft, setDraft) : null}
          {step === 5 ? renderAuditStep(draft, setDraft) : null}
          {step === 6 ? renderReviewStep(draft, setDraft, preflightResult, welcomePath) : null}

          {step < STEPS.length - 1 ? (
            <SetupStepChecklist
              step={step}
              guide={stepGuide}
              welcomePath={welcomePath}
            />
          ) : null}

          <div className={ACTION_ROW_CLASS}>
            {step > 0 ? (
              <Button tone="ghost" onClick={() => moveToStep(step - 1)}>Back</Button>
            ) : null}
            {step < STEPS.length - 1 ? (
              <Button tone="primary" className="ml-auto" onClick={() => moveToStep(step + 1)}>
                Next
              </Button>
            ) : (
              <>
                <Button
                  tone="ghost"
                  onClick={() => {
                    const yaml = toYaml({ plugins: { logging: previewConfig } });
                    downloadTextFile('aetheros-logging-config.yaml', yaml);
                  }}
                >
                  Export YAML
                </Button>
                <Button busy={preflightMutation.isPending} onClick={() => preflightMutation.mutate()}>
                  Run preflight
                </Button>
                <Button busy={applyMutation.isPending} tone="primary" className="ml-auto" onClick={() => applyMutation.mutate()}>
                  Apply setup
                </Button>
              </>
            )}
          </div>
        </Card>
      )}
      sections={step === STEPS.length - 1 ? renderReviewEvidence(previewConfig, preflightResult) : undefined}
    />
  );
}
