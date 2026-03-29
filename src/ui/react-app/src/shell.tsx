import { NavLink, Outlet } from 'react-router-dom';
import { Badge } from './components/ui.js';
import {
  useCapabilitiesQuery,
  useConfigQuery,
  useHealthQuery,
  useLoggingPluginQuery,
  useRulesQuery,
} from './hooks/use-operator-data.js';
import { formatUptime } from './lib/format.js';
import { buildSetupProgress } from './lib/setup-progress.js';
import { useOperatorUiState } from './lib/ui-state.js';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', end: true, group: 'overview' },
  { to: '/capabilities', label: 'Capabilities', group: 'overview' },
  { to: '/setup', label: 'Setup', group: 'overview' },
  { to: '/recipes', label: 'Recipes', group: 'overview' },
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

export function AppShell(): JSX.Element {
  const { sidebarOpen, setSidebarOpen } = useOperatorUiState();
  const healthQuery = useHealthQuery();
  const configQuery = useConfigQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const capabilitiesQuery = useCapabilitiesQuery();
  const setupProgress = buildSetupProgress({
    config: configQuery.data,
    rules: rulesQuery.data,
    capabilities: capabilitiesQuery.data,
  });

  return (
    <div className="app-shell">
      <aside className={sidebarOpen ? 'sidebar sidebar-open' : 'sidebar'} aria-label="Primary">
        <div className="sidebar-brand">
          <div>
            <p className="eyebrow">PlugCore</p>
            <h1>Operator UI</h1>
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
          <div className="sidebar-progress">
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

          <div className="sidebar-callout">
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
            aria-label="Toggle navigation"
            onClick={() => setSidebarOpen(!sidebarOpen)}
          >
            ☰
          </button>

          <div className="topbar-status">
            <span>{healthQuery.data ? `Up ${formatUptime(healthQuery.data.uptime)}` : 'Admin status loading...'}</span>
            <span>{pluginQuery.data?.enabled ? 'Logging active' : 'Logging disabled'}</span>
          </div>

          <div className="topbar-actions">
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
