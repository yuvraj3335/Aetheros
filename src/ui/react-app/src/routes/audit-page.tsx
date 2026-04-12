import { useQuery } from '@tanstack/react-query';
import { Fragment, useMemo, useState, type FormEvent, type JSX } from 'react';
import { useSearchParams } from 'react-router-dom';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import {
  Button,
  Card,
  ConfigViewer,
  EmptyState,
  KeyValueList,
  MetricCard,
  MetricGrid,
  Notice,
  PageHeader,
  StackedField,
  TextInput,
} from '../components/ui.js';
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from '../components/ui/table.js';
import { ApiError, auditEntriesQueryOptions, readApiErrorMessage } from '../lib/api.js';
import { cn, formatNumber, formatRelativeTime, formatTime, safeJsonStringify } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  INLINE_META_CLASS,
  MONO_TEXT_CLASS,
  SUPPORT_RAIL_CLASS,
  SURFACE_PANEL_CLASS,
  TABLE_PRIMARY_CLASS,
  TABLE_SUBTLE_CLASS,
  TIMESTAMP_TEXT_CLASS,
} from '../lib/ui-classnames.js';
import type { AuditEntriesQuery } from '../types/api.js';

interface AuditFilterDraft {
  actor: string;
  since: string;
  until: string;
}

function getRequestErrorMessage(error: unknown, fallback: string): string {
  if (error instanceof ApiError) {
    return readApiErrorMessage(error.body) ?? error.message;
  }

  return error instanceof Error ? error.message : fallback;
}

