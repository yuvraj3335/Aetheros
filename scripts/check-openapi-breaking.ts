import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  collectOpenApiBreakingChanges,
  loadOpenApiDocument,
} from '../src/utils/openapi-breaking-check.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const currentSpecPath = path.join(rootDir, 'openapi', 'admin-api.yaml');
const explicitBaseSpec = process.env.AETHEROS_OPENAPI_BASE_SPEC;
const configuredBaseRef = process.env.AETHEROS_OPENAPI_BASE_REF ?? process.env.GITHUB_BASE_REF;

function tryReadSpecFromGit(ref: string): string | null {
  const candidates = ref.startsWith('origin/') ? [ref] : [`origin/${ref}`, ref];

  for (const candidate of candidates) {
    try {
      return execFileSync('git', ['show', `${candidate}:openapi/admin-api.yaml`], {
        cwd: rootDir,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    } catch {
      continue;
    }
  }

  return null;
}

let cleanupDir: string | null = null;

try {
  let baseSpecPath = explicitBaseSpec;

  if (!baseSpecPath) {
    if (!configuredBaseRef) {
      console.log('Skipping OpenAPI breaking-change diff: no base ref configured.');
      process.exit(0);
    }

    const baseSpec = tryReadSpecFromGit(configuredBaseRef);
    if (!baseSpec) {
      console.log(`Skipping OpenAPI breaking-change diff: could not read openapi/admin-api.yaml from ${configuredBaseRef}.`);
      process.exit(0);
    }

    cleanupDir = mkdtempSync(path.join(tmpdir(), 'aetheros-openapi-diff-'));
    baseSpecPath = path.join(cleanupDir, 'base-admin-api.yaml');
    writeFileSync(baseSpecPath, baseSpec, 'utf8');
  }

  const [baseDocument, currentDocument] = await Promise.all([
    loadOpenApiDocument(baseSpecPath),
    loadOpenApiDocument(currentSpecPath),
  ]);
  const breakingChanges = collectOpenApiBreakingChanges(baseDocument, currentDocument);

  if (breakingChanges.length === 0) {
    console.log('No breaking OpenAPI changes detected.');
    process.exit(0);
  }

  console.error('Breaking OpenAPI changes detected:');
  for (const change of breakingChanges) {
    console.error(`- ${change.location}: ${change.problem}`);
  }
  process.exit(1);
} finally {
  if (cleanupDir) {
    rmSync(cleanupDir, { recursive: true, force: true });
  }
}
