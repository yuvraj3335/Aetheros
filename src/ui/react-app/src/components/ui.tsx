import { Children, cloneElement, isValidElement, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { buildCapabilityLearnMoreTo, findCapabilityHelp } from '../lib/capability-help.js';
import { cn, formatMs, formatNumber, formatPercent } from '../lib/format.js';
import { useOperatorUiState } from '../lib/ui-state.js';
import { Badge as ShadcnBadge } from './ui/badge.js';
import { Button as ShadcnButton } from './ui/button.js';
import {
  CardAction as ShadcnCardAction,
  Card as ShadcnCard,
  CardContent as ShadcnCardContent,
  CardHeader as ShadcnCardHeader,
} from './ui/card.js';
import { Input as ShadcnInput } from './ui/input.js';
import {
  Select as ShadcnSelect,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from './ui/select.js';
import {
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableHeader,
  TableRow,
} from './ui/table.js';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from './ui/tooltip.js';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from './ui/tabs.js';

export {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
};

export interface TableColumn<Row> {
  key: string;
  header?: string;
  label?: string;
  render(row: Row): ReactNode;
  className?: string;
}

type BadgeTone = 'muted' | 'success' | 'warning' | 'error' | 'info' | 'default' | 'danger';
type ButtonTone = 'default' | 'primary' | 'success' | 'warning' | 'error' | 'danger' | 'ghost';

type SelectOptionDescriptor = {
  disabled: boolean;
  label: ReactNode;
  value: string;
};

const EMPTY_SELECT_VALUE = '__plugcore_empty_select__';

function normalizeBadgeTone(tone: BadgeTone): Exclude<BadgeTone, 'default' | 'danger'> {
  if (tone === 'default') {
    return 'muted';
  }

  if (tone === 'danger') {
    return 'error';
  }

  return tone;
}

function mapBadgeToneToVariant(tone: Exclude<BadgeTone, 'default' | 'danger'>): 'default' | 'success' | 'warning' | 'error' | 'info' {
  return tone === 'muted' ? 'default' : tone;
}

function getBadgeDotClassName(tone: Exclude<BadgeTone, 'default' | 'danger'>): string {
  switch (tone) {
    case 'info':
      return 'shadow-[0_0_0_0.16rem_hsl(204_66%_47%_/_0.1)]';
    case 'success':
      return 'shadow-[0_0_0_0.16rem_hsl(155_57%_35%_/_0.12)]';
    case 'warning':
      return 'shadow-[0_0_0_0.16rem_hsl(34_82%_38%_/_0.12)]';
    case 'error':
      return 'shadow-[0_0_0_0.16rem_hsl(5_63%_46%_/_0.12)]';
    default:
      return 'shadow-[0_0_0_0.16rem_hsl(210_32%_96%)]';
  }
}

function normalizeButtonTone(tone: ButtonTone): Exclude<ButtonTone, 'danger'> {
  return tone === 'danger' ? 'error' : tone;
}

function mapButtonToneToVariant(tone: Exclude<ButtonTone, 'danger'>): 'default' | 'primary' | 'success' | 'warning' | 'error' | 'ghost' {
  return tone;
}

function encodeSelectValue(value: string): string {
  return value === '' ? EMPTY_SELECT_VALUE : value;
}

function decodeSelectValue(value: string): string {
  return value === EMPTY_SELECT_VALUE ? '' : value;
}

function extractSelectOptions(children: ReactNode): SelectOptionDescriptor[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement(child)) {
      return [];
    }

    if (child.type === 'option') {
      const props = child.props as {
        children?: ReactNode;
        disabled?: boolean;
        value?: string | number | readonly string[];
      };
      const value = Array.isArray(props.value)
        ? props.value.join(',')
        : props.value == null
          ? ''
          : String(props.value);

      return [{
        disabled: Boolean(props.disabled),
        label: props.children ?? value,
        value,
      }];
    }

    const props = child.props as { children?: ReactNode };
    return extractSelectOptions(props.children);
  });
}

