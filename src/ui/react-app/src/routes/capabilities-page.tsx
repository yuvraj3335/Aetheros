import { useEffect, useState, type JSX } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { DiscoveryPageTemplate } from '../components/page-templates.js';
import { Badge, Button, ButtonLink, EmptyState, PageHeader } from '../components/ui.js';
import { cn } from '../lib/format.js';
import { getCapabilityControlState } from '../lib/capability-controls.js';
import { getCapabilityAnchorId, getCategoryAnchorId } from '../lib/capability-help.js';
import type { CapabilitiesResponse } from '../types/api.js';
import {
  useApplyLoggingConfigMutation,
  useCapabilitiesQuery,
  useLoggingPluginQuery,
  useSetLoggingPluginEnabledMutation,
} from '../hooks/use-operator-data.js';
import { readApiErrorMessage } from '../lib/api.js';
import { getOperatorRouteLabel } from '../navigation-model.js';
import {
  BUTTON_ROW_CLASS,
  DISCOVERY_INLINE_META_CLASS,
} from '../lib/ui-classnames.js';
import { useOperatorUiState } from '../lib/ui-state.js';

// ─── Category → workflow mapping ───────────────────────────────────────────

interface CategoryWorkflowHint {
  primaryPath: string;
  primaryLabel: string;
  summary: string;
}

const CATEGORY_WORKFLOW_HINTS: Record<string, CategoryWorkflowHint> = {
  'guided-workflows': {
    primaryPath: '/setup',
    primaryLabel: 'Open Setup',
    summary: 'Start here when you want the safest first-run path instead of editing raw config.',
  },
  logging: {
    primaryPath: '/channels',
    primaryLabel: `Open ${getOperatorRouteLabel('/channels')}`,
    summary: 'Use the channel surface to compare the default and audit logging posture before fine-tuning rules.',
  },
  'local-outputs': {
    primaryPath: '/setup',
    primaryLabel: 'Open Setup',
    summary: 'Local outputs keep the five-minute path fast by confirming first evidence before remote delivery.',
  },
  'remote-delivery': {
    primaryPath: '/outputs',
    primaryLabel: `Open ${getOperatorRouteLabel('/outputs')}`,
    summary: 'Destination authoring owns HTTP, OTLP, and sink-backed delivery edits after the catalog tells you what ships.',
  },
  partners: {
    primaryPath: '/recipes',
    primaryLabel: `Browse ${getOperatorRouteLabel('/recipes')}`,
    summary: 'Partner paths are easiest to compare through scenario-backed recipes before committing to one workflow.',
  },
  routing: {
    primaryPath: '/rules',
    primaryLabel: `Open ${getOperatorRouteLabel('/rules')}`,
    summary: 'The dedicated Rules route owns route-specific logging behavior, match testing, and delivery overrides.',
  },
  security: {
    primaryPath: '/configuration',
    primaryLabel: `Open ${getOperatorRouteLabel('/configuration')}`,
    summary: 'Privacy, auth, and transport controls live best in the review surface where operators can inspect the full policy.',
  },
  enrichment: {
    primaryPath: '/processing',
    primaryLabel: `Open ${getOperatorRouteLabel('/processing')}`,
    summary: 'Processing owns enrichment profiles, templates, and built-in processors once past the first-run draft.',
  },
  audit: {
    primaryPath: '/channels',
    primaryLabel: `Open ${getOperatorRouteLabel('/channels')}`,
    summary: 'The channel comparison surface shows how audit posture diverges from the default logging path.',
  },
  durability: {
    primaryPath: '/spillover',
    primaryLabel: `Open ${getOperatorRouteLabel('/spillover')}`,
    summary: 'Recovery queue tooling owns spillover, replay, purge, and runtime intervention during downstream outages.',
  },
  operations: {
    primaryPath: '/events',
    primaryLabel: `Open ${getOperatorRouteLabel('/events')}`,
    summary: 'Runtime verification starts with live traffic evidence, then expands into metrics, alerts, and config history.',
  },
};

// ─── Layout constants ───────────────────────────────────────────────────────

