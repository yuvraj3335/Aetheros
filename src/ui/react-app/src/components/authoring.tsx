import type { ReactNode } from 'react';
import { cn } from '../lib/format.js';
import {
  BODY_TEXT_CLASS,
  BUTTON_ROW_CLASS,
  EYEBROW_CLASS,
  LABEL_TEXT_CLASS,
  MUTED_COPY_CLASS,
  SECTION_TITLE_CLASS,
} from '../lib/ui-classnames.js';
import { DisclosureSection, KeyValueList } from './ui.js';

const WORKFLOW_SECTION_CLASS = 'grid gap-3 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0 min-[721px]:gap-4 min-[721px]:pt-4';
const WORKFLOW_FORM_GRID_CLASS = 'grid items-start gap-3 min-[721px]:gap-4 min-[960px]:grid-cols-2';
const WORKFLOW_STACK_CLASS = 'grid gap-3 min-[721px]:gap-4';
const GUIDE_CARD_CLASS =
  'grid gap-3 border-t border-[var(--border-subtle)] bg-transparent px-0 pt-3 shadow-none min-[721px]:gap-4 min-[721px]:pt-4';
const STAT_STRIP_CLASS = 'm-0 grid gap-3 [grid-template-columns:repeat(auto-fit,minmax(170px,1fr))] min-[721px]:gap-4';
const LEAD_BAND_CLASS =
  'grid items-start gap-4 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.92)_0%,hsl(214_32%_99%_/_0.7)_100%)] px-[var(--route-content-inline)] py-4 shadow-none ring-1 ring-[var(--border-subtle)]/60 min-[721px]:gap-5 min-[721px]:py-5 min-[960px]:grid-cols-[minmax(0,1.2fr)_minmax(16rem,0.8fr)]';

export function AuthoringSection({
  title,
  summary,
  children,
  layout = 'grid',
  className,
  collapsible = false,
  defaultOpen = false,
  open,
  onOpenChange,
  openLabel,
  closeLabel,
  meta,
}: {
  title: string;
  summary: string;
  children: ReactNode;
  layout?: 'grid' | 'stack';
  className?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
  openLabel?: string;
  closeLabel?: string;
  meta?: ReactNode;
}): JSX.Element {
  if (collapsible) {
    return (
      <DisclosureSection
        className={cn(WORKFLOW_SECTION_CLASS, className)}
        closeLabel={closeLabel}
        defaultOpen={defaultOpen}
        meta={meta}
        onOpenChange={onOpenChange}
        open={open}
        openLabel={openLabel}
        panelClassName={layout === 'grid' ? WORKFLOW_FORM_GRID_CLASS : WORKFLOW_STACK_CLASS}
        summary={summary}
        title={title}
      >
        {children}
      </DisclosureSection>
    );
  }

  return (
    <section className={cn(WORKFLOW_SECTION_CLASS, className)}>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h3 className={SECTION_TITLE_CLASS}>{title}</h3>
          <p className={MUTED_COPY_CLASS}>{summary}</p>
        </div>
      </div>
      <div className={layout === 'grid' ? WORKFLOW_FORM_GRID_CLASS : WORKFLOW_STACK_CLASS}>
        {children}
      </div>
    </section>
  );
}

