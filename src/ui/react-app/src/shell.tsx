import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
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

const NAV_GROUPS = [
  { key: 'overview', label: 'Overview' },
  { key: 'runtime', label: 'Runtime' },
  { key: 'configure', label: 'Configure' },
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
  const menuButtonRef = useRef<HTMLButtonElement | null>(null);
  const sidebarRef = useRef<HTMLElement | null>(null);
  const restoreMenuFocusRef = useRef(false);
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
  const setupWizardRoute = '/setup';
  const setupStatusLabel = `Setup: ${setupProgress.completedCount}/${setupProgress.totalCount}`;
  const closeSidebar = (options?: { restoreFocus?: boolean }) => {
    restoreMenuFocusRef.current = options?.restoreFocus ?? false;
    setSidebarOpen(false);
  };

  const toggleSidebar = () => {
    if (sidebarOpen) {
      closeSidebar({ restoreFocus: false });
      return;
    }

    restoreMenuFocusRef.current = false;
    setSidebarOpen(true);
  };

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen) {
      return undefined;
    }

    const previousOverflow = document.body.style.overflow;
    const focusSidebar = window.requestAnimationFrame(() => {
      const firstFocusable = sidebarRef.current?.querySelector<HTMLElement>('.nav-link, .progress-link, button, a[href]');
      firstFocusable?.focus();
    });
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') {
        return;
      }

      event.preventDefault();
      restoreMenuFocusRef.current = true;
      setSidebarOpen(false);
    };

    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.cancelAnimationFrame(focusSidebar);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [sidebarOpen]);

  useEffect(() => {
    if (!sidebarOpen && restoreMenuFocusRef.current) {
      restoreMenuFocusRef.current = false;
      menuButtonRef.current?.focus();
    }
  }, [sidebarOpen]);

  return (
    <div className="app-shell">
      {sidebarOpen ? (
        <button
          aria-label="Dismiss navigation overlay"
          className="sidebar-backdrop"
          type="button"
          onClick={() => closeSidebar({ restoreFocus: true })}
        />
      ) : null}
      <aside
        id={sidebarId}
        className={sidebarOpen ? 'sidebar sidebar-open' : 'sidebar'}
        aria-label="Primary"
        ref={sidebarRef}
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <p className="eyebrow">PlugCore</p>
            <span className="sidebar-brand-badge">/ui</span>
          </div>
          <div className="sidebar-brand-copy">
            <h1>Operator UI</h1>
          </div>
          <p className="sidebar-tagline">
            Live delivery, privacy, and event visibility for the sidecar you are operating right now.
          </p>
        </div>

        <nav className="sidebar-nav">
          {NAV_GROUPS.map((group) => (
            <div key={group.key} className="sidebar-nav-section">
              <p className="sidebar-group-label">{group.label}</p>
              <div className="sidebar-nav-links">
                {NAV_ITEMS.filter((item) => item.group === group.key).map((item) => (
                  <NavLink
                    key={item.to}
                    end={item.end}
                    to={item.to}
                    className={linkClass}
                    onClick={() => closeSidebar()}
                  >
                    {item.label}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="sidebar-foot">
          <div className="sidebar-setup-line">
            <span className="sidebar-setup-label">{setupStatusLabel}</span>
            <NavLink
              className="sidebar-setup-link"
              onClick={() => closeSidebar()}
              to={setupWizardRoute}
            >
              Setup wizard
            </NavLink>
          </div>
          <p className="sidebar-footnote">
            <span className="sidebar-callout-title">Compatibility Alias</span>
            `/ui-legacy` opens this same React interface, so older bookmarks still land in the migrated UI.
          </p>
        </div>
      </aside>

      <main className="main-shell">
        <header className="topbar">
          <div className="topbar-leading">
            <button
              className="menu-button"
              type="button"
              aria-controls={sidebarId}
              aria-expanded={sidebarOpen}
              aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
              ref={menuButtonRef}
              onClick={toggleSidebar}
            >
              ☰
            </button>

            <div aria-live="polite" className="topbar-status">
              <span className="topbar-status-item">{healthStatus}</span>
              <span aria-hidden="true" className="topbar-status-separator">/</span>
              <span className="topbar-status-item">{loggingStatus}</span>
              {liveUpdatesStatus ? (
                <>
                  <span aria-hidden="true" className="topbar-status-separator">/</span>
                  <span className="topbar-status-item topbar-status-item-muted">{liveUpdatesStatus}</span>
                </>
              ) : null}
            </div>
          </div>

          <div className="topbar-actions">
            {learnContext ? (
              <>
                <Link className="topbar-link topbar-link-context" to={learnContext.tutorialTo}>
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
