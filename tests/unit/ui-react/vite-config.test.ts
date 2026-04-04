import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import viteConfig from '../../../vite.config.js';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));

describe('React operator UI Vite config', () => {
  it('builds the operator UI into a Fastify-served dist folder and proxies admin APIs in dev', () => {
    expect(viteConfig.base).toBe('/ui/');
    expect(String(viteConfig.root)).toContain(path.join('src', 'ui', 'react-app'));
    expect(String(viteConfig.build?.outDir)).toContain(path.join('dist', 'operator-ui'));

    const proxy = viteConfig.server?.proxy;
    expect(proxy).toBeDefined();
    expect(Object.keys(proxy ?? {})).toEqual([
      '/health',
      '/config',
      '/plugins',
      '/rules',
      '/events',
      '/metrics',
      '/sse',
      '/capabilities',
      '/api-docs',
    ]);
    expect(viteConfig.server?.fs?.allow).toContain(path.resolve(ROOT_DIR, '../../..'));
  });

  it('registers the Tailwind CSS Vite plugin alongside React', () => {
    const pluginNames = (viteConfig.plugins ?? [])
      .flatMap((plugin) => Array.isArray(plugin) ? plugin : [plugin])
      .map((plugin) => typeof plugin === 'object' && plugin ? plugin.name : String(plugin));

    expect(pluginNames).toEqual(expect.arrayContaining([
      '@tailwindcss/vite:scan',
      '@tailwindcss/vite:generate:build',
      'vite:react-babel',
    ]));
  });
});
