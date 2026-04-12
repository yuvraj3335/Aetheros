import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { readFileSync } from 'node:fs';
import type { PluginOption } from 'vite';
import { describe, expect, it } from 'vitest';
import viteConfig from '../../../vite.config.js';

const ROOT_DIR = path.dirname(fileURLToPath(import.meta.url));
const COMPONENTS_CONFIG = JSON.parse(
  readFileSync(path.resolve(ROOT_DIR, '../../../components.json'), 'utf8'),
) as {
  tailwind: {
    css: string;
  };
  aliases: Record<string, string>;
};

function collectPluginNames(option: PluginOption): string[] {
  if (!option || typeof option === 'boolean') {
    return [];
  }

  if (Array.isArray(option)) {
    return option.flatMap(collectPluginNames);
  }

  if (typeof option === 'object') {
    if ('then' in option && typeof option.then === 'function') {
      return [];
    }

    if ('name' in option && typeof option.name === 'string') {
      return [option.name];
    }
  }

  return [];
}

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
      '/audit',
      '/metrics',
      '/sse',
      '/capabilities',
      '/api-docs',
    ]);
    expect(viteConfig.server?.fs?.allow).toContain(path.resolve(ROOT_DIR, '../../..'));
  });

  it('registers the Tailwind CSS Vite plugin alongside React', () => {
    const pluginNames = (viteConfig.plugins ?? []).flatMap(collectPluginNames);

    expect(pluginNames).toEqual(expect.arrayContaining([
      '@tailwindcss/vite:scan',
      '@tailwindcss/vite:generate:build',
      'vite:react-babel',
    ]));
  });

  it('aliases @ to the nested React app source tree for shadcn/ui components', () => {
    const alias = viteConfig.resolve?.alias;
    const normalizedAlias = Array.isArray(alias)
      ? Object.fromEntries(alias.map((entry) => [entry.find, entry.replacement]))
      : alias;

    expect(normalizedAlias).toMatchObject({
      '@': path.resolve(ROOT_DIR, '../../../src/ui/react-app/src'),
      '@operator-route-manifest': path.resolve(ROOT_DIR, '../../../src/ui/react-app/src/route-manifest.tsx'),
    });
  });

  it('keeps the shadcn registry pointed at the nested React app paths', () => {
    expect(COMPONENTS_CONFIG.tailwind.css).toBe('src/ui/react-app/src/styles.css');
    expect(COMPONENTS_CONFIG.aliases).toEqual({
      components: '@/components',
      utils: '@/lib/utils',
      ui: '@/components/ui',
      lib: '@/lib',
      hooks: '@/hooks',
    });
  });
});
