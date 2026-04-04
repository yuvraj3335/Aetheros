import { Children, cloneElement, isValidElement, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link, type LinkProps } from 'react-router-dom';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { buildCapabilityLearnMoreTo, findCapabilityHelp } from '../lib/capability-help.js';
import { cn, formatMs, formatNumber, formatPercent } from '../lib/format.js';
import {
  BODY_SOFT_TEXT_CLASS,
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  COUNTER_TEXT_CLASS,
  EYEBROW_CLASS,
  ICON_BUTTON_FOCUS_CLASS,
  INLINE_META_CLASS,
  LABEL_SOFT_CLASS,
  LABEL_TEXT_CLASS,
  META_TEXT_CLASS,
  MONO_TEXT_CLASS,
  MUTED_COPY_CLASS,
  PAGE_TITLE_CLASS,
  SECTION_TITLE_CLASS,
  TABLE_SUBTLE_CLASS,
} from '../lib/ui-classnames.js';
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
const KEY_VALUE_LIST_CLASS = 'm-0 grid gap-4';
const KEY_VALUE_ROW_CLASS = 'grid gap-4 min-[720px]:grid-cols-[minmax(0,160px)_1fr]';
const KEY_VALUE_LABEL_CLASS = 'text-[var(--text-muted)] text-[var(--type-role-label)] font-[var(--weight-role-label)] uppercase tracking-[0.1em] leading-[1.45]';
const KEY_VALUE_VALUE_CLASS = 'm-0 text-[var(--text-soft)] leading-[1.5]';
const FIELD_CLASS = 'grid gap-2';
const FIELD_LABEL_ROW_CLASS = 'grid items-start gap-2 min-[520px]:grid-cols-[minmax(0,1fr)_auto]';
const FIELD_CONTROL_CLASS = 'block';
const FIELD_HINT_CLASS = 'max-w-[42rem] text-[var(--text-muted)] text-[var(--type-role-body)] leading-[1.55] [text-wrap:pretty]';
const NOTICE_BASE_CLASS =
  'rounded-[var(--radius-lg)] border px-4 py-4 text-[var(--text)] leading-[1.5] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.8)]';
const CODE_BLOCK_CLASS =
  'relative m-0 overflow-x-auto rounded-[var(--radius-lg)] border border-[var(--border)] bg-[linear-gradient(180deg,hsl(210_38%_99%)_0%,var(--surface-code)_100%)] p-4 text-[var(--text)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.72)] [-webkit-overflow-scrolling:touch] [scrollbar-width:thin]';
