# PlugCore

HTTP logging proxy for upstream services. PlugCore sits in front of any HTTP backend, proxies traffic through unchanged, and emits structured request, response, and error logs with local and remote delivery options.

## What It Does

- Structured `http.request`, `http.response`, and `http.error` events
- Presets for local development, services, high-volume traffic, and compliance
- Schema shaping for PlugCore JSON, ECS, and OTel-flat output
- Local stdout and rolling file outputs
- Remote HTTP and OTLP delivery
- Ordered processor pipeline for enrichment and field mapping
- Custom sink and vendor-profile registration
- Audit channel separation
- Per-route logging overrides through rules
- Runtime inspection and delivery controls through the admin API

## What It Does Not Do

- Authentication
- Rate limiting
- Response caching
- Metrics collection
- Redis-backed dynamic config

## Quick Start

```bash
npm install
npm run build
npm start
```

The default config lives at [config/default.yaml](/Users/yuvrajmuley/Documents/Plugcore/config/default.yaml).

## Minimal Config

```yaml
server:
  port: 3000

proxy:
  target: 'http://localhost:8787'

plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'

rules: []
```

## Logging Config

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
      schemaProfile: 'ecs'
      outputs:
        stdout:
          enabled: false
        http:
          - id: 'datadog-main'
            profile: 'datadog'
            datadog:
              apiKeyEnv: 'DD_API_KEY'
              source: 'plugcore'
      redaction:
        profile: 'strict'
      processors:
        - type: 'header-enricher'
          events: ['http.response', 'http.error']
          config:
            mappings:
              - from: 'x-tenant-id'
                to: 'tenant.id'
      audit:
        enabled: true
        preset: 'compliance'
        outputs:
          file:
            enabled: true
            path: './logs/audit.log'
```

## Rules

Rules only target the logging plugin.

```yaml
rules:
  - plugin: 'logging'
    match:
      path: '/health'
    config:
      capture:
        response:
          enabled: false

  - plugin: 'logging'
    match:
      path: '/orders/{*rest}'
      methods: ['POST']
    config:
      preset: 'dev'
      capture:
        request:
          enabled: true
          headers: true
```

## Admin API

The admin API runs on a separate port, `9090` by default.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Basic process health |
| GET | `/plugins` | List registered plugins |
| GET | `/plugins/logging` | Inspect logging config and runtime state |
| PUT | `/plugins/logging/config` | Update logging config in-memory |
| POST | `/plugins/logging/runtime/actions/:action` | Pause, resume, flush, or test destinations/sinks |
| GET | `/config` | Show current merged runtime config |
| PUT | `/config` | Update supported proxy settings |
| GET | `/rules` | List logging rules |
| POST | `/rules` | Add a logging rule |
| PUT | `/rules/:id` | Update a logging rule |
| DELETE | `/rules/:id` | Delete a logging rule |

Examples:

```bash
curl http://localhost:9090/plugins/logging

curl -X PUT http://localhost:9090/plugins/logging/config \
  -H 'Content-Type: application/json' \
  -d '{"preset":"dev"}'

curl -X POST http://localhost:9090/plugins/logging/runtime/actions/pause \
  -H 'Content-Type: application/json' \
  -d '{"channel":"default","transport":"http","destinationId":"datadog-main"}'

curl -X POST http://localhost:9090/rules \
  -H 'Content-Type: application/json' \
  -d '{"plugin":"logging","match":{"path":"/health"},"config":{"capture":{"response":{"enabled":false}}}}'
```

## CLI

```bash
plugcore start
plugcore status
plugcore config show
plugcore config set proxy.timeout 5000
plugcore plugins list
plugcore plugins config logging
```

## Public API

The package exports:

- proxy/runtime types from `src/core`
- config loader/schema/validator
- rule engine and matchers
- logging plugin APIs, including processor/sink/vendor-profile registration helpers

## Validation

```bash
npm run lint
npm run build
npm test
```
