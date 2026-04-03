import type { ReactNode } from 'react';
import { cn } from '../lib/format.js';
import { KeyValueList } from './ui.js';

export function AuthoringSection({
  title,
  summary,
  children,
  layout = 'grid',
  className,
}: {
  title: string;
  summary: string;
  children: ReactNode;
  layout?: 'grid' | 'stack';
  className?: string;
}): JSX.Element {
  return (
    <section className={cn('workflow-section', className)}>
      <div className="workflow-section-header">
        <div className="workflow-section-copy">
          <h3>{title}</h3>
          <p className="muted-copy">{summary}</p>
        </div>
      </div>
      <div className={layout === 'grid' ? 'workflow-form-grid workflow-section-fields' : 'page-stack'}>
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
}: {
  eyebrow?: string;
  title: string;
  summary: string;
  facts?: Array<{ label: string; value: ReactNode }>;
  actions?: ReactNode;
  children?: ReactNode;
  className?: string;
}): JSX.Element {
  return (
    <aside className={cn('workflow-guide-card', 'authoring-guide-card', className)}>
      <div className="workflow-guide-copy">
        {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
        <h3>{title}</h3>
        <p className="muted-copy">{summary}</p>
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
          <dt>{stat.label}</dt>
          <dd>{stat.value}</dd>
          {stat.detail ? <p className="muted-copy">{stat.detail}</p> : null}
        </div>
      ))}
    </dl>
  );
}