export function Badge({
  children,
  tone = 'muted',
  className,
}: {
  children: ReactNode;
  tone?: BadgeTone;
  className?: string;
}): JSX.Element {
  const normalizedTone = normalizeBadgeTone(tone);
  return (
    <ShadcnBadge className={className} variant={mapBadgeToneToVariant(normalizedTone)}>
      <span
        aria-hidden="true"
        className={cn('inline-block size-[0.48rem] shrink-0 rounded-full bg-current', getBadgeDotClassName(normalizedTone))}
        data-slot="status-dot"
        data-tone={normalizedTone}
      />
      <span data-slot="badge-label">{children}</span>
    </ShadcnBadge>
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
  const toneClassName = tone === 'warning'
    ? 'border-t border-[var(--warning-border)] bg-[linear-gradient(180deg,var(--bg-panel)_0%,hsl(34_82%_38%_/_0.04)_100%)]'
    : tone === 'error'
      ? 'border-t border-[var(--error-border)] bg-[linear-gradient(180deg,var(--bg-panel)_0%,hsl(5_63%_46%_/_0.04)_100%)]'
      : tone === 'info'
        ? 'border-t border-[var(--accent-border)] bg-[linear-gradient(180deg,var(--bg-panel)_0%,hsl(204_66%_47%_/_0.04)_100%)]'
        : undefined;

  return (
    <ShadcnCard
      asChild
      className={cn('card', hasHeader && 'card-with-header', toneClassName, className)}
    >
      <section>
        {hasHeader ? (
          <ShadcnCardHeader className="card-header">
            <div className="card-header-copy">
              {title ? <h2 className="type-role-section">{title}</h2> : null}
              {subtitle ? <p className="table-subtle type-role-meta">{subtitle}</p> : null}
            </div>
            {actions || helpId ? (
              <ShadcnCardAction>
                <SectionSupport helpId={helpId} actions={actions} />
              </ShadcnCardAction>
            ) : null}
          </ShadcnCardHeader>
        ) : null}
        <ShadcnCardContent className={cn('card-body', !hasHeader && 'pt-0')}>{children}</ShadcnCardContent>
      </section>
    </ShadcnCard>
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
    <TableContainer className={cn('table-wrap', className)}>
      <Table className="data-table">
        <TableHeader>
          <TableRow>
            {columns.map((column) => (
              <TableHead key={column.key} className={column.className} scope="col">
                {column.header ?? column.label ?? column.key}
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((row, rowIndex) => {
            const rowKey = getRowKey ? getRowKey(row, rowIndex) : rowIndex;

            return (
              <TableRow key={rowKey}>
                {columns.map((column) => (
                  <TableCell key={`${rowKey}-${column.key}`} className={column.className}>
                    {column.render(row)}
                  </TableCell>
                ))}
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </TableContainer>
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
  return <ShadcnInput {...props} />;
}

export function SelectInput({
  children,
  className,
  defaultValue,
  disabled,
  id,
  onChange,
  value,
  'aria-describedby': ariaDescribedBy,
  'aria-invalid': ariaInvalid,
  'aria-label': ariaLabel,
}: React.SelectHTMLAttributes<HTMLSelectElement>): JSX.Element {
  const options = useMemo(() => extractSelectOptions(children), [children]);
  const currentValue = value == null
    ? undefined
    : Array.isArray(value)
      ? value[0]
      : String(value);
  const fallbackValue = defaultValue == null
    ? undefined
    : Array.isArray(defaultValue)
      ? defaultValue[0]
      : String(defaultValue);
  const selectedValue = currentValue ?? fallbackValue;
  const internalValue = selectedValue == null ? undefined : encodeSelectValue(selectedValue);

  return (
    <ShadcnSelect
      defaultValue={currentValue == null ? internalValue : undefined}
      disabled={disabled}
      onValueChange={(nextValue) => {
        const resolvedValue = decodeSelectValue(nextValue);
        onChange?.({
          currentTarget: { value: resolvedValue },
          target: { value: resolvedValue },
        } as React.ChangeEvent<HTMLSelectElement>);
      }}
      value={currentValue == null ? undefined : internalValue}
    >
      <SelectTrigger
        aria-describedby={ariaDescribedBy}
        aria-invalid={ariaInvalid}
        aria-label={ariaLabel}
        className={className}
        id={id}
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((option) => (
          <SelectItem
            disabled={option.disabled}
            key={`${option.value || 'empty'}-${String(option.label)}`}
            value={encodeSelectValue(option.value)}
          >
            {option.label}
          </SelectItem>
        ))}
      </SelectContent>
    </ShadcnSelect>
  );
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
  tone?: ButtonTone;
  busy?: boolean;
}): JSX.Element {
  const normalizedTone = normalizeButtonTone(tone);
  const isDisabled = props.disabled || busy;
  return (
    <ShadcnButton
      {...props}
      aria-busy={busy || undefined}
      className={className}
      data-busy={busy ? 'true' : undefined}
      disabled={isDisabled}
      type={props.type ?? 'button'}
      variant={mapButtonToneToVariant(normalizedTone)}
    >
      {busy ? (
        <span
          aria-hidden="true"
          className="size-[0.9rem] shrink-0 rounded-full border-2 border-current border-r-transparent animate-spin"
          data-slot="button-spinner"
        />
      ) : null}
      <span data-slot="button-label">{children}</span>
    </ShadcnButton>
  );
}

export function ButtonLink({
  children,
  tone = 'default',
  className,
  ...props
}: LinkProps & {
  tone?: ButtonTone;
}): JSX.Element {
  const normalizedTone = normalizeButtonTone(tone);
  return (
    <ShadcnButton asChild className={className} variant={mapButtonToneToVariant(normalizedTone)}>
      <Link {...props}>{children}</Link>
    </ShadcnButton>
  );
}

export function ButtonAnchor({
  children,
  tone = 'default',
  className,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  tone?: ButtonTone;
}): JSX.Element {
  const normalizedTone = normalizeButtonTone(tone);

  return (
    <ShadcnButton asChild className={className} variant={mapButtonToneToVariant(normalizedTone)}>
      <a {...props}>{children}</a>
    </ShadcnButton>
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
      <TooltipProvider delayDuration={150}>
        <Tooltip>
          <TooltipTrigger asChild>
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
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {label ? `Help for ${label}` : `Help for ${descriptor.capability.name}`}
          </TooltipContent>
        </Tooltip>
      </TooltipProvider>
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