const TEXT_AREA_CLASS =
  'w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,hsl(210_34%_98%)_100%)] px-4 py-2 text-[var(--text-soft)] caret-[var(--accent)] shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.82)] transition-[background-color,border-color,color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-standard)] placeholder:text-[var(--text-placeholder)] hover:border-[var(--border-strong)] hover:bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,var(--surface-field-hover)_100%)] focus-visible:border-[var(--accent)] focus-visible:bg-[var(--bg-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none aria-invalid:border-[var(--error)] aria-invalid:ring-2 aria-invalid:ring-[var(--error-border)]';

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
    <header
      className="grid items-start gap-4 border-b border-[var(--border-subtle)] px-[var(--route-content-inline)] py-[0.5rem] min-[960px]:grid-cols-[minmax(0,1fr)_auto]"
      data-slot="page-header"
    >
      <div className="grid min-w-0 gap-2" data-slot="page-header-main">
        {eyebrow ? (
          <div className="flex items-center gap-2" data-slot="page-header-meta">
            <p className={EYEBROW_CLASS}>{eyebrow}</p>
          </div>
        ) : null}
        <div className="grid max-w-[48rem] gap-2" data-slot="page-header-copy">
          <div className="grid gap-2" data-slot="page-header-heading">
            <h1 className={PAGE_TITLE_CLASS}>{title}</h1>
            {subtitle ? (
              <p className={cn(BODY_SOFT_TEXT_CLASS, 'max-w-[44rem]')} data-slot="page-subtitle">
                {subtitle}
              </p>
            ) : null}
          </div>
          {description ? (
            <div
              className={cn(
                BODY_SOFT_TEXT_CLASS,
                'max-w-[46rem] [&>*]:m-0 [&_code]:text-[0.88em] [&_code]:[font-family:var(--font-family-mono)]',
              )}
              data-slot="page-description"
            >
              {description}
            </div>
          ) : null}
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
      className={cn(toneClassName, className)}
    >
      <section data-slot="surface-card">
        {hasHeader ? (
          <ShadcnCardHeader>
            <div className="grid min-w-0 gap-2" data-slot="card-header-copy">
              {title ? <h2 className={SECTION_TITLE_CLASS}>{title}</h2> : null}
              {subtitle ? <p className={cn(TABLE_SUBTLE_CLASS, META_TEXT_CLASS)}>{subtitle}</p> : null}
            </div>
            {actions || helpId ? (
              <ShadcnCardAction>
                <SectionSupport helpId={helpId} actions={actions} />
              </ShadcnCardAction>
            ) : null}
          </ShadcnCardHeader>
        ) : null}
        <ShadcnCardContent className={!hasHeader ? 'pt-0' : undefined}>{children}</ShadcnCardContent>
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
    <article className={cn('grid gap-2 px-4 py-2', className)} data-slot="metric-card">
      <div className="grid gap-2" data-slot="metric-card-copy">
        <p className={cn(LABEL_TEXT_CLASS, 'text-[var(--text-muted)] tracking-[0.08em]')} data-slot="metric-label">
          {label}
        </p>
        <div
          className={cn(
            COUNTER_TEXT_CLASS,
            tone === 'success' && 'text-[var(--success)]',
            tone === 'warning' && 'text-[var(--warning)]',
            tone === 'error' && 'text-[var(--error)]',
            tone === 'info' && 'text-[var(--accent-deep)]',
          )}
          data-slot="metric-value"
        >
          {value}
        </div>
      </div>
      {detail ? <p className={BODY_TEXT_CLASS} data-slot="metric-detail">{detail}</p> : null}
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
  return (
    <div className={cn('grid gap-4 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]', className)} data-slot="metric-grid">
      {children}
    </div>
  );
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
      className={cn('grid justify-items-start gap-2 bg-transparent py-2 shadow-none', className)}
      role={tone === 'error' ? 'alert' : undefined}
      data-slot="empty-state"
    >
      {statusLabel ? (
        <div
          className={cn(
            LABEL_TEXT_CLASS,
            'inline-flex min-h-4 items-center gap-2',
            tone === 'error' ? 'text-[var(--error)]' : 'text-[var(--text-muted)]',
          )}
          data-slot="empty-state-status"
        >
          {tone === 'loading' ? (
            <span
              className="size-[0.82rem] shrink-0 rounded-full border-2 border-current border-r-transparent animate-spin"
              aria-hidden="true"
              data-slot="empty-state-spinner"
            />
          ) : (
            <span
              className="inline-block size-[0.48rem] shrink-0 rounded-full bg-current shadow-[0_0_0_0.16rem_hsl(5_63%_46%_/_0.12)]"
              aria-hidden="true"
            />
          )}
          <span>{statusLabel}</span>
        </div>
      ) : null}
      <div className="grid max-w-[40rem] gap-2" data-slot="empty-state-copy">
        <h3 className={SECTION_TITLE_CLASS}>{title}</h3>
        <p className={BODY_TEXT_CLASS}>{body}</p>
      </div>
      {actions ? <div className={cn(BUTTON_ROW_CLASS, 'pt-2')} data-slot="empty-state-actions">{actions}</div> : null}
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
    <pre
      className={cn(
        CODE_BLOCK_CLASS,
        MONO_TEXT_CLASS,
        language && 'pt-8 before:absolute before:left-4 before:top-3 before:rounded-[var(--radius-pill)] before:bg-[hsl(210_34%_94%_/_0.88)] before:px-2 before:py-0 before:text-[var(--type-role-label)] before:font-[var(--weight-role-label)] before:uppercase before:tracking-[0.11em] before:text-[var(--text-soft)] before:content-[attr(data-language)]',
        className,
      )}
      data-language={language}
      data-slot="code-block"
    >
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
    <TableContainer className={className}>
      <Table>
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
    <dl className={KEY_VALUE_LIST_CLASS}>
      {facts.map((fact) => (
        <div key={fact.label} className={KEY_VALUE_ROW_CLASS}>
          <dt className={KEY_VALUE_LABEL_CLASS}>{fact.label}</dt>
          <dd className={KEY_VALUE_VALUE_CLASS}>{formatKeyFactValue(fact.value, fact.kind)}</dd>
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
    <div className={FIELD_CLASS}>
      <div className={FIELD_LABEL_ROW_CLASS}>
        {controlId ? (
          <label className={LABEL_TEXT_CLASS} htmlFor={controlId}>
            {label}
          </label>
        ) : (
          <span className={LABEL_TEXT_CLASS}>{label}</span>
        )}
        {helpId ? <CapabilityHelpButton capabilityId={helpId} label={label} /> : null}
      </div>
      <div className={FIELD_CONTROL_CLASS}>{control}</div>
      {hint ? <span id={hintId} className={FIELD_HINT_CLASS}>{hint}</span> : null}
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
  return (
    <textarea
      {...props}
      className={cn(TEXT_AREA_CLASS, 'min-h-32 resize-y', props.className)}
      data-slot="textarea"
    />
  );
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
  return (
    <div
      className={cn(
        NOTICE_BASE_CLASS,
        normalizedTone === 'info' && 'border-[var(--accent-border)] bg-[hsl(204_66%_47%_/_0.06)]',
        normalizedTone === 'warning' && 'border-[var(--warning-border)] bg-[var(--warning-soft)]',
        normalizedTone === 'error' && 'border-[var(--error-border)] bg-[var(--error-soft)]',
      )}
      data-slot="notice"
    >
      {children}
    </div>
  );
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
    <Link
      className={cn(
        'font-semibold text-[var(--accent-deep)] no-underline transition-colors hover:text-[var(--accent)] hover:underline',
        className,
      )}
      to={buildCapabilityLearnMoreTo(capabilityId)}
    >
      {children}
    </Link>
  );
}

export function SectionGrid({ children }: { children: ReactNode }): JSX.Element {
  return <div className="grid gap-4">{children}</div>;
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
    <section className={cn('grid gap-4', className)} data-slot="workflow-handoff">
      <div className="grid min-w-0 gap-2" data-slot="workflow-handoff-copy">
        {eyebrow ? <p className={EYEBROW_CLASS}>{eyebrow}</p> : null}
        <div className="grid gap-2" data-slot="workflow-handoff-heading">
          <TitleTag className={SECTION_TITLE_CLASS}>{title}</TitleTag>
          <p className={MUTED_COPY_CLASS}>{summary}</p>
        </div>
        {detail ? <div className={BODY_TEXT_CLASS} data-slot="workflow-handoff-detail">{detail}</div> : null}
      </div>
      {actions ? (
        <div className={cn(BUTTON_ROW_CLASS, 'items-start')} data-slot="workflow-handoff-actions">
          {actions}
        </div>
      ) : null}
      {children ? <div className="max-w-[44rem]" data-slot="workflow-handoff-evidence">{children}</div> : null}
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
    <section className={cn('grid min-w-0 gap-4', className)} data-slot="disclosure-section" data-state={expanded ? 'open' : 'closed'}>
      <div className="flex flex-wrap justify-between gap-2" data-slot="disclosure-header">
        <div className="grid min-w-0 gap-2" data-slot="disclosure-copy">
          {eyebrow ? <p className={EYEBROW_CLASS}>{eyebrow}</p> : null}
          <h3 className={SECTION_TITLE_CLASS}>{title}</h3>
          {summary ? <p className={MUTED_COPY_CLASS}>{summary}</p> : null}
        </div>
        <div className="ml-auto flex flex-wrap justify-end gap-2" data-slot="disclosure-header-side">
          {meta ? <div className={cn(INLINE_META_CLASS, 'text-[var(--text-muted)]')} data-slot="disclosure-meta">{meta}</div> : null}
          <div className="flex flex-wrap justify-end gap-2" data-slot="disclosure-header-actions">
            {helpId ? (
              <div className="flex flex-wrap items-center gap-2">
                <LearnMoreLink capabilityId={helpId} />
                <CapabilityHelpButton capabilityId={helpId} />
              </div>
            ) : null}
            <button
              aria-controls={panelId}
              aria-expanded={expanded}
              className={cn(
                LABEL_SOFT_CLASS,
                'inline-flex min-h-[2.1rem] items-center justify-center rounded-full border px-4 py-2 shadow-[inset_0_1px_0_hsl(0_0%_100%_/_0.82)] transition-[border-color,background-color,color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
                expanded
                  ? 'border-[var(--accent-border)] bg-[linear-gradient(180deg,hsl(204_66%_47%_/_0.1)_0%,hsl(204_66%_47%_/_0.05)_100%)] text-[var(--accent-deep)]'
                  : 'border-[var(--border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(210_30%_97%)_100%)] text-[var(--text-soft)] hover:border-[var(--border-strong)] hover:bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.98)_0%,var(--surface-hover)_100%)]',
                ICON_BUTTON_FOCUS_CLASS,
              )}
              onClick={toggle}
              type="button"
            >
              <span>{toggleLabel}</span>
            </button>
          </div>
        </div>
      </div>
      {expanded ? (
        <div id={panelId} className={cn('grid min-w-0 gap-4', panelClassName)} data-slot="disclosure-panel">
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
    <dl className={KEY_VALUE_LIST_CLASS}>
      {entries.map((entry) => (
        <div key={entry.label} className={KEY_VALUE_ROW_CLASS}>
          <dt className={KEY_VALUE_LABEL_CLASS}>{entry.label}</dt>
          <dd className={KEY_VALUE_VALUE_CLASS}>{entry.value}</dd>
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
    <div
      className={cn(
        'flex min-w-0 flex-wrap items-start justify-end gap-2',
        variant === 'page-header' && 'pt-2 min-[960px]:pt-0',
      )}
      data-slot="section-support"
    >
      {actions ? <div className={BUTTON_ROW_CLASS} data-slot="section-support-actions">{actions}</div> : null}
      {helpId ? (
        <div className="flex flex-wrap items-center gap-2" data-slot="section-support-links">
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
      className="relative"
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
              className={cn(
                LABEL_SOFT_CLASS,
                'inline-flex size-[1.55rem] items-center justify-center rounded-full border border-[var(--border-subtle)] bg-transparent text-[0.8rem] transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
                open
                  ? 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] text-[var(--accent-deep)]'
                  : 'text-[var(--text-muted)] hover:border-[var(--border)] hover:bg-[var(--bg-panel)] hover:text-[var(--text)]',
                ICON_BUTTON_FOCUS_CLASS,
              )}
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
        <div
          id={panelId}
          className="absolute right-0 top-[calc(100%+0.6rem)] z-20 grid w-[min(23rem,calc(100vw-3rem))] gap-2 rounded-[var(--radius-lg)] border border-[var(--border)] bg-[hsl(0_0%_100%_/_0.96)] p-4 shadow-[var(--shadow)] backdrop-blur-[18px]"
          role="note"
        >
          <p className={LABEL_TEXT_CLASS}>{descriptor.category.name}</p>
          <strong className={SECTION_TITLE_CLASS}>{descriptor.capability.name}</strong>
          <p className={BODY_TEXT_CLASS}>{descriptor.capability.summary}</p>
          <div className="grid gap-2">
            <span className={LABEL_TEXT_CLASS}>Why it matters</span>
            <p className={BODY_TEXT_CLASS}>{descriptor.capability.help.whyItMatters}</p>
          </div>
          <div className="grid gap-2">
            <span className={LABEL_TEXT_CLASS}>Example</span>
            <p className={BODY_TEXT_CLASS}>{descriptor.capability.help.example}</p>
          </div>
          {descriptor.capability.configHint ? (
            <p className={BODY_TEXT_CLASS}>Config: {descriptor.capability.configHint}</p>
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
    <div
      className="pointer-events-none fixed bottom-6 right-6 z-50 grid max-w-[min(22rem,calc(100vw-2rem))] justify-items-end gap-2"
      aria-atomic="true"
      aria-live="polite"
      data-slot="toast-viewport"
    >
      {toasts.map((toast) => (
        <button
          key={toast.id}
          className={cn(
            'pointer-events-auto w-full rounded-[var(--radius-lg)] border px-4 py-3 text-left text-sm font-medium shadow-[var(--shadow)] transition-[border-color,background-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:border-[var(--border-strong)]',
            toast.tone === 'info' && 'border-[var(--accent-border)] bg-[hsl(204_66%_47%_/_0.08)] text-[var(--accent-deep)]',
            toast.tone === 'success' && 'border-[var(--success-border)] bg-[hsl(155_57%_35%_/_0.1)] text-[var(--success)]',
            toast.tone === 'warning' && 'border-[var(--warning-border)] bg-[var(--warning-soft)] text-[var(--warning)]',
            toast.tone === 'error' && 'border-[var(--error-border)] bg-[var(--error-soft)] text-[var(--error)]',
          )}
          onClick={() => dismissToast(toast.id)}
          type="button"
        >
          {toast.message}
        </button>
      ))}
    </div>
  );
}
