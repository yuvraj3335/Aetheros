import { afterEach, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PlugCoreServer } from '../../../src/core/server.js';

describe('PlugCoreServer config bootstrap', () => {
  const tempPaths: string[] = [];

  afterEach(() => {
    for (const tempPath of tempPaths.splice(0)) {
      fs.rmSync(tempPath, { recursive: true, force: true });
    }
  });

  it('loads config files whose logging rules depend on base enrichment profiles', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'plugcore-server-config-'));
    tempPaths.push(tempDir);

    const configPath = path.join(tempDir, 'plugcore.yaml');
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

    const server = PlugCoreServer.fromConfig(configPath);

    expect(server.getConfig()?.rules).toHaveLength(1);
  });
});
