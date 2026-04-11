import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  createAdminApiHarness,
  type AdminApiHarness,
} from './admin-api.helpers.js';

describe('Admin API UI shell', () => {
  let harness: AdminApiHarness;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
  });

  afterEach(async () => {
    await harness.cleanup();
  });

  it('serves the React operator UI shell as HTML at /ui', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/ui' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('<!doctype html>');
    expect(res.body).toContain('id="root"');
    expect(res.body).toContain('Aetheros Operator UI');
    expect(res.body).toContain('/ui/assets/');
  });

  it('serves /ui-legacy as a compatibility alias for the React operator UI', async () => {
    const uiRes = await harness.admin.fastify.inject({ method: 'GET', url: '/ui' });
    const legacyRes = await harness.admin.fastify.inject({ method: 'GET', url: '/ui-legacy' });

    expect(legacyRes.statusCode).toBe(200);
    expect(legacyRes.headers['content-type']).toContain('text/html');
    expect(legacyRes.body).toBe(uiRes.body);
  });

  it('falls back to the React operator UI for /ui-legacy deep links', async () => {
    const uiRes = await harness.admin.fastify.inject({ method: 'GET', url: '/ui' });
    const legacyRes = await harness.admin.fastify.inject({ method: 'GET', url: '/ui-legacy/processing' });

    expect(legacyRes.statusCode).toBe(200);
    expect(legacyRes.headers['content-type']).toContain('text/html');
    expect(legacyRes.body).toBe(uiRes.body);
  });

  it('serves built Vite asset files for the React operator UI', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/ui' });
    const assetPath = res.body.match(/"(\/ui\/assets\/[^"]+\.js)"/)?.[1];

    expect(assetPath).toBeTruthy();

    const assetRes = await harness.admin.fastify.inject({ method: 'GET', url: assetPath! });

    expect(assetRes.statusCode).toBe(200);
    expect(assetRes.headers['content-type']).toMatch(/javascript|ecmascript/);
    expect(assetRes.body.length).toBeGreaterThan(0);
  });

  it('falls back to index.html for React operator UI client routes', async () => {
    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/ui/dashboard' });

    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toContain('text/html');
    expect(res.body).toContain('id="root"');
    expect(res.body).toContain('Aetheros Operator UI');
  });

  it('redirects the operator UI entrypoint into the OIDC login flow when browser SSO is configured', async () => {
    harness.config.admin.oidc = {
      issuerUrl: 'https://idp.example.com',
      clientId: 'operator-ui',
      clientSecret: 'oidc-client-secret',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      scopes: ['openid', 'profile', 'email'],
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({ method: 'GET', url: '/ui/dashboard?tab=delivery' });

    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toBe('/admin/login?returnTo=%2Fui%2Fdashboard%3Ftab%3Ddelivery');
  });
});
