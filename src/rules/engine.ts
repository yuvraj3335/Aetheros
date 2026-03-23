import type { RuleConfig } from '../config/schema.js';
import type { Plugin, PluginConfig } from '../plugins/plugin.interface.js';
import { compileMatcher, type CompiledMatcher, type MatchContext } from './matchers.js';

/**
 * A compiled rule: the original config + a pre-compiled matcher.
 */
interface CompiledRule {
  id: string;
  plugin: string;
  matcher: CompiledMatcher;
  config?: Record<string, unknown>;
  enabled: boolean;
}

/**
 * Result for a single plugin after rule evaluation.
 */
export interface PluginEvalResult {
  plugin: Plugin;
  config: PluginConfig | null;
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

  constructor(rules: RuleConfig[]) {
    this.compiledRules = rules.map((rule, index) => ({
      id: rule.id ?? `rule-${index}`,
      plugin: rule.plugin,
      matcher: compileMatcher(rule.match),
      config: rule.config,
      enabled: rule.enabled !== false,
    }));

    // Group rules by plugin name for fast lookup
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
   * Plugins with rules are included only if a rule matches.
   * The first matching rule's config is used.
   */
  evaluate(ctx: MatchContext, plugins: Plugin[]): PluginEvalResult[] {
    const results: PluginEvalResult[] = [];

    for (const plugin of plugins) {
      const pluginRules = this.rulesByPlugin.get(plugin.metadata.name);

      // No rules for this plugin → applies globally with no config override
      if (!pluginRules || pluginRules.length === 0) {
        results.push({ plugin, config: null });
        continue;
      }

      // Evaluate rules in order — first match wins
      let matched = false;
      for (const rule of pluginRules) {
        if (rule.matcher.match(ctx)) {
          matched = true;

          // If the matching rule disables the plugin, skip it
          if (!rule.enabled) {
            break;
          }

          results.push({
            plugin,
            config: rule.config ?? null,
          });
          break;
        }
      }

      // If rules exist but none matched → use default config (plugin still applies)
      if (!matched) {
        results.push({ plugin, config: null });
      }
    }

    return results;
  }

  /**
   * Get all compiled rules (for debugging/admin).
   */
  getRules(): ReadonlyArray<{ id: string; plugin: string; enabled: boolean }> {
    return this.compiledRules.map((r) => ({
      id: r.id,
      plugin: r.plugin,
      enabled: r.enabled,
    }));
  }

  /**
   * Get the number of rules loaded.
   */
  get ruleCount(): number {
    return this.compiledRules.length;
  }
}
