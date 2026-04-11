import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { CapabilitiesResponse } from '../../../src/shared/api-types.js';
import {
  createAdminApiHarness,
  type AdminApiHarness,
} from './admin-api.helpers.js';

type CapabilityCategory = CapabilitiesResponse['categories'][number];
type CapabilitiesDocument = CapabilitiesResponse;

describe('Admin API capabilities catalog', () => {
  let harness: AdminApiHarness;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  async function getCapabilities() {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/capabilities' });
    return {
      res,
      body: res.json(),
    } as { res: typeof res; body: CapabilitiesDocument };
  }

  function findCategory(body: CapabilitiesDocument, id: string): CapabilityCategory {
    const category = body.categories.find((entry) => entry.id === id);
    expect(category).toBeDefined();
    return category as CapabilityCategory;
  }

  function findCapability(body: CapabilitiesDocument, categoryId: string, capabilityId: string) {
    const category = findCategory(body, categoryId);
    const capability = category.capabilities.find((entry) => entry.id === capabilityId);
    expect(capability).toBeDefined();
    return capability as CapabilityCategory['capabilities'][number];
  }

  it('returns a structured capability catalog at /capabilities', async () => {
    const { res, body } = await getCapabilities();

    expect(res.statusCode).toBe(200);
    expect(body.product).toMatchObject({
      name: 'Aetheros',
      tagline: expect.any(String),
      description: expect.any(String),
    });

    expect(body.categories).toBeInstanceOf(Array);
    expect(body.categories.length).toBeGreaterThanOrEqual(8);

    const categoryIds = body.categories.map((category) => category.id);
    expect(categoryIds).toContain('logging');
    expect(categoryIds).toContain('guided-workflows');
    expect(categoryIds).toContain('remote-delivery');
    expect(categoryIds).toContain('partners');
    expect(categoryIds).toContain('routing');
    expect(categoryIds).toContain('security');
    expect(categoryIds).toContain('enrichment');
    expect(categoryIds).toContain('durability');

    for (const category of body.categories) {
      expect(category.name).toBeTruthy();
      expect(category.description).toBeTruthy();
      expect(category.capabilities).toBeInstanceOf(Array);
      expect(category.capabilities.length).toBeGreaterThan(0);
      for (const capability of category.capabilities) {
        expect(capability.id).toBeTruthy();
        expect(capability.name).toBeTruthy();
        expect(capability.summary).toBeTruthy();
        expect(capability.details).toBeInstanceOf(Array);
        if (capability.help) {
          expect(capability.help.whyItMatters).toBeTruthy();
          expect(capability.help.example).toBeTruthy();
        }
      }
    }
  });

  it('returns 304 for /capabilities when the ETag matches', async () => {
    const first = await harness.admin.fastify.inject({ method: 'GET', url: '/capabilities' });

    expect(first.statusCode).toBe(200);
    expect(first.headers.etag).toBeTruthy();

    const second = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/capabilities',
      headers: {
        'if-none-match': String(first.headers.etag),
      },
    });

    expect(second.statusCode).toBe(304);
    expect(second.body).toBe('');
    expect(second.headers.etag).toBe(first.headers.etag);
  });

  it('uses unique category and capability ids so help links and deep links stay stable', async () => {
    const { body } = await getCapabilities();

    const categoryIds = body.categories.map((category) => category.id);
    expect(new Set(categoryIds).size).toBe(categoryIds.length);

    const capabilityIds = body.categories.flatMap((category) =>
      category.capabilities.map((capability) => capability.id),
    );
    expect(new Set(capabilityIds).size).toBe(capabilityIds.length);
  });

  it('includes partner profiles in capability catalog', async () => {
    const { body } = await getCapabilities();
    const partners = findCategory(body, 'partners');

    const partnerIds = partners.capabilities.map((capability) => capability.id);
    expect(partnerIds).toContain('datadog');
    expect(partnerIds).toContain('splunk-hec');
    expect(partnerIds).toContain('elastic');
    expect(partnerIds).toContain('loki');

    const datadog = partners.capabilities.find((capability) => capability.id === 'datadog');
    expect(datadog?.details).toContain('Guided Setup and Outputs onboarding path');
  });

  it('includes runtime controls in capability catalog', async () => {
    const { body } = await getCapabilities();
    const runtimeControls = findCapability(body, 'durability', 'runtime-controls');

    expect(runtimeControls.details).toEqual(
      expect.arrayContaining([
        expect.stringContaining('pause'),
        expect.stringContaining('resume'),
        expect.stringContaining('flush'),
        expect.stringContaining('replay'),
        expect.stringContaining('purge'),
        expect.stringContaining('test'),
      ]),
    );

    const spilloverOps = findCapability(body, 'durability', 'spillover-ops-center');
    expect(spilloverOps.details).toEqual(
      expect.arrayContaining([
        expect.stringContaining('Oldest/newest spill age'),
        expect.stringContaining('guarded purge'),
      ]),
    );
  });

  it('returns 304 for config history when the revision ETag matches and refreshes after changes', async () => {
    const first = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
    });

    expect(first.statusCode).toBe(200);
    expect(first.headers.etag).toBeTruthy();

    const cached = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
      headers: {
        'if-none-match': String(first.headers.etag),
      },
    });

    expect(cached.statusCode).toBe(304);
    expect(cached.body).toBe('');
    expect(cached.headers.etag).toBe(first.headers.etag);

    const update = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      payload: {
        config: { preset: 'dev', level: 'debug' },
        actor: 'operator-ui',
        changeSummary: 'Enable debug preset',
      },
    });

    expect(update.statusCode).toBe(200);

    const refreshed = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging/config/history',
      headers: {
        'if-none-match': String(first.headers.etag),
      },
    });

    expect(refreshed.statusCode).toBe(200);
    expect(refreshed.headers.etag).toBeTruthy();
    expect(refreshed.headers.etag).not.toBe(first.headers.etag);
    expect(refreshed.json().currentRevisionId).toBe('logging-cfg-2');
  });

  it('capabilities catalog describes OTLP workflows accurately', async () => {
    const { body } = await getCapabilities();
    const remoteDelivery = findCategory(body, 'remote-delivery');
    const otlpCapability = remoteDelivery.capabilities.find((capability) => capability.id === 'otlp-destinations');
    const sinkCapability = remoteDelivery.capabilities.find((capability) => capability.id === 'buffered-sinks');

    expect(otlpCapability).toBeDefined();
    expect(sinkCapability).toBeDefined();
    expect(otlpCapability?.summary).toContain('OTLP/HTTP JSON');
    expect(otlpCapability?.details).toContain('Guided setup, partner onboarding, and Outputs-page workflows in the operator UI');
    expect(otlpCapability?.details).not.toContain('OTLP/HTTP JSON and Protobuf support');
    expect(sinkCapability?.details).toContain('Guided buffered-http onboarding plus Outputs-page and Reusable Config workflows for sink templates and defaults');
  });

  it('capabilities catalog describes reusable config workflows accurately', async () => {
    const { body } = await getCapabilities();
    const templatesCapability = findCapability(body, 'operations', 'templates-defaults');

    expect(templatesCapability.details).toContain('Shared remote defaults for HTTP, OTLP, and sink types');
    expect(templatesCapability.details).toContain('Guided Reusable Config page plus template-aware Setup and Outputs workflows for HTTP, OTLP, and sinks');
  });

  it('capabilities catalog includes config change control', async () => {
    const { body } = await getCapabilities();
    const historyCapability = findCapability(body, 'operations', 'config-history');

    expect(historyCapability.summary).toContain('Revisioned logging-config history');
    expect(historyCapability.details).toContain('Preview rollback against the current config before reapplying an older revision');
    expect(historyCapability.details).toContain('Configuration page shows revision history, human-readable diffs, rollback actions, and audit-friendly summaries');
  });

  it('capabilities catalog includes delivery preflight checks', async () => {
    const { body } = await getCapabilities();
    const preflightCapability = findCapability(body, 'operations', 'delivery-preflight');

    expect(preflightCapability.summary).toContain('readiness checks before apply');
    expect(preflightCapability.details).toEqual(expect.arrayContaining([
      expect.stringContaining('spillover path writeability'),
      expect.stringContaining('setup wizard review step'),
    ]));
  });

  it('capabilities catalog includes secret reference health workflows', async () => {
    const { body } = await getCapabilities();
    const secretCapability = findCapability(body, 'operations', 'secret-reference-health');

    expect(secretCapability.summary).toContain('credential posture');
    expect(secretCapability.details).toEqual(expect.arrayContaining([
      expect.stringContaining('missing or empty environment-variable references'),
      expect.stringContaining('Outputs and Reusable Config pages show operator-facing warnings'),
    ]));
  });

  it('capabilities catalog describes processing workflows accurately', async () => {
    const { body } = await getCapabilities();

    const profilesCap = findCapability(body, 'enrichment', 'enrichment-profiles');
    expect(profilesCap.details).toContain('Guided create, edit, and delete from the Processing page');
    expect(profilesCap.details).toContain('Channel assignment controls for default and audit policies');

    const templatesCap = findCapability(body, 'enrichment', 'processor-templates');
    expect(templatesCap.details).toContain('Quick-add processors with type-specific forms for built-in types');
    expect(templatesCap.details).toContain('JSON fallback for advanced or custom processor configuration');

    const builtInCap = findCapability(body, 'enrichment', 'built-in-processors');
    expect(builtInCap.details).toContain('Quick-add forms on the Processing page for each built-in type');
  });

  it('capabilities catalog includes privacy preview capability', async () => {
    const { body } = await getCapabilities();
    const privacyPreviewCap = findCapability(body, 'security', 'privacy-preview');

    expect(privacyPreviewCap.summary).toContain('before/after privacy previews');
    expect(privacyPreviewCap.details).toContain('Never returns original sensitive values in admin/UI preview responses');
  });

  it('capabilities catalog includes sampling capability', async () => {
    const { body } = await getCapabilities();
    const samplingCap = findCapability(body, 'logging', 'sampling');
    expect(samplingCap.name).toBe('Deterministic Sampling');
  });

  it('capabilities catalog includes event inspector capability', async () => {
    const { body } = await getCapabilities();
    const inspectorCap = body.categories
      .flatMap((category) => category.capabilities)
      .find((capability) => capability.id === 'event-inspector');
    expect(inspectorCap).toBeDefined();
    expect(inspectorCap?.name).toBe('Live Event Inspector');
  });

  it('capabilities catalog describes guided rule delivery workflows accurately', async () => {
    const { body } = await getCapabilities();
    const rulesCapability = findCapability(body, 'operations', 'rule-overrides');

    expect(rulesCapability.details).toContain('Guide matching traffic to specific HTTP, OTLP, or sink destinations plus reusable output templates');
    expect(rulesCapability.details).toContain('Preview matched events and resolved output routing before saving the rule');
  });
});
