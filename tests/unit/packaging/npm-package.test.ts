import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(import.meta.dirname, '../../..');
const packageJsonPath = path.resolve(import.meta.dirname, '../../../package.json');

describe('npm package wiring', () => {
  it('keeps the CLI bin mapped to the built entrypoint and restores execute permissions after build', () => {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as {
      bin?: Record<string, string>;
      files?: string[];
      scripts?: Record<string, string>;
    };

    expect(packageJson.bin?.aetheros).toBe('./dist/cli/index.js');
    expect(packageJson.scripts?.benchmark).toBe('tsx benchmarks/run.ts');
    expect(packageJson.scripts?.clean).toContain('maxRetries: 10');
    expect(packageJson.scripts?.build).toContain("chmodSync('dist/cli/index.js', 0o755)");
    expect(packageJson.scripts?.lint).toContain('scripts/');
    expect(packageJson.scripts?.lint).toContain('benchmarks/');
  });

  it('ships the OpenAPI spec required by the built admin server at runtime', () => {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as {
      files?: string[];
    };

    try {
      const npmCommand = process.platform === 'win32' ? 'npm.cmd' : 'npm';
      const packOutput = execFileSync(npmCommand, ['pack', '--dry-run', '--json'], {
        cwd: rootDir,
        encoding: 'utf8',
      });
      const packResult = JSON.parse(packOutput) as Array<{
        files?: Array<{ path?: string }>;
      }>;
      const packedPaths = packResult[0]?.files?.map((file) => file.path) ?? [];

      expect(packedPaths).toContain('openapi/admin-api.yaml');
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      expect(message).toContain('ENOENT');
      expect(packageJson.files).toContain('openapi/admin-api.yaml');
    }
  });
});
