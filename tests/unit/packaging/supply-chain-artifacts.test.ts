import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const rootDir = path.resolve(import.meta.dirname, '../../..');
const packageJsonPath = path.join(rootDir, 'package.json');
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

describe('supply-chain packaging', () => {
  it('keeps security metadata and generation scripts wired into the npm package surface', () => {
    const packageJson = JSON.parse(fs.readFileSync(packageJsonPath, 'utf8')) as PackageJson;

    expect(packageJson.files).toEqual(expect.arrayContaining(['SECURITY.md', 'sbom']));
    expect(packageJson.scripts?.['audit:report']).toBe('tsx scripts/run-npm-audit-report.ts');
    expect(packageJson.scripts?.['sbom:generate']).toBe('tsx scripts/generate-sbom.ts');
  });

  it('runs validation plus supply-chain reporting in CI', () => {
    const workflow = fs.readFileSync(workflowPath, 'utf8');

    expect(workflow).toContain('npm run lint');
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
    expect(securityPolicy).toContain('npm run audit:report');
    expect(securityPolicy).toContain('npm run sbom:generate');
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
});
