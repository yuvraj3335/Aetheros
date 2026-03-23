import type { Plugin } from '../plugins/plugin.interface.js';
import type { PlugContext } from './context.js';

const DEFAULT_HOOK_TIMEOUT_MS = 5000;

function withTimeout<T>(promise: Promise<T>, timeoutMs: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error(`Plugin hook timeout: ${label} exceeded ${timeoutMs}ms`));
    }, timeoutMs);
    timer.unref();

    promise.then(
      (val) => { clearTimeout(timer); resolve(val); },
      (err) => { clearTimeout(timer); reject(err); },
    );
  });
}

export class PluginPipeline {
  private hookTimeoutMs: number;

  constructor(hookTimeoutMs?: number) {
    this.hookTimeoutMs = hookTimeoutMs ?? DEFAULT_HOOK_TIMEOUT_MS;
  }

  async runOnRequest(ctx: PlugContext, plugins: Plugin[]): Promise<void> {
    for (const plugin of plugins) {
      if (ctx.response.sent) break;

      if (plugin.onRequest) {
        const start = process.hrtime.bigint();
        try {
          await withTimeout(
            plugin.onRequest(ctx),
            this.hookTimeoutMs,
            `${plugin.metadata.name}:onRequest`,
          );
        } catch (err) {
          ctx.logger.error(
            { err, plugin: plugin.metadata.name },
            'Plugin onRequest error',
          );
        }
        const duration = Number(process.hrtime.bigint() - start) / 1e6;
        ctx.timing.pluginDurations.set(
          `${plugin.metadata.name}:onRequest`,
          duration,
        );
      }
    }
  }

  async runOnResponse(ctx: PlugContext, plugins: Plugin[]): Promise<void> {
    const reversed = [...plugins].reverse();
    for (const plugin of reversed) {
      if (plugin.onResponse) {
        const start = process.hrtime.bigint();
        try {
          await withTimeout(
            plugin.onResponse(ctx),
            this.hookTimeoutMs,
            `${plugin.metadata.name}:onResponse`,
          );
        } catch (err) {
          ctx.logger.error(
            { err, plugin: plugin.metadata.name },
            'Plugin onResponse error',
          );
        }
        const duration = Number(process.hrtime.bigint() - start) / 1e6;
        ctx.timing.pluginDurations.set(
          `${plugin.metadata.name}:onResponse`,
          duration,
        );
      }
    }
  }

  async runOnError(ctx: PlugContext, error: Error, plugins: Plugin[]): Promise<void> {
    ctx.error = error;
    for (const plugin of plugins) {
      if (plugin.onError) {
        const start = process.hrtime.bigint();
        try {
          await withTimeout(
            plugin.onError(ctx, error),
            this.hookTimeoutMs,
            `${plugin.metadata.name}:onError`,
          );
        } catch (err) {
          ctx.logger.error(
            { err, plugin: plugin.metadata.name },
            'Plugin onError error',
          );
        }
        const duration = Number(process.hrtime.bigint() - start) / 1e6;
        ctx.timing.pluginDurations.set(
          `${plugin.metadata.name}:onError`,
          duration,
        );
      }
    }
  }
}
