import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(import.meta.dirname, '../../..');
const packageJsonPath = path.join(rootDir, 'package.json');
const packageLockPath = path.join(rootDir, 'package-lock.json');
const workflowPath = path.join(rootDir, '.github', 'workflows', 'ci.yml');
const securityPolicyPath = path.join(rootDir, 'SECURITY.md');
const sbomPath = path.join(rootDir, 'sbom', 'aetheros.cyclonedx.json');

type PackageJson = {
  name: string;
  version: string;
  files?: string[];
  scripts?: Record<string, string>;
};

type CycloneDxBom = {
  bomFormat?: string;
  specVersion?: string;
  metadata?: {
    component?: {
      name?: string;
      purl?: string;
    };
  };
  components?: unknown[];
};

type PackageLock = {
  packages?: Record<string, { version?: string }>;
};

function compareSemver(left: string, right: string): number {
  const normalize = (version: string) => {
    const parts = version.split('-', 1)[0]?.split('.').map((part) => Number.parseInt(part, 10));
    if (!parts || parts.length !== 3 || parts.some((part) => Number.isNaN(part))) {
      throw new Error(`Expected a simple semver version, received "${version}"`);
    }

    return parts as [number, number, number];
  };

  const [leftMajor, leftMinor, leftPatch] = normalize(left);
  const [rightMajor, rightMinor, rightPatch] = normalize(right);

  if (leftMajor !== rightMajor) {
    return leftMajor - rightMajor;
  }

  if (leftMinor !== rightMinor) {
    return leftMinor - rightMinor;
  }

  return leftPatch - rightPatch;
}

function expectPackageVersionAtLeast(lockfile: PackageLock, packagePath: string, minimumVersion: string) {
  const actualVersion = lockfile.packages?.[packagePath]?.version;

  expect(actualVersion).toBeTruthy();
  expect(compareSemver(actualVersion!, minimumVersion)).toBeGreaterThanOrEqual(0);
}

describe('supply-chain packaging', () => {
  it('keeps security metadata and generation scripts wired into the npm package surface', () => {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as PackageJson;

    expect(packageJson.files).toEqual(expect.arrayContaining(['SECURITY.md', 'sbom']));
    expect(packageJson.scripts?.['audit:gate']).toBe('npm audit --audit-level=high');
    expect(packageJson.scripts?.['audit:report']).toBe('tsx scripts/run-npm-audit-report.ts');
    expect(packageJson.scripts?.build).toContain('npm run audit:gate');
    expect(packageJson.scripts?.['sbom:generate']).toBe('tsx scripts/generate-sbom.ts');
  });

  it('runs validation plus supply-chain reporting in CI', () => {
    const workflow = fs.readFileSync(workflowPath, 'utf8');

    expect(workflow).toContain('fetch-depth: 0');
    expect(workflow).toContain('npm run openapi:validate');
    expect(workflow).toContain('npm run openapi:check-breaking');
    expect(workflow).toContain('npm run lint');
    expect(workflow).toContain('Build (includes npm audit high/critical gate)');
    expect(workflow).toContain('npm run build');
    expect(workflow).toContain('npm test');
    expect(workflow).toContain('npm run audit:report');
    expect(workflow).toContain('npm run sbom:generate');
    expect(workflow).toContain('actions/upload-artifact@v4');
    expect(workflow).toContain('npx playwright install --with-deps chromium');
  });

  it('documents vulnerability reporting and dependency update expectations', () => {
    const securityPolicy = fs.readFileSync(securityPolicyPath, 'utf8');

    expect(securityPolicy).toContain('GitHub Security Advisories');
    expect(securityPolicy).toContain('npm run audit:gate');
    expect(securityPolicy).toContain('npm run audit:report');
    expect(securityPolicy).toContain('npm run sbom:generate');
    expect(securityPolicy).toContain('CI blocks pull requests and pushes on `npm audit --audit-level=high`');
    expect(securityPolicy).toContain('npm run lint');
    expect(securityPolicy).toContain('npm run build');
    expect(securityPolicy).toContain('npm test');
  });

  it('ships a normalized CycloneDX SBOM for the current package identity', () => {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as PackageJson;
    const sbom = JSON.parse(fs.readFileSync(sbomPath, 'utf8')) as CycloneDxBom;

    expect(sbom.bomFormat).toBe('CycloneDX');
    expect(sbom.specVersion).toBeTruthy();
    expect(sbom.metadata?.component?.name).toBe(packageJson.name);
    expect(sbom.metadata?.component?.purl).toBe(`pkg:npm/${packageJson.name}@${packageJson.version}`);
    expect(sbom.components?.length ?? 0).toBeGreaterThan(0);
  });

  it('keeps the committed lockfile on patched versions for the audited advisories', () => {
    const packageLock = JSON.parse(fs.readFileSync(packageLockPath, 'utf8')) as PackageLock;

    expectPackageVersionAtLeast(packageLock, 'node_modules/axios', '1.15.0');
    expectPackageVersionAtLeast(packageLock, 'node_modules/brace-expansion', '5.0.5');
    expectPackageVersionAtLeast(packageLock, 'node_modules/fastify', '5.8.4');
    expectPackageVersionAtLeast(packageLock, 'node_modules/glob/node_modules/brace-expansion', '2.0.3');
    expectPackageVersionAtLeast(packageLock, 'node_modules/lodash', '4.18.1');
    expectPackageVersionAtLeast(packageLock, 'node_modules/path-to-regexp', '8.4.0');
    expectPackageVersionAtLeast(packageLock, 'node_modules/readdir-glob/node_modules/brace-expansion', '2.0.3');
    expectPackageVersionAtLeast(packageLock, 'node_modules/vite', '8.0.5');
  });
});
