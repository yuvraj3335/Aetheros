import { useEffect } from 'react';
import { MenuIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AdminAuthAction } from './components/admin-auth.js';
import { Button } from './components/ui/button.js';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from './components/ui/sheet.js';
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
import { EYEBROW_CLASS, LABEL_TEXT_CLASS, META_TEXT_CLASS, SECTION_TITLE_CLASS } from './lib/ui-classnames.js';
import { cn } from './lib/utils.js';
import {
  getOperatorContextualNav,
  getOperatorPrimaryNavDefinition,
  getOperatorRouteDefinition,
  OPERATOR_NAV_GROUPS,
  OPERATOR_PRIMARY_NAV_ITEMS,
} from './navigation-model.js';
import { useOperatorUiState } from './lib/ui-state.js';

const SHELL_SCROLLBAR_CLASS = '[scrollbar-width:none] [&::-webkit-scrollbar]:hidden';
const SHELL_FOCUS_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]';
const SR_ONLY_CLASS = 'absolute -m-px size-px overflow-hidden whitespace-nowrap border-0 p-0 [clip:rect(0,0,0,0)]';
const TOPBAR_LINK_CLASS = cn(
  'topbar-link inline-flex h-8 shrink-0 items-center rounded-[var(--radius-xs)] border border-transparent bg-transparent px-3 text-[0.85rem] font-medium tracking-[-0.01em] text-[var(--text-muted)] no-underline transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
  SHELL_FOCUS_CLASS,
);

function contextualLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'contextual-subnav-link inline-flex min-h-[1.7rem] shrink-0 items-center rounded-[var(--radius-xs)] border px-4 py-2 text-[0.84rem] font-[560] leading-[1.14] tracking-[-0.01em] no-underline transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
    SHELL_FOCUS_CLASS,
    isActive
      ? 'contextual-subnav-link-active border-[var(--border)] bg-[var(--surface-muted)] text-[var(--text)]'
      : 'border-transparent text-[var(--text-muted)] hover:border-[var(--border-subtle)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
  );
}

