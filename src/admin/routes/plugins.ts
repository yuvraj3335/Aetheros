import type { FastifyInstance } from 'fastify';
import type { AdminContext } from '../context.js';

function syncBootstrapPluginState(
  ctx: AdminContext,
  name: string,
  patch: Partial<{ enabled: boolean; priority: number; config: Record<string, unknown> }>,
): void {
  if (!ctx.config) {
    return;
  }

  const existing = ctx.config.plugins[name as keyof typeof ctx.config.plugins];
  ctx.config.plugins[name as keyof typeof ctx.config.plugins] = {
    enabled: patch.enabled ?? existing?.enabled ?? ctx.registry.isEnabled(name),
    priority: patch.priority ?? existing?.priority ?? ctx.registry.get(name)?.metadata.priority ?? 0,
    config: patch.config ?? existing?.config ?? ctx.registry.getConfig(name),
  };
}

export function registerPluginRoutes(app: FastifyInstance, ctx: AdminContext): void {
  app.get('/plugins', async () => {
    const plugins = ctx.registry.getAll();
    return plugins.map((plugin) => ({
      name: plugin.metadata.name,
      version: plugin.metadata.version,
      description: plugin.metadata.description ?? '',
      priority: plugin.metadata.priority,
      enabled: ctx.registry.isEnabled(plugin.metadata.name),
    }));
  });

  app.get<{ Params: { name: string } }>('/plugins/:name', async (request, reply) => {
    const { name } = request.params;
    const plugin = ctx.registry.get(name);

    if (!plugin) {
      return reply.status(404).send({ error: `Plugin "${name}" not found` });
    }

    return {
      name: plugin.metadata.name,
      version: plugin.metadata.version,
      description: plugin.metadata.description ?? '',
      priority: plugin.metadata.priority,
      enabled: ctx.registry.isEnabled(name),
      config: ctx.registry.getConfig(name),
      runtime: plugin.getRuntimeState?.(),
    };
  });

  app.post<{ Params: { name: string; action: string }; Body: Record<string, unknown> | undefined }>(
    '/plugins/:name/runtime/actions/:action',
    async (request, reply) => {
      const { name, action } = request.params;
      const plugin = ctx.registry.get(name);

      if (!plugin) {
        return reply.status(404).send({ error: `Plugin "${name}" not found` });
      }

      if (!plugin.controlRuntime) {
        return reply.status(400).send({ error: `Plugin "${name}" does not expose runtime controls` });
      }

      const body = request.body;
      if (body !== undefined && (typeof body !== 'object' || body === null || Array.isArray(body))) {
        return reply.status(400).send({ error: 'Runtime action payload must be a JSON object when provided' });
      }

      try {
        return await plugin.controlRuntime(action, body);
      } catch (err) {
        return reply.status(400).send({
          error: `Failed to execute runtime action: ${(err as Error).message}`,
        });
      }
    },
  );

  app.put<{ Params: { name: string }; Body: Record<string, unknown> }>(
    '/plugins/:name/config',
    async (request, reply) => {
      const { name } = request.params;
      const plugin = ctx.registry.get(name);

      if (!plugin) {
        return reply.status(404).send({ error: `Plugin "${name}" not found` });
      }

      const newConfig = request.body;
      if (!newConfig || typeof newConfig !== 'object' || Array.isArray(newConfig)) {
        return reply.status(400).send({ error: 'Request body must be a JSON object' });
      }

      try {
        await ctx.registry.updateConfig(name, newConfig);
      } catch (err) {
        return reply.status(400).send({
          error: `Failed to update config: ${(err as Error).message}`,
        });
      }

      syncBootstrapPluginState(ctx, name, { config: ctx.registry.getConfig(name) });
      return { ok: true, name, config: ctx.registry.getConfig(name) };
    },
  );

  app.post<{ Params: { name: string } }>('/plugins/:name/enable', async (request, reply) => {
    const { name } = request.params;
    const plugin = ctx.registry.get(name);

    if (!plugin) {
      return reply.status(404).send({ error: `Plugin "${name}" not found` });
    }

    try {
      await ctx.registry.setEnabledState(name, true);
    } catch (err) {
      return reply.status(500).send({
        error: `Failed to enable plugin: ${(err as Error).message}`,
      });
    }

    syncBootstrapPluginState(ctx, name, { enabled: true });
    return { ok: true, name, enabled: true };
  });

  app.post<{ Params: { name: string } }>('/plugins/:name/disable', async (request, reply) => {
    const { name } = request.params;
    const plugin = ctx.registry.get(name);

    if (!plugin) {
      return reply.status(404).send({ error: `Plugin "${name}" not found` });
    }

    try {
      await ctx.registry.setEnabledState(name, false);
    } catch (err) {
      return reply.status(500).send({
        error: `Failed to disable plugin: ${(err as Error).message}`,
      });
    }

    syncBootstrapPluginState(ctx, name, { enabled: false });
    return { ok: true, name, enabled: false };
  });
}
