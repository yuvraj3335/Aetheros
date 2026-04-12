import type { RuleConfig } from '../config/schema.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import {
  compileMatcher,
  createPathMatcherCache,
  type CompiledMatcher,
  type MatchContext,
} from './matchers.js';

/**
 * A compiled rule: the original config + a pre-compiled matcher.
 */
interface CompiledRule {
  id: string;
  plugin: string;
  raw: RuleConfig;
  matcher: CompiledMatcher;
  config?: Record<string, unknown>;
  enabled: boolean;
  totalMatches: number;
  lastMatchAt: number | null;
}

export interface RuleMatchStats {
  id: string;
  plugin: string;
  enabled: boolean;
  totalMatches: number;
  lastMatchAt: number | null;
}

function buildRuleStatsKey(id: string, occurrence: number): string {
  return occurrence === 0 ? id : `${id}\u0000${occurrence}`;
}

/**
 * Result for a single plugin after rule evaluation.
 */
export interface PluginEvalResult {
  plugin: Plugin;
  config: PluginConfig | null;
  rule?: RuleConfig;
}

/**
 * RuleEngine evaluates rules per-request per-plugin.
 *
 * Algorithm (from Section 10.2):
 *   1. Get list of all enabled plugins (sorted by priority)
 *   2. For each plugin:
 *      a. Check if any rules exist for this plugin
 *      b. If no rules: plugin applies globally (default behavior)
 *      c. If rules exist: evaluate each rule's match conditions
 *      d. First matching rule's config overrides become the active config
 *      e. If a matching rule has enabled=false, the plugin is excluded
 *      f. If no rules match: use default plugin config
 *   3. Return the final plugin list with config overrides
 */
export class RuleEngine {
  private compiledRules: CompiledRule[];
  private rulesByPlugin: Map<string, CompiledRule[]>;

  constructor(rules: RuleConfig[], previousStats?: Map<string, { totalMatches: number; lastMatchAt: number | null }>) {
    const seenIds = new Map<string, number>();
    const pathMatcherCache = createPathMatcherCache();
    this.compiledRules = rules.map((rule, index) => {
      const id = rule.id ?? `rule-${index}`;
      const occurrence = seenIds.get(id) ?? 0;
      seenIds.set(id, occurrence + 1);
      const prev = previousStats?.get(buildRuleStatsKey(id, occurrence))
        ?? (occurrence === 0 ? previousStats?.get(id) : undefined);
      return {
        id,
        plugin: rule.plugin,
        raw: rule,
        matcher: compileMatcher(rule.match, { pathMatcherCache }),
        config: rule.config,
        enabled: rule.enabled !== false,
        totalMatches: prev?.totalMatches ?? 0,
        lastMatchAt: prev?.lastMatchAt ?? null,
      };
    });

    this.rulesByPlugin = new Map();
    for (const rule of this.compiledRules) {
      const existing = this.rulesByPlugin.get(rule.plugin) ?? [];
      existing.push(rule);
      this.rulesByPlugin.set(rule.plugin, existing);
    }
  }

  /**
   * Evaluate rules for a given request context and plugin list.
 * Returns the effective plugin list with config overrides applied.
 *
 * Plugins with no rules apply globally.
 * Plugins with rules use the first matching rule's config.
 * If no rule matches, the plugin still runs with its default config.
 */
  evaluate(ctx: MatchContext, plugins: Plugin[]): PluginEvalResult[] {
    const results: PluginEvalResult[] = [];

    for (const plugin of plugins) {
      const pluginRules = this.rulesByPlugin.get(plugin.metadata.name);

      if (!pluginRules || pluginRules.length === 0) {
        results.push({ plugin, config: null });
        continue;
      }

      let matched = false;
      for (const rule of pluginRules) {
        if (rule.matcher.match(ctx)) {
          matched = true;
          rule.totalMatches++;
          rule.lastMatchAt = Date.now();

          if (!rule.enabled) {
            break;
          }

          results.push({
            plugin,
            config: rule.config ?? null,
            rule: rule.raw,
          });
          break;
        }
      }

      if (!matched) {
        results.push({ plugin, config: null });
      }
    }

    return results;
  }

  /**
   * Test a match context against all rules without incrementing counters.
   * Returns IDs of all rules that would match.
   */
  testMatch(ctx: MatchContext): string[] {
    const matchedIds: string[] = [];
    for (const rule of this.compiledRules) {
      if (rule.matcher.match(ctx)) {
        matchedIds.push(rule.id);
      }
    }
    return matchedIds;
  }

  /**
   * Get per-rule match statistics.
   */
  getStats(): RuleMatchStats[] {
    return this.compiledRules.map((r) => ({
      id: r.id,
      plugin: r.plugin,
      enabled: r.enabled,
      totalMatches: r.totalMatches,
      lastMatchAt: r.lastMatchAt,
    }));
  }

  /**
   * Export current stats as a map so they can survive rule engine reconstruction.
   */
  exportStats(): Map<string, { totalMatches: number; lastMatchAt: number | null }> {
    const stats = new Map<string, { totalMatches: number; lastMatchAt: number | null }>();
    const seenIds = new Map<string, number>();
    for (const rule of this.compiledRules) {
      const occurrence = seenIds.get(rule.id) ?? 0;
      stats.set(buildRuleStatsKey(rule.id, occurrence), {
        totalMatches: rule.totalMatches,
        lastMatchAt: rule.lastMatchAt,
      });
      seenIds.set(rule.id, occurrence + 1);
    }
    return stats;
  }

  getRules(): ReadonlyArray<{ id: string; plugin: string; enabled: boolean }> {
    return this.compiledRules.map((r) => ({
      id: r.id,
      plugin: r.plugin,
      enabled: r.enabled,
    }));
  }

  get ruleCount(): number {
    return this.compiledRules.length;
  }
}
