import { load } from 'js-yaml';
import { describe, expect, it } from 'vitest';
import { exportLoggingConfig, importLoggingConfig } from '../../../src/config/interop.js';
import type { LoggingConfig } from '../../../src/plugins/logging/types.js';

describe('config interop', () => {
  it('imports OpenTelemetry Collector exporters into Aetheros outputs and skips invalid exporters with warnings', () => {
    const imported = importLoggingConfig('otel', `
exporters:
  otlphttp/main:
    endpoint: https://otel.example.com
    headers:
      Authorization: Bearer \${env:OTEL_TOKEN}
    compression: gzip
  datadog/primary:
    api:
      key: \${env:DD_API_KEY}
      site: datadoghq.eu
  splunk_hec/broken:
    endpoint: https://splunk.example.com/services/collector/event
service:
  pipelines:
    logs:
      exporters: [otlphttp/main, datadog/primary, splunk_hec/broken, debug]
`);

    expect(imported.summary).toContain('Imported 2 Aetheros destinations');
    expect(imported.config).toMatchObject({
      preset: 'service',
      outputs: {
        otlp: [
          {
            id: 'otlphttp-main',
            url: 'https://otel.example.com/v1/logs',
            protocol: 'http/json',
            compression: 'gzip',
            auth: {
              type: 'bearer',
              tokenEnv: 'OTEL_TOKEN',
            },
          },
        ],
        http: [
          {
            id: 'datadog-primary',
            profile: 'datadog',
            url: 'https://http-intake.logs.datadoghq.eu/api/v2/logs',
            compression: 'gzip',
            datadog: {
              apiKeyEnv: 'DD_API_KEY',
            },
          },
        ],
      },
    });
    expect(imported.config.schemaProfile).toBeUndefined();
    expect(imported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('Skipped exporter "splunk_hec/broken"'),
      expect.stringContaining('Skipped exporter "debug"'),
      expect.stringContaining('did not auto-select a schemaProfile'),
    ]));
  });

  it('fails when a declared OpenTelemetry logs pipeline has no readable exporter refs', () => {
    expect(() => importLoggingConfig('otel', `
exporters:
  datadog/primary:
    api:
      key: \${env:DD_API_KEY}
service:
  pipelines:
    logs:
      exporters: []
`)).toThrow('OpenTelemetry Collector logs pipeline did not declare any readable exporters');
  });

  it('rejects YAML alias expansion that exceeds the configured import safety limit', () => {
    const aliasExplosion = `exporters:\n  datadog/primary: &datadog\n    api:\n      key: \${env:DD_API_KEY}\nservice:\n  pipelines:\n    logs:\n      exporters: [${Array.from({ length: 60 }, () => '*datadog').join(', ')}]\n`;

    expect(() => importLoggingConfig('otel', aliasExplosion)).toThrow('YAML parse failed');
    expect(() => importLoggingConfig('otel', aliasExplosion)).toThrow('resource exhaustion attack');
  });

  it('imports Fluent Bit output blocks with deterministic ids and partial-field warnings', () => {
    const imported = importLoggingConfig('fluentbit', `
[OUTPUT]
  Name datadog
  Host http-intake.logs.datadoghq.com
  TLS On
  Apikey \${env:DD_API_KEY}
  dd_service checkout

[OUTPUT]
  Name loki
  Host loki.example.com
  Port 3100
  labels app=checkout,$sub['team']
`);

    expect(imported.config).toMatchObject({
      preset: 'service',
      schemaProfile: 'ecs',
      outputs: {
        http: [
          {
            id: 'datadog-1',
            profile: 'datadog',
            url: 'https://http-intake.logs.datadoghq.com:443/api/v2/logs',
            datadog: {
              apiKeyEnv: 'DD_API_KEY',
              service: 'checkout',
            },
          },
          {
            id: 'loki-2',
            profile: 'loki',
            url: 'http://loki.example.com:3100/loki/api/v1/push',
            profileConfig: {
              labels: {
                app: 'checkout',
              },
            },
          },
        ],
      },
    });
    expect(imported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('dynamic label entry'),
    ]));
  });

  it('imports Fluent Bit outputs with raw IPv6 hosts as valid URLs', () => {
    const imported = importLoggingConfig('fluentbit', `
[OUTPUT]
  Name http
  Host ::1
  Port 8080
`);

    expect(imported.config).toMatchObject({
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'http-1',
            profile: 'generic',
            url: 'http://[::1]:8080/',
            format: 'json-array',
          },
        ],
      },
    });
  });

  it('drops Fluent Bit TLS file references and warns that they must be reconfigured manually', () => {
    const imported = importLoggingConfig('fluentbit', `
[OUTPUT]
  Name http
  Host logs.example.com
  TLS On
  tls.ca_file ../certs/ca.pem
  tls.crt_file ./certs/client.pem
  tls.key_file ./certs/client-key.pem
`);

    expect(imported.config).toMatchObject({
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'http-1',
            profile: 'generic',
            url: 'https://logs.example.com:443/',
          },
        ],
      },
    });
    expect(imported.config.outputs?.http?.[0]?.tls).toBeUndefined();
    expect(imported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('does not preserve host file paths'),
      expect.stringContaining('tls.ca_file'),
      expect.stringContaining('tls.crt_file'),
      expect.stringContaining('tls.key_file'),
    ]));
  });

  it('imports Fluent Bit Loki bearer tokens as bearer auth and warns when both bearer and basic auth are configured', () => {
    const imported = importLoggingConfig('fluentbit', `
[OUTPUT]
  Name loki
  Host loki.example.com
  Port 3100
  bearer_token \${env:LOKI_TOKEN}
  http_user \${env:LOKI_USER}
  http_passwd \${env:LOKI_PASS}
`);

    expect(imported.config.outputs?.http).toMatchObject([
      {
        id: 'loki-1',
        profile: 'loki',
        auth: {
          type: 'bearer',
          tokenEnv: 'LOKI_TOKEN',
        },
      },
    ]);
    expect(imported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('preserved bearer_token only'),
    ]));
  });

  it('warns when Fluent Bit HTTP auth features cannot be translated automatically', () => {
    const imported = importLoggingConfig('fluentbit', `
[OUTPUT]
  Name http
  Host logs.example.com
  aws_auth on
  oauth2.enable true
`);

    expect(imported.config.outputs?.http).toMatchObject([
      {
        id: 'http-1',
        profile: 'generic',
      },
    ]);
    expect(imported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('enabled aws_auth'),
      expect.stringContaining('uses oauth2 settings'),
    ]));
  });

  it('exports Aetheros logging config as an OTel Collector fragment with env references and warnings', () => {
    const config: LoggingConfig = {
      preset: 'service',
      outputs: {
        otlp: [
          {
            id: 'otel-main',
            url: 'https://otel.example.com/v1/logs',
            protocol: 'http/json',
            auth: {
              type: 'bearer',
              tokenEnv: 'OTEL_TOKEN',
            },
          },
        ],
        http: [
          {
            id: 'datadog-main',
            profile: 'datadog',
            url: 'https://http-intake.logs.datadoghq.eu/api/v2/logs',
            compression: 'gzip',
            datadog: {
              apiKeyEnv: 'DD_API_KEY',
            },
          },
          {
            id: 'elastic-main',
            profile: 'elastic',
            url: 'https://elastic.example.com/_bulk',
            auth: {
              type: 'basic',
              usernameEnv: 'ELASTIC_USER',
              passwordEnv: 'ELASTIC_PASS',
            },
            profileConfig: {
              index: 'aetheros-logs',
            },
          },
          {
            id: 'generic-main',
            profile: 'generic',
            url: 'https://logs.example.com/ingest',
          },
        ],
        sinks: [
          {
            id: 'custom-sink',
            type: 'custom',
          },
        ],
      },
    };

    const exported = exportLoggingConfig('otel', config);
    const parsed = load(exported.content) as {
      exporters: Record<string, Record<string, unknown>>;
      service: { pipelines: { logs: { exporters: string[] } } };
    };

    expect(parsed.exporters).toMatchObject({
      'otlp_http/otel-main': {
        logs_endpoint: 'https://otel.example.com/v1/logs',
        headers: {
          Authorization: 'Bearer ${env:OTEL_TOKEN}',
        },
      },
      'datadog/datadog-main': {
        api: {
          key: '${env:DD_API_KEY}',
          site: 'datadoghq.eu',
        },
      },
      'elasticsearch/elastic-main': {
        endpoint: 'https://elastic.example.com',
        user: '${env:ELASTIC_USER}',
        password: '${env:ELASTIC_PASS}',
        logs_index: 'aetheros-logs',
      },
    });
    expect(parsed.service.pipelines.logs.exporters).toEqual([
      'otlp_http/otel-main',
      'datadog/datadog-main',
      'elasticsearch/elastic-main',
    ]);
    expect(exported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('Skipped HTTP output "generic-main"'),
      expect.stringContaining('sink outputs were omitted'),
    ]));
  });

  it('exports Datadog site and host metadata when the Aetheros output relies on profile defaults', () => {
    const config: LoggingConfig = {
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'datadog-eu',
            profile: 'datadog',
            datadog: {
              apiKeyEnv: 'DD_API_KEY',
              site: 'datadoghq.eu',
              host: 'checkout-01',
            },
          },
        ],
      },
    };

    const exported = exportLoggingConfig('otel', config);
    const parsed = load(exported.content) as {
      exporters: Record<string, Record<string, unknown>>;
    };
    const imported = importLoggingConfig('otel', exported.content);

    expect(parsed.exporters['datadog/datadog-eu']).toMatchObject({
      api: {
        key: '${env:DD_API_KEY}',
        site: 'datadoghq.eu',
      },
      hostname: 'checkout-01',
    });
    expect(imported.config.outputs?.http).toMatchObject([
      {
        id: 'datadog-datadog-eu',
        profile: 'datadog',
        datadog: {
          apiKeyEnv: 'DD_API_KEY',
          host: 'checkout-01',
        },
      },
    ]);
  });

  it('warns when OTel export cannot express inline or env-backed TLS secret material', () => {
    const config: LoggingConfig = {
      preset: 'service',
      outputs: {
        otlp: [
          {
            id: 'otel-mtls',
            url: 'https://otel.example.com/v1/logs',
            protocol: 'http/json',
            tls: {
              serverName: 'otel.example.com',
              caEnv: 'OTEL_CA',
              certEnv: 'OTEL_CERT',
              keyEnv: 'OTEL_KEY',
              passphraseEnv: 'OTEL_KEY_PASSPHRASE',
            },
          },
        ],
      },
    };

    const exported = exportLoggingConfig('otel', config);

    expect(exported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('TLS fields'),
      expect.stringContaining('caEnv'),
      expect.stringContaining('certEnv'),
      expect.stringContaining('keyEnv'),
      expect.stringContaining('passphraseEnv'),
    ]));
  });

  it('omits datadog exporters that use custom URLs the Collector format cannot reproduce', () => {
    const config: LoggingConfig = {
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'datadog-proxy',
            profile: 'datadog',
            url: 'https://proxy.internal.example.com/logs',
            datadog: {
              apiKeyEnv: 'DD_API_KEY',
            },
          },
          {
            id: 'elastic-main',
            profile: 'elastic',
            url: 'https://elastic.example.com/_bulk',
          },
        ],
      },
    };

    const exported = exportLoggingConfig('otel', config);
    const parsed = load(exported.content) as {
      exporters: Record<string, Record<string, unknown>>;
      service: { pipelines: { logs: { exporters: string[] } } };
    };

    expect(parsed.exporters['datadog/datadog-proxy']).toBeUndefined();
    expect(parsed.exporters['elasticsearch/elastic-main']).toBeDefined();
    expect(parsed.service.pipelines.logs.exporters).toEqual(['elasticsearch/elastic-main']);
    expect(exported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('uses a custom URL'),
    ]));
  });

  it('round-trips authorization header auth through OTel export/import without downgrading env refs into literal headers', () => {
    const config: LoggingConfig = {
      preset: 'service',
      outputs: {
        otlp: [
          {
            id: 'otel-api-key',
            url: 'https://otel.example.com/v1/logs',
            protocol: 'http/json',
            auth: {
              type: 'header',
              header: 'Authorization',
              scheme: 'ApiKey',
              valueEnv: 'OTEL_API_KEY',
            },
          },
        ],
      },
    };

    const exported = exportLoggingConfig('otel', config);
    const imported = importLoggingConfig('otel', exported.content);

    expect(imported.config.outputs?.otlp).toMatchObject([
      {
        id: 'otlp-http-otel-api-key',
        url: 'https://otel.example.com/v1/logs',
        protocol: 'http/json',
        auth: {
          type: 'header',
          header: 'authorization',
          scheme: 'ApiKey',
          valueEnv: 'OTEL_API_KEY',
        },
      },
    ]);
    expect(imported.config.outputs?.otlp?.[0]?.headers).toBeUndefined();
  });

  it('imports Aetheros bootstrap config snippets from YAML and warns about ignored root keys', () => {
    const imported = importLoggingConfig('yaml', `
server:
  port: 3000
plugins:
  metrics:
    enabled: true
  logging:
    enabled: true
    priority: 90
    config:
      preset: service
      outputs:
        http:
          - id: elastic-main
            profile: elastic
            url: https://elastic.example.com/_bulk
`);

    expect(imported.config).toMatchObject({
      preset: 'service',
      outputs: {
        http: [
          {
            id: 'elastic-main',
            profile: 'elastic',
          },
        ],
      },
    });
    expect(imported.warnings).toEqual(expect.arrayContaining([
      expect.stringContaining('Imported only plugins.logging.config'),
      expect.stringContaining('Ignored root keys: server'),
      expect.stringContaining('Ignored sibling plugins: metrics'),
    ]));
  });
});
