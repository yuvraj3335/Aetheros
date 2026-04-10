import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export interface GeneratedTlsAssets {
  directory: string;
  caCertPath: string;
  caKeyPath: string;
  serverCertPath: string;
  serverKeyPath: string;
  clientCertPath: string;
  clientKeyPath: string;
  adminClientCertPath: string;
  adminClientKeyPath: string;
  cleanup(): void;
}

export function createGeneratedTlsAssets(): GeneratedTlsAssets {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-tls-assets-'));
  const caKeyPath = path.join(directory, 'ca-key.pem');
  const caCertPath = path.join(directory, 'ca.pem');
  const serverKeyPath = path.join(directory, 'server-key.pem');
  const serverCsrPath = path.join(directory, 'server.csr');
  const serverCertPath = path.join(directory, 'server.pem');
  const serverExtPath = path.join(directory, 'server.ext');
  const clientKeyPath = path.join(directory, 'client-key.pem');
  const clientCsrPath = path.join(directory, 'client.csr');
  const clientCertPath = path.join(directory, 'client.pem');
  const clientExtPath = path.join(directory, 'client.ext');
  const adminClientKeyPath = path.join(directory, 'admin-client-key.pem');
  const adminClientCsrPath = path.join(directory, 'admin-client.csr');
  const adminClientCertPath = path.join(directory, 'admin-client.pem');
  const adminClientExtPath = path.join(directory, 'admin-client.ext');
  const serialPath = path.join(directory, 'ca.srl');

  fs.writeFileSync(serverExtPath, [
    'subjectAltName=DNS:localhost',
    'extendedKeyUsage=serverAuth',
  ].join('\n'));
  fs.writeFileSync(clientExtPath, 'extendedKeyUsage=clientAuth\n');
  fs.writeFileSync(adminClientExtPath, 'extendedKeyUsage=clientAuth\n');

  runOpenSsl([
    'req',
    '-x509',
    '-newkey', 'rsa:2048',
    '-sha256',
    '-nodes',
    '-days', '1',
    '-subj', '/CN=Aetheros Test CA',
    '-keyout', caKeyPath,
    '-out', caCertPath,
  ]);

  runOpenSsl([
    'req',
    '-newkey', 'rsa:2048',
    '-nodes',
    '-subj', '/CN=localhost',
    '-keyout', serverKeyPath,
    '-out', serverCsrPath,
  ]);

  runOpenSsl([
    'x509',
    '-req',
    '-in', serverCsrPath,
    '-CA', caCertPath,
    '-CAkey', caKeyPath,
    '-CAcreateserial',
    '-CAserial', serialPath,
    '-out', serverCertPath,
    '-days', '1',
    '-sha256',
    '-extfile', serverExtPath,
  ]);

  runOpenSsl([
    'req',
    '-newkey', 'rsa:2048',
    '-nodes',
    '-subj', '/CN=aetheros-client',
    '-keyout', clientKeyPath,
    '-out', clientCsrPath,
  ]);

  runOpenSsl([
    'x509',
    '-req',
    '-in', clientCsrPath,
    '-CA', caCertPath,
    '-CAkey', caKeyPath,
    '-CAserial', serialPath,
    '-out', clientCertPath,
    '-days', '1',
    '-sha256',
    '-extfile', clientExtPath,
  ]);

  runOpenSsl([
    'req',
    '-newkey', 'rsa:2048',
    '-nodes',
    '-subj', '/CN=aetheros-admin-client/OU=admin',
    '-keyout', adminClientKeyPath,
    '-out', adminClientCsrPath,
  ]);

  runOpenSsl([
    'x509',
    '-req',
    '-in', adminClientCsrPath,
    '-CA', caCertPath,
    '-CAkey', caKeyPath,
    '-CAserial', serialPath,
    '-out', adminClientCertPath,
    '-days', '1',
    '-sha256',
    '-extfile', adminClientExtPath,
  ]);

  return {
    directory,
    caCertPath,
    caKeyPath,
    serverCertPath,
    serverKeyPath,
    clientCertPath,
    clientKeyPath,
    adminClientCertPath,
    adminClientKeyPath,
    cleanup() {
      fs.rmSync(directory, { recursive: true, force: true });
    },
  };
}

function runOpenSsl(args: string[]): void {
  execFileSync('openssl', args, {
    stdio: 'ignore',
  });
}
