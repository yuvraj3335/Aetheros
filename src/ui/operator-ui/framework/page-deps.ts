import type { ReactiveChild, ReactiveUiRuntime, ReactiveVNode } from './runtime.js';
import { normalizeOperatorUiScript } from '../script/utils.js';

export interface ReactivePageDeps {
  h: ReactiveUiRuntime['h'];
  html: ReactiveUiRuntime['html'];
  badge(label: string, tone?: string | null): ReactiveVNode;
  healthBadge(health: string | null | undefined): ReactiveVNode;
  pressureBadge(pressure: string | null | undefined): ReactiveVNode | null;
  spillBadge(status: string | null | undefined): ReactiveVNode;
  thresholdStatusBadge(status: string | null | undefined): ReactiveVNode;
  pageHeader(title: string, subtitle?: string): ReactiveVNode;
  card(title: string, body: ReactiveChild, extra?: ReactiveChild): ReactiveVNode;
  metricCard(label: string, value: ReactiveChild, detail?: ReactiveChild, tone?: string): ReactiveVNode;
  emptyState(message: string): ReactiveVNode;
  kvRow(label: string, value: ReactiveChild): ReactiveVNode;
  section(title: string, body: ReactiveChild): ReactiveVNode;
  actionButton(
    label: string,
    options?: { href?: string; tone?: string | null; onClick?: (event?: Event) => void },
  ): ReactiveVNode;
  code(value: string): ReactiveVNode;
  fmtUp(value: number | null | undefined): string;
  fmtN(value: number | null | undefined): string;
  fmtB(value: number | null | undefined): string;
  fmtPct(value: number | null | undefined): string;
  fmtTime(value: string | null | undefined): string;
  fmtMs(value: number | null | undefined): string;
  join(children: ReactiveChild[]): ReactiveChild[];
}

