import type { ReactNode } from 'react';
import { cn, formatMs, formatNumber, formatPercent } from '../lib/format.js';
import { useOperatorUiState } from '../lib/ui-state.js';

export interface TableColumn<Row> {
  key: string;
  header?: string;
  label?: string;
  render(row: Row): ReactNode;
  className?: string;
}

export function Badge({
  children,
  tone = 'muted',
}: {
  children: ReactNode;
  tone?: 'muted' | 'success' | 'warning' | 'error' | 'info' | 'default' | 'danger';
}): JSX.Element {
  const normalizedTone = tone === 'default' ? 'muted' : tone === 'danger' ? 'error' : tone;
  return <span className={cn('badge', `badge-${normalizedTone}`)}>{children}</span>;
}

export function HealthBadge({ health, value }: { health?: string | null; value?: string | null }): JSX.Element {
  const normalizedHealth = health ?? value;
  const tone = normalizedHealth === 'healthy'
    ? 'success'
    : normalizedHealth === 'retrying'
      ? 'warning'
      : normalizedHealth === 'degraded'
        ? 'error'
        : normalizedHealth === 'paused'
          ? 'info'
          : 'muted';
  return <Badge tone={tone}>{normalizedHealth ?? 'unknown'}</Badge>;
}

export function PressureBadge({ pressure }: { pressure?: string | null }): JSX.Element {
  const tone = pressure === 'nominal'
    ? 'success'
    : pressure === 'idle'
      ? 'muted'
      : pressure === 'elevated'
        ? 'warning'
        : pressure
          ? 'error'
          : 'muted';
  return <Badge tone={tone}>{pressure ?? 'unknown'}</Badge>;
}

export function ThresholdBadge({ status }: { status?: string | null }): JSX.Element {
  const tone = status === 'healthy'
    ? 'success'
    : status === 'warning'
      ? 'warning'
      : status === 'critical'
        ? 'error'
        : 'muted';
  return <Badge tone={tone}>{status ?? 'unknown'}</Badge>;
}

export function SpillBadge({ status }: { status?: string | null }): JSX.Element {
  const tone = status === 'healthy' || status === 'idle'
    ? 'success'
    : status === 'recovering'
      ? 'info'
      : status === 'warning' || status === 'backlogged'
        ? 'warning'
        : status === 'critical' || status === 'saturated'
          ? 'error'
          : 'muted';
  return <Badge tone={tone}>{status ?? 'unknown'}</Badge>;
}

export function PageHeader({
  eyebrow,
  title,
  subtitle,
  description,
  actions,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  description?: ReactNode;
  actions?: ReactNode;
}): JSX.Element {
  return (
    <div className="page-header">
      <div className="page-header-copy">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h1>{title}</h1>
        {subtitle ? <p className="page-subtitle">{subtitle}</p> : null}
        {description ? <div className="page-description">{description}</div> : null}
      </div>
      {actions ? <div className="page-header-actions">{actions}</div> : null}
    </div>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  tone,
}: {
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  tone?: 'default' | 'warning' | 'error' | 'info';
}): JSX.Element {
  return (
    <section className={cn('card', tone && tone !== 'default' && `card-${tone}`)}>
      {title || actions ? (
        <header className="card-header">
          <div>
            {title ? <h2>{title}</h2> : null}
            {subtitle ? <p className="table-subtle">{subtitle}</p> : null}
          </div>
          {actions ? <div className="card-header-actions">{actions}</div> : null}
        </header>
      ) : null}
      <div className="card-body">{children}</div>
    </section>
  );
}

export function MetricCard({
  label,
  value,
  detail,
  tone,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'error' | 'info';
}): JSX.Element {
  return (
    <article className="metric-card">
      <p className="metric-label">{label}</p>
      <div className={cn('metric-value', tone && tone !== 'default' && `metric-${tone}`)}>{value}</div>
      {detail ? <p className="metric-detail">{detail}</p> : null}
    </article>
  );
}

export function MetricGrid({ children }: { children: ReactNode }): JSX.Element {
  return <div className="metric-grid">{children}</div>;
}

export function EmptyState({
  title,
  message,
  description,
}: {
  title: string;
  message?: string;
  description?: string;
}): JSX.Element {
  const body = message ?? description ?? '';
  return (
    <div className="empty-state">
      <h3>{title}</h3>
      <p>{body}</p>
    </div>
  );
}

