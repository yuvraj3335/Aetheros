import {
  Children,
  cloneElement,
  isValidElement,
  useId,
  useMemo,
  useState,
  type JSX,
  type ReactElement,
  type ReactNode,
} from 'react';
import hljs from 'highlight.js/lib/core';
import bashLanguage from 'highlight.js/lib/languages/bash';
import httpLanguage from 'highlight.js/lib/languages/http';
import jsonLanguage from 'highlight.js/lib/languages/json';
import plaintextLanguage from 'highlight.js/lib/languages/plaintext';
import yamlLanguage from 'highlight.js/lib/languages/yaml';
import { Link, type LinkProps } from 'react-router-dom';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { buildCapabilityLearnMoreTo, findCapabilityHelp } from '../lib/capability-help.js';
import { cn, formatMs, formatNumber, formatPercent } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  COUNTER_TEXT_CLASS,
  EYEBROW_CLASS,
  ICON_BUTTON_FOCUS_CLASS,
  INLINE_META_CLASS,
  LABEL_TEXT_CLASS,
  MONO_TEXT_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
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
  Popover,
  PopoverContent,
  PopoverTrigger,
} from './ui/popover.js';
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
type ButtonTone = 'default' | 'outline' | 'primary' | 'success' | 'warning' | 'error' | 'danger' | 'ghost';
type ButtonSize = 'default' | 'xs' | 'sm' | 'lg' | 'icon' | 'icon-xs' | 'icon-sm' | 'icon-lg';

type SelectOptionDescriptor = {
  disabled: boolean;
  label: ReactNode;
  value: string;
};

type SupportedCodeLanguage = 'bash' | 'http' | 'json' | 'plaintext' | 'yaml';

const EMPTY_SELECT_VALUE = '__aetheros_empty_select__';
const KEY_VALUE_LIST_CLASS = 'm-0 grid gap-4';
const KEY_VALUE_ROW_CLASS = 'grid gap-4 min-[720px]:grid-cols-[minmax(0,160px)_1fr]';
const KEY_VALUE_LABEL_CLASS = 'text-[var(--text-muted)] text-[var(--type-role-label)] font-[var(--weight-role-label)] leading-[1.45] tracking-[0.01em]';
const KEY_VALUE_VALUE_CLASS = 'm-0 text-[var(--text-soft)] leading-[1.5]';
const FIELD_CLASS = 'flex items-start justify-between gap-6 py-3.5 first:pt-0 last:pb-0 min-[520px]:gap-10';
const FIELD_LABEL_COL_CLASS = 'flex min-w-0 flex-1 flex-col gap-0.5';
const FIELD_CONTROL_CLASS = 'w-[min(14rem,45%)] shrink-0';
const FIELD_HINT_CLASS = 'text-sm text-[var(--text-muted)] leading-snug [text-wrap:pretty]';
const FIELD_ERROR_CLASS = 'text-sm text-[var(--error)] leading-snug [text-wrap:pretty]';
const NOTICE_BASE_CLASS =
  'rounded-[var(--radius-md)] border-l-2 border-y-0 border-r-0 bg-transparent px-0 py-1 pl-4 text-[var(--text)] leading-[1.5] shadow-none';
const CODE_BLOCK_CLASS =
  'relative m-0 overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--surface-code)] p-4 text-[var(--text)] shadow-none [-webkit-overflow-scrolling:touch] [scrollbar-width:thin]';
const TEXT_AREA_CLASS =
  'w-full min-w-0 rounded-[var(--radius-sm)] border border-[var(--border)] bg-[var(--surface-field)] px-4 py-2 text-[var(--text-soft)] caret-[var(--accent)] shadow-none transition-[background-color,border-color,color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-standard)] placeholder:text-[var(--text-placeholder)] hover:border-[var(--border-strong)] hover:bg-[var(--surface-field-hover)] focus-visible:border-[var(--accent)] focus-visible:bg-[var(--bg-panel)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-60 disabled:shadow-none aria-invalid:border-[var(--error)] aria-invalid:ring-2 aria-invalid:ring-[var(--error-border)]';

