import { cloneElement, isValidElement, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { buildCapabilityLearnMoreTo, findCapabilityHelp } from '../lib/capability-help.js';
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
  return (
    <span className={cn('badge', `badge-${normalizedTone}`)}>
      <span className={cn('status-dot', `status-dot-${normalizedTone}`)} aria-hidden="true" />
      <span className="badge-text">{children}</span>
    </span>
  );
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
  helpId,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  description?: ReactNode;
  actions?: ReactNode;
  helpId?: string;
}): JSX.Element {
  return (
    <header className="page-header">
      <div className="page-header-main">
        {eyebrow ? (
          <div className="page-header-meta">
            <p className="eyebrow type-role-label">{eyebrow}</p>
          </div>
        ) : null}
        <div className="page-header-copy">
          <div className="page-header-heading">
            <h1 className="type-role-page-title">{title}</h1>
            {subtitle ? <p className="page-subtitle type-role-body">{subtitle}</p> : null}
          </div>
          {description ? <div className="page-description type-role-body">{description}</div> : null}
        </div>
      </div>
      <SectionSupport variant="page-header" helpId={helpId} actions={actions} />
    </header>
  );
}

export function Card({
  title,
  subtitle,
  actions,
  children,
  tone,
  helpId,
  className,
}: {
  title?: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  tone?: 'default' | 'warning' | 'error' | 'info';
  helpId?: string;
  className?: string;
}): JSX.Element {
  const hasHeader = Boolean(title || actions);

  return (
    <section className={cn('card', hasHeader && 'card-with-header', tone && tone !== 'default' && `card-${tone}`, className)}>
      {hasHeader ? (
        <header className="card-header">
          <div className="card-header-copy">
            {title ? <h2 className="type-role-section">{title}</h2> : null}
            {subtitle ? <p className="table-subtle type-role-meta">{subtitle}</p> : null}
          </div>
          <SectionSupport helpId={helpId} actions={actions} />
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
  className,
}: {
  label: string;
  value: ReactNode;
  detail?: ReactNode;
  tone?: 'default' | 'success' | 'warning' | 'error' | 'info';
  className?: string;
}): JSX.Element {
  return (
    <article className={cn('metric-card', className)}>
      <div className="metric-card-copy">
        <p className="metric-label type-role-label">{label}</p>
        <div className={cn('metric-value', 'type-role-counter', tone && tone !== 'default' && `metric-${tone}`)}>{value}</div>
      </div>
      {detail ? <p className="metric-detail type-role-body">{detail}</p> : null}
    </article>
  );
}

export function MetricGrid({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}): JSX.Element {
  return <div className={cn('metric-grid', className)}>{children}</div>;
}

export function EmptyState({
  title,
  message,
  description,
  tone = 'default',
  actions,
  className,
}: {
  title: string;
  message?: string;
  description?: string;
  tone?: 'default' | 'loading' | 'error';
  actions?: ReactNode;
  className?: string;
}): JSX.Element {
  const body = message ?? description ?? '';
  const statusLabel = tone === 'loading'
    ? 'Loading'
    : tone === 'error'
      ? 'Attention needed'
      : null;
  return (
    <div
      aria-live={tone === 'loading' ? 'polite' : undefined}
      className={cn('empty-state', tone !== 'default' && `empty-state-${tone}`, className)}
      role={tone === 'error' ? 'alert' : undefined}
    >
      {statusLabel ? (
        <div className={cn('empty-state-status', tone !== 'default' && `empty-state-status-${tone}`)}>
          {tone === 'loading' ? (
            <span className="empty-state-spinner" aria-hidden="true" />
          ) : (
            <span className="status-dot status-dot-error" aria-hidden="true" />
          )}
          <span>{statusLabel}</span>
        </div>
      ) : null}
      <div className="empty-state-copy">
        <h3 className="type-role-section">{title}</h3>
        <p className="type-role-body">{body}</p>
      </div>
      {actions ? <div className="empty-state-actions">{actions}</div> : null}
    </div>
  );
}

export function CodeBlock({
  value,
  language,
  className,
}: {
  value: string;
  language?: string;
  className?: string;
}): JSX.Element {
  return (
    <pre className={cn('code-block', 'type-role-code', className)} data-language={language}>
      <code>{value}</code>
    </pre>
  );
}

export function DataTable<Row>({
  columns,
  rows,
  emptyMessage,
  getRowKey,
  className,
}: {
  columns: Array<TableColumn<Row>>;
  rows: Row[];
  emptyMessage?: string;
  getRowKey?: (row: Row, index: number) => string;
  className?: string;
}): JSX.Element {
  if (rows.length === 0) {
    return <EmptyState title="No rows" message={emptyMessage ?? 'There is nothing to show here yet.'} />;
  }

  return (
    <div className={cn('table-wrap', className)}>
      <table className="data-table">
        <thead>
          <tr>
            {columns.map((column) => (
              <th key={column.key} className={column.className} scope="col">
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
  helpId,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  helpId?: string;
}): JSX.Element {
  const generatedId = useId();
  const hintId = useId();
  const control = withFieldMetadata(children, generatedId, hint ? hintId : undefined);
  const controlId = isValidElement(control) && 'id' in control.props
    ? control.props.id as string | undefined
    : undefined;

  return (
    <div className="field">
      <div className="field-label-row">
        {controlId ? (
          <label className="field-label type-role-label" htmlFor={controlId}>
            {label}
          </label>
        ) : (
          <span className="field-label type-role-label">{label}</span>
        )}
        {helpId ? <CapabilityHelpButton capabilityId={helpId} label={label} /> : null}
      </div>
      <div className="field-control">{control}</div>
      {hint ? <span id={hintId} className="field-hint type-role-body">{hint}</span> : null}
    </div>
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
  busy = false,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'danger' | 'ghost';
  busy?: boolean;
}): JSX.Element {
  const normalizedTone = tone === 'danger' ? 'error' : tone;
  const isDisabled = props.disabled || busy;
  return (
    <button
      {...props}
      aria-busy={busy || undefined}
      className={cn('button', normalizedTone !== 'default' && `button-${normalizedTone}`, className)}
      data-busy={busy ? 'true' : undefined}
      disabled={isDisabled}
      type={props.type ?? 'button'}
    >
      {busy ? <span className="button-spinner" aria-hidden="true" /> : null}
      <span className="button-label">{children}</span>
    </button>
  );
}

export function ButtonLink({
  children,
  tone = 'default',
  className,
  ...props
}: LinkProps & {
  tone?: 'default' | 'primary' | 'success' | 'warning' | 'error' | 'danger' | 'ghost';
}): JSX.Element {
  const normalizedTone = tone === 'danger' ? 'error' : tone;
  return (
    <Link
      {...props}
      className={cn('button-link', normalizedTone !== 'default' && `button-${normalizedTone}`, className)}
    >
      {children}
    </Link>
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

export function LearnMoreLink({
  capabilityId,
  className,
  children = 'Learn more',
}: {
  capabilityId?: string;
  className?: string;
  children?: ReactNode;
}): JSX.Element | null {
  if (!capabilityId) {
    return null;
  }

  return (
    <Link className={cn('learn-more-link', className)} to={buildCapabilityLearnMoreTo(capabilityId)}>
      {children}
    </Link>
  );
}

export function SectionGrid({ children }: { children: ReactNode }): JSX.Element {
  return <div className="section-grid">{children}</div>;
}

export function WorkflowHandoff({
  eyebrow,
  title,
  summary,
  detail,
  actions,
  className,
  titleLevel = 'h2',
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  summary: ReactNode;
  detail?: ReactNode;
  actions?: ReactNode;
  className?: string;
  titleLevel?: 'h2' | 'h3';
  children?: ReactNode;
}): JSX.Element {
  const TitleTag = titleLevel;

  return (
    <section className={cn('workflow-handoff', className)}>
      <div className="workflow-handoff-copy">
        {eyebrow ? <p className="eyebrow type-role-label">{eyebrow}</p> : null}
        <div className="workflow-handoff-heading">
          <TitleTag className="type-role-section">{title}</TitleTag>
          <p className="muted-copy type-role-body">{summary}</p>
        </div>
        {detail ? <div className="workflow-handoff-detail type-role-body">{detail}</div> : null}
      </div>
      {actions ? <div className="workflow-handoff-actions button-row">{actions}</div> : null}
      {children ? <div className="workflow-handoff-evidence">{children}</div> : null}
    </section>
  );
}

export function DisclosureSection({
  eyebrow,
  title,
  summary,
  meta,
  defaultOpen = false,
  open,
  onOpenChange,
  openLabel = 'Show details',
  closeLabel = 'Hide details',
  helpId,
  className,
  panelClassName,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  summary?: ReactNode;
  meta?: ReactNode;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
  openLabel?: string;
  closeLabel?: string;
  helpId?: string;
  className?: string;
  panelClassName?: string;
  children: ReactNode;
}): JSX.Element {
  const [internalOpen, setInternalOpen] = useState(defaultOpen);
  const panelId = useId();
  const controlled = typeof open === 'boolean';
  const expanded = controlled ? open : internalOpen;
  const toggleLabel = expanded ? closeLabel : openLabel;

  const toggle = () => {
    const nextOpen = !expanded;
    if (!controlled) {
      setInternalOpen(nextOpen);
    }
    onOpenChange?.(nextOpen);
  };

  return (
    <section className={cn('disclosure-section', expanded && 'disclosure-section-open', className)}>
      <div className="disclosure-header">
        <div className="disclosure-copy">
          {eyebrow ? <p className="eyebrow type-role-label">{eyebrow}</p> : null}
          <h3 className="type-role-section">{title}</h3>
          {summary ? <p className="muted-copy disclosure-summary type-role-body">{summary}</p> : null}
        </div>
        <div className="disclosure-header-side">
          {meta ? <div className="disclosure-meta type-role-meta">{meta}</div> : null}
          <div className="disclosure-header-actions">
            {helpId ? (
              <div className="section-support-links">
                <LearnMoreLink capabilityId={helpId} />
                <CapabilityHelpButton capabilityId={helpId} />
              </div>
            ) : null}
            <button
              aria-controls={panelId}
              aria-expanded={expanded}
              className={cn('disclosure-toggle', expanded && 'disclosure-toggle-open')}
              onClick={toggle}
              type="button"
            >
              <span className="disclosure-toggle-label">{toggleLabel}</span>
            </button>
          </div>
        </div>
      </div>
      {expanded ? (
        <div id={panelId} className={cn('disclosure-panel', panelClassName)}>
          {children}
        </div>
      ) : null}
    </section>
  );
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

function SectionSupport({
  helpId,
  actions,
  variant = 'default',
}: {
  helpId?: string;
  actions?: ReactNode;
  variant?: 'default' | 'page-header';
}): JSX.Element | null {
  if (!helpId && !actions) {
    return null;
  }

  return (
    <div className={cn(
      'section-support',
      variant === 'page-header' && 'section-support-page-header',
      actions && 'section-support-with-actions',
      helpId && 'section-support-with-links',
    )}
    >
      {actions ? <div className="section-support-actions">{actions}</div> : null}
      {helpId ? (
        <div className="section-support-links">
          <LearnMoreLink capabilityId={helpId} />
          <CapabilityHelpButton capabilityId={helpId} />
        </div>
      ) : null}
    </div>
  );
}

function CapabilityHelpButton({
  capabilityId,
  label,
}: {
  capabilityId: string;
  label?: string;
}): JSX.Element | null {
  const [open, setOpen] = useState(false);
  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const panelId = useId();
  const capabilitiesQuery = useCapabilitiesQuery();
  const descriptor = useMemo(
    () => findCapabilityHelp(capabilitiesQuery.data, capabilityId),
    [capabilitiesQuery.data, capabilityId],
  );

  if (!descriptor?.capability.help) {
    return null;
  }

  return (
    <div
      className="help-anchor"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) {
          return;
        }

        event.preventDefault();
        setOpen(false);
        buttonRef.current?.focus();
      }}
    >
      <button
        aria-controls={panelId}
        aria-expanded={open}
        aria-label={label ? `Help for ${label}` : `Help for ${descriptor.capability.name}`}
        className={cn('help-button', open && 'help-button-open')}
        ref={buttonRef}
        onClick={() => setOpen((current) => !current)}
        type="button"
      >
        i
      </button>
      {open ? (
        <div id={panelId} className="help-popover" role="note">
          <p className="help-popover-kicker">{descriptor.category.name}</p>
          <strong className="type-role-section">{descriptor.capability.name}</strong>
          <p className="help-popover-copy type-role-body">{descriptor.capability.summary}</p>
          <div className="help-popover-section">
            <span className="type-role-label">Why it matters</span>
            <p className="type-role-body">{descriptor.capability.help.whyItMatters}</p>
          </div>
          <div className="help-popover-section">
            <span className="type-role-label">Example</span>
            <p className="type-role-body">{descriptor.capability.help.example}</p>
          </div>
          {descriptor.capability.configHint ? (
            <p className="help-config-hint type-role-body">Config: {descriptor.capability.configHint}</p>
          ) : null}
          <LearnMoreLink capabilityId={capabilityId}>Learn more</LearnMoreLink>
        </div>
      ) : null}
    </div>
  );
}

function withFieldMetadata(
  children: ReactNode,
  generatedId: string,
  hintId?: string,
): ReactNode {
  if (!isValidElement(children)) {
    return children;
  }

  const childProps = children.props as {
    id?: string;
    'aria-describedby'?: string;
  };
  const describedBy = [childProps['aria-describedby'], hintId].filter(Boolean).join(' ') || undefined;

  return cloneElement(children, {
    id: childProps.id ?? generatedId,
    ...(describedBy ? { 'aria-describedby': describedBy } : {}),
  });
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
    <div className="toast-viewport" aria-atomic="true" aria-live="polite">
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
