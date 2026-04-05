import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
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

const LEAD_CLASS =
  'hidden gap-6 border-y border-[var(--border-subtle)] px-[var(--route-content-inline)] py-6 min-[721px]:grid min-[1101px]:grid-cols-[minmax(0,1.08fr)_minmax(18rem,0.92fr)]';
const LEAD_FACT_LIST_CLASS =
  'grid gap-4 [grid-template-columns:repeat(2,minmax(0,1fr))] [&>*:last-child]:col-span-2 min-[721px]:grid-cols-3 min-[721px]:[&>*:last-child]:col-span-1 min-[1101px]:grid-cols-1 min-[1101px]:[&>*:last-child]:col-span-1';
const LEAD_FACT_CLASS = 'grid gap-1 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0';
const WORKSPACE_CLASS = 'grid gap-6 px-[var(--route-content-inline)] min-[1101px]:gap-8 min-[1101px]:grid-cols-[minmax(15rem,0.3fr)_minmax(0,1fr)]';
const CATEGORY_NAV_CLASS = 'grid gap-4 min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.25rem)]';
const CATEGORY_NAV_LIST_CLASS =
  'flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[1101px]:grid min-[1101px]:gap-2 min-[1101px]:overflow-visible min-[1101px]:pb-0';
const CATEGORY_NAV_ITEM_CLASS =
  'group min-w-[14rem] snap-start rounded-[var(--radius-lg)] border border-transparent bg-transparent px-4 py-4 text-left no-underline transition-[background-color,border-color,color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] min-[1101px]:min-w-0';
const CATEGORY_NAV_ITEM_ACTIVE_CLASS =
  'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)]';
const CATEGORY_WORKSPACE_CLASS = 'grid gap-5 min-[721px]:gap-6';
const CATEGORY_WORKSPACE_HEADER_CLASS =
  'grid gap-5 border-b border-[var(--border-subtle)] pb-5 min-[960px]:grid-cols-[minmax(0,1fr)_minmax(16rem,0.7fr)]';
const CATEGORY_META_GRID_CLASS =
  'grid gap-3 [grid-template-columns:repeat(2,minmax(0,1fr))] [&>*:last-child]:col-span-2 min-[721px]:grid-cols-3 min-[721px]:[&>*:last-child]:col-span-1 min-[960px]:grid-cols-1 min-[960px]:[&>*:last-child]:col-span-1';
const CATEGORY_META_CARD_CLASS = 'grid gap-1 border-t border-[var(--border-subtle)] pt-3 first:border-t-0 first:pt-0';
const CAPABILITY_LIST_CLASS = 'grid gap-0';
const CAPABILITY_ROW_CLASS =
  'grid items-start gap-5 border-t border-[var(--border-subtle)] py-5 first:border-t-0 first:pt-0 min-[1101px]:grid-cols-[minmax(0,1fr)_minmax(13rem,0.3fr)]';
const CAPABILITY_ROW_FOCUS_CLASS = 'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)]';
const CAPABILITY_FACT_GRID_CLASS = 'grid gap-4 min-[721px]:grid-cols-2';
const CAPABILITY_FACT_CLASS = 'grid gap-1';
const CAPABILITY_ACTIONS_CLASS =
  'grid content-start gap-3 min-[1101px]:justify-items-start min-[1101px]:border-l min-[1101px]:border-[var(--border-subtle)] min-[1101px]:pl-5';

