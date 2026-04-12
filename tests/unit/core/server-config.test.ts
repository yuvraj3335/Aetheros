import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { loadConfig } from '../../../src/config/loader.js';
import { AetherosServer } from '../../../src/core/server.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';
import { RuntimeMetricsCollector } from '../../../src/telemetry/runtime-metrics.js';

describe('AetherosServer config bootstrap', () => {
  const tempPaths: string[] = [];

  afterEach(() => {
    delete process.env.AETHEROS_TARGET;
    delete process.env.AETHEROS_PRESET;
    delete process.env.AETHEROS_SCHEMA_PROFILE;
    delete process.env.AETHEROS_SERVER_PORT;
    delete process.env.AETHEROS_PROXY_TIMEOUT;
    for (const tempPath of tempPaths.splice(0)) {
      fs.rmSync(tempPath, { recursive: true, force: true });
    }
  });

  it('loads config files whose logging rules depend on base enrichment profiles', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'aetheros-server-config-'));
    tempPaths.push(tempDir);

    const configPath = path.join(tempDir, 'aetheros.yaml');
    fs.writeFileSync(configPath, `
server:
  port: 3000
  host: '127.0.0.1'
proxy:
  target: 'http://localhost:8080'
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      templates:
        enrichmentProfiles:
          serviceShared:
            staticFields:
              team: 'platform'
rules:
  - plugin: 'logging'
    match:
      path: '/orders'
    config:
      enrichment:
        profiles: ['serviceShared']
`.trimStart());

    const server = AetherosServer.fromConfig(configPath);

    expect(server.getConfig()?.rules).toHaveLength(1);
    expect(server.getRuntimeMetricsCollector().getSnapshot().configLoadDurationMs.count).toBe(1);
  });

  it('creates a server from a resolved env-only config object', () => {
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_PRESET = 'service';
    process.env.AETHEROS_SCHEMA_PROFILE = 'ecs';

    const config = loadConfig();
    const server = AetherosServer.fromConfigObject(config);

    expect(server.getConfig()).toMatchObject({
      proxy: {
        target: 'http://backend:8080',
      },
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
          config: {
            preset: 'service',
            schemaProfile: 'ecs',
          },
        },
      },
    });
  });

  it('rejects NaN and Infinity env overrides during startup validation', () => {
    process.env.AETHEROS_TARGET = 'http://backend:8080';
    process.env.AETHEROS_SERVER_PORT = 'NaN';
    process.env.AETHEROS_PROXY_TIMEOUT = 'Infinity';
    const runtimeMetrics = new RuntimeMetricsCollector();

    expect(() => AetherosServer.fromConfigObject(
      loadConfig(undefined, { metrics: runtimeMetrics }),
      { runtimeMetrics },
    )).toThrow('Invalid configuration');
    expect(() => AetherosServer.fromConfigObject(
      loadConfig(undefined, { metrics: runtimeMetrics }),
      { runtimeMetrics },
    )).toThrow('/server/port');
    expect(() => AetherosServer.fromConfigObject(
      loadConfig(undefined, { metrics: runtimeMetrics }),
      { runtimeMetrics },
    )).toThrow('/proxy/timeout');

    const snapshot = runtimeMetrics.getSnapshot();
    expect(snapshot.configLoadDurationMs.count).toBe(3);
    expect(snapshot.validation).toEqual({
      totalErrors: 6,
      scopes: [
        { scope: 'bootstrap', totalErrors: 6 },
      ],
    });
  });

  it('returns aligned rule snapshots across rule engine swaps', () => {
    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      proxy: { target: 'http://localhost:8080' },
      registry: new PluginRegistry(),
      rules: [
        {
          id: 'rule-1',
          plugin: 'logging',
          match: { path: '/orders' },
        },
      ],
    });

    expect(server.getRuleSnapshot()).toEqual({
      rules: [
        {
          id: 'rule-1',
          plugin: 'logging',
          match: { path: '/orders' },
        },
      ],
      stats: [
        {
          id: 'rule-1',
          plugin: 'logging',
          enabled: true,
          totalMatches: 0,
          lastMatchAt: null,
        },
      ],
    });

    server.updateRules([
      {
        id: 'rule-2',
        plugin: 'logging',
        match: { path: '/health' },
        enabled: false,
      },
    ]);

    expect(server.getRuleSnapshot()).toEqual({
      rules: [
        {
          id: 'rule-2',
          plugin: 'logging',
          match: { path: '/health' },
          enabled: false,
        },
      ],
      stats: [
        {
          id: 'rule-2',
          plugin: 'logging',
          enabled: false,
          totalMatches: 0,
          lastMatchAt: null,
        },
      ],
    });
  });

  it('rejects programmatic construction when initial rules exceed maxRules', () => {
    expect(() => new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      maxRules: 1,
      proxy: { target: 'http://localhost:8080' },
      registry: new PluginRegistry(),
      rules: [
        {
          id: 'rule-1',
          plugin: 'logging',
          match: { path: '/orders' },
        },
        {
          id: 'rule-2',
          plugin: 'logging',
          match: { path: '/health' },
        },
      ],
    })).toThrow('must contain no more than 1 rule');
  });

  it('rejects rule updates that exceed maxRules', () => {
    const server = new AetherosServer({
      port: 0,
      host: '127.0.0.1',
      maxRules: 1,
      proxy: { target: 'http://localhost:8080' },
      registry: new PluginRegistry(),
      rules: [
        {
          id: 'rule-1',
          plugin: 'logging',
          match: { path: '/orders' },
        },
      ],
    });

    expect(() => server.updateRules([
      {
        id: 'rule-1',
        plugin: 'logging',
        match: { path: '/orders' },
      },
      {
        id: 'rule-2',
        plugin: 'logging',
        match: { path: '/health' },
      },
    ])).toThrow('must contain no more than 1 rule');
  });
});
