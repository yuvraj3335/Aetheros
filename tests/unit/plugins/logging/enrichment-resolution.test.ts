import { describe, expect, it } from 'vitest';
import { resolveEnrichmentPipeline } from '../../../../src/plugins/logging/enrichment-resolution.js';

describe('logging enrichment resolution', () => {
  it('resolves enrichment profiles, processor templates, and explicit overrides', () => {
    const resolved = resolveEnrichmentPipeline({
      enrichment: {
        profiles: ['service-shared'],
        staticFields: {
          region: 'us-east-1',
        },
      },
      processors: [
        {
          type: 'field-map',
          config: {
            mappings: [
              { from: 'statusCode', to: 'http.status.code', default: 200 },
            ],
          },
        },
      ],
      templates: {
        enrichmentProfiles: {
          'service-shared': {
            staticFields: {
              team: 'platform',
              environment: 'production',
            },
            processors: [
              {
                template: 'tenant-context',
              },
            ],
          },
        },
        processors: {
          'tenant-context': [
            {
              type: 'query-enricher',
              config: {
                mappings: [
                  { from: 'tenant', to: 'tenant.id', transforms: ['trim', 'lowercase'] },
                ],
              },
            },
            {
              type: 'request-enricher',
              config: {
                mappings: [
                  { from: 'path', to: 'route.path' },
                ],
              },
            },
          ],
        },
      },
    });

    expect(resolved).toEqual({
      profiles: ['service-shared'],
      processorTemplates: ['tenant-context'],
      staticFields: {
        team: 'platform',
        environment: 'production',
        region: 'us-east-1',
      },
      processors: [
        expect.objectContaining({
          type: 'query-enricher',
          __resolvedFrom: {
            enrichmentProfile: 'service-shared',
            templateChain: ['tenant-context'],
          },
        }),
        expect.objectContaining({
          type: 'request-enricher',
          __resolvedFrom: {
            enrichmentProfile: 'service-shared',
            templateChain: ['tenant-context'],
          },
        }),
        expect.objectContaining({
          type: 'field-map',
        }),
      ],
    });
  });

  it('rejects processor template cycles', () => {
    expect(() => resolveEnrichmentPipeline({
      processors: [{ template: 'outer' }],
      templates: {
        processors: {
          outer: [{ template: 'inner' }],
          inner: [{ template: 'outer' }],
        },
      },
    })).toThrow('processor template cycle');
  });

  it('rejects invalid processor template references in direct processor config', () => {
    expect(() => resolveEnrichmentPipeline({
      processors: [
        {
          type: 'field-map',
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          template: 'shared' as any,
        },
      ],
    })).toThrow('cannot declare both "type" and "template"');
  });
});
