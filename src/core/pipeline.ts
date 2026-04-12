import type { Plugin } from '../plugins/plugin.interface.js';
import type { PlugContext } from './context.js';

const DEFAULT_HOOK_TIMEOUT_MS = 5000;
const MUTATING_RESPONSE_METHODS = new Set([
  'appendHeader',
  'cork',
  'destroy',
  'end',
  'flushHeaders',
  'removeHeader',
  'setHeader',
  'setHeaders',
  'uncork',
  'write',
  'writeContinue',
  'writeEarlyHints',
  'writeHead',
]);

function hasDirectResponseState(ctx: PlugContext): boolean {
  return ctx.raw.res.headersSent || ctx.raw.res.writableEnded || ctx.raw.res.destroyed;
}

function createGuardedRecord<T extends object>(
  target: T,
  isActive: () => boolean,
): T {
  return new Proxy(target, {
    set(recordTarget, property, value) {
      if (!isActive()) {
        return true;
      }

      return Reflect.set(recordTarget, property, value, recordTarget);
    },
    deleteProperty(recordTarget, property) {
      if (!isActive()) {
        return true;
      }

      return Reflect.deleteProperty(recordTarget, property);
    },
    defineProperty(recordTarget, property, descriptor) {
      if (!isActive()) {
        return true;
      }

      return Reflect.defineProperty(recordTarget, property, descriptor);
    },
  });
}

