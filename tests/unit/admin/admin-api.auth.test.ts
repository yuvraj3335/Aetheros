import { createSign, generateKeyPairSync, type KeyObject } from 'node:crypto';
import fs from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { signAdminAuditEntry } from '../../../src/admin/audit-log.js';
import { createAdminKeyStore } from '../../../src/admin/key-store.js';
import {
  createGeneratedTlsAssets,
  type GeneratedTlsAssets,
} from '../../fixtures/tls-assets.js';
import {
  createAdminApiHarness,
  expectApiErrorResponse,
  type AdminApiHarness,
} from './admin-api.helpers.js';

interface OidcJwtIssuerHarness {
  issuerUrl: string;
  jwksUri: string;
  discoveryJwksUri: string;
  issueToken(options?: {
    additionalClaims?: Record<string, unknown>;
    audience?: string;
    clientId?: string;
    expiresAt?: number;
    issuedAt?: number;
    issuer?: string;
    kid?: string;
    privateKey?: KeyObject;
    subject?: string;
  }): string;
  issueInvalidSignatureToken(options?: {
    additionalClaims?: Record<string, unknown>;
    audience?: string;
    clientId?: string;
    expiresAt?: number;
    issuedAt?: number;
    issuer?: string;
    kid?: string;
    subject?: string;
  }): string;
  close(): Promise<void>;
}

function encodeJwtSegment(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function signJwt(header: object, payload: object, privateKey: KeyObject): string {
  const encodedHeader = encodeJwtSegment(header);
  const encodedPayload = encodeJwtSegment(payload);
  const signingInput = `${encodedHeader}.${encodedPayload}`;
  const signer = createSign('RSA-SHA256');
  signer.update(signingInput);
  signer.end();

  return `${signingInput}.${signer.sign(privateKey).toString('base64url')}`;
}

async function createOidcJwtIssuerHarness(options?: {
  advertisedJwksPath?: string;
}): Promise<OidcJwtIssuerHarness> {
  const primaryKeyPair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const alternateKeyPair = generateKeyPairSync('rsa', {
    modulusLength: 2048,
  });
  const keyId = 'admin-signing-key';
  const alternateKeyId = 'advertised-key';
  const primaryJwk = {
    ...(primaryKeyPair.publicKey.export({ format: 'jwk' }) as JsonWebKey),
    use: 'sig',
    alg: 'RS256',
    kid: keyId,
  };
  const alternateJwk = {
    ...(alternateKeyPair.publicKey.export({ format: 'jwk' }) as JsonWebKey),
    use: 'sig',
    alg: 'RS256',
    kid: alternateKeyId,
  };

  let issuerUrl = '';
  let discoveryJwksUri = '';
  const advertisedJwksPath = options?.advertisedJwksPath ?? '/jwks';
  const server = createServer((request, response) => {
    const pathname = request.url ? new URL(request.url, 'http://127.0.0.1').pathname : '/';

    if (pathname === '/.well-known/openid-configuration') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({
        issuer: issuerUrl,
        jwks_uri: discoveryJwksUri,
      }));
      return;
    }

    if (pathname === '/jwks') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({
        keys: [primaryJwk],
      }));
      return;
    }

    if (pathname === advertisedJwksPath && advertisedJwksPath !== '/jwks') {
      response.writeHead(200, { 'content-type': 'application/json' });
      response.end(JSON.stringify({
        keys: [alternateJwk],
      }));
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({
      error: 'not_found',
    }));
  });

  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject);
      resolve();
    });
  });

  const address = server.address() as AddressInfo | null;
  if (!address) {
    await new Promise<void>((resolve) => {
      server.close(() => resolve());
    });
    throw new Error('Failed to start test OIDC issuer');
  }

  issuerUrl = `http://127.0.0.1:${address.port}`;
  const jwksUri = `${issuerUrl}/jwks`;
  discoveryJwksUri = `${issuerUrl}${advertisedJwksPath}`;

  const issueToken = (tokenOptions?: {
    additionalClaims?: Record<string, unknown>;
    audience?: string;
    clientId?: string;
    expiresAt?: number;
    issuedAt?: number;
    issuer?: string;
    kid?: string;
    privateKey?: KeyObject;
    subject?: string;
  }): string => {
    const now = Math.floor(Date.now() / 1000);
    const issuedAt = tokenOptions?.issuedAt ?? now;
    const expiresAt = tokenOptions?.expiresAt ?? (issuedAt + 600);
    const clientId = tokenOptions?.clientId ?? 'operator-ui';
    const subject = tokenOptions?.subject ?? 'oidc-bearer-user';

    return signJwt(
      {
        alg: 'RS256',
        typ: 'at+jwt',
        kid: tokenOptions?.kid ?? keyId,
      },
      {
        iss: tokenOptions?.issuer ?? issuerUrl,
        aud: tokenOptions?.audience ?? clientId,
        sub: subject,
        exp: expiresAt,
        iat: issuedAt,
        jti: `${subject}-${issuedAt}`,
        client_id: clientId,
        ...(tokenOptions?.additionalClaims ?? {}),
      },
      tokenOptions?.privateKey ?? primaryKeyPair.privateKey,
    );
  };

  return {
    issuerUrl,
    jwksUri,
    discoveryJwksUri,
    issueToken,
    issueInvalidSignatureToken(tokenOptions) {
      return issueToken({
        ...tokenOptions,
        privateKey: alternateKeyPair.privateKey,
      });
    },
    close() {
      return new Promise<void>((resolve, reject) => {
        server.close((error) => {
          if (error) {
            reject(error);
            return;
          }

          resolve();
        });
      });
    },
  };
}

