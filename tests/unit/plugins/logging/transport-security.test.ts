import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  closeTransportDispatchers,
  inspectTransportTlsPosture,
  resolveTransportTls,
  sanitizeTransportTlsConfig,
} from '../../../../src/plugins/logging/transport-security.js';

const tempDirectories: string[] = [];

afterEach(async () => {
  await closeTransportDispatchers([]);
  delete process.env.LOG_TLS_CA;
  delete process.env.LOG_TLS_CERT;
  delete process.env.LOG_TLS_PASSPHRASE;

  while (tempDirectories.length > 0) {
    fs.rmSync(tempDirectories.pop()!, { recursive: true, force: true });
  }
});

describe('logging transport security', () => {
  it('redacts inline TLS material while preserving env and file references', () => {
    expect(sanitizeTransportTlsConfig({
      verify: false,
      serverName: 'collector.internal',
      ca: 'inline-ca',
      cert: 'inline-cert',
      key: 'inline-key',
      passphrase: 'inline-passphrase',
      caEnv: 'LOG_TLS_CA',
      certFile: './certs/client.pem',
    })).toEqual({
      verify: false,
      serverName: 'collector.internal',
      ca: '[REDACTED]',
      cert: '[REDACTED]',
      key: '[REDACTED]',
      passphrase: '[REDACTED]',
      caEnv: 'LOG_TLS_CA',
      certFile: './certs/client.pem',
    });
  });

  it('resolves env and file-backed TLS material into runtime summaries', async () => {
    process.env.LOG_TLS_CERT = 'CERT DATA';
    process.env.LOG_TLS_PASSPHRASE = 'passphrase-secret';

    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-transport-tls-'));
    tempDirectories.push(directory);
    const caPath = path.join(directory, 'ca.pem');
    const keyPath = path.join(directory, 'client-key.pem');
    fs.writeFileSync(caPath, 'CA DATA');
    fs.writeFileSync(keyPath, 'KEY DATA');

    const resolved = resolveTransportTls('https://logs.example.com/intake', {
      verify: false,
      serverName: 'collector.internal',
      caFile: caPath,
      certEnv: 'LOG_TLS_CERT',
      keyFile: keyPath,
      passphraseEnv: 'LOG_TLS_PASSPHRASE',
    }, 'logging.outputs.http[0]');

    expect(resolved).toBeDefined();
    expect(resolved?.summary).toEqual({
      verify: false,
      serverName: 'collector.internal',
      customCa: true,
      mtls: true,
      sources: {
        ca: `file:${caPath}`,
        cert: 'env:LOG_TLS_CERT',
        key: `file:${keyPath}`,
        passphrase: 'env:LOG_TLS_PASSPHRASE',
      },
    });

    await closeTransportDispatchers([resolved?.dispatcher]);
  });

  it('rejects partial mTLS configuration', () => {
    expect(() => resolveTransportTls('https://logs.example.com/intake', {
      cert: 'CERT DATA',
    }, 'logging.outputs.http[0]')).toThrow('must be configured together');
  });

  it('rejects TLS options on non-https destinations', () => {
    expect(() => resolveTransportTls('http://logs.example.com/intake', {
      verify: false,
    }, 'logging.outputs.http[0]')).toThrow('requires an https:// destination');
  });

  it('reports a minimal healthy posture when TLS is enabled without external secret references', () => {
    expect(inspectTransportTlsPosture({
      verify: false,
      serverName: 'collector.internal',
    }, 'logging.outputs.http[0]')).toEqual({
      component: 'tls',
      status: 'healthy',
      ready: true,
      summary: 'TLS is enabled without external secret references',
      issues: [],
      references: [],
      remediation: [],
    });
  });
});
