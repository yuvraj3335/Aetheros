import type { ReactNode } from 'react';
import { cn } from '../lib/format.js';
import { DisclosureSection, KeyValueList } from './ui.js';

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
        className={cn('workflow-section', className)}
        closeLabel={closeLabel}
        defaultOpen={defaultOpen}
        meta={meta}
        onOpenChange={onOpenChange}
        open={open}
        openLabel={openLabel}
        panelClassName={layout === 'grid' ? 'workflow-form-grid workflow-section-fields' : 'page-stack grid gap-4 workflow-section-fields'}
        summary={summary}
        title={title}
      >
        {children}
      </DisclosureSection>
    );
  }

  return (
    <section className={cn('workflow-section', className)}>
      <div className="workflow-section-header">
        <div className="workflow-section-copy">
          <h3 className="type-role-section">{title}</h3>
          <p className="muted-copy type-role-body">{summary}</p>
        </div>
      </div>
      <div className={layout === 'grid' ? 'workflow-form-grid workflow-section-fields' : 'page-stack grid gap-4'}>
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
      <div className={cn('workflow-guide-card', 'authoring-guide-card', className)}>
        <DisclosureSection
          closeLabel={closeLabel}
          defaultOpen={defaultOpen}
          eyebrow={eyebrow}
          meta={meta}
          onOpenChange={onOpenChange}
          open={open}
          openLabel={openLabel}
          panelClassName="page-stack grid gap-4 authoring-guide-panel"
          summary={summary}
          title={title}
        >
          {facts?.length ? <KeyValueList entries={facts} /> : null}
          {children}
        </DisclosureSection>
        {actions ? <div className="button-row workflow-action-row">{actions}</div> : null}
      </div>
    );
  }

  return (
    <aside className={cn('workflow-guide-card', 'authoring-guide-card', className)}>
      <div className="workflow-guide-copy">
        {eyebrow ? <p className="eyebrow type-role-label">{eyebrow}</p> : null}
        <h3 className="type-role-section">{title}</h3>
        <p className="muted-copy type-role-body">{summary}</p>
        {facts?.length ? <KeyValueList entries={facts} /> : null}
      </div>
      {children}
      {actions ? <div className="button-row workflow-action-row">{actions}</div> : null}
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
    <dl className={cn('authoring-stat-strip', className)}>
      {stats.map((stat) => (
        <div key={stat.label} className="authoring-stat">
          <dt className="type-role-label">{stat.label}</dt>
          <dd className="type-role-counter">{stat.value}</dd>
          {stat.detail ? <p className="muted-copy type-role-body">{stat.detail}</p> : null}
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
    <section className={cn('authoring-focus-band', className)}>
      <div className="authoring-focus-band-main">
        <div className="authoring-focus-band-copy">
          {eyebrow ? <p className="eyebrow type-role-label">{eyebrow}</p> : null}
          <h2 className="type-role-section">{title}</h2>
          <p className="muted-copy type-role-body">{summary}</p>
        </div>
        {stats?.length ? <AuthoringStatStrip className="authoring-focus-stats" stats={stats} /> : null}
      </div>
      {(sideTitle || sideSummary || sideFacts?.length || sideActions) ? (
        <div className="authoring-focus-band-side">
          {sideEyebrow ? <p className="eyebrow type-role-label">{sideEyebrow}</p> : null}
          {sideTitle ? <h3 className="type-role-section">{sideTitle}</h3> : null}
          {sideSummary ? <p className="muted-copy type-role-body">{sideSummary}</p> : null}
          {sideFacts?.length ? <KeyValueList entries={sideFacts} /> : null}
          {sideActions ? <div className="button-row workflow-action-row">{sideActions}</div> : null}
        </div>
      ) : null}
    </section>
  );
}