function getCategoryFromHash(
  categories: CapabilitiesResponse['categories'],
  hash: string,
): {
  category: CapabilitiesResponse['categories'][number] | null;
  capabilityId: string | null;
} {
  const anchor = hash.startsWith('#') ? hash.slice(1) : hash;

  if (!anchor) {
    return {
      category: categories[0] ?? null,
      capabilityId: null,
    };
  }

  const matchedCategory = categories.find((category) => getCategoryAnchorId(category.id) === anchor);
  if (matchedCategory) {
    return {
      category: matchedCategory,
      capabilityId: null,
    };
  }

  for (const category of categories) {
    const matchedCapability = category.capabilities.find((capability) => getCapabilityAnchorId(capability.id) === anchor);
    if (matchedCapability) {
      return {
        category,
        capabilityId: matchedCapability.id,
      };
    }
  }

  return {
    category: categories[0] ?? null,
    capabilityId: null,
  };
}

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
  const selectedState = getCategoryFromHash(categories, location.hash);
  const selectedCategory = selectedState.category;
  const activeCapabilityId = selectedState.capabilityId;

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
      main={!capabilitiesQuery.data ? (
        <EmptyState
          actions={catalogUnavailable ? <Button onClick={() => void capabilitiesQuery.refetch()}>Retry loading capabilities</Button> : undefined}
          title={catalogLoading ? 'Loading capability catalog.' : 'Capability catalog unavailable.'}
          message={catalogLoading
            ? 'Collecting the current workflow catalog and capability descriptions.'
            : 'PlugCore could not load the capability catalog. Check the admin API and retry.'}
          tone={catalogLoading ? 'loading' : 'error'}
        />
      ) : !selectedCategory ? (
        <EmptyState
          title="Capability catalog is empty."
          message="PlugCore did not return any capability categories. Reload the admin UI after the catalog is restored."
          tone="error"
        />
      ) : (
        <section className={WORKSPACE_CLASS} data-slot="capability-catalog">
          <nav
            aria-label="Capability category navigator"
            className={CATEGORY_NAV_CLASS}
            data-slot="capability-category-nav"
          >
            <div className={STACK_TIGHT_CLASS}>
              <p className={DISCOVERY_INLINE_META_CLASS}>Product areas</p>
              <h2 className={SECTION_TITLE_CLASS}>Choose one route family, then scan its shipped rows.</h2>
              <p className={MUTED_COPY_CLASS}>
                The catalog keeps one selected area in focus so operators can compare capability summaries,
                payoffs, and next actions without reading the whole product at once.
              </p>
            </div>
            <div className={CATEGORY_NAV_LIST_CLASS}>
              {categories.map((category) => {
                const hint = getCategoryWorkflowHint(category.id);
                const isActive = selectedCategory.id === category.id;

                return (
                  <Link
                    key={category.id}
                    aria-current={isActive ? 'location' : undefined}
                    className={cn(
                      CATEGORY_NAV_ITEM_CLASS,
                      isActive && CATEGORY_NAV_ITEM_ACTIVE_CLASS,
                    )}
                    to={{ pathname: '/capabilities', hash: `#${getCategoryAnchorId(category.id)}` }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className={STACK_TIGHT_CLASS}>
                        <span className="text-[0.99rem] font-[640] tracking-[-0.02em] text-[var(--text)]">{category.name}</span>
                        <span className={DISCOVERY_INLINE_META_CLASS}>{getOperatorRouteLabel(hint.primaryPath)}</span>
                      </div>
                      <span className={DISCOVERY_INLINE_META_CLASS}>{category.capabilities.length}</span>
                    </div>
                    <div className={DISCOVERY_INLINE_LIST_CLASS}>
                      {category.capabilities.slice(0, 2).map((capability) => (
                        <span key={capability.id} className={DISCOVERY_INLINE_META_CLASS}>
                          {capability.name}
                        </span>
                      ))}
                    </div>
                  </Link>
                );
              })}
            </div>
          </nav>

          <section
            aria-labelledby={`${getCategoryAnchorId(selectedCategory.id)}-title`}
            className={cn(CATEGORY_WORKSPACE_CLASS, 'scroll-mt-[calc(var(--sticky-top)+1rem)]')}
            data-slot="capability-workspace"
            id={getCategoryAnchorId(selectedCategory.id)}
          >
            <header className={CATEGORY_WORKSPACE_HEADER_CLASS}>
              <div className={STACK_CLASS}>
                <div className={STACK_TIGHT_CLASS}>
                  <p className={DISCOVERY_INLINE_META_CLASS}>Selected area</p>
                  <h2
                    className={SECTION_TITLE_CLASS}
                    id={`${getCategoryAnchorId(selectedCategory.id)}-title`}
                  >
                    {selectedCategory.name}
                  </h2>
                  <p className={PAGE_SUBTITLE_CLASS}>{selectedCategory.description}</p>
                </div>
                <div className={DISCOVERY_INLINE_LIST_CLASS}>
                  {selectedCategory.capabilities.slice(0, 3).map((capability) => (
                    <span key={capability.id} className={DISCOVERY_INLINE_META_CLASS}>
                      {capability.name}
                    </span>
                  ))}
                </div>
                <div className={BUTTON_ROW_CLASS}>
                  <ButtonLink to={getCategoryWorkflowHint(selectedCategory.id).primaryPath}>
                    {getCategoryWorkflowHint(selectedCategory.id).primaryLabel}
                  </ButtonLink>
                  <ButtonLink tone="outline" to="/learn">{`Open ${getOperatorRouteLabel('/learn')}`}</ButtonLink>
                </div>
              </div>

              <dl className={CATEGORY_META_GRID_CLASS}>
                <div className={CATEGORY_META_CARD_CLASS}>
                  <dt className={DISCOVERY_INLINE_META_CLASS}>Capabilities</dt>
                  <dd className="m-0 text-[1.6rem] font-[650] tracking-[-0.04em] text-[var(--text)]">
                    {selectedCategory.capabilities.length}
                  </dd>
                </div>
                <div className={CATEGORY_META_CARD_CLASS}>
                  <dt className={DISCOVERY_INLINE_META_CLASS}>Owning route</dt>
                  <dd className="m-0 text-[1rem] font-[620] tracking-[-0.02em] text-[var(--text)]">
                    {getOperatorRouteLabel(getCategoryWorkflowHint(selectedCategory.id).primaryPath)}
                  </dd>
                </div>
                <div className={CATEGORY_META_CARD_CLASS}>
                  <dt className={DISCOVERY_INLINE_META_CLASS}>Why this area exists</dt>
                  <dd className="m-0 text-[0.96rem] leading-[1.6] text-[var(--text-muted)]">
                    {getCategoryWorkflowHint(selectedCategory.id).summary}
                  </dd>
                </div>
              </dl>
            </header>

            <div className={CAPABILITY_LIST_CLASS}>
              {selectedCategory.capabilities.map((capability) => {
                const detailPreview = capability.details.slice(0, 2);
                const remainingDetails = capability.details.length - detailPreview.length;
                const hint = getCategoryWorkflowHint(selectedCategory.id);

                return (
                  <article
                    key={capability.id}
                    className={cn(
                      CAPABILITY_ROW_CLASS,
                      'scroll-mt-[calc(var(--sticky-top)+1rem)]',
                      activeCapabilityId === capability.id && CAPABILITY_ROW_FOCUS_CLASS,
                    )}
                    data-slot="capability-row"
                    id={getCapabilityAnchorId(capability.id)}
                  >
                    <div className={STACK_CLASS}>
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className={STACK_TIGHT_CLASS}>
                          <h3 className="m-0 text-[1.02rem] font-[640] tracking-[-0.025em] text-[var(--text)]">
                            {capability.name}
                          </h3>
                          <p className={MUTED_COPY_CLASS}>{capability.summary}</p>
                        </div>
                        {capability.configHint ? <code className={INLINE_CODE_CLASS}>{capability.configHint}</code> : null}
                      </div>

                      {capability.help ? (
                        <div className={CAPABILITY_FACT_GRID_CLASS}>
                          <div className={CAPABILITY_FACT_CLASS}>
                            <span className={DISCOVERY_INLINE_META_CLASS}>Why it matters</span>
                            <p className="m-0 text-[var(--text-muted)] text-[0.96rem] leading-[1.58]">
                              {capability.help.whyItMatters}
                            </p>
                          </div>
                          <div className={CAPABILITY_FACT_CLASS}>
                            <span className={DISCOVERY_INLINE_META_CLASS}>Example</span>
                            <p className="m-0 text-[var(--text-muted)] text-[0.96rem] leading-[1.58]">
                              {capability.help.example}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      <ul className={FEATURE_LIST_CLASS}>
                        {detailPreview.map((detail) => (
                          <li key={detail}>{detail}</li>
                        ))}
                      </ul>

                      {remainingDetails > 0 ? (
                        <p className={DISCOVERY_INLINE_META_CLASS}>{`+${remainingDetails} more shipped details in ${selectedCategory.name}`}</p>
                      ) : null}
                    </div>

                    <div className={CAPABILITY_ACTIONS_CLASS}>
                      <span className={DISCOVERY_INLINE_META_MONO_CLASS}>{capability.id}</span>
                      <div className={BUTTON_ROW_CLASS}>
                        <Link className={cn(SURFACE_LINK_CLASS, 'min-h-9 px-3 text-[0.86rem]')} to={hint.primaryPath}>
                          {hint.primaryLabel}
                        </Link>
                        <Link className={TEXT_LINK_CLASS} to="/learn">
                          Open guides
                        </Link>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </section>
      )}
      lead={capabilitiesQuery.data ? (
        <section className={LEAD_CLASS}>
          <div className={STACK_CLASS}>
            <div className={STACK_TIGHT_CLASS}>
              <p className={DISCOVERY_INLINE_META_CLASS}>Catalog workflow</p>
              <h2 className={SECTION_TITLE_CLASS}>Browse by product area instead of reading the whole catalog top to bottom.</h2>
              <p className={PAGE_SUBTITLE_CLASS}>{capabilitiesQuery.data.product.tagline}</p>
            </div>
            <p className={MUTED_COPY_CLASS}>{capabilitiesQuery.data.product.description}</p>
            <div className={BUTTON_ROW_CLASS}>
              <ButtonLink to="/setup">{`Open ${getOperatorRouteLabel('/setup')}`}</ButtonLink>
              <ButtonLink tone="outline" to="/recipes">{`Browse ${getOperatorRouteLabel('/recipes')}`}</ButtonLink>
              <ButtonLink tone="outline" to="/learn">{`Open ${getOperatorRouteLabel('/learn')}`}</ButtonLink>
            </div>
          </div>

          <dl className={LEAD_FACT_LIST_CLASS}>
            <div className={LEAD_FACT_CLASS}>
              <dt className={DISCOVERY_INLINE_META_CLASS}>Categories</dt>
              <dd className="m-0 text-[1.8rem] font-[650] tracking-[-0.05em] text-[var(--text)]">{categories.length}</dd>
              <p className="m-0 text-[0.95rem] leading-[1.55] text-[var(--text-muted)]">Each area maps to one owning route handoff instead of a documentation chapter.</p>
            </div>
            <div className={LEAD_FACT_CLASS}>
              <dt className={DISCOVERY_INLINE_META_CLASS}>Capabilities</dt>
              <dd className="m-0 text-[1.8rem] font-[650] tracking-[-0.05em] text-[var(--text)]">{totalCapabilities}</dd>
              <p className="m-0 text-[0.95rem] leading-[1.55] text-[var(--text-muted)]">Rows keep the shipped summary, operator payoff, and next action together.</p>
            </div>
            <div className={LEAD_FACT_CLASS}>
              <dt className={DISCOVERY_INLINE_META_CLASS}>Most dense area</dt>
              <dd className="m-0 text-[1rem] font-[620] tracking-[-0.02em] text-[var(--text)]">{densestCategory?.name ?? 'Catalog'}</dd>
              <p className="m-0 text-[0.95rem] leading-[1.55] text-[var(--text-muted)]">
                {densestCategory
                  ? `${densestCategory.capabilities.length} capabilities in one route family.`
                  : 'Use the navigator to choose a route family first.'}
              </p>
            </div>
          </dl>
        </section>
      ) : undefined}
    />
  );
}
