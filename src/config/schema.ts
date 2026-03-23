export interface ServerConfig {
  port: number;
  host: string;
  trustProxy: boolean;
  bufferRequestBody: boolean;
}

export interface ProxyConfig {
  target: string;
  timeout: number;
  changeOrigin: boolean;
  xfwd: boolean;
}

export interface AdminConfig {
  port: number;
  enabled: boolean;
}

export interface PluginEntry {
  enabled: boolean;
  priority: number;
  config: Record<string, unknown>;
}

export interface PluginsConfig {
  logging?: PluginEntry;
}

export interface RuleMatch {
  path?: string | string[];
  methods?: string[];
  headers?: Record<string, string>;
  clientIp?: string | string[];
}

export interface RuleConfig {
  id?: string;
  plugin: 'logging';
  match: RuleMatch;
  config?: Record<string, unknown>;
  enabled?: boolean;
}

export interface PlugCoreConfig {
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
};

export const DEFAULT_PROXY: Omit<ProxyConfig, 'target'> = {
  timeout: 30000,
  changeOrigin: true,
  xfwd: true,
};

export const DEFAULT_ADMIN: AdminConfig = {
  port: 9090,
  enabled: true,
};
