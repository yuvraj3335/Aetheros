import type { HealthServiceContext } from '../context.js';
import type { HealthResponse } from '../../shared/api-types.js';

export interface HealthService {
  getHealth(): HealthResponse;
}

export function createHealthService(ctx: HealthServiceContext): HealthService {
  return {
    getHealth(): HealthResponse {
      return {
        status: 'ok',
        uptime: ctx.getUptime(),
        plugins: ctx.plugins.count(),
        upstreamReachable: ctx.getUpstreamReachability?.() ?? null,
      };
    },
  };
}
