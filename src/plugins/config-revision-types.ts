import type { PluginConfig } from './plugin.interface.js';

export interface ConfigRevisionMetadata {
  source?: string;
  actor?: string;
  changeSummary?: string;
  rollbackTargetId?: string | null;
}

export interface PluginConfigRevision {
  id: string;
  sequence: number;
  createdAt: string;
  source: string;
  actor: string | null;
  changeSummary: string;
  baseRevisionId: string | null;
  rollbackTargetId: string | null;
  config: PluginConfig;
}