function createGuardedState(
  state: PlugContext['state'],
  isActive: () => boolean,
): PlugContext['state'] {
  return new Proxy(state, {
    get(target, property, receiver) {
      if (property === 'set') {
        return (key: unknown, value: unknown) => {
          if (isActive()) {
            target.set(key as string, value);
          }

          return receiver;
        };
      }

      if (property === 'delete') {
        return (key: unknown) => (isActive() ? target.delete(key as string) : false);
      }

      if (property === 'clear') {
        return () => {
          if (isActive()) {
            target.clear();
          }
        };
      }

      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
  }) as PlugContext['state'];
}

function createGuardedHeaders(
  headers: PlugContext['response']['headers'],
  isActive: () => boolean,
): PlugContext['response']['headers'] {
  return createGuardedRecord(headers, isActive);
}

function createGuardedRequest(
  request: PlugContext['request'],
  isActive: () => boolean,
): PlugContext['request'] {
  const guardedHeaders = createGuardedRecord(request.headers, isActive);
  const guardedQuery = createGuardedRecord(request.query, isActive);

  return new Proxy(request, {
    get(target, property) {
      if (property === 'headers') {
        return guardedHeaders;
      }

      if (property === 'query') {
        return guardedQuery;
      }

      return Reflect.get(target, property, target);
    },
    set(target, property, value) {
      if (!isActive()) {
        return true;
      }

      return Reflect.set(target, property, value, target);
    },
    defineProperty(target, property, descriptor) {
      if (!isActive()) {
        return true;
      }

      return Reflect.defineProperty(target, property, descriptor);
    },
  }) as PlugContext['request'];
}

function createGuardedResponse(
  response: PlugContext['response'],
  isActive: () => boolean,
): PlugContext['response'] {
  return new Proxy(response, {
    get(target, property) {
      if (property === 'headers') {
        return createGuardedHeaders(target.headers, isActive);
      }

      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, property, value) {
      if (!isActive()) {
        return true;
      }

      return Reflect.set(target, property, value, target);
    },
    defineProperty(target, property, descriptor) {
      if (!isActive()) {
        return true;
      }

      return Reflect.defineProperty(target, property, descriptor);
    },
  }) as PlugContext['response'];
}

function createGuardedRawResponse(
  response: PlugContext['raw']['res'],
  isActive: () => boolean,
): PlugContext['raw']['res'] {
  return new Proxy(response, {
    get(target, property, receiver) {
      const value = Reflect.get(target, property, target);
      if (typeof value !== 'function') {
        return value;
      }

      const methodName = typeof property === 'string' ? property : '';
      const method = value.bind(target);
      if (!MUTATING_RESPONSE_METHODS.has(methodName)) {
        return method;
      }

      return (...args: unknown[]) => {
        if (!isActive()) {
          return methodName === 'write' ? true : receiver;
        }

        return method(...args);
      };
    },
    set(target, property, value) {
      if (!isActive()) {
        return true;
      }

      return Reflect.set(target, property, value, target);
    },
    defineProperty(target, property, descriptor) {
      if (!isActive()) {
        return true;
      }

      return Reflect.defineProperty(target, property, descriptor);
    },
  }) as PlugContext['raw']['res'];
}

function createGuardedContext(ctx: PlugContext): { ctx: PlugContext; deactivate: () => void } {
  let active = true;
  const isActive = () => active;
  const guardedRequest = createGuardedRequest(ctx.request, isActive);
  const guardedState = createGuardedState(ctx.state, isActive);
  const guardedResponse = createGuardedResponse(ctx.response, isActive);
  const guardedRaw = new Proxy(ctx.raw, {
    get(target, property) {
      if (property === 'res') {
        return createGuardedRawResponse(target.res, isActive);
      }

      const value = Reflect.get(target, property, target);
      return typeof value === 'function' ? value.bind(target) : value;
    },
    set(target, property, value) {
      if (!isActive()) {
        return true;
      }

      return Reflect.set(target, property, value, target);
    },
  }) as PlugContext['raw'];

  return {
    ctx: new Proxy(ctx, {
      get(target, property) {
        if (property === 'request') {
          return guardedRequest;
        }

        if (property === 'state') {
          return guardedState;
        }

        if (property === 'response') {
          return guardedResponse;
        }

        if (property === 'raw') {
          return guardedRaw;
        }

        return Reflect.get(target, property, target);
      },
      set(target, property, value) {
        if (!isActive()) {
          return true;
        }

        return Reflect.set(target, property, value, target);
      },
      defineProperty(target, property, descriptor) {
        if (!isActive()) {
          return true;
        }

        return Reflect.defineProperty(target, property, descriptor);
      },
    }) as PlugContext,
    deactivate: () => {
      active = false;
    },
  };
}

function withTimeout(
  ctx: PlugContext,
  hook: (ctx: PlugContext) => Promise<void>,
  timeoutMs: number,
  label: string,
): Promise<void> {
  const guarded = createGuardedContext(ctx);

  return new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (callback: () => void) => {
      if (settled) {
        return;
      }

      settled = true;
      guarded.deactivate();
      clearTimeout(timer);
      callback();
    };

    const timer = setTimeout(() => {
      finish(() => {
        reject(new Error(`Plugin hook timeout: ${label} exceeded ${timeoutMs}ms`));
      });
    }, timeoutMs);
    timer.unref();

    let promise: Promise<void>;
    try {
      promise = Promise.resolve(hook(guarded.ctx));
    } catch (error) {
      promise = Promise.reject(error);
    }

    void promise.then(
      () => {
        finish(() => {
          resolve();
        });
      },
      (error) => {
        finish(() => {
          reject(error);
        });
      },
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
      if (ctx.response.sent || hasDirectResponseState(ctx)) {
        ctx.response.sent = true;
        ctx.skipProxy = true;
        break;
      }

      if (plugin.onRequest) {
        const start = process.hrtime.bigint();
        try {
          await withTimeout(
            ctx,
            plugin.onRequest.bind(plugin),
            this.hookTimeoutMs,
            `${plugin.metadata.name}:onRequest`,
          );
        } catch (err) {
          ctx.timing.pluginErrors.add(`${plugin.metadata.name}:onRequest`);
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

      if (hasDirectResponseState(ctx)) {
        ctx.response.sent = true;
        ctx.skipProxy = true;
        break;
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
            ctx,
            plugin.onResponse.bind(plugin),
            this.hookTimeoutMs,
            `${plugin.metadata.name}:onResponse`,
          );
        } catch (err) {
          ctx.timing.pluginErrors.add(`${plugin.metadata.name}:onResponse`);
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
            ctx,
            (guardedCtx) => plugin.onError!(guardedCtx, error),
            this.hookTimeoutMs,
            `${plugin.metadata.name}:onError`,
          );
        } catch (err) {
          ctx.timing.pluginErrors.add(`${plugin.metadata.name}:onError`);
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
