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

const TEMPLATE_ROOT_CLASS = 'page-template w-full min-w-0';
const PAGE_LAYOUT_CLASS = 'page-layout grid gap-6';
const PAGE_STACK_CLASS = 'page-stack grid gap-4';
const SPLIT_BODY_CLASS = 'page-template-split grid items-start gap-4';
const SPLIT_MAIN_CLASS = 'page-template-main order-2 min-w-0 min-[721px]:order-none';
const SPLIT_RAIL_CLASS = cn(
  'page-template-rail order-1 grid min-w-0 content-start gap-2 self-start pl-[var(--route-content-inline)] min-[721px]:order-none',
  'min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.2rem)] min-[1101px]:max-w-[13rem]',
);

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
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, 'page-template-overview', className)}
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
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_STACK_CLASS, 'page-template-operations', className)}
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
    SPLIT_BODY_CLASS,
    'page-template-discovery-body',
    !rail && 'page-template-split-no-rail !grid-cols-1',
    bodyClassName,
  );

  return (
    <div
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, 'page-template-discovery', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses}>
        <div className={cn(SPLIT_MAIN_CLASS, mainClassName)}>{main}</div>
        {rail ? <aside className={cn(SPLIT_RAIL_CLASS, railClassName)}>{rail}</aside> : null}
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
    SPLIT_BODY_CLASS,
    'page-template-authoring-body',
    !rail && 'page-template-split-no-rail !grid-cols-1',
    bodyClassName,
  );

  return (
    <div
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, 'page-template-authoring', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-sections={sections ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses}>
        <div className={cn(SPLIT_MAIN_CLASS, mainClassName)}>{main}</div>
        {rail ? <aside className={cn(SPLIT_RAIL_CLASS, railClassName)}>{rail}</aside> : null}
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
    SPLIT_BODY_CLASS,
    'page-template-review-body',
    !rail && 'page-template-split-no-rail !grid-cols-1',
    bodyClassName,
  );

  return (
    <div
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, 'page-template-review', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-sections={sections ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses}>
        <div className={cn(SPLIT_MAIN_CLASS, mainClassName)}>{main}</div>
        {rail ? <aside className={cn(SPLIT_RAIL_CLASS, railClassName)}>{rail}</aside> : null}
      </section>
      {sections}
      {summary}
    </div>
  );
}