let highlightLanguagesRegistered = false;

type FieldControlProps = {
  id?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean | 'true' | 'false';
};

function ensureHighlightLanguagesRegistered(): void {
  if (highlightLanguagesRegistered) {
    return;
  }

  hljs.registerLanguage('bash', bashLanguage);
  hljs.registerLanguage('http', httpLanguage);
  hljs.registerLanguage('json', jsonLanguage);
  hljs.registerLanguage('plaintext', plaintextLanguage);
  hljs.registerLanguage('yaml', yamlLanguage);
  hljs.registerLanguage('yml', yamlLanguage);
  highlightLanguagesRegistered = true;
}

function normalizeCodeLanguage(language?: string | null): SupportedCodeLanguage | undefined {
  const normalized = language?.trim().toLowerCase();
  switch (normalized) {
    case 'bash':
    case 'shell':
    case 'sh':
      return 'bash';
    case 'http':
      return 'http';
    case 'json':
      return 'json';
    case 'plain text':
    case 'plaintext':
    case 'text':
      return 'plaintext';
    case 'yaml':
    case 'yml':
      return 'yaml';
    default:
      return undefined;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function highlightCodeValue(
  value: string,
  language?: string | null,
): {
  highlighted: boolean;
  html: string;
  language?: SupportedCodeLanguage;
} {
  const normalizedLanguage = normalizeCodeLanguage(language);

  if (!normalizedLanguage || value.length === 0) {
    return {
      highlighted: false,
      html: escapeHtml(value),
      language: normalizedLanguage,
    };
  }

  ensureHighlightLanguagesRegistered();

  return {
    highlighted: true,
    html: hljs.highlight(value, {
      ignoreIllegals: true,
      language: normalizedLanguage,
    }).value,
    language: normalizedLanguage,
  };
}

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

function mapButtonToneToVariant(tone: ButtonTone): 'default' | 'outline' | 'primary' | 'success' | 'warning' | 'error' | 'destructive' | 'ghost' {
  return tone === 'danger' ? 'destructive' : tone;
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
  title,
  subtitle,
  description,
  actions,
  helpId,
}: {
  title: string;
  subtitle?: string;
  description?: ReactNode;
  actions?: ReactNode;
  helpId?: string;
}): JSX.Element {
  return (
    <header
      className="grid items-start gap-3 border-b border-[var(--border-subtle)] px-[var(--route-content-inline)] pb-4 min-[960px]:grid-cols-[minmax(0,1fr)_auto] min-[960px]:gap-4"
      data-slot="page-header"
    >
      <div className="grid min-w-0 gap-1.5" data-slot="page-header-main">
        <h1
          className="m-0 text-[1.3rem] font-semibold leading-[1.1] tracking-[-0.025em] text-[var(--text)]"
          data-slot="page-header-heading"
        >
          {title}
        </h1>
        {subtitle ? (
          <p className="m-0 text-[0.88rem] leading-[1.55] text-[var(--text-muted)]" data-slot="page-subtitle">{subtitle}</p>
        ) : null}
        {description ? <div className="mt-1" data-slot="page-description">{description}</div> : null}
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
    ? 'border-t-2 border-[var(--warning-border)]'
    : tone === 'error'
      ? 'border-t-2 border-[var(--error-border)]'
      : tone === 'info'
        ? 'border-t-2 border-[var(--accent-border)]'
        : undefined;

  return (
    <ShadcnCard
      asChild
      className={cn(toneClassName, className)}
    >
      <section data-slot="surface-card">
        {hasHeader ? (
          <ShadcnCardHeader>
            <div className="grid min-w-0 gap-1.5" data-slot="card-header-copy">
              {title ? <h2 className={SECTION_TITLE_CLASS}>{title}</h2> : null}
              {subtitle ? <p className="m-0 text-[0.85rem] leading-[1.55] text-[var(--text-muted)] font-normal [text-wrap:pretty]">{subtitle}</p> : null}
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
    <article className={cn('grid gap-2.5 border-t border-[var(--border-subtle)] px-0 pt-4 first:border-t-0 first:pt-0', className)} data-slot="metric-card">
      <div className="grid gap-1.5" data-slot="metric-card-copy">
        <p className={cn(LABEL_TEXT_CLASS, 'text-[var(--text-muted)] tracking-[0.07em] uppercase')} data-slot="metric-label">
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
      {detail ? <p className={cn(BODY_TEXT_CLASS, 'text-[0.82rem]')} data-slot="metric-detail">{detail}</p> : null}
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
    <div className={cn('grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]', className)} data-slot="metric-grid">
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
  const highlighted = useMemo(() => highlightCodeValue(value, language), [language, value]);

  return (
    <pre
      className={cn(
        CODE_BLOCK_CLASS,
        MONO_TEXT_CLASS,
        language && 'pt-8 before:absolute before:left-4 before:top-3 before:rounded-[var(--radius-xs)] before:border before:border-[var(--border-subtle)] before:bg-[var(--surface-muted)] before:px-2 before:py-0 before:text-[var(--type-role-label)] before:font-[var(--weight-role-label)] before:uppercase before:tracking-[0.11em] before:text-[var(--text-soft)] before:content-[attr(data-language)]',
        className,
      )}
      data-language={language}
      data-slot="code-block"
    >
      <code
        className={highlighted.highlighted ? 'hljs' : undefined}
        data-highlighted={highlighted.highlighted ? 'true' : 'false'}
        data-language={highlighted.language}
        dangerouslySetInnerHTML={{ __html: highlighted.html }}
      />
    </pre>
  );
}

export function ConfigViewer({
  title,
  meta,
  value,
  onDownload,
  error,
  empty,
  language,
}: {
  title: string;
  meta?: string;
  value?: string;
  onDownload?: () => void;
  error?: string;
  empty?: string;
  language?: string;
}): JSX.Element {
  const [copied, setCopied] = useState(false);
  const codeLanguage = useMemo(
    () => normalizeCodeLanguage(language) ?? normalizeCodeLanguage(meta),
    [language, meta],
  );
  const highlightedValue = useMemo(
    () => (value ? highlightCodeValue(value, codeLanguage) : null),
    [codeLanguage, value],
  );

  const handleCopy = () => {
    if (!value) return;
    void navigator.clipboard.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  };

  return (
    <div
      className="grid min-w-0 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)]"
      data-slot="config-viewer"
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] bg-[var(--surface-muted)] px-4 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="text-[0.8rem] font-[570] tracking-[-0.01em] text-[var(--text)]">{title}</span>
          {meta ? (
            <span className="rounded-[3px] border border-[var(--border-subtle)] bg-[var(--surface-code)] px-1.5 py-[0.15rem] text-[0.63rem] font-[600] uppercase tracking-[0.06em] text-[var(--text-muted)]">
              {meta}
            </span>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          {onDownload && value && !error ? (
            <button
              type="button"
              onClick={onDownload}
              className="rounded px-2.5 py-1 text-[0.75rem] font-[480] text-[var(--text-muted)] transition-colors hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
            >
              Download
            </button>
          ) : null}
          <button
            type="button"
            disabled={!value || !!error}
            onClick={handleCopy}
            className="rounded px-2.5 py-1 text-[0.75rem] font-[480] text-[var(--text-muted)] transition-colors disabled:pointer-events-none disabled:opacity-40 hover:bg-[var(--surface-hover)] hover:text-[var(--text)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      </div>
      {error ? (
        <div className="flex items-start gap-3 bg-[hsl(5_63%_46%_/_0.04)] px-4 py-3.5">
          <span className="mt-[0.35rem] inline-block size-[0.38rem] shrink-0 rounded-full bg-[var(--error)]" aria-hidden="true" />
          <p className="m-0 text-[0.82rem] leading-[1.5] text-[var(--error)]">{error}</p>
        </div>
      ) : value ? (
        <pre
          className="m-0 max-h-[32rem] overflow-auto bg-[var(--surface-code)] p-4 text-[0.78rem] leading-[1.65] text-[var(--text-soft)] [font-family:var(--font-family-mono)] [-webkit-overflow-scrolling:touch] [scrollbar-width:thin]"
          data-code-language={codeLanguage}
          data-slot="config-viewer-code"
        >
          <code
            className={highlightedValue?.highlighted ? 'hljs' : undefined}
            data-highlighted={highlightedValue?.highlighted ? 'true' : 'false'}
            data-language={highlightedValue?.language}
            dangerouslySetInnerHTML={{ __html: highlightedValue?.html ?? escapeHtml(value) }}
          />
        </pre>
      ) : (
        <div className="bg-[var(--surface-code)] px-4 py-8 text-center">
          <p className="m-0 text-[0.8rem] text-[var(--text-muted)]">
            {empty ?? 'Fill in the form to preview the generated config.'}
          </p>
        </div>
      )}
    </div>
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
  error,
  children,
  helpId,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
  helpId?: string;
}): JSX.Element {
  const generatedId = useId();
  const hintId = useId();
  const errorId = useId();
  const control = withFieldMetadata(
    children,
    generatedId,
    [
      hint ? hintId : undefined,
      error ? errorId : undefined,
    ],
    error != null,
  );
  const controlId = getFieldControlId(control);

  return (
    <div className={FIELD_CLASS}>
      <div className={FIELD_LABEL_COL_CLASS}>
        <div className="flex items-center gap-1.5">
          {controlId ? (
            <label className="text-sm font-medium text-[var(--text)]" htmlFor={controlId}>
              {label}
            </label>
          ) : (
            <span className="text-sm font-medium text-[var(--text)]">{label}</span>
          )}
          {helpId ? <CapabilityHelpButton capabilityId={helpId} label={label} /> : null}
        </div>
        {hint ? <span id={hintId} className={FIELD_HINT_CLASS}>{hint}</span> : null}
        {error ? <span id={errorId} className={FIELD_ERROR_CLASS}>{error}</span> : null}
      </div>
      <div className={FIELD_CONTROL_CLASS}>{control}</div>
    </div>
  );
}

// Stacked variant: label sits above the control, no horizontal split allocation.
// Use instead of Field when the control needs full width (textareas, code inputs).
export function StackedField({
  label,
  hint,
  error,
  children,
}: {
  label: string;
  hint?: string;
  error?: string;
  children: ReactNode;
}): JSX.Element {
  const generatedId = useId();
  const hintId = useId();
  const errorId = useId();
  const control = withFieldMetadata(
    children,
    generatedId,
    [
      hint ? hintId : undefined,
      error ? errorId : undefined,
    ],
    error != null,
  );
  const controlId = getFieldControlId(control);

  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-1.5">
        {controlId ? (
          <label className="text-[0.8rem] font-medium text-[var(--text-muted)]" htmlFor={controlId}>
            {label}
          </label>
        ) : (
          <span className="text-[0.8rem] font-medium text-[var(--text-muted)]">{label}</span>
        )}
      </div>
      {hint ? <span id={hintId} className={FIELD_HINT_CLASS}>{hint}</span> : null}
      {error ? <span id={errorId} className={FIELD_ERROR_CLASS}>{error}</span> : null}
      {control}
    </div>
  );
}

// Compact HTTP method chip + path. size="sm" for lists/triggers, size="md" for detail headers.
const METHOD_CHIP_CLASS =
  'shrink-0 font-mono text-[0.65rem] font-[600] uppercase tracking-[0.06em] text-[var(--text-muted)]';

export function MethodRoute({
  method,
  path,
  size = 'md',
}: {
  method: string;
  path: string;
  size?: 'sm' | 'md';
}): JSX.Element {
  return (
    <span className={cn('flex items-baseline', size === 'sm' ? 'gap-1.5' : 'gap-2')}>
      <span className={METHOD_CHIP_CLASS}>{method}</span>
      <code
        className={cn(
          'font-mono text-[var(--text)]',
          size === 'sm' ? 'text-[0.78rem]' : 'text-[0.85rem]',
        )}
      >
        {path}
      </code>
    </span>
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
      <SelectContent position="popper">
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
  size,
  busy = false,
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  tone?: ButtonTone;
  size?: ButtonSize;
  busy?: boolean;
}): JSX.Element {
  const isDisabled = props.disabled || busy;
  return (
    <ShadcnButton
      {...props}
      aria-busy={busy || undefined}
      className={className}
      data-busy={busy ? 'true' : undefined}
      disabled={isDisabled}
      size={size}
      type={props.type ?? 'button'}
      variant={mapButtonToneToVariant(tone)}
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
  size,
  className,
  ...props
}: LinkProps & {
  tone?: ButtonTone;
  size?: ButtonSize;
}): JSX.Element {
  return (
    <ShadcnButton asChild className={className} variant={mapButtonToneToVariant(tone)} size={size}>
      <Link {...props}>{children}</Link>
    </ShadcnButton>
  );
}

export function ButtonAnchor({
  children,
  tone = 'default',
  size,
  className,
  ...props
}: React.AnchorHTMLAttributes<HTMLAnchorElement> & {
  tone?: ButtonTone;
  size?: ButtonSize;
}): JSX.Element {
  return (
    <ShadcnButton asChild className={className} variant={mapButtonToneToVariant(tone)} size={size}>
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
        normalizedTone === 'info' && 'border-[var(--accent-border)] text-[var(--text-soft)]',
        normalizedTone === 'warning' && 'border-[var(--warning-border)] text-[var(--text-soft)]',
        normalizedTone === 'error' && 'border-[var(--error-border)] text-[var(--text-soft)]',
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
        <div className="grid min-w-0 gap-0.5" data-slot="disclosure-copy">
          {eyebrow ? <p className={EYEBROW_CLASS}>{eyebrow}</p> : null}
          <h3 className="m-0 text-sm font-[490] text-[var(--text)]">{title}</h3>
          {summary ? <p className="m-0 text-sm text-[var(--text-muted)] leading-relaxed">{summary}</p> : null}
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
                'text-sm text-[var(--text-muted)] hover:text-[var(--text-soft)] bg-transparent border-0 cursor-pointer transition-colors duration-[var(--motion-fast)] outline-none',
                expanded ? 'text-[var(--text-soft)]' : '',
                ICON_BUTTON_FOCUS_CLASS,
              )}
              onClick={toggle}
              type="button"
            >
              {toggleLabel}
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
        'flex min-w-0 flex-wrap items-start gap-1.5 min-[960px]:justify-end min-[960px]:gap-2',
        variant === 'page-header' && 'justify-start pt-1 min-[960px]:pt-0',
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
  const capabilitiesQuery = useCapabilitiesQuery();
  const descriptor = useMemo(
    () => findCapabilityHelp(capabilitiesQuery.data, capabilityId),
    [capabilitiesQuery.data, capabilityId],
  );

  if (!descriptor?.capability.help) {
    return null;
  }

  return (
    <TooltipProvider delayDuration={250}>
      <Popover open={open} onOpenChange={setOpen}>
        <Tooltip open={open ? false : undefined}>
          <TooltipTrigger asChild>
            <PopoverTrigger
              aria-label={`More info: ${label ?? descriptor.capability.name}`}
              className={cn(
                'inline-flex size-4 items-center justify-center rounded-full bg-transparent border-0 cursor-pointer transition-colors duration-[var(--motion-fast)]',
                open
                  ? 'text-[var(--accent-deep)]'
                  : 'text-[var(--text-placeholder)] hover:text-[var(--text-muted)]',
                ICON_BUTTON_FOCUS_CLASS,
              )}
              type="button"
            >
              <svg width="14" height="14" viewBox="0 0 14 14" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="6.5" stroke="currentColor" strokeOpacity="0.5"/><text x="7" y="10.5" textAnchor="middle" fontSize="7.5" fill="currentColor" fontFamily="inherit" fontWeight="500">i</text></svg>
            </PopoverTrigger>
          </TooltipTrigger>
          <TooltipContent side="bottom">
            {label ?? descriptor.capability.name}
          </TooltipContent>
        </Tooltip>
        <PopoverContent>
          <div className="max-h-[min(28rem,80vh)] overflow-y-auto [scrollbar-width:thin]">
            <div className="grid gap-1 px-3.5 pt-3.5 pb-3">
              <p className="m-0 text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-placeholder)]">
                {descriptor.category.name}
              </p>
              <h3 className="m-0 text-[0.88rem] font-semibold leading-[1.22] tracking-[-0.018em] text-[var(--text)]">
                {descriptor.capability.name}
              </h3>
              <p className="m-0 mt-0.5 text-[0.8rem] leading-[1.55] text-[var(--text-muted)]">
                {descriptor.capability.summary}
              </p>
            </div>
            <div className="grid gap-1 border-t border-[var(--border-subtle)] px-3.5 py-3">
              <span className="text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-placeholder)]">
                Why it matters
              </span>
              <p className="m-0 text-[0.8rem] leading-[1.55] text-[var(--text-muted)]">
                {descriptor.capability.help.whyItMatters}
              </p>
            </div>
            <div className="grid gap-1 border-t border-[var(--border-subtle)] px-3.5 py-3">
              <span className="text-[0.67rem] font-semibold uppercase tracking-[0.09em] text-[var(--text-placeholder)]">
                Example
              </span>
              <p className="m-0 text-[0.8rem] leading-[1.55] text-[var(--text-muted)]">
                {descriptor.capability.help.example}
              </p>
            </div>
            {descriptor.capability.configHint ? (
              <div className="border-t border-[var(--border-subtle)] px-3.5 py-2.5">
                <p className="m-0 text-[0.75rem] leading-[1.5] text-[var(--text-muted)] [font-family:var(--font-family-mono)]">
                  {descriptor.capability.configHint}
                </p>
              </div>
            ) : null}
            <div className="border-t border-[var(--border-subtle)] px-3.5 py-2.5">
              <LearnMoreLink capabilityId={capabilityId}>Learn more</LearnMoreLink>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </TooltipProvider>
  );
}

function withFieldMetadata(
  children: ReactNode,
  generatedId: string,
  describedByIds: Array<string | undefined>,
  invalid = false,
): ReactNode {
  const control = asFieldControlElement(children);

  if (control == null) {
    return children;
  }

  const childProps = control.props;
  const describedBy = [childProps['aria-describedby'], ...describedByIds].filter(Boolean).join(' ') || undefined;
  const ariaInvalid = invalid || childProps['aria-invalid'] === true || childProps['aria-invalid'] === 'true';

  return cloneElement(control, {
    id: childProps.id ?? generatedId,
    ...(describedBy ? { 'aria-describedby': describedBy } : {}),
    ...(ariaInvalid ? { 'aria-invalid': true } : {}),
  });
}

function asFieldControlElement(node: ReactNode): ReactElement<FieldControlProps> | null {
  return isValidElement<FieldControlProps>(node) ? node : null;
}

function getFieldControlId(node: ReactNode): string | undefined {
  const control = asFieldControlElement(node);
  return typeof control?.props.id === 'string' ? control.props.id : undefined;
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
