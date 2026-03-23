import type { Plugin } from '../../src/plugins/plugin.interface.js';
import type { PlugContext } from '../../src/core/context.js';

export interface HookCall {
  hook: string;
  requestId?: string;
  error?: Error;
  timestamp: number;
}

export function createNoopPlugin(
  name = 'noop',
  priority = 100,
  overrides: Partial<Pick<Plugin, 'onRequest' | 'onResponse' | 'onError'>> = {},
): Plugin & { calls: HookCall[]; reset: () => void } {
  const calls: HookCall[] = [];

  const plugin: Plugin & { calls: HookCall[]; reset: () => void } = {
    metadata: { name, version: '1.0.0', description: 'No-op plugin for testing', priority },
    calls,
    reset: () => { calls.length = 0; },

    async onInit(): Promise<void> {
      calls.push({ hook: 'onInit', timestamp: Date.now() });
    },

    async onRequest(ctx: PlugContext): Promise<void> {
      calls.push({ hook: 'onRequest', requestId: ctx.request.id, timestamp: Date.now() });
      if (overrides.onRequest) await overrides.onRequest(ctx);
    },

    async onResponse(ctx: PlugContext): Promise<void> {
      calls.push({ hook: 'onResponse', requestId: ctx.request.id, timestamp: Date.now() });
      if (overrides.onResponse) await overrides.onResponse(ctx);
    },

    async onError(ctx: PlugContext, error: Error): Promise<void> {
      calls.push({ hook: 'onError', requestId: ctx.request.id, error, timestamp: Date.now() });
      if (overrides.onError) await overrides.onError(ctx, error);
    },

    async onDestroy(): Promise<void> {
      calls.push({ hook: 'onDestroy', timestamp: Date.now() });
    },
  };

  return plugin;
}
