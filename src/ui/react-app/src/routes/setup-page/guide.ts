import type { ReactNode } from 'react';
import type { PreflightResponse } from '../../types/api.js';
import type { PreflightCategoryKey, SetupDraft } from './types.js';
import { splitCsv } from './utils.js';

export interface SetupStepGuide {
  title: string;
  summary: string;
  bullets: string[];
  facts: Array<{ label: string; value: ReactNode }>;
}

export function describeDestinationChoice(draft: SetupDraft): string {
  if (draft.destinationType === 'none') {
    return 'No remote destination';
  }
  return `${draft.destinationType.toUpperCase()}${draft.destinationProfile ? ` · ${draft.destinationProfile}` : ''}${draft.destinationUrl ? ` · ${draft.destinationUrl}` : ''}`;
}

export function describeAuthChoice(draft: SetupDraft): string {
  if (draft.authType === 'none') {
    return 'No auth';
  }
  if (draft.authType === 'bearer') {
    return draft.authTokenEnv ? `Bearer · ${draft.authTokenEnv}` : 'Bearer';
  }
  if (draft.authType === 'basic') {
    return draft.authUsernameEnv || draft.authPasswordEnv ? `Basic · ${draft.authUsernameEnv || '-'}/${draft.authPasswordEnv || '-'}` : 'Basic';
  }
  return draft.authValueEnv ? `Header · ${draft.authHeader} via ${draft.authValueEnv}` : `Header · ${draft.authHeader}`;
}

export function describeRoutingChoice(draft: SetupDraft): string {
  const parts = [
    draft.routingChannels && `${splitCsv(draft.routingChannels).length} channel filter${splitCsv(draft.routingChannels).length === 1 ? '' : 's'}`,
    draft.routingEvents && `${splitCsv(draft.routingEvents).length} event filter${splitCsv(draft.routingEvents).length === 1 ? '' : 's'}`,
    draft.routingLevels && `${splitCsv(draft.routingLevels).length} level filter${splitCsv(draft.routingLevels).length === 1 ? '' : 's'}`,
    draft.routingOutcomes && `${splitCsv(draft.routingOutcomes).length} outcome filter${splitCsv(draft.routingOutcomes).length === 1 ? '' : 's'}`,
  ].filter(Boolean);

  return parts.length > 0 ? parts.join(' · ') : 'All traffic';
}

export function describeMaskingChoice(draft: SetupDraft): string {
  if (!draft.maskingEnabled && !draft.maskingTemplate && !draft.maskingPatterns && !draft.maskingFields) {
    return 'No masking';
  }
  return [
    draft.maskingEnabled ? 'enabled' : 'template-only',
    draft.maskingTemplate || null,
    draft.maskingPatterns ? `${splitCsv(draft.maskingPatterns).length} builtin` : null,
    draft.maskingFields ? `${splitCsv(draft.maskingFields).length} field` : null,
  ].filter(Boolean).join(' · ');
}

export function describeLocalSafetyChoice(draft: SetupDraft): string {
  const parts = [
    draft.stdoutEnabled ? `stdout ${draft.stdoutFormat}` : 'stdout disabled',
    draft.fileEnabled ? `file ${draft.filePath}` : 'file disabled',
  ];

  return parts.join(' · ');
}

export function describeDeliveryChoice(draft: SetupDraft): string {
  return [
    draft.queueMaxItems.trim() ? `queue ${draft.queueMaxItems}` : 'runtime queue',
    draft.batchMaxItems.trim() ? `batch ${draft.batchMaxItems}` : 'runtime batch',
    draft.spilloverEnabled ? `spillover ${draft.spilloverPath}` : 'spillover disabled',
  ].join(' · ');
}

export function describePrivacyChoice(draft: SetupDraft): string {
  return [
    draft.redactionTemplate || draft.redactionProfile || 'no redaction profile',
    splitCsv(draft.redactionHeaders).length > 0 || splitCsv(draft.redactionQuery).length > 0
      ? `${splitCsv(draft.redactionHeaders).length + splitCsv(draft.redactionQuery).length} inline rule${splitCsv(draft.redactionHeaders).length + splitCsv(draft.redactionQuery).length === 1 ? '' : 's'}`
      : 'no inline rules',
    describeMaskingChoice(draft),
  ].join(' · ');
}

export function formatPreflightCategoryLabel(category: PreflightCategoryKey): string {
  if (category === 'validation') return 'Validation';
  if (category === 'reusable') return 'Reusable config';
  if (category === 'secrets') return 'Credentials and TLS';
  if (category === 'spillover') return 'Spillover';
  return 'Connectivity';
}

export function formatPreflightStatusLabel(status: PreflightResponse['categories'][PreflightCategoryKey]['status']): string {
  if (status === 'pass') return 'Passed';
  if (status === 'fail') return 'Failed';
  if (status === 'warn') return 'Warning';
  return 'Skipped';
}

export function getPreflightBadgeTone(
  status: PreflightResponse['categories'][PreflightCategoryKey]['status'],
): 'success' | 'warning' | 'error' | 'info' {
  if (status === 'pass') {
    return 'success';
  }
  if (status === 'fail') {
    return 'error';
  }
  if (status === 'warn') {
    return 'warning';
  }
  return 'info';
}

export function getPreflightNoticeTone(result: PreflightResponse): 'info' | 'warning' | 'danger' {
  if (result.summary.failed > 0) {
    return 'danger';
  }
  if (result.summary.warnings > 0 || result.summary.skipped > 0) {
    return 'warning';
  }
  return 'info';
}

