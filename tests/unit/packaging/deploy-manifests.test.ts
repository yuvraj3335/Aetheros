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
        aetheros?: {
          environment?: Record<string, string>;
        };
      };
    };

    expect(compose.services?.aetheros?.environment).toMatchObject({
      AETHEROS_TARGET: 'http://sample-app:8080',
      AETHEROS_PRESET: expect.any(String),
      AETHEROS_SCHEMA_PROFILE: expect.any(String),
      AETHEROS_ADMIN_PORT: '9090',
    });
  });

  it('keeps the kubernetes sidecar hardening controls in place', () => {
    const manifestText = fs.readFileSync(kubernetesPath, 'utf-8');
    const documents = readYamlDocuments(kubernetesPath) as Array<{
      kind?: string;
      spec?: {
        minAvailable?: number;
        podSelector?: {
          matchLabels?: Record<string, string>;
        };
        policyTypes?: string[];
        ingress?: Array<{
          from?: Array<{
            podSelector?: Record<string, unknown>;
          }>;
          ports?: Array<{
            port?: string | number;
            protocol?: string;
          }>;
        }>;
        template?: {
          spec?: {
            affinity?: {
              podAntiAffinity?: {
                preferredDuringSchedulingIgnoredDuringExecution?: Array<{
                  weight?: number;
                  podAffinityTerm?: {
                    topologyKey?: string;
                    labelSelector?: {
                      matchLabels?: Record<string, string>;
                    };
                  };
                }>;
              };
            };
            containers?: Array<{
              name?: string;
              readinessProbe?: { httpGet?: { path?: string; port?: string | number } };
              livenessProbe?: { httpGet?: { path?: string; port?: string | number } };
              resources?: {
                requests?: Record<string, string>;
                limits?: Record<string, string>;
              };
            }>;
          };
        };
      };
    }>;
    const deployment = documents.find((document) => document.kind === 'Deployment');
    const disruptionBudget = documents.find((document) => document.kind === 'PodDisruptionBudget');
    const networkPolicy = documents.find((document) => document.kind === 'NetworkPolicy');
    const templateSpec = deployment?.spec?.template?.spec;
    const aetheros = templateSpec?.containers?.find((container) => container.name === 'aetheros');
    const antiAffinity =
      templateSpec?.affinity?.podAntiAffinity?.preferredDuringSchedulingIgnoredDuringExecution?.[0];

    expect(aetheros?.readinessProbe?.httpGet).toMatchObject({
      path: '/health',
      port: 'admin',
    });
    expect(aetheros?.livenessProbe?.httpGet).toMatchObject({
      path: '/health',
      port: 'admin',
    });
    expect(aetheros?.resources?.requests).toMatchObject({
      cpu: expect.any(String),
      memory: expect.any(String),
    });
    expect(aetheros?.resources?.limits).toMatchObject({
      cpu: expect.any(String),
      memory: expect.any(String),
    });
    expect(antiAffinity).toMatchObject({
      weight: 100,
      podAffinityTerm: {
        topologyKey: 'kubernetes.io/hostname',
        labelSelector: {
          matchLabels: {
            app: 'aetheros-sidecar-demo',
          },
        },
      },
    });
    expect(disruptionBudget?.spec).toMatchObject({
      minAvailable: 1,
      selector: {
        matchLabels: {
          app: 'aetheros-sidecar-demo',
        },
      },
    });
    expect(networkPolicy?.spec?.policyTypes).toEqual(['Ingress']);
    expect(networkPolicy?.spec?.podSelector?.matchLabels).toEqual({
      app: 'aetheros-sidecar-demo',
    });
    expect(networkPolicy?.spec?.ingress).toMatchObject([
      {
        ports: [
          {
            port: 3000,
            protocol: 'TCP',
          },
        ],
      },
      {
        from: [
          {
            podSelector: {},
          },
        ],
        ports: [
          {
            port: 9090,
            protocol: 'TCP',
          },
        ],
      },
    ]);
    expect(manifestText).toContain('# Tune the demo app requests and limits to your real upstream profile.');
    expect(manifestText).toContain(
      '# Tune Aetheros for your real traffic shape. Higher request rates, body capture,',
    );
  });
});