const LEAD_CLASS =
  'border-b border-[var(--border-subtle)] px-[var(--route-content-inline)] py-4';

// Two-column workspace: 13rem fixed nav + flexible content
const WORKSPACE_CLASS =
  'grid gap-6 px-[var(--route-content-inline)] min-[1101px]:grid-cols-[13rem_minmax(0,1fr)] min-[1101px]:gap-10 min-[1101px]:items-start';

// Category sidebar nav — sticky on desktop
const CATEGORY_NAV_CLASS =
  'grid gap-1 min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.25rem)]';

// Horizontal scroll on mobile → vertical list on desktop
const CATEGORY_NAV_LIST_CLASS =
  'flex snap-x snap-mandatory gap-1 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[1101px]:grid min-[1101px]:gap-0 min-[1101px]:overflow-visible min-[1101px]:pb-0';

// Nav item: clean text row, no background by default
const CATEGORY_NAV_ITEM_CLASS =
  'group snap-start min-w-[9rem] rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left no-underline transition-colors duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 min-[1101px]:min-w-0';

const CATEGORY_NAV_ITEM_ACTIVE_CLASS =
  'bg-[var(--surface-accent-soft)] text-[var(--accent-deep)]';

// Category content area
const CATEGORY_WORKSPACE_CLASS = 'grid gap-6';

// Capability row list
const CAPABILITY_LIST_CLASS = 'grid gap-0';

// Row: content left | 8rem action rail right at desktop
const CAPABILITY_ROW_CLASS =
  'group grid items-start gap-4 border-t border-[var(--border-subtle)] py-4 first:border-t-0 first:pt-0 min-[1101px]:grid-cols-[minmax(0,1fr)_8rem]';

// Active deep-link highlight
const CAPABILITY_ROW_FOCUS_CLASS =
  'border-[var(--accent-border)] bg-[var(--surface-accent-soft)]';

// Right action rail — pt-0.5 aligns top with row title baseline
const CAPABILITY_ACTIONS_CLASS =
  'grid content-start gap-2 pt-0.5 min-[1101px]:pl-4';

// Quiet monospace capability ID
const ROUTE_LABEL_CLASS =
  'text-[0.7rem] font-[450] leading-none tracking-[0.01em] text-[var(--text-dim)] [font-family:var(--font-family-mono)] select-all';

// ─── Helpers ────────────────────────────────────────────────────────────────

function getCategoryFromHash(
  categories: CapabilitiesResponse['categories'],
  hash: string,
): {
  category: CapabilitiesResponse['categories'][number] | null;
  capabilityId: string | null;
} {
  const anchor = hash.startsWith('#') ? hash.slice(1) : hash;

  if (!anchor) {
    return { category: categories[0] ?? null, capabilityId: null };
  }

  const matchedCategory = categories.find(
    (c) => getCategoryAnchorId(c.id) === anchor,
  );
  if (matchedCategory) {
    return { category: matchedCategory, capabilityId: null };
  }

  for (const category of categories) {
    const matchedCapability = category.capabilities.find(
      (cap) => getCapabilityAnchorId(cap.id) === anchor,
    );
    if (matchedCapability) {
      return { category, capabilityId: matchedCapability.id };
    }
  }

  return { category: categories[0] ?? null, capabilityId: null };
}

function countCapabilities(
  categories: CapabilitiesResponse['categories'] | undefined,
): number {
  return categories?.reduce(
    (total, category) => total + category.capabilities.length,
    0,
  ) ?? 0;
}

function getCategoryWorkflowHint(categoryId: string): CategoryWorkflowHint {
  return CATEGORY_WORKFLOW_HINTS[categoryId] ?? {
    primaryPath: '/learn',
    primaryLabel: `Open ${getOperatorRouteLabel('/learn')}`,
    summary: 'Use the guides surface when a category does not have one obvious owner yet.',
  };
}

// ─── CapabilityDetail — collapsed by default, expands on demand ─────────────

