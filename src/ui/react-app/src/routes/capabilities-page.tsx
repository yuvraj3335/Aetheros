import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { AuthoringGuide, AuthoringStatStrip } from '../components/authoring.js';
import { Button, EmptyState, PageHeader } from '../components/ui.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';
import type { CapabilitiesResponse } from '../types/api.js';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';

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
            title={catalogLoading ? 'Loading capability catalog.' : 'Capability catalog unavailable.'}
            message={catalogLoading
              ? 'Collecting the current workflow catalog and capability descriptions.'
              : 'PlugCore could not load the capability catalog. Check the admin API and retry.'}
          />
          {catalogUnavailable ? (
            <div className="button-row">
              <Button onClick={() => void capabilitiesQuery.refetch()}>Retry loading capabilities</Button>
            </div>
          ) : null}
        </>
      ) : (
        <>
          <AuthoringStatStrip
            className="discovery-stat-strip"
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
                detail: 'Start here, then jump into Setup, Recipes, Learn, or the runtime surface that owns the work.',
              },
            ]}
          />

          <section className="discovery-lead-layout">
            <section className="discovery-focus-card discovery-lead-panel">
              <div className="discovery-section-heading">
                <div>
                  <p className="eyebrow">Product map</p>
                  <h2>{capabilitiesQuery.data.product.name}</h2>
                  <p className="page-subtitle">{capabilitiesQuery.data.product.tagline}</p>
                </div>
              </div>
              <p className="muted-copy">{capabilitiesQuery.data.product.description}</p>
              <ol className="discovery-sequence-list">
                <li className="discovery-sequence-item">
                  <strong>Start with the capability family</strong>
                  <p className="muted-copy">Scan the categories below to see which workflow, runtime, or privacy surface owns a capability.</p>
                </li>
                <li className="discovery-sequence-item">
                  <strong>Move into the right operator path</strong>
                  <p className="muted-copy">Jump from discovery into Setup, Recipes, or Learn without leaving the product frame.</p>
                </li>
              </ol>
              <div className="discovery-quick-links">
                <Link className="docs-link" to="/setup">Open Setup</Link>
                <Link className="button button-ghost" to="/recipes">Browse Recipes</Link>
                <Link className="button button-ghost" to="/learn">Open Learn hub</Link>
              </div>
            </section>

            <AuthoringGuide
              className="discovery-guide-rail"
              eyebrow="Category navigator"
              title="Jump to the right surface"
              summary="Move directly to the product area you want to understand, then drill into the exact capability row."
              facts={[
                { label: 'Categories', value: categories.length },
                { label: 'Capabilities', value: totalCapabilities },
              ]}
              actions={<Link className="button button-ghost" to="/learn">Open guides</Link>}
            >
              <div className="discovery-map-links discovery-map-links-stack">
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
            </AuthoringGuide>
          </section>

          <section className="discovery-catalog-stack">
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
        </>
      )}
    </div>
  );
}
