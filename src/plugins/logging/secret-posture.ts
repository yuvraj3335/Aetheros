export type SecretPostureStatus = 'healthy' | 'degraded';
export type SecretPostureSeverity = 'warning' | 'error';

export interface SecretReferenceRuntimeState {
  field: string;
  source: string;
  status: 'resolved' | 'missing' | 'error';
  message?: string;
}

export interface SecretPostureIssueRuntimeState {
  code: string;
  severity: SecretPostureSeverity;
  message: string;
}

export interface SecretComponentPostureRuntimeState {
  component: 'auth' | 'tls';
  status: SecretPostureStatus;
  ready: boolean;
  summary: string;
  issues: SecretPostureIssueRuntimeState[];
  references: SecretReferenceRuntimeState[];
  remediation: string[];
}

export interface SecretPostureRuntimeState {
  status: SecretPostureStatus;
  ready: boolean;
  summary: string;
  issueCount: number;
  errorCount: number;
  warningCount: number;
  components: SecretComponentPostureRuntimeState[];
  remediation: string[];
}

export interface SecretPostureCollectionSummaryRuntimeState {
  status: 'healthy' | 'degraded';
  totalEntries: number;
  degradedEntries: number;
  healthyEntries: number;
  issueCount: number;
}

export function combineSecretComponentPostures(
  ...components: Array<SecretComponentPostureRuntimeState | undefined>
): SecretPostureRuntimeState | undefined {
  const active = components
    .filter((component): component is SecretComponentPostureRuntimeState => component !== undefined);

  if (active.length === 0) {
    return undefined;
  }

  const issueCount = active.reduce((total, component) => total + component.issues.length, 0);
  const errorCount = active.reduce(
    (total, component) => total + component.issues.filter((issue) => issue.severity === 'error').length,
    0,
  );
  const warningCount = active.reduce(
    (total, component) => total + component.issues.filter((issue) => issue.severity === 'warning').length,
    0,
  );
  const status: SecretPostureStatus = active.some((component) => component.status === 'degraded')
    ? 'degraded'
    : 'healthy';
  const ready = active.every((component) => component.ready);
  const remediation = dedupeStrings(active.flatMap((component) => component.remediation));
  const summary = status === 'degraded'
    ? `${issueCount} secret reference issue${issueCount === 1 ? '' : 's'} need attention`
    : active.length === 1
      ? `${capitalize(active[0]!.component)} secret references are healthy`
      : 'Auth and TLS secret references are healthy';

  return {
    status,
    ready,
    summary,
    issueCount,
    errorCount,
    warningCount,
    components: active.map(cloneSecretComponentPosture),
    remediation,
  };
}

export function cloneSecretComponentPosture(
  posture: SecretComponentPostureRuntimeState,
): SecretComponentPostureRuntimeState {
  return {
    component: posture.component,
    status: posture.status,
    ready: posture.ready,
    summary: posture.summary,
    issues: posture.issues.map((issue) => ({ ...issue })),
    references: posture.references.map((reference) => ({ ...reference })),
    remediation: [...posture.remediation],
  };
}

export function cloneSecretPosture(
  posture: SecretPostureRuntimeState | undefined,
): SecretPostureRuntimeState | undefined {
  if (!posture) {
    return undefined;
  }

  return {
    status: posture.status,
    ready: posture.ready,
    summary: posture.summary,
    issueCount: posture.issueCount,
    errorCount: posture.errorCount,
    warningCount: posture.warningCount,
    components: posture.components.map(cloneSecretComponentPosture),
    remediation: [...posture.remediation],
  };
}

export function summarizeSecretPostureCollection(
  entries: Array<SecretPostureRuntimeState | undefined>,
): SecretPostureCollectionSummaryRuntimeState {
  const active = entries.filter((entry): entry is SecretPostureRuntimeState => entry !== undefined);
  const degradedEntries = active.filter((entry) => entry.status === 'degraded').length;
  const issueCount = active.reduce((total, entry) => total + entry.issueCount, 0);

  return {
    status: degradedEntries > 0 ? 'degraded' : 'healthy',
    totalEntries: active.length,
    degradedEntries,
    healthyEntries: active.length - degradedEntries,
    issueCount,
  };
}

function dedupeStrings(values: string[]): string[] {
  return [...new Set(values.filter((value) => value.trim().length > 0))];
}

function capitalize(value: string): string {
  return value.length === 0 ? value : value[0]!.toUpperCase() + value.slice(1);
}
