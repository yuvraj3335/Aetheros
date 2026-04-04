import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import { Button, ButtonLink, EmptyState, PageHeader } from '../components/ui.js';
import { cn } from '../lib/format.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';
import type { CapabilitiesResponse } from '../types/api.js';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { getOperatorRouteLabel } from '../navigation-model.js';
import {
  BUTTON_ROW_CLASS,
  DISCOVERY_INLINE_LIST_CLASS,
  DISCOVERY_INLINE_META_CLASS,
  DISCOVERY_INLINE_META_MONO_CLASS,
  FEATURE_LIST_CLASS,
  INLINE_CODE_CLASS,
  MUTED_COPY_CLASS,
  PAGE_SUBTITLE_CLASS,
  SECTION_TITLE_CLASS,
  STACK_CLASS,
  STACK_TIGHT_CLASS,
  SURFACE_LINK_CLASS,
  TEXT_LINK_CLASS,
} from '../lib/ui-classnames.js';

interface CategoryWorkflowHint {
  primaryPath: string;
  primaryLabel: string;
  summary: string;
}

const CATEGORY_WORKFLOW_HINTS: Record<string, CategoryWorkflowHint> = {
  'guided-workflows': {
    primaryPath: '/setup',
    primaryLabel: 'Open Setup',
    summary: 'Start here when you want the safest first-run path instead of editing raw config.',
  },
  logging: {
    primaryPath: '/channels',
    primaryLabel: `Open ${getOperatorRouteLabel('/channels')}`,
    summary: 'Use the channel surface to compare the default and audit logging posture before you fine-tune rules.',
  },
  'local-outputs': {
    primaryPath: '/setup',
    primaryLabel: 'Open Setup',
    summary: 'Local outputs keep the five-minute path fast by confirming first evidence before remote delivery.',
  },
  'remote-delivery': {
    primaryPath: '/outputs',
    primaryLabel: `Open ${getOperatorRouteLabel('/outputs')}`,
    summary: 'Destination authoring owns HTTP, OTLP, and sink-backed delivery edits after the catalog tells you what ships.',
  },
  partners: {
    primaryPath: '/recipes',
    primaryLabel: `Browse ${getOperatorRouteLabel('/recipes')}`,
    summary: 'Partner paths are easiest to compare through scenario-backed recipes before you commit to one workflow.',
  },
  routing: {
    primaryPath: '/configuration',
    primaryLabel: `Open ${getOperatorRouteLabel('/configuration')}`,
    summary: 'Rules, routing, and outcome-specific delivery all converge in the advanced config review surface.',
  },
  security: {
    primaryPath: '/configuration',
    primaryLabel: `Open ${getOperatorRouteLabel('/configuration')}`,
    summary: 'Privacy, auth, and transport controls live best in the review surface where operators can inspect the full policy.',
  },
  enrichment: {
    primaryPath: '/processing',
    primaryLabel: `Open ${getOperatorRouteLabel('/processing')}`,
    summary: 'Processing owns enrichment profiles, templates, and built-in processors once you are past the first-run draft.',
  },
  audit: {
    primaryPath: '/channels',
    primaryLabel: `Open ${getOperatorRouteLabel('/channels')}`,
    summary: 'The channel comparison surface is the fastest way to see how audit posture diverges from the default logging path.',
  },
  durability: {
    primaryPath: '/spillover',
    primaryLabel: `Open ${getOperatorRouteLabel('/spillover')}`,
    summary: 'Recovery queue tooling owns spillover, replay, purge, and runtime intervention during downstream outages.',
  },
  operations: {
    primaryPath: '/events',
    primaryLabel: `Open ${getOperatorRouteLabel('/events')}`,
    summary: 'Runtime verification starts with live traffic evidence, then expands into metrics, alerts, simulator, and config history.',
  },
};

const BODY_LAYOUT_CLASS =
  'grid items-start gap-6 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(var(--support-rail-min),var(--support-rail-max))]';
