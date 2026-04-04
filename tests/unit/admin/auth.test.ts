import Fastify from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { createAdminHttpsOptions, registerAdminSecurity } from '../../../src/admin/auth.js';
import type { AdminConfig } from '../../../src/config/schema.js';
import {
  createGeneratedTlsAssets,
  type GeneratedTlsAssets,
} from '../../fixtures/tls-assets.js';

describe('admin auth helpers', () => {
  let tlsAssets: GeneratedTlsAssets | null = null;

  afterEach(() => {
    tlsAssets?.cleanup();
    tlsAssets = null;
  });

  it('rejects unauthorized mTLS peers even when the HTTPS server keeps rejectUnauthorized disabled', async () => {
    tlsAssets = createGeneratedTlsAssets();

    const adminConfig: AdminConfig = {
      port: 9090,
      enabled: true,
      auth: {
        mtls: {
          certFile: tlsAssets.serverCertPath,
          keyFile: tlsAssets.serverKeyPath,
          caFile: tlsAssets.caCertPath,
        },
      },
    };

    expect(createAdminHttpsOptions(adminConfig)).toMatchObject({
      requestCert: true,
      rejectUnauthorized: false,
    });

    const app = Fastify({ logger: false });
    registerAdminSecurity(app, {
      getAdminConfig: () => adminConfig,
    });
    app.addHook('onRequest', async (request) => {
      Object.defineProperty(request.raw.socket, 'authorized', {
        configurable: true,
        value: false,
      });
      Object.defineProperty(request.raw.socket, 'getPeerCertificate', {
        configurable: true,
        value: () => ({
          subject: {
            CN: 'unauthorized-client',
          },
        }),
      });
    });
    app.put('/config', {
      schema: {
        operationId: 'updateConfig',
      },
    }, async () => ({ ok: true }));

    await app.ready();

    try {
      const response = await app.inject({
        method: 'PUT',
        url: '/config',
        payload: {
          proxy: {
            timeout: 5000,
          },
        },
      });

      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({
        error: 'Admin API requires a trusted client certificate',
      });
    } finally {
      await app.close();
    }
  });
});
