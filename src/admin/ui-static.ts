import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import fastifyStatic from '@fastify/static';
import type { FastifyInstance } from 'fastify';

const UI_ASSET_ROOT = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../dist/operator-ui',
);
const UI_INDEX_FILE = path.join(UI_ASSET_ROOT, 'index.html');

export function ensureOperatorUiAssetRoot(): string {
  mkdirSync(UI_ASSET_ROOT, { recursive: true });
  return UI_ASSET_ROOT;
}

export function hasBuiltOperatorUi(): boolean {
  return existsSync(UI_INDEX_FILE);
}

export function registerOperatorUiStatic(app: FastifyInstance): void {
  app.register(fastifyStatic, {
    root: ensureOperatorUiAssetRoot(),
    wildcard: false,
  });
}

export function getOperatorUiUnavailableHtml(): string {
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head><meta charset="utf-8"><title>Aetheros UI Build Missing</title></head>',
    '<body>',
    '<h1>Aetheros React UI assets are not built</h1>',
    '<p>Run <code>npm run ui:build</code> for a production build or <code>npm run ui:dev</code> for the Vite dev server.</p>',
    '</body>',
    '</html>',
  ].join('');
}
