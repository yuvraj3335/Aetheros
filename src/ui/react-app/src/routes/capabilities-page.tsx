import { useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { Badge, Button, Card, EmptyState, MetricCard, MetricGrid, PageHeader } from '../components/ui.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';
import type { CapabilitiesResponse } from '../types/api.js';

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
    <div className="page-layout">
      <PageHeader
        eyebrow="Discovery"
        title="Capabilities"
        helpId="guided-setup"
        description={(
          <p>
            PlugCore’s capability catalog is still the best way to see what the product can do before you
            touch config or wire in a destination.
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
          <MetricGrid className="discovery-metric-grid">
            <MetricCard
              label="Catalog categories"
              value={categories.length}
              detail="Operator workflows, runtime visibility, delivery, privacy, and authoring are grouped into clear product areas."
            />
            <MetricCard
              label="Capability entries"
              value={totalCapabilities}
              detail="Every entry keeps the shipped summary, why-it-matters context, and config hint in one place."
            />
            <MetricCard
              label="Discovery path"
              value="Catalog -> Workflow"
              detail="Use the catalog to understand a capability, then jump into Setup, Recipes, Learn, or runtime pages to act on it."
            />
          </MetricGrid>

          <div className="discovery-overview-grid">
            <Card
              title={capabilitiesQuery.data.product.name}
              subtitle={capabilitiesQuery.data.product.tagline}
              className="authoring-surface-card"
            >
              <div className="discovery-guide-copy">
                <p className="muted-copy">{capabilitiesQuery.data.product.description}</p>
                <ol className="discovery-sequence-list">
                  <li className="discovery-sequence-item">
                    <strong>Start with the product map</strong>
                    <p className="muted-copy">Scan the categories below to see which workflow, runtime, or privacy surface owns a capability.</p>
                  </li>
                  <li className="discovery-sequence-item">
                    <strong>Jump into the right operator path</strong>
                    <p className="muted-copy">Move from discovery into guided setup, recipes, or the Learn hub without leaving the dashboard.</p>
                  </li>
                </ol>
                <div className="discovery-quick-links">
                  <Link className="docs-link" to="/setup">Open Setup</Link>
                  <Link className="button button-ghost" to="/recipes">Browse Recipes</Link>
                  <Link className="button button-ghost" to="/learn">Open Learn hub</Link>
                </div>
              </div>
            </Card>

            <Card
              title="Jump to a category"
              subtitle="Use the catalog map to move directly to the part of PlugCore you want to explore."
              className="authoring-guide-card"
            >
              <div className="discovery-map-links">
                {categories.map((category) => (
                  <Link
                    key={category.id}
                    className="button button-ghost"
                    to={{ pathname: '/capabilities', hash: `#${getCategoryAnchorId(category.id)}` }}
                  >
                    {category.name}
                  </Link>
                ))}
              </div>
              <div className="stack-list discovery-map-summary">
                {categories.map((category) => (
                  <div key={category.id} className="list-row list-row-wrap">
                    <div>
                      <strong>{category.name}</strong>
                      <p className="muted-copy">{category.description}</p>
                    </div>
                    <Badge tone="info">{category.capabilities.length} capabilities</Badge>
                  </div>
                ))}
              </div>
            </Card>
          </div>

          <div className="discovery-catalog-stack">
            {categories.map((category) => (
              <Card
                key={category.id}
                title={category.name}
                subtitle={`${category.capabilities.length} capabilities`}
                className="authoring-surface-card"
                actions={<Badge tone="muted">{category.id}</Badge>}
              >
                <p className="muted-copy">{category.description}</p>
                <div className="discovery-capability-list" id={getCategoryAnchorId(category.id)}>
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
                        <Badge tone="info">{capability.id}</Badge>
                        <Link className="learn-more-link" to="/learn">
                          See guides
                        </Link>
                      </div>
                    </article>
                  ))}
                </div>
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
