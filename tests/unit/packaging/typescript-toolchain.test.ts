import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootTsconfigPath = path.resolve(import.meta.dirname, '../../../tsconfig.json');
const buildTsconfigPath = path.resolve(import.meta.dirname, '../../../tsconfig.build.json');

type TsConfigFile = {
  extends?: string;
  compilerOptions?: {
    jsx?: string;
    lib?: string[];
  };
  include?: string[];
  exclude?: string[];
};

function readTsconfig(filePath: string): TsConfigFile {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as TsConfigFile;
}

describe('TypeScript toolchain wiring', () => {
  it('keeps the root typecheck config JSX-aware for the React UI and test suite', () => {
    const rootTsconfig = readTsconfig(rootTsconfigPath);

    expect(rootTsconfig.compilerOptions?.jsx).toBe('react-jsx');
    expect(rootTsconfig.compilerOptions?.lib).toEqual([
      'ES2022',
      'DOM',
      'DOM.Iterable',
    ]);
    expect(rootTsconfig.include).toEqual(expect.arrayContaining([
      'src/**/*',
      'tests/**/*',
      'benchmarks/**/*',
    ]));
  });

  it('keeps the build-only config scoped to backend transpilation inputs', () => {
    const buildTsconfig = readTsconfig(buildTsconfigPath);

    expect(buildTsconfig.extends).toBe('./tsconfig.json');
    expect(buildTsconfig.include).toEqual(['src/**/*']);
    expect(buildTsconfig.exclude).toEqual(expect.arrayContaining([
      'node_modules',
      'dist',
      'tests',
      'src/ui/react-app/**/*',
    ]));
  });
});
