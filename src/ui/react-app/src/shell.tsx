import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { Badge } from './components/ui.js';
import {
  useCapabilitiesQuery,
  useConfigQuery,
  useHealthQuery,
  useLoggingPluginQuery,
  useRecipesQuery,
  useRulesQuery,
} from './hooks/use-operator-data.js';
import { formatUptime } from './lib/format.js';
import { buildLearnTutorials, getPageLearnContext } from './lib/learn.js';
import { buildSetupProgress } from './lib/setup-progress.js';
import { useOperatorUiState } from './lib/ui-state.js';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true, group: 'overview' },
  { to: '/capabilities', label: 'Capabilities', group: 'overview' },
  { to: '/setup', label: 'Setup', group: 'overview' },
  { to: '/recipes', label: 'Recipes', group: 'overview' },
  { to: '/learn', label: 'Learn', group: 'overview' },
  { to: '/channels', label: 'Channels', group: 'runtime' },
  { to: '/outputs', label: 'Outputs', group: 'runtime' },
  { to: '/events', label: 'Event Inspector', group: 'runtime' },
  { to: '/simulator', label: 'Payload Simulator', group: 'runtime' },
  { to: '/delivery', label: 'Delivery & Controls', group: 'runtime' },
  { to: '/spillover', label: 'Spillover Ops', group: 'runtime' },
  { to: '/metrics', label: 'Metrics & Alerts', group: 'runtime' },
  { to: '/reuse', label: 'Reusable Config', group: 'configure' },
  { to: '/processing', label: 'Processing', group: 'configure' },
  { to: '/configuration', label: 'Configuration', group: 'configure' },
] as const;

function linkClass({ isActive }: { isActive: boolean }): string {
  return isActive ? 'nav-link nav-link-active' : 'nav-link';
}

function getTopbarHealthStatus(uptime: number | null | undefined): string {
  if (typeof uptime === 'number') {
    return `Up ${formatUptime(uptime)}`;
  }

  return 'Admin status loading...';
}

function getLiveUpdatesStatus(status: ReturnType<typeof useOperatorUiState>['liveUpdates']['status']): string | null {
  if (status === 'reconnecting') {
    return 'Live updates reconnecting. Polling continues.';
  }

  if (status === 'unsupported') {
    return 'Live updates unavailable in this browser.';
  }

  return null;
}

