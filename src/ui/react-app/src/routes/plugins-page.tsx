import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type JSX } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Badge,
  Button,
  ConfigViewer,
  DataTable,
  DisclosureSection,
  EmptyState,
  KeyValueList,
  Notice,
  PageHeader,
  SelectInput,
  StackedField,
  TextArea,
  TextInput,
} from '../components/ui.js';
import { usePluginsQuery } from '../hooks/use-operator-data.js';
import {
  ApiError,
  api,
  createSyntheticApiErrorResponse,
  getPluginConfigHistoryDiff,
  getPluginConfigHistoryRevision,
  OPERATOR_QUERY_KEYS,
  pluginConfigHistoryQueryOptions,
  pluginDetailQueryOptions,
  readApiErrorMessage,
  setPluginEnabled,
} from '../lib/api.js';
import { formatRelativeTime, formatTime } from '../lib/format.js';
import { parseJsonText } from '../lib/logging-config.js';
import {
  BUTTON_ROW_CLASS,
  MONO_TEXT_CLASS,
  TABLE_SUBTLE_CLASS,
  TEXT_LINK_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import type {
  ApiErrorResponse,
  PluginConfigApplyRequest,
  PluginConfigApplyResponse,
  PluginToggleResponse,
  PluginsListResponse,
} from '../types/api.js';

interface HistoryPreviewState {
  title: string;
  value: string;
}

type MutationResult<TBody> =
  | { ok: true; status: number; body: TBody }
  | { ok: false; status: number; body: ApiErrorResponse | null };

function getRequestErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

function buildPluginRoute(name: string, hash?: string): string {
  const encodedName = encodeURIComponent(name);
  const fragment = hash ? `#${hash}` : '';
  return `/plugins?plugin=${encodedName}${fragment}`;
}

async function asSafeMutationResult<TBody>(
  operation: () => Promise<TBody>,
): Promise<MutationResult<TBody>> {
  try {
    const body = await operation();
    return {
      ok: true,
      status: 200,
      body,
    };
  } catch (error) {
    if (error instanceof ApiError) {
      return {
        ok: false,
        status: error.status,
        body: error.body,
      };
    }

    return {
      ok: false,
      status: 0,
      body: createSyntheticApiErrorResponse(error instanceof Error ? error.message : 'Request failed'),
    };
  }
}

export function PluginsPage(): JSX.Element {
  const pluginsQuery = usePluginsQuery();
  const queryClient = useQueryClient();
  const { pushToast } = useOperatorUiState();
  const [searchParams, setSearchParams] = useSearchParams();
  const [configText, setConfigText] = useState('');
  const [savedConfigText, setSavedConfigText] = useState('');
  const [changeSummary, setChangeSummary] = useState('');
  const [selectedRevisionId, setSelectedRevisionId] = useState('');
  const [historyPreview, setHistoryPreview] = useState<HistoryPreviewState | null>(null);
  const [historyBusy, setHistoryBusy] = useState(false);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const pluginParam = searchParams.get('plugin') ?? '';
  const pluginList = pluginsQuery.data;
  const plugins = useMemo(() => pluginList ?? [], [pluginList]);
  const selectedPluginListItem = useMemo(
    () => plugins.find((plugin) => plugin.name === pluginParam) ?? plugins[0] ?? null,
    [pluginParam, plugins],
  );
  const selectedPluginName = selectedPluginListItem?.name ?? '';

  useEffect(() => {
    if (!selectedPluginName || pluginParam === selectedPluginName) {
      return;
    }

    const nextSearchParams = new URLSearchParams(searchParams);
    nextSearchParams.set('plugin', selectedPluginName);
    setSearchParams(nextSearchParams, { replace: true });
  }, [pluginParam, searchParams, selectedPluginName, setSearchParams]);

  const pluginDetailQuery = useQuery({
    ...pluginDetailQueryOptions(selectedPluginName),
    enabled: Boolean(selectedPluginName),
  });
  const pluginHistoryQuery = useQuery({
    ...pluginConfigHistoryQueryOptions(selectedPluginName),
    enabled: Boolean(selectedPluginName),
  });

  const currentConfigText = useMemo(
    () => (pluginDetailQuery.data ? JSON.stringify(pluginDetailQuery.data.config, null, 2) : ''),
    [pluginDetailQuery.data],
  );

  useEffect(() => {
    if (!currentConfigText) {
      setConfigText('');
      setSavedConfigText('');
      return;
    }

    const editorWasSynced = !configText || configText === savedConfigText;
    setSavedConfigText(currentConfigText);
    if (editorWasSynced) {
      setConfigText(currentConfigText);
    }
  }, [configText, currentConfigText, savedConfigText]);

  useEffect(() => {
    setChangeSummary('');
    setHistoryPreview(null);
    setHistoryError(null);
  }, [selectedPluginName]);

  useEffect(() => {
    const revisions = pluginHistoryQuery.data?.revisions ?? [];
    if (revisions.length === 0) {
      setSelectedRevisionId('');
      return;
    }

    if (selectedRevisionId && revisions.some((revision) => revision.id === selectedRevisionId)) {
      return;
    }

    setSelectedRevisionId(pluginHistoryQuery.data?.currentRevisionId ?? revisions[0]?.id ?? '');
  }, [pluginHistoryQuery.data, selectedRevisionId]);

  const editorIsDirty = savedConfigText !== '' && configText !== savedConfigText;
  const selectedPlugin = pluginDetailQuery.data;
  const selectedPluginConfigHistory = selectedPlugin?.configHistory;
  const selectedHistory = pluginHistoryQuery.data;
  const selectedHistoryRevisions = Array.isArray(selectedHistory?.revisions) ? selectedHistory.revisions : [];
  const selectedRevision = selectedHistoryRevisions.find((revision) => revision.id === selectedRevisionId) ?? null;

  const invalidateSelectedPluginQueries = async (name: string): Promise<void> => {
    const invalidations = [
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.config }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugins }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.pluginByName(name) }),
      queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.pluginConfigHistory(name) }),
    ];

    if (name === 'logging') {
      invalidations.push(
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.plugin }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.configHistory }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.metricsJson }),
        queryClient.invalidateQueries({ queryKey: OPERATOR_QUERY_KEYS.alerts }),
      );
    }

    await Promise.all(invalidations);
  };

  const toggleMutation = useMutation({
    mutationFn: async ({ name, enabled }: { name: string; enabled: boolean }) => (
      asSafeMutationResult<PluginToggleResponse>(() => setPluginEnabled(name, enabled))
    ),
    onSuccess: async (result, variables) => {
      if (!result.ok) {
        return;
      }

      await invalidateSelectedPluginQueries(variables.name);
    },
  });

  const applyMutation = useMutation({
    mutationFn: async ({ name, payload }: { name: string; payload: PluginConfigApplyRequest }) => (
      asSafeMutationResult<PluginConfigApplyResponse>(() => api.applyPluginConfig(name, payload))
    ),
    onSuccess: async (result, variables) => {
      if (!result.ok) {
        return;
      }

      await invalidateSelectedPluginQueries(variables.name);
    },
  });

  const applyConfig = async (): Promise<void> => {
    if (!selectedPluginName) {
      return;
    }

    const parsed = parseJsonText<Record<string, unknown>>(configText, 'Plugin config JSON');
    if (!parsed.ok) {
      pushToast(parsed.error ?? 'Invalid plugin config JSON.', 'error');
      return;
    }

    const response = await applyMutation.mutateAsync({
      name: selectedPluginName,
      payload: {
        actor: 'operator-ui',
        changeSummary: changeSummary.trim() || `Updated ${selectedPluginName} config from the Plugins page`,
        config: parsed.value ?? {},
      },
    });

    if (!response.ok) {
      pushToast(
        readApiErrorMessage(response.body) ?? `Failed to apply ${selectedPluginName} config.`,
        'error',
      );
      return;
    }

    const nextConfigText = JSON.stringify(response.body.config, null, 2);
    setSavedConfigText(nextConfigText);
    setConfigText(nextConfigText);
    setChangeSummary('');
    setHistoryPreview(null);
    setHistoryError(null);
    setSelectedRevisionId(response.body.revision.id);
    pushToast(`${selectedPluginName} config applied.`, 'success');
  };

  const togglePlugin = async (): Promise<void> => {
    if (!selectedPlugin) {
      return;
    }

    const nextEnabled = !selectedPlugin.enabled;
    const response = await toggleMutation.mutateAsync({
      name: selectedPlugin.name,
      enabled: nextEnabled,
    });

    if (!response.ok) {
      pushToast(
        readApiErrorMessage(response.body) ?? `Failed to ${nextEnabled ? 'enable' : 'disable'} ${selectedPlugin.name}.`,
        'error',
      );
      return;
    }

    pushToast(`${selectedPlugin.name} ${nextEnabled ? 'enabled' : 'disabled'}.`, 'success');
  };

  const previewRevision = async (): Promise<void> => {
    if (!selectedPluginName || !selectedRevisionId) {
      pushToast('Choose a revision first.', 'error');
      return;
    }

    setHistoryBusy(true);
    setHistoryError(null);
    setHistoryPreview(null);
    try {
      const response = await getPluginConfigHistoryRevision(selectedPluginName, selectedRevisionId);
      setHistoryPreview({
        title: `Revision ${selectedRevisionId}`,
        value: JSON.stringify(response, null, 2),
      });
    } catch (error) {
      const message = getRequestErrorMessage(error, 'Failed to load plugin revision preview.');
      setHistoryError(message);
      pushToast(message, 'error');
    } finally {
      setHistoryBusy(false);
    }
  };

  const previewDiff = async (): Promise<void> => {
    if (!selectedPluginName || !selectedRevision?.baseRevisionId) {
      pushToast('Choose a revision with a previous baseline first.', 'error');
      return;
    }

    setHistoryBusy(true);
    setHistoryError(null);
    setHistoryPreview(null);
    try {
      const response = await getPluginConfigHistoryDiff(
        selectedPluginName,
        selectedRevision.baseRevisionId,
        selectedRevision.id,
      );
      setHistoryPreview({
        title: `Diff ${selectedRevision.baseRevisionId} → ${selectedRevision.id}`,
        value: JSON.stringify(response, null, 2),
      });
    } catch (error) {
      const message = getRequestErrorMessage(error, 'Failed to load plugin config diff.');
      setHistoryError(message);
      pushToast(message, 'error');
    } finally {
      setHistoryBusy(false);
    }
  };

  const resetEditor = (): void => {
    setConfigText(savedConfigText);
    setChangeSummary('');
  };

  const detailUnavailable = pluginDetailQuery.isError && !selectedPlugin;
  const detailLoading = pluginDetailQuery.isLoading && !selectedPlugin;
  const historyUnavailable = pluginHistoryQuery.isError && !selectedHistory;
  const historyLoading = pluginHistoryQuery.isLoading && !selectedHistory;

  return (
    <DiscoveryPageTemplate
      header={(
        <PageHeader
          title="Plugins"
          subtitle="Inspect installed plugins, manage enabled state, and apply plugin config revisions."
          actions={selectedPlugin ? (
            <Button
              busy={toggleMutation.isPending}
              disabled={!selectedPlugin}
              onClick={() => void togglePlugin()}
              tone={selectedPlugin.enabled ? 'warning' : 'success'}
            >
              {selectedPlugin.enabled ? `Disable ${selectedPlugin.name} plugin` : `Enable ${selectedPlugin.name} plugin`}
            </Button>
          ) : undefined}
        />
      )}
      notices={(
        <>
          {pluginsQuery.isLoading && plugins.length === 0 ? (
            <Notice tone="info">Loading the installed plugin catalog.</Notice>
          ) : null}
          {pluginsQuery.isError && plugins.length === 0 ? (
            <Notice tone="danger">
              Aetheros could not load the installed plugin catalog.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void pluginsQuery.refetch()}>Retry loading plugins</Button>
              </div>
            </Notice>
          ) : null}
          {detailLoading ? (
            <Notice tone="info">Loading the selected plugin detail.</Notice>
          ) : null}
          {detailUnavailable ? (
            <Notice tone="danger">
              Aetheros could not load the selected plugin detail.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void pluginDetailQuery.refetch()}>Retry loading detail</Button>
              </div>
            </Notice>
          ) : null}
          {editorIsDirty ? (
            <Notice tone="warning">
              The config editor contains unsaved JSON changes for {selectedPluginName || 'the selected plugin'}.
            </Notice>
          ) : null}
          {historyLoading ? (
            <Notice tone="info">Loading plugin config history.</Notice>
          ) : null}
          {historyUnavailable ? (
            <Notice tone="danger">
              Aetheros could not load plugin config history.
              <div className={BUTTON_ROW_CLASS}>
                <Button onClick={() => void pluginHistoryQuery.refetch()}>Retry loading history</Button>
              </div>
            </Notice>
          ) : null}
        </>
      )}
      main={(
        <div className="grid gap-6 px-[var(--route-content-inline)]">
          {plugins.length === 0 && !pluginsQuery.isLoading ? (
            <EmptyState
              title="No plugins registered"
              message="The admin API is running, but it did not report any installed plugins to manage."
            />
          ) : null}

          {plugins.length > 0 ? (
            <section className="grid gap-4" id="plugin-list">
              <div className="grid gap-1">
                <h2 className="m-0 text-[1rem] font-semibold text-[var(--text)]">Installed plugins</h2>
                <p className={TABLE_SUBTLE_CLASS}>
                  Pick a plugin to inspect its public config, runtime snapshot, and revision history.
                </p>
              </div>
              <DataTable
                columns={[
                  {
                    key: 'name',
                    header: 'Plugin',
                    render: (row: PluginsListResponse[number]) => (
                      <div className="grid gap-0.5">
                        <span className={MONO_TEXT_CLASS}>{row.name}</span>
                        <span className={TABLE_SUBTLE_CLASS}>{row.description || 'No description provided.'}</span>
                      </div>
                    ),
                  },
                  {
                    key: 'status',
                    header: 'Status',
                    render: (row: PluginsListResponse[number]) => (
                      <Badge tone={row.enabled ? 'success' : 'warning'}>
                        {row.enabled ? 'Enabled' : 'Disabled'}
                      </Badge>
                    ),
                  },
                  {
                    key: 'version',
                    header: 'Version',
                    render: (row: PluginsListResponse[number]) => <span className={MONO_TEXT_CLASS}>v{row.version}</span>,
                  },
                  {
                    key: 'priority',
                    header: 'Priority',
                    render: (row: PluginsListResponse[number]) => <span className={MONO_TEXT_CLASS}>{row.priority}</span>,
                  },
                  {
                    key: 'actions',
                    header: 'Links',
                    render: (row: PluginsListResponse[number]) => (
                      <div className={BUTTON_ROW_CLASS}>
                        <Link className={TEXT_LINK_CLASS} to={buildPluginRoute(row.name, 'plugin-detail')}>
                          View details
                        </Link>
                        <Link className={TEXT_LINK_CLASS} to={buildPluginRoute(row.name, 'plugin-history')}>
                          View history
                        </Link>
                      </div>
                    ),
                  },
                ]}
                rows={plugins}
                getRowKey={(row) => row.name}
              />
            </section>
          ) : null}

          {selectedPlugin ? (
            <>
              <section className="grid gap-4 border-t border-[var(--border-subtle)] pt-4" id="plugin-detail">
                <div className="grid gap-2">
                  <p className="m-0 text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                    Selected plugin
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <h2 className="m-0 text-[1rem] font-semibold text-[var(--text)]">{selectedPlugin.name}</h2>
                    <Badge tone={selectedPlugin.enabled ? 'success' : 'warning'}>
                      {selectedPlugin.enabled ? 'Enabled' : 'Disabled'}
                    </Badge>
                  </div>
                  <p className="m-0 text-sm leading-[1.6] text-[var(--text-muted)]">
                    {selectedPlugin.description || 'This plugin did not publish a public description.'}
                  </p>
                </div>

                <KeyValueList
                  entries={[
                    { label: 'Version', value: `v${selectedPlugin.version}` },
                    { label: 'Priority', value: String(selectedPlugin.priority) },
                    { label: 'Current revision', value: selectedPluginConfigHistory?.currentRevisionId ?? 'No revisions yet' },
                    { label: 'Stored revisions', value: String(selectedPluginConfigHistory?.totalRevisions ?? 0) },
                    { label: 'Last updated', value: selectedPluginConfigHistory?.lastUpdatedAt ? formatTime(selectedPluginConfigHistory.lastUpdatedAt) : 'Not recorded' },
                  ]}
                />

                <DisclosureSection
                  defaultOpen
                  meta={selectedPlugin.runtime ? 'Runtime available' : 'Runtime unavailable'}
                  summary="Open the current runtime snapshot when you need the plugin-reported health and live state."
                  title="Runtime snapshot"
                >
                  <ConfigViewer
                    empty="This plugin does not expose a runtime snapshot."
                    meta="JSON"
                    title={`${selectedPlugin.name} runtime`}
                    value={selectedPlugin.runtime ? JSON.stringify(selectedPlugin.runtime, null, 2) : undefined}
                  />
                </DisclosureSection>
              </section>

              <section className="grid gap-4 border-t border-[var(--border-subtle)] pt-4" id="plugin-config">
                <div className="grid gap-1">
                  <h2 className="m-0 text-[1rem] font-semibold text-[var(--text)]">Config editor</h2>
                  <p className="m-0 text-sm leading-[1.6] text-[var(--text-muted)]">
                    Review the public plugin config as JSON, then write a new revision through the existing plugin history endpoint.
                  </p>
                </div>

                <div className="grid gap-4">
                  <div className="grid gap-1.5">
                    <label className="text-sm font-medium text-[var(--text)]" htmlFor="plugin-change-summary">
                      Change summary
                    </label>
                    <TextInput
                      id="plugin-change-summary"
                      onChange={(event) => setChangeSummary(event.currentTarget.value)}
                      placeholder={`Describe what changed for ${selectedPlugin.name}`}
                      value={changeSummary}
                    />
                  </div>

                  <StackedField
                    hint="The plugin config is written back as JSON and stored as a new revision."
                    label="Plugin config JSON"
                  >
                    <TextArea
                      className="[font-family:var(--font-family-mono)] text-[0.79rem] leading-[1.65]"
                      rows={20}
                      value={configText}
                      onChange={(event) => setConfigText(event.currentTarget.value)}
                    />
                  </StackedField>
                </div>

                <div className={BUTTON_ROW_CLASS}>
                  <Button busy={applyMutation.isPending} tone="primary" onClick={() => void applyConfig()}>
                    Apply config
                  </Button>
                  <Button disabled={!editorIsDirty} onClick={resetEditor}>
                    Reset
                  </Button>
                </div>
              </section>

              <section className="grid gap-4 border-t border-[var(--border-subtle)] pt-4" id="plugin-history">
                <div className="grid gap-1">
                  <h2 className="m-0 text-[1rem] font-semibold text-[var(--text)]">Config history</h2>
                  <p className="m-0 text-sm leading-[1.6] text-[var(--text-muted)]">
                    Review stored revisions, then open a single revision or diff preview before applying another change.
                  </p>
                </div>

                {selectedHistoryRevisions.length > 0 ? (
                  <>
                    <div className="flex flex-wrap items-center gap-2">
                      <SelectInput
                        aria-label="Selected plugin revision"
                        className="min-w-[16rem]"
                        value={selectedRevisionId}
                        onChange={(event) => setSelectedRevisionId(event.currentTarget.value)}
                      >
                        <option value="">Choose a revision</option>
                        {selectedHistoryRevisions.map((revision) => (
                          <option key={revision.id} value={revision.id}>
                            #{revision.sequence} {revision.id} {revision.isCurrent ? '(current)' : ''}
                          </option>
                        ))}
                      </SelectInput>
                      <Button busy={historyBusy} disabled={!selectedRevisionId} onClick={() => void previewRevision()}>
                        View revision
                      </Button>
                      <Button
                        disabled={!selectedRevision?.baseRevisionId || historyBusy}
                        onClick={() => void previewDiff()}
                      >
                        View diff
                      </Button>
                    </div>

                    <DataTable
                      columns={[
                        {
                          key: 'revision',
                          header: 'Revision',
                          render: (row) => (
                            <div className="grid gap-0.5">
                              <span className={MONO_TEXT_CLASS}>{row.id}</span>
                              <span className={TABLE_SUBTLE_CLASS}>#{row.sequence}</span>
                            </div>
                          ),
                        },
                        {
                          key: 'updated',
                          header: 'Updated',
                          render: (row) => (
                            <div className="grid gap-0.5">
                              <span className={TIMESTAMP_TEXT_CLASS}>{formatTime(row.createdAt)}</span>
                              <span className={TABLE_SUBTLE_CLASS}>{formatRelativeTime(row.createdAt)}</span>
                            </div>
                          ),
                        },
                        {
                          key: 'source',
                          header: 'Source',
                          render: (row) => row.source,
                        },
                        {
                          key: 'summary',
                          header: 'Summary',
                          render: (row) => row.changeSummary || 'No change summary recorded.',
                        },
                        {
                          key: 'changes',
                          header: 'Changes',
                          render: (row) => String(row.diffSummary.total),
                        },
                      ]}
                      rows={selectedHistory?.revisions ?? []}
                      getRowKey={(row) => row.id}
                    />

                    {historyError ? <Notice tone="danger">{historyError}</Notice> : null}
                    <ConfigViewer
                      empty="Choose a revision or diff to preview the stored history payload."
                      meta="JSON"
                      title={historyPreview?.title ?? `${selectedPlugin.name} history preview`}
                      value={historyPreview?.value}
                    />
                  </>
                ) : (
                  <EmptyState
                    title="No config history yet"
                    message={`Aetheros has not stored any ${selectedPlugin.name} config revisions yet.`}
                  />
                )}
              </section>
            </>
          ) : null}
        </div>
      )}
      rail={selectedPlugin ? (
        <div className="grid gap-4">
          <div className="grid gap-1">
            <p className="m-0 text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Quick links
            </p>
            <div className="grid gap-2">
              <Link className={TEXT_LINK_CLASS} to={buildPluginRoute(selectedPlugin.name, 'plugin-detail')}>
                Jump to details
              </Link>
              <Link className={TEXT_LINK_CLASS} to={buildPluginRoute(selectedPlugin.name, 'plugin-config')}>
                Jump to config editor
              </Link>
              <Link className={TEXT_LINK_CLASS} to={buildPluginRoute(selectedPlugin.name, 'plugin-history')}>
                Jump to history
              </Link>
            </div>
          </div>

          <div className="grid gap-1">
            <p className="m-0 text-[0.72rem] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
              Selected summary
            </p>
            <KeyValueList
              entries={[
                { label: 'Plugin', value: selectedPlugin.name },
                { label: 'Enabled', value: selectedPlugin.enabled ? 'Yes' : 'No' },
                { label: 'Revisions', value: String(selectedPluginConfigHistory?.totalRevisions ?? 0) },
                { label: 'Revision cap', value: String(selectedPluginConfigHistory?.maxRevisions ?? 0) },
              ]}
            />
          </div>
        </div>
      ) : null}
    />
  );
}
