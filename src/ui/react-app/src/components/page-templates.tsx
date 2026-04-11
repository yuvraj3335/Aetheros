import type { JSX, ReactNode } from 'react';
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

const TEMPLATE_ROOT_CLASS = 'w-full min-w-0';
const PAGE_LAYOUT_CLASS = 'grid gap-6 min-[721px]:gap-8';
const PAGE_STACK_CLASS = 'grid gap-5 min-[721px]:gap-6';
const SPLIT_BODY_CLASS =
  'grid items-start gap-5 min-[721px]:gap-6 min-[721px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]';
const SPLIT_MAIN_CLASS = 'order-1 min-w-0 min-[721px]:order-none';
const SPLIT_RAIL_CLASS = cn(
  'order-2 grid min-w-0 content-start gap-3 self-start border-t border-[var(--border-subtle)] pt-4 min-[721px]:order-none min-[721px]:gap-4 min-[721px]:border-t-0 min-[721px]:border-l min-[721px]:pt-0 min-[721px]:pl-6',
  'min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.2rem)] min-[1101px]:max-w-[14rem]',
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
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, className)}
      data-has-summary={summary ? 'true' : 'false'}
      data-slot="page-template-overview"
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
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_STACK_CLASS, className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
      data-slot="page-template-operations"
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
    !rail && '!grid-cols-1',
    bodyClassName,
  );

  return (
    <div
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
      data-slot="page-template-discovery"
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses} data-slot="page-template-body">
        <div className={cn(SPLIT_MAIN_CLASS, mainClassName)} data-slot="page-template-main">{main}</div>
        {rail ? <aside className={cn(SPLIT_RAIL_CLASS, railClassName)} data-slot="page-template-rail">{rail}</aside> : null}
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
    !rail && '!grid-cols-1',
    bodyClassName,
  );

  return (
    <div
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, lead && '[&_[data-slot=page-subtitle]]:hidden', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-sections={sections ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
      data-slot="page-template-authoring"
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses} data-slot="page-template-body">
        <div className={cn(SPLIT_MAIN_CLASS, mainClassName)} data-slot="page-template-main">{main}</div>
        {rail ? <aside className={cn(SPLIT_RAIL_CLASS, railClassName)} data-slot="page-template-rail">{rail}</aside> : null}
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
    !rail && '!grid-cols-1',
    bodyClassName,
  );

  return (
    <div
      className={cn(TEMPLATE_ROOT_CLASS, PAGE_LAYOUT_CLASS, lead && '[&_[data-slot=page-subtitle]]:hidden', className)}
      data-has-lead={lead ? 'true' : 'false'}
      data-has-rail={rail ? 'true' : 'false'}
      data-has-sections={sections ? 'true' : 'false'}
      data-has-summary={summary ? 'true' : 'false'}
      data-slot="page-template-review"
    >
      {header}
      {notices}
      {lead}
      <section className={bodyClasses} data-slot="page-template-body">
        <div className={cn(SPLIT_MAIN_CLASS, mainClassName)} data-slot="page-template-main">{main}</div>
        {rail ? <aside className={cn(SPLIT_RAIL_CLASS, railClassName)} data-slot="page-template-rail">{rail}</aside> : null}
      </section>
      {sections}
      {summary}
    </div>
  );
}
