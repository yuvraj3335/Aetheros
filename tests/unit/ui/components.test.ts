import { describe, expect, it } from 'vitest';
import {
  renderUiActionBar,
  renderUiBadgeList,
  renderUiFeatureCard,
  renderUiField,
  renderUiFilterBar,
  renderUiInput,
  renderUiModalFrame,
  renderUiNotice,
  renderUiReuseTags,
  renderUiRoutingTags,
  renderUiSecretPostureBadge,
  renderUiSecretPostureBody,
  renderUiSecretPostureCell,
  renderUiSecretSummarySection,
  renderUiSelect,
  renderUiTableCard,
  renderUiTextarea,
  renderUiToggle,
} from '../../../src/ui/operator-ui/components/library.js';
import { createReactivePageDeps } from '../../../src/ui/operator-ui/framework/page-deps.js';
import { createReactiveUiRuntime, TEXT_NODE, type ReactiveChild, type ReactiveVNode } from '../../../src/ui/operator-ui/framework/runtime.js';

function collectText(node: ReactiveChild): string {
  if (!node || node === false) {
    return '';
  }
  if (Array.isArray(node)) {
    return node.map((entry) => collectText(entry)).join(' ');
  }
  if (typeof node === 'string' || typeof node === 'number' || typeof node === 'boolean') {
    return String(node);
  }
  const vnode = node as ReactiveVNode;
  if (vnode.tag === TEXT_NODE) {
    return String(vnode.props.textContent ?? '');
  }
  return vnode.children.map((child) => collectText(child)).join(' ');
}

describe('operator UI component library', () => {
  const runtime = createReactiveUiRuntime();
  const deps = createReactivePageDeps(runtime);

  it('renders notice and feature cards with descriptive content', () => {
    const notice = renderUiNotice(deps, 'DX First', 'Fast onboarding', 'info');
    const feature = renderUiFeatureCard(
      deps,
      'Payload Simulator',
      'Preview routing and shaping safely.',
      ['Replay recent inspector events', 'Preview destination payloads'],
      'Guided workflow',
    );

    expect(collectText(notice)).toContain('DX First');
    expect(collectText(feature)).toContain('Payload Simulator');
    expect(collectText(feature)).toContain('Guided workflow');
  });

  it('renders reusable badge, routing tag, and table components', () => {
    const table = renderUiTableCard(
      deps,
      'Destinations',
      [
        { key: 'id', label: 'ID' },
        { key: 'reuse', label: 'Reuse' },
        { key: 'routing', label: 'Routing' },
      ],
      [{
        key: 'dest-1',
        cells: {
          id: 'datadog-main',
          reuse: renderUiReuseTags(deps, { template: 'shared-http', defaultsApplied: true }),
          routing: renderUiRoutingTags(deps, { channels: ['audit'], outcomes: ['failure'] }),
        },
      }],
    );

    expect(collectText(renderUiBadgeList(deps, ['http', { label: 'audit', tone: 'info' }]))).toContain('audit');
    expect(collectText(table)).toContain('Destinations');
    expect(collectText(table)).toContain('shared-http');
    expect(collectText(table)).toContain('failure');
  });

  it('renders secret posture components with summary and remediation content', () => {
    const posture = {
      status: 'degraded',
      issueCount: 2,
      summary: 'Missing token env',
      remediation: ['Set DD_API_KEY before restart'],
      components: [
        { component: 'auth', status: 'degraded', issues: ['missing token'] },
      ],
    };
    const summary = renderUiSecretSummarySection(
      deps,
      'Credential Posture',
      {
        status: 'degraded',
        totalEntries: 3,
        degradedEntries: 1,
        issueCount: 2,
      },
      [{ label: 'DEFAULT HTTP datadog-main', posture }],
    );

    expect(collectText(renderUiSecretPostureBadge(deps, posture))).toContain('2 issues');
    expect(collectText(renderUiSecretPostureCell(deps, posture))).toContain('DD_API_KEY');
    expect(collectText(renderUiSecretPostureBody(deps, posture))).toContain('Auth: 1 issue');
    expect(collectText(summary)).toContain('Tracked Entries');
  });

  it('renders input and field wrappers with hints', () => {
    const field = renderUiField(
      deps,
      {
        id: 'cfg-url',
        label: 'Collector URL',
        control: renderUiInput(deps, { id: 'cfg-url', type: 'url', value: 'https://logs.example.com' }),
        hint: 'Used for remote delivery',
      },
    );
    const fieldVNode = field as ReactiveVNode;
    const inputVNode = (fieldVNode.children[1] as ReactiveVNode);

    expect(fieldVNode.tag).toBe('div');
    expect(inputVNode.tag).toBe('input');
    expect(inputVNode.props.type).toBe('url');
    expect(collectText(field)).toContain('Used for remote delivery');
  });

  it('renders textarea and select primitives with expected option text', () => {
    const textarea = renderUiTextarea(deps, { id: 'cfg-json', rows: 4, value: '{"ok":true}' });
    const select = renderUiSelect(deps, {
      id: 'cfg-profile',
      value: 'datadog',
      options: [
        { value: '', label: 'Not set' },
        { value: 'datadog', label: 'Datadog' },
      ],
    });

    expect((textarea as ReactiveVNode).tag).toBe('textarea');
    expect(collectText(select)).toContain('Datadog');
  });

  it('renders toggle rows, action bars, filter bars, and modal frames', () => {
    const toggle = renderUiToggle(deps, {
      id: 'audit-enabled',
      label: 'Enable audit channel',
      checked: true,
      hint: 'Creates a dedicated audit stream',
    });
    const actions = renderUiActionBar(deps, [
      deps.actionButton('Preview', { tone: 'primary' }),
      deps.actionButton('Cancel'),
    ]);
    const filterBar = renderUiFilterBar(deps, [
      renderUiInput(deps, { id: 'filter-search', value: '/checkout' }),
      renderUiSelect(deps, {
        id: 'filter-channel',
        value: 'audit',
        options: [{ value: 'audit', label: 'Audit' }],
      }),
    ]);
    const modal = renderUiModalFrame(
      deps,
      'Revision Diff',
      'Compare before applying',
      renderUiActionBar(deps, [deps.actionButton('Close')]),
    );

    expect(collectText(toggle)).toContain('Enable audit channel');
    expect(collectText(actions)).toContain('Preview');
    expect(collectText(filterBar)).toContain('Audit');
    expect(collectText(modal)).toContain('Revision Diff');
  });
});
