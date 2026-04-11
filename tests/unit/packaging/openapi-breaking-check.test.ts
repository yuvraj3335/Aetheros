import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  collectOpenApiBreakingChanges,
  loadOpenApiDocument,
  type OpenApiDocument,
} from '../../../src/utils/openapi-breaking-check.js';

describe('OpenAPI breaking-change automation', () => {
  let tempDir: string | null = null;

  afterEach(() => {
    if (tempDir) {
      rmSync(tempDir, { recursive: true, force: true });
      tempDir = null;
    }
  });

  it('supports OpenAPI 3.1 YAML inputs without relying on the old 3.0-only diff parser', async () => {
    tempDir = mkdtempSync(path.join(tmpdir(), 'aetheros-openapi-check-'));

    const spec = `
openapi: 3.1.0
jsonSchemaDialect: https://json-schema.org/draft/2020-12/schema
info:
  title: Test API
  version: 1.0.0
paths:
  /widgets:
    post:
      requestBody:
        content:
          application/json:
            schema:
              type: object
              properties:
                enabled:
                  const: true
                widgetId:
                  type: string
              required:
                - widgetId
      responses:
        "200":
          description: ok
          content:
            application/json:
              schema:
                type: object
                properties:
                  ok:
                    const: true
                required:
                  - ok
`.trimStart();

    const baseSpecPath = path.join(tempDir, 'base.yaml');
    const currentSpecPath = path.join(tempDir, 'current.yaml');
    writeFileSync(baseSpecPath, spec, 'utf8');
    writeFileSync(currentSpecPath, spec, 'utf8');

    const [baseDocument, currentDocument] = await Promise.all([
      loadOpenApiDocument(baseSpecPath),
      loadOpenApiDocument(currentSpecPath),
    ]);

    expect(collectOpenApiBreakingChanges(baseDocument, currentDocument)).toEqual([]);
  });

  it('reports removed paths and stricter request or response contracts', () => {
    const baseDocument: OpenApiDocument = {
      paths: {
        '/health': {
          get: {
            responses: {
              '200': {
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        ok: { type: 'boolean' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
        '/widgets': {
          post: {
            parameters: [
              {
                name: 'trace',
                in: 'query',
                required: false,
                schema: { type: 'string' },
              },
            ],
            requestBody: {
              required: false,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      widgetId: { type: 'string' },
                    },
                    required: ['widgetId'],
                  },
                },
              },
            },
            responses: {
              '200': {
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                        status: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    const currentDocument: OpenApiDocument = {
      paths: {
        '/widgets': {
          post: {
            parameters: [
              {
                name: 'trace',
                in: 'query',
                required: true,
                schema: { type: 'string' },
              },
            ],
            requestBody: {
              required: true,
              content: {
                'application/json': {
                  schema: {
                    type: 'object',
                    properties: {
                      widgetId: { type: 'string' },
                      region: { type: 'string' },
                    },
                    required: ['widgetId', 'region'],
                  },
                },
              },
            },
            responses: {
              '200': {
                content: {
                  'application/json': {
                    schema: {
                      type: 'object',
                      properties: {
                        id: { type: 'string' },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    };

    expect(collectOpenApiBreakingChanges(baseDocument, currentDocument)).toEqual(expect.arrayContaining([
      { location: '/health', problem: 'path was removed' },
      { location: 'POST /widgets parameter query.trace', problem: 'parameter became required' },
      { location: 'POST /widgets requestBody', problem: 'request body became required' },
      { location: 'POST /widgets requestBody application/json.region', problem: 'property became required' },
      { location: 'POST /widgets response 200 application/json.status', problem: 'response property was removed' },
    ]));
  });
});