const WORKSPACE_CLASS = 'grid gap-8 px-[var(--route-content-inline)]';
const OVERVIEW_GRID_CLASS = 'grid items-start gap-6 border-b border-[var(--border-subtle)] pb-6 min-[960px]:grid-cols-[minmax(0,1.12fr)_minmax(18rem,0.88fr)]';
const OVERVIEW_METRICS_CLASS = 'grid gap-3 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(214_34%_99%_/_0.72)_100%)] px-4 py-4 shadow-none ring-1 ring-[var(--border-subtle)]/60';
const METRIC_PANEL_CLASS = 'grid gap-2 border-l border-[var(--border-subtle)] pl-4 first:border-l-0 first:pl-0';
const CATEGORY_GRID_CLASS = 'grid gap-4 min-[960px]:grid-cols-[repeat(auto-fit,minmax(240px,1fr))]';
const CATEGORY_CARD_CLASS = 'grid gap-4 rounded-[var(--radius-lg)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.94)_0%,hsl(214_34%_99%_/_0.72)_100%)] px-5 py-5 shadow-none ring-1 ring-[var(--border-subtle)]/60';
const CATALOG_STACK_CLASS = 'grid gap-8';
const CATEGORY_SECTION_CLASS =
  'grid items-start gap-6 border-t border-[var(--border-subtle)] pt-6 first:border-t-0 first:pt-0 min-[1101px]:grid-cols-[minmax(220px,0.34fr)_minmax(0,1fr)]';
const CAPABILITY_LIST_CLASS = 'grid gap-0';
const CAPABILITY_ROW_CLASS =
  'grid items-start gap-5 border-t border-[var(--border-subtle)] py-5 first:border-t-0 first:pt-2 last:pb-2 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(9rem,var(--alignment-meta-width))]';
const CAPABILITY_ROW_FOCUS_CLASS = 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)]';

function countCapabilities(
  categories: CapabilitiesResponse['categories'] | undefined,
): number {
  return categories?.reduce((total, category) => total + category.capabilities.length, 0) ?? 0;
}

function getCategoryWorkflowHint(categoryId: string): CategoryWorkflowHint {
  return CATEGORY_WORKFLOW_HINTS[categoryId] ?? {
    primaryPath: '/learn',
    primaryLabel: `Open ${getOperatorRouteLabel('/learn')}`,
    summary: 'Use the guides surface when a category does not have one obvious owner yet.',
  };
}

