import { useEffect, useRef } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import {
  AdminAuthAction,
} from './components/admin-auth.js';
import {
  useCapabilitiesQuery,
  useConfigQuery,
  useHealthQuery,
  useLoggingPluginQuery,
  useRulesQuery,
} from './hooks/use-operator-data.js';
import { formatUptime } from './lib/format.js';
import { getPageLearnContext } from './lib/learn.js';
import { buildSetupProgress } from './lib/setup-progress.js';
import {
  getOperatorContextualNav,
  getOperatorPrimaryNavDefinition,
  getOperatorRouteDefinition,
  OPERATOR_NAV_GROUPS,
  OPERATOR_PRIMARY_NAV_ITEMS,
} from './navigation-model.js';
import { useOperatorUiState } from './lib/ui-state.js';

function contextualLinkClass({ isActive }: { isActive: boolean }): string {
  return isActive ? 'contextual-subnav-link contextual-subnav-link-active' : 'contextual-subnav-link';
}

function primaryLinkClass(isActive: boolean): string {
  return isActive ? 'nav-link nav-link-active' : 'nav-link';
}

function getTopbarHealthStatus(uptime: number | null | undefined): string {
  if (typeof uptime === 'number') {
    return `Admin up ${formatUptime(uptime)}`;
  }

  return 'Admin loading';
}

function getLiveUpdatesStatus(status: ReturnType<typeof useOperatorUiState>['liveUpdates']['status']): string | null {
  if (status === 'reconnecting') {
    return 'Live updates reconnecting';
  }

  if (status === 'unsupported') {
    return 'Live updates unavailable';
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
  const setupProgress = buildSetupProgress({
    config: configQuery.data,
    rules: rulesQuery.data,
    capabilities: capabilitiesQuery.data,
  });
  const learnContext = getPageLearnContext(location.pathname);
  const activeRoute = getOperatorRouteDefinition(location.pathname);
  const activePrimaryRoute = getOperatorPrimaryNavDefinition(location.pathname);
  const contextualNav = getOperatorContextualNav(location.pathname);
  const primaryNavSections = OPERATOR_NAV_GROUPS
    .map((group) => ({
      ...group,
      items: OPERATOR_PRIMARY_NAV_ITEMS.filter((item) => item.group === group.key),
    }))
    .filter((group) => group.items.length > 0);
  const sidebarId = 'operator-primary-sidebar';
  const healthStatus = healthQuery.data
    ? getTopbarHealthStatus(healthQuery.data.uptime)
    : healthQuery.isError
      ? 'Admin unavailable'
      : getTopbarHealthStatus(undefined);
  const loggingStatus = pluginQuery.data
    ? pluginQuery.data.enabled
      ? 'Logging active'
      : 'Logging disabled'
    : pluginQuery.isError
      ? 'Logging unavailable'
      : 'Logging loading';
  const liveUpdatesStatus = getLiveUpdatesStatus(liveUpdates.status);
  const setupProgressLabel = setupProgress.completedCount >= setupProgress.totalCount
    ? 'Complete'
    : `${setupProgress.completedCount}/${setupProgress.totalCount} complete`;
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
      const firstFocusable = sidebarRef.current?.querySelector<HTMLElement>('.nav-link, button, a[href]');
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
        aria-label="Primary navigation"
        ref={sidebarRef}
      >
        <div className="sidebar-brand">
          <div className="sidebar-brand-row">
            <p className="eyebrow type-role-label">PlugCore</p>
          </div>
          <div className="sidebar-brand-copy">
            <h1 className="type-role-section">Operator UI</h1>
          </div>
          <p className="sidebar-tagline">
            Observe traffic, shape logs, and ship them from one workspace.
          </p>
        </div>

        <nav className="sidebar-nav">
          {primaryNavSections.map((group) => (
            <div key={group.key} className="sidebar-nav-section" data-nav-group={group.key}>
              <p className="sidebar-group-label">{group.label}</p>
              <div className="sidebar-nav-links">
                {group.items.map((item) => {
                  const isActive = activePrimaryRoute?.path === item.path;

                  return (
                    <Link
                    key={item.path}
                    to={item.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={primaryLinkClass(isActive)}
                    onClick={() => closeSidebar()}
                  >
                    <span className="nav-link-label">{item.navLabel}</span>
                    {item.path === '/setup' ? (
                      <span aria-hidden="true" className="nav-link-meta">{setupProgressLabel}</span>
                    ) : null}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>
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
              <span className="topbar-kicker type-role-label">Runtime</span>
              <div className="topbar-status-list">
                <span className="topbar-status-item">{healthStatus}</span>
                <span className="topbar-status-item">{loggingStatus}</span>
                {liveUpdatesStatus ? (
                  <span className="topbar-status-item topbar-status-item-muted">{liveUpdatesStatus}</span>
                ) : null}
              </div>
            </div>

            <div className="topbar-context">
              <span className="topbar-kicker type-role-label">Current job</span>
              <p className="topbar-context-copy type-role-meta">
                {activeRoute?.purpose ?? 'Navigate the operator workspace'}
              </p>
            </div>
          </div>

          <div className="topbar-actions">
            <AdminAuthAction />
            {learnContext ? (
              <Link className="topbar-link topbar-link-context" title={learnContext.helpLabel} to={learnContext.helpTo}>
                Open help
              </Link>
            ) : null}
            <a className="topbar-link topbar-link-utility" href="/api-docs">
              API docs
            </a>
          </div>
        </header>

        {contextualNav ? (
          <div className="contextual-subnav-shell">
            <p className="contextual-subnav-label type-role-label">{contextualNav.definition.label}</p>
            <nav aria-label={contextualNav.definition.ariaLabel} className="contextual-subnav">
              {contextualNav.items.map((item) => (
                <NavLink
                  key={item.path}
                  end={item.end}
                  to={item.path}
                  className={contextualLinkClass}
                >
                  <span className="contextual-subnav-link-label">{item.navLabel}</span>
                </NavLink>
              ))}
            </nav>
          </div>
        ) : null}

        <div className="page-shell" data-route-template={activeRoute?.template}>
          <Outlet />
        </div>
      </main>
    </div>
  );
}
