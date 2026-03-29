import type { ReactivePageDeps } from '../framework/page-deps.js';
import type { ReactiveChild, ReactiveVNode } from '../framework/runtime.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

export interface UiSelectOption {
  value: string;
  label: string;
}

export interface UiFieldOptions {
  id: string;
  label: string;
  control: ReactiveChild;
  hint?: string | null;
}

export interface UiInputOptions {
  id: string;
  value?: string;
  type?: string;
  attributes?: Record<string, unknown>;
}

export interface UiTextareaOptions {
  id: string;
  value?: string;
  rows?: number;
  attributes?: Record<string, unknown>;
}

export interface UiSelectOptions {
  id: string;
  value?: string;
  options: UiSelectOption[];
  attributes?: Record<string, unknown>;
}

export interface UiToggleOptions {
  id: string;
  label: string;
  checked?: boolean;
  hint?: string | null;
  attributes?: Record<string, unknown>;
}

export interface UiTableColumn {
  key: string;
  label: string;
  className?: string;
}

export interface UiTableRow {
  key?: string | number;
  cells: Record<string, ReactiveChild>;
}

export interface UiBadgeEntry {
  label: string;
  tone?: string | null;
}

export function renderUiNotice(
  deps: ReactivePageDeps,
  title: string,
  message: ReactiveChild,
  tone?: string | null,
): ReactiveVNode {
  return deps.h(
    'div',
    { className: `card${tone ? ` card-${tone}` : ''}` },
    deps.h(
      'div',
      { className: 'card-body' },
      deps.h('div', { style: { fontWeight: '600', marginBottom: '8px' } }, title),
      deps.h('div', { style: { color: 'var(--text-secondary)', lineHeight: '1.6' } }, message),
    ),
  );
}

export function renderUiFeatureCard(
  deps: ReactivePageDeps,
  title: string,
  summary: string,
  details?: string[] | null,
  hint?: string | null,
): ReactiveVNode {
  return deps.h(
    'div',
    { className: 'feature-card' },
    deps.h('h4', null, title),
    deps.h('p', null, summary),
    details?.length
      ? deps.h(
        'ul',
        null,
        details.map((detail, index) => deps.h('li', { key: `${title}-${index}` }, detail)),
      )
      : null,
    hint ? deps.h('div', { style: { marginTop: '8px' } }, deps.badge(hint, 'info')) : null,
  );
}

export function renderUiTableCard(
  deps: ReactivePageDeps,
  title: string,
  columns: UiTableColumn[],
  rows: UiTableRow[],
  options?: { emptyMessage?: string | null; extra?: ReactiveChild },
): ReactiveVNode {
  const body = !rows.length
    ? deps.emptyState(options?.emptyMessage ?? 'No rows available.')
    : deps.h(
      'div',
      { className: 'table-wrap' },
      deps.h(
        'table',
        { className: 'tbl' },
        deps.h(
          'thead',
          null,
          deps.h(
            'tr',
            null,
            columns.map((column) => deps.h('th', { key: column.key, className: column.className ?? '' }, column.label)),
          ),
        ),
        deps.h(
          'tbody',
          null,
          rows.map((row, rowIndex) => deps.h(
            'tr',
            { key: row.key ?? rowIndex },
            columns.map((column) => deps.h(
              'td',
              { key: `${String(row.key ?? rowIndex)}-${column.key}`, className: column.className ?? '' },
              row.cells[column.key] ?? '-',
            )),
          )),
        ),
      ),
    );

  return deps.card(title, body, options?.extra);
}

export function renderUiBadgeList(
  deps: ReactivePageDeps,
  entries: Array<string | UiBadgeEntry>,
  emptyLabel?: string,
): ReactiveVNode {
  if (!entries.length) {
    return deps.h('span', { className: 'text-muted' }, emptyLabel ?? 'none');
  }

  return deps.h(
    'div',
    { style: { display: 'flex', flexWrap: 'wrap', gap: '4px' } },
    entries.map((entry) => {
      if (typeof entry === 'string') {
        return deps.badge(entry, null);
      }
      return deps.badge(entry.label, entry.tone ?? null);
    }),
  );
}

export function renderUiRoutingTags(
  deps: ReactivePageDeps,
  routing: Record<string, unknown> | null | undefined,
): ReactiveVNode {
  if (!routing) {
    return deps.badge('all traffic', null);
  }

  const entries: UiBadgeEntry[] = [];
  const channels = Array.isArray(routing.channels) ? routing.channels : [];
  const events = Array.isArray(routing.events) ? routing.events : [];
  const levels = Array.isArray(routing.levels) ? routing.levels : [];
  const outcomes = Array.isArray(routing.outcomes) ? routing.outcomes : [];

  channels.forEach((value) => entries.push({ label: String(value), tone: 'info' }));
  events.forEach((value) => entries.push({ label: String(value) }));
  levels.forEach((value) => entries.push({ label: String(value) }));
  outcomes.forEach((value) => entries.push({ label: String(value) }));

  return renderUiBadgeList(deps, entries.length ? entries : [{ label: 'all traffic' }]);
}