function primaryLinkClass(isActive: boolean): string {
  return cn(
    'nav-link group grid min-h-[2.3rem] gap-1 rounded-r-[var(--radius-sm)] border-0 border-l-2 border-transparent bg-transparent py-2 pl-3 pr-3 text-left text-[0.93rem] font-semibold leading-[1.2] tracking-[-0.015em] no-underline transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
    SHELL_FOCUS_CLASS,
    isActive
      ? 'nav-link-active border-l-[var(--accent)] bg-[linear-gradient(90deg,hsl(212_82%_42%_/_0.1)_0%,transparent_72%)] text-[var(--text-sidebar)]'
      : 'text-[var(--text-sidebar-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-sidebar)]',
  );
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

function getStatusItemClassName(muted = false): string {
  return cn(
    'topbar-status-item inline-flex min-h-[1.1rem] shrink-0 items-center gap-2 whitespace-nowrap text-[var(--type-supporting-meta)] font-[var(--weight-role-meta)] leading-[1.18] tracking-[-0.01em] before:size-[0.45rem] before:rounded-full before:bg-current before:content-[""]',
    muted
      ? 'topbar-status-item-muted text-[var(--text-muted)] before:opacity-20 before:shadow-none'
      : 'text-[var(--text-soft)] before:opacity-50 before:shadow-[0_0_0_0.22rem_hsl(210_34%_97%)]',
  );
}

function ShellSidebarContent({
  activePrimaryPath,
  navLabel,
  onNavigate,
  primaryNavSections,
  setupProgressLabel,
}: {
  activePrimaryPath?: string;
  navLabel: string;
  onNavigate?: () => void;
  primaryNavSections: Array<{
    key: string;
    label: string;
    items: Array<{
      path: string;
      navLabel: string;
    }>;
  }>;
  setupProgressLabel: string;
}): JSX.Element {
  return (
    <div className="flex h-full min-h-0 flex-col gap-4">
      <div className="sidebar-brand grid gap-3 border-b border-[var(--border-subtle)] pb-4">
        <div className="sidebar-brand-row flex items-center gap-2">
          <p className={cn(EYEBROW_CLASS, 'text-[var(--text-sidebar-muted)]')}>PlugCore</p>
        </div>
        <div className="sidebar-brand-copy min-w-0">
          <h1 className={cn(SECTION_TITLE_CLASS, 'text-[var(--text-sidebar)]')}>Operator UI</h1>
        </div>
        <p className="sidebar-tagline m-0 hidden max-w-[13rem] text-[0.84rem] leading-[1.62] text-[var(--text-sidebar-muted)] lg:block">
          Observe traffic, shape logs, and ship them from one workspace.
        </p>
      </div>

      <nav
        aria-label={navLabel}
        className={cn('sidebar-nav flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto pr-1', SHELL_SCROLLBAR_CLASS)}
      >
        {primaryNavSections.map((group) => (
          <div key={group.key} className="sidebar-nav-section grid gap-2" data-nav-group={group.key}>
            <p className="sidebar-group-label m-0 text-[0.69rem] font-semibold uppercase text-[var(--text-sidebar-muted)] tracking-[0.12em]">{group.label}</p>
            <div className="sidebar-nav-links grid gap-0">
              {group.items.map((item) => {
                const isActive = activePrimaryPath === item.path;

                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={primaryLinkClass(isActive)}
                    onClick={onNavigate}
                  >
                    <span className="nav-link-label block">{item.navLabel}</span>
                    {item.path === '/setup' ? (
                      <span aria-hidden="true" className="nav-link-meta text-[var(--text-sidebar-muted)] tracking-[0.08em] uppercase">
                        {setupProgressLabel}
                      </span>
                    ) : null}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </div>
  );
}

export function AppShell(): JSX.Element {
  const { liveUpdates, sidebarOpen, setSidebarOpen } = useOperatorUiState();
  const location = useLocation();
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

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  return (
    <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <div className="app-shell min-h-screen bg-transparent lg:grid lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]" data-slot="app-shell">
        <aside
          className="sidebar hidden min-h-screen flex-col gap-4 border-r border-[var(--bg-sidebar-border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.86)_0%,var(--bg-sidebar)_100%)] px-4 py-5 text-[var(--text-sidebar)] lg:flex"
          data-slot="primary-sidebar"
        >
          <ShellSidebarContent
            activePrimaryPath={activePrimaryRoute?.path}
            navLabel="Primary navigation"
            primaryNavSections={primaryNavSections}
            setupProgressLabel={setupProgressLabel}
          />
        </aside>

        <main className="main-shell flex min-h-screen min-w-0 flex-col bg-transparent">
          <header
            className="topbar sticky top-0 z-[18] flex flex-col gap-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)] px-[var(--shell-inline-padding)] py-1.5 backdrop-blur-[14px] sm:gap-2 lg:h-[40px] lg:flex-row lg:items-center lg:justify-between lg:gap-3"
            data-slot="shell-topbar"
          >
            <div className="topbar-leading flex min-w-0 flex-col gap-1.5 lg:flex-1 lg:flex-row lg:items-center lg:gap-3">
              <SheetTrigger asChild>
                <Button
                  aria-controls="operator-mobile-navigation"
                  aria-expanded={sidebarOpen}
                  aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
                  className="menu-button size-9 rounded-[var(--radius-sm)] border-[var(--border-subtle)] bg-[var(--bg-panel)] px-0 py-0 text-[var(--text-soft)] shadow-none hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)] lg:hidden"
                  size="icon-sm"
                  type="button"
                  variant="ghost"
                >
                  <MenuIcon />
                </Button>
              </SheetTrigger>

              <div aria-live="polite" className="topbar-status flex min-w-0 items-center gap-2 text-[var(--text-muted)] lg:flex-1">
                <span className={cn(LABEL_TEXT_CLASS, 'hidden shrink-0 text-[var(--text-muted)] sm:inline-flex')}>
                  Runtime
                </span>
                <div className={cn('topbar-status-list flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto', SHELL_SCROLLBAR_CLASS)}>
                  <span className={getStatusItemClassName()}>{healthStatus}</span>
                  <span className={getStatusItemClassName()}>{loggingStatus}</span>
                  {liveUpdatesStatus ? (
                    <span className={getStatusItemClassName(true)}>{liveUpdatesStatus}</span>
                  ) : null}
                </div>
              </div>

              <div
                className="topbar-context hidden min-w-0 items-center gap-2 border-l border-[var(--border-subtle)] pl-3 lg:flex lg:flex-[0_1_19rem]"
                data-slot="topbar-context"
              >
                <span className={cn(LABEL_TEXT_CLASS, 'shrink-0 text-[var(--text-muted)]')}>
                  Current job
                </span>
                <p className={cn(META_TEXT_CLASS, 'm-0 min-w-0 flex-1 truncate text-[var(--text)]')}>
                  {activeRoute?.purpose ?? 'Navigate the operator workspace'}
                </p>
              </div>
            </div>

            <div className={cn('topbar-actions flex w-full flex-nowrap items-center gap-1.5 overflow-x-auto pb-1 sm:gap-2 sm:pb-0 lg:w-auto lg:min-w-0 lg:justify-end lg:pb-0', SHELL_SCROLLBAR_CLASS)}>
              <AdminAuthAction />
              {learnContext ? (
                <Link
                  className={cn(TOPBAR_LINK_CLASS, 'topbar-link-context text-[var(--text-soft)]')}
                  title={learnContext.helpLabel}
                  to={learnContext.helpTo}
                >
                  Open help
                </Link>
              ) : null}
              <a className={cn(TOPBAR_LINK_CLASS, 'topbar-link-utility')} href="/api-docs">
                API docs
              </a>
            </div>
          </header>

          {contextualNav ? (
            <div
              className="contextual-subnav-shell flex min-w-0 items-center gap-2 border-b border-[var(--border-subtle)] bg-[hsl(0_0%_100%_/_0.9)] px-[var(--shell-inline-padding)] py-1.5 sm:gap-3 lg:h-[50px]"
              data-slot="contextual-subnav"
            >
              <p className={cn(LABEL_TEXT_CLASS, 'hidden shrink-0 whitespace-nowrap text-[var(--text-muted)] sm:block')}>
                {contextualNav.definition.label}
              </p>
              <nav
                aria-label={contextualNav.definition.ariaLabel}
                className={cn('contextual-subnav flex min-w-0 flex-nowrap items-center gap-2 overflow-x-auto', SHELL_SCROLLBAR_CLASS)}
              >
                {contextualNav.items.map((item) => (
                  <NavLink
                    key={item.path}
                    end={item.end}
                    to={item.path}
                    className={contextualLinkClass}
                  >
                    <span className="contextual-subnav-link-label whitespace-nowrap">{item.navLabel}</span>
                  </NavLink>
                ))}
              </nav>
            </div>
          ) : null}

          <div className="flex-1 px-[var(--shell-inline-padding)] py-4 min-[721px]:py-6" data-route-template={activeRoute?.template}>
            <Outlet />
          </div>
        </main>

        <SheetContent
          id="operator-mobile-navigation"
          className="border-r-[var(--bg-sidebar-border)] bg-[var(--bg-sidebar)] p-0 text-[var(--text-sidebar)] backdrop-blur-[18px] lg:hidden"
          side="left"
        >
          <SheetHeader className={SR_ONLY_CLASS}>
            <SheetTitle>Primary navigation</SheetTitle>
            <SheetDescription>Navigate between PlugCore operator routes and workspaces.</SheetDescription>
          </SheetHeader>
          <div className="flex h-full min-h-0 flex-col overflow-hidden px-4 py-4">
            <ShellSidebarContent
              activePrimaryPath={activePrimaryRoute?.path}
              navLabel="Mobile primary navigation"
              onNavigate={() => setSidebarOpen(false)}
              primaryNavSections={primaryNavSections}
              setupProgressLabel={setupProgressLabel}
            />
          </div>
        </SheetContent>
      </div>
    </Sheet>
  );
}
