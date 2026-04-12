import type { LoggingConfig } from '../types.js';
import type {
  CompressionFormat,
  HttpOutputFormat,
  TransportAuthConfig,
  TransportTlsConfig,
} from '../transports.js';

export const LOGGING_PREFLIGHT_MAX_CONNECTIVITY_CHECKS = 12;
export const LOGGING_PREFLIGHT_MAX_TIMEOUT_MS = 4000;

export type LoggingPreflightCheckStatus = 'pass' | 'fail' | 'warn' | 'skip';
export type LoggingPreflightCategoryKey = 'validation' | 'reusable' | 'secrets' | 'spillover' | 'connectivity';

export interface LoggingPreflightCheck {
  id: string;
  status: LoggingPreflightCheckStatus;
  label: string;
  summary: string;
  details: string[];
  remediation: string[];
  target: {
    kind: 'config' | 'reusable' | 'destination' | 'delivery';
    channel?: 'default' | 'audit';
    transport?: 'http' | 'otlp' | 'sinks';
    destinationId?: string;
    sinkId?: string;
    reusableType?: 'remote-default' | 'output-template' | 'delivery-template';
    reusableName?: string;
    sinkType?: string;
  };
}

export interface LoggingPreflightCategoryResult {
  status: LoggingPreflightCheckStatus;
  summary: string;
  checks: LoggingPreflightCheck[];
}

export interface LoggingPreflightResult {
  ok: boolean;
  scope: 'live' | 'draft';
  checkedAt: string;
  summary: {
    totalChecks: number;
    passed: number;
    failed: number;
    warnings: number;
    skipped: number;
    destinationChecks: number;
    reusableChecks: number;
    connectivityChecksRun: number;
    connectivityChecksSkipped: number;
  };
  limits: {
    maxConnectivityChecks: number;
  };
  categories: Record<LoggingPreflightCategoryKey, LoggingPreflightCategoryResult>;
}

export interface LoggingPreflightRequest {
  config?: LoggingConfig;
  includeConnectivity?: boolean;
  maxConnectivityChecks?: number;
}

export interface BufferedHttpSinkConfigShape {
  url?: string;
  allowInternalTargets?: boolean;
  format?: HttpOutputFormat;
  headers?: Record<string, string>;
  auth?: TransportAuthConfig;
  tls?: TransportTlsConfig;
  timeoutMs?: number;
  compression?: CompressionFormat;
  profileConfig?: Record<string, unknown>;
}