export function AppShell(): JSX.Element {
  const { liveUpdates, sidebarOpen, setSidebarOpen } = useOperatorUiState();
  const location = useLocation();
  const healthQuery = useHealthQuery();
  const configQuery = useConfigQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const capabilitiesQuery = useCapabilitiesQuery();
  const recipesQuery = useRecipesQuery();
  const setupProgress = buildSetupProgress({
    config: configQuery.data,
    rules: rulesQuery.data,
    capabilities: capabilitiesQuery.data,
  });
  const tutorials = buildLearnTutorials(recipesQuery.data, capabilitiesQuery.data);
  const learnContext = getPageLearnContext(location.pathname, tutorials);
  const sidebarId = 'operator-primary-sidebar';
  const healthStatus = healthQuery.data
    ? getTopbarHealthStatus(healthQuery.data.uptime)
    : healthQuery.isError
      ? 'Admin API unavailable'
      : getTopbarHealthStatus(undefined);
  const loggingStatus = pluginQuery.data
    ? pluginQuery.data.enabled
      ? 'Logging active'
      : 'Logging disabled'
    : pluginQuery.isError
      ? 'Logging status unavailable'
      : 'Logging status loading...';
  const liveUpdatesStatus = getLiveUpdatesStatus(liveUpdates.status);

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  return (
    <div className="app-shell">
      {sidebarOpen ? (
        <button
          aria-label="Dismiss navigation overlay"
          className="sidebar-backdrop"
          type="button"
          onClick={() => setSidebarOpen(false)}
        />
      ) : null}
      <aside
        id={sidebarId}
        className={sidebarOpen ? 'sidebar sidebar-open' : 'sidebar'}
        aria-label="Primary"
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-copy">
            <p className="eyebrow">PlugCore</p>
            <div className="sidebar-brand-heading">
              <h1>Operator UI</h1>
            </div>
          </div>
          <p className="sidebar-tagline">
            Drop-in observability sidecar with live delivery, privacy, and event visibility.
          </p>
        </div>

        <nav className="sidebar-nav">
          <p className="sidebar-group-label">Overview</p>
          {NAV_ITEMS.filter((item) => item.group === 'overview').map((item) => (
            <NavLink key={item.to} end={item.end} to={item.to} className={linkClass} onClick={() => setSidebarOpen(false)}>
              {item.label}
            </NavLink>
          ))}

          <p className="sidebar-group-label">Runtime</p>
          {NAV_ITEMS.filter((item) => item.group === 'runtime').map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass} onClick={() => setSidebarOpen(false)}>
              {item.label}
            </NavLink>
          ))}

          <p className="sidebar-group-label">Configure</p>
          {NAV_ITEMS.filter((item) => item.group === 'configure').map((item) => (
            <NavLink key={item.to} to={item.to} className={linkClass} onClick={() => setSidebarOpen(false)}>
              {item.label}
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-progress sidebar-panel">
            <div className="sidebar-progress-header">
              <div>
                <p className="sidebar-status-label">Setup Progress</p>
                <strong>Your setup is {setupProgress.percentComplete}% complete</strong>
              </div>
              <Badge tone={setupProgress.percentComplete === 100 ? 'success' : 'info'}>
                {setupProgress.completedCount}/{setupProgress.totalCount}
              </Badge>
            </div>
            <div
              aria-label={`Setup progress ${setupProgress.percentComplete}% complete`}
              aria-valuemax={100}
              aria-valuemin={0}
              aria-valuenow={setupProgress.percentComplete}
              className="progress-bar"
              role="progressbar"
            >
              <span className="progress-fill" style={{ width: `${setupProgress.percentComplete}%` }} />
            </div>
            {setupProgress.incompleteMilestones.length > 0 ? (
              <div className="stack-list progress-list">
                {setupProgress.incompleteMilestones.map((milestone) => (
                  <NavLink
                    key={milestone.id}
                    className="progress-link"
                    onClick={() => setSidebarOpen(false)}
                    to={milestone.route}
                  >
                    <strong>{milestone.label}</strong>
                    <span>{milestone.summary}</span>
                  </NavLink>
                ))}
              </div>
            ) : (
              <p className="sidebar-progress-copy">
                Core onboarding steps are complete. Use the dashboard and capabilities catalog to keep refining delivery and visibility.
              </p>
            )}
          </div>

          <div className="sidebar-callout sidebar-panel">
            <p className="sidebar-callout-title">Compatibility Alias</p>
            <p>
              `/ui-legacy` now points to the React app too, so older links still land on the migrated interface.
            </p>
          </div>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <button
            className="menu-button"
            type="button"
            aria-controls={sidebarId}
            aria-expanded={sidebarOpen}
            aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            ☰
          </button>

          <div aria-live="polite" className="topbar-status">
            <span className="topbar-chip">{healthStatus}</span>
            <span className="topbar-chip">{loggingStatus}</span>
            {liveUpdatesStatus ? <span className="topbar-chip">{liveUpdatesStatus}</span> : null}
          </div>

          <div className="topbar-actions">
            {learnContext ? (
              <>
                <Link className="topbar-link" to={learnContext.tutorialTo}>
                  Guide: {learnContext.tutorialLabel}
                </Link>
                <Link className="topbar-link" to={learnContext.apiTo}>
                  {learnContext.apiLabel}
                </Link>
              </>
            ) : null}
            <a className="topbar-link" href="/api-docs">
              API Docs
            </a>
          </div>
        </header>

        <div className="page-shell">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
