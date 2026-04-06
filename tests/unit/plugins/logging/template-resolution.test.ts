import { describe, expect, it } from 'vitest';
import { resolveReusableLoggingConfig } from '../../../../src/plugins/logging/template-resolution.js';

describe('logging destination template resolution', () => {
  it('applies remote defaults, templates, and concrete overrides in precedence order', () => {
    const resolved = resolveReusableLoggingConfig({
      remoteDefaults: {
        http: {
          timeoutMs: 4000,
          headers: {
            'x-default-header': 'default',
          },
          auth: {
            type: 'header',
            header: 'x-api-key',
            value: 'default-secret',
          },
        },
        otlp: {
          timeoutMs: 5000,
          headers: {
            'x-otlp-default': 'true',
          },
        },
        sinks: {
          'buffered-http': {
            profile: 'splunk-hec',
            config: {
              headers: {
                'x-sink-default': 'true',
              },
            },
          },
        },
      },
      templates: {
        delivery: {
          bulk: {
            batch: {
              maxItems: 25,
            },
          },
        },
        outputs: {
          http: {
            datadogShared: {
              profile: 'datadog',
              url: 'https://logs.example.com/api/v2/logs',
              profileConfig: {
                source: 'aetheros',
              },
              datadog: {
                apiKey: 'dd-template-key',
                tags: ['team:platform'],
              },
            },
          },
          otlp: {
            collectorShared: {
              url: 'http://collector:4318/v1/logs',
              resourceAttributes: {
                'service.namespace': 'platform',
              },
            },
          },
          sinks: {
            splunkBuffered: {
              type: 'buffered-http',
              config: {
                url: 'https://logs.example.com/services/collector/event',
                headers: {
                  'x-sink-template': 'true',
                },
              },
            },
          },
        },
      },
      outputs: {
        http: [
          {
            id: 'remote-main',
            template: 'datadogShared',
            timeoutMs: 9000,
            headers: {
              'x-output-header': 'output',
            },
            profileConfig: {
              service: 'orders-api',
            },
          },
        ],
        otlp: [
          {
            id: 'collector-main',
            template: 'collectorShared',
            headers: {
              'x-otlp-output': 'true',
            },
          },
        ],
        sinks: [
          {
            id: 'splunk-main',
            template: 'splunkBuffered',
            config: {
              headers: {
                'x-sink-output': 'true',
              },
            },
          },
        ],
      },
      delivery: {
        template: 'bulk',
        batch: {
          maxBytes: 1024,
        },
      },
    });

    expect(resolved.delivery).toEqual(expect.objectContaining({
      batch: {
        maxItems: 25,
        maxBytes: 1024,
      },
      __resolvedFrom: {
        template: 'bulk',
      },
    }));

    expect(resolved.outputs?.http?.[0]).toEqual(expect.objectContaining({
      id: 'remote-main',
      profile: 'datadog',
      url: 'https://logs.example.com/api/v2/logs',
      timeoutMs: 9000,
      headers: {
        'x-default-header': 'default',
        'x-output-header': 'output',
      },
      profileConfig: {
        source: 'aetheros',
        service: 'orders-api',
      },
      __resolvedFrom: {
        template: 'datadogShared',
        defaultsApplied: true,
      },
    }));

    expect(resolved.outputs?.otlp?.[0]).toEqual(expect.objectContaining({
      id: 'collector-main',
      url: 'http://collector:4318/v1/logs',
      timeoutMs: 5000,
      headers: {
        'x-otlp-default': 'true',
        'x-otlp-output': 'true',
      },
      resourceAttributes: {
        'service.namespace': 'platform',
      },
      __resolvedFrom: {
        template: 'collectorShared',
        defaultsApplied: true,
      },
    }));

    expect(resolved.outputs?.sinks?.[0]).toEqual(expect.objectContaining({
      id: 'splunk-main',
      type: 'buffered-http',
      profile: 'splunk-hec',
      config: {
        url: 'https://logs.example.com/services/collector/event',
        headers: {
          'x-sink-default': 'true',
          'x-sink-template': 'true',
          'x-sink-output': 'true',
        },
      },
      __resolvedFrom: {
        template: 'splunkBuffered',
        defaultsApplied: true,
      },
    }));
  });

  it('rejects unknown template references', () => {
    expect(() => resolveReusableLoggingConfig({
      outputs: {
        http: [
          {
            template: 'missing-template',
          },
        ],
      },
    })).toThrow('references unknown template "missing-template"');
  });

  it('rejects nested template declarations inside reusable definitions', () => {
    expect(() => resolveReusableLoggingConfig({
      templates: {
        outputs: {
          http: {
            base: {
              template: 'another-template',
            },
          },
        },
      },
    })).toThrow('cannot declare "template"');
  });
});
