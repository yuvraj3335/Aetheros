import { match } from 'path-to-regexp';
import ipaddr from 'ipaddr.js';
import type { RuleMatch } from '../config/schema.js';

/**
 * A compiled matcher function: takes request context and returns true if the rule matches.
 */
export type MatcherFn = (ctx: MatchContext) => boolean;

/**
 * Minimal request context needed for matching.
 */
export interface MatchContext {
  path: string;
  method: string;
  headers: Record<string, string | string[] | undefined>;
  clientIp: string;
}

/**
 * A compiled rule match — all matchers pre-compiled for fast per-request evaluation.
 */
export interface CompiledMatcher {
  match: (ctx: MatchContext) => boolean;
}

type ParsedIpAddress = ipaddr.IPv4 | ipaddr.IPv6;
type ParsedIpRange = [ParsedIpAddress, number];

function escapeRegExp(value: string): string {
  return value.replace(/[|\\{}()[\]^$+?.]/g, '\\$&');
}

function compileGlobPathMatcher(pattern: string): MatcherFn {
  let regexSource = escapeRegExp(pattern);
  regexSource = regexSource.replace(/\*\*/g, '__DOUBLE_STAR__');
  regexSource = regexSource.replace(/\*/g, '__SINGLE_STAR__');

  // `/api/**` should match both `/api` and deeper descendants.
  regexSource = regexSource.replace(/\/__DOUBLE_STAR__/g, '(?:/.*)?');
  regexSource = regexSource.replace(/__DOUBLE_STAR__/g, '.*');
  regexSource = regexSource.replace(/__SINGLE_STAR__/g, '[^/]+');

  const regex = new RegExp(`^${regexSource}$`);
  return (ctx) => regex.test(ctx.path);
}

// ─── Path Matcher ────────────────────────────────────────────────────────────

/**
 * Compiles a path pattern (parameterized or glob-style) into a match function.
 * Uses path-to-regexp for compilation.
 *
 * Supported patterns:
 *   '/api/users'         — exact match
 *   '/api/users/:id'     — parameterized
 *   '/api/{*rest}'       — wildcard (matches /api/anything/nested)
 */
export function compilePathMatcher(pattern: string): MatcherFn {
  if (pattern.includes('*') && !pattern.includes(':') && !pattern.includes('{')) {
    return compileGlobPathMatcher(pattern);
  }

  const fn = match(pattern, { decode: decodeURIComponent });
  return (ctx) => {
    try {
      return fn(ctx.path) !== false;
    } catch {
      return false;
    }
  };
}

// ─── Method Matcher ──────────────────────────────────────────────────────────

/**
 * Creates a matcher that checks if the request method is in the allowed set.
 * Case-insensitive comparison.
 */
export function compileMethodMatcher(methods: string[]): MatcherFn {
  const allowed = new Set(methods.map((m) => m.toUpperCase()));
  return (ctx) => allowed.has(ctx.method.toUpperCase());
}

// ─── Header Matcher ──────────────────────────────────────────────────────────

/**
 * Creates a matcher that checks if all specified headers match.
 * Header names are matched case-insensitively.
 * Header values are compared as exact strings.
 */
export function compileHeaderMatcher(
  headerConditions: Record<string, string>,
): MatcherFn {
  const normalized = Object.entries(headerConditions).map(([key, value]) => ({
    key: key.toLowerCase(),
    value,
  }));

  return (ctx) => {
    for (const { key, value } of normalized) {
      let headerValue: string | undefined;

      // Case-insensitive header lookup
      for (const [hKey, hValue] of Object.entries(ctx.headers)) {
        if (hKey.toLowerCase() === key) {
          headerValue = Array.isArray(hValue) ? hValue[0] : hValue;
          break;
        }
      }

      if (headerValue === undefined || headerValue !== value) {
        return false;
      }
    }
    return true;
  };
}

// ─── Client IP Matcher ───────────────────────────────────────────────────────

/**
 * Creates a matcher that checks if the client IP is within any of the specified
 * CIDR ranges or matches an exact IP.
 *
 * Supports:
 *   '192.168.1.1'       — exact match
 *   '10.0.0.0/8'        — CIDR range
 *   '::1'               — IPv6
 *   '::ffff:192.168.0.0/112' — IPv6-mapped IPv4
 */
export function compileClientIpMatcher(ips: string[]): MatcherFn {
  const ranges: ParsedIpRange[] = [];
  const exactIps: ParsedIpAddress[] = [];

  for (const ip of ips) {
    if (ipaddr.isValidCIDR(ip)) {
      ranges.push(normalizeIpRange(ipaddr.parseCIDR(ip)));
    } else if (ipaddr.isValid(ip)) {
      exactIps.push(normalizeIpAddress(ipaddr.parse(ip)));
    }
  }

  return (ctx) => {
    let clientAddr: ParsedIpAddress;
    try {
      clientAddr = normalizeIpAddress(ipaddr.parse(ctx.clientIp));
    } catch {
      return false;
    }

    // Check exact matches
    for (const exact of exactIps) {
      if (clientAddr.kind() === exact.kind() && clientAddr.toString() === exact.toString()) {
        return true;
      }
    }

    // Check CIDR ranges
    for (const range of ranges) {
      try {
        if (clientAddr.match(range)) {
          return true;
        }
      } catch {
        // kind mismatch (IPv4 vs IPv6), skip
      }
    }

    return false;
  };
}

function normalizeIpAddress(address: ParsedIpAddress): ParsedIpAddress {
  if (address.kind() === 'ipv6') {
    const ipv6Address = address as ipaddr.IPv6;
    if (ipv6Address.isIPv4MappedAddress()) {
      return ipv6Address.toIPv4Address();
    }
  }

  return address;
}

function normalizeIpRange(range: ParsedIpRange): ParsedIpRange {
  const [address, prefix] = range;

  if (address.kind() === 'ipv6') {
    const ipv6Address = address as ipaddr.IPv6;
    if (ipv6Address.isIPv4MappedAddress() && prefix >= 96) {
      return [ipv6Address.toIPv4Address(), prefix - 96];
    }
  }

  return range;
}

// ─── Composite Matcher ───────────────────────────────────────────────────────

/**
 * Compiles a RuleMatch into a single CompiledMatcher.
 * All conditions are AND-ed: path AND methods AND headers AND clientIp.
 * If a condition is not specified, it matches everything.
 */
export function compileMatcher(ruleMatch: RuleMatch): CompiledMatcher {
  const matchers: MatcherFn[] = [];

  // Path matcher(s)
  if (ruleMatch.path) {
    const patterns = Array.isArray(ruleMatch.path) ? ruleMatch.path : [ruleMatch.path];
    const pathMatchers = patterns.map(compilePathMatcher);
    // Any path pattern matches (OR within path patterns)
    matchers.push((ctx) => pathMatchers.some((fn) => fn(ctx)));
  }

  // Method matcher
  if (ruleMatch.methods && ruleMatch.methods.length > 0) {
    matchers.push(compileMethodMatcher(ruleMatch.methods));
  }

  // Header matcher
  if (ruleMatch.headers && Object.keys(ruleMatch.headers).length > 0) {
    matchers.push(compileHeaderMatcher(ruleMatch.headers));
  }

  // Client IP matcher
  if (ruleMatch.clientIp) {
    const ips = Array.isArray(ruleMatch.clientIp) ? ruleMatch.clientIp : [ruleMatch.clientIp];
    matchers.push(compileClientIpMatcher(ips));
  }

  return {
    match: (ctx) => matchers.every((fn) => fn(ctx)),
  };
}
