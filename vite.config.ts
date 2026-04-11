import path from 'node:path';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const UI_ROOT = path.resolve(ROOT_DIR, 'src/ui/react-app');
const UI_OUT_DIR = path.resolve(ROOT_DIR, 'dist/operator-ui');
const ADMIN_PROXY_TARGET = process.env.AETHEROS_UI_PROXY_TARGET ?? 'http://127.0.0.1:9090';

const ADMIN_PROXY_PATHS = [
  '/health',
  '/config',
  '/plugins',
  '/rules',
  '/events',
  '/audit',
  '/metrics',
  '/sse',
  '/capabilities',
  '/api-docs',
];

export default defineConfig({
  root: UI_ROOT,
  base: '/ui/',
  plugins: [tailwindcss(), react()],
  resolve: {
    alias: {
      '@': path.resolve(UI_ROOT, 'src'),
    },
  },
  server: {
    fs: {
      allow: [ROOT_DIR],
    },
    proxy: Object.fromEntries(
      ADMIN_PROXY_PATHS.map((route) => [
        route,
        {
          target: ADMIN_PROXY_TARGET,
          changeOrigin: true,
        },
      ]),
    ),
  },
  build: {
    outDir: UI_OUT_DIR,
    emptyOutDir: true,
  },
});