export function CodeBlock({
  value,
  language,
}: {
  value: string;
  language?: string;
}): JSX.Element {
  return (
    <pre className="code-block" data-language={language}>
      <code>{value}</code>
    </pre>
  );
}

export function DataTable<Row>({
  columns,
  rows,
  emptyMessage,
  getRowKey,
}: {
  columns: Array<TableColumn<Row>>;
  rows: Row[];
  emptyMessage?: string;
  getRowKey?: (row: Row, index: number) => string;
}): JSX.Element {
  if (rows.length === 0) {
    return <EmptyState title="No rows" message={emptyMessage ?? 'There is nothing to show here yet.'} />;
  }

  return (
    <div className="table-wrap">
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.className}>
                {column.header ?? column.label ?? column.key}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={getRowKey ? getRowKey(row, rowIndex) : rowIndex}>
              {columns.map((column) => (
                <td key={`${getRowKey ? getRowKey(row, rowIndex) : rowIndex}-${column.key}`} className={column.className}>
                  {column.render(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function KeyFacts({
  facts,
}: {
  facts: Array<{
    label: string;
    value: ReactNode;
    kind?: 'number' | 'percent' | 'duration';
  }>;
}): JSX.Element {
  return (
    <dl className="kv-list">
      {facts.map((fact) => (
        <div key={fact.label} className="kv-row">
          <dt>{fact.label}</dt>
          <dd>{formatKeyFactValue(fact.value, fact.kind)}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}): JSX.Element {
  return (
    <label className="field">
      <span className="field-label">{label}</span>
      {children}
      {hint ? <span className="field-hint">{hint}</span> : null}
    </label>
  );
}

export function TextInput(props: React.InputHTMLAttributes<HTMLInputElement>): JSX.Element {
  return <input {...props} className={cn('text-input', props.className)} />;
}

export function SelectInput(props: React.SelectHTMLAttributes<HTMLSelectElement>): JSX.Element {
  return <select {...props} className={cn('select-input', props.className)} />;
}

export function TextArea(props: React.TextareaHTMLAttributes<HTMLTextAreaElement>): JSX.Element {
  return <textarea {...props} className={cn('text-area', props.className)} />;
}

export function Button({
  children,
  tone = 'default',
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'danger' | 'ghost';
}): JSX.Element {
  const normalizedTone = tone === 'danger' ? 'error' : tone;
  return (
    <button
      {...props}
      className={cn('button', normalizedTone !== 'default' && `button-${normalizedTone}`, className)}
      type={props.type ?? 'button'}
    >
      {children}
    </button>
  );
}

export function Notice({
  tone = 'info',
  children,
}: {
  tone?: 'info' | 'warning' | 'danger';
  children: ReactNode;
}): JSX.Element {
  const normalizedTone = tone === 'danger' ? 'error' : tone;
  return <div className={cn('notice', `notice-${normalizedTone}`)}>{children}</div>;
}

export function SectionGrid({ children }: { children: ReactNode }): JSX.Element {
  return <div className="section-grid">{children}</div>;
}

export function KeyValueList({
  entries,
}: {
  entries: Array<{ label: string; value: ReactNode }>;
}): JSX.Element {
  return (
    <dl className="kv-list">
      {entries.map((entry) => (
        <div key={entry.label} className="kv-row">
          <dt>{entry.label}</dt>
          <dd>{entry.value}</dd>
        </div>
      ))}
    </dl>
  );
}

function formatKeyFactValue(
  value: ReactNode,
  kind: 'number' | 'percent' | 'duration' | undefined,
): ReactNode {
  if (typeof value !== 'number') {
    return value;
  }

  if (kind === 'percent') {
    return formatPercent(value);
  }
  if (kind === 'duration') {
    return formatMs(value);
  }
  if (kind === 'number') {
    return formatNumber(value);
  }

  return value;
}

export function ToastViewport(): JSX.Element {
  const { toasts, dismissToast } = useOperatorUiState();

  return (
    <div className="toast-viewport" aria-live="polite">
      {toasts.map((toast) => (
        <button
          key={toast.id}
          className={cn('toast', `toast-${toast.tone}`)}
          onClick={() => dismissToast(toast.id)}
          type="button"
        >
          {toast.message}
        </button>
      ))}
    </div>
  );
}
