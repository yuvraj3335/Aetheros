import net from 'node:net';
import path from 'node:path';
import { configDefaults, defineConfig } from 'vitest/config';

const LOOPBACK_BOUND_TESTS = [
  'tests/integration/**/*.test.ts',
  'tests/unit/admin/sse-route.test.ts',
  'tests/unit/core/proxy.test.ts',
  'tests/unit/core/test-backend.test.ts',
  'tests/unit/plugins/logging/preflight.test.ts',
];

async function canListenOnLoopback(): Promise<boolean> {
  return await new Promise((resolve) => {
    const server = net.createServer();

    server.once('error', () => {
      resolve(false);
    });

    server.listen(0, '127.0.0.1', () => {
      server.close(() => resolve(true));
    });
  });
}

export default defineConfig(async () => {
  const loopbackAvailable = await canListenOnLoopback();
  const coverageEnabled = process.argv.some(
    (arg) => arg === '--coverage' || arg.startsWith('--coverage.'),
  );

  return {
    resolve: {
      alias: {
        '@operator-route-manifest': path.resolve(
          process.cwd(),
          'src/ui/react-app/src/route-manifest.eager.tsx',
        ),
      },
    },
    test: {
      globals: true,
      root: '.',
      include: ['tests/**/*.test.ts', 'tests/**/*.test.tsx'],
      environment: 'node',
      environmentMatchGlobs: [
        ['tests/unit/ui-react/**/*.test.tsx', 'jsdom'],
      ],
      setupFiles: ['tests/setup/react.ts'],
      fileParallelism: !coverageEnabled,
      exclude: loopbackAvailable
        ? [...configDefaults.exclude]
        : [...configDefaults.exclude, ...LOOPBACK_BOUND_TESTS],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.ts', 'src/**/*.tsx'],
      },
    },
  };
});
