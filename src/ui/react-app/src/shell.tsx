import { useEffect, type JSX } from 'react';
import { MenuIcon } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { AdminAuthAction } from './components/admin-auth.js';
import { AetherosLogo, AetherosWordmark } from './components/logo.js';
import { Button } from './components/ui.js';
import { Button as ShadcnButton } from './components/ui/button.js';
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
  useSetLoggingPluginEnabledMutation,
} from './hooks/use-operator-data.js';
import { readApiErrorMessage } from './lib/api.js';
import { formatUptime } from './lib/format.js';
import { getPageLearnContext } from './lib/learn.js';
import { buildSetupProgress } from './lib/setup-progress.js';
import { useToast } from './lib/toast-context.js';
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
  'topbar-link inline-flex h-7 shrink-0 items-center justify-center rounded-md border border-transparent bg-transparent px-2.5 text-xs font-medium tracking-[-0.01em] text-[var(--text-muted)] no-underline transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]',
  SHELL_FOCUS_CLASS,
);

function TopbarSeparator({ className }: { className?: string }): JSX.Element {
  return <div className={cn("h-4 w-px bg-[var(--border-subtle)] mx-1", className)} aria-hidden="true" />;
}

function StatusIndicator({ status, muted = false }: { status: string; muted?: boolean }): JSX.Element | null {
  if (!status) return null;
  
  return (
    <div className={cn(
      "flex items-center gap-1.5 text-[0.75rem] font-medium tracking-tight transition-colors",
      muted ? "text-[var(--text-muted)]" : "text-[var(--text-soft)]"
    )}>
      <span className={cn(
        "size-1.5 rounded-full",
        muted ? "bg-[var(--text-muted)] opacity-40" : "bg-emerald-500 shadow-[0_0_6px_rgba(16,185,129,0.3)]"
      )} />
      {status}
    </div>
  );
}

// Sidebar-specific constants
const NAV_GROUP_LABEL_CLASS =
  'sidebar-group-label m-0 px-2 text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[var(--text-sidebar-muted)] opacity-60';

function navItemClass(isActive: boolean): string {
  return cn(
    'nav-link group flex min-h-[1.85rem] w-full items-center rounded-[var(--radius-xs)] px-2 text-[0.84rem] font-[500] leading-[1.2] tracking-[-0.01em] no-underline transition-[background-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)]',
    SHELL_FOCUS_CLASS,
    isActive
      ? 'nav-link-active bg-[var(--surface-accent)] text-[var(--accent-deep)] font-[580]'
      : 'text-[var(--text-sidebar-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-sidebar)]',
  );
}

