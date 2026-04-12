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
  TEXT_LINK_CLASS,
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

// Lead — compact stats + action strip, always visible
const LEAD_CLASS =
  'border-b border-[var(--border-subtle)] px-[var(--route-content-inline)] py-4';

// Two-column workspace: 15rem fixed nav + flexible content at 1101px+
const WORKSPACE_CLASS =
  'grid gap-6 px-[var(--route-content-inline)] min-[1101px]:grid-cols-[15rem_minmax(0,1fr)] min-[1101px]:gap-8 min-[1101px]:items-start';

// Category sidebar nav — sticky on desktop
const CATEGORY_NAV_CLASS =
  'grid gap-2.5 min-[1101px]:sticky min-[1101px]:top-[calc(var(--sticky-top)+0.25rem)]';
// Horizontal scroll on mobile → vertical compact list on desktop
const CATEGORY_NAV_LIST_CLASS =
  'flex snap-x snap-mandatory gap-1.5 overflow-x-auto pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden min-[1101px]:grid min-[1101px]:gap-0.5 min-[1101px]:overflow-visible min-[1101px]:pb-0';
// Nav item: pill on mobile, compact row on desktop
const CATEGORY_NAV_ITEM_CLASS =
  'group snap-start min-w-[11rem] rounded-[var(--radius-sm)] border border-transparent bg-transparent px-3 py-2 text-left no-underline transition-[background-color,border-color,box-shadow] duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:bg-[var(--surface-hover)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 min-[1101px]:min-w-0';
const CATEGORY_NAV_ITEM_ACTIVE_CLASS =
  'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)]';

// Category content area
const CATEGORY_WORKSPACE_CLASS = 'grid gap-5 min-[721px]:gap-6';

// Capability row list
const CAPABILITY_LIST_CLASS = 'grid gap-0';
// Two-column at 1101px+: content | 9rem action rail
const CAPABILITY_ROW_CLASS =
  'grid items-start gap-4 border-t border-[var(--border-subtle)] py-5 first:border-t-0 first:pt-0 min-[1101px]:grid-cols-[minmax(0,1fr)_9rem]';
// Active deep-link state
const CAPABILITY_ROW_FOCUS_CLASS =
  'border-[var(--accent-border)] bg-[var(--surface-accent-soft)] shadow-[inset_2px_0_0_var(--accent)]';

// Right-column action rail — left-bordered on desktop, tighter
const CAPABILITY_ACTIONS_CLASS =
  'grid content-start gap-2 min-[1101px]:border-l min-[1101px]:border-[var(--border-subtle)] min-[1101px]:pl-4';

// ─── Quiet route label — replaces the bulky chip ───────────────────────────
// Renders `GET /ui/setup` as quiet subdued monospace metadata inline with title.
const ROUTE_LABEL_CLASS =
  'text-[0.72rem] font-[450] leading-none tracking-[0.01em] text-[var(--text-dim)] [font-family:var(--font-family-mono)] select-all';

// ─── Fact row: Why / Example — lighter treatment, no border box ───────────
// Two columns on wider layout, pure text surface
const FACT_ROW_CLASS = 'grid gap-x-6 gap-y-3 min-[721px]:grid-cols-2 pt-0.5';
const FACT_LABEL_CLASS = 'text-[0.7rem] font-semibold uppercase tracking-[0.07em] text-[var(--text-dim)]';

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

// ─── ExpandableDetails — proper interactive disclosure ───────────────────────

