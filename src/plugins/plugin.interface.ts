import type { PlugContext } from '../core/context.js';

export interface PluginConfig {
  [key: string]: unknown;
}

export interface PluginMetadata {
  readonly name: string;
  readonly version: string;
  readonly description?: string;
  readonly priority: number;
}

export interface Plugin {
  metadata: PluginMetadata;

  /** Called once when the plugin is loaded. Use for setup (Redis connections, etc.) */
  onInit?(config: PluginConfig): Promise<void>;

  /** Called when an initialized plugin can hot-reload config without a full destroy/init cycle. */
  onConfigChange?(config: PluginConfig): Promise<void>;

  /** Called for each incoming request, before proxying */
  onRequest?(ctx: PlugContext): Promise<void>;

  /** Called after the backend responds, before sending to client */
  onResponse?(ctx: PlugContext): Promise<void>;

  /** Called when an error occurs during request processing */
  onError?(ctx: PlugContext, error: Error): Promise<void>;

  /** Called when the plugin is unloaded or server shuts down */
  onDestroy?(): Promise<void>;

  /** Optional runtime state exposed via the admin API */
  getRuntimeState?(): Record<string, unknown>;

  /** Optional public/sanitized config view exposed via the admin API */
  getPublicConfig?(config: PluginConfig): Record<string, unknown>;

  /** Optional runtime control hook exposed via the admin API */
  controlRuntime?(action: string, payload?: Record<string, unknown>): Promise<Record<string, unknown>>;
}