export function renderUiReuseTags(
  deps: ReactivePageDeps,
  item: Record<string, unknown> | null | undefined,
): ReactiveVNode {
  if (!item) {
    return deps.h('span', { className: 'text-muted' }, 'direct');
  }

  const entries: UiBadgeEntry[] = [];
  if (item.template) {
    entries.push({ label: `template:${String(item.template)}`, tone: 'info' });
  }
  if (item.defaultsApplied) {
    entries.push({ label: 'defaults', tone: 'info' });
  }

  return entries.length
    ? renderUiBadgeList(deps, entries)
    : deps.h('span', { className: 'text-muted' }, 'direct');
}

export function renderUiSecretPostureBadge(
  deps: ReactivePageDeps,
  posture: Record<string, unknown> | null | undefined,
): ReactiveVNode {
  if (!posture) {
    return deps.badge('none', 'muted');
  }

  const issueCount = Number(posture.issueCount ?? 0);
  const status = posture.status === 'healthy' ? 'healthy' : `${issueCount} issue${issueCount === 1 ? '' : 's'}`;
  return deps.badge(status, posture.status === 'healthy' ? 'success' : 'error');
}

export function renderUiSecretPostureCell(
  deps: ReactivePageDeps,
  posture: Record<string, unknown> | null | undefined,
): ReactiveVNode {
  return deps.h(
    'div',
    null,
    renderUiSecretPostureBadge(deps, posture),
    posture?.status === 'degraded' && Array.isArray(posture.remediation) && posture.remediation.length
      ? deps.h(
        'div',
        { className: 'text-muted', style: { fontSize: '11px', marginTop: '4px' } },
        String(posture.remediation[0]),
      )
      : null,
  );
}

