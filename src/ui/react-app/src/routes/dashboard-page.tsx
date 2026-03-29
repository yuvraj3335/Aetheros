import { useQuery } from '@tanstack/react-query';
import { getCapabilities, getHealth } from '../lib/api.js';

function formatCategoryCount(count: number | undefined): string {
  if (typeof count !== 'number') {
    return 'Loading';
  }

  return `${count} catalog sections`;
}

export function DashboardPage(): JSX.Element {
  const healthQuery = useQuery({
    queryKey: ['health'],
    queryFn: getHealth,
  });
  const capabilitiesQuery = useQuery({
    queryKey: ['capabilities'],
    queryFn: getCapabilities,
  });

  return (
    <section className="dashboard-page" aria-labelledby="dashboard-title">
      <div className="page-copy">
        <p className="eyebrow">P67 Migration Shell</p>
        <h1 id="dashboard-title">Dashboard</h1>
        <p className="lede">
          React, Vite, React Router, and TanStack Query are now wired into the admin surface.
          The full page migration lands in the next phase, while the existing operator experience
          remains available at <a href="/ui-legacy">/ui-legacy</a>.
        </p>
      </div>

      <div className="dashboard-grid">
        <article className="status-card">
          <h2>Admin API</h2>
          <p className="metric">
            {healthQuery.isLoading ? 'Loading...' : healthQuery.data?.status ?? 'Unavailable'}
          </p>
          <p className="detail">
            {healthQuery.data
              ? `${healthQuery.data.plugins} plugin(s) registered`
              : 'Verifies React can fetch typed backend data through the new shell.'}
          </p>
        </article>

        <article className="status-card">
          <h2>Capability Catalog</h2>
          <p className="metric">{formatCategoryCount(capabilitiesQuery.data?.categories.length)}</p>
          <p className="detail">
            {capabilitiesQuery.data
              ? capabilitiesQuery.data.product.tagline
              : 'Waiting for typed capability data from the backend.'}
          </p>
        </article>

        <article className="status-card">
          <h2>Migration Path</h2>
          <p className="metric">Legacy UI Preserved</p>
          <p className="detail">
            `/ui` now serves the Vite app and `/ui-legacy` keeps the current hand-rolled interface
            available until P68 completes the page-by-page migration.
          </p>
        </article>
      </div>
    </section>
  );
}