function ExpandableDetails({
  preview,
  remaining,
}: {
  preview: string[];
  remaining: string[];
}): JSX.Element {
  const [expanded, setExpanded] = useState(false);
  const allItems = expanded ? [...preview, ...remaining] : preview;

  return (
    <div className="grid gap-1">
      <ul className="m-0 list-none grid gap-1 pl-0">
        {allItems.map((detail) => (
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
      {remaining.length > 0 && (
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => { setExpanded((v) => !v); }}
          className={cn(
            'mt-0.5 ml-[1.25rem] w-fit cursor-pointer appearance-none border-0 bg-transparent p-0 text-xs font-medium leading-none text-[var(--accent-deep)] underline-offset-2',
            'transition-colors duration-[var(--motion-fast)] hover:text-[var(--accent)] hover:underline',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 rounded-[2px]',
          )}
        >
          {expanded
            ? 'Show less'
            : `+${remaining.length} more`}
        </button>
      )}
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
          {/* Compact stats strip + CTAs */}
          <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-3">
            <dl className="flex flex-wrap items-start gap-x-8 gap-y-3">
              <div className="grid gap-0.5">
                <dt className={DISCOVERY_INLINE_META_CLASS}>Product areas</dt>
                <dd className="m-0 text-2xl font-bold tracking-tight text-[var(--text)] leading-none">
                  {categories.length}
                </dd>
              </div>
              <div className="grid gap-0.5">
                <dt className={DISCOVERY_INLINE_META_CLASS}>Capabilities</dt>
                <dd className="m-0 text-2xl font-bold tracking-tight text-[var(--text)] leading-none">
                  {totalCapabilities}
                </dd>
              </div>
            </dl>
            {/* Lead CTAs — sm size, secondary demoted to ghost */}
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
            {/* Nav label + count */}
            <div className="flex items-center justify-between px-3">
              <p className={DISCOVERY_INLINE_META_CLASS}>Product areas</p>
              <span className="tabular-nums text-xs text-[var(--text-muted)]">
                {categories.length}
              </span>
            </div>

            {/* Nav item list */}
            <div className={CATEGORY_NAV_LIST_CLASS} role="list">
              {categories.map((category) => {
                const hint = getCategoryWorkflowHint(category.id);
                const isActive = selectedCategory.id === category.id;

                return (
                  <Link
                    key={category.id}
                    role="listitem"
                    aria-current={isActive ? 'location' : undefined}
                    className={cn(
                      CATEGORY_NAV_ITEM_CLASS,
                      isActive && CATEGORY_NAV_ITEM_ACTIVE_CLASS,
                    )}
                    to={{
                      pathname: '/capabilities',
                      hash: `#${getCategoryAnchorId(category.id)}`,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium tracking-tight text-[var(--text)] leading-snug">
                        {category.name}
                      </span>
                      <span className="shrink-0 tabular-nums text-xs text-[var(--text-muted)]">
                        {category.capabilities.length}
                      </span>
                    </div>
                    {/* Route hint — desktop only */}
                    <span className="mt-0.5 hidden text-xs text-[var(--text-dim)] min-[1101px]:block">
                      {getOperatorRouteLabel(hint.primaryPath)}
                    </span>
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
            {/* Category header: title + description + single quiet CTA */}
            <header className="grid gap-2 border-b border-[var(--border-subtle)] pb-4">
              <div className="flex items-start justify-between gap-4">
                <div className="grid min-w-0 gap-1">
                  <h2
                    className="m-0 text-base font-semibold tracking-tight text-[var(--text)]"
                    id={`${getCategoryAnchorId(selectedCategory.id)}-title`}
                  >
                    {selectedCategory.name}
                  </h2>
                  <p className="m-0 max-w-[44rem] text-sm text-[var(--text-muted)] leading-relaxed">
                    {selectedCategory.description}
                  </p>
                </div>
                {/* Category CTA — sm size, less dominant */}
                <ButtonLink
                  className="shrink-0"
                  size="sm"
                  to={getCategoryWorkflowHint(selectedCategory.id).primaryPath}
                >
                  {getCategoryWorkflowHint(selectedCategory.id).primaryLabel}
                </ButtonLink>
              </div>
              {/* Meta row: capability count + route context sentence */}
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 pt-0.5">
                <span className={DISCOVERY_INLINE_META_CLASS}>
                  {selectedCategory.capabilities.length} capabilities
                </span>
                <span aria-hidden className="text-xs text-[var(--text-dim)]">·</span>
                <span className="text-xs text-[var(--text-muted)] leading-snug">
                  {getCategoryWorkflowHint(selectedCategory.id).summary}
                </span>
              </div>
            </header>

            {/* Capability rows */}
            <div className={CAPABILITY_LIST_CLASS}>
              {selectedCategory.capabilities.map((capability) => {
                const detailPreview = capability.details.slice(0, 2);
                const remainingDetails = capability.details.slice(2);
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
                    {/* Main body: name, route label, summary, fact rows, details */}
                    <div className="grid gap-3">
                      {/* Title row — name + quiet route/id label inline */}
                      <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                        <h3 className="m-0 text-sm font-semibold tracking-tight text-[var(--text)]">
                          {capability.name}
                        </h3>
                        {/* Capability ID as quiet monospace metadata, not a chip */}
                        <span
                          className={ROUTE_LABEL_CLASS}
                          title="Capability ID"
                        >
                          {capability.configHint ?? capability.id}
                        </span>
                      </div>

                      {/* Summary */}
                      <p className="m-0 text-sm text-[var(--text-muted)] leading-relaxed">
                        {capability.summary}
                      </p>

                      {/* Why it matters / Example — no border box, inline label + prose */}
                      {capability.help ? (
                        <div className={FACT_ROW_CLASS}>
                          <div className="grid gap-1">
                            <span className={FACT_LABEL_CLASS}>Why it matters</span>
                            <p className="m-0 text-sm text-[var(--text-muted)] leading-relaxed">
                              {capability.help.whyItMatters}
                            </p>
                          </div>
                          <div className="grid gap-1">
                            <span className={FACT_LABEL_CLASS}>Example</span>
                            <p className="m-0 text-sm text-[var(--text-muted)] leading-relaxed">
                              {capability.help.example}
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {/* Supporting detail bullets with proper expand/collapse */}
                      {detailPreview.length > 0 ? (
                        <ExpandableDetails
                          preview={detailPreview}
                          remaining={remainingDetails}
                        />
                      ) : null}
                    </div>

                    {/* Action rail: quiet link CTA + guides text link */}
                    <div className={CAPABILITY_ACTIONS_CLASS}>
                      <Badge tone={control.badgeTone}>{control.badgeLabel}</Badge>
                      <p className="m-0 text-xs leading-snug text-[var(--text-muted)]">
                        {control.detail}
                      </p>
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
                          'inline-flex items-center gap-1 text-[0.82rem] font-medium leading-snug text-[var(--text-soft)] no-underline',
                          'transition-colors duration-[var(--motion-fast)] hover:text-[var(--text)]',
                          'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-1 rounded-[2px]',
                        )}
                        to={hint.primaryPath}
                      >
                        {hint.primaryLabel}
                      </Link>
                      <Link className={TEXT_LINK_CLASS} to="/learn">
                        Guides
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
