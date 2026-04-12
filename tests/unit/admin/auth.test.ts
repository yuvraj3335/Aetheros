import Fastify from 'fastify';
import { afterEach, describe, expect, it } from 'vitest';
import { createAdminHttpsOptions, registerAdminSecurity } from '../../../src/admin/auth.js';
import type { AdminConfig } from '../../../src/config/schema.js';
import {
  createGeneratedTlsAssets,
  type GeneratedTlsAssets,
} from '../../fixtures/tls-assets.js';
import { expectApiErrorResponse } from './admin-api.helpers.js';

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
      expectApiErrorResponse(response.json(), {
        code: 'unauthorized',
        message: 'Admin API requires a trusted client certificate',
      });
    } finally {
      await app.close();
    }
  });

  it('treats trusted mTLS peers as viewers by default', async () => {
    tlsAssets = createGeneratedTlsAssets();

    const adminConfig: AdminConfig = {
      port: 9090,
      enabled: true,
      auth: {
        requireAuthForReads: true,
        mtls: {
          certFile: tlsAssets.serverCertPath,
          keyFile: tlsAssets.serverKeyPath,
          caFile: tlsAssets.caCertPath,
        },
      },
    };

    const app = Fastify({ logger: false });
    registerAdminSecurity(app, {
      getAdminConfig: () => adminConfig,
    });
    app.addHook('onRequest', async (request) => {
      Object.defineProperty(request.raw.socket, 'authorized', {
        configurable: true,
        value: true,
      });
      Object.defineProperty(request.raw.socket, 'getPeerCertificate', {
        configurable: true,
        value: () => ({
          subject: {
            CN: 'viewer-client',
          },
        }),
      });
    });
    app.get('/plugins/logging', {
      schema: {
        operationId: 'getPlugin',
      },
    }, async (request) => ({
      adminAuth: request.adminAuth,
    }));

    await app.ready();

    try {
      const response = await app.inject({
        method: 'GET',
        url: '/plugins/logging',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        adminAuth: {
          actor: 'viewer-client',
          method: 'mtls',
          role: 'viewer',
          certificateCn: 'viewer-client',
        },
      });
    } finally {
      await app.close();
    }
  });

  it('uses the first presented common name when Node exposes multiple certificate CN values', async () => {
    tlsAssets = createGeneratedTlsAssets();

    const adminConfig: AdminConfig = {
      port: 9090,
      enabled: true,
      auth: {
        requireAuthForReads: true,
        mtls: {
          certFile: tlsAssets.serverCertPath,
          keyFile: tlsAssets.serverKeyPath,
          caFile: tlsAssets.caCertPath,
        },
      },
    };

    const app = Fastify({ logger: false });
    registerAdminSecurity(app, {
      getAdminConfig: () => adminConfig,
    });
    app.addHook('onRequest', async (request) => {
      Object.defineProperty(request.raw.socket, 'authorized', {
        configurable: true,
        value: true,
      });
      Object.defineProperty(request.raw.socket, 'getPeerCertificate', {
        configurable: true,
        value: () => ({
          subject: {
            CN: ['viewer-client', 'viewer-client-backup'],
          },
        }),
      });
    });
    app.get('/plugins/logging', {
      schema: {
        operationId: 'getPlugin',
      },
    }, async (request) => ({
      adminAuth: request.adminAuth,
    }));

    await app.ready();

    try {
      const response = await app.inject({
        method: 'GET',
        url: '/plugins/logging',
      });

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        adminAuth: {
          actor: 'viewer-client',
          method: 'mtls',
          role: 'viewer',
          certificateCn: 'viewer-client',
        },
      });
    } finally {
      await app.close();
    }
  });

  it('elevates trusted mTLS peers with admin OU to admin role', async () => {
    tlsAssets = createGeneratedTlsAssets();

    const adminConfig: AdminConfig = {
      port: 9090,
      enabled: true,
      auth: {
        requireAuthForReads: true,
        mtls: {
          certFile: tlsAssets.serverCertPath,
          keyFile: tlsAssets.serverKeyPath,
          caFile: tlsAssets.caCertPath,
        },
      },
    };

    const app = Fastify({ logger: false });
    registerAdminSecurity(app, {
      getAdminConfig: () => adminConfig,
    });
    app.addHook('onRequest', async (request) => {
      Object.defineProperty(request.raw.socket, 'authorized', {
        configurable: true,
        value: true,
      });
      Object.defineProperty(request.raw.socket, 'getPeerCertificate', {
        configurable: true,
        value: () => ({
          subject: {
            CN: 'admin-client',
            OU: 'admin',
          },
        }),
      });
    });
    app.put('/config', {
      schema: {
        operationId: 'updateConfig',
      },
    }, async (request) => ({
      adminAuth: request.adminAuth,
    }));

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

      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual({
        adminAuth: {
          actor: 'admin-client',
          method: 'mtls',
          role: 'admin',
          certificateCn: 'admin-client',
        },
      });
    } finally {
      await app.close();
    }
  });
});
