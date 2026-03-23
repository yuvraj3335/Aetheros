import type { FastifyInstance } from 'fastify';
import type { AdminContext } from '../context.js';

export function registerHealthRoutes(app: FastifyInstance, ctx: AdminContext): void {
  app.get('/health', async () => ({
    status: 'ok',
    uptime: ctx.getUptime(),
    plugins: ctx.registry.getAll().length,
  }));
}
