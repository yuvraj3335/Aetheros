import { dump as toYaml } from 'js-yaml';
import type { Dispatch, JSX, SetStateAction } from 'react';
import type { LoggingConfig } from '../../../../../shared/api-types.js';
import type { PreflightResponse } from '../../types/api.js';
import {
  Badge,
  ConfigViewer,
  Notice,
  TextInput,
} from '../../components/ui.js';
import {
  describeDeliveryChoice,
  describeDestinationChoice,
  describeLocalSafetyChoice,
  describePrivacyChoice,
  describeRoutingChoice,
  formatPreflightCategoryLabel,
  formatPreflightStatusLabel,
  getPreflightBadgeTone,
  getPreflightHeadline,
  getPreflightNoticeTone,
} from './guide.js';
import { getWelcomePathLabel } from './welcome.js';
import type { SetupDraft, WelcomeSetupPath } from './types.js';
import {
  PREFLIGHT_CATEGORY_ORDER,
  REVIEW_SUMMARY_ROW_CLASS,
  WORKFLOW_SECTION_STACK_CLASS,
  setDraftValue,
} from './types.js';
import { safeJsonStringify } from '../../lib/format.js';

export function renderReviewStep(
  draft: SetupDraft,
  setDraft: Dispatch<SetStateAction<SetupDraft>>,
  preflightResult: PreflightResponse | null,
  welcomePath: WelcomeSetupPath | null,
): JSX.Element {
  return (
    <div className={WORKFLOW_SECTION_STACK_CLASS}>
      {welcomePath ? (
        <Notice tone="info">
          Applies through the standard config-history workflow, even when started from the {getWelcomePathLabel(welcomePath)} partner path.
        </Notice>
      ) : null}

      <div className="grid gap-1.5">
        <div className="flex items-center gap-1.5">
          <label className="text-sm font-medium text-[var(--text)]" htmlFor="review-change-summary">
            Revision note
          </label>
        </div>
        <TextInput
          id="review-change-summary"
          placeholder="Short description for audit history…"
          value={draft.changeSummary}
          onChange={(event) => setDraftValue(setDraft, 'changeSummary', event.currentTarget.value)}
        />
        <p className="text-sm text-[var(--text-muted)]">Saved with this revision for audit history.</p>
      </div>

      <div className="border-t border-[var(--border-subtle)] pt-4">
        <p className="m-0 mb-3 text-sm font-medium text-[var(--text)]">Configuration summary</p>
        <dl className="m-0">
          {[
            {
              label: 'Destination',
              value: describeDestinationChoice(draft),
              detail: describeRoutingChoice(draft),
            },
            {
              label: 'Local output',
              value: describeLocalSafetyChoice(draft),
              detail: draft.fileEnabled ? draft.filePath : undefined,
            },
            {
              label: 'Delivery',
              value: describeDeliveryChoice(draft),
              detail: draft.batchMaxItems.trim() || draft.batchFlushMs.trim() ? 'Custom batch posture' : 'Runtime defaults',
            },
            {
              label: 'Privacy',
              value: describePrivacyChoice(draft),
              detail: draft.auditEnabled ? `${draft.auditPreset} audit` : 'Audit disabled',
            },
            {
              label: 'Merge model',
              value: welcomePath ? `${getWelcomePathLabel(welcomePath)} defaults + live config` : 'Live config + guided edits',
              detail: undefined,
            },
            {
              label: 'Preflight',
              value: preflightResult ? 'Evidence ready' : 'Not run',
              detail: undefined,
            },
          ].map(({ label, value, detail }) => (
            <div key={label} className={REVIEW_SUMMARY_ROW_CLASS}>
              <dt className="text-sm text-[var(--text-muted)] shrink-0">{label}</dt>
              <dd className="m-0 text-right">
                <span className="text-sm font-medium text-[var(--text)]">{value}</span>
                {detail ? <span className="ml-2 text-sm text-[var(--text-muted)]">· {detail}</span> : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>
    </div>
  );
}

export function renderReviewEvidence(
  config: LoggingConfig,
  preflightResult: PreflightResponse | null,
): JSX.Element {
  return (
    <div className="grid gap-5">
      <div className="grid gap-3">
        <div className="flex items-baseline justify-between gap-4">
          <div>
            <p className="m-0 text-sm font-medium text-[var(--text)]">Preflight</p>
            <p className="m-0 text-sm text-[var(--text-muted)]">Validate this draft before applying changes.</p>
          </div>
          {preflightResult ? (
            <Badge tone={getPreflightBadgeTone(preflightResult.summary.failed > 0 ? 'fail' : preflightResult.summary.warnings > 0 ? 'warn' : 'pass')}>
              {preflightResult.summary.passed}/{preflightResult.summary.totalChecks} passed
            </Badge>
          ) : null}
        </div>

        {preflightResult ? (
          <div className="grid gap-0">
            <Notice tone={getPreflightNoticeTone(preflightResult)}>
              {getPreflightHeadline(preflightResult)}
            </Notice>
            <dl className="m-0 mt-3">
              {PREFLIGHT_CATEGORY_ORDER.map((categoryKey) => {
                const category = preflightResult.categories[categoryKey];
                return (
                  <div
                    key={categoryKey}
                    className="flex items-start justify-between gap-6 py-2.5 border-b border-[var(--border-subtle)] last:border-0"
                  >
                    <div className="min-w-0">
                      <dt className="text-sm font-medium text-[var(--text)]">{formatPreflightCategoryLabel(categoryKey)}</dt>
                      <dd className="m-0 mt-0.5 text-sm text-[var(--text-muted)]">{category.summary}</dd>
                    </div>
                    <Badge tone={getPreflightBadgeTone(category.status)} className="shrink-0 mt-0.5">
                      {formatPreflightStatusLabel(category.status)}
                    </Badge>
                  </div>
                );
              })}
            </dl>
            <dl className="m-0 mt-3 flex flex-wrap gap-x-6 gap-y-1">
              {[
                { label: 'Destination checks', value: preflightResult.summary.destinationChecks },
                { label: 'Reusable checks', value: preflightResult.summary.reusableChecks },
                { label: 'Connectivity', value: `${preflightResult.summary.connectivityChecksRun} run` },
                { label: 'Checked', value: new Date(preflightResult.checkedAt).toLocaleTimeString() },
              ].map(({ label, value }) => (
                <div key={label} className="flex items-baseline gap-1.5">
                  <dt className="text-sm text-[var(--text-muted)]">{label}:</dt>
                  <dd className="m-0 text-sm font-medium text-[var(--text-soft)]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        ) : (
          <p className="text-sm text-[var(--text-muted)]">
            Run preflight from the action row above to validate connectivity and readiness.
          </p>
        )}
      </div>

      <div className="grid gap-3 border-t border-[var(--border-subtle)] pt-4">
        <ConfigViewer
          title="JSON preview"
          meta="JSON"
          value={safeJsonStringify(config)}
        />
        <ConfigViewer
          title="YAML preview"
          meta="YAML"
          value={toYaml({ plugins: { logging: config } })}
        />
        {preflightResult ? (
          <ConfigViewer
            title="Preflight result"
            meta="JSON"
            value={safeJsonStringify(preflightResult)}
          />
        ) : null}
      </div>
    </div>
  );
}
