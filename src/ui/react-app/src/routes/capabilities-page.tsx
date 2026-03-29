import { useCapabilitiesQuery } from '../hooks/use-operator-data.js';
import { Badge, Card, EmptyState, PageHeader } from '../components/ui.js';

export function CapabilitiesPage(): JSX.Element {
  const capabilitiesQuery = useCapabilitiesQuery();

  return (
    <div className="page-layout">
      <PageHeader
        eyebrow="Discovery"
        title="Capabilities"
        description={(
          <p>
            PlugCore’s capability catalog is still the best way to see what the product can do before you
            touch config or wire in a destination.
          </p>
        )}
      />

      {!capabilitiesQuery.data ? (
        <EmptyState title={capabilitiesQuery.isLoading ? 'Loading capability catalog.' : 'Capability catalog unavailable.'} />
      ) : (
        <>
          <Card title={capabilitiesQuery.data.product.name} subtitle={capabilitiesQuery.data.product.tagline}>
            <p className="muted-copy">{capabilitiesQuery.data.product.description}</p>
          </Card>
          <div className="card-grid">
            {capabilitiesQuery.data.categories.map((category) => (
              <Card key={category.id} title={category.name} subtitle={`${category.capabilities.length} capabilities`}>
                <p className="muted-copy">{category.description}</p>
                <div className="stack-list">
                  {category.capabilities.map((capability) => (
                    <div key={capability.id} className="list-row list-row-wrap">
                      <div>
                        <strong>{capability.name}</strong>
                        <p className="muted-copy">{capability.summary}</p>
                        <ul className="compact-list">
                          {capability.details.map((detail) => (
                            <li key={detail}>{detail}</li>
                          ))}
                        </ul>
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
