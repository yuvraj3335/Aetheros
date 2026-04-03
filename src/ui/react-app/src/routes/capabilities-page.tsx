import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { Button, DisclosureSection, EmptyState, PageHeader } from '../components/ui.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';
import type { CapabilitiesResponse } from '../types/api.js';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { getOperatorRouteLabel } from '../navigation-model.js';

function countCapabilities(
  categories: CapabilitiesResponse['categories'] | undefined,
): number {
  return categories?.reduce((total, category) => total + category.capabilities.length, 0) ?? 0;
}

export function CapabilitiesPage(): JSX.Element {
  const capabilitiesQuery = useCapabilitiesQuery();
  const location = useLocation();
  const catalogUnavailable = capabilitiesQuery.failureCount > 0 && !capabilitiesQuery.data;
  const catalogLoading = !catalogUnavailable && capabilitiesQuery.isLoading && !capabilitiesQuery.data;
  const categories = capabilitiesQuery.data?.categories ?? [];
  const totalCapabilities = countCapabilities(categories);

  useEffect(() => {
    if (!location.hash || !capabilitiesQuery.data) {
      return;
    }

    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [capabilitiesQuery.data, location.hash]);

  return (
    <div className="page-layout discovery-page">
      <PageHeader
        eyebrow="Discovery"
        title="Capabilities"
        helpId="guided-setup"
        description={(
          <p>
            PlugCore&apos;s capability catalog is still the fastest way to understand which workflow,
            runtime view, or privacy surface owns the job you need to do next.
          </p>
        )}
      />

      {!capabilitiesQuery.data ? (
        <>
          <EmptyState
            actions={catalogUnavailable ? <Button onClick={() => void capabilitiesQuery.refetch()}>Retry loading capabilities</Button> : undefined}
            title={catalogLoading ? 'Loading capability catalog.' : 'Capability catalog unavailable.'}
            message={catalogLoading
              ? 'Collecting the current workflow catalog and capability descriptions.'
              : 'PlugCore could not load the capability catalog. Check the admin API and retry.'}
            tone={catalogLoading ? 'loading' : 'error'}
          />
        </>
      ) : (
        <>
          <section className="discovery-primary-layout capabilities-primary-layout">
            <section className="discovery-focus-card capabilities-catalog-workspace">
              <div className="discovery-section-heading">
                <div>
                  <p className="eyebrow">Capability catalog</p>
                  <h2>{capabilitiesQuery.data.product.name}</h2>
                  <p className="page-subtitle">{capabilitiesQuery.data.product.tagline}</p>
                </div>
                <span className="discovery-inline-meta">{totalCapabilities} capabilities</span>
              </div>
              <div className="capabilities-catalog-intro">
                <p className="muted-copy">{capabilitiesQuery.data.product.description}</p>
                <DisclosureSection
                  className="capabilities-map-disclosure"
                  defaultOpen={false}
                  meta={`${categories.length} categories`}
                  openLabel="Show category map"
                  closeLabel="Hide category map"
                  summary="Jump to a category only when you need to skim the catalog non-linearly."
                  title="Category map"
                >
                  <div className="discovery-map-links capabilities-map-links">
                    {categories.map((category) => (
                      <Link
                        key={category.id}
                        className="learn-more-link"
                        to={{ pathname: '/capabilities', hash: `#${getCategoryAnchorId(category.id)}` }}
                      >
                        {category.name}
                      </Link>
                    ))}
                  </div>
                </DisclosureSection>
              </div>
              <section className="discovery-catalog-stack capabilities-catalog-stack">
                {categories.map((category) => (
                  <section
                    key={category.id}
                    className="discovery-section discovery-section-catalog"
                    id={getCategoryAnchorId(category.id)}
                  >
                    <div className="discovery-section-heading">
                      <div>
                        <h2>{category.name}</h2>
                        <p className="muted-copy">{category.description}</p>
                      </div>
                      <span className="discovery-inline-meta">{category.capabilities.length} capabilities</span>
                    </div>
                    <div className="discovery-capability-list">
                      {category.capabilities.map((capability) => (
                        <article
                          key={capability.id}
                          className={location.hash === `#${getCapabilityAnchorId(capability.id)}`
                            ? 'discovery-capability-row capability-focus'
                            : 'discovery-capability-row'}
                          id={getCapabilityAnchorId(capability.id)}
                        >
                          <div className="discovery-capability-copy">
                            <div className="discovery-capability-header">
                              <strong>{capability.name}</strong>
                              {capability.configHint ? <code className="discovery-inline-code">{capability.configHint}</code> : null}
                            </div>
                            <p className="muted-copy">{capability.summary}</p>
                            <ul className="feature-list">
                              {capability.details.map((detail) => (
                                <li key={detail}>{detail}</li>
                              ))}
                            </ul>
                            {capability.help ? (
                              <div className="capability-help-copy">
                                <p className="muted-copy"><strong>Why it matters:</strong> {capability.help.whyItMatters}</p>
                                <p className="muted-copy"><strong>Example:</strong> {capability.help.example}</p>
                              </div>
                            ) : null}
                          </div>
                          <div className="discovery-capability-meta">
                            <span className="discovery-inline-meta discovery-inline-meta-mono">{capability.id}</span>
                            <Link className="learn-more-link" to="/learn">
                              See guides
                            </Link>
                          </div>
                        </article>
                      ))}
                    </div>
                  </section>
                ))}
              </section>
            </section>

            <AuthoringGuide
              className="capabilities-guide-rail"
              eyebrow="Navigator"
              title="Jump into the owning workflow"
              summary={`Use the catalog as the source of truth, then move into ${getOperatorRouteLabel('/setup')}, ${getOperatorRouteLabel('/recipes')}, or ${getOperatorRouteLabel('/learn')} once you know which surface owns the capability.`}
              collapsible
              defaultOpen={false}
              openLabel="Show workflow links"
              closeLabel="Hide workflow links"
              facts={[
                { label: 'Categories', value: categories.length },
                { label: 'Capabilities', value: totalCapabilities },
                { label: 'Path', value: 'Catalog -> Workflow' },
              ]}
              actions={(
                <>
                  <Link className="docs-link" to="/setup">{`Open ${getOperatorRouteLabel('/setup')}`}</Link>
                  <Link className="button button-ghost" to="/recipes">{`Browse ${getOperatorRouteLabel('/recipes')}`}</Link>
                  <Link className="button button-ghost" to="/learn">{`Open ${getOperatorRouteLabel('/learn')}`}</Link>
                </>
              )}
            />
          </section>

          <AuthoringStatStrip
            className="discovery-stat-strip discovery-stat-strip-compact"
            stats={[
              {
                label: 'Catalog categories',
                value: categories.length,
                detail: 'Operator workflows, runtime visibility, delivery, privacy, and authoring stay grouped into clear product areas.',
              },
              {
                label: 'Capability entries',
                value: totalCapabilities,
                detail: 'Each entry keeps the shipped summary, config hint, and why-it-matters context in one row.',
              },
              {
                label: 'Discovery path',
                value: 'Catalog -> Workflow',
                detail: `Start here, then jump into ${getOperatorRouteLabel('/setup')}, ${getOperatorRouteLabel('/recipes')}, ${getOperatorRouteLabel('/learn')}, or the runtime surface that owns the work.`,
              },
            ]}
          />
        </>
      )}
    </div>
  );
}
