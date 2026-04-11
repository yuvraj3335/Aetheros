import ipaddr from 'ipaddr.js';

export const INTERNAL_TARGET_DESCRIPTION = 'localhost, loopback, link-local/metadata, or private IP addresses';

export type TargetUrlValidationErrorCode =
  | 'invalid-url'
  | 'unsupported-protocol'
  | 'credentials-not-allowed'
  | 'internal-target';

export class TargetUrlValidationError extends Error {
  readonly name = 'TargetUrlValidationError';

  constructor(
    readonly code: TargetUrlValidationErrorCode,
    readonly details: {
      protocol?: string;
      hostname?: string;
    } = {},
  ) {
    super(code);
  }
}

export interface TargetUrlValidationOptions {
  allowedProtocols?: readonly string[];
  allowCredentials?: boolean;
  allowInternalTargets?: boolean;
}

const DEFAULT_ALLOWED_PROTOCOLS = ['http:', 'https:'] as const;
const INTERNAL_IP_RANGES = new Set([
  'private',
  'loopback',
  'linkLocal',
  'uniqueLocal',
  'carrierGradeNat',
  'unspecified',
]);

function normalizeHostname(hostname: string): string {
  return hostname
    .replace(/^\[/, '')
    .replace(/\]$/, '')
    .replace(/\.+$/, '')
    .toLowerCase();
}

function isLocalhostHostname(hostname: string): boolean {
  return hostname === 'localhost' || hostname.endsWith('.localhost');
}

function isBlockedIpRange(hostname: string): boolean {
  if (!ipaddr.isValid(hostname)) {
    return false;
  }

  let address = ipaddr.parse(hostname);
  if (address.kind() === 'ipv6' && address.isIPv4MappedAddress()) {
    address = address.toIPv4Address();
  }

  return INTERNAL_IP_RANGES.has(address.range());
}

export function isInternalTargetHost(hostname: string): boolean {
  const normalized = normalizeHostname(hostname);
  return isLocalhostHostname(normalized) || isBlockedIpRange(normalized);
}

export function parseValidatedTargetUrl(
  value: string,
  options: TargetUrlValidationOptions = {},
): URL {
  const {
    allowedProtocols = DEFAULT_ALLOWED_PROTOCOLS,
    allowCredentials = false,
    allowInternalTargets = false,
  } = options;

  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new TargetUrlValidationError('invalid-url');
  }

  if (!allowedProtocols.includes(parsed.protocol)) {
    throw new TargetUrlValidationError('unsupported-protocol', { protocol: parsed.protocol });
  }

  if (!allowCredentials && (parsed.username || parsed.password)) {
    throw new TargetUrlValidationError('credentials-not-allowed');
  }

  if (!allowInternalTargets && isInternalTargetHost(parsed.hostname)) {
    throw new TargetUrlValidationError('internal-target', { hostname: parsed.hostname });
  }

  return parsed;
}
