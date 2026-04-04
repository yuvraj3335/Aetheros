import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import { Button, EmptyState, PageHeader } from '../components/ui.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';
import type { CapabilitiesResponse } from '../types/api.js';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { getOperatorRouteLabel } from '../navigation-model.js';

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
      className="discovery-page"
      header={(
        <PageHeader
          eyebrow="Reference"
          title="Capabilities"
          subtitle="Start from the job you need, compare what ships in each product area, then jump into the workflow that owns it."
          helpId="guided-setup"
        />
      )}
      bodyClassName="discovery-primary-layout capabilities-primary-layout"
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
        <section className="discovery-focus-card capabilities-catalog-workspace">
          <section className="capabilities-catalog-overview">
            <div className="capabilities-overview-grid">
              <div className="capabilities-overview-copy">
                <div>
                  <p className="eyebrow">Catalog at a glance</p>
                  <h2>Choose a product area first</h2>
                  <p className="page-subtitle">{capabilitiesQuery.data.product.tagline}</p>
                </div>
                <p className="muted-copy">{capabilitiesQuery.data.product.description}</p>
              </div>
              <div className="capabilities-overview-meta">
                <dl className="capabilities-overview-metrics">
                  <div className="capabilities-overview-metric">
                    <dt>Categories</dt>
                    <dd>{categories.length}</dd>
                    <p className="muted-copy">Product areas with one owning workflow handoff each.</p>
                  </div>
                  <div className="capabilities-overview-metric">
                    <dt>Capabilities</dt>
                    <dd>{totalCapabilities}</dd>
                    <p className="muted-copy">Shipped summaries, examples, and config hints collected into one catalog.</p>
                  </div>
                  <div className="capabilities-overview-metric">
                    <dt>Most dense area</dt>
                    <dd>{densestCategory?.name ?? 'Catalog'}</dd>
                    <p className="muted-copy">
                      {densestCategory
                        ? `${densestCategory.capabilities.length} capabilities.`
                        : 'Use the category navigator to find the owning workflow.'}
                    </p>
                  </div>
                </dl>
              </div>
            </div>

            <section className="capabilities-category-grid" aria-label="Capability category navigator">
              {categories.map((category) => {
                const hint = getCategoryWorkflowHint(category.id);

                return (
                  <article key={category.id} className="capabilities-category-card">
                    <div className="capabilities-category-card-header">
                      <div>
                        <h3>{category.name}</h3>
                        <p className="muted-copy">{category.description}</p>
                      </div>
                      <span className="discovery-inline-meta">{category.capabilities.length} capabilities</span>
                    </div>
                    <div className="discovery-inline-list">
                      {category.capabilities.slice(0, 3).map((capability) => (
                        <span key={capability.id} className="discovery-inline-meta">
                          {capability.name}
                        </span>
                      ))}
                    </div>
                    <p className="muted-copy">{hint.summary}</p>
                    <div className="button-row capabilities-category-card-actions">
                      <Link
                        className="docs-link"
                        to={{ pathname: '/capabilities', hash: `#${getCategoryAnchorId(category.id)}` }}
                      >
                        {`Jump to ${category.name}`}
                      </Link>
                      <Link className="button button-ghost" to={hint.primaryPath}>
                        {hint.primaryLabel}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </section>
          </section>
          <section className="discovery-catalog-stack capabilities-catalog-stack">
            {categories.map((category) => {
              const hint = getCategoryWorkflowHint(category.id);

              return (
                <section
                  key={category.id}
                  className="capabilities-category-section discovery-section-catalog"
                  id={getCategoryAnchorId(category.id)}
                >
                  <div className="capabilities-category-sidebar">
                    <div className="capabilities-category-sidebar-copy">
                      <p className="eyebrow">Product area</p>
                      <h2>{category.name}</h2>
                      <p className="muted-copy">{category.description}</p>
                    </div>
                    <dl className="capabilities-category-facts">
                      <div className="capabilities-category-fact">
                        <dt>Capabilities</dt>
                        <dd>{category.capabilities.length}</dd>
                      </div>
                      <div className="capabilities-category-fact">
                        <dt>Best next route</dt>
                        <dd>{getOperatorRouteLabel(hint.primaryPath)}</dd>
                      </div>
                    </dl>
                    <p className="muted-copy">{hint.summary}</p>
                    <div className="button-row capabilities-category-actions">
                      <Link className="docs-link" to={hint.primaryPath}>
                        {hint.primaryLabel}
                      </Link>
                      <Link className="button button-ghost" to="/learn">
                        {`Open ${getOperatorRouteLabel('/learn')}`}
                      </Link>
                    </div>
                  </div>

                  <div className="discovery-capability-list">
                    {category.capabilities.map((capability) => {
                      const detailPreview = capability.details.slice(0, 2);
                      const remainingDetails = capability.details.length - detailPreview.length;

                      return (
                        <article
                          key={capability.id}
                          className={location.hash === `#${getCapabilityAnchorId(capability.id)}`
                            ? 'discovery-capability-row capabilities-capability-row capability-focus'
                            : 'discovery-capability-row capabilities-capability-row'}
                          id={getCapabilityAnchorId(capability.id)}
                        >
                          <div className="discovery-capability-copy capabilities-capability-body">
                            <div className="discovery-capability-header capabilities-capability-header">
                              <div className="capabilities-capability-title">
                                <strong>{capability.name}</strong>
                                <p className="muted-copy capabilities-capability-summary">{capability.summary}</p>
                              </div>
                              {capability.configHint ? <code className="discovery-inline-code">{capability.configHint}</code> : null}
                            </div>

                            {capability.help ? (
                              <div className="capabilities-capability-context">
                                <div className="capabilities-capability-context-block">
                                  <span className="capabilities-capability-label">Why it matters</span>
                                  <p className="muted-copy">{capability.help.whyItMatters}</p>
                                </div>
                                <div className="capabilities-capability-context-block">
                                  <span className="capabilities-capability-label">Example</span>
                                  <p className="muted-copy">{capability.help.example}</p>
                                </div>
                              </div>
                            ) : null}

                            <ul className="feature-list capabilities-detail-list">
                              {detailPreview.map((detail) => (
                                <li key={detail}>{detail}</li>
                              ))}
                            </ul>
                            {remainingDetails > 0 ? (
                              <p className="discovery-inline-meta">{`+${remainingDetails} more shipped details in ${category.name}`}</p>
                            ) : null}
                          </div>
                          <div className="discovery-capability-meta capabilities-capability-meta">
                            <span className="discovery-inline-meta discovery-inline-meta-mono">{capability.id}</span>
                            <span className="discovery-inline-meta">{category.name}</span>
                            <Link className="docs-link" to={hint.primaryPath}>
                              {hint.primaryLabel}
                            </Link>
                            <Link className="learn-more-link" to="/learn">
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
          className="capabilities-guide-rail"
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
              <Link className="docs-link" to="/setup">{`Open ${getOperatorRouteLabel('/setup')}`}</Link>
              <Link className="button button-ghost" to="/recipes">{`Browse ${getOperatorRouteLabel('/recipes')}`}</Link>
              <Link className="button button-ghost" to="/learn">{`Open ${getOperatorRouteLabel('/learn')}`}</Link>
            </>
          )}
        />
      ) : undefined}
      summary={capabilitiesQuery.data ? (
        <AuthoringStatStrip
          className="discovery-stat-strip discovery-stat-strip-compact"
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
