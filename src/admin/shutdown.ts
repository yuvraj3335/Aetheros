import type { FastifyInstance } from 'fastify';
import type { Logger } from 'pino';
import type { AdminLifecycleTracker } from './lifecycle.js';

export async function stopAdminApp(options: {
  app: FastifyInstance;
  lifecycleTracker: AdminLifecycleTracker;
  logger?: Logger;
  timeoutMs: number;
}): Promise<void> {
  options.logger?.info('Admin API graceful shutdown initiated');
  options.lifecycleTracker.closeLongLivedConnections();

  const closeIdleConnections = () => {
    options.lifecycleTracker.closeIdleConnections(options.app.server);
  };

  const timer = setTimeout(() => {
    options.logger?.warn(
      { remaining: options.lifecycleTracker.remainingConnections },
      'Admin shutdown timeout reached, destroying remaining connections',
    );
    options.lifecycleTracker.destroyRemainingConnections(options.app.server);
  }, options.timeoutMs);
  timer.unref();

  const idleConnectionSweep = setInterval(closeIdleConnections, 100);
  idleConnectionSweep.unref();
  closeIdleConnections();

  try {
    await options.app.close();
    options.logger?.info('Admin API server stopped');
  } finally {
    clearInterval(idleConnectionSweep);
    clearTimeout(timer);
  }
}