function formatDateTimeLocalInput(value: string | null): string {
  if (!value) {
    return '';
  }

  const parsed = Date.parse(value);
  if (Number.isNaN(parsed)) {
    return '';
  }

  const date = new Date(parsed);
  const pad = (input: number): string => String(input).padStart(2, '0');

  return [
    date.getFullYear(),
    pad(date.getMonth() + 1),
    pad(date.getDate()),
  ].join('-') + `T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function parseDateTimeLocalInput(value: string): string | undefined {
  const normalized = value.trim();
  if (!normalized) {
    return undefined;
  }

  const parsed = Date.parse(normalized);
  if (Number.isNaN(parsed)) {
    return undefined;
  }

  return new Date(parsed).toISOString();
}

function buildAuditSearchParams(filters: AuditEntriesQuery): URLSearchParams {
  const searchParams = new URLSearchParams();

  if (typeof filters.actor === 'string' && filters.actor.trim()) {
    searchParams.set('actor', filters.actor.trim());
  }

  if (typeof filters.since === 'string' && filters.since.trim()) {
    searchParams.set('since', filters.since.trim());
  }

  if (typeof filters.until === 'string' && filters.until.trim()) {
    searchParams.set('until', filters.until.trim());
  }

  return searchParams;
}

function describeAuditWindow(since?: string, until?: string): string {
  if (since && until) {
    return `${formatTime(since)} -> ${formatTime(until)}`;
  }

  if (since) {
    return `Since ${formatTime(since)}`;
  }

  if (until) {
    return `Before ${formatTime(until)}`;
  }

  return 'Newest entries';
}

function describeActiveActor(actor?: string): string {
  return actor ? actor : 'All actors';
}

function AuditFiltersForm({
  initialDraft,
  hasActiveFilters,
  onApply,
  onClear,
}: {
  initialDraft: AuditFilterDraft;
  hasActiveFilters: boolean;
  onApply(nextDraft: AuditFilterDraft): void;
  onClear(): void;
}): JSX.Element {
  const [draft, setDraft] = useState(initialDraft);

  const submitFilters = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    onApply(draft);
  };

  const clearFilters = (): void => {
    setDraft({
      actor: '',
      since: '',
      until: '',
    });
    onClear();
  };

  return (
    <form className="grid gap-4" onSubmit={submitFilters}>
      <div className="grid gap-4 min-[720px]:grid-cols-3">
        <StackedField label="Actor" hint="Exact actor match from the admin auth layer.">
          <TextInput
            placeholder="ops-primary"
            value={draft.actor}
            onChange={(event) => {
              const nextValue = event.currentTarget.value;
              setDraft((current) => ({ ...current, actor: nextValue }));
            }}
          />
        </StackedField>
        <StackedField label="Since" hint="Inclusive lower bound.">
          <TextInput
            type="datetime-local"
            step={60}
            value={draft.since}
            onChange={(event) => {
              const nextValue = event.currentTarget.value;
              setDraft((current) => ({ ...current, since: nextValue }));
            }}
          />
        </StackedField>
        <StackedField label="Until" hint="Exclusive upper bound.">
          <TextInput
            type="datetime-local"
            step={60}
            value={draft.until}
            onChange={(event) => {
              const nextValue = event.currentTarget.value;
              setDraft((current) => ({ ...current, until: nextValue }));
            }}
          />
        </StackedField>
      </div>
      <div className={BUTTON_ROW_CLASS}>
        <Button tone="primary" type="submit">Apply filters</Button>
        <Button disabled={!hasActiveFilters} tone="ghost" type="button" onClick={clearFilters}>
          Clear filters
        </Button>
      </div>
    </form>
  );
}

export function AuditPage(): JSX.Element {
  const [searchParams, setSearchParams] = useSearchParams();
  const actorParam = searchParams.get('actor') ?? '';
  const sinceParam = searchParams.get('since') ?? '';
  const untilParam = searchParams.get('until') ?? '';
  const initialDraft = useMemo<AuditFilterDraft>(() => ({
    actor: actorParam,
    since: formatDateTimeLocalInput(sinceParam),
    until: formatDateTimeLocalInput(untilParam),
  }), [actorParam, sinceParam, untilParam]);
  const [expandedEntryHmac, setExpandedEntryHmac] = useState<string | null>(null);

  const activeFilters = useMemo<AuditEntriesQuery>(() => ({
    ...(actorParam.trim() ? { actor: actorParam.trim() } : {}),
    ...(sinceParam.trim() ? { since: sinceParam.trim() } : {}),
    ...(untilParam.trim() ? { until: untilParam.trim() } : {}),
  }), [actorParam, sinceParam, untilParam]);

  const auditQuery = useQuery(auditEntriesQueryOptions(activeFilters));
  const entriesData = auditQuery.data?.entries;
  const entries = useMemo(() => entriesData ?? [], [entriesData]);
  const page = auditQuery.data?.page ?? null;
  const hasActiveFilters = Boolean(activeFilters.actor || activeFilters.since || activeFilters.until);
  const auditUnavailable = auditQuery.failureCount > 0 && !auditQuery.data;
  const auditLoading = !auditUnavailable && auditQuery.isPending && !auditQuery.data;
  const activeExpandedEntryHmac = useMemo(() => (
    expandedEntryHmac && entries.some((entry) => entry.hmac === expandedEntryHmac)
      ? expandedEntryHmac
      : null
  ), [entries, expandedEntryHmac]);

  const applyFilters = (draft: AuditFilterDraft): void => {
    setSearchParams(buildAuditSearchParams({
      actor: draft.actor,
      since: parseDateTimeLocalInput(draft.since),
      until: parseDateTimeLocalInput(draft.until),
    }));
  };

  const clearFilters = (): void => {
    setSearchParams(new URLSearchParams());
  };

  const errorMessage = auditUnavailable
    ? getRequestErrorMessage(auditQuery.error, 'Aetheros could not load the admin audit history.')
    : null;

  return (
    <DiscoveryPageTemplate
      header={(
        <PageHeader
          title="Audit log"
          subtitle="Viewer-readable history of successful admin mutations, newest entry first."
        />
      )}
      lead={(
        <MetricGrid>
          <MetricCard
            label="Returned"
            value={page ? formatNumber(page.returned) : auditLoading ? 'Loading...' : '0'}
            detail={page ? `${formatNumber(page.limit)} entry max per page` : 'Latest verified audit rows returned from /audit'}
          />
          <MetricCard
            label="Matched"
            value={page ? formatNumber(page.totalMatched) : auditLoading ? 'Loading...' : '0'}
            detail={page ? 'Rows matched after the current filters were applied.' : 'Apply actor or date filters to narrow the durable history window.'}
          />
          <MetricCard
            label="Actor"
            value={describeActiveActor(activeFilters.actor)}
            detail="Actor names match the authenticated admin identity captured at mutation time."
          />
          <MetricCard
            label="Window"
            value={describeAuditWindow(activeFilters.since, activeFilters.until)}
            detail="Date filters use the browser-local control but are submitted to the admin API as ISO 8601 timestamps."
          />
        </MetricGrid>
      )}
      main={(
        <div className={SURFACE_PANEL_CLASS}>
          <Card title="Filters" subtitle="Filter by actor or a bounded date window before reviewing the durable mutation trail.">
            <AuditFiltersForm
              key={`${actorParam}|${sinceParam}|${untilParam}`}
              hasActiveFilters={hasActiveFilters}
              initialDraft={initialDraft}
              onApply={applyFilters}
              onClear={clearFilters}
            />
          </Card>

          <Card
            title="History"
            subtitle="The table stays newest-first, and each row can expand to show the recorded before and after payloads."
          >
            {auditLoading ? (
              <EmptyState
                tone="loading"
                title="Loading audit history"
                message="Aetheros is fetching the latest verified admin mutation entries."
              />
            ) : auditUnavailable ? (
              <EmptyState
                tone="error"
                title="Audit history unavailable"
                message={errorMessage ?? 'Aetheros could not load the admin audit history.'}
                actions={hasActiveFilters ? (
                  <Button tone="outline" onClick={clearFilters}>Clear filters</Button>
                ) : undefined}
              />
            ) : entries.length === 0 ? (
              <EmptyState
                title="No audit entries match these filters"
                message={hasActiveFilters
                  ? 'Adjust the actor or date window to widen the audit slice and try again.'
                  : 'This instance has not recorded any verified admin mutation history yet.'}
                actions={hasActiveFilters ? (
                  <Button tone="outline" onClick={clearFilters}>Clear filters</Button>
                ) : undefined}
              />
            ) : (
              <TableContainer>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead scope="col">Timestamp</TableHead>
                      <TableHead scope="col">Actor</TableHead>
                      <TableHead scope="col">Action</TableHead>
                      <TableHead scope="col">Source IP</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {entries.map((entry, index) => {
                      const expanded = activeExpandedEntryHmac === entry.hmac;
                      const detailId = `audit-entry-detail-${index}`;

                      return (
                        <Fragment key={entry.hmac}>
                          <TableRow>
                            <TableCell>
                              <div className="grid gap-1">
                                <span className={TIMESTAMP_TEXT_CLASS}>{formatTime(entry.timestamp)}</span>
                                <span className={TABLE_SUBTLE_CLASS}>{formatRelativeTime(entry.timestamp)}</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="grid gap-1">
                                <span className={TABLE_PRIMARY_CLASS}>{entry.actor}</span>
                                <span className={INLINE_META_CLASS}>authenticated actor</span>
                              </div>
                            </TableCell>
                            <TableCell>
                              <div className="grid gap-2">
                                <span className={cn(MONO_TEXT_CLASS, 'text-[0.82rem]')}>{entry.action}</span>
                                <div>
                                  <Button
                                    aria-controls={detailId}
                                    aria-expanded={expanded}
                                    size="xs"
                                    tone="ghost"
                                    onClick={() => setExpandedEntryHmac((current) => current === entry.hmac ? null : entry.hmac)}
                                  >
                                    {expanded ? 'Hide change' : 'Show change'}
                                  </Button>
                                </div>
                              </div>
                            </TableCell>
                            <TableCell>
                              <code className={MONO_TEXT_CLASS}>{entry.sourceIp}</code>
                            </TableCell>
                          </TableRow>
                          {expanded ? (
                            <TableRow className="hover:[&>td]:bg-transparent">
                              <TableCell colSpan={4} id={detailId} className="bg-[var(--surface-muted)]">
                                <div className="grid gap-4 py-1">
                                  <KeyValueList
                                    entries={[
                                      { label: 'Recorded at', value: formatTime(entry.timestamp) },
                                      { label: 'Actor', value: entry.actor },
                                      { label: 'Action', value: entry.action },
                                      { label: 'Source IP', value: entry.sourceIp },
                                      { label: 'Entry HMAC', value: <code className={MONO_TEXT_CLASS}>{entry.hmac}</code> },
                                    ]}
                                  />
                                  <div className="grid gap-4 min-[960px]:grid-cols-2">
                                    <ConfigViewer
                                      title="Before"
                                      meta="JSON"
                                      value={safeJsonStringify(entry.before)}
                                    />
                                    <ConfigViewer
                                      title="After"
                                      meta="JSON"
                                      value={safeJsonStringify(entry.after)}
                                    />
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          ) : null}
                        </Fragment>
                      );
                    })}
                  </TableBody>
                  <TableCaption>
                    {page
                      ? `Showing ${formatNumber(page.returned)} of ${formatNumber(page.totalMatched)} matched entries.`
                      : 'Audit entries are shown newest first.'}
                  </TableCaption>
                </Table>
              </TableContainer>
            )}
          </Card>
        </div>
      )}
      rail={(
        <div className={SUPPORT_RAIL_CLASS}>
          <Card title="Query summary">
            <KeyValueList
              entries={[
                { label: 'Actor filter', value: describeActiveActor(activeFilters.actor) },
                { label: 'Date window', value: describeAuditWindow(activeFilters.since, activeFilters.until) },
                { label: 'Returned', value: page ? `${formatNumber(page.returned)} row(s)` : auditLoading ? 'Loading...' : 'No rows' },
                { label: 'Matched', value: page ? `${formatNumber(page.totalMatched)} row(s)` : auditLoading ? 'Loading...' : 'No rows' },
              ]}
            />
          </Card>
          <Notice tone="info">
            The admin API verifies each entry HMAC before returning audit history to the operator UI.
          </Notice>
          <p className={BODY_TEXT_CLASS}>
            Audit history only records successful admin mutations, so read-only requests and failed writes will not appear here.
          </p>
        </div>
      )}
    />
  );
}
