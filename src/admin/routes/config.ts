import type { FastifyInstance } from 'fastify';
import type { PluginEntry } from '../../config/schema.js';
import type { AdminContext } from '../context.js';

function buildPluginConfigView(ctx: AdminContext): Record<string, PluginEntry> {
  if (!ctx.config) {
    return {};
  }

  const pluginNames = new Set([
    ...Object.keys(ctx.config.plugins),
    ...ctx.registry.getAll().map((plugin) => plugin.metadata.name),
  ]);

  return Object.fromEntries(
    Array.from(pluginNames).map((name) => {
      const plugin = ctx.registry.get(name);
      const configured = ctx.config!.plugins[name as keyof typeof ctx.config.plugins];

      return [
        name,
        {
          enabled: plugin ? ctx.registry.isEnabled(name) : configured?.enabled ?? false,
          priority: plugin?.metadata.priority ?? configured?.priority ?? 0,
          config: plugin ? ctx.registry.getConfig(name) : configured?.config ?? {},
        },
      ];
    }),
  );
}

export function registerConfigRoutes(app: FastifyInstance, ctx: AdminContext): void {
  app.get('/config', async () => {
    if (!ctx.config) {
      return { message: 'No bootstrap config loaded (server started programmatically)' };
    }

    return {
      server: ctx.config.server,
      proxy: {
        target: ctx.config.proxy.target,
        timeout: ctx.config.proxy.timeout,
        changeOrigin: ctx.config.proxy.changeOrigin,
        xfwd: ctx.config.proxy.xfwd,
      },
      admin: ctx.config.admin,
      plugins: buildPluginConfigView(ctx),
      rules: ctx.getRules(),
    };
  });

  app.put<{ Body: Record<string, unknown> }>('/config', async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return reply.status(400).send({ error: 'Request body must be a JSON object' });
    }

    if (!ctx.config) {
      return reply.status(400).send({
        error: 'No bootstrap config loaded; cannot update global config',
      });
    }

    const topLevelKeys = Object.keys(body);
    if (topLevelKeys.length !== 1 || topLevelKeys[0] !== 'proxy') {
      return reply.status(400).send({ error: 'Only proxy.timeout can be updated at runtime' });
    }

    const proxyUpdate = body.proxy;
    if (!proxyUpdate || typeof proxyUpdate !== 'object' || Array.isArray(proxyUpdate)) {
      return reply.status(400).send({ error: 'proxy must be a JSON object' });
    }

    const proxyKeys = Object.keys(proxyUpdate);
    if (proxyKeys.length !== 1 || proxyKeys[0] !== 'timeout') {
      return reply.status(400).send({ error: 'Only proxy.timeout can be updated at runtime' });
    }

    const timeout = (proxyUpdate as Record<string, unknown>).timeout;
    if (!Number.isInteger(timeout) || (timeout as number) < 0) {
      return reply.status(400).send({ error: 'proxy.timeout must be an integer >= 0' });
    }

    try {
      await ctx.proxyConfigUpdater?.({ timeout: timeout as number });
      ctx.config.proxy.timeout = timeout as number;
    } catch (err) {
      return reply.status(500).send({
        error: `Failed to apply proxy config: ${(err as Error).message}`,
      });
    }

    return { ok: true, config: { proxy: { timeout: ctx.config.proxy.timeout } } };
  });
}
