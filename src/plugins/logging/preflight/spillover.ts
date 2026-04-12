import fs from 'node:fs';
import path from 'node:path';
import {
  resolveHttpOutputs,
} from '../http-delivery.js';
import {
  resolveOtlpOutputs,
} from '../otlp-delivery.js';
import { sanitizePathSegment } from '../shared.js';
import { resolveLoggingSinkConfigs } from '../sinks.js';
import type { RuntimePolicy } from '../types.js';
import { channelLabel, skippedCheck } from './result.js';
import type { LoggingPreflightCheck } from './types.js';

export async function collectSpilloverChecks(policy: RuntimePolicy): Promise<LoggingPreflightCheck[]> {
  const checks: LoggingPreflightCheck[] = [];

  checks.push(...await collectChannelSpilloverChecks(policy, 'default'));
  if (policy.audit.enabled) {
    checks.push(...await collectChannelSpilloverChecks(policy, 'audit'));
  }

  if (checks.length === 0) {
    checks.push(skippedCheck(
      'spillover-none',
      'Spillover readiness',
      'Disk spillover is disabled for all configured channels.',
      { kind: 'delivery' },
    ));
  }

  return checks;
}

async function collectChannelSpilloverChecks(
  policy: RuntimePolicy,
  channel: 'default' | 'audit',
): Promise<LoggingPreflightCheck[]> {
  const checks: LoggingPreflightCheck[] = [];
  const channelPolicy = channel === 'audit' ? policy.audit : policy;
  if (!channelPolicy.delivery.spillover.enabled) {
    return checks;
  }

  const destinations = [
    ...resolveHttpOutputs(channelPolicy.outputs.http).filter((output) => output.enabled),
    ...resolveOtlpOutputs(channelPolicy.outputs.otlp).filter((output) => output.enabled),
  ];
  const sinks = resolveLoggingSinkConfigs(channelPolicy.outputs.sinks).filter((sink) => sink.enabled);

  for (const output of destinations) {
    const transport = 'protocol' in output ? 'otlp' : 'http';
    const targetPath = resolveScopedSpilloverPath(
      channelPolicy.delivery.spillover.path,
      channel,
      transport,
      output.id,
    );
    checks.push(await buildSpilloverCheck(
      `spillover-${channel}-${transport}-${output.id}`,
      `${channelLabel(channel)} ${transport.toUpperCase()} spillover: ${output.id}`,
      targetPath,
      {
        kind: 'delivery',
        channel,
        transport,
        destinationId: output.id,
      },
    ));
  }

  for (const sink of sinks) {
    const targetPath = resolveScopedSpilloverPath(
      channelPolicy.delivery.spillover.path,
      channel,
      'sinks',
      sink.id,
      sink.id,
    );
    checks.push(await buildSpilloverCheck(
      `spillover-${channel}-sinks-${sink.id}`,
      `${channelLabel(channel)} sink spillover: ${sink.id}`,
      targetPath,
      {
        kind: 'delivery',
        channel,
        transport: 'sinks',
        destinationId: sink.id,
        sinkId: sink.id,
        sinkType: sink.type,
      },
    ));
  }

  return checks;
}

async function buildSpilloverCheck(
  id: string,
  label: string,
  directoryPath: string,
  target: LoggingPreflightCheck['target'],
): Promise<LoggingPreflightCheck> {
  try {
    await assertDirectoryWritable(directoryPath);
    return {
      id,
      status: 'pass',
      label,
      summary: 'Spillover path is writable.',
      details: [
        `Checked path: ${directoryPath}`,
      ],
      remediation: [],
      target,
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      id,
      status: 'fail',
      label,
      summary: `Spillover path is not writable: ${message}`,
      details: [
        `Checked path: ${directoryPath}`,
      ],
      remediation: [
        'Create the spillover directory if it does not exist.',
        'Grant the Aetheros process write permission to the spillover path.',
        'If the path should not be writable, disable spillover or choose a different directory.',
      ],
      target,
    };
  }
}

async function assertDirectoryWritable(directoryPath: string): Promise<void> {
  const absolutePath = path.resolve(directoryPath);
  const created: string[] = [];
  let current = absolutePath;
  const missing: string[] = [];

  while (!fs.existsSync(current)) {
    missing.push(current);
    const parent = path.dirname(current);
    if (parent === current) {
      break;
    }
    current = parent;
  }

  for (const directory of missing.reverse()) {
    await fs.promises.mkdir(directory);
    created.push(directory);
  }

  const probeFile = path.join(absolutePath, `.aetheros-preflight-${process.pid}-${Date.now()}.tmp`);
  try {
    await fs.promises.writeFile(probeFile, 'ok', 'utf8');
    await fs.promises.rm(probeFile, { force: true });
  } finally {
    for (const directory of created.reverse()) {
      await fs.promises.rmdir(directory).catch(() => undefined);
    }
  }
}

function resolveScopedSpilloverPath(
  basePath: string | undefined,
  channel: 'default' | 'audit',
  transport: 'http' | 'otlp' | 'sinks',
  destinationId: string,
  sinkId?: string,
): string {
  const segments = sinkId
    ? [sanitizePathSegment(channel, 'channel'), sanitizePathSegment(transport, 'transport'), sanitizePathSegment(sinkId, 'sink'), sanitizePathSegment(destinationId, 'destination')]
    : [sanitizePathSegment(channel, 'channel'), sanitizePathSegment(transport, 'transport'), sanitizePathSegment(destinationId, 'destination')];
  return path.join(path.resolve(basePath ?? './data/logging-spillover'), ...segments);
}