export function createReactivePageDeps(runtime: Pick<ReactiveUiRuntime, 'h' | 'html'>): ReactivePageDeps {
  const { h, html } = runtime;

  function fmtUp(ms: number | null | undefined): string {
    if (!ms) {
      return 'N/A';
    }
    let seconds = Math.floor(ms / 1000);
    let minutes = Math.floor(seconds / 60);
    seconds %= 60;
    let hours = Math.floor(minutes / 60);
    minutes %= 60;
    const days = Math.floor(hours / 24);
    hours %= 24;
    if (days > 0) {
      return `${days}d ${hours}h ${minutes}m`;
    }
    if (hours > 0) {
      return `${hours}h ${minutes}m ${seconds}s`;
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  }

  function fmtN(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '-';
    }
    return Number(value).toLocaleString();
  }

  function fmtB(value: number | null | undefined): string {
    if (!value) {
      return '0 B';
    }
    if (value < 1024) {
      return `${value} B`;
    }
    if (value < 1048576) {
      return `${(value / 1024).toFixed(1)} KB`;
    }
    if (value < 1073741824) {
      return `${(value / 1048576).toFixed(1)} MB`;
    }
    return `${(value / 1073741824).toFixed(2)} GB`;
  }

  function fmtPct(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '-';
    }
    return `${Number(value).toFixed(1)}%`;
  }

  function fmtTime(value: string | null | undefined): string {
    if (!value) {
      return '-';
    }
    try {
      return new Date(value).toLocaleString();
    } catch {
      return String(value);
    }
  }

  function fmtMs(value: number | null | undefined): string {
    if (value === null || value === undefined) {
      return '-';
    }
    return `${Number(value).toFixed(1)}ms`;
  }

  function badge(label: string, tone?: string | null): ReactiveVNode {
    return h('span', { className: `badge${tone ? ` badge-${tone}` : ''}` }, label);
  }

  function healthBadge(health: string | null | undefined): ReactiveVNode {
    if (!health) {
      return badge('unknown', 'muted');
    }
    const tone = health === 'healthy'
      ? 'success'
      : health === 'retrying'
        ? 'warning'
        : health === 'degraded'
          ? 'error'
          : health === 'paused'
            ? 'info'
            : 'muted';
    return badge(health, tone);
  }

  function pressureBadge(pressure: string | null | undefined): ReactiveVNode | null {
    if (!pressure) {
      return null;
    }
    const tone = pressure === 'idle'
      ? 'muted'
      : pressure === 'nominal'
        ? 'success'
        : pressure === 'elevated'
          ? 'warning'
          : 'error';
    return badge(pressure, tone);
  }

  function spillBadge(status: string | null | undefined): ReactiveVNode {
    if (!status) {
      return badge('unknown', 'muted');
    }
    const tone = status === 'healthy'
      ? 'success'
      : status === 'recovering'
        ? 'info'
        : status === 'warning'
          ? 'warning'
          : status === 'critical'
            ? 'error'
            : 'muted';
    return badge(status, tone);
  }

  function thresholdStatusBadge(status: string | null | undefined): ReactiveVNode {
    if (!status) {
      return badge('unknown', 'muted');
    }
    const tone = status === 'healthy'
      ? 'success'
      : status === 'warning'
        ? 'warning'
        : status === 'critical'
          ? 'error'
          : 'muted';
    return badge(status, tone);
  }

  function pageHeader(title: string, subtitle?: string): ReactiveVNode {
    return h(
      'div',
      { className: 'page-header' },
      h('h1', null, title),
      subtitle ? h('p', { className: 'page-subtitle' }, subtitle) : null,
    );
  }

  function card(title: string, body: ReactiveChild, extra?: ReactiveChild): ReactiveVNode {
    return h(
      'div',
      { className: 'card' },
      title
        ? h(
          'div',
          { className: 'card-header' },
          h('h3', null, title),
          extra ? h('div', null, extra) : null,
        )
        : null,
      h('div', { className: 'card-body' }, body),
    );
  }

  function metricCard(label: string, value: ReactiveChild, detail?: ReactiveChild, tone?: string): ReactiveVNode {
    return h(
      'div',
      { className: 'metric-card' },
      h('div', { className: 'metric-label' }, label),
      h('div', { className: `metric-value${tone ? ` text-${tone}` : ''}` }, value),
      detail ? h('div', { className: 'metric-detail' }, detail) : null,
    );
  }

  function emptyState(message: string): ReactiveVNode {
    return h('div', { className: 'empty-state' }, h('p', null, message));
  }

  function kvRow(label: string, value: ReactiveChild): ReactiveVNode {
    return h(
      'div',
      { className: 'kv' },
      h('span', { className: 'kv-key' }, label),
      h('span', { className: 'kv-val' }, value),
    );
  }

  function section(title: string, body: ReactiveChild): ReactiveVNode {
    return h(
      'div',
      { className: 'section' },
      h('h2', null, title),
      body,
    );
  }

  function actionButton(
    label: string,
    options?: { href?: string; tone?: string | null; onClick?: (event?: Event) => void },
  ): ReactiveVNode {
    const className = `btn btn-sm${options?.tone ? ` btn-${options.tone}` : ''}`;
    if (options?.href) {
      return h('a', { href: options.href, className }, label);
    }
    return h('button', { type: 'button', className, onClick: options?.onClick }, label);
  }

  function code(value: string): ReactiveVNode {
    return h('span', { className: 'mono', style: { fontSize: '11px' } }, value);
  }

  function join(children: ReactiveChild[]): ReactiveChild[] {
    return children.filter((child) => child !== null && child !== undefined && child !== false);
  }

  return {
    h,
    html,
    badge,
    healthBadge,
    pressureBadge,
    spillBadge,
    thresholdStatusBadge,
    pageHeader,
    card,
    metricCard,
    emptyState,
    kvRow,
    section,
    actionButton,
    code,
    fmtUp,
    fmtN,
    fmtB,
    fmtPct,
    fmtTime,
    fmtMs,
    join,
  };
}

export function getOperatorUiReactivePageDepsScript(): string {
  return normalizeOperatorUiScript(String.raw`/* ── Reactive Page Helpers ── */
const createReactivePageDeps=${createReactivePageDeps.toString()};`);
}
