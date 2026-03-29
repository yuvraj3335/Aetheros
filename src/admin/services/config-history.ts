import type { ConfigHistoryServiceContext } from '../context.js';
import { buildWeakEtag } from '../http-cache.js';
import {
  buildConfigDiff,
  type ConfigDiffSummary,
} from '../../plugins/config-history.js';
import type { PluginConfigRevision } from '../../plugins/config-revision-types.js';
import type {
  PluginConfigHistoryDiffResponse,
  PluginConfigHistoryListResponse,
  PluginConfigHistoryRevisionResponse,
  PluginConfigHistorySummaryResponse,
  PluginConfigRevisionSummaryResponse,
} from '../../shared/api-types.js';
import { AdminServiceError } from './errors.js';
import { sanitizePluginConfigView } from './plugin-config-view.js';

const EMPTY_DIFF_SUMMARY: ConfigDiffSummary = {
  added: 0,
  removed: 0,
  changed: 0,
  total: 0,
};

export interface ConfigHistoryService {
  getSummary(name: string): PluginConfigHistorySummaryResponse;
  getListEtag(name: string): string;
  listHistory(name: string): PluginConfigHistoryListResponse;
  getDiff(name: string, fromToken: string, toToken: string): PluginConfigHistoryDiffResponse;
  getRevision(name: string, revisionId: string): PluginConfigHistoryRevisionResponse;
  getCurrentRevision(name: string): PluginConfigRevision | null;
  getRevisionRecord(name: string, revisionId: string): PluginConfigRevision;
  summarizeRevision(
    name: string,
    revision: PluginConfigRevision,
    options?: {
      diffSummary?: ConfigDiffSummary;
      samplePaths?: string[];
      isCurrent?: boolean;
    },
  ): PluginConfigRevisionSummaryResponse;
}

export function createConfigHistoryService(ctx: ConfigHistoryServiceContext): ConfigHistoryService {
  function ensurePluginExists(name: string) {
    const plugin = ctx.plugins.get(name);
    if (!plugin) {
      throw new AdminServiceError(404, `Plugin "${name}" not found`);
    }

    return plugin;
  }

  function summarizeRevision(
    name: string,
    revision: PluginConfigRevision,
    options: {
      diffSummary?: ConfigDiffSummary;
      samplePaths?: string[];
      isCurrent?: boolean;
    } = {},
  ): PluginConfigRevisionSummaryResponse {
    const plugin = ensurePluginExists(name);
    const currentRevisionId = plugin.getCurrentConfigRevision()?.id ?? null;

    return {
      id: revision.id,
      sequence: revision.sequence,
      createdAt: revision.createdAt,
      source: revision.source,
      actor: revision.actor,
      changeSummary: revision.changeSummary,
      baseRevisionId: revision.baseRevisionId,
      rollbackTargetId: revision.rollbackTargetId,
      isCurrent: options.isCurrent ?? revision.id === currentRevisionId,
      diffSummary: options.diffSummary ?? EMPTY_DIFF_SUMMARY,
      samplePaths: options.samplePaths ?? [],
    };
  }

  function getSummary(name: string): PluginConfigHistorySummaryResponse {
    const plugin = ensurePluginExists(name);
    const history = plugin.getConfigHistory();
    const currentRevision = history.length > 0 ? history[history.length - 1] : null;

    return {
      currentRevisionId: currentRevision?.id ?? null,
      totalRevisions: history.length,
      lastUpdatedAt: currentRevision?.createdAt ?? null,
      maxRevisions: ctx.plugins.getConfigHistoryLimit(),
    };
  }

  function resolveRevisionToken(name: string, token: string): PluginConfigRevision | null {
    const plugin = ensurePluginExists(name);
    if (token === 'current') {
      return plugin.getCurrentConfigRevision();
    }
    return plugin.getConfigRevision(token);
  }

  function getRevisionRecord(name: string, revisionId: string): PluginConfigRevision {
    const plugin = ensurePluginExists(name);
    const revision = plugin.getConfigRevision(revisionId);
    if (!revision) {
      throw new AdminServiceError(404, `Config revision "${revisionId}" not found`);
    }
    return revision;
  }

  return {
    getSummary,

    getListEtag(name: string): string {
      const summary = getSummary(name);
      return buildWeakEtag([
        name,
        summary.currentRevisionId ?? 'none',
        summary.totalRevisions,
        summary.maxRevisions,
        summary.lastUpdatedAt ?? 'never',
      ].join(':'));
    },

    listHistory(name: string): PluginConfigHistoryListResponse {
      const plugin = ensurePluginExists(name);
      const history = plugin.getConfigHistory();
      const currentRevision = history.length > 0 ? history[history.length - 1] : null;
      const revisionById = new Map(history.map((revision) => [revision.id, revision]));
      const sanitizedConfigById = new Map(
        history.map((revision) => [
          revision.id,
          sanitizePluginConfigView(plugin, revision.config),
        ]),
      );

      return {
        currentRevisionId: currentRevision?.id ?? null,
        totalRevisions: history.length,
        maxRevisions: ctx.plugins.getConfigHistoryLimit(),
        revisions: history
          .slice()
          .reverse()
          .map((revision) => {
            const currentSanitized = sanitizedConfigById.get(revision.id) ?? {};
            const baseRevision = revision.baseRevisionId ? revisionById.get(revision.baseRevisionId) ?? null : null;
            const baseSanitized = baseRevision ? sanitizedConfigById.get(baseRevision.id) ?? {} : {};
            const diff = buildConfigDiff(baseSanitized, currentSanitized);

            return summarizeRevision(name, revision, {
              diffSummary: diff.summary,
              samplePaths: diff.entries.slice(0, 3).map((entry) => entry.path),
              isCurrent: revision.id === currentRevision?.id,
            });
          }),
      };
    },

    getDiff(name: string, fromToken: string, toToken: string): PluginConfigHistoryDiffResponse {
      ensurePluginExists(name);
      const fromRevision = resolveRevisionToken(name, fromToken);
      if (!fromRevision) {
        throw new AdminServiceError(404, `Config revision "${fromToken}" not found`);
      }

      const toRevision = resolveRevisionToken(name, toToken);
      if (!toRevision) {
        throw new AdminServiceError(404, `Config revision "${toToken}" not found`);
      }

      const plugin = ensurePluginExists(name);
      const beforeConfig = sanitizePluginConfigView(plugin, fromRevision.config);
      const afterConfig = sanitizePluginConfigView(plugin, toRevision.config);
      const diff = buildConfigDiff(beforeConfig, afterConfig);

      return {
        from: summarizeRevision(name, fromRevision, { diffSummary: diff.summary }),
        to: summarizeRevision(name, toRevision, { diffSummary: diff.summary }),
        summary: diff.summary,
        entries: diff.entries,
        truncated: diff.truncated,
        beforeConfig,
        afterConfig,
      };
    },

    getRevision(name: string, revisionId: string): PluginConfigHistoryRevisionResponse {
      const revision = getRevisionRecord(name, revisionId);
      const plugin = ensurePluginExists(name);
      return {
        revision: {
          ...summarizeRevision(name, revision),
          config: sanitizePluginConfigView(plugin, revision.config),
        },
      };
    },

    getCurrentRevision(name: string): PluginConfigRevision | null {
      return ensurePluginExists(name).getCurrentConfigRevision();
    },

    getRevisionRecord,
    summarizeRevision,
  };
}
