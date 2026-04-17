const LABEL_BASE_CLASS =
  'm-0 text-[var(--type-role-label)] font-[var(--weight-role-label)] leading-[1.35] tracking-[0.01em]';
const BODY_BASE_CLASS =
  'text-[var(--type-role-body)] font-[var(--weight-role-body)] leading-[1.62] [text-wrap:pretty]';
const CODE_BASE_CLASS =
  'text-[var(--type-role-code)] font-[var(--weight-role-code)] tracking-[-0.01em] [font-family:var(--font-family-mono)] [overflow-wrap:anywhere]';

export const PAGE_TITLE_CLASS =
  'm-0 text-[var(--type-role-page-title)] font-[var(--weight-role-page-title)] leading-[1.05] tracking-[-0.035em] text-[var(--text)] [text-wrap:balance]';
export const PAGE_SUBTITLE_CLASS =
  'm-0 max-w-[44rem] text-[var(--text-soft)] text-[var(--type-supporting)] leading-[1.62] [text-wrap:pretty]';
export const SECTION_TITLE_CLASS =
  'm-0 text-[var(--type-role-section)] font-[var(--weight-role-section)] leading-[1.16] tracking-[-0.035em] text-[var(--text)] [text-wrap:balance]';
export const COUNTER_TEXT_CLASS =
  'm-0 text-[var(--type-role-counter)] font-[var(--weight-role-counter)] leading-[0.96] tracking-[-0.03em] text-[var(--text)]';

export const EYEBROW_CLASS = `${LABEL_BASE_CLASS} text-[var(--text-muted)]`;
export const LABEL_TEXT_CLASS = EYEBROW_CLASS;
export const LABEL_SOFT_CLASS = `${LABEL_BASE_CLASS} text-[var(--text-soft)]`;

export const BODY_TEXT_CLASS = `m-0 text-[var(--text-muted)] ${BODY_BASE_CLASS}`;
export const BODY_SOFT_TEXT_CLASS = `m-0 text-[var(--text-soft)] ${BODY_BASE_CLASS}`;
export const MUTED_COPY_CLASS = `m-0 mt-2 text-[var(--text-muted)] ${BODY_BASE_CLASS}`;
export const META_TEXT_CLASS =
  'text-[var(--type-role-meta)] font-[var(--weight-role-meta)] leading-[1.5] text-[var(--text-soft)]';
export const TABLE_SUBTLE_CLASS =
  'm-0 mt-1.5 text-[var(--text-muted)] [font-size:calc(var(--type-secondary-label)+0.04rem)] font-medium leading-[1.5] tracking-[0.04em]';
export const TABLE_PRIMARY_CLASS =
  'text-[var(--type-supporting-meta)] font-[var(--weight-role-meta)] leading-[1.45] text-[var(--text-soft)]';
// Badge/chip labels: uppercase tracking. Use for short tags, method badges, KV field labels.
export const INLINE_META_CLASS =
  'text-[var(--type-secondary-label)] font-[var(--weight-secondary-label)] uppercase tracking-[0.08em] text-[var(--text-muted)]';
// Prose section labels: lowercase, no tracking. Use for section sub-labels, dt elements, fact headings.
export const SECTION_LABEL_CLASS = 'text-xs font-medium text-[var(--text-muted)]';
export const MONO_TEXT_CLASS = `text-[var(--text-soft)] leading-[1.52] ${CODE_BASE_CLASS}`;
export const TIMESTAMP_TEXT_CLASS = `text-[var(--text-soft)] leading-[1.45] ${CODE_BASE_CLASS}`;
export const INLINE_CODE_CLASS =
  'inline-flex max-w-full items-center rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--surface-muted)] px-2 py-1 text-[var(--type-supporting)] font-[var(--weight-role-code)] leading-[1.45] text-[var(--text-soft)] [font-family:var(--font-family-mono)] [overflow-wrap:anywhere]';
export const SURFACE_LINK_CLASS =
  'inline-flex min-h-[2.5rem] items-center justify-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-subtle)] bg-[var(--bg-panel)] px-4 text-[0.92rem] font-[640] tracking-[-0.01em] text-[var(--text-soft)] no-underline shadow-none transition-[background-color,border-color,color] duration-[var(--motion-fast)] ease-[var(--ease-standard)] hover:border-[var(--border)] hover:bg-[var(--surface-hover)] hover:text-[var(--text)]';
export const TEXT_LINK_CLASS = 'font-semibold text-[var(--accent-deep)] no-underline hover:underline';
export const PANEL_LINK_CLASS =
  'block border-b border-[var(--border-subtle)] py-4 font-semibold text-[var(--text)] no-underline transition-colors hover:border-[var(--border)] hover:text-[var(--accent-deep)]';

export const BUTTON_ROW_CLASS = 'flex flex-wrap items-center gap-2 [&>*]:max-w-full';
export const ICON_BUTTON_FOCUS_CLASS =
  'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--bg)]';

export const STACK_CLASS = 'grid gap-4';
export const STACK_TIGHT_CLASS = 'grid gap-2';
export const STACK_PANEL_CLASS = STACK_CLASS;
export const STACK_LIST_CLASS = STACK_TIGHT_CLASS;

export const SURFACE_CARD_CLASS =
  'border-0 bg-transparent shadow-none [&_[data-slot=card-header]]:border-b-0 [&_[data-slot=card-header]]:px-[var(--route-content-inline)] [&_[data-slot=card-header]]:pb-5 [&_[data-slot=card-content]]:gap-5 [&_[data-slot=card-content]]:px-[var(--route-content-inline)] [&_[data-slot=card-content]]:pt-4';
