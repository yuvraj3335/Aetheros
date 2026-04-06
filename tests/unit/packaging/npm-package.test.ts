import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const packageJsonPath = path.resolve(import.meta.dirname, '../../../package.json');

describe('npm package wiring', () => {
  it('keeps the CLI bin mapped to the built entrypoint and restores execute permissions after build', () => {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf-8')) as {
      bin?: Record<string, string>;
      scripts?: Record<string, string>;
    };

    expect(packageJson.bin?.aetheros).toBe('./dist/cli/index.js');
    expect(packageJson.scripts?.build).toContain("chmodSync('dist/cli/index.js', 0o755)");
  });
});