describe('Admin API auth', () => {
  let harness: AdminApiHarness;
  let tlsAssets: GeneratedTlsAssets | null;
  let oidcIssuer: OidcJwtIssuerHarness | null;
  let auditTempDir: string | null;

  beforeEach(async () => {
    harness = await createAdminApiHarness();
    tlsAssets = null;
    oidcIssuer = null;
    auditTempDir = null;
  });

  afterEach(async () => {
    await harness.cleanup();
    tlsAssets?.cleanup();
    if (oidcIssuer) {
      await oidcIssuer.close();
    }
    if (auditTempDir) {
      fs.rmSync(auditTempDir, { recursive: true, force: true });
    }
    tlsAssets = null;
    oidcIssuer = null;
    auditTempDir = null;
  });

  function bearerHeaders(token: string): Record<string, string> {
    return {
      authorization: `Bearer ${token}`,
    };
  }

  async function restartWithOidcBearer(options?: {
    adminGroup?: string;
    jwksUri?: string;
    roleClaimPath?: string;
    viewerGroup?: string;
  }): Promise<void> {
    if (!oidcIssuer) {
      throw new Error('OIDC issuer test harness is not configured');
    }

    delete harness.config.admin.auth;
    delete harness.config.admin.rateLimit;
    harness.config.admin.oidc = {
      issuerUrl: oidcIssuer.issuerUrl,
      clientId: 'operator-ui',
      clientSecret: 'oidc-client-secret',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      scopes: ['openid', 'profile', 'email'],
      ...(options?.jwksUri ? { jwksUri: options.jwksUri } : {}),
      ...(options?.roleClaimPath ? { roleClaimPath: options.roleClaimPath } : {}),
      ...(options?.adminGroup ? { adminGroup: options.adminGroup } : {}),
      ...(options?.viewerGroup ? { viewerGroup: options.viewerGroup } : {}),
    };
    await harness.restartAdmin();
  }

  async function restartWithApiKey(options?: {
    requireAuthForReads?: boolean;
    key?: string;
    role?: 'admin' | 'viewer';
    rateLimit?: AdminApiHarness['config']['admin']['rateLimit'];
  }): Promise<void> {
    harness.config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          role: options?.role ?? 'admin',
          value: options?.key ?? 'top-secret-admin-key',
        },
      ],
      ...(options?.requireAuthForReads ? { requireAuthForReads: true } : {}),
    };
    if (options?.rateLimit) {
      harness.config.admin.rateLimit = structuredClone(options.rateLimit);
    } else {
      delete harness.config.admin.rateLimit;
    }
    await harness.restartAdmin();
  }

  async function restartWithMtls(options?: {
    requireAuthForReads?: boolean;
  }): Promise<void> {
    tlsAssets = createGeneratedTlsAssets();
    harness.config.admin.auth = {
      ...(options?.requireAuthForReads ? { requireAuthForReads: true } : {}),
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    };
    delete harness.config.admin.rateLimit;
    await harness.restartAdmin();
  }

  function mockAuthorizedMtlsPeer(subject: { CN: string; OU?: string | string[] }): void {
    harness.admin.fastify.addHook('onRequest', async (request) => {
      Object.defineProperty(request.raw.socket, 'authorized', {
        configurable: true,
        value: true,
      });
      Object.defineProperty(request.raw.socket, 'getPeerCertificate', {
        configurable: true,
        value: () => ({
          subject,
        }),
      });
    });
  }

  it('requires authentication for mutating routes when admin API keys are configured', async () => {
    await restartWithApiKey();
    harness.adminAuditLogger.warn.mockClear();

    const readRes = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(readRes.statusCode).toBe(200);

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(unauthenticated.statusCode).toBe(401);
    expectApiErrorResponse(unauthenticated.json(), {
      code: 'unauthorized',
      message: 'Admin API authentication required via API key',
    });
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key',
        reason: 'missing-api-key',
      }),
      'Admin authentication failed',
    );

    const authenticated = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
  });

  it('fails closed on mutating routes when configured API key material cannot be resolved', async () => {
    const envName = 'AETHEROS_MISSING_ADMIN_KEY_UNDER_TEST';
    const previousValue = process.env[envName];
    delete process.env[envName];

    try {
      harness.config.admin.auth = {
        apiKeys: [
          {
            name: 'ops-missing-env',
            valueEnv: envName,
          },
        ],
      };
      await harness.restartAdmin();
      harness.adminAuditLogger.warn.mockClear();

      const unauthenticated = await harness.admin.fastify.inject({
        method: 'PUT',
        url: '/config',
        payload: {
          proxy: {
            timeout: 5000,
          },
        },
      });

      expect(unauthenticated.statusCode).toBe(401);
      expectApiErrorResponse(unauthenticated.json(), {
        code: 'unauthorized',
        message: 'Admin API authentication required via API key',
      });
      expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
      expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
        expect.objectContaining({
          auditEvent: 'admin.auth.failure',
          attemptedMethod: 'api-key',
          reason: 'missing-api-key',
          operationId: 'updateConfig',
        }),
        'Admin authentication failed',
      );
    } finally {
      if (previousValue === undefined) {
        delete process.env[envName];
      } else {
        process.env[envName] = previousValue;
      }
    }
  });

  it('requires authentication for recipe apply when admin API keys are configured', async () => {
    await restartWithApiKey();

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      payload: {
        recipeId: 'local-dev',
      },
    });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        recipeId: 'local-dev',
        actor: 'operator-ui',
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(authenticated.json()).toMatchObject({
      recipe: {
        id: 'local-dev',
        name: 'Local Dev',
      },
      revision: expect.objectContaining({
        actor: 'ops-primary',
      }),
    });
  });

  it('requires authentication for config import when admin API keys are configured', async () => {
    await restartWithApiKey();

    const payload = {
      format: 'otel',
      content: `
exporters:
  otlphttp/main:
    endpoint: https://otel.example.com
service:
  pipelines:
    logs:
      exporters: [otlphttp/main]
`,
    };

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      payload,
    });
    expect(unauthenticated.statusCode).toBe(401);
    expectApiErrorResponse(unauthenticated.json(), {
      code: 'unauthorized',
      message: 'Admin API authentication required via API key',
    });

    const authenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      headers: bearerHeaders('top-secret-admin-key'),
      payload,
    });

    expect(authenticated.statusCode).toBe(200);
    expect(authenticated.json()).toMatchObject({
      format: 'otel',
      config: {
        outputs: {
          otlp: [
            expect.objectContaining({
              url: 'https://otel.example.com/v1/logs',
            }),
          ],
        },
      },
    });
  });

  it('requires authentication for plugin preflight checks when admin API keys are configured', async () => {
    await restartWithApiKey();

    const unauthenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      payload: {
        includeConnectivity: true,
      },
    });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/preflight',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        includeConnectivity: true,
      },
    });

    expect(authenticated.statusCode).toBe(200);
    expect(harness.plugin.controlRuntime).toHaveBeenCalledWith('preflight', {
      includeConnectivity: true,
    });
  });

  it('supports X-API-Key authentication and key rotation', async () => {
    await restartWithApiKey({ key: 'initial-admin-key' });

    const initial = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      headers: {
        'x-api-key': 'initial-admin-key',
      },
      payload: {
        plugin: 'logging',
        match: { path: '/auth-initial' },
      },
    });
    expect(initial.statusCode).toBe(201);

    harness.config.admin.auth!.apiKeys = [
      {
        name: 'ops-primary',
        value: 'rotated-admin-key',
      },
    ];

    const stale = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      headers: {
        'x-api-key': 'initial-admin-key',
      },
      payload: {
        plugin: 'logging',
        match: { path: '/auth-stale' },
      },
    });
    expect(stale.statusCode).toBe(401);

    const rotated = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/rules',
      headers: {
        'x-api-key': 'rotated-admin-key',
      },
      payload: {
        plugin: 'logging',
        match: { path: '/auth-rotated' },
      },
    });
    expect(rotated.statusCode).toBe(201);
  });

  it('rejects expired managed API keys with a WWW-Authenticate expired header', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-auth-expired-key-'));
    const storePath = path.join(tempDir, 'admin-keys.json');

    try {
      const keyStore = createAdminKeyStore({ storePath });
      const expiredKey = keyStore.createKey({
        name: 'expired-key',
        role: 'viewer',
        scopes: ['write:*'],
        expiresAt: '2026-04-10T23:59:59.000Z',
      });

      harness.config.admin.keys = { storePath };
      harness.config.admin.auth = {};
      await harness.restartAdmin({ keyStore });

      const response = await harness.admin.fastify.inject({
        method: 'PUT',
        url: '/config',
        headers: bearerHeaders(expiredKey.plaintextKey),
        payload: {
          proxy: {
            timeout: 5000,
          },
        },
      });

      expect(response.statusCode).toBe(401);
      expect(response.headers['www-authenticate']).toBe('API-Key error="expired"');
      expectApiErrorResponse(response.json(), {
        code: 'unauthorized',
        message: 'Admin API authentication required via API key',
      });
      expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('allows viewer-scoped managed keys with write:* on mutating routes', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-auth-write-scope-'));
    const storePath = path.join(tempDir, 'admin-keys.json');

    try {
      const keyStore = createAdminKeyStore({ storePath });
      const writerKey = keyStore.createKey({
        name: 'writer-key',
        role: 'viewer',
        scopes: ['write:*'],
      });

      harness.config.admin.keys = { storePath };
      harness.config.admin.auth = {};
      await harness.restartAdmin({ keyStore });

      const response = await harness.admin.fastify.inject({
        method: 'PUT',
        url: '/config',
        headers: bearerHeaders(writerKey.plaintextKey),
        payload: {
          proxy: {
            timeout: 5000,
          },
        },
      });

      expect(response.statusCode).toBe(200);
      expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
      expect(keyStore.getKey(writerKey.record.id)?.lastUsedAt).not.toBeNull();
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('allows operation-scoped managed keys only on matching mutations and updates lastUsedAt after auth', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-auth-operation-scope-'));
    const storePath = path.join(tempDir, 'admin-keys.json');
    const timestamps = [
      new Date('2026-04-11T10:00:00.000Z'),
      new Date('2026-04-11T10:05:00.000Z'),
      new Date('2026-04-11T10:10:00.000Z'),
    ];

    try {
      const keyStore = createAdminKeyStore({
        storePath,
        now: () => timestamps.shift() ?? new Date('2026-04-11T10:10:00.000Z'),
      });
      const scopedKey = keyStore.createKey({
        name: 'config-writer',
        role: 'viewer',
        scopes: ['updateConfig'],
      });

      harness.config.admin.keys = { storePath };
      harness.config.admin.auth = {};
      await harness.restartAdmin({ keyStore });

      const allowed = await harness.admin.fastify.inject({
        method: 'PUT',
        url: '/config',
        headers: bearerHeaders(scopedKey.plaintextKey),
        payload: {
          proxy: {
            timeout: 5000,
          },
        },
      });

      expect(allowed.statusCode).toBe(200);
      expect(keyStore.getKey(scopedKey.record.id)?.lastUsedAt).toBe('2026-04-11T10:05:00.000Z');

      const forbidden = await harness.admin.fastify.inject({
        method: 'POST',
        url: '/rules',
        headers: bearerHeaders(scopedKey.plaintextKey),
        payload: {
          plugin: 'logging',
          match: { path: '/scope-miss' },
        },
      });

      expect(forbidden.statusCode).toBe(403);
      expect(keyStore.getKey(scopedKey.record.id)?.lastUsedAt).toBe('2026-04-11T10:10:00.000Z');
    } finally {
      fs.rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('accepts verified OIDC bearer tokens for mutating routes when jwksUri is configured', async () => {
    oidcIssuer = await createOidcJwtIssuerHarness({
      advertisedJwksPath: '/advertised-jwks',
    });
    await restartWithOidcBearer({
      adminGroup: 'aetheros-admins',
      jwksUri: oidcIssuer.jwksUri,
      roleClaimPath: 'groups',
      viewerGroup: 'aetheros-viewers',
    });
    harness.adminAuditLogger.info.mockClear();

    const response = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders(oidcIssuer.issueToken({
        additionalClaims: {
          groups: ['aetheros-admins'],
        },
      })),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'oidc-bearer-user',
        authMethod: 'oidc-bearer',
        authRole: 'admin',
      }),
      'Admin authentication succeeded',
    );
  });

  it('falls back to viewer role for OIDC bearer tokens whose role claim does not map to admin', async () => {
    oidcIssuer = await createOidcJwtIssuerHarness();
    await restartWithOidcBearer({
      adminGroup: 'aetheros-admins',
      roleClaimPath: 'groups',
      viewerGroup: 'aetheros-viewers',
    });
    harness.adminAuditLogger.info.mockClear();
    harness.adminLogger.info.mockClear();

    const response = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders(oidcIssuer.issueToken({
        subject: 'oidc-viewer-subject',
        additionalClaims: {
          groups: ['aetheros-viewers'],
        },
      })),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(response.statusCode).toBe(403);
    expectApiErrorResponse(response.json(), {
      code: 'forbidden',
      message: 'Admin API requires an admin-scoped credential for this operation',
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'oidc-viewer-subject',
        authMethod: 'oidc-bearer',
        authRole: 'viewer',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'oidc-viewer-subject',
        authMethod: 'oidc-bearer',
        authRole: 'viewer',
        operationId: 'updateConfig',
        statusCode: 403,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('accepts OIDC bearer tokens that expired within the 30 second clock tolerance', async () => {
    oidcIssuer = await createOidcJwtIssuerHarness();
    await restartWithOidcBearer({
      adminGroup: 'aetheros-admins',
      roleClaimPath: 'groups',
    });
    const now = Math.floor(Date.now() / 1000);

    const response = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders(oidcIssuer.issueToken({
        additionalClaims: {
          groups: ['aetheros-admins'],
        },
        issuedAt: now - 120,
        expiresAt: now - 15,
      })),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(response.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
  });

  it('rejects OIDC bearer tokens that expired outside the 30 second clock tolerance', async () => {
    oidcIssuer = await createOidcJwtIssuerHarness();
    await restartWithOidcBearer();
    harness.adminAuditLogger.warn.mockClear();
    const now = Math.floor(Date.now() / 1000);

    const response = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders(oidcIssuer.issueToken({
        issuedAt: now - 240,
        expiresAt: now - 90,
      })),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(response.statusCode).toBe(401);
    expectApiErrorResponse(response.json(), {
      code: 'unauthorized',
      message: 'Admin API authentication required via Bearer token or OIDC session',
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key-or-oidc',
        reason: 'invalid-bearer-token',
      }),
      'Admin authentication failed',
    );
  });

  it('rejects OIDC bearer tokens with an invalid signature', async () => {
    oidcIssuer = await createOidcJwtIssuerHarness();
    await restartWithOidcBearer();
    harness.adminAuditLogger.warn.mockClear();

    const response = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders(oidcIssuer.issueInvalidSignatureToken()),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(response.statusCode).toBe(401);
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key-or-oidc',
        reason: 'invalid-bearer-token',
      }),
      'Admin authentication failed',
    );
  });

  it('keeps public read routes public while still protecting mutations when OIDC is configured without read auth', async () => {
    oidcIssuer = await createOidcJwtIssuerHarness();
    await restartWithOidcBearer();
    harness.adminAuditLogger.warn.mockClear();

    const readRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/health',
    });
    expect(readRes.statusCode).toBe(200);
    expect(readRes.json()).toMatchObject({
      status: 'ok',
    });

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(mutationRes.statusCode).toBe(401);
    expectApiErrorResponse(mutationRes.json(), {
      code: 'unauthorized',
      message: 'Admin API authentication required via Bearer token or OIDC session',
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key-or-oidc',
        reason: 'missing-oidc-session',
        operationId: 'updateConfig',
      }),
      'Admin authentication failed',
    );
  });

  it('can require authentication for read routes', async () => {
    await restartWithApiKey({ requireAuthForReads: true });

    const unauthenticated = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins/logging' });
    expect(unauthenticated.statusCode).toBe(401);

    const authenticated = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
      headers: bearerHeaders('top-secret-admin-key'),
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it('allows viewer-scoped keys on reads but rejects mutating routes', async () => {
    await restartWithApiKey({
      requireAuthForReads: true,
      role: 'viewer',
    });
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const readRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
      headers: bearerHeaders('top-secret-admin-key'),
    });
    expect(readRes.statusCode).toBe(200);

    const importRes = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/config/import',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        format: 'otel',
        content: `
exporters:
  otlphttp/main:
    endpoint: https://otel.example.com
service:
  pipelines:
    logs:
      exporters: [otlphttp/main]
`,
      },
    });
    expect(importRes.statusCode).toBe(200);

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(mutationRes.statusCode).toBe(403);
    expectApiErrorResponse(mutationRes.json(), {
      code: 'forbidden',
      message: 'Admin API requires an admin-scoped credential for this operation',
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'ops-primary',
        authRole: 'viewer',
        operationId: 'updateConfig',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'ops-primary',
        authRole: 'viewer',
        operationId: 'updateConfig',
        statusCode: 403,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('allows viewer-scoped keys to read GET /audit when read auth is required', async () => {
    auditTempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-admin-audit-auth-'));
    const auditFilePath = path.join(auditTempDir, 'admin-audit.log');
    harness.config.admin.auditHmacSecret = 'audit-secret';
    harness.config.admin.audit = {
      filePath: auditFilePath,
    };
    fs.writeFileSync(auditFilePath, `${JSON.stringify(signAdminAuditEntry({
      timestamp: '2026-04-11T10:00:00.000Z',
      actor: 'ops-primary',
      action: 'updateConfig',
      before: { proxy: { timeout: 30000 } },
      after: { proxy: { timeout: 5000 } },
      sourceIp: '203.0.113.44',
    }, 'audit-secret'))}\n`, 'utf8');

    await restartWithApiKey({
      requireAuthForReads: true,
      role: 'viewer',
    });
    harness.adminAuditLogger.info.mockClear();

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/audit',
      headers: bearerHeaders('top-secret-admin-key'),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      entries: [
        expect.objectContaining({
          actor: 'ops-primary',
          action: 'updateConfig',
          sourceIp: '203.0.113.44',
        }),
      ],
      page: {
        limit: 100,
        returned: 1,
        totalMatched: 1,
        hasMore: false,
        nextUntil: null,
      },
    });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'ops-primary',
        authRole: 'viewer',
        operationId: 'getAuditEntries',
      }),
      'Admin authentication succeeded',
    );
  });

  it('treats trusted mTLS certificates as viewer-scoped unless OU explicitly requests admin', async () => {
    await restartWithMtls({ requireAuthForReads: true });
    mockAuthorizedMtlsPeer({
      CN: 'viewer-client',
    });
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const readRes = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/plugins/logging',
    });
    expect(readRes.statusCode).toBe(200);

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(mutationRes.statusCode).toBe(403);
    expectApiErrorResponse(mutationRes.json(), {
      code: 'forbidden',
      message: 'Admin API requires an admin-scoped credential for this operation',
    });
    expect(harness.proxyUpdateSpy).not.toHaveBeenCalled();
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'viewer-client',
        authMethod: 'mtls',
        authRole: 'viewer',
        certificateCn: 'viewer-client',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'viewer-client',
        authMethod: 'mtls',
        authRole: 'viewer',
        operationId: 'updateConfig',
        statusCode: 403,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('allows admin mutations for trusted mTLS certificates with admin OU', async () => {
    await restartWithMtls();
    mockAuthorizedMtlsPeer({
      CN: 'admin-client',
      OU: 'admin',
    });
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const mutationRes = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(mutationRes.statusCode).toBe(200);
    expect(harness.proxyUpdateSpy).toHaveBeenCalledWith({ timeout: 5000 });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'admin-client',
        authMethod: 'mtls',
        authRole: 'admin',
        certificateCn: 'admin-client',
      }),
      'Admin authentication succeeded',
    );
  });

  it('returns 429 after repeated authentication failures from the same IP', async () => {
    await restartWithApiKey({
      rateLimit: {
        global: {
          enabled: false,
        },
        authFailures: {
          maxFailures: 2,
          windowMs: 60000,
        },
      },
    });
    harness.adminAuditLogger.warn.mockClear();

    const requestOptions = {
      method: 'PUT' as const,
      url: '/config',
      remoteAddress: '203.0.113.10',
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    };

    const firstFailure = await harness.admin.fastify.inject(requestOptions);
    expect(firstFailure.statusCode).toBe(401);

    const secondFailure = await harness.admin.fastify.inject(requestOptions);
    expect(secondFailure.statusCode).toBe(401);

    const throttled = await harness.admin.fastify.inject(requestOptions);
    expect(throttled.statusCode).toBe(429);
    expectApiErrorResponse(throttled.json(), {
      code: 'rate_limited',
      message: 'Too many failed authentication attempts. Try again later.',
    });
    expect(throttled.headers['retry-after']).toBeDefined();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.failure',
        attemptedMethod: 'api-key',
        reason: 'missing-api-key',
        sourceIp: '203.0.113.10',
      }),
      'Admin authentication failed',
    );
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.rate_limit',
        rateLimit: 'auth-failures',
        attemptedMethod: 'api-key',
        reason: 'missing-api-key',
        sourceIp: '203.0.113.10',
        statusCode: 429,
      }),
      'Admin authentication failure rate limit triggered',
    );

    const authenticated = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      remoteAddress: '203.0.113.20',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });
    expect(authenticated.statusCode).toBe(200);
  });

  it('allows PATCH CORS preflight requests for metric alert threshold updates', async () => {
    const res = await harness.admin.fastify.inject({
      method: 'OPTIONS',
      url: '/metrics/alerts/runtime-error/threshold',
      headers: {
        host: 'admin.aetheros.test',
        origin: 'http://admin.aetheros.test',
        'access-control-request-method': 'PATCH',
      },
    });

    expect(res.statusCode).toBe(204);
    expect(res.headers['access-control-allow-origin']).toBe('http://admin.aetheros.test');
    expect(res.headers['access-control-allow-methods']).toContain('PATCH');
  });

  it('returns 429 when the global admin request rate limit is exceeded', async () => {
    await restartWithApiKey({
      rateLimit: {
        global: {
          maxRequests: 2,
          windowMs: 60000,
        },
        authFailures: {
          enabled: false,
        },
      },
    });
    harness.adminAuditLogger.warn.mockClear();

    const first = await harness.admin.fastify.inject({ method: 'GET', url: '/health' });
    expect(first.statusCode).toBe(200);

    const second = await harness.admin.fastify.inject({ method: 'GET', url: '/plugins' });
    expect(second.statusCode).toBe(200);

    const throttled = await harness.admin.fastify.inject({ method: 'GET', url: '/metrics/alerts' });
    expect(throttled.statusCode).toBe(429);
    expectApiErrorResponse(throttled.json(), {
      code: 'rate_limited',
      message: 'Admin API rate limit exceeded. Try again later.',
    });
    expect(throttled.headers['retry-after']).toBeDefined();
    expect(harness.adminAuditLogger.warn).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.rate_limit',
        rateLimit: 'global',
        statusCode: 429,
      }),
      'Admin request rate limit triggered',
    );
  });

  it('redacts admin auth secrets from /config', async () => {
    tlsAssets = createGeneratedTlsAssets();
    harness.config.admin.auth = {
      apiKeys: [
        {
          name: 'ops-primary',
          value: 'super-secret-admin-key',
        },
      ],
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    };
    harness.config.admin.oidc = {
      issuerUrl: 'https://idp.example.com',
      clientId: 'operator-ui',
      clientSecret: 'oidc-client-secret',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      jwksUri: 'https://idp.example.com/.well-known/jwks.json',
      scopes: ['openid', 'profile', 'email'],
    };
    harness.config.admin.hub = {
      url: 'https://fleet.example.com/hub',
      heartbeatIntervalMs: 45000,
    };
    harness.config.admin.auditHmacSecret = 'super-secret-audit-key';
    harness.config.admin.audit = {
      filePath: '/var/log/aetheros-admin-audit.log',
      maxSizeBytes: 4096,
      siem: {
        type: 'webhook',
        url: 'https://logs.example.com/audit',
        authHeader: 'Bearer super-secret-siem-token',
      },
    };
    await harness.restartAdmin();

    const res = await harness.admin.fastify.inject({
      method: 'GET',
      url: '/config',
      headers: bearerHeaders('super-secret-admin-key'),
    });

    expect(res.statusCode).toBe(200);
    expect(res.json().admin.auth).toEqual({
      apiKeys: [
        {
          name: 'ops-primary',
          role: 'admin',
          value: '[REDACTED]',
        },
      ],
      mtls: {
        certFile: tlsAssets.serverCertPath,
        keyFile: tlsAssets.serverKeyPath,
        caFile: tlsAssets.caCertPath,
      },
    });
    expect(res.json().admin.oidc).toEqual({
      issuerUrl: 'https://idp.example.com',
      clientId: 'operator-ui',
      clientSecret: '[REDACTED]',
      redirectUri: 'https://admin.example.com/admin/oidc/callback',
      jwksUri: 'https://idp.example.com/.well-known/jwks.json',
      sessionMaxAgeSec: 3600,
      scopes: ['openid', 'profile', 'email'],
    });
    expect(res.json().admin.hub).toEqual({
      url: 'https://fleet.example.com/hub',
      heartbeatIntervalMs: 45000,
    });
    expect(res.json().admin.auditHmacSecret).toBe('[REDACTED]');
    expect(res.json().admin.audit).toEqual({
      filePath: '/var/log/aetheros-admin-audit.log',
      maxSizeBytes: 4096,
      siem: {
        type: 'webhook',
        url: 'https://logs.example.com/audit',
        authHeader: '[REDACTED]',
      },
    });
  });

  it('records the authenticated actor in config history revisions', async () => {
    await restartWithApiKey();

    const res = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/plugins/logging/config/history/apply',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        config: { preset: 'dev', level: 'debug' },
        actor: 'operator-ui',
        changeSummary: 'Promote debug preset',
      },
    });

    expect(res.statusCode).toBe(200);
    expect(res.json()).toMatchObject({
      revision: expect.objectContaining({
        source: 'operator-ui',
        actor: 'ops-primary',
        changeSummary: 'Promote debug preset',
      }),
    });
  });

  it('emits actor-aware audit logs for mutating operations', async () => {
    await restartWithApiKey();
    harness.adminLogger.info.mockClear();
    harness.adminAuditLogger.info.mockClear();

    const res = await harness.admin.fastify.inject({
      method: 'PUT',
      url: '/config',
      remoteAddress: '203.0.113.42',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        proxy: {
          timeout: 5000,
        },
      },
    });

    expect(res.statusCode).toBe(200);
    expect(harness.adminLogger.child).toHaveBeenCalledWith({
      audit: true,
      auditScope: 'admin-auth',
    });
    expect(harness.adminAuditLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        auditEvent: 'admin.auth.success',
        actor: 'ops-primary',
        authMethod: 'api-key',
        authRole: 'admin',
        keyName: 'ops-primary',
        sourceIp: '203.0.113.42',
        operationId: 'updateConfig',
      }),
      'Admin authentication succeeded',
    );
    expect(harness.adminLogger.info).toHaveBeenCalledWith(
      expect.objectContaining({
        actor: 'ops-primary',
        authMethod: 'api-key',
        authRole: 'admin',
        operationId: 'updateConfig',
        statusCode: 200,
      }),
      'Admin API mutating operation completed',
    );
  });

  it('protects recipe apply as a mutating admin operation', async () => {
    await restartWithApiKey();

    const unauthorized = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      payload: {
        recipeId: 'local-dev',
      },
    });

    expect(unauthorized.statusCode).toBe(401);

    const authorized = await harness.admin.fastify.inject({
      method: 'POST',
      url: '/recipes/apply',
      headers: bearerHeaders('top-secret-admin-key'),
      payload: {
        recipeId: 'local-dev',
        actor: 'operator-ui',
      },
    });

    expect(authorized.statusCode).toBe(200);
    expect(authorized.json()).toMatchObject({
      recipe: {
        id: 'local-dev',
        name: 'Local Dev',
      },
      revision: expect.objectContaining({
        actor: 'ops-primary',
        source: 'operator-ui',
      }),
    });
  });
});
