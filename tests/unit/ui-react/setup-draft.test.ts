import { describe, expect, it } from 'vitest';
import { buildSetupConfig, hydrateSetupDraft } from '../../../src/ui/react-app/src/routes/setup-page/config.js';
import { createDefaultDraft } from '../../../src/ui/react-app/src/routes/setup-page/types.js';

describe('setup draft helpers', () => {
  it('builds sink destinations with nested config auth and internal-target opt-in', () => {
    const draft = {
      ...createDefaultDraft(),
      destinationType: 'sinks' as const,
      destinationId: 'buffered-main',
      destinationProfile: 'buffered-http',
      destinationUrl: 'http://127.0.0.1:4318/v1/logs',
      authType: 'bearer' as const,
      authTokenEnv: 'BUFFERED_HTTP_TOKEN',
    };

    expect(buildSetupConfig(draft, null, null)).toMatchObject({
      outputs: {
        sinks: [
          expect.objectContaining({
            id: 'buffered-main',
            type: 'buffered-http',
            config: expect.objectContaining({
              url: 'http://127.0.0.1:4318/v1/logs',
              allowInternalTargets: true,
              auth: expect.objectContaining({
                type: 'bearer',
                tokenEnv: 'BUFFERED_HTTP_TOKEN',
              }),
            }),
          }),
        ],
      },
    });
  });

  it('hydrates the draft and destination reference from the current live HTTP output', () => {
    const { draft, destinationRef } = hydrateSetupDraft({
      outputs: {
        http: [
          {
            id: 'primary-http',
            url: 'https://logs.example.com/v1/input',
            profile: 'generic',
            auth: {
              type: 'header',
              header: 'x-api-key',
              valueEnv: 'LOG_TOKEN',
            },
            routing: {
              channels: ['http'],
              events: ['http.request'],
            },
          },
        ],
      },
    }, null);

    expect(draft.destinationType).toBe('http');
    expect(draft.destinationId).toBe('primary-http');
    expect(draft.destinationUrl).toBe('https://logs.example.com/v1/input');
    expect(draft.authType).toBe('header');
    expect(draft.authHeader).toBe('x-api-key');
    expect(draft.authValueEnv).toBe('LOG_TOKEN');
    expect(draft.routingChannels).toBe('http');
    expect(draft.routingEvents).toBe('http.request');
    expect(destinationRef).toEqual({
      transport: 'http',
      id: 'primary-http',
      url: 'https://logs.example.com/v1/input',
    });
  });
});
