import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { describe, expect, it } from 'vitest';

const composePath = path.resolve(import.meta.dirname, '../../../deploy/docker-compose.sidecar.yaml');
const kubernetesPath = path.resolve(import.meta.dirname, '../../../deploy/kubernetes-sidecar.yaml');

function readYamlFile(filePath: string): unknown {
  return yaml.load(fs.readFileSync(filePath, 'utf-8'));
}

function readYamlDocuments(filePath: string): unknown[] {
  return yaml.loadAll(fs.readFileSync(filePath, 'utf-8'));
}

describe('packaging manifests', () => {
  it('documents the env-only quick-start path for docker compose', () => {
    const compose = readYamlFile(composePath) as {
      services?: {
        plugcore?: {
          environment?: Record<string, string>;
        };
      };
    };

    expect(compose.services?.plugcore?.environment).toMatchObject({
      PLUGCORE_TARGET: 'http://sample-app:8080',
      PLUGCORE_PRESET: expect.any(String),
      PLUGCORE_SCHEMA_PROFILE: expect.any(String),
      PLUGCORE_ADMIN_PORT: '9090',
    });
  });

  it('keeps the kubernetes sidecar probes and resource bounds in place', () => {
    const documents = readYamlDocuments(kubernetesPath) as Array<{
      kind?: string;
      spec?: {
        template?: {
          spec?: {
            containers?: Array<Record<string, unknown>>;
          };
        };
      };
    }>;
    const deployment = documents.find((document) => document.kind === 'Deployment');
    const plugcore = deployment?.spec?.template?.spec?.containers?.find((container) => container.name === 'plugcore') as
      | {
        readinessProbe?: { httpGet?: { path?: string; port?: string | number } };
        livenessProbe?: { httpGet?: { path?: string; port?: string | number } };
        resources?: {
          requests?: Record<string, string>;
          limits?: Record<string, string>;
        };
      }
      | undefined;

    expect(plugcore?.readinessProbe?.httpGet).toMatchObject({
      path: '/health',
      port: 'admin',
    });
    expect(plugcore?.livenessProbe?.httpGet).toMatchObject({
      path: '/health',
      port: 'admin',
    });
    expect(plugcore?.resources?.requests).toMatchObject({
      cpu: expect.any(String),
      memory: expect.any(String),
    });
    expect(plugcore?.resources?.limits).toMatchObject({
      cpu: expect.any(String),
      memory: expect.any(String),
    });
  });
});
