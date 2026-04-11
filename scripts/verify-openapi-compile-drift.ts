import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveNpxCommand } from './cli-command.ts';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const specPath = path.join(rootDir, 'openapi', 'admin-api.yaml');
const generatedTypesPath = path.join(rootDir, 'src', 'generated', 'admin-api.ts');
const tempDir = mkdtempSync(path.join(tmpdir(), 'aetheros-openapi-drift-'));
const tempSpecPath = path.join(tempDir, 'admin-api.schema-drift.yaml');
const npxCommand = resolveNpxCommand();

const originalGeneratedTypes = readFileSync(generatedTypesPath, 'utf8');
const originalSpec = readFileSync(specPath, 'utf8');

const driftNeedle = [
  '    DeliveryMetricsSnapshot:',
  '      type: object',
  '      properties:',
  '        timestamp:',
  '          type: string',
  '        uptime:',
  '          type: number',
  '        overallHealth:',
].join('\n');
const driftReplacement = driftNeedle.replace('        overallHealth:', '        healthState:');

if (!originalSpec.includes(driftNeedle)) {
  throw new Error('Could not find the DeliveryMetricsSnapshot.overallHealth schema block to mutate.');
}

writeFileSync(tempSpecPath, originalSpec.replace(driftNeedle, driftReplacement), 'utf8');

let compileFailedAsExpected = false;

try {
  execFileSync(npxCommand, ['openapi-typescript', tempSpecPath, '-o', generatedTypesPath], {
    cwd: rootDir,
    stdio: 'inherit',
  });

  try {
    execFileSync(npxCommand, ['tsc', '-p', 'tsconfig.json', '--noEmit'], {
      cwd: rootDir,
      stdio: 'pipe',
      encoding: 'utf8',
    });
  } catch (error) {
    compileFailedAsExpected = true;
    console.log('Intentional OpenAPI schema drift produced the expected compile-time failure.');
    if (error instanceof Error && 'stdout' in error && typeof error.stdout === 'string') {
      process.stdout.write(error.stdout);
    }
    if (error instanceof Error && 'stderr' in error && typeof error.stderr === 'string') {
      process.stderr.write(error.stderr);
    }
  }

  if (!compileFailedAsExpected) {
    throw new Error('Expected the intentional OpenAPI schema drift to fail compilation, but the build still succeeded.');
  }
} finally {
  writeFileSync(generatedTypesPath, originalGeneratedTypes, 'utf8');
  rmSync(tempDir, { recursive: true, force: true });
}