function contextualLinkClass({ isActive }: { isActive: boolean }): string {
  return cn(
    'contextual-subnav-link relative inline-flex h-full shrink-0 items-center border-b-2 -mb-px px-1 text-[0.85rem] font-medium transition-colors',
    SHELL_FOCUS_CLASS,
    isActive
      ? 'contextual-subnav-link-active border-[var(--text)] text-[var(--text)]'
      : 'border-transparent text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text)]',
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
  const isSetupComplete = setupProgressLabel === 'Complete';

  return (
    <div className="flex h-full min-h-0 flex-col gap-0">
      {/* Brand block — compact, product-like */}
      <div className="sidebar-brand flex items-center pb-4">
        <AetherosWordmark className="h-12 w-auto text-[var(--text-sidebar)]" />
      </div>

      <div className="mb-3 h-px bg-[var(--border-subtle)]" />

      {/* Primary navigation */}
      <nav
        aria-label={navLabel}
        className={cn('sidebar-nav flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto', SHELL_SCROLLBAR_CLASS)}
      >
        {primaryNavSections.map((group) => (
          <div key={group.key} className="sidebar-nav-section flex flex-col gap-0.5" data-nav-group={group.key}>
            <p className={NAV_GROUP_LABEL_CLASS}>{group.label}</p>
            <div className="sidebar-nav-links flex flex-col gap-px">
              {group.items.map((item) => {
                const isActive = activePrimaryPath === item.path;
                const isSetup = item.path === '/setup';

                return (
                  <Link
                    key={item.path}
                    to={item.path}
                    aria-current={isActive ? 'page' : undefined}
                    className={navItemClass(isActive)}
                    onClick={onNavigate}
                  >
                    <span className="nav-link-label min-w-0 flex-1 truncate">{item.navLabel}</span>
                    {isSetup ? (
                      <span
                        aria-hidden="true"
                        className={cn(
                          'ml-1.5 shrink-0 rounded-[2px] px-1 py-px text-[0.6rem] font-semibold uppercase tracking-[0.07em] leading-[1.4]',
                          isSetupComplete
                            ? 'bg-[var(--success-soft)] text-[var(--success)]'
                            : 'bg-[var(--surface-muted)] text-[var(--text-sidebar-muted)]',
                        )}
                      >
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
  const { pushToast } = useToast();
  const location = useLocation();
  const healthQuery = useHealthQuery();
  const configQuery = useConfigQuery();
  const pluginQuery = useLoggingPluginQuery();
  const rulesQuery = useRulesQuery();
  const capabilitiesQuery = useCapabilitiesQuery();
  const loggingToggleMutation = useSetLoggingPluginEnabledMutation();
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
  const loggingToggleLabel = pluginQuery.data
    ? pluginQuery.data.enabled
      ? 'Disable logging'
      : 'Enable logging'
    : pluginQuery.isError
      ? 'Control unavailable'
      : 'Loading control';
  const liveUpdatesStatus = getLiveUpdatesStatus(liveUpdates.status);
  const setupProgressLabel = setupProgress.completedCount >= setupProgress.totalCount
    ? 'Complete'
    : `${setupProgress.completedCount}/${setupProgress.totalCount} complete`;

  useEffect(() => {
    setSidebarOpen(false);
  }, [location.pathname, setSidebarOpen]);

  const handleLoggingToggle = async (): Promise<void> => {
    if (!pluginQuery.data) {
      return;
    }

    const nextEnabled = !pluginQuery.data.enabled;
    const response = await loggingToggleMutation.mutateAsync(nextEnabled);

    if (!response.ok) {
      pushToast(
        readApiErrorMessage(response.body) ?? `Failed to ${nextEnabled ? 'enable' : 'disable'} logging`,
        'error',
      );
      return;
    }

    pushToast(`Logging ${nextEnabled ? 'enabled' : 'disabled'}.`, 'success');
  };

  return (
    <Sheet open={sidebarOpen} onOpenChange={setSidebarOpen}>
      <div className="app-shell min-h-screen bg-transparent lg:grid lg:grid-cols-[var(--sidebar-width)_minmax(0,1fr)]" data-slot="app-shell">
        <aside
          className="sidebar hidden min-h-screen flex-col border-r border-[var(--bg-sidebar-border)] bg-[linear-gradient(180deg,hsl(0_0%_100%_/_0.86)_0%,var(--bg-sidebar)_100%)] px-4 py-4 text-[var(--text-sidebar)] lg:flex"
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
            className="topbar sticky top-0 z-[18] flex h-12 w-full items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-topbar)]/80 px-3 backdrop-blur-md lg:px-4"
            data-slot="shell-topbar"
          >
            {/* Left: Mobile Trigger & Page Context */}
            <div className="flex min-w-0 shrink-0 items-center gap-3">
              <div className="flex shrink-0 items-center lg:hidden">
                <SheetTrigger asChild>
                  <ShadcnButton
                    aria-controls="operator-mobile-navigation"
                    aria-expanded={sidebarOpen}
                    aria-label={sidebarOpen ? 'Close navigation' : 'Open navigation'}
                    className="size-7 rounded-md text-[var(--text-muted)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]"
                    size="icon-sm"
                    variant="ghost"
                  >
                    <MenuIcon className="size-4" />
                  </ShadcnButton>
                </SheetTrigger>
              </div>

              {activeRoute ? (
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="truncate text-sm font-semibold tracking-tight text-[var(--text)]">
                    {activeRoute.navLabel}
                  </span>
                  {activeRoute.purpose ? (
                    <>
                      <span className="text-[var(--border-subtle)]" aria-hidden="true">/</span>
                      <span className="truncate text-sm text-[var(--text-muted)]">
                        {activeRoute.purpose}
                      </span>
                    </>
                  ) : null}
                </div>
              ) : null}
            </div>

            {/* Right: Status & Utilities */}
            <div className="flex shrink-0 items-center gap-3 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              
              {/* Status Cluster */}
              <div className="hidden items-center gap-3 md:flex">
                <StatusIndicator status={healthStatus} />
                <StatusIndicator status={loggingStatus} />
                <StatusIndicator status={liveUpdatesStatus || ''} muted />
              </div>

              <TopbarSeparator className="hidden md:block" />

              {/* Utility Actions */}
              <div className="flex items-center gap-1">
                <Button
                  busy={loggingToggleMutation.isPending}
                  className="h-7 px-2.5 py-0 text-xs"
                  disabled={!pluginQuery.data}
                  onClick={() => void handleLoggingToggle()}
                  tone={pluginQuery.data
                    ? pluginQuery.data.enabled
                      ? 'warning'
                      : 'success'
                    : 'ghost'}
                >
                  {loggingToggleMutation.isPending
                    ? pluginQuery.data?.enabled
                      ? 'Disabling logging...'
                      : 'Enabling logging...'
                    : loggingToggleLabel}
                </Button>
                <AdminAuthAction />
                {learnContext ? (
                  <Link
                    className={TOPBAR_LINK_CLASS}
                    title={learnContext.helpLabel}
                    to={learnContext.helpTo}
                  >
                    Help
                  </Link>
                ) : null}
                <a 
                  className={TOPBAR_LINK_CLASS} 
                  href="/api-docs"
                >
                  Docs
                </a>
                <TopbarSeparator className="hidden md:block ml-2 mr-3" />
                <AetherosLogo className="hidden md:block size-12 opacity-80" />
              </div>
            </div>
          </header>

          {contextualNav ? (
            <div
              className="contextual-subnav-shell flex h-11 min-w-0 items-center gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg)] px-[var(--shell-inline-padding)] sm:gap-5"
              data-slot="contextual-subnav"
            >
              <div className="hidden shrink-0 items-center gap-5 sm:flex">
                <p className="whitespace-nowrap text-[0.85rem] font-medium text-[var(--text-muted)]">
                  {contextualNav.definition.label}
                </p>
                <div className="h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />
              </div>
              <nav
                aria-label={contextualNav.definition.ariaLabel}
                className={cn('contextual-subnav flex h-full min-w-0 flex-nowrap items-center gap-6 overflow-x-auto', SHELL_SCROLLBAR_CLASS)}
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
            <SheetDescription>Navigate between Aetheros operator routes and workspaces.</SheetDescription>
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
