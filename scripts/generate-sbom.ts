import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveNpmCommand } from './cli-command.ts';

type PackageJson = {
  name: string;
  version: string;
};

type CycloneDxComponent = {
  'bom-ref'?: string;
  name?: string;
  purl?: string;
  version?: string;
  [key: string]: unknown;
};

type CycloneDxDependency = {
  ref?: string;
  dependsOn?: string[];
  [key: string]: unknown;
};

type CycloneDxBom = {
  bomFormat?: string;
  serialNumber?: string;
  metadata?: {
    timestamp?: string;
    component?: CycloneDxComponent;
    [key: string]: unknown;
  };
  components?: CycloneDxComponent[];
  dependencies?: CycloneDxDependency[];
  [key: string]: unknown;
};

function compareStrings(left: string | undefined, right: string | undefined): number {
  return (left ?? '').localeCompare(right ?? '');
}

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const packageJsonPath = path.join(rootDir, 'package.json');
const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8')) as PackageJson;
const defaultOutputPath = path.join(rootDir, 'sbom', 'aetheros.cyclonedx.json');
const configuredOutputPath = process.env.AETHEROS_SBOM_OUTPUT_PATH;
const outputPath = configuredOutputPath ? path.resolve(rootDir, configuredOutputPath) : defaultOutputPath;
const npmCommand = resolveNpmCommand();

const sbomResult = spawnSync(
  npmCommand,
  ['sbom', '--package-lock-only', '--sbom-format', 'cyclonedx', '--sbom-type', 'application'],
  {
    cwd: rootDir,
    encoding: 'utf8',
    maxBuffer: 20 * 1024 * 1024,
  },
);

if (sbomResult.error) {
  throw sbomResult.error;
}

if ((sbomResult.status ?? 0) !== 0) {
  throw new Error(`npm sbom failed.\n${sbomResult.stderr}`);
}

const stdout = sbomResult.stdout.trim();

if (!stdout) {
  throw new Error('npm sbom did not produce any output.');
}

let bom: CycloneDxBom;

try {
  bom = JSON.parse(stdout) as CycloneDxBom;
} catch (error) {
  throw new Error(`Failed to parse npm sbom output.\n${stdout}`, { cause: error });
}

if (bom.bomFormat !== 'CycloneDX') {
  throw new Error(`Expected CycloneDX SBOM output but received ${bom.bomFormat ?? 'unknown format'}.`);
}

delete bom.serialNumber;

if (bom.metadata) {
  delete bom.metadata.timestamp;
}

if (bom.metadata?.component) {
  bom.metadata.component = {
    ...bom.metadata.component,
    'bom-ref': `${packageJson.name}@${packageJson.version}`,
    name: packageJson.name,
    purl: `pkg:npm/${packageJson.name}@${packageJson.version}`,
    version: packageJson.version,
  };
}

if (Array.isArray(bom.components)) {
  bom.components = [...bom.components].sort((left, right) =>
    compareStrings(left['bom-ref'] ?? left.purl ?? left.name, right['bom-ref'] ?? right.purl ?? right.name),
  );
}

if (Array.isArray(bom.dependencies)) {
  bom.dependencies = [...bom.dependencies]
    .map((dependency) => ({
      ...dependency,
      dependsOn: Array.isArray(dependency.dependsOn) ? [...dependency.dependsOn].sort((left, right) => left.localeCompare(right)) : dependency.dependsOn,
    }))
    .sort((left, right) => compareStrings(left.ref, right.ref));
}

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(bom, null, 2) + '\n', 'utf8');

console.log(`Generated CycloneDX SBOM at ${path.relative(rootDir, outputPath)}.`);
console.log(`Components recorded: ${bom.components?.length ?? 0}`);
