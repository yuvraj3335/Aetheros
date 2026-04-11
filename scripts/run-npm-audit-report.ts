import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { resolveNpmCommand } from './cli-command.ts';

type AuditMetadata = {
  vulnerabilities?: {
    info?: number;
    low?: number;
    moderate?: number;
    high?: number;
    critical?: number;
    total?: number;
  };
};

type AuditReport = {
  metadata?: AuditMetadata;
};

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultOutputPath = path.join(rootDir, 'reports', 'npm-audit.json');
const configuredOutputPath = process.env.AETHEROS_NPM_AUDIT_REPORT_PATH;
const outputPath = configuredOutputPath ? path.resolve(rootDir, configuredOutputPath) : defaultOutputPath;
const npmCommand = resolveNpmCommand();

const auditResult = spawnSync(npmCommand, ['audit', '--json'], {
  cwd: rootDir,
  encoding: 'utf8',
  maxBuffer: 20 * 1024 * 1024,
});

if (auditResult.error) {
  throw auditResult.error;
}

const stdout = auditResult.stdout.trim();

if (!stdout) {
  throw new Error(`npm audit did not produce JSON output.\n${auditResult.stderr}`);
}

let report: AuditReport;

try {
  report = JSON.parse(stdout) as AuditReport;
} catch (error) {
  throw new Error(`Failed to parse npm audit JSON output.\n${stdout}`, { cause: error });
}

mkdirSync(path.dirname(outputPath), { recursive: true });
writeFileSync(outputPath, JSON.stringify(report, null, 2) + '\n', 'utf8');

const vulnerabilities = report.metadata?.vulnerabilities ?? {};

console.log(`Saved npm audit report to ${path.relative(rootDir, outputPath)}.`);
console.log(
  [
    'npm audit summary:',
    `info=${vulnerabilities.info ?? 0}`,
    `low=${vulnerabilities.low ?? 0}`,
    `moderate=${vulnerabilities.moderate ?? 0}`,
    `high=${vulnerabilities.high ?? 0}`,
    `critical=${vulnerabilities.critical ?? 0}`,
    `total=${vulnerabilities.total ?? 0}`,
  ].join(' '),
);

if ((auditResult.status ?? 0) !== 0) {
  console.log(
    'npm audit reported vulnerabilities. This report stays non-blocking until the dependency remediation and high/critical gate are enabled.',
  );
}
