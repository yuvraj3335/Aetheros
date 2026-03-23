import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { RuleConfig } from '../../config/schema.js';
import { validateRules } from '../../config/validator.js';
import type { AdminContext } from '../context.js';

function formatValidationMessage(ruleErrors: ReturnType<typeof validateRules>['errors']): string {
  return ruleErrors.map((error) => `${error.path}: ${error.message}`).join('; ');
}

export function registerRulesRoutes(app: FastifyInstance, ctx: AdminContext): void {
  app.get('/rules', async () => ctx.getRules());

  app.post<{ Body: Record<string, unknown> }>('/rules', async (request, reply) => {
    const body = request.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return reply.status(400).send({ error: 'Request body must be a JSON object' });
    }

    if (!body.match || typeof body.match !== 'object') {
      return reply.status(400).send({ error: 'Rule must have a "match" object' });
    }
    if (body.plugin !== 'logging') {
      return reply.status(400).send({ error: 'Rules may only target the "logging" plugin' });
    }

    const rule: RuleConfig = {
      id: (body.id as string) || randomUUID(),
      plugin: 'logging',
      match: body.match as RuleConfig['match'],
      config: (body.config as Record<string, unknown>) ?? undefined,
      enabled: typeof body.enabled === 'boolean' ? body.enabled : undefined,
    };

    const nextRules = [...ctx.getRules(), rule];
    const validation = validateRules(nextRules);
    if (!validation.valid) {
      return reply.status(400).send({ error: formatValidationMessage(validation.errors) });
    }

    ctx.ruleEngineUpdater?.(nextRules);
    ctx.setRules(nextRules);
    return reply.status(201).send(rule);
  });

  app.put<{ Params: { id: string }; Body: Record<string, unknown> }>(
    '/rules/:id',
    async (request, reply) => {
      const { id } = request.params;
      const currentRules = ctx.getRules();
      const index = currentRules.findIndex((rule) => rule.id === id);

      if (index === -1) {
        return reply.status(404).send({ error: `Rule "${id}" not found` });
      }

      const body = request.body;
      if (!body || typeof body !== 'object' || Array.isArray(body)) {
        return reply.status(400).send({ error: 'Request body must be a JSON object' });
      }

      const existing = currentRules[index];
      const plugin = (body.plugin as string | undefined) ?? existing.plugin;
      if (plugin !== 'logging') {
        return reply.status(400).send({ error: 'Rules may only target the "logging" plugin' });
      }

      const updatedRule: RuleConfig = {
        id,
        plugin: 'logging',
        match: (body.match as RuleConfig['match']) ?? existing.match,
        config: (body.config as Record<string, unknown>) ?? existing.config,
        enabled: typeof body.enabled === 'boolean' ? body.enabled : existing.enabled,
      };

      const nextRules = [...currentRules];
      nextRules[index] = updatedRule;
      const validation = validateRules(nextRules);
      if (!validation.valid) {
        return reply.status(400).send({ error: formatValidationMessage(validation.errors) });
      }

      ctx.ruleEngineUpdater?.(nextRules);
      ctx.setRules(nextRules);
      return updatedRule;
    },
  );

  app.delete<{ Params: { id: string } }>('/rules/:id', async (request, reply) => {
    const { id } = request.params;
    const currentRules = ctx.getRules();
    const index = currentRules.findIndex((rule) => rule.id === id);

    if (index === -1) {
      return reply.status(404).send({ error: `Rule "${id}" not found` });
    }

    const nextRules = currentRules.filter((_, ruleIndex) => ruleIndex !== index);
    ctx.ruleEngineUpdater?.(nextRules);
    ctx.setRules(nextRules);
    return { ok: true, id };
  });
}