export function getPreflightHeadline(result: PreflightResponse): string {
  if (result.summary.failed > 0) {
    return `Preflight found ${result.summary.failed} failing check${result.summary.failed === 1 ? '' : 's'} that should be resolved before apply.`;
  }
  if (result.summary.warnings > 0 || result.summary.skipped > 0) {
    return 'Preflight completed with warnings or skipped checks. Review the details before applying.';
  }
  return 'Preflight passed across validation, reusable config, credential, spillover, and connectivity checks.';
}

export function buildStepGuide(
  step: number,
  draft: SetupDraft,
  preflightResult: PreflightResponse | null,
): SetupStepGuide {
  if (step === 0) {
    return {
      title: 'Set the default posture',
      summary: 'Set the default logging behavior before configuring destinations.',
      bullets: [
        'Presets seed the most common capture and output expectations — pick the closest match and adjust later.',
        'Schema profile determines the shape downstream tools will see across all destinations.',
        'Sampling is easiest to set here before outputs and audit rules add more complexity.',
      ],
      facts: [
        { label: 'Preset', value: draft.preset },
        { label: 'Schema', value: draft.schemaProfile },
        { label: 'Sampling', value: `${draft.successRate}/${draft.errorRate}/${draft.slowRate}` },
      ],
    };
  }

  if (step === 1) {
    return {
      title: 'Configure local outputs',
      summary: 'Set stdout and file output before enabling remote delivery.',
      bullets: [
        'Stdout is the fastest way to verify capture during first-run and local debugging.',
        'Rolling files add a persistent fallback — only enable them when you need a second trail.',
        'These merge onto the live config, so you can disable inherited file output without deleting the path.',
      ],
      facts: [
        { label: 'Stdout', value: draft.stdoutEnabled ? draft.stdoutFormat : 'disabled' },
        { label: 'File output', value: draft.fileEnabled ? 'enabled' : 'disabled' },
        { label: 'Rotation', value: draft.fileEnabled ? `${draft.fileFrequency} / ${draft.fileMaxFiles || '-'}` : '-' },
      ],
    };
  }

  if (step === 2) {
    return {
      title: 'Add a remote destination',
      summary: 'Configure transport, endpoint, and auth before adding routing filters.',
      bullets: [
        'The draft hydrates from the current live destination so the review preview reflects what changes.',
        'Direct fields stay visible alongside reusable templates so the diff is always clear.',
        'Server-side validation owns the final contract — this step keeps the authoring surface focused.',
      ],
      facts: [
        { label: 'Destination', value: describeDestinationChoice(draft) },
        { label: 'Auth', value: describeAuthChoice(draft) },
        { label: 'Routing', value: describeRoutingChoice(draft) },
      ],
    };
  }

  if (step === 3) {
    return {
      title: 'Configure delivery pressure',
      summary: 'Set queue, batch, and spillover behavior for predictable delivery under load.',
      bullets: [
        'Queue handles short bursts; spillover is the longer-outage safety valve.',
        'Overflow mode is meaningful — `block` changes how backpressure feels on the hot path.',
        'Leave empty to preserve runtime defaults unless you are intentionally diverging.',
      ],
      facts: [
        { label: 'Queue max', value: draft.queueMaxItems.trim() || 'runtime default' },
        { label: 'Overflow', value: draft.queueOverflow.trim() || 'runtime default' },
        { label: 'Spillover', value: draft.spilloverEnabled ? 'enabled' : 'disabled' },
      ],
    };
  }

  if (step === 4) {
    return {
      title: 'Apply privacy controls',
      summary: 'Configure redaction and masking before logs leave the sidecar.',
      bullets: [
        'Use a reusable profile for consistent privacy posture across destinations and environments.',
        'Inline header and query rules are best for targeted adjustments that do not warrant a full profile.',
        'Masking is separate from redaction — use both when you need to hide values but preserve field structure.',
      ],
      facts: [
        { label: 'Redaction', value: draft.redactionTemplate.trim() || draft.redactionProfile || 'none' },
        { label: 'Masking', value: describeMaskingChoice(draft) },
        { label: 'Inline rules', value: `${splitCsv(draft.redactionHeaders).length + splitCsv(draft.redactionQuery).length}` },
      ],
    };
  }

  if (step === 5) {
    return {
      title: 'Configure the audit channel',
      summary: 'Set up the audit channel for high-signal or compliance-sensitive traffic.',
      bullets: [
        'Audit can stay configured but disabled so teams keep the posture visible without paying for it immediately.',
        'Capture response bodies only when that tradeoff is truly worth the extra sensitivity and volume.',
        'Error capture stays separate so operators can preserve high-signal failures even with lighter response logging.',
      ],
      facts: [
        { label: 'Audit channel', value: draft.auditEnabled ? 'enabled' : 'disabled' },
        { label: 'Preset', value: draft.auditPreset },
        { label: 'Capture', value: `${draft.auditCaptureResponse ? 'responses' : 'headers only'} / ${draft.auditCaptureErrors ? 'errors on' : 'errors off'}` },
      ],
    };
  }

  return {
    title: 'Review the merged draft',
    summary: 'Inspect the merged config, run preflight, and apply when the diff looks right.',
    bullets: [
      'JSON and YAML previews reflect the exact payload sent to the admin API on apply.',
      'Preflight runs live readiness checks with connectivity enabled against enabled destinations.',
      'Change summary is stored with the revision so rollback context stays human-readable.',
    ],
    facts: [
      { label: 'Change record', value: draft.changeSummary.trim() || 'Use default summary' },
      { label: 'Preflight', value: preflightResult ? 'completed' : 'not run' },
      { label: 'Merge model', value: 'Live config + guided edits' },
    ],
  };
}
