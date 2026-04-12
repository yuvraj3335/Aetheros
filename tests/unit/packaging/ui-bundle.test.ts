import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';

const uiAssetsDir = path.resolve(import.meta.dirname, '../../../dist/operator-ui/assets');

describe('operator UI production bundle', () => {
  it('splits the React app into multiple JavaScript chunks and keeps each one under the gzip budget', () => {
    const jsAssets = fs.readdirSync(uiAssetsDir)
      .filter((file) => file.endsWith('.js'))
      .sort();

    expect(jsAssets.length).toBeGreaterThan(3);

    const largestGzipBytes = Math.max(
      ...jsAssets.map((file) => gzipSync(fs.readFileSync(path.join(uiAssetsDir, file))).byteLength),
    );

    expect(largestGzipBytes).toBeLessThanOrEqual(200 * 1024);
  });
});