export function AuthoringGuide({
  eyebrow,
  title,
  summary,
  facts,
  actions,
  children,
  className,
  collapsible = false,
  defaultOpen = false,
  open,
  onOpenChange,
  openLabel,
  closeLabel,
  meta,
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  facts?: Array<{ label: string; value: ReactNode }>;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (nextOpen: boolean) => void;
  openLabel?: string;
  closeLabel?: string;
  meta?: ReactNode;
}): JSX.Element {
  if (collapsible) {
    return (
      <div className={cn(GUIDE_CARD_CLASS, className)}>
        <DisclosureSection
          closeLabel={closeLabel}
          defaultOpen={defaultOpen}
          eyebrow={eyebrow}
          meta={meta}
          onOpenChange={onOpenChange}
          open={open}
          openLabel={openLabel}
          panelClassName={WORKFLOW_STACK_CLASS}
          summary={summary}
          title={title}
        >
          {facts?.length ? <KeyValueList entries={facts} /> : null}
          {children}
        </DisclosureSection>
        {actions ? <div className={cn(BUTTON_ROW_CLASS, 'pt-2')}>{actions}</div> : null}
      </div>
    );
  }

  return (
    <aside className={cn(GUIDE_CARD_CLASS, className)}>
      <div className="min-w-0">
        {eyebrow ? <p className={EYEBROW_CLASS}>{eyebrow}</p> : null}
        <h3 className={SECTION_TITLE_CLASS}>{title}</h3>
        <p className={MUTED_COPY_CLASS}>{summary}</p>
        {facts?.length ? <KeyValueList entries={facts} /> : null}
      </div>
      {children}
      {actions ? <div className={cn(BUTTON_ROW_CLASS, 'pt-2')}>{actions}</div> : null}
    </aside>
  );
}

export function AuthoringStatStrip({
  stats,
  className,
}: {
  stats: Array<{ label: string; value: ReactNode; detail?: ReactNode }>;
  className?: string;
}): JSX.Element {
  return (
    <dl className={cn(STAT_STRIP_CLASS, className)}>
      {stats.map((stat) => (
        <div key={stat.label} className="grid gap-2">
          <dt className={LABEL_TEXT_CLASS}>{stat.label}</dt>
          <dd className="m-0 text-[var(--type-role-counter)] font-[var(--weight-role-counter)] leading-[1.05] tracking-[-0.03em] text-[var(--text)]">
            {stat.value}
          </dd>
          {stat.detail ? <p className={BODY_TEXT_CLASS}>{stat.detail}</p> : null}
        </div>
      ))}
    </dl>
  );
}

export function AuthoringLeadBand({
  eyebrow,
  title,
  summary,
  stats,
  sideEyebrow,
  sideTitle,
  sideSummary,
  sideFacts,
  sideActions,
  className,
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  stats?: Array<{ label: string; value: ReactNode; detail?: ReactNode }>;
  sideEyebrow?: string;
  sideTitle?: string;
  sideSummary?: string;
  sideFacts?: Array<{ label: string; value: ReactNode }>;
  sideActions?: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <section className={cn(LEAD_BAND_CLASS, className)}>
      <div className="grid gap-4">
        <div className="min-w-0">
          {eyebrow ? <p className={EYEBROW_CLASS}>{eyebrow}</p> : null}
          <h2 className={SECTION_TITLE_CLASS}>{title}</h2>
          <p className={MUTED_COPY_CLASS}>{summary}</p>
        </div>
        {stats?.length ? (
          <AuthoringStatStrip className="[grid-template-columns:repeat(auto-fit,minmax(170px,1fr))]" stats={stats} />
        ) : null}
      </div>
      {(sideTitle || sideSummary || sideFacts?.length || sideActions) ? (
        <div className="grid min-w-0 gap-4 border-t border-[var(--border-subtle)] pt-4 min-[960px]:border-t-0 min-[960px]:border-l min-[960px]:pt-0 min-[960px]:pl-5">
          {sideEyebrow ? <p className={EYEBROW_CLASS}>{sideEyebrow}</p> : null}
          {sideTitle ? <h3 className={SECTION_TITLE_CLASS}>{sideTitle}</h3> : null}
          {sideSummary ? <p className={BODY_TEXT_CLASS}>{sideSummary}</p> : null}
          {sideFacts?.length ? <KeyValueList entries={sideFacts} /> : null}
          {sideActions ? <div className={cn(BUTTON_ROW_CLASS, 'pt-4')}>{sideActions}</div> : null}
        </div>
      ) : null}
    </section>
  );
}