function CapabilityDetail({
  help,
  details,
}: {
  help?: { whyItMatters: string; example: string };
  details: string[];
}): JSX.Element {
  const [open, setOpen] = useState(false);

  const hasContent = !!help || details.length > 0;
  if (!hasContent) return <></>;

  const hasExpandable = !!help?.example || details.length > 0;

  return (
    <div className="grid gap-1.5">
      {help?.whyItMatters ? (
        <p className="m-0 text-xs text-[var(--text-soft)] leading-relaxed">
          {help.whyItMatters}
        </p>
      ) : null}

      {hasExpandable ? (
        <>
          <button
            type="button"
            aria-expanded={open}
            onClick={() => { setOpen((v) => !v); }}
            className={cn(
              'w-fit cursor-pointer appearance-none border-0 bg-transparent p-0 text-xs font-medium text-[var(--text-soft)] no-underline',
              'transition-colors duration-[var(--motion-fast)] hover:text-[var(--accent-deep)]',
              'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 rounded-[2px]',
            )}
          >
            {open ? 'Less detail' : 'More detail'}
          </button>

          {open ? (
            <div className="mt-2 grid gap-3">
              {help?.example ? (
                <div className="grid gap-1">
                  <span className="text-[0.68rem] font-semibold uppercase tracking-[0.07em] text-[var(--text-dim)]">
                    Example
                  </span>
                  <p className="m-0 text-sm text-[var(--text-muted)] leading-relaxed">
                    {help.example}
                  </p>
                </div>
              ) : null}

              {details.length > 0 ? (
                <ul className="m-0 list-none grid gap-1 pl-0">
                  {details.map((detail) => (
                    <li
                      key={detail}
                      className="flex items-baseline gap-2 text-sm text-[var(--text-muted)] leading-relaxed"
                    >
                      <span
                        aria-hidden
                        className="shrink-0 select-none text-xs text-[var(--text-dim)]"
                      >
                        —
                      </span>
                      {detail}
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </div>
  );
}

// ─── Page ────────────────────────────────────────────────────────────────────

export function CapabilitiesPage(): JSX.Element {
  const capabilitiesQuery = useCapabilitiesQuery();
  const pluginQuery = useLoggingPluginQuery();
  const applyMutation = useApplyLoggingConfigMutation();
  const pluginToggleMutation = useSetLoggingPluginEnabledMutation();
  const { pushToast } = useOperatorUiState();
  const location = useLocation();
  const [pendingCapabilityId, setPendingCapabilityId] = useState<string | null>(null);

  const catalogUnavailable =
    capabilitiesQuery.failureCount > 0 && !capabilitiesQuery.data;
  const catalogLoading =
    !catalogUnavailable &&
    capabilitiesQuery.isLoading &&
    !capabilitiesQuery.data;
  const categories = capabilitiesQuery.data?.categories ?? [];
  const totalCapabilities = countCapabilities(categories);

  const selectedState = getCategoryFromHash(categories, location.hash);
  const selectedCategory = selectedState.category;
  const activeCapabilityId = selectedState.capabilityId;
  const pluginState = pluginQuery.data
    ? 'ready'
    : pluginQuery.isLoading
      ? 'loading'
      : 'unavailable';

  useEffect(() => {
    if (!location.hash || !capabilitiesQuery.data) return;
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ block: 'start', behavior: 'smooth' });
  }, [capabilitiesQuery.data, location.hash]);

  const toggleCapability = async (capabilityId: string, capabilityName: string): Promise<void> => {
    const control = getCapabilityControlState({
      capabilityId,
      capabilityName,
      plugin: pluginQuery.data,
      pluginState,
    });

    if (control.kind !== 'toggle' || !control.request) {
      pushToast('This capability is documentation-only for now.', 'info');
      return;
    }

    setPendingCapabilityId(capabilityId);
    try {
      const response = control.request.kind === 'plugin'
        ? await pluginToggleMutation.mutateAsync(control.request.nextEnabled)
        : await applyMutation.mutateAsync(control.request.payload);

      if (!response.ok) {
        pushToast(
          readApiErrorMessage(response.body) ?? control.errorMessage ?? `Failed to update ${capabilityName}.`,
          'error',
        );
        return;
      }

      pushToast(control.successMessage ?? `${capabilityName} updated.`, 'success');
    } finally {
      setPendingCapabilityId(null);
    }
  };

  return (
    <DiscoveryPageTemplate
      className="grid gap-6"
      header={(
        <PageHeader
          title="Capabilities"
          subtitle="Compare capabilities by product area and jump into the owning workflow."
          helpId="guided-setup"
        />
      )}
      lead={capabilitiesQuery.data ? (
        <section className={LEAD_CLASS} data-slot="catalog-lead">
          <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
            <dl className="flex items-center gap-0">
              <div className="grid gap-0.5 pr-5">
                <dt className={DISCOVERY_INLINE_META_CLASS}>Product areas</dt>
                <dd className="m-0 text-lg font-semibold tracking-tight text-[var(--text)] leading-none">
                  {categories.length}
                </dd>
              </div>
              <div
                aria-hidden
                className="mr-5 h-7 w-px shrink-0 bg-[var(--border-subtle)]"
              />
              <div className="grid gap-0.5">
                <dt className={DISCOVERY_INLINE_META_CLASS}>Capabilities</dt>
                <dd className="m-0 text-lg font-semibold tracking-tight text-[var(--text)] leading-none">
                  {totalCapabilities}
                </dd>
              </div>
            </dl>
            <div className={BUTTON_ROW_CLASS}>
              <ButtonLink size="sm" to="/setup">
                {`Open ${getOperatorRouteLabel('/setup')}`}
              </ButtonLink>
              <ButtonLink size="sm" tone="ghost" to="/recipes">
                {`Browse ${getOperatorRouteLabel('/recipes')}`}
              </ButtonLink>
            </div>
          </div>
        </section>
      ) : undefined}
      main={!capabilitiesQuery.data ? (
        <EmptyState
          actions={
            catalogUnavailable ? (
              <Button onClick={() => void capabilitiesQuery.refetch()}>
                Retry loading capabilities
              </Button>
            ) : undefined
          }
          title={
            catalogLoading
              ? 'Loading capability catalog.'
              : 'Capability catalog unavailable.'
          }
          message={
            catalogLoading
              ? 'Collecting the current workflow catalog and capability descriptions.'
              : 'Aetheros could not load the capability catalog. Check the admin API and retry.'
          }
          tone={catalogLoading ? 'loading' : 'error'}
        />
      ) : !selectedCategory ? (
        <EmptyState
          title="Capability catalog is empty."
          message="Aetheros did not return any capability categories. Reload the admin UI after the catalog is restored."
          tone="error"
        />
      ) : (
        <section className={WORKSPACE_CLASS} data-slot="capability-catalog">

          {/* ── Left: category navigator ──────────────────────────────────── */}
          <nav
            aria-label="Capability category navigator"
            className={CATEGORY_NAV_CLASS}
            data-slot="capability-category-nav"
          >
            {/* Section label */}
            <p className={cn(DISCOVERY_INLINE_META_CLASS, 'px-2.5 pb-1')}>
              Product areas
            </p>

            <div className={CATEGORY_NAV_LIST_CLASS} role="list">
              {categories.map((category) => {
                const isActive = selectedCategory.id === category.id;

                return (
                  <Link
                    key={category.id}
                    role="listitem"
                    aria-current={isActive ? 'location' : undefined}
                    className={cn(
                      CATEGORY_NAV_ITEM_CLASS,
                      isActive
                        ? CATEGORY_NAV_ITEM_ACTIVE_CLASS
                        : 'text-[var(--text-soft)]',
                    )}
                    to={{
                      pathname: '/capabilities',
                      hash: `#${getCategoryAnchorId(category.id)}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn(
                        'text-sm leading-snug',
                        isActive
                          ? 'font-semibold tracking-tight text-[var(--accent-deep)]'
                          : 'font-medium tracking-tight text-[var(--text-soft)]',
                      )}>
                        {category.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-[0.72rem] text-[var(--text-dim)]">
                        {category.capabilities.length}
                      </span>
                    </div>
                  </Link>
                );
              })}
            </div>
          </nav>

          {/* ── Right: selected category workspace ─────────────────────────── */}
          <section
            aria-labelledby={`${getCategoryAnchorId(selectedCategory.id)}-title`}
            className={cn(
              CATEGORY_WORKSPACE_CLASS,
              'scroll-mt-[calc(var(--sticky-top)+1rem)]',
            )}
            data-slot="capability-workspace"
            id={getCategoryAnchorId(selectedCategory.id)}
          >
            {/* Category header */}
            <header className="grid gap-1.5 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-start justify-between gap-4">
                <h2
                  className="m-0 text-base font-semibold tracking-tight text-[var(--text)]"
                  id={`${getCategoryAnchorId(selectedCategory.id)}-title`}
                >
                  {selectedCategory.name}
                </h2>
                <ButtonLink
                  className="shrink-0"
                  size="sm"
                  to={getCategoryWorkflowHint(selectedCategory.id).primaryPath}
                >
                  {getCategoryWorkflowHint(selectedCategory.id).primaryLabel}
                </ButtonLink>
              </div>
              {/* One-line description + quiet count */}
              <p className="m-0 max-w-[44rem] text-sm text-[var(--text-muted)] leading-relaxed">
                {selectedCategory.description}
              </p>
              <p className={cn(DISCOVERY_INLINE_META_CLASS, 'mt-0.5')}>
                {selectedCategory.capabilities.length} {selectedCategory.capabilities.length === 1 ? 'capability' : 'capabilities'}
              </p>
            </header>

            {/* Capability rows */}
            <div className={CAPABILITY_LIST_CLASS}>
              {selectedCategory.capabilities.map((capability) => {
                const hint = getCategoryWorkflowHint(selectedCategory.id);
                const control = getCapabilityControlState({
                  capabilityId: capability.id,
                  capabilityName: capability.name,
                  plugin: pluginQuery.data,
                  pluginState,
                });
                const isBusy = pendingCapabilityId === capability.id;

                return (
                  <article
                    key={capability.id}
                    className={cn(
                      CAPABILITY_ROW_CLASS,
                      'scroll-mt-[calc(var(--sticky-top)+1rem)]',
                      activeCapabilityId === capability.id &&
                        CAPABILITY_ROW_FOCUS_CLASS,
                    )}
                    data-slot="capability-row"
                    id={getCapabilityAnchorId(capability.id)}
                  >
                    {/* Main body */}
                    <div className="grid gap-2.5">
                      {/* Title + ID */}
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h3 className="m-0 text-sm font-semibold tracking-tight text-[var(--text)]">
                          {capability.name}
                        </h3>
                        <span className={ROUTE_LABEL_CLASS} title="Capability ID">
                          {capability.configHint ?? capability.id}
                        </span>
                      </div>

                      {/* Summary — single line of context */}
                      <p className="m-0 text-sm text-[var(--text-muted)] leading-relaxed">
                        {capability.summary}
                      </p>

                      {/* Progressive disclosure for details + why/example */}
                      <CapabilityDetail
                        help={capability.help}
                        details={capability.details}
                      />
                    </div>

                    {/* Action rail — badge + optional toggle + route link */}
                    <div className={CAPABILITY_ACTIONS_CLASS}>
                      <Badge tone={control.badgeTone}>{control.badgeLabel}</Badge>
                      {control.kind === 'readonly' && control.detail ? (
                        <p className="m-0 text-[0.72rem] text-[var(--text-dim)] leading-relaxed">
                          {control.detail}
                        </p>
                      ) : null}
                      {control.kind === 'toggle' ? (
                        <Button
                          aria-label={control.actionAriaLabel}
                          busy={isBusy}
                          size="sm"
                          tone="outline"
                          onClick={() => { void toggleCapability(capability.id, capability.name); }}
                        >
                          {control.actionLabel}
                        </Button>
                      ) : null}
                      <Link
                        className={cn(
                          'inline-flex items-center gap-1 text-xs font-medium leading-snug text-[var(--text-soft)] no-underline',
                          'transition-colors duration-[var(--motion-fast)] hover:text-[var(--text)]',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 rounded-[2px]',
                        )}
                        to={hint.primaryPath}
                      >
                        {hint.primaryLabel}
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        </section>
      )}
    />
  );
}
