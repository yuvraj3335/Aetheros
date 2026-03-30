import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { Badge, Button, Card, EmptyState, PageHeader } from '../components/ui.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';

export function CapabilitiesPage(): JSX.Element {
  const capabilitiesQuery = useCapabilitiesQuery();
  const location = useLocation();
  const catalogUnavailable = capabilitiesQuery.failureCount > 0 && !capabilitiesQuery.data;
  const catalogLoading = !catalogUnavailable && capabilitiesQuery.isLoading && !capabilitiesQuery.data;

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
          <Card title={capabilitiesQuery.data.product.name} subtitle={capabilitiesQuery.data.product.tagline}>
            <p className="muted-copy">{capabilitiesQuery.data.product.description}</p>
          </Card>
          <div className="card-grid">
            {capabilitiesQuery.data.categories.map((category) => (
              <Card
                key={category.id}
                title={category.name}
                subtitle={`${category.capabilities.length} capabilities`}
              >
                <p className="muted-copy">{category.description}</p>
                <div className="stack-list" id={getCategoryAnchorId(category.id)}>
                  {category.capabilities.map((capability) => (
                    <div
                      key={capability.id}
                      className={location.hash === `#${getCapabilityAnchorId(capability.id)}` ? 'list-row list-row-wrap capability-focus' : 'list-row list-row-wrap'}
                      id={getCapabilityAnchorId(capability.id)}
                    >
                      <div>
                        <strong>{capability.name}</strong>
                        <p className="muted-copy">{capability.summary}</p>
                        <ul className="compact-list">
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
                      <Badge tone="info">{capability.id}</Badge>
                    </div>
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
