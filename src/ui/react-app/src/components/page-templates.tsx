import type { ReactNode } from 'react';
import { cn } from '../lib/format.js';

interface TemplateBaseProps {
  header: ReactNode;
  notices?: ReactNode;
  className?: string;
}

interface SplitTemplateProps extends TemplateBaseProps {
  lead?: ReactNode;
  main: ReactNode;
  rail?: ReactNode;
  sections?: ReactNode;
  summary?: ReactNode;
  bodyClassName?: string;
  mainClassName?: string;
  railClassName?: string;
}

export function OverviewPageTemplate({
  header,
  notices,
  workspace,
  summary,
  className,
}: TemplateBaseProps & {
  workspace: ReactNode;
  summary?: ReactNode;
}): JSX.Element {
  return (
    <div
      className={cn('page-layout', 'page-template', 'page-template-overview', className)}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {workspace}
      {summary}
    </div>
  );
}

export function OperationsPageTemplate({
  header,
  notices,
  lead,
  workspace,
  summary,
  className,
}: TemplateBaseProps & {
  lead?: ReactNode;
  workspace: ReactNode;
  summary?: ReactNode;
}): JSX.Element {
  return (
    <div
      className={cn('page-stack', 'page-template', 'page-template-operations', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      {workspace}
      {summary}
    </div>
  );
}

export function DiscoveryPageTemplate({
  header,
  notices,
  lead,
  main,
  rail,
  summary,
  className,
  bodyClassName,
  mainClassName,
  railClassName,
}: SplitTemplateProps): JSX.Element {
  const bodyClasses = cn(
    'page-template-split',
    'page-template-discovery-body',
    !rail && 'page-template-split-no-rail',
    bodyClassName,
  );

  return (
    <div
      className={cn('page-layout', 'page-template', 'page-template-discovery', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses}>
        <div className={cn('page-template-main', mainClassName)}>{main}</div>
        {rail ? <aside className={cn('page-template-rail', railClassName)}>{rail}</aside> : null}
      </section>
      {summary}
    </div>
  );
}

export function AuthoringPageTemplate({
  header,
  notices,
  lead,
  main,
  rail,
  sections,
  summary,
  className,
  bodyClassName,
  mainClassName,
  railClassName,
}: SplitTemplateProps): JSX.Element {
  const bodyClasses = cn(
    'page-template-split',
    'page-template-authoring-body',
    !rail && 'page-template-split-no-rail',
    bodyClassName,
  );

  return (
    <div
      className={cn('page-layout', 'page-template', 'page-template-authoring', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-sections={sections ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses}>
        <div className={cn('page-template-main', mainClassName)}>{main}</div>
        {rail ? <aside className={cn('page-template-rail', railClassName)}>{rail}</aside> : null}
      </section>
      {sections}
      {summary}
    </div>
  );
}

export function ReviewPageTemplate({
  header,
  notices,
  lead,
  main,
  rail,
  sections,
  summary,
  className,
  bodyClassName,
  mainClassName,
  railClassName,
}: TemplateBaseProps & {
  lead?: ReactNode;
  main: ReactNode;
  rail?: ReactNode;
  sections?: ReactNode;
  summary?: ReactNode;
  bodyClassName?: string;
  mainClassName?: string;
  railClassName?: string;
}): JSX.Element {
  const bodyClasses = cn(
    'page-template-split',
    'page-template-review-body',
    !rail && 'page-template-split-no-rail',
    bodyClassName,
  );

  return (
    <div
      className={cn('page-layout', 'page-template', 'page-template-review', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-sections={sections ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses}>
        <div className={cn('page-template-main', mainClassName)}>{main}</div>
        {rail ? <aside className={cn('page-template-rail', railClassName)}>{rail}</aside> : null}
      </section>
      {sections}
      {summary}
    </div>
  );
}
