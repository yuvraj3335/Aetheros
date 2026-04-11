import type { LoggingConfig } from '../plugins/logging/types.js';
import type { OutputRoutingConfig, TransportTlsConfig } from '../plugins/logging/transports.js';

export const MAX_NETWORK_PORT = 65_535;
export const MAX_PROXY_TIMEOUT_MS = 2_147_483_647;
export const MAX_CONFIG_BODY_LIMIT_BYTES = 128 * 1024 * 1024;
export const MIN_ADMIN_API_KEY_LENGTH = 16;
export const DEFAULT_ADMIN_KEY_ROTATION_GRACE_PERIOD_MS = 24 * 60 * 60 * 1000;
export const DEFAULT_ADMIN_HUB_HEARTBEAT_INTERVAL_MS = 30_000;

export interface ServerConfig {
  port: number;
  host: string;
  trustProxy: boolean;
  bufferRequestBody: boolean;
  maxRequestBodyBytes: number;
  maxRules?: number;
}

export interface ProxyConfig {
  target: string;
  timeout: number;
  changeOrigin: boolean;
  xfwd: boolean;
  allowInternalTargets?: boolean;
}

export interface AdminConfig {
  port: number;
  host?: string;
  enabled: boolean;
  auth?: AdminAuthConfig;
  keys?: AdminKeysConfig;
  hub?: AdminHubConfig;
  auditHmacSecret?: string;
  audit?: AdminAuditConfig;
  oidc?: AdminOidcConfig;
  http?: AdminHttpConfig;
  rateLimit?: AdminRateLimitConfig;
}

export type AdminAuthRole = 'admin' | 'viewer';

export interface AdminApiKeyConfig {
  name: string;
  role?: AdminAuthRole;
  value?: string;
  valueEnv?: string;
  valueFile?: string;
}

export type AdminMtlsConfig = Omit<TransportTlsConfig, 'verify' | 'serverName'>;

export interface AdminAuthConfig {
  apiKeys?: AdminApiKeyConfig[];
  requireAuthForReads?: boolean;
  mtls?: AdminMtlsConfig;
}

export interface AdminKeysConfig {
  storePath?: string;
  rotationGracePeriodMs?: number;
}

export interface AdminHubConfig {
  url: string;
  heartbeatIntervalMs?: number;
}

export interface AdminOidcConfig {
  issuerUrl: string;
  clientId: string;
  clientSecret: string;
  redirectUri: string;
  jwksUri?: string;
  sessionMaxAgeSec?: number;
  roleClaimPath?: string;
  adminGroup?: string;
  viewerGroup?: string;
  scopes?: string[];
}

export type AdminAuditSiemType = 'webhook' | 'syslog';

export type AdminAuditSiemFacility =
  | 'kern'
  | 'user'
  | 'mail'
  | 'daemon'
  | 'auth'
  | 'syslog'
  | 'lpr'
  | 'news'
  | 'uucp'
  | 'cron'
  | 'authpriv'
  | 'ftp'
  | 'ntp'
  | 'security'
  | 'console'
  | 'solaris-cron'
  | 'local0'
  | 'local1'
  | 'local2'
  | 'local3'
  | 'local4'
  | 'local5'
  | 'local6'
  | 'local7';

export interface AdminAuditSiemConfig {
  type: AdminAuditSiemType;
  url: string;
  authHeader?: string;
  facility?: AdminAuditSiemFacility;
}

export interface AdminAuditConfig {
  filePath?: string;
  maxSizeBytes?: number;
  siem?: AdminAuditSiemConfig;
}

export interface AdminCorsConfig {
  allowedOrigins?: string[];
}

export interface AdminSseConfig {
  idleTimeoutMs?: number;
}

export interface AdminHttpConfig {
  bodyLimitBytes?: number;
  cors?: AdminCorsConfig;
  sse?: AdminSseConfig;
}

export interface AdminGlobalRateLimitConfig {
  enabled?: boolean;
  windowMs?: number;
  maxRequests?: number;
}

export interface AdminAuthFailureRateLimitConfig {
  enabled?: boolean;
  windowMs?: number;
  maxFailures?: number;
}

export interface AdminRateLimitConfig {
  global?: AdminGlobalRateLimitConfig;
  authFailures?: AdminAuthFailureRateLimitConfig;
}

export interface PluginEntry<TConfig = Record<string, unknown>> {
  enabled: boolean;
  priority: number;
  config: TConfig;
}

export interface PluginsConfig {
  logging?: PluginEntry<LoggingConfig>;
}

export interface RuleMatch {
  path?: string | string[];
  methods?: string[];
  headers?: Record<string, string>;
  clientIp?: string | string[];
}

export type RuleDeliveryChannel = 'default' | 'audit';
export type RuleDeliveryTransport = 'http' | 'otlp' | 'sinks';

export interface RuleDeliveryTarget {
  channel?: RuleDeliveryChannel;
  transport: RuleDeliveryTransport;
  destinationId?: string;
  template?: string;
  routing?: OutputRoutingConfig;
}

export interface RuleDeliveryConfig {
  outputs?: RuleDeliveryTarget[];
}

export interface RuleConfig {
  id?: string;
  plugin: 'logging';
  match: RuleMatch;
  config?: Record<string, unknown>;
  delivery?: RuleDeliveryConfig;
  enabled?: boolean;
}

export interface AetherosConfig {
  server: ServerConfig;
  proxy: ProxyConfig;
  admin: AdminConfig;
  plugins: PluginsConfig;
  rules: RuleConfig[];
}

export const DEFAULT_SERVER: ServerConfig = {
  port: 3000,
  host: '0.0.0.0',
  trustProxy: false,
  bufferRequestBody: false,
  maxRequestBodyBytes: 1024 * 1024,
};

export const DEFAULT_MAX_RULES = 500;

export const DEFAULT_PROXY: Omit<ProxyConfig, 'target'> = {
  timeout: 30000,
  changeOrigin: true,
  xfwd: true,
  allowInternalTargets: false,
};

export const DEFAULT_ADMIN: AdminConfig = {
  port: 9090,
  host: '127.0.0.1',
  enabled: true,
};