export const SUPPORT_RAIL_CLASS = 'grid content-start gap-5';
export const SURFACE_PANEL_CLASS = 'grid min-w-0 gap-5';
export const SURFACE_SECTION_CLASS =
  'grid gap-3 border-t border-[var(--border-subtle)] pt-5 first:border-t-0 first:pt-0';
export const SURFACE_SECTION_HEAD_CLASS = 'flex flex-wrap items-start justify-between gap-3';
export const SURFACE_SECTION_HEADER_CLASS = SURFACE_SECTION_HEAD_CLASS;
export const SURFACE_COPY_CLASS = 'grid min-w-0 gap-1';

export const INLINE_BADGE_LIST_CLASS = 'flex flex-wrap items-center gap-2';
export const INLINE_BADGE_ROW_CLASS = INLINE_BADGE_LIST_CLASS;
export const DISCOVERY_INLINE_LIST_CLASS = INLINE_BADGE_LIST_CLASS;
export const DISCOVERY_INLINE_META_CLASS = INLINE_META_CLASS;
export const DISCOVERY_INLINE_META_MONO_CLASS =
  `${INLINE_META_CLASS} normal-case tracking-[0.01em] [font-family:var(--font-family-mono)]`;
export const META_CLUSTER_CLASS = 'flex min-w-0 flex-wrap items-baseline gap-x-4 gap-y-2';
export const META_CLUSTER_ITEM_CLASS = 'inline-flex min-w-0 items-baseline gap-2';
export const META_CLUSTER_LABEL_CLASS = INLINE_META_CLASS;
export const META_CLUSTER_VALUE_CLASS = TABLE_PRIMARY_CLASS;
export const KEY_VALUE_STACK_CLASS = 'grid min-w-0 gap-2';
export const VALUE_STACK_CLASS = KEY_VALUE_STACK_CLASS;
export const METRIC_STACK_CLASS = KEY_VALUE_STACK_CLASS;
export const TABLE_VALUE_STACK_CLASS = KEY_VALUE_STACK_CLASS;
export const TABLE_METRIC_STACK_CLASS = KEY_VALUE_STACK_CLASS;
export const LABEL_VALUE_STACK_CLASS = 'grid min-w-[5.5rem] gap-2';
export const FEATURE_LIST_CLASS = 'm-0 list-disc grid gap-2 pl-4 text-[var(--text-muted)]';
export const SECTION_COPY_CLASS = SURFACE_COPY_CLASS;

export const RUNTIME_PAGE_CLASS = 'grid gap-6';
export const RUNTIME_LEAD_STACK_CLASS = 'grid gap-4';
export const RUNTIME_METRIC_STRIP_CLASS =
  'gap-x-5 gap-y-3 [grid-template-columns:repeat(auto-fit,minmax(180px,1fr))]';
export const RUNTIME_METRIC_STRIP_CARD_CLASS =
  'border-t border-[var(--border-subtle)] bg-transparent px-0 pt-4';
export const RUNTIME_WORKSPACE_CARD_CLASS = SURFACE_CARD_CLASS;
export const RUNTIME_SURFACE_PANEL_CLASS = SURFACE_PANEL_CLASS;
export const RUNTIME_RAIL_CLASS = SUPPORT_RAIL_CLASS;
export const RUNTIME_SECTION_CLASS = SURFACE_SECTION_CLASS;
export const RUNTIME_SECTION_HEAD_CLASS = SURFACE_SECTION_HEAD_CLASS;
export const RUNTIME_PILL_ROW_CLASS = INLINE_BADGE_LIST_CLASS;
export const RUNTIME_SUMMARY_NOTE_CLASS =
  'm-0 max-w-[52rem] text-[var(--text-muted)] text-[var(--type-supporting)] leading-[1.55] [overflow-wrap:anywhere]';
export const RUNTIME_LIST_CLASS = STACK_TIGHT_CLASS;
export const RUNTIME_LIST_CARD_CLASS =
  'grid gap-2 border-t border-[var(--border-subtle)] bg-transparent py-2 first:border-t-0 first:pt-0';
export const RUNTIME_DETAIL_METRIC_GRID_CLASS =
  'gap-2 [grid-template-columns:repeat(auto-fit,minmax(150px,1fr))]';
export const RUNTIME_DETAIL_METRIC_CARD_CLASS = 'border-0 bg-transparent px-4 py-4 shadow-none';
export const RUNTIME_GUIDANCE_LIST_CLASS = FEATURE_LIST_CLASS;
export const RUNTIME_ENDPOINT_LIST_CLASS = 'grid gap-0';
export const RUNTIME_ENDPOINT_ROW_CLASS =
  'grid gap-1.5 border-t border-[var(--border-subtle)] py-3 first:border-t-0 first:pt-0';
export const RUNTIME_CODE_BLOCK_CLASS =
  'bg-[var(--surface-code)]';
export const RUNTIME_TABLE_INLINE_CLASS =
  'rounded-none border-0 bg-transparent shadow-none [&_[data-slot=table-head]]:bg-transparent [&_[data-slot=table-head]]:px-0 [&_[data-slot=table-head]:not(:last-child)]:pr-6 [&_[data-slot=table-cell]]:px-0 [&_[data-slot=table-cell]:not(:last-child)]:pr-6 [&_[data-slot=table-cell]]:py-3 [&_[data-slot=table-head]]:py-2';

export const STRIP_METRIC_GRID_CLASS = RUNTIME_METRIC_STRIP_CLASS;
export const STRIP_METRIC_CARD_CLASS = RUNTIME_METRIC_STRIP_CARD_CLASS;
export const INLINE_TABLE_CLASS = RUNTIME_TABLE_INLINE_CLASS;
export const EMPHASIS_CODE_BLOCK_CLASS =
  'border-[var(--accent-border)] bg-[hsl(204_66%_47%_/_0.04)]';