export function renderUiSecretPostureBody(
  deps: ReactivePageDeps,
  posture: Record<string, unknown> | null | undefined,
  compact?: boolean,
): ReactiveVNode | null {
  if (!posture) {
    return null;
  }

  const wrapStyle = compact
    ? { marginTop: '10px' }
    : {
      marginTop: '12px',
      paddingTop: '12px',
      borderTop: '1px solid var(--border-light)',
    };

  const components = Array.isArray(posture.components) ? posture.components as Array<Record<string, unknown>> : [];
  const remediation = Array.isArray(posture.remediation) ? posture.remediation : [];

  return deps.h(
    'div',
    { style: wrapStyle },
    deps.h(
      'div',
      { style: { display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' } },
      renderUiSecretPostureBadge(deps, posture),
      deps.h(
        'span',
        { style: { fontSize: '12px', color: 'var(--text-secondary)' } },
        String(posture.summary ?? 'Credential posture available'),
      ),
    ),
    components.length
      ? deps.h(
        'div',
        { style: { marginTop: '6px', display: 'flex', flexWrap: 'wrap', gap: '4px' } },
        components.map((component) => {
          const issues = Array.isArray(component.issues) ? component.issues : [];
          const componentLabel = component.component === 'auth' ? 'Auth' : 'TLS';
          const label = `${componentLabel}: ${issues.length ? `${issues.length} issue${issues.length === 1 ? '' : 's'}` : 'healthy'}`;
          return deps.badge(label, component.status === 'healthy' ? 'success' : 'warning');
        }),
      )
      : null,
    remediation.length
      ? deps.h(
        'div',
        { style: { marginTop: '8px', fontSize: '12px', color: 'var(--text-secondary)' } },
        String(remediation[0]),
      )
      : null,
  );
}

export function renderUiSecretSummarySection(
  deps: ReactivePageDeps,
  title: string,
  summary: Record<string, unknown> | null | undefined,
  entries: Array<{ label: string; posture: Record<string, unknown> | null | undefined }>,
): ReactiveVNode | null {
  if (!summary || !Number(summary.totalEntries ?? 0)) {
    return null;
  }

  return deps.section(
    title,
    deps.h(
      'div',
      null,
      deps.h(
        'div',
        { className: 'metric-grid' },
        deps.metricCard(
          'Tracked Entries',
          deps.fmtN(Number(summary.totalEntries ?? 0)),
          'with auth/TLS secret refs',
          summary.status === 'degraded' ? 'warning' : 'success',
        ),
        deps.metricCard(
          'Degraded',
          deps.fmtN(Number(summary.degradedEntries ?? 0)),
          'need operator attention',
          Number(summary.degradedEntries ?? 0) ? 'warning' : 'success',
        ),
        deps.metricCard(
          'Issues',
          deps.fmtN(Number(summary.issueCount ?? 0)),
          'secret reference issues',
          Number(summary.issueCount ?? 0) ? 'warning' : 'muted',
        ),
      ),
      entries.length
        ? deps.h(
          'div',
          { className: 'grid-2' },
          entries.slice(0, 6).map((entry) => deps.card(entry.label, renderUiSecretPostureBody(deps, entry.posture))),
        )
        : null,
    ),
  );
}

export function renderUiField(deps: ReactivePageDeps, options: UiFieldOptions): ReactiveVNode {
  return deps.h(
    'div',
    { className: 'fg', id: `fg-${options.id}` },
    deps.h('label', { for: options.id }, options.label),
    options.control,
    options.hint ? deps.h('div', { className: 'hint' }, options.hint) : null,
  );
}

export function renderUiInput(deps: ReactivePageDeps, options: UiInputOptions): ReactiveVNode {
  return deps.h(
    'input',
    Object.assign(
      {
        id: options.id,
        type: options.type ?? 'text',
        value: options.value ?? '',
      },
      options.attributes ?? {},
    ),
  );
}

export function renderUiTextarea(deps: ReactivePageDeps, options: UiTextareaOptions): ReactiveVNode {
  return deps.h(
    'textarea',
    Object.assign(
      {
        id: options.id,
        rows: options.rows ?? 3,
      },
      options.attributes ?? {},
    ),
    options.value ?? '',
  );
}

export function renderUiSelect(deps: ReactivePageDeps, options: UiSelectOptions): ReactiveVNode {
  return deps.h(
    'select',
    Object.assign(
      {
        id: options.id,
      },
      options.attributes ?? {},
    ),
    options.options.map((option) => deps.h(
      'option',
      { key: option.value, value: option.value, selected: option.value === (options.value ?? '') },
      option.label,
    )),
  );
}

export function renderUiToggle(deps: ReactivePageDeps, options: UiToggleOptions): ReactiveVNode {
  return deps.h(
    'div',
    { className: 'toggle-row' },
    deps.h(
      'label',
      { className: 'toggle' },
      deps.h(
        'input',
        Object.assign(
          {
            id: options.id,
            type: 'checkbox',
            checked: !!options.checked,
          },
          options.attributes ?? {},
        ),
      ),
      deps.h('span', { className: 'slider' }),
    ),
    deps.h(
      'div',
      null,
      deps.h('label', { className: 'toggle-label', for: options.id }, options.label),
      options.hint ? deps.h('div', { className: 'hint' }, options.hint) : null,
    ),
  );
}

export function renderUiActionBar(deps: ReactivePageDeps, children: ReactiveChild[]): ReactiveVNode {
  return deps.h('div', { className: 'action-bar' }, children);
}

export function renderUiFilterBar(deps: ReactivePageDeps, children: ReactiveChild[]): ReactiveVNode {
  return deps.h(
    'div',
    {
      style: {
        display: 'flex',
        gap: '12px',
        flexWrap: 'wrap',
        padding: '12px 0',
        alignItems: 'center',
      },
    },
    children,
  );
}

export function renderUiModalFrame(
  deps: ReactivePageDeps,
  title: string,
  body: ReactiveChild,
  footer?: ReactiveChild,
): ReactiveVNode {
  return deps.h(
    'div',
    {
      style: {
        position: 'relative',
        border: '1px solid var(--border)',
        borderRadius: '12px',
        background: 'var(--surface)',
        boxShadow: '0 12px 32px rgba(15, 23, 42, 0.12)',
      },
    },
    deps.h(
      'div',
      {
        style: {
          padding: '16px 18px',
          borderBottom: '1px solid var(--border-light)',
          fontWeight: '600',
        },
      },
      title,
    ),
    deps.h('div', { style: { padding: '18px' } }, body),
    footer
      ? deps.h(
        'div',
        {
          style: {
            padding: '0 18px 18px',
            borderTop: '1px solid var(--border-light)',
          },
        },
        footer,
      )
      : null,
  );
}

export function getOperatorUiComponentLibraryScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Component Library ── */
const renderUiNotice=${renderUiNotice.toString()};
const renderUiFeatureCard=${renderUiFeatureCard.toString()};
const renderUiTableCard=${renderUiTableCard.toString()};
const renderUiBadgeList=${renderUiBadgeList.toString()};
const renderUiRoutingTags=${renderUiRoutingTags.toString()};
const renderUiReuseTags=${renderUiReuseTags.toString()};
const renderUiSecretPostureBadge=${renderUiSecretPostureBadge.toString()};
const renderUiSecretPostureCell=${renderUiSecretPostureCell.toString()};
const renderUiSecretPostureBody=${renderUiSecretPostureBody.toString()};
const renderUiSecretSummarySection=${renderUiSecretSummarySection.toString()};
const renderUiField=${renderUiField.toString()};
const renderUiInput=${renderUiInput.toString()};
const renderUiTextarea=${renderUiTextarea.toString()};
const renderUiSelect=${renderUiSelect.toString()};
const renderUiToggle=${renderUiToggle.toString()};
const renderUiActionBar=${renderUiActionBar.toString()};
const renderUiFilterBar=${renderUiFilterBar.toString()};
const renderUiModalFrame=${renderUiModalFrame.toString()};`);
}
