import { useEffect, useId, useMemo, useState } from 'react';
import type { LoggingConfig } from '../../../../shared/api-types.js';
import { useDeleteRuleMutation, useLoggingPluginQuery, useRulesQuery } from '../hooks/use-operator-data.js';
import { useApplyLoggingConfigMutation, useCreateRuleMutation, useRollbackLoggingConfigMutation, useTestRuleMutation, useUpdateRuleMutation } from '../hooks/use-operator-data.js';
import { AuthoringGuide, AuthoringSection } from '../components/authoring.js';
import { ReviewPageTemplate } from '../components/page-templates.js';
import { api } from '../lib/api.js';
import { cloneLoggingConfig, downloadLoggingConfig, downloadTextFile, parseJsonText } from '../lib/logging-config.js';
import { cn, formatRelativeTime, formatTime } from '../lib/format.js';
import { useConfigHistoryQuery } from '../hooks/use-operator-data.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EMPHASIS_CODE_BLOCK_CLASS,
  EYEBROW_CLASS,
  MONO_TEXT_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
  STACK_LIST_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_CARD_CLASS,
  TABLE_SUBTLE_CLASS,
  TABLE_VALUE_STACK_CLASS,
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
  Card,
  CodeBlock,
  DataTable,
  DisclosureSection,
  Field,
  KeyValueList,
  Notice,
  PageHeader,
  SelectInput,
  TextArea,
  TextInput,
  WorkflowHandoff,
} from '../components/ui.js';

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
  { value: 'yaml', label: 'PlugCore YAML', hint: 'Native PlugCore logging snippets or bootstrap YAML.' },
  { value: 'json', label: 'PlugCore JSON', hint: 'Native PlugCore logging snippets or bootstrap JSON.' },
];

const EXPORT_FORMAT_OPTIONS: Array<{ value: ConfigExportResponse['format']; label: string; hint: string }> = [
  { value: 'otel', label: 'OTel Collector YAML', hint: 'Collector-compatible exporter fragment for the current destinations.' },
  { value: 'yaml', label: 'PlugCore YAML', hint: 'Current logging config as YAML.' },
  { value: 'json', label: 'PlugCore JSON', hint: 'Current logging config as JSON.' },
];

const OTEL_EXPORTABLE_HTTP_PROFILES = new Set(['datadog', 'splunk-hec', 'elastic', 'loki']);
const MAIN_CARD_CLASS =
  `${SURFACE_CARD_CLASS} min-w-0 [&_[data-slot=card-header]]:hidden min-[721px]:[&_[data-slot=card-header]]:flex [&_[data-slot=card-content]]:gap-5 min-[721px]:[&_[data-slot=card-content]]:gap-6`;
const SUPPORT_CARD_CLASS =
  'border-0 bg-transparent shadow-none [&_[data-slot=card-header]]:px-[var(--route-content-inline)] [&_[data-slot=card-content]]:gap-6 [&_[data-slot=card-content]]:px-[var(--route-content-inline)]';
const PRIMARY_COLUMN_CLASS = 'grid min-w-0 gap-3 min-[721px]:gap-4';
const SUPPORT_STACK_CLASS = 'grid gap-5 min-[721px]:gap-6';
const SPLIT_SUPPORT_LAYOUT_CLASS =
  'grid items-start gap-3 min-[721px]:gap-4 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))] min-[1101px]:[&>*:last-child]:sticky min-[1101px]:[&>*:last-child]:top-[calc(var(--sticky-top)+0.2rem)] min-[1101px]:[&>*:last-child]:self-start';
const NESTED_CARD_CLASS =
  'grid gap-2 border-t border-[var(--border-subtle)] py-2 first:border-t-0 first:pt-0';
const NESTED_CARD_HEADER_CLASS = 'flex flex-wrap items-center justify-between gap-4';
const COMPACT_LIST_CLASS = 'm-0 mt-2 list-disc grid gap-2 pl-4 text-[var(--text-muted)]';
const PREVIEW_PANEL_HEAD_CLASS = 'flex flex-wrap items-start justify-between gap-4';
const PREVIEW_GRID_CLASS = 'grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(240px,1fr))]';
const SR_ONLY_CLASS =
  'absolute -m-px h-px w-px overflow-hidden whitespace-nowrap border-0 p-0 [clip:rect(0,0,0,0)]';