export function CapabilitiesPage(): JSX.Element {
  const capabilitiesQuery = useCapabilitiesQuery();
  const location = useLocation();
  const catalogUnavailable = capabilitiesQuery.failureCount > 0 && !capabilitiesQuery.data;
  const catalogLoading = !catalogUnavailable && capabilitiesQuery.isLoading && !capabilitiesQuery.data;
  const categories = capabilitiesQuery.data?.categories ?? [];
  const totalCapabilities = countCapabilities(categories);
  const densestCategory = categories.reduce<CapabilitiesResponse['categories'][number] | null>(
    (currentLargest, category) => {
      if (!currentLargest || category.capabilities.length > currentLargest.capabilities.length) {
        return category;
      }
      return currentLargest;
    },
    null,
  );

  useEffect(() => {
    if (!location.hash || !capabilitiesQuery.data) {
      return;
    }

    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [capabilitiesQuery.data, location.hash]);

  return (
    <DiscoveryPageTemplate
      className="grid gap-6"
      header={(
        <PageHeader
          eyebrow="Reference"
          title="Capabilities"
          subtitle="Start from the job you need, compare what ships in each product area, then jump into the workflow that owns it."
          helpId="guided-setup"
        />
      )}
      bodyClassName={BODY_LAYOUT_CLASS}
      main={!capabilitiesQuery.data ? (
        <EmptyState
          actions={catalogUnavailable ? <Button onClick={() => void capabilitiesQuery.refetch()}>Retry loading capabilities</Button> : undefined}
          title={catalogLoading ? 'Loading capability catalog.' : 'Capability catalog unavailable.'}
          message={catalogLoading
            ? 'Collecting the current workflow catalog and capability descriptions.'
            : 'PlugCore could not load the capability catalog. Check the admin API and retry.'}
          tone={catalogLoading ? 'loading' : 'error'}
        />
      ) : (
        <section className={WORKSPACE_CLASS}>
          <section className={STACK_CLASS}>
            <div className={OVERVIEW_GRID_CLASS}>
              <div className={STACK_CLASS}>
                <div className={STACK_TIGHT_CLASS}>
                  <p className={DISCOVERY_INLINE_META_CLASS}>Catalog at a glance</p>
                  <h2 className={SECTION_TITLE_CLASS}>Choose a product area first</h2>
                  <p className={PAGE_SUBTITLE_CLASS}>{capabilitiesQuery.data.product.tagline}</p>
                </div>
                <p className={MUTED_COPY_CLASS}>{capabilitiesQuery.data.product.description}</p>
              </div>
              <div className={STACK_CLASS}>
                <dl className={OVERVIEW_METRICS_CLASS}>
                  <div className={METRIC_PANEL_CLASS}>
                    <dt>Categories</dt>
                    <dd>{categories.length}</dd>
                    <p className={MUTED_COPY_CLASS}>Product areas with one owning workflow handoff each.</p>
                  </div>
                  <div className={METRIC_PANEL_CLASS}>
                    <dt>Capabilities</dt>
                    <dd>{totalCapabilities}</dd>
                    <p className={MUTED_COPY_CLASS}>Shipped summaries, examples, and config hints collected into one catalog.</p>
                  </div>
                  <div className={METRIC_PANEL_CLASS}>
                    <dt>Most dense area</dt>
                    <dd>{densestCategory?.name ?? 'Catalog'}</dd>
                    <p className={MUTED_COPY_CLASS}>
                      {densestCategory
                        ? `${densestCategory.capabilities.length} capabilities.`
                        : 'Use the category navigator to find the owning workflow.'}
                    </p>
                  </div>
                </dl>
              </div>
            </div>

            <section className={CATEGORY_GRID_CLASS} aria-label="Capability category navigator">
              {categories.map((category) => {
                const hint = getCategoryWorkflowHint(category.id);

                return (
                  <article key={category.id} className={CATEGORY_CARD_CLASS}>
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className={STACK_TIGHT_CLASS}>
                        <h3 className={SECTION_TITLE_CLASS}>{category.name}</h3>
                        <p className={MUTED_COPY_CLASS}>{category.description}</p>
                      </div>
                      <span className={DISCOVERY_INLINE_META_CLASS}>{category.capabilities.length} capabilities</span>
                    </div>
                    <div className={DISCOVERY_INLINE_LIST_CLASS}>
                      {category.capabilities.slice(0, 3).map((capability) => (
                        <span key={capability.id} className={DISCOVERY_INLINE_META_CLASS}>
                          {capability.name}
                        </span>
                      ))}
                    </div>
                    <p className={MUTED_COPY_CLASS}>{hint.summary}</p>
                    <div className={BUTTON_ROW_CLASS}>
                      <Link
                        className={SURFACE_LINK_CLASS}
                        to={{ pathname: '/capabilities', hash: `#${getCategoryAnchorId(category.id)}` }}
                      >
                        {`Jump to ${category.name}`}
                      </Link>
                      <ButtonLink tone="ghost" to={hint.primaryPath}>{hint.primaryLabel}</ButtonLink>
                    </div>
                  </article>
                );
              })}
            </section>
          </section>
          <section className={CATALOG_STACK_CLASS}>
            {categories.map((category) => {
              const hint = getCategoryWorkflowHint(category.id);

              return (
                <section
                  key={category.id}
                  className={CATEGORY_SECTION_CLASS}
                  id={getCategoryAnchorId(category.id)}
                >
                  <div className={STACK_CLASS}>
                    <div className={STACK_TIGHT_CLASS}>
                      <p className={DISCOVERY_INLINE_META_CLASS}>Product area</p>
                      <h2 className={SECTION_TITLE_CLASS}>{category.name}</h2>
                      <p className={MUTED_COPY_CLASS}>{category.description}</p>
                    </div>
                    <dl className={STACK_CLASS}>
                      <div className={METRIC_PANEL_CLASS}>
                        <dt>Capabilities</dt>
                        <dd>{category.capabilities.length}</dd>
                      </div>
                      <div className={METRIC_PANEL_CLASS}>
                        <dt>Best next route</dt>
                        <dd>{getOperatorRouteLabel(hint.primaryPath)}</dd>
                      </div>
                    </dl>
                    <p className={MUTED_COPY_CLASS}>{hint.summary}</p>
                    <div className={BUTTON_ROW_CLASS}>
                      <Link className={SURFACE_LINK_CLASS} to={hint.primaryPath}>
                        {hint.primaryLabel}
                      </Link>
                      <ButtonLink tone="ghost" to="/learn">{`Open ${getOperatorRouteLabel('/learn')}`}</ButtonLink>
                    </div>
                  </div>

                  <div className={CAPABILITY_LIST_CLASS}>
                    {category.capabilities.map((capability) => {
                      const detailPreview = capability.details.slice(0, 2);
                      const remainingDetails = capability.details.length - detailPreview.length;

                      return (
                        <article
                          key={capability.id}
                          className={cn(
                            CAPABILITY_ROW_CLASS,
                            location.hash === `#${getCapabilityAnchorId(capability.id)}` && CAPABILITY_ROW_FOCUS_CLASS,
                          )}
                          id={getCapabilityAnchorId(capability.id)}
                        >
                          <div className={STACK_TIGHT_CLASS}>
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className={STACK_TIGHT_CLASS}>
                                <strong>{capability.name}</strong>
                                <p className={MUTED_COPY_CLASS}>{capability.summary}</p>
                              </div>
                              {capability.configHint ? <code className={INLINE_CODE_CLASS}>{capability.configHint}</code> : null}
                            </div>

                            {capability.help ? (
                              <div className="grid gap-4 min-[960px]:grid-cols-2">
                                <div className={STACK_TIGHT_CLASS}>
                                  <span className={DISCOVERY_INLINE_META_CLASS}>Why it matters</span>
                                  <p className={MUTED_COPY_CLASS}>{capability.help.whyItMatters}</p>
                                </div>
                                <div className={STACK_TIGHT_CLASS}>
                                  <span className={DISCOVERY_INLINE_META_CLASS}>Example</span>
                                  <p className={MUTED_COPY_CLASS}>{capability.help.example}</p>
                                </div>
                              </div>
                            ) : null}

                            <ul className={FEATURE_LIST_CLASS}>
                              {detailPreview.map((detail) => (
                                <li key={detail}>{detail}</li>
                              ))}
                            </ul>
                            {remainingDetails > 0 ? (
                              <p className={DISCOVERY_INLINE_META_CLASS}>{`+${remainingDetails} more shipped details in ${category.name}`}</p>
                            ) : null}
                          </div>
                          <div className="grid min-w-0 content-start justify-items-start gap-2 min-[1101px]:border-l min-[1101px]:border-[var(--border-subtle)] min-[1101px]:pl-4">
                            <span className={DISCOVERY_INLINE_META_MONO_CLASS}>{capability.id}</span>
                            <span className={DISCOVERY_INLINE_META_CLASS}>{category.name}</span>
                            <Link className={SURFACE_LINK_CLASS} to={hint.primaryPath}>
                              {hint.primaryLabel}
                            </Link>
                            <Link className={TEXT_LINK_CLASS} to="/learn">
                              See guides
                            </Link>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </section>
        </section>
      )}
      rail={capabilitiesQuery.data ? (
        <AuthoringGuide
          className="border-t-0 pt-0"
          eyebrow="Reading guide"
          title="Use the catalog to leave the catalog"
          summary={`Start with the product-area navigator, skim the operator payoff and example in each row, then jump into ${getOperatorRouteLabel('/setup')}, ${getOperatorRouteLabel('/recipes')}, or ${getOperatorRouteLabel('/learn')} once you know which surface owns the work.`}
          collapsible
          defaultOpen={false}
          openLabel="Show workflow handoffs"
          closeLabel="Hide workflow handoffs"
          facts={[
            { label: 'Categories', value: categories.length },
            { label: 'Capabilities', value: totalCapabilities },
            { label: 'Densest area', value: densestCategory?.name ?? 'Catalog' },
          ]}
          actions={(
            <>
              <Link className={SURFACE_LINK_CLASS} to="/setup">{`Open ${getOperatorRouteLabel('/setup')}`}</Link>
              <ButtonLink tone="ghost" to="/recipes">{`Browse ${getOperatorRouteLabel('/recipes')}`}</ButtonLink>
              <ButtonLink tone="ghost" to="/learn">{`Open ${getOperatorRouteLabel('/learn')}`}</ButtonLink>
            </>
          )}
        />
      ) : undefined}
      summary={capabilitiesQuery.data ? (
        <AuthoringStatStrip
          className="grid gap-4 border-b border-[var(--border-subtle)] pb-4 [grid-template-columns:repeat(auto-fit,minmax(200px,1fr))]"
          stats={[
            {
              label: 'Catalog categories',
              value: categories.length,
              detail: 'Each area now starts with one summary, one owning route handoff, and one grouped run of capabilities instead of a flat documentation list.',
            },
            {
              label: 'Capability entries',
              value: totalCapabilities,
              detail: 'Each row keeps the shipped summary, operator payoff, example, and next action together so scanning does more work than reading.',
            },
            {
              label: 'Discovery path',
              value: 'Catalog -> Workflow',
              detail: `Move from the category navigator into ${getOperatorRouteLabel('/setup')}, ${getOperatorRouteLabel('/recipes')}, ${getOperatorRouteLabel('/learn')}, or the owning runtime surface once the capability is clear.`,
            },
          ]}
        />
      ) : undefined}
    />
  );
}
