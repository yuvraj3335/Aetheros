import {
  useEffect,
  useId,
  useMemo,
  useState,
  type TextareaHTMLAttributes,
  type UIEventHandler,
} from 'react';
import { buildConfigDiff } from '../../../../plugins/config-history.js';
import type { LoggingConfig } from '../../../../shared/api-types.js';
import { useConfigQuery, useDeleteRuleMutation, useLoggingPluginQuery, useRulesQuery } from '../hooks/use-operator-data.js';
import {
  useApplyLoggingConfigMutation,
  useCreateRuleMutation,
  useRollbackLoggingConfigMutation,
  useTestRuleMutation,
  useUpdateGlobalConfigMutation,
  useUpdateRuleMutation,
} from '../hooks/use-operator-data.js';
import { OperationsPageTemplate } from '../components/page-templates.js';
import { api } from '../lib/api.js';
import { buildConfigValidationLineAnnotations } from '../lib/config-validation-annotations.js';
import { downloadTextFile, parseJsonText } from '../lib/logging-config.js';
import { cn, formatBytes, formatMs, formatNumber, formatRelativeTime, formatTime } from '../lib/format.js';
import { useConfigHistoryQuery } from '../hooks/use-operator-data.js';
import {
  BUTTON_ROW_CLASS,
  MONO_TEXT_CLASS,
  TABLE_SUBTLE_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type {
  ConfigExportResponse,
  ConfigHistoryDiffResponse,
  ConfigHistoryRevisionResponse,
  ConfigImportResponse,
  ConfigValidationResponse,
  RuleTestResponse,
} from '../types/api.js';
import {
  Badge,
  Button,
  ConfigViewer,
  DataTable,
  DisclosureSection,
  Field,
  KeyValueList,
  Notice,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { ConfirmationDialog } from '../components/confirmation-dialog.js';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '../components/ui/dialog.js';

interface RuleDraft {
  mode: 'create' | 'update';
  id: string;
  enabled: boolean;
  path: string;
  methods: string;
  clientIp: string;
  headersJson: string;
  configJson: string;
  deliveryJson: string;
}

interface PendingImportReview {
  response: ConfigImportResponse;
  diff: ReturnType<typeof buildConfigDiff>;
  baselineAvailable: boolean;
  baselineLabel: string;
}

const DEFAULT_RULE_DRAFT: RuleDraft = {
  mode: 'create',
  id: '',
  enabled: true,
  path: '',
  methods: '',
  clientIp: '',
  headersJson: '',
  configJson: '',
  deliveryJson: '',
};

const IMPORT_FORMAT_OPTIONS: Array<{ value: ConfigImportResponse['format']; label: string; hint: string }> = [
  { value: 'otel', label: 'OTel Collector', hint: 'Collector YAML with exporters and logs pipelines.' },
  { value: 'fluentbit', label: 'Fluent Bit', hint: 'Classic [OUTPUT] blocks or YAML output definitions.' },
  { value: 'yaml', label: 'Aetheros YAML', hint: 'Native Aetheros logging snippets or bootstrap YAML.' },
  { value: 'json', label: 'Aetheros JSON', hint: 'Native Aetheros logging snippets or bootstrap JSON.' },
];

const EXPORT_FORMAT_OPTIONS: Array<{ value: ConfigExportResponse['format']; label: string; hint: string }> = [
  { value: 'otel', label: 'OTel Collector YAML', hint: 'Collector-compatible exporter fragment for the current destinations.' },
  { value: 'yaml', label: 'Aetheros YAML', hint: 'Current logging config as YAML.' },
  { value: 'json', label: 'Aetheros JSON', hint: 'Current logging config as JSON.' },
];

const OTEL_EXPORTABLE_HTTP_PROFILES = new Set(['datadog', 'splunk-hec', 'elastic', 'loki']);

const IMPORT_DROPZONE_CLASS =
  'grid gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel-strong)] p-4 transition-[border-color,background-color] hover:border-[var(--accent-border)] hover:bg-[var(--surface-hover)] cursor-pointer';
const IMPORT_DROPZONE_ACTIVE_CLASS =
  'border-[var(--accent-border)] bg-[var(--surface-hover)]';
const SR_ONLY_CLASS =
  'absolute -m-px h-px w-px overflow-hidden whitespace-nowrap border-0 p-0 [clip:rect(0,0,0,0)]';
const COMPACT_LIST_CLASS = 'm-0 mt-2 list-disc grid gap-2 pl-4 text-[var(--text-muted)]';
const DEFAULT_ADMIN_BODY_LIMIT_BYTES = 1024 * 1024;
const DEFAULT_ADMIN_GLOBAL_RATE_LIMIT = {
  enabled: true,
  windowMs: 60_000,
  maxRequests: 600,
} as const;
const DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT = {
  enabled: true,
  windowMs: 300_000,
  maxFailures: 5,
} as const;

interface HistoryPayloadSummary {
  eyebrow: string;
  title: string;
  summary: string;
  detail?: string;
  facts: Array<{ label: string; value: string }>;
  changedPaths: string[];
  rawTitle: string;
  rawSummary: string;
}

function inferImportFormat(
  fileName: string,
  currentFormat: ConfigImportResponse['format'],
): ConfigImportResponse['format'] {
  const normalized = fileName.trim().toLowerCase();
  if (normalized.endsWith('.json')) {
    return 'json';
  }
  if (normalized.endsWith('.conf') || normalized.endsWith('.ini')) {
    return 'fluentbit';
  }
  if (normalized.includes('fluent')) {
    return 'fluentbit';
  }
  if (normalized.includes('otel') || normalized.includes('opentelemetry') || normalized.includes('collector')) {
    return 'otel';
  }
  return currentFormat;
}

function getRequestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isConfigHistoryRevisionPayload(
  payload: Record<string, unknown>,
): payload is ConfigHistoryRevisionResponse {
  return isRecord(payload.revision) && typeof payload.revision.id === 'string';
}

function isConfigHistoryDiffPayload(
  payload: Record<string, unknown>,
): payload is ConfigHistoryDiffResponse {
  return isRecord(payload.from)
    && isRecord(payload.to)
    && isRecord(payload.summary)
    && Array.isArray(payload.entries);
}

function isRuleTestPayload(
  payload: Record<string, unknown>,
): payload is RuleTestResponse {
  return Array.isArray(payload.matchedEvents) && typeof payload.totalTested === 'number';
}

function describeHistoryPayload(payload: Record<string, unknown>): HistoryPayloadSummary {
  if (isConfigHistoryRevisionPayload(payload)) {
    const { revision } = payload;
    return {
      eyebrow: 'Revision summary',
      title: `Stored revision ${revision.id}`,
      summary: 'Confirm the revision source, note, and timestamp before opening the sanitized JSON snapshot.',
      detail: revision.changeSummary
        ? `Change record: ${revision.changeSummary}`
        : 'This revision did not record a custom change note.',
      facts: [
        { label: 'Revision', value: `#${revision.sequence} ${revision.id}` },
        { label: 'Source', value: revision.source },
        { label: 'Updated', value: formatTime(revision.createdAt) },
        { label: 'Current', value: revision.isCurrent ? 'Current live revision' : 'Historical revision' },
      ],
      changedPaths: [],
      rawTitle: 'Raw revision payload',
      rawSummary: 'Open the sanitized revision JSON only when you need the full snapshot or metadata.',
    };
  }

  if (isConfigHistoryDiffPayload(payload)) {
    return {
      eyebrow: 'Diff summary',
      title: `Revision diff ${payload.from.id} -> ${payload.to.id}`,
      summary: 'Review the changed revision pair and the diff totals before opening the raw before/after payload.',
      detail: payload.truncated
        ? 'The diff list was truncated, so use the raw payload only when you need the full change set.'
        : 'The change summary below is complete for this revision pair.',
      facts: [
        { label: 'From', value: payload.from.id },
        { label: 'To', value: payload.to.id },
        { label: 'Changes', value: `${payload.summary.total} total` },
        { label: 'Added / Removed / Changed', value: `${payload.summary.added} / ${payload.summary.removed} / ${payload.summary.changed}` },
      ],
      changedPaths: payload.entries.slice(0, 4).map((entry) => entry.path),
      rawTitle: 'Raw diff payload',
      rawSummary: 'Open the full diff payload when you need the complete before/after JSON and entry list.',
    };
  }

  if (isRuleTestPayload(payload)) {
    return {
      eyebrow: 'Rule test summary',
      title: 'Previewed rule match results',
      summary: 'Inspect the tested event count and output matches before opening the full raw rule-test payload.',
      detail: payload.deliverySummary
        ? `Delivery posture: ${payload.deliverySummary.outputs.length} matched output${payload.deliverySummary.outputs.length === 1 ? '' : 's'} in the simulated route.`
        : 'No delivery summary was returned for this payload.',
      facts: [
        { label: 'Events tested', value: String(payload.totalTested) },
        { label: 'Matched events', value: String(payload.matchedEvents.length) },
        { label: 'Output matches', value: String(payload.outputMatches?.length ?? 0) },
      ],
      changedPaths: [],
      rawTitle: 'Raw rule test payload',
      rawSummary: 'Open the full payload only when you need the complete matched-event record.',
    };
  }

  return {
    eyebrow: 'Payload summary',
    title: 'Review payload',
    summary: 'Start with the high-level payload shape before opening the full raw JSON body.',
    facts: [
      { label: 'Top-level keys', value: String(Object.keys(payload).length) },
      { label: 'Payload type', value: 'JSON object' },
    ],
    changedPaths: [],
    rawTitle: 'Raw payload',
    rawSummary: 'Open the raw JSON only when you need to inspect the complete payload.',
  };
}

function serializeLoggingConfig(config: LoggingConfig): string {
  return JSON.stringify(config, null, 2);
}

function formatDiffPreviewValue(value: unknown): string {
  if (value === undefined) {
    return '(not set)';
  }

  const serialized = JSON.stringify(value);
  if (typeof serialized !== 'string') {
    return String(value);
  }

  return serialized.length > 96 ? `${serialized.slice(0, 93)}...` : serialized;
}

function describeAdminBodyLimit(bodyLimitBytes: number | undefined): string {
  const resolvedBodyLimit = bodyLimitBytes ?? DEFAULT_ADMIN_BODY_LIMIT_BYTES;
  return bodyLimitBytes == null
    ? `Default (${formatBytes(resolvedBodyLimit)})`
    : `${formatBytes(resolvedBodyLimit)} (${formatNumber(resolvedBodyLimit)} bytes)`;
}

function renderCorsSummary(allowedOrigins: string[] | undefined): JSX.Element {
  const origins = allowedOrigins?.filter((origin) => origin.trim().length > 0) ?? [];
  if (origins.length === 0) {
    return (
      <span>
        Same-origin only.
      </span>
    );
  }

  return (
    <div className="grid gap-1">
      <span>Same-origin plus these allowlisted origins:</span>
      <div className="grid gap-1">
        {origins.map((origin) => (
          <code key={origin} className={MONO_TEXT_CLASS}>
            {origin}
          </code>
        ))}
      </div>
    </div>
  );
}

function describeGlobalRateLimit(
  config: {
    enabled?: boolean;
    maxRequests?: number;
    windowMs?: number;
  } | undefined,
): string {
  const resolved = {
    enabled: config?.enabled ?? DEFAULT_ADMIN_GLOBAL_RATE_LIMIT.enabled,
    maxRequests: config?.maxRequests ?? DEFAULT_ADMIN_GLOBAL_RATE_LIMIT.maxRequests,
    windowMs: config?.windowMs ?? DEFAULT_ADMIN_GLOBAL_RATE_LIMIT.windowMs,
  };

  if (!resolved.enabled) {
    return 'Disabled';
  }

  return `${formatNumber(resolved.maxRequests)} requests per ${formatMs(resolved.windowMs)}`;
}

function describeAuthFailureRateLimit(
  config: {
    enabled?: boolean;
    maxFailures?: number;
    windowMs?: number;
  } | undefined,
): string {
  const resolved = {
    enabled: config?.enabled ?? DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT.enabled,
    maxFailures: config?.maxFailures ?? DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT.maxFailures,
    windowMs: config?.windowMs ?? DEFAULT_ADMIN_AUTH_FAILURE_RATE_LIMIT.windowMs,
  };

  if (!resolved.enabled) {
    return 'Disabled';
  }

  return `${formatNumber(resolved.maxFailures)} failures per ${formatMs(resolved.windowMs)}`;
}

function hasOtelExportableOutputs(config: LoggingConfig | null | undefined): boolean {
  if (!config) {
    return false;
  }

  const hasEnabledOtlpOutput = (config.outputs?.otlp ?? []).some((output) => output.enabled !== false);
  if (hasEnabledOtlpOutput) {
    return true;
  }

  return (config.outputs?.http ?? []).some((output) => (
    output.enabled !== false
      && OTEL_EXPORTABLE_HTTP_PROFILES.has((output.profile ?? 'generic').toLowerCase())
  ));
}

function buildRulePayload(draft: RuleDraft) {
  const headers = parseJsonText<Record<string, string>>(draft.headersJson, 'Rule headers JSON');
  if (!headers.ok) {
    return { error: headers.error };
  }
  const config = parseJsonText<Record<string, unknown>>(draft.configJson, 'Rule config JSON');
  if (!config.ok) {
    return { error: config.error };
  }
  const delivery = parseJsonText<Record<string, unknown>>(draft.deliveryJson, 'Rule delivery JSON');
  if (!delivery.ok) {
    return { error: delivery.error };
  }

  return {
    payload: {
      id: draft.id || undefined,
      enabled: draft.enabled,
      plugin: 'logging',
      match: {
        path: draft.path || undefined,
        methods: draft.methods.split(',').map((entry) => entry.trim()).filter(Boolean),
        clientIp: draft.clientIp || undefined,
        headers: headers.value,
      },
      config: config.value,
      delivery: delivery.value,
    },
  };
}

function getProxyTimeoutValidationError(value: string): string | undefined {
  if (!value.trim()) {
    return 'Enter a timeout in milliseconds.';
  }

  const nextTimeout = Number(value);
  if (!Number.isInteger(nextTimeout) || nextTimeout < 0) {
    return 'Proxy timeout must be a non-negative integer in milliseconds.';
  }

  return undefined;
}

interface ConfigEditorLineAnnotation {
  line: number;
  title: string;
}

function ConfigValidationAnnotatedTextArea({
  annotations,
  className,
  id,
  onScroll,
  value,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement> & {
  annotations: ConfigEditorLineAnnotation[];
}): JSX.Element {
  const [scrollTop, setScrollTop] = useState(0);
  const [metrics, setMetrics] = useState({
    height: 0,
    lineHeight: 20,
    paddingTop: 8,
  });

  useEffect(() => {
    if (!id) {
      return undefined;
    }

    const textarea = document.getElementById(id);
    if (!(textarea instanceof HTMLTextAreaElement)) {
      return undefined;
    }

    const updateMetrics = () => {
      const styles = window.getComputedStyle(textarea);
      const nextLineHeight = Number.parseFloat(styles.lineHeight) || 20;
      const nextPaddingTop = Number.parseFloat(styles.paddingTop) || 8;

      setMetrics({
        height: textarea.clientHeight,
        lineHeight: nextLineHeight,
        paddingTop: nextPaddingTop,
      });
      setScrollTop(textarea.scrollTop);
    };

    updateMetrics();

    const observer = new ResizeObserver(updateMetrics);
    observer.observe(textarea);

    return () => {
      observer.disconnect();
    };
  }, [id, value]);

  const handleScroll: UIEventHandler<HTMLTextAreaElement> = (event) => {
    setScrollTop(event.currentTarget.scrollTop);
    onScroll?.(event);
  };

  if (annotations.length === 0) {
    return (
      <TextArea
        {...props}
        className={className}
        id={id}
        onScroll={handleScroll}
        value={value}
      />
    );
  }

  return (
    <div className="grid min-w-0 grid-cols-[4.75rem_minmax(0,1fr)] gap-3">
      <div
        aria-hidden="true"
        className="relative min-h-32 overflow-hidden rounded-[var(--radius-sm)] border border-[var(--error-border)] bg-[var(--surface-muted)]"
        data-slot="config-validation-gutter"
        style={metrics.height > 0 ? { height: `${metrics.height}px` } : undefined}
      >
        {annotations.map((annotation) => {
          const top = metrics.paddingTop + ((annotation.line - 1) * metrics.lineHeight) - scrollTop;
          if (metrics.height > 0 && (top < -24 || top > metrics.height)) {
            return null;
          }

          return (
            <div
              className="pointer-events-none absolute left-2 right-2"
              data-line={annotation.line}
              key={`${annotation.line}-${annotation.title}`}
              style={{ top: `${top}px` }}
            >
              <span
                className="inline-flex rounded-[3px] border border-[var(--error-border)] bg-[var(--surface-code)] px-1.5 py-0.5 text-[0.64rem] font-semibold uppercase tracking-[0.04em] text-[var(--error)]"
                title={annotation.title}
              >
                Line {annotation.line}
              </span>
            </div>
          );
        })}
      </div>
      <TextArea
        {...props}
        className={className}
        id={id}
        onScroll={handleScroll}
        value={value}
      />
    </div>
  );
}

export function ConfigurationPage(): JSX.Element {
  const configQuery = useConfigQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const historyQuery = useConfigHistoryQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const updateGlobalConfigMutation = useUpdateGlobalConfigMutation();
  const rollbackMutation = useRollbackLoggingConfigMutation();
  const createRuleMutation = useCreateRuleMutation();
  const updateRuleMutation = useUpdateRuleMutation();
  const deleteRuleMutation = useDeleteRuleMutation();
  const testRuleMutation = useTestRuleMutation();
  const { pushToast } = useOperatorUiState();
  const importSourceInputId = useId();

  const [configTab, setConfigTab] = useState<'editor' | 'history' | 'import-export' | 'rules'>('editor');
  const [configText, setConfigText] = useState('');
  const [savedConfigText, setSavedConfigText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [importFormat, setImportFormat] = useState<ConfigImportResponse['format']>('otel');
  const [importSourceName, setImportSourceName] = useState('');
  const [importSourceText, setImportSourceText] = useState('');
  const [importPreview, setImportPreview] = useState<ConfigImportResponse | null>(null);
  const [pendingImportReview, setPendingImportReview] = useState<PendingImportReview | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importDragActive, setImportDragActive] = useState(false);
  const [exportFormat, setExportFormat] = useState<ConfigExportResponse['format']>('otel');
  const [exportPreview, setExportPreview] = useState<ConfigExportResponse | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [headerExportBusy, setHeaderExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedRevisionId, setSelectedRevisionId] = useState('');
  const [historyPayload, setHistoryPayload] = useState<Record<string, unknown> | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [proxyTimeoutText, setProxyTimeoutText] = useState('');
  const [savedProxyTimeoutText, setSavedProxyTimeoutText] = useState('');
  const [rollbackConfirmOpen, setRollbackConfirmOpen] = useState(false);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(DEFAULT_RULE_DRAFT);
  const [ruleDeleteTarget, setRuleDeleteTarget] = useState<string | null>(null);
  const [ruleTestId, setRuleTestId] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ConfigValidationResponse | null>(null);
  const [validationBusy, setValidationBusy] = useState(false);
  const [validationReviewOpen, setValidationReviewOpen] = useState(false);

  const configSnapshot = useMemo(() => {
    const config = configQuery.data;
    return config && 'plugins' in config ? config : null;
  }, [configQuery.data]);
  const configUnavailableMessage = useMemo(() => {
    const config = configQuery.data;
    return config && 'message' in config ? config.message : null;
  }, [configQuery.data]);
  const configLoaded = pluginQuery.data?.config;
  const currentRevisionId = pluginQuery.data?.configHistory?.currentRevisionId ?? null;
  const currentConfigRecord = useMemo<Record<string, unknown> | null>(
    () => (isRecord(configLoaded) ? configLoaded : null),
    [configLoaded],
  );
  const currentConfigTextFromQuery = useMemo(
    () => (configLoaded ? serializeLoggingConfig(configLoaded as LoggingConfig) : ''),
    [configLoaded],
  );
  const currentProxyTimeoutTextFromQuery = useMemo(
    () => (configSnapshot?.proxy ? String(configSnapshot.proxy.timeout) : ''),
    [configSnapshot],
  );
  const importWarnings = Array.isArray(importPreview?.warnings) ? importPreview.warnings : [];
  const pendingImportWarnings = Array.isArray(pendingImportReview?.response.warnings)
    ? pendingImportReview.response.warnings
    : [];
  const exportWarnings = Array.isArray(exportPreview?.warnings) ? exportPreview.warnings : [];
  const editorIsDirty = savedConfigText !== '' && configText !== savedConfigText;
  const proxyTimeoutIsDirty = savedProxyTimeoutText !== '' && proxyTimeoutText !== savedProxyTimeoutText;
  const otelExportSupported = hasOtelExportableOutputs(configLoaded as LoggingConfig | null | undefined);

  useEffect(() => {
    if (!configLoaded) {
      return;
    }

    const editorWasSynced = !configText || configText === savedConfigText;
    setSavedConfigText(currentConfigTextFromQuery);
    if (editorWasSynced) {
      setConfigText(currentConfigTextFromQuery);
      setValidationResult(null);
    }
  }, [configLoaded, configText, currentConfigTextFromQuery, currentRevisionId, savedConfigText]);

  useEffect(() => {
    if (!configSnapshot) {
      return;
    }

    const editorWasSynced = !proxyTimeoutText || proxyTimeoutText === savedProxyTimeoutText;
    setSavedProxyTimeoutText(currentProxyTimeoutTextFromQuery);
    if (editorWasSynced) {
      setProxyTimeoutText(currentProxyTimeoutTextFromQuery);
    }
  }, [configSnapshot, currentProxyTimeoutTextFromQuery, proxyTimeoutText, savedProxyTimeoutText]);

  useEffect(() => {
    let cancelled = false;

    async function loadExportPreview() {
      if (configTab !== 'import-export') {
        return;
      }

      if (!currentConfigTextFromQuery) {
        setExportPreview(null);
        setExportError(null);
        setExportBusy(false);
        return;
      }

      if (exportFormat === 'otel' && !otelExportSupported) {
        setExportPreview(null);
        setExportError('OTel export preview needs at least one enabled OTLP destination or a supported HTTP partner output (Datadog, Splunk HEC, Elastic, or Loki).');
        setExportBusy(false);
        return;
      }

      setExportBusy(true);
      setExportError(null);

      try {
        const response = await api.exportConfig(exportFormat);
        if (!cancelled) {
          setExportPreview(response);
          setExportError(null);
        }
      } catch (error) {
        if (!cancelled) {
          setExportPreview(null);
          const message = getRequestErrorMessage(error, 'Failed to load export preview');
          setExportError(message);
          pushToast(message, 'error');
        }
      } finally {
        if (!cancelled) {
          setExportBusy(false);
        }
      }
    }

    void loadExportPreview();
    return () => {
      cancelled = true;
    };
  }, [configTab, currentConfigTextFromQuery, currentRevisionId, exportFormat, otelExportSupported, pushToast]);

  useEffect(() => {
    if (validationResult) {
      setValidationReviewOpen(true);
    }
  }, [validationResult]);

  const configLoading = pluginQuery.isLoading && !configLoaded;
  const configUnavailable = pluginQuery.isError && !configLoaded;
  const globalConfigLoading = configQuery.isLoading && !configQuery.data;
  const globalConfigRequestFailed = configQuery.isError && !configQuery.data;
  const rulesLoading = rulesQuery.isLoading && !rulesQuery.data;
  const rulesUnavailable = rulesQuery.isError && !rulesQuery.data;
  const historyLoading = historyQuery.isLoading && !historyQuery.data;
  const historyUnavailable = historyQuery.isError && !historyQuery.data;
  const ruleUpdateRequiresId = ruleDraft.mode === 'update' && !ruleDraft.id.trim();
  const proxyTimeoutValidationError = configSnapshot ? getProxyTimeoutValidationError(proxyTimeoutText) : undefined;
  const configTextValidation = useMemo(
    () => parseJsonText<Record<string, unknown>>(configText, 'Logging config JSON'),
    [configText],
  );
  const configTextValidationError = configTextValidation.ok ? undefined : configTextValidation.error;
  const configValidationLineAnnotations = useMemo(
    () => buildConfigValidationLineAnnotations(configText, validationResult?.diagnostics).map((annotation) => ({
      line: annotation.line,
      title: `${annotation.locations.join(', ')}: ${annotation.messages.join(' ')}`,
    })),
    [configText, validationResult?.diagnostics],
  );
  const ruleHeadersValidation = useMemo(
    () => parseJsonText<Record<string, string>>(ruleDraft.headersJson, 'Rule headers JSON'),
    [ruleDraft.headersJson],
  );
  const ruleConfigValidation = useMemo(
    () => parseJsonText<Record<string, unknown>>(ruleDraft.configJson, 'Rule config JSON'),
    [ruleDraft.configJson],
  );
  const ruleDeliveryValidation = useMemo(
    () => parseJsonText<Record<string, unknown>>(ruleDraft.deliveryJson, 'Rule delivery JSON'),
    [ruleDraft.deliveryJson],
  );
  const ruleDraftHasErrors = ruleUpdateRequiresId
    || !ruleHeadersValidation.ok
    || !ruleConfigValidation.ok
    || !ruleDeliveryValidation.ok;
  const validationReviewExpanded = validationReviewOpen || Boolean(validationResult);
  const setRuleDraftValue = <Key extends keyof RuleDraft>(key: Key, value: RuleDraft[Key]) => {
    setRuleDraft((current) => ({ ...current, [key]: value }));
  };

  const loadImportFile = async (file: File) => {
    const nextText = await file.text();
    setImportSourceName(file.name);
    setImportSourceText(nextText);
    setImportFormat((current) => inferImportFormat(file.name, current));
    setImportPreview(null);
    setPendingImportReview(null);
  };

  const applyConfig = async () => {
    const parsed = parseJsonText<Record<string, unknown>>(configText, 'Logging config JSON');
    if (!parsed.ok) {
      pushToast(parsed.error ?? 'Invalid config JSON', 'error');
      return;
    }

    const diagnostics = await validateConfig();
    if (!diagnostics) {
      return;
    }

    if (!diagnostics.valid) {
      pushToast('Fix the validation errors before applying this config.', 'error');
      return;
    }

    const response = await applyMutation.mutateAsync({
      actor: 'operator-ui',
      changeSummary: changeSummary.trim() || 'Updated logging config from the Configuration page',
      config: parsed.value,
    });

    if (response.ok) {
      const nextConfigText = serializeLoggingConfig(response.body.config as LoggingConfig);
      setSavedConfigText(nextConfigText);
      setConfigText(nextConfigText);
      setValidationResult(null);
      setChangeSummary('');
      pushToast('Logging config applied.', 'success');
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to apply config', 'error');
    }
  };

  const validateConfig = async (): Promise<ConfigValidationResponse | null> => {
    const parsed = parseJsonText<Record<string, unknown>>(configText, 'Logging config JSON');
    if (!parsed.ok) {
      pushToast(parsed.error ?? 'Invalid config JSON', 'error');
      setValidationResult(null);
      return null;
    }

    setValidationBusy(true);
    try {
      const response = await api.validateConfig({
        scope: 'logging',
        config: parsed.value,
      });
      setValidationResult(response);
      if (response.valid) {
        pushToast(
          response.summary.warningCount > 0
            ? `Validation passed with ${response.summary.warningCount} warning${response.summary.warningCount === 1 ? '' : 's'}.`
            : 'Validation passed.',
          response.summary.warningCount > 0 ? 'warning' : 'success',
        );
      } else {
        pushToast(
          `Validation found ${response.summary.errorCount} error${response.summary.errorCount === 1 ? '' : 's'}.`,
          'error',
        );
      }
      return response;
    } catch (error) {
      setValidationResult(null);
      pushToast(getRequestErrorMessage(error, 'Failed to validate config'), 'error');
      return null;
    } finally {
      setValidationBusy(false);
    }
  };

  const translateImportConfig = async () => {
    if (!importSourceText.trim()) {
      pushToast('Paste a config or drop a file before translating.', 'error');
      return;
    }

    setImportBusy(true);
    setPendingImportReview(null);
    try {
      const response = await api.importConfig({
        format: importFormat,
        content: importSourceText,
      });
      const translatedConfig = isRecord(response.config) ? response.config : {};
      setPendingImportReview({
        response,
        diff: buildConfigDiff(currentConfigRecord ?? {}, translatedConfig),
        baselineAvailable: currentConfigRecord !== null,
        baselineLabel: currentRevisionId ? `Live revision ${currentRevisionId}` : 'Current live config',
      });
    } catch (error) {
      setImportPreview(null);
      setPendingImportReview(null);
      pushToast(getRequestErrorMessage(error, 'Failed to translate import'), 'error');
    } finally {
      setImportBusy(false);
    }
  };

  const confirmImportPreview = () => {
    if (!pendingImportReview) {
      return;
    }

    setImportPreview(pendingImportReview.response);
    setPendingImportReview(null);
    pushToast('Import preview ready.', 'success');
  };

  const loadImportedConfigIntoEditor = () => {
    if (!importPreview) {
      pushToast('Translate a config first.', 'error');
      return;
    }

    setConfigText(serializeLoggingConfig(importPreview.config as LoggingConfig));
    setChangeSummary((current) => current.trim() || `Imported ${importFormat.toUpperCase()} config from the Configuration page`);
    setValidationResult(null);
    pushToast('Imported config loaded into the editor. Review it, then apply when ready.', 'success');
  };

  const previewSelectedRevision = async () => {
    if (!selectedRevisionId) {
      pushToast('Choose a revision first.', 'error');
      return;
    }

    setHistoryBusy(true);
    setHistoryError(null);
    setHistoryPayload(null);
    try {
      const revision = await api.getConfigRevision(selectedRevisionId);
      setHistoryPayload(revision as unknown as Record<string, unknown>);
    } catch (error) {
      const message = getRequestErrorMessage(error, 'Failed to load config history preview');
      setHistoryError(message);
      pushToast(message, 'error');
    } finally {
      setHistoryBusy(false);
    }
  };

  const previewDiff = async (from: string, to: string) => {
    setHistoryBusy(true);
    setHistoryError(null);
    setHistoryPayload(null);
    try {
      const diff = await api.getConfigDiff(from, to);
      setHistoryPayload(diff as unknown as Record<string, unknown>);
    } catch (error) {
      const message = getRequestErrorMessage(error, 'Failed to load config diff');
      setHistoryError(message);
      pushToast(message, 'error');
    } finally {
      setHistoryBusy(false);
    }
  };

  const rollbackSelectedRevision = async () => {
    if (!selectedRevisionId) {
      pushToast('Choose a revision first.', 'error');
      return;
    }
    const response = await rollbackMutation.mutateAsync({
      revisionId: selectedRevisionId,
      body: {
        actor: 'operator-ui',
        changeSummary: `Rolled back to ${selectedRevisionId}`,
      },
    });
    if (response.ok) {
      const nextConfigText = serializeLoggingConfig(response.body.config as LoggingConfig);
      setSavedConfigText(nextConfigText);
      setConfigText(nextConfigText);
      setValidationResult(null);
      setChangeSummary('');
      pushToast('Rollback applied.', 'success');
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Rollback failed', 'error');
    }
  };

  const deleteRuleById = async (id: string): Promise<void> => {
    const response = await deleteRuleMutation.mutateAsync(id);
    if (response.ok) {
      pushToast('Rule deleted.', 'success');
      return;
    }

    pushToast(response.body && 'error' in response.body ? response.body.error : 'Delete failed', 'error');
  };

  const resetConfigEditor = () => {
    if (!configLoaded) {
      return;
    }

    setConfigText(savedConfigText);
    setValidationResult(null);
    pushToast('Editor reset to the last saved logging config.', 'info');
  };

  const applyProxyTimeout = async () => {
    if (!configSnapshot) {
      pushToast('Global settings are unavailable until the bootstrap config loads.', 'error');
      return;
    }

    if (proxyTimeoutValidationError) {
      pushToast(proxyTimeoutValidationError, 'error');
      return;
    }

    const nextTimeout = Number(proxyTimeoutText);
    const response = await updateGlobalConfigMutation.mutateAsync({
      proxy: {
        timeout: nextTimeout,
      },
    });

    if (response.ok) {
      const nextTimeoutText = String(response.body.config.proxy.timeout);
      setSavedProxyTimeoutText(nextTimeoutText);
      setProxyTimeoutText(nextTimeoutText);
      pushToast('Proxy timeout updated.', 'success');
      return;
    }

    pushToast(response.body && 'error' in response.body ? response.body.error : 'Failed to update proxy timeout', 'error');
  };

  const downloadSelectedExport = async () => {
    if (!configLoaded) {
      pushToast('Wait for the current logging config to load before exporting.', 'error');
      return;
    }

    setHeaderExportBusy(true);
    try {
      const response = await api.exportConfig(exportFormat);
      setExportPreview(response);
      setExportError(null);
      downloadTextFile(response.content, response.fileName, response.mediaType);
    } catch (error) {
      const message = getRequestErrorMessage(error, 'Failed to export config');
      setExportError(message);
      pushToast(message, 'error');
    } finally {
      setHeaderExportBusy(false);
    }
  };

  const submitRule = async () => {
    if (ruleDraftHasErrors) {
      pushToast('Fix the inline rule validation errors before saving.', 'error');
      return;
    }

    const built = buildRulePayload(ruleDraft);
    if ('error' in built) {
      pushToast(built.error ?? 'Invalid rule payload', 'error');
      return;
    }

    const response = ruleDraft.mode === 'create'
      ? await createRuleMutation.mutateAsync(built.payload)
      : await updateRuleMutation.mutateAsync({ id: ruleDraft.id, body: built.payload });

    if (response.ok) {
      pushToast(`Rule ${ruleDraft.mode === 'create' ? 'created' : 'updated'}.`, 'success');
      setRuleDraft(DEFAULT_RULE_DRAFT);
    } else {
      pushToast(response.body && 'error' in response.body ? response.body.error : 'Rule update failed', 'error');
    }
  };

  const historyRevisions = historyQuery.data?.revisions ?? [];
  const selectedRevision = historyRevisions.find((revision) => revision.id === selectedRevisionId) ?? null;
  const historyPayloadSummary = historyPayload ? describeHistoryPayload(historyPayload) : null;
  const validationStatus = validationBusy
    ? 'Validating now'
    : validationResult
      ? validationResult.valid
        ? 'Ready to apply'
        : 'Needs fixes'
      : editorIsDirty
        ? 'Unsaved changes'
        : configLoaded
          ? 'Synced to saved config'
          : 'Loading live config';

  const validationTone = validationBusy
    ? 'info'
    : validationResult
      ? validationResult.valid
        ? 'success'
        : 'error'
      : editorIsDirty
        ? 'warning'
        : 'muted';

  return (
    <>
      <OperationsPageTemplate
        header={(
        <PageHeader
          title="Advanced config"
          subtitle="Edit config, manage rules, and review history."
          actions={(
            <div className="flex flex-wrap items-center gap-2">
              <SelectInput
                aria-label="Quick export format"
                className="min-w-[13rem]"
                value={exportFormat}
                onChange={(event) => setExportFormat(event.currentTarget.value as ConfigExportResponse['format'])}
              >
                {EXPORT_FORMAT_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </SelectInput>
              <Button
                busy={headerExportBusy}
                disabled={!configLoaded}
                onClick={() => void downloadSelectedExport()}
              >
                Export
              </Button>
            </div>
          )}
        />
      )}
      notices={(
        <>
          {configUnavailable ? (
            <Notice tone="danger">
              Aetheros could not load the current logging config. Retry the admin API before exporting or applying changes from this page.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void pluginQuery.refetch()}>Retry loading config</Button>
              </div>
            </Notice>
          ) : null}
          {configLoading ? (
            <Notice tone="info">Loading the current logging config from the admin API.</Notice>
          ) : null}
          {editorIsDirty && configTab === 'editor' ? (
            <Notice tone="warning">
              The editor contains unsaved changes. Apply them or reset to the last saved config before relying on exports or history details from this page.
            </Notice>
          ) : null}
          {configTab === 'history' && historyLoading ? (
            <Notice tone="info">Loading config history.</Notice>
          ) : null}
          {configTab === 'history' && historyUnavailable ? (
            <Notice tone="danger">
              Aetheros could not load config history. Check the admin API and retry before previewing diffs or rolling back.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void historyQuery.refetch()}>Retry loading history</Button>
              </div>
            </Notice>
          ) : null}
          {configTab === 'rules' && rulesLoading ? (
            <Notice tone="info">Loading the current rule list.</Notice>
          ) : null}
          {configTab === 'rules' && rulesUnavailable ? (
            <Notice tone="danger">
              Aetheros could not load the current rules. Check the admin API and retry before making edits from this page.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void rulesQuery.refetch()}>Retry loading rules</Button>
              </div>
            </Notice>
          ) : null}
        </>
      )}
      workspace={(
        <div className="grid gap-0">
          {/* Tab bar */}
          <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] pb-0">
            {(['editor', 'history', 'import-export', 'rules'] as const).map((tab) => {
              const labels = { editor: 'Editor', history: 'History', 'import-export': 'Import / Export', rules: 'Rules' };
              const isActive = configTab === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setConfigTab(tab)}
                  className={cn(
                    'px-3 pb-3 pt-1 text-[0.84rem] font-[500] leading-[1.3] border-b-2 -mb-px transition-[border-color,color] duration-[var(--motion-fast)]',
                    isActive
                      ? 'border-[var(--accent)] text-[var(--accent-deep)] font-[600]'
                      : 'border-transparent text-[var(--text-muted)] hover:text-[var(--text)] hover:border-[var(--border)]',
                  )}
                >
                  {labels[tab]}
                  {tab === 'editor' && editorIsDirty && (
                    <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-[var(--warning)] align-middle" aria-hidden="true" />
                  )}
                  {tab === 'rules' && (rulesQuery.data?.length ?? 0) > 0 && (
                    <span className="ml-1.5 text-[0.7rem] text-[var(--text-muted)]">{rulesQuery.data?.length}</span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Editor tab */}
          {configTab === 'editor' && (
            <div className="mt-5 grid gap-4">
              {/* Status strip */}
              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-b border-[var(--border-subtle)] pb-4">
                <Badge tone={validationTone}>{validationStatus}</Badge>
                <span className="text-[0.8rem] text-[var(--text-muted)]">Revision: {currentRevisionId ?? 'none'}</span>
                {changeSummary.trim() && (
                  <span className="text-[0.8rem] text-[var(--text-muted)]">{changeSummary}</span>
                )}
              </div>

              <DisclosureSection
                title="Global settings"
                defaultOpen
                meta={
                  globalConfigLoading
                    ? 'Loading'
                    : globalConfigRequestFailed || configUnavailableMessage
                      ? 'Unavailable'
                      : proxyTimeoutIsDirty
                        ? 'Unsaved timeout'
                        : configSnapshot
                          ? 'Live snapshot'
                          : 'Waiting for config'
                }
                summary="Review proxy and admin control-plane settings separately from the logging plugin config."
              >
                {globalConfigLoading ? (
                  <Notice tone="info">Loading global settings from the admin API.</Notice>
                ) : null}
                {globalConfigRequestFailed ? (
                  <Notice tone="danger">
                    Aetheros could not load the bootstrap-backed global settings snapshot.
                    <div className={BUTTON_ROW_CLASS}>
                      <Button onClick={() => void configQuery.refetch()}>Retry loading global settings</Button>
                    </div>
                  </Notice>
                ) : null}
                {configUnavailableMessage ? (
                  <Notice tone="warning">{configUnavailableMessage}</Notice>
                ) : null}
                {configSnapshot ? (
                  <div className="grid gap-4">
                    <Notice tone="info">
                      Only <code className={MONO_TEXT_CLASS}>proxy.timeout</code> updates live from this page. Admin body limit, CORS, and rate limits remain bootstrap-backed settings shown here for operator context.
                    </Notice>
                    <Field
                      label="Proxy timeout (ms)"
                      error={proxyTimeoutValidationError}
                      hint="Applied via PUT /config to the live proxy runtime."
                    >
                      <TextInput
                        aria-invalid={proxyTimeoutValidationError ? true : undefined}
                        inputMode="numeric"
                        min={0}
                        onChange={(event) => setProxyTimeoutText(event.currentTarget.value)}
                        placeholder="30000"
                        step={1}
                        type="number"
                        value={proxyTimeoutText}
                      />
                    </Field>
                    <div className={BUTTON_ROW_CLASS}>
                      <Button
                        busy={updateGlobalConfigMutation.isPending}
                        disabled={!configSnapshot || !proxyTimeoutIsDirty || Boolean(proxyTimeoutValidationError)}
                        onClick={applyProxyTimeout}
                      >
                        Apply timeout
                      </Button>
                    </div>
                    <KeyValueList
                      entries={[
                        {
                          label: 'Admin body limit',
                          value: describeAdminBodyLimit(configSnapshot.admin.http?.bodyLimitBytes),
                        },
                        {
                          label: 'CORS',
                          value: renderCorsSummary(configSnapshot.admin.http?.cors?.allowedOrigins),
                        },
                        {
                          label: 'Global request rate limit',
                          value: describeGlobalRateLimit(configSnapshot.admin.rateLimit?.global),
                        },
                        {
                          label: 'Auth failure rate limit',
                          value: describeAuthFailureRateLimit(configSnapshot.admin.rateLimit?.authFailures),
                        },
                      ]}
                    />
                  </div>
                ) : null}
              </DisclosureSection>

              {/* Change summary */}
              <Field label="Change summary">
                <TextInput
                  value={changeSummary}
                  onChange={(event) => setChangeSummary(event.currentTarget.value)}
                  placeholder="Describe what this change does"
                />
              </Field>

              {/* JSON editor */}
              <Field error={configTextValidationError} label="Logging config JSON">
                <ConfigValidationAnnotatedTextArea
                  annotations={configValidationLineAnnotations}
                  aria-invalid={configTextValidationError ? true : undefined}
                  className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                  rows={22}
                  value={configText}
                  onChange={(event) => {
                    setConfigText(event.currentTarget.value);
                    setValidationResult(null);
                  }}
                />
              </Field>

              {/* Validation review - collapsible */}
              <DisclosureSection
                title="Validation"
                open={validationReviewExpanded}
                onOpenChange={setValidationReviewOpen}
                openLabel="Show validation"
                closeLabel="Hide validation"
                meta={
                  validationResult
                    ? validationResult.valid
                      ? 'Passed'
                      : `${validationResult.summary.errorCount} error(s)`
                    : 'Not run'
                }
                summary="Run validation to check for errors before applying."
              >
                {validationResult ? (
                  validationResult.summary.totalCount > 0 ? (
                    <div className="grid gap-3">
                      {validationResult.groups.map((group) => (
                        <section
                          key={group.id}
                          className="grid gap-2 border-t border-[var(--border-subtle)] py-2 first:border-t-0 first:pt-0"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-4">
                            <div>
                              <h3 className="text-[0.88rem] font-[600] text-[var(--text)]">{group.title}</h3>
                              <p className={TABLE_SUBTLE_CLASS}>
                                {group.errorCount} error{group.errorCount === 1 ? '' : 's'}, {group.warningCount} warning{group.warningCount === 1 ? '' : 's'}
                              </p>
                            </div>
                            <Badge tone={group.severity === 'error' ? 'error' : 'warning'}>
                              {group.severity === 'error' ? 'Needs attention' : 'Warning only'}
                            </Badge>
                          </div>
                          <ul className={COMPACT_LIST_CLASS}>
                            {group.diagnostics.map((diagnostic) => (
                              <li key={`${group.id}-${diagnostic.code}-${diagnostic.location}`}>
                                <strong>{diagnostic.location}</strong>: {diagnostic.message}
                                {diagnostic.suggestion ? (
                                  <>
                                    {' '}
                                    <span className="text-[var(--text-muted)]">Suggestion: {diagnostic.suggestion}</span>
                                  </>
                                ) : null}
                              </li>
                            ))}
                          </ul>
                        </section>
                      ))}
                    </div>
                  ) : (
                    <Notice tone="info">No validation issues found. This config is ready to apply.</Notice>
                  )
                ) : (
                  <Notice tone="info">Run validation to catch mistakes and delivery warnings before you apply changes.</Notice>
                )}
              </DisclosureSection>

              {/* Sticky action bar */}
              <div className="sticky bottom-0 z-10 flex flex-wrap gap-2 border-t border-[var(--border-subtle)] bg-[var(--bg)] py-4">
                <Button busy={applyMutation.isPending} disabled={configTextValidationError != null} tone="primary" onClick={applyConfig}>
                  Apply config
                </Button>
                <Button busy={validationBusy} disabled={configTextValidationError != null} onClick={() => void validateConfig()}>
                  Validate
                </Button>
                <Button disabled={!editorIsDirty || !configLoaded} onClick={resetConfigEditor}>
                  Reset
                </Button>
              </div>
            </div>
          )}

          {/* History tab */}
          {configTab === 'history' && (
            <div className="mt-5 grid gap-4">
              {/* Action row */}
              <div className="flex flex-wrap items-center gap-2 border-b border-[var(--border-subtle)] pb-4">
                <SelectInput
                  aria-label="Selected revision"
                  value={selectedRevisionId}
                  onChange={(event) => setSelectedRevisionId(event.currentTarget.value)}
                  className="min-w-[14rem]"
                >
                  <option value="">Choose a revision</option>
                  {historyRevisions.map((revision) => (
                    <option key={revision.id} value={revision.id}>
                      #{revision.sequence} {revision.id} {revision.isCurrent ? '(current)' : ''}
                    </option>
                  ))}
                </SelectInput>
                <Button
                  busy={historyBusy}
                  disabled={!selectedRevisionId || historyUnavailable}
                  onClick={previewSelectedRevision}
                >
                  View revision
                </Button>
                <Button
                  disabled={!selectedRevisionId || historyBusy || historyUnavailable}
                  onClick={() => {
                    if (selectedRevision?.baseRevisionId) {
                      void previewDiff(selectedRevision.baseRevisionId, selectedRevision.id);
                    } else {
                      pushToast('Selected revision has no previous baseline for diff.', 'error');
                    }
                  }}
                >
                  View diff
                </Button>
                <Button
                  busy={rollbackMutation.isPending}
                  tone="danger"
                  disabled={!selectedRevisionId || historyUnavailable}
                  onClick={() => setRollbackConfirmOpen(true)}
                >
                  Roll back
                </Button>
              </div>

              {/* History table */}
              <DataTable
                columns={[
                  { key: 'id', header: 'Revision', render: (row) => <span className={MONO_TEXT_CLASS}>{row.id}</span> },
                  {
                    key: 'when',
                    header: 'When',
                    render: (row) => (
                      <div className="grid gap-0.5">
                        <span className={TIMESTAMP_TEXT_CLASS}>{formatTime(row.createdAt)}</span>
                        <span className={TABLE_SUBTLE_CLASS}>{formatRelativeTime(row.createdAt)}</span>
                      </div>
                    ),
                  },
                  { key: 'source', header: 'Source', render: (row) => row.source },
                  { key: 'summary', header: 'Summary', render: (row) => row.changeSummary || 'Updated configuration' },
                  { key: 'changes', header: 'Changes', render: (row) => row.diffSummary?.total ?? 0 },
                ]}
                rows={historyRevisions}
                getRowKey={(row) => row.id}
                emptyMessage="No revisions yet."
              />

              {/* Preview below table */}
              {historyBusy && <Notice tone="info">Loading preview...</Notice>}
              {historyError && <Notice tone="danger">{historyError}</Notice>}
              {historyPayload && historyPayloadSummary && (
                <div className="mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-4">
                  <div>
                    <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                      {historyPayloadSummary.eyebrow}
                    </p>
                    <h3 className="mt-0.5 text-[0.95rem] font-[600] text-[var(--text)]">
                      {historyPayloadSummary.title}
                    </h3>
                  </div>
                  <KeyValueList entries={historyPayloadSummary.facts} />
                  <ConfigViewer
                    title={historyPayloadSummary.rawTitle}
                    meta="JSON"
                    value={JSON.stringify(historyPayload, null, 2)}
                  />
                </div>
              )}
            </div>
          )}

          {/* Import / Export tab */}
          {configTab === 'import-export' && (
            <div className="mt-5 grid gap-6 min-[960px]:grid-cols-2">
              {/* Import column */}
              <div className="grid gap-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">Import</p>
                <Field
                  label="Source format"
                  hint={IMPORT_FORMAT_OPTIONS.find((o) => o.value === importFormat)?.hint}
                >
                  <SelectInput
                    aria-label="Source format"
                    value={importFormat}
                    onChange={(event) => setImportFormat(event.currentTarget.value as ConfigImportResponse['format'])}
                  >
                    {IMPORT_FORMAT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </SelectInput>
                </Field>

                {/* File drop zone */}
                <input
                  id={importSourceInputId}
                  className={SR_ONLY_CLASS}
                  type="file"
                  accept=".yaml,.yml,.json,.conf,.ini,.txt"
                  aria-label="Import config file"
                  onChange={(event) => {
                    const file = event.currentTarget.files?.[0];
                    event.currentTarget.value = '';
                    if (file) {
                      void loadImportFile(file).catch((error) => {
                        pushToast(getRequestErrorMessage(error, 'Failed to read file'), 'error');
                      });
                    }
                  }}
                />
                <label
                  htmlFor={importSourceInputId}
                  className={cn(IMPORT_DROPZONE_CLASS, importDragActive && IMPORT_DROPZONE_ACTIVE_CLASS)}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setImportDragActive(true);
                  }}
                  onDragEnter={(event) => {
                    event.preventDefault();
                    setImportDragActive(true);
                  }}
                  onDragLeave={(event) => {
                    event.preventDefault();
                    setImportDragActive(false);
                  }}
                  onDrop={(event) => {
                    event.preventDefault();
                    setImportDragActive(false);
                    const file = event.dataTransfer.files?.[0];
                    if (file) {
                      void loadImportFile(file).catch((error) => {
                        pushToast(getRequestErrorMessage(error, 'Failed to read file'), 'error');
                      });
                    }
                  }}
                >
                  <strong>{importSourceName || 'Drop a file or click to choose'}</strong>
                  <span className="text-[0.8rem] text-[var(--text-muted)]">YAML, JSON, OTel, Fluent Bit</span>
                </label>

                <Field
                  label="Source config"
                  hint={importSourceName ? `From ${importSourceName}` : 'Or paste here'}
                >
                  <TextArea
                    className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                    rows={12}
                    value={importSourceText}
                    onChange={(event) => {
                      setImportSourceText(event.currentTarget.value);
                      setImportPreview(null);
                      setPendingImportReview(null);
                    }}
                    placeholder="Paste config here"
                  />
                </Field>

                <div className="flex gap-2">
                  <Button busy={importBusy} tone="primary" onClick={translateImportConfig}>
                    Translate
                  </Button>
                  <Button disabled={!importPreview} onClick={loadImportedConfigIntoEditor}>
                    Load into editor
                  </Button>
                </div>

                {importPreview && (
                  <ConfigViewer
                    title="Translated config"
                    meta="JSON"
                    value={JSON.stringify(importPreview.config, null, 2)}
                  />
                )}

                {importWarnings.length > 0 ? (
                  <Notice tone="warning">
                    <strong>Translation warnings</strong>
                    <ul className={COMPACT_LIST_CLASS}>
                      {importWarnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Notice>
                ) : null}
              </div>

              {/* Export column */}
              <div className="grid content-start gap-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">Export</p>
                <Field
                  label="Export format"
                  hint={EXPORT_FORMAT_OPTIONS.find((o) => o.value === exportFormat)?.hint}
                >
                  <SelectInput
                    aria-label="Export format"
                    value={exportFormat}
                    onChange={(event) => setExportFormat(event.currentTarget.value as ConfigExportResponse['format'])}
                  >
                    {EXPORT_FORMAT_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </SelectInput>
                </Field>

                <div className="flex gap-2">
                  <Button
                    disabled={!exportPreview}
                    onClick={() => exportPreview ? downloadTextFile(exportPreview.content, exportPreview.fileName, exportPreview.mediaType) : undefined}
                  >
                    Download
                  </Button>
                </div>

                {exportBusy ? (
                  <Notice tone="info">Refreshing...</Notice>
                ) : exportPreview ? (
                  <ConfigViewer
                    title="Export preview"
                    meta={exportFormat === 'json' ? 'JSON' : 'YAML'}
                    value={exportPreview.content}
                    onDownload={() => downloadTextFile(exportPreview.content, exportPreview.fileName, exportPreview.mediaType)}
                  />
                ) : exportError ? (
                  <Notice tone={exportFormat === 'otel' && !otelExportSupported ? 'info' : 'warning'}>
                    {exportError}
                  </Notice>
                ) : (
                  <Notice tone="warning">Export preview unavailable.</Notice>
                )}

                {exportWarnings.length > 0 ? (
                  <Notice tone="warning">
                    <strong>Export warnings</strong>
                    <ul className={COMPACT_LIST_CLASS}>
                      {exportWarnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Notice>
                ) : null}
              </div>
            </div>
          )}

          {/* Rules tab */}
          {configTab === 'rules' && (
            <div className="mt-5 grid gap-4">
              {/* Toolbar */}
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
                <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                  Rules {(rulesQuery.data?.length ?? 0) > 0 ? `· ${rulesQuery.data?.length}` : ''}
                </p>
                <Button tone="primary" onClick={() => setRuleDraft({ ...DEFAULT_RULE_DRAFT, mode: 'create' })}>
                  Create rule
                </Button>
              </div>

              {/* Rules table */}
              {!rulesUnavailable && (
                <DataTable
                  columns={[
                    { key: 'id', header: 'Rule', render: (row) => row.id ?? '(generated)' },
                    {
                      key: 'enabled',
                      header: 'Enabled',
                      render: (row) => (
                        <Badge tone={row.enabled === false ? 'warning' : 'success'}>
                          {row.enabled === false ? 'disabled' : 'enabled'}
                        </Badge>
                      ),
                    },
                    { key: 'match', header: 'Match', render: (row) => JSON.stringify(row.match) },
                    { key: 'matches', header: 'Matches', render: (row) => row.stats?.totalMatches ?? 0 },
                    {
                      key: 'last',
                      header: 'Last match',
                      render: (row) => row.stats?.lastMatchAt ? formatRelativeTime(row.stats.lastMatchAt) : 'Never',
                    },
                    {
                      key: 'actions',
                      header: 'Actions',
                      render: (row) => {
                        const nextRuleTestId = row.id ?? '(generated)';
                        const testingRule = testRuleMutation.isPending && ruleTestId === nextRuleTestId;

                        return (
                          <div className={BUTTON_ROW_CLASS}>
                            <Button
                              onClick={() => setRuleDraft({
                                mode: 'update',
                                id: row.id ?? '',
                                enabled: row.enabled !== false,
                                path: Array.isArray(row.match?.path) ? row.match.path.join(',') : String(row.match?.path ?? ''),
                                methods: row.match?.methods?.join(',') ?? '',
                                clientIp: Array.isArray(row.match?.clientIp) ? row.match.clientIp.join(',') : String(row.match?.clientIp ?? ''),
                                headersJson: JSON.stringify(row.match?.headers ?? {}, null, 2),
                                configJson: JSON.stringify(row.config ?? {}, null, 2),
                                deliveryJson: JSON.stringify(row.delivery ?? {}, null, 2),
                              })}
                            >
                              Edit
                            </Button>
                            <Button
                              disabled={testRuleMutation.isPending}
                              onClick={async () => {
                                setRuleTestId(nextRuleTestId);
                                setHistoryError(null);
                                const response = await testRuleMutation.mutateAsync({
                                  id: row.id,
                                  match: row.match,
                                  config: row.config,
                                  delivery: row.delivery,
                                  enabled: row.enabled,
                                });
                                if (response.ok) {
                                  setHistoryPayload(response.body as unknown as Record<string, unknown>);
                                } else {
                                  setHistoryPayload(null);
                                  pushToast(response.body && 'error' in response.body ? response.body.error : 'Rule test failed', 'error');
                                }
                                setRuleTestId(null);
                              }}
                            >
                              {testingRule ? 'Testing...' : 'Test'}
                            </Button>
                            <Button
                              tone="danger"
                              onClick={() => row.id && setRuleDeleteTarget(row.id)}
                            >
                              Delete
                            </Button>
                          </div>
                        );
                      },
                    },
                  ]}
                  rows={rulesQuery.data ?? []}
                  getRowKey={(row, index) => row.id ?? `rule-${index}`}
                  emptyMessage="No rules configured."
                />
              )}

              {/* Rule draft form */}
              <div className="mt-2 border-t border-[var(--border-subtle)] pt-5">
                <p className="mb-3 text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                  {ruleDraft.mode === 'update' ? `Editing rule ${ruleDraft.id || '...'}` : 'New rule'}
                </p>
                <div className="grid gap-3 min-[960px]:grid-cols-2">
                  {/* Left: basic match fields */}
                  <div className="grid gap-3">
                    <Field label="Mode">
                      <SelectInput
                        value={ruleDraft.mode}
                        onChange={(event) => setRuleDraftValue('mode', event.currentTarget.value as 'create' | 'update')}
                      >
                        <option value="create">Create</option>
                        <option value="update">Update</option>
                      </SelectInput>
                    </Field>
                    <Field
                      error={ruleUpdateRequiresId ? 'Update mode needs a Rule ID.' : undefined}
                      label="Rule ID"
                      hint={
                        ruleDraft.mode === 'update'
                          ? 'Use Edit from the table or enter the exact rule ID you want to update.'
                          : 'Optional. Leave blank to let Aetheros generate an ID for a new rule.'
                      }
                    >
                      <TextInput
                        aria-invalid={ruleUpdateRequiresId ? true : undefined}
                        value={ruleDraft.id}
                        onChange={(event) => setRuleDraftValue('id', event.currentTarget.value)}
                      />
                    </Field>
                    <Field label="Enabled">
                      <SelectInput
                        value={ruleDraft.enabled ? 'true' : 'false'}
                        onChange={(event) => setRuleDraftValue('enabled', event.currentTarget.value === 'true')}
                      >
                        <option value="true">enabled</option>
                        <option value="false">disabled</option>
                      </SelectInput>
                    </Field>
                    <Field label="Path">
                      <TextInput
                        value={ruleDraft.path}
                        onChange={(event) => setRuleDraftValue('path', event.currentTarget.value)}
                        placeholder="/checkout"
                      />
                    </Field>
                    <Field label="Methods">
                      <TextInput
                        value={ruleDraft.methods}
                        onChange={(event) => setRuleDraftValue('methods', event.currentTarget.value)}
                        placeholder="GET, POST"
                      />
                    </Field>
                    <Field label="Client IP">
                      <TextInput
                        value={ruleDraft.clientIp}
                        onChange={(event) => setRuleDraftValue('clientIp', event.currentTarget.value)}
                        placeholder="10.0.0.0/24"
                      />
                    </Field>
                  </div>
                  {/* Right: JSON overrides */}
                  <div className="grid content-start gap-3">
                    <Field error={ruleHeadersValidation.ok ? undefined : ruleHeadersValidation.error} label="Headers JSON">
                      <TextArea
                        aria-invalid={ruleHeadersValidation.ok ? undefined : true}
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={4}
                        value={ruleDraft.headersJson}
                        onChange={(event) => setRuleDraftValue('headersJson', event.currentTarget.value)}
                      />
                    </Field>
                    <Field error={ruleConfigValidation.ok ? undefined : ruleConfigValidation.error} label="Config override JSON">
                      <TextArea
                        aria-invalid={ruleConfigValidation.ok ? undefined : true}
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={4}
                        value={ruleDraft.configJson}
                        onChange={(event) => setRuleDraftValue('configJson', event.currentTarget.value)}
                      />
                    </Field>
                    <Field error={ruleDeliveryValidation.ok ? undefined : ruleDeliveryValidation.error} label="Delivery JSON">
                      <TextArea
                        aria-invalid={ruleDeliveryValidation.ok ? undefined : true}
                        className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                        rows={4}
                        value={ruleDraft.deliveryJson}
                        onChange={(event) => setRuleDraftValue('deliveryJson', event.currentTarget.value)}
                      />
                    </Field>
                  </div>
                </div>

                <div className="mt-3 flex gap-2">
                  <Button
                    busy={createRuleMutation.isPending || updateRuleMutation.isPending}
                    tone="primary"
                    disabled={ruleDraftHasErrors}
                    onClick={submitRule}
                  >
                    {ruleDraft.mode === 'create' ? 'Create rule' : 'Update rule'}
                  </Button>
                  <Button tone="ghost" onClick={() => setRuleDraft(DEFAULT_RULE_DRAFT)}>
                    Reset draft
                  </Button>
                </div>
              </div>

              {/* Rule test result */}
              {historyPayload && historyPayloadSummary && isRuleTestPayload(historyPayload) && (
                <div className="mt-4 grid gap-3 border-t border-[var(--border-subtle)] pt-4">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-muted)]">
                    Test result
                  </p>
                  <KeyValueList entries={historyPayloadSummary.facts} />
                  <ConfigViewer
                    title={historyPayloadSummary.rawTitle}
                    meta="JSON"
                    value={JSON.stringify(historyPayload, null, 2)}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      )}
      />
      <Dialog open={pendingImportReview !== null} onOpenChange={(nextOpen) => {
        if (!nextOpen) {
          setPendingImportReview(null);
        }
      }}
      >
        <DialogContent className="w-[min(56rem,calc(100vw-2rem))] max-h-[calc(100vh-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Review imported config diff</DialogTitle>
            <DialogDescription>
              Compare the translated draft against the live logging config before keeping this import preview in the workspace.
            </DialogDescription>
          </DialogHeader>
          {pendingImportReview ? (
            <div className="grid gap-4">
              <Notice tone="info">{pendingImportReview.response.summary}</Notice>
              {!pendingImportReview.baselineAvailable ? (
                <Notice tone="warning">
                  The current live logging config is unavailable, so this review compares the translated draft against an empty baseline.
                </Notice>
              ) : null}
              <KeyValueList
                entries={[
                  { label: 'Compared against', value: pendingImportReview.baselineLabel },
                  { label: 'Import format', value: pendingImportReview.response.format.toUpperCase() },
                  { label: 'Changes', value: `${pendingImportReview.diff.summary.total} total` },
                  {
                    label: 'Added / Removed / Changed',
                    value: `${pendingImportReview.diff.summary.added} / ${pendingImportReview.diff.summary.removed} / ${pendingImportReview.diff.summary.changed}`,
                  },
                ]}
              />
              {pendingImportWarnings.length > 0 ? (
                <Notice tone="warning">
                  <strong>Translation warnings</strong>
                  <ul className={COMPACT_LIST_CLASS}>
                    {pendingImportWarnings.map((warning) => (
                      <li key={warning}>{warning}</li>
                    ))}
                  </ul>
                </Notice>
              ) : null}
              {pendingImportReview.diff.summary.total > 0 ? (
                <div className="grid gap-3">
                  <DataTable
                    columns={[
                      {
                        key: 'path',
                        header: 'Path',
                        render: (entry) => <code className={MONO_TEXT_CLASS}>{entry.path}</code>,
                      },
                      {
                        key: 'kind',
                        header: 'Change',
                        render: (entry) => (
                          <Badge
                            tone={entry.kind === 'added' ? 'success' : entry.kind === 'removed' ? 'warning' : 'info'}
                          >
                            {entry.kind}
                          </Badge>
                        ),
                      },
                      {
                        key: 'before',
                        header: 'Before',
                        render: (entry) => (
                          <code className={MONO_TEXT_CLASS}>{formatDiffPreviewValue(entry.before)}</code>
                        ),
                      },
                      {
                        key: 'after',
                        header: 'After',
                        render: (entry) => (
                          <code className={MONO_TEXT_CLASS}>{formatDiffPreviewValue(entry.after)}</code>
                        ),
                      },
                    ]}
                    rows={pendingImportReview.diff.entries.slice(0, 8)}
                    getRowKey={(entry) => `${entry.kind}-${entry.path}`}
                  />
                  {pendingImportReview.diff.truncated || pendingImportReview.diff.entries.length > 8 ? (
                    <Notice tone="info">
                      Showing the first {Math.min(8, pendingImportReview.diff.entries.length)} of {pendingImportReview.diff.summary.total} diff entries.
                    </Notice>
                  ) : null}
                </div>
              ) : (
                <Notice tone="info">
                  The translated draft matches the current live logging config. Confirm if you still want to keep this import preview.
                </Notice>
              )}
              <ConfigViewer
                title="Translated config draft"
                meta="JSON"
                value={JSON.stringify(pendingImportReview.response.config, null, 2)}
              />
            </div>
          ) : null}
          <DialogFooter>
            <Button tone="ghost" onClick={() => setPendingImportReview(null)}>
              Cancel
            </Button>
            <Button tone="primary" onClick={confirmImportPreview}>
              Confirm import preview
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmationDialog
        confirmLabel="Roll back config"
        confirmTone="danger"
        description={selectedRevisionId
          ? `This makes revision ${selectedRevisionId} live again and records a new rollback revision in history.`
          : 'This applies the selected revision as the live logging config again.'}
        open={rollbackConfirmOpen}
        title="Roll back to this revision?"
        onConfirm={() => {
          setRollbackConfirmOpen(false);
          void rollbackSelectedRevision();
        }}
        onOpenChange={setRollbackConfirmOpen}
      />
      <ConfirmationDialog
        confirmLabel="Delete rule"
        confirmTone="danger"
        description={ruleDeleteTarget
          ? `Delete rule ${ruleDeleteTarget} from the live rule set. This removes it immediately from future request matching.`
          : 'Delete the selected rule from the live rule set.'}
        open={ruleDeleteTarget !== null}
        title="Delete this rule?"
        onConfirm={() => {
          if (!ruleDeleteTarget) {
            return;
          }

          const nextRuleId = ruleDeleteTarget;
          setRuleDeleteTarget(null);
          void deleteRuleById(nextRuleId);
        }}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setRuleDeleteTarget(null);
          }
        }}
      />
    </>
  );
}