const IMPORT_DROPZONE_CLASS =
  'grid gap-2 rounded-[var(--radius-lg)] border border-dashed border-[var(--border-strong)] bg-[var(--bg-panel-strong)] p-4 transition-[border-color,background-color] hover:border-[var(--accent-border)] hover:bg-[var(--surface-hover)]';
const IMPORT_DROPZONE_ACTIVE_CLASS =
  'border-[var(--accent-border)] bg-[var(--surface-hover)]';
const DECISION_RAIL_CLASS = 'grid gap-4';
const DECISION_SECTION_CLASS =
  'grid gap-2 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0 min-[721px]:gap-3 min-[721px]:pt-4';
const DECISION_ACTIONS_CLASS = 'grid gap-2';
const REVIEW_EVIDENCE_CLASS = 'grid gap-4';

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

function withHelpId<Props extends object>(props: Props, helpId?: string): Props {
  return (helpId ? { ...props, helpId } : props) as Props;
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
        ? `Delivery posture: ${payload.deliverySummary.matchedOutputs.length} matched output${payload.deliverySummary.matchedOutputs.length === 1 ? '' : 's'} in the simulated route.`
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

export function ConfigurationPage(): JSX.Element {
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const historyQuery = useConfigHistoryQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const rollbackMutation = useRollbackLoggingConfigMutation();
  const createRuleMutation = useCreateRuleMutation();
  const updateRuleMutation = useUpdateRuleMutation();
  const deleteRuleMutation = useDeleteRuleMutation();
  const testRuleMutation = useTestRuleMutation();
  const { pushToast } = useOperatorUiState();
  const importSourceInputId = useId();

  const [configText, setConfigText] = useState('');
  const [savedConfigText, setSavedConfigText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [importFormat, setImportFormat] = useState<ConfigImportResponse['format']>('otel');
  const [importSourceName, setImportSourceName] = useState('');
  const [importSourceText, setImportSourceText] = useState('');
  const [importPreview, setImportPreview] = useState<ConfigImportResponse | null>(null);
  const [importBusy, setImportBusy] = useState(false);
  const [importDragActive, setImportDragActive] = useState(false);
  const [exportFormat, setExportFormat] = useState<ConfigExportResponse['format']>('otel');
  const [exportPreview, setExportPreview] = useState<ConfigExportResponse | null>(null);
  const [exportBusy, setExportBusy] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [selectedRevisionId, setSelectedRevisionId] = useState('');
  const [historyPayload, setHistoryPayload] = useState<Record<string, unknown> | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [ruleDraft, setRuleDraft] = useState<RuleDraft>(DEFAULT_RULE_DRAFT);
  const [ruleTestId, setRuleTestId] = useState<string | null>(null);
  const [validationResult, setValidationResult] = useState<ConfigValidationResponse | null>(null);
  const [validationBusy, setValidationBusy] = useState(false);
  const [validationReviewOpen, setValidationReviewOpen] = useState(false);

  const configLoaded = pluginQuery.data?.config;
  const currentRevisionId = pluginQuery.data?.configHistory.currentRevisionId ?? null;
  const currentConfigTextFromQuery = useMemo(
    () => (configLoaded ? serializeLoggingConfig(configLoaded as LoggingConfig) : ''),
    [configLoaded],
  );
  const editorIsDirty = savedConfigText !== '' && configText !== '' && configText !== savedConfigText;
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
    let cancelled = false;

    async function loadExportPreview() {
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
  }, [currentConfigTextFromQuery, currentRevisionId, exportFormat, otelExportSupported, pushToast]);

  useEffect(() => {
    if (validationResult) {
      setValidationReviewOpen(true);
    }
  }, [validationResult]);

  const configLoading = pluginQuery.isLoading && !configLoaded;
  const configUnavailable = pluginQuery.isError && !configLoaded;
  const rulesLoading = rulesQuery.isLoading && !rulesQuery.data;
  const rulesUnavailable = rulesQuery.isError && !rulesQuery.data;
  const historyLoading = historyQuery.isLoading && !historyQuery.data;
  const historyUnavailable = historyQuery.isError && !historyQuery.data;
  const ruleUpdateRequiresId = ruleDraft.mode === 'update' && !ruleDraft.id.trim();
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
    try {
      const response = await api.importConfig({
        format: importFormat,
        content: importSourceText,
      });
      setImportPreview(response);
      pushToast('Import preview ready.', 'success');
    } catch (error) {
      setImportPreview(null);
      pushToast(getRequestErrorMessage(error, 'Failed to translate import'), 'error');
    } finally {
      setImportBusy(false);
    }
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

  const resetConfigEditor = () => {
    if (!configLoaded) {
      return;
    }

    setConfigText(savedConfigText);
    setValidationResult(null);
    pushToast('Editor reset to the last saved logging config.', 'info');
  };

  const submitRule = async () => {
    if (ruleUpdateRequiresId) {
      pushToast('Enter a Rule ID or start from Edit before updating a rule.', 'error');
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
  const exportStatus = exportBusy
    ? 'Refreshing preview'
    : exportPreview
      ? `${exportFormat.toUpperCase()} preview ready`
      : exportError
        ? 'Preview blocked'
        : 'Waiting for export preview';
  return (
    <ReviewPageTemplate
      header={(
        <PageHeader
          {...withHelpId({
            eyebrow: 'Build',
            title: 'Configuration',
            subtitle: 'Edit the persisted logging config, validate the draft, and write a revision only when the change record is clear.',
          }, 'config-history')}
        />
      )}
      main={(
        <Card
          {...withHelpId({
            title: 'Logging config draft',
            subtitle: 'Keep the revision note and JSON together so the decision rail can stay focused on validate, apply, and export.',
            className: MAIN_CARD_CLASS,
          }, 'config-history')}
        >
          {configLoading ? <Notice tone="info">Loading the current logging config from the admin API.</Notice> : null}
          {configUnavailable ? (
            <Notice tone="danger">
              PlugCore could not load the current logging config. Retry the admin API before exporting or applying changes from this page.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void pluginQuery.refetch()}>Retry loading config</Button>
              </div>
            </Notice>
          ) : null}
          {editorIsDirty ? (
            <Notice tone="warning">
              The editor contains unsaved changes. Apply them or reset to the last saved config before relying on exports or history details from this page.
            </Notice>
          ) : null}

          <div className={PRIMARY_COLUMN_CLASS}>
            <AuthoringSection
              title="Revision draft"
              summary="Keep the change note and persisted JSON draft together so the next config-history revision is obvious before you apply it."
              layout="stack"
            >
              <Field {...withHelpId({ label: 'Change summary' }, 'config-history')}>
                <TextInput value={changeSummary} onChange={(event) => setChangeSummary(event.currentTarget.value)} placeholder="Describe what this change does" />
              </Field>
              <Field {...withHelpId({ label: 'Logging config JSON' }, 'config-history')}>
                <TextArea rows={18} value={configText} onChange={(event) => {
                  setConfigText(event.currentTarget.value);
                  setValidationResult(null);
                }} />
              </Field>
            </AuthoringSection>

            <AuthoringSection
              title="Validation review"
              summary="Run validation before apply so PlugCore can group the highest-signal config errors and warnings for you."
              layout="stack"
              collapsible
              open={validationReviewExpanded}
              onOpenChange={setValidationReviewOpen}
              openLabel="Show validation review"
              closeLabel="Hide validation review"
            >
              {validationResult ? (
                validationResult.summary.totalCount > 0 ? (
                  <div className={STACK_LIST_CLASS}>
                    {validationResult.groups.map((group) => (
                      <section key={group.id} className={NESTED_CARD_CLASS}>
                        <div className={NESTED_CARD_HEADER_CLASS}>
                          <div>
                            <h3 className={SECTION_TITLE_CLASS}>{group.title}</h3>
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
                                  <span className={BODY_TEXT_CLASS}>Suggestion: {diagnostic.suggestion}</span>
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
            </AuthoringSection>
          </div>
        </Card>
      )}
      rail={(
        <aside className={cn(SUPPORT_RAIL_CLASS, DECISION_RAIL_CLASS)}>
          <section className={DECISION_SECTION_CLASS}>
            <div className="grid gap-2">
              <p className={EYEBROW_CLASS}>Revision decision</p>
              <h2 className={SECTION_TITLE_CLASS}>Validate, apply, or export from one rail</h2>
              <p className={MUTED_COPY_CLASS}>
                The rail stays focused on the live revision decision so the editor can remain the dominant workspace.
              </p>
            </div>
            <Badge tone={validationBusy ? 'info' : validationResult ? (validationResult.valid ? 'success' : 'warning') : editorIsDirty ? 'warning' : 'muted'}>
              {validationBusy
                ? 'Validation running'
                : validationResult
                  ? validationResult.valid
                    ? 'Review ready'
                    : 'Fix issues before apply'
                  : editorIsDirty
                    ? 'Draft needs review'
                    : 'Using saved config'}
            </Badge>
            <KeyValueList
              entries={[
                { label: 'Current revision', value: currentRevisionId ?? 'No stored revision yet' },
                { label: 'Draft status', value: validationStatus },
                { label: 'Change record', value: changeSummary.trim() || 'Uses default apply summary' },
                { label: 'Shareable export', value: exportStatus },
              ]}
            />
          </section>

          <section className={DECISION_SECTION_CLASS}>
            <div className={DECISION_ACTIONS_CLASS}>
              <Button busy={applyMutation.isPending} tone="primary" onClick={applyConfig}>
                Apply config
              </Button>
              <Button busy={validationBusy} onClick={() => void validateConfig()}>
                {validationBusy ? 'Validating...' : 'Validate config'}
              </Button>
              <Button disabled={!editorIsDirty || !configLoaded} onClick={resetConfigEditor}>
                Reset to saved config
              </Button>
              <Button disabled={!configLoaded} onClick={() => configLoaded ? downloadLoggingConfig(cloneLoggingConfig(configLoaded), 'plugcore-config.yaml') : undefined}>
                Export YAML
              </Button>
            </div>
            <p className={MUTED_COPY_CLASS}>
              Import/export previews, revision history, and rules stay below as supporting evidence once this decision is settled.
            </p>
          </section>

          <section className={DECISION_SECTION_CLASS}>
            <KeyValueList
              entries={[
                { label: 'Rules in scope', value: String(rulesQuery.data?.length ?? 0) },
                { label: 'History entries', value: String(historyRevisions.length) },
                { label: 'Merge model', value: 'Live config snapshot + one JSON draft' },
              ]}
            />
          </section>
        </aside>
      )}
      sections={(
        <div className={SUPPORT_STACK_CLASS}>
          <Card
            {...withHelpId({
              title: 'Config history',
              subtitle: 'Inspect revisions, open sanitized snapshots and diffs, then roll back safely.',
              className: SUPPORT_CARD_CLASS,
            }, 'config-history')}
          >
            {historyLoading ? <Notice tone="info">Loading config history.</Notice> : null}
            {historyUnavailable ? (
              <Notice tone="danger">
                PlugCore could not load config history. Check the admin API and retry before previewing diffs or rolling back.
                <div className={BUTTON_ROW_CLASS}>
                  <Button onClick={() => void historyQuery.refetch()}>Retry loading history</Button>
                </div>
              </Notice>
            ) : null}
            <div className={SPLIT_SUPPORT_LAYOUT_CLASS}>
              <div className={PRIMARY_COLUMN_CLASS}>
                <AuthoringSection
                  title="Revision controls"
                  summary="Pick a stored revision first, then preview the snapshot, inspect its diff, or roll back when you are ready."
                  layout="stack"
                >
                  <Field {...withHelpId({ label: 'Selected revision' }, 'config-history')}>
                    <SelectInput value={selectedRevisionId} onChange={(event) => setSelectedRevisionId(event.currentTarget.value)}>
                      <option value="">Choose a revision</option>
                      {historyRevisions.map((revision) => (
                        <option key={revision.id} value={revision.id}>
                          #{revision.sequence} {revision.id} {revision.isCurrent ? '(current)' : ''}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                  <div className={BUTTON_ROW_CLASS}>
                    <Button busy={historyBusy} disabled={!selectedRevisionId || historyUnavailable} onClick={previewSelectedRevision}>
                      {historyBusy ? 'Loading preview...' : 'View revision'}
                    </Button>
                    <Button onClick={() => {
                      if (selectedRevision?.baseRevisionId) {
                        void previewDiff(selectedRevision.baseRevisionId, selectedRevision.id);
                      } else {
                        pushToast('Selected revision has no previous baseline for diff.', 'error');
                      }
                    }} disabled={!selectedRevisionId || historyBusy || historyUnavailable}>
                      View diff
                    </Button>
                    <Button busy={rollbackMutation.isPending} tone="danger" disabled={!selectedRevisionId || historyUnavailable} onClick={rollbackSelectedRevision}>
                      Roll back
                    </Button>
                  </div>
                </AuthoringSection>

                {!historyLoading && !historyUnavailable ? (
                  <DataTable
                    columns={[
                      { key: 'id', header: 'Revision', render: (row) => <span className={MONO_TEXT_CLASS}>{row.id}</span> },
                      {
                        key: 'when',
                        header: 'When',
                        render: (row) => (
                          <div className={TABLE_VALUE_STACK_CLASS}>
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
                    emptyMessage="No config revisions recorded yet."
                  />
                ) : null}
              </div>

              <section className={cn(SUPPORT_RAIL_CLASS, 'gap-5')}>
                <div className="grid gap-2">
                  <p className={EYEBROW_CLASS}>Preview</p>
                  <h3 className={SECTION_TITLE_CLASS}>Selected history payload</h3>
                  <p className={MUTED_COPY_CLASS}>
                    Stored snapshots and diffs stay summarized first so raw payloads never become the first thing you have to parse.
                  </p>
                </div>
                <KeyValueList
                  entries={[
                    { label: 'Selected revision', value: selectedRevisionId || 'Choose a revision first' },
                    { label: 'Current revision', value: currentRevisionId ?? 'Unavailable' },
                    { label: 'Preview mode', value: historyPayload ? 'Loaded' : historyBusy ? 'Loading' : 'Idle' },
                  ]}
                />
                {historyBusy ? (
                  <Notice tone="info">Loading the selected revision preview.</Notice>
                ) : historyError ? (
                  <Notice tone="danger">
                    {historyError}. Choose another revision or retry once the admin API responds again.
                  </Notice>
                ) : historyPayload ? (
                  <div className={REVIEW_EVIDENCE_CLASS}>
                    <WorkflowHandoff
                      eyebrow={historyPayloadSummary?.eyebrow}
                      title={historyPayloadSummary?.title ?? 'Review payload'}
                      summary={historyPayloadSummary?.summary ?? 'Start with the high-level payload summary before opening raw JSON.'}
                      detail={historyPayloadSummary?.detail}
                      titleLevel="h3"
                    >
                      <KeyValueList entries={historyPayloadSummary?.facts ?? []} />
                      {historyPayloadSummary?.changedPaths.length ? (
                        <ul className={COMPACT_LIST_CLASS}>
                          {historyPayloadSummary.changedPaths.map((path) => (
                            <li key={path}>{path}</li>
                          ))}
                        </ul>
                      ) : null}
                    </WorkflowHandoff>
                    <DisclosureSection
                      title={historyPayloadSummary?.rawTitle ?? 'Raw payload'}
                      summary={historyPayloadSummary?.rawSummary ?? 'Open the raw payload only when you need the full JSON body.'}
                      openLabel="Show raw payload"
                      closeLabel="Hide raw payload"
                    >
                      <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={JSON.stringify(historyPayload, null, 2)} />
                    </DisclosureSection>
                  </div>
                ) : (
                  <Notice tone="info">Choose a revision and load a snapshot or diff to review it here.</Notice>
                )}
              </section>
            </div>
          </Card>

          <Card
            {...withHelpId({
              title: 'Import / Export',
              subtitle: 'Translate OTel Collector or Fluent Bit outputs into a PlugCore draft, then export the current config in a reusable format.',
              className: SUPPORT_CARD_CLASS,
            }, 'config-interop')}
          >
            <div className={SPLIT_SUPPORT_LAYOUT_CLASS}>
              <section className={PRIMARY_COLUMN_CLASS}>
                <div className={PREVIEW_PANEL_HEAD_CLASS}>
                  <div>
                    <h2 className={SECTION_TITLE_CLASS}>Import preview</h2>
                    <p className={MUTED_COPY_CLASS}>Translate external config into a PlugCore draft before you load it into the live editor.</p>
                  </div>
                </div>
                <AuthoringSection
                  title="Source details"
                  summary="Drop a file, paste config text, translate it, and load the resulting PlugCore draft into the editor once it looks right."
                  layout="stack"
                >
                  <Field
                    {...withHelpId({
                      label: 'Source format',
                      hint: IMPORT_FORMAT_OPTIONS.find((option) => option.value === importFormat)?.hint,
                    }, 'config-interop')}
                  >
                    <SelectInput value={importFormat} onChange={(event) => setImportFormat(event.currentTarget.value as ConfigImportResponse['format'])}>
                      {IMPORT_FORMAT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>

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
                    className={importDragActive
                      ? `${IMPORT_DROPZONE_CLASS} ${IMPORT_DROPZONE_ACTIVE_CLASS}`
                      : IMPORT_DROPZONE_CLASS}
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
                    <strong>{importSourceName || 'Drop a config file here or click to choose one'}</strong>
                    <span>Accepted: OTel Collector YAML, Fluent Bit output blocks, and native PlugCore YAML/JSON.</span>
                  </label>

                  <div className={PREVIEW_GRID_CLASS}>
                    <Field
                      {...withHelpId({
                        label: 'Source config',
                        hint: importSourceName ? `Loaded from ${importSourceName}` : 'Paste config here if you prefer not to upload a file.',
                      }, 'config-interop')}
                    >
                      <TextArea
                        rows={16}
                        value={importSourceText}
                        onChange={(event) => {
                          setImportSourceText(event.currentTarget.value);
                          setImportPreview(null);
                        }}
                        placeholder="Paste OTel Collector YAML, Fluent Bit [OUTPUT] blocks, or PlugCore config here."
                      />
                    </Field>
                    <Field
                      {...withHelpId({
                        label: 'Translated PlugCore config',
                        hint: importPreview ? importPreview.summary : 'Translate to see the PlugCore draft that will load into the JSON editor.',
                      }, 'config-interop')}
                    >
                      {importPreview ? (
                        <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language="json" value={JSON.stringify(importPreview.config, null, 2)} />
                      ) : (
                        <Notice tone="info">Translate a source config to preview the PlugCore logging draft here.</Notice>
                      )}
                    </Field>
                  </div>
                </AuthoringSection>

                {importPreview?.warnings.length ? (
                  <Notice tone="warning">
                    <strong>Translation warnings</strong>
                    <ul className={COMPACT_LIST_CLASS}>
                      {importPreview.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Notice>
                ) : null}

                <div className={BUTTON_ROW_CLASS}>
                  <Button busy={importBusy} tone="primary" onClick={translateImportConfig}>
                    {importBusy ? 'Translating...' : 'Translate config'}
                  </Button>
                  <Button disabled={!importPreview} onClick={loadImportedConfigIntoEditor}>
                    Load into editor
                  </Button>
                </div>
              </section>

              <section className={SUPPORT_RAIL_CLASS}>
                <div className={PREVIEW_PANEL_HEAD_CLASS}>
                  <div>
                    <h2 className={SECTION_TITLE_CLASS}>Export preview</h2>
                    <p className={MUTED_COPY_CLASS}>Render the persisted config into a shareable format without mixing in unsaved editor state.</p>
                  </div>
                </div>
                <AuthoringGuide
                  className={SUPPORT_RAIL_CLASS}
                  eyebrow="Export"
                  title="Render the current config"
                  summary="Choose the format you want to share. Export preview always reflects the current live logging config snapshot rather than any unsaved editor draft."
                  collapsible
                  defaultOpen={false}
                  openLabel="Show export details"
                  closeLabel="Hide export details"
                  facts={[
                    { label: 'Preview state', value: exportStatus },
                    { label: 'OTel export', value: otelExportSupported ? 'Supported by current outputs' : 'Needs OTLP or supported HTTP partner output' },
                  ]}
                >
                  <Field
                    {...withHelpId({
                      label: 'Export format',
                      hint: EXPORT_FORMAT_OPTIONS.find((option) => option.value === exportFormat)?.hint,
                    }, 'config-interop')}
                  >
                    <SelectInput value={exportFormat} onChange={(event) => setExportFormat(event.currentTarget.value as ConfigExportResponse['format'])}>
                      {EXPORT_FORMAT_OPTIONS.map((option) => (
                        <option key={option.value} value={option.value}>
                          {option.label}
                        </option>
                      ))}
                    </SelectInput>
                  </Field>
                </AuthoringGuide>

                <div className={BUTTON_ROW_CLASS}>
                  <Button
                    onClick={() => exportPreview ? downloadTextFile(exportPreview.content, exportPreview.fileName, exportPreview.mediaType) : undefined}
                    disabled={!exportPreview}
                  >
                    Download export
                  </Button>
                </div>

                {exportBusy ? (
                  <Notice tone="info">Refreshing export preview...</Notice>
                ) : exportPreview ? (
                  <CodeBlock className={EMPHASIS_CODE_BLOCK_CLASS} language={exportFormat === 'json' ? 'json' : 'yaml'} value={exportPreview.content} />
                ) : exportError ? (
                  <Notice tone={exportFormat === 'otel' && !otelExportSupported ? 'info' : 'warning'}>
                    {exportError}
                  </Notice>
                ) : (
                  <Notice tone="warning">Export preview is unavailable right now.</Notice>
                )}

                {exportPreview?.warnings.length ? (
                  <Notice tone="warning">
                    <strong>Export warnings</strong>
                    <ul className={COMPACT_LIST_CLASS}>
                      {exportPreview.warnings.map((warning) => (
                        <li key={warning}>{warning}</li>
                      ))}
                    </ul>
                  </Notice>
                ) : null}
              </section>
            </div>
          </Card>

          <Card
            {...withHelpId({
              title: 'Rules',
              subtitle: 'Create, update, test, and delete route-level logging rules.',
              className: SUPPORT_CARD_CLASS,
            }, 'rule-overrides')}
          >
            {rulesLoading ? <Notice tone="info">Loading the current rule list.</Notice> : null}
            {rulesUnavailable ? (
              <Notice tone="danger">
                PlugCore could not load the current rules. Check the admin API and retry before making edits from this page.
                <div className={BUTTON_ROW_CLASS}>
                  <Button onClick={() => void rulesQuery.refetch()}>Retry loading rules</Button>
                </div>
              </Notice>
            ) : null}

            <div className={SPLIT_SUPPORT_LAYOUT_CLASS}>
              <div className={PRIMARY_COLUMN_CLASS}>
                {!rulesUnavailable ? (
                  <AuthoringSection
                    title="Rule inventory"
                    summary="Keep the live rule table visible while you draft changes so match stats and dry-run actions stay easy to compare."
                    layout="stack"
                  >
                    <DataTable
                      columns={[
                        { key: 'id', header: 'Rule', render: (row) => row.id ?? '(generated)' },
                        { key: 'enabled', header: 'Enabled', render: (row) => <Badge tone={row.enabled === false ? 'warning' : 'success'}>{row.enabled === false ? 'disabled' : 'enabled'}</Badge> },
                        { key: 'match', header: 'Match', render: (row) => JSON.stringify(row.match) },
                        { key: 'matches', header: 'Matches', render: (row) => row.stats?.totalMatches ?? 0 },
                        { key: 'last', header: 'Last match', render: (row) => row.stats?.lastMatchAt ? formatRelativeTime(row.stats.lastMatchAt) : 'Never' },
                        {
                          key: 'actions',
                          header: 'Actions',
                          render: (row) => {
                            const nextRuleTestId = row.id ?? '(generated)';
                            const testingRule = testRuleMutation.isPending && ruleTestId === nextRuleTestId;

                            return (
                              <div className={BUTTON_ROW_CLASS}>
                                <Button onClick={() => setRuleDraft({
                                  mode: 'update',
                                  id: row.id ?? '',
                                  enabled: row.enabled !== false,
                                  path: Array.isArray(row.match?.path) ? row.match.path.join(',') : String(row.match?.path ?? ''),
                                  methods: row.match?.methods?.join(',') ?? '',
                                  clientIp: Array.isArray(row.match?.clientIp) ? row.match.clientIp.join(',') : String(row.match?.clientIp ?? ''),
                                  headersJson: JSON.stringify(row.match?.headers ?? {}, null, 2),
                                  configJson: JSON.stringify(row.config ?? {}, null, 2),
                                  deliveryJson: JSON.stringify(row.delivery ?? {}, null, 2),
                                })}>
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
                                <Button tone="danger" onClick={async () => {
                                  if (!row.id) return;
                                  const response = await deleteRuleMutation.mutateAsync(row.id);
                                  if (response.ok) {
                                    pushToast('Rule deleted.', 'success');
                                  } else {
                                    pushToast(response.body && 'error' in response.body ? response.body.error : 'Delete failed', 'error');
                                  }
                                }}>
                                  Delete
                                </Button>
                              </div>
                            );
                          },
                        },
                      ]}
                      rows={rulesQuery.data ?? []}
                      getRowKey={(row, index) => row.id ?? `rule-${index}`}
                      emptyMessage="No rules configured yet. Create a rule to tailor logging by route or client."
                    />
                  </AuthoringSection>
                ) : null}
              </div>

              <div className={SUPPORT_RAIL_CLASS}>
                <AuthoringSection
                  title="Rule draft"
                  summary="Create or update one rule at a time, then use the table actions to dry-run or edit an existing rule without losing the current draft context."
                >
                  <Field {...withHelpId({ label: 'Mode' }, 'rule-overrides')}>
                    <SelectInput value={ruleDraft.mode} onChange={(event) => setRuleDraftValue('mode', event.currentTarget.value as 'create' | 'update')}>
                      <option value="create">Create</option>
                      <option value="update">Update</option>
                    </SelectInput>
                  </Field>
                  <Field
                    {...withHelpId({
                      label: 'Rule ID',
                      hint: ruleDraft.mode === 'update'
                        ? 'Use Edit from the table or enter the exact rule ID you want to update.'
                        : 'Optional. Leave blank to let PlugCore generate an ID for a new rule.',
                    }, 'rule-overrides')}
                  >
                    <TextInput value={ruleDraft.id} onChange={(event) => setRuleDraftValue('id', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'Enabled' }, 'rule-overrides')}>
                    <SelectInput value={ruleDraft.enabled ? 'true' : 'false'} onChange={(event) => setRuleDraftValue('enabled', event.currentTarget.value === 'true')}>
                      <option value="true">enabled</option>
                      <option value="false">disabled</option>
                    </SelectInput>
                  </Field>
                  <Field {...withHelpId({ label: 'Path' }, 'rule-overrides')}>
                    <TextInput value={ruleDraft.path} onChange={(event) => setRuleDraftValue('path', event.currentTarget.value)} placeholder="/checkout" />
                  </Field>
                  <Field {...withHelpId({ label: 'Methods' }, 'rule-overrides')}>
                    <TextInput value={ruleDraft.methods} onChange={(event) => setRuleDraftValue('methods', event.currentTarget.value)} placeholder="GET, POST" />
                  </Field>
                  <Field {...withHelpId({ label: 'Client IP' }, 'rule-overrides')}>
                    <TextInput value={ruleDraft.clientIp} onChange={(event) => setRuleDraftValue('clientIp', event.currentTarget.value)} placeholder="10.0.0.0/24" />
                  </Field>
                </AuthoringSection>

                <AuthoringSection
                  title="JSON overrides"
                  summary="Keep headers, config overrides, and delivery overrides together so route-level divergence is still readable before you send the request."
                  collapsible
                  defaultOpen={Boolean(
                    ruleDraft.headersJson.trim()
                    || ruleDraft.configJson.trim()
                    || ruleDraft.deliveryJson.trim(),
                  )}
                  openLabel="Show JSON overrides"
                  closeLabel="Hide JSON overrides"
                >
                  <Field {...withHelpId({ label: 'Headers JSON' }, 'rule-overrides')}>
                    <TextArea rows={5} value={ruleDraft.headersJson} onChange={(event) => setRuleDraftValue('headersJson', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'Config override JSON' }, 'rule-overrides')}>
                    <TextArea rows={5} value={ruleDraft.configJson} onChange={(event) => setRuleDraftValue('configJson', event.currentTarget.value)} />
                  </Field>
                  <Field {...withHelpId({ label: 'Delivery JSON' }, 'rule-overrides')}>
                    <TextArea rows={5} value={ruleDraft.deliveryJson} onChange={(event) => setRuleDraftValue('deliveryJson', event.currentTarget.value)} />
                  </Field>
                </AuthoringSection>

                {ruleUpdateRequiresId ? (
                  <Notice tone="warning">Update mode needs a Rule ID before PlugCore can send the request.</Notice>
                ) : null}
                <div className={BUTTON_ROW_CLASS}>
                  <Button busy={createRuleMutation.isPending || updateRuleMutation.isPending} tone="primary" disabled={ruleUpdateRequiresId} onClick={submitRule}>
                    {ruleDraft.mode === 'create' ? 'Create rule' : 'Update rule'}
                  </Button>
                </div>
              </div>
            </div>
          </Card>
        </div>
      )}
    />
  );
}
