# Aetheros

Aetheros is a drop-in observability sidecar for HTTP services: put it in front of any backend, open the UI, and see structured request, response, and error logs in minutes without changing application code.

Aetheros is intentionally **logging-only**. It is not an API gateway, edge proxy, or platform control plane. It exists to help teams get to their first useful log fast, understand what Aetheros is doing, and keep logging delivery safe and visible in production.

## Quick Start

This quick start assumes you are running Aetheros from this repository and want a fast local demo. It uses any HTTP app on port `8080`; the first command below just gives you one if you do not already have one.

```bash
# Terminal 1: start any upstream HTTP service
python3 -m http.server 8080

# Terminal 2: install and build Aetheros
npm install && npm run build

# Terminal 2: start Aetheros in front of that service
npm start -- --target http://localhost:8080 --preset dev
```

Now:

- Open `http://localhost:3000` once to send traffic through Aetheros
- Open `http://localhost:9090/ui` to use the operator UI
- Watch the Aetheros terminal for structured request and response logs

By default, the admin API and UI bind to `127.0.0.1` so zero-config local starts stay convenient without exposing the control plane to your network.

If you already have your own app listening somewhere else, replace `http://localhost:8080` with your real upstream target.

## Docker And Env-Only Start

Build the image once, then point Aetheros at any upstream service with env vars only:

```bash
docker build -t aetheros:local .

docker run --rm \
  -p 3000:3000 \
  -p 9090:9090 \
  -e AETHEROS_TARGET=http://host.docker.internal:8080 \
  -e AETHEROS_PRESET=service \
  -e AETHEROS_SCHEMA_PROFILE=aetheros \
  -e AETHEROS_ADMIN_HOST=0.0.0.0 \
  aetheros:local
```

Aetheros-owned deployment settings use the `AETHEROS_` prefix. Partner auth secrets keep their vendor-native names so you can reuse the same secret stores you already have for Datadog, Splunk, Elastic, Loki, or OTLP collectors.

- `AETHEROS_TARGET`: upstream HTTP service URL. Required for zero-YAML startup.
- `AETHEROS_PRESET`: `dev`, `service`, `high-volume`, or `compliance`.
- `AETHEROS_SCHEMA_PROFILE`: `aetheros`, `ecs`, or `otel-flat`.
- `AETHEROS_SERVER_PORT`: proxy port inside the container. Defaults to `3000`.
- `AETHEROS_ADMIN_PORT`: admin API and UI port inside the container. Defaults to `9090`.
- `AETHEROS_ADMIN_HOST`: admin API and UI bind host. Defaults to `127.0.0.1`; set `0.0.0.0` only when you intentionally want network exposure such as Docker port publishing or a Kubernetes Service.
- `DD_API_KEY`: enables the built-in Datadog output. Override the intake URL with `AETHEROS_DATADOG_URL` or `AETHEROS_DD_URL`, or switch sites with `AETHEROS_DD_SITE`.
- `AETHEROS_SPLUNK_URL` or `SPLUNK_HEC_URL` plus `SPLUNK_HEC_TOKEN`: enables the Splunk HEC output.
- `AETHEROS_ELASTIC_URL` or `ELASTIC_URL` plus optional `ELASTIC_USERNAME` and `ELASTIC_PASSWORD`: enables the Elastic output.
- `AETHEROS_LOKI_URL` or `LOKI_URL`: enables the Loki output.
- `AETHEROS_OTLP_URL` or `OTLP_URL` plus optional `OTLP_TOKEN`: enables the OTLP/HTTP output.

Deployment templates live in [deploy/docker-compose.sidecar.yaml](deploy/docker-compose.sidecar.yaml) and [deploy/kubernetes-sidecar.yaml](deploy/kubernetes-sidecar.yaml).

## Admin Auth

Local quick-start runs can stay unauthenticated, but production-style admin access can also be protected in three ways:

- `AETHEROS_ADMIN_API_KEY` or `admin.auth.apiKeys` for API-key auth
- optional trusted client certificates on the admin port
- `admin.oidc` for browser login plus JWT Bearer verification on the admin API

The browser UI supports a tab-scoped API-key prompt today. When OIDC is configured, `/ui` redirects through the provider login flow automatically. The current logout endpoint is `GET /admin/logout`.

Current limitation:

- The backend OIDC flow exists, but the React shell still does not expose a first-class session identity/logout affordance. Operators currently need to use `GET /admin/logout` or their upstream IdP/session tooling directly.

## Fleet Hub

Aetheros also ships a lightweight fleet hub for multi-instance overview and config fanout:

```bash
npm run build
node dist/cli/index.js hub start
```

Sidecars register with the hub by setting `admin.hub.url` and, optionally, `admin.hub.heartbeatIntervalMs` in config.

Today, the hub UI is primarily for Fleet overview and Configuration-page fanout. Sidecar-only runtime workflows such as live delivery, spillover, and per-instance plugin control still belong on each sidecar's own `/ui` surface.

Current limitations:

- Keep the hub on trusted/private networks only today. The standalone hub does not yet enforce the same auth/hardening posture as the admin server.
- Sidecars currently advertise the admin listener they are bound to, so remote or containerized fleets can still register non-routable `localhost` endpoints until the explicit advertised-URL work lands.
- Hub inventory is in-memory, and live fleet probes/config fanout are synchronous best-effort operations today, so large or hung fleets can slow `/hub/instances` and related workflows.

## What You Get

- Structured `http.request`, `http.response`, and `http.error` events
- A built-in operator UI at `/ui` for setup, inspection, preview, and delivery control
- Local stdout/file output plus remote HTTP, OTLP, and sink delivery
- Per-route logging overrides with live rule stats and dry-run previews
- Safe privacy workflows with reusable redaction/masking profiles and before/after preview
- Event Inspector, Payload Simulator, and Metrics & Alerts with threshold posture, noisy-alert guidance, and config history with rollback

## What Aetheros Looks Like

**Terminal output**

```text
Aetheros is running

Proxy:    http://localhost:3000
Admin:    http://localhost:9090
UI:       http://localhost:9090/ui

Open the UI to configure logging, inspect events, and manage delivery.
```

**Operator UI**

Dashboard with live runtime posture and next-step guidance:

![Aetheros dashboard](docs/assets/aetheros-ui-dashboard.png)

Configuration workspace with the live editor, validation, history, and export surfaces:

![Aetheros configuration workspace](docs/assets/aetheros-ui-configuration.png)

**Example log event**

```json
{
  "level": 30,
  "msg": "response sent",
  "eventType": "http.response",
  "channel": "http",
  "outcome": "success",
  "method": "GET",
  "path": "/health",
  "statusCode": 200,
  "durationMs": 4.03,
  "requestId": "8eadf035-abbc-49ec-b074-278737ab1b04",
  "correlationId": "8eadf035-abbc-49ec-b074-278737ab1b04",
  "serviceName": "aetheros",
  "serviceVersion": "1.0.0",
  "environment": "test"
}
```

## Common Scenarios

All of these can be configured from the operator UI. YAML is the advanced escape hatch.

### Local Dev

Pretty logs to stdout, fast feedback, no remote delivery:

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'dev'
      outputs:
        stdout:
          enabled: true
          format: 'pretty'
```

### Datadog

Ship HTTP logs directly to Datadog with the built-in profile:

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
      outputs:
        stdout:
          enabled: false
        http:
          - id: 'datadog-main'
            profile: 'datadog'
            url: 'https://http-intake.logs.datadoghq.com/api/v2/logs'
            datadog:
              apiKeyEnv: 'DD_API_KEY'
```

### Elastic

Send shaped events to Elasticsearch with bulk API semantics:

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
      outputs:
        http:
          - id: 'elastic-main'
            profile: 'elastic'
            url: 'https://elastic.example.com/_bulk'
            profileConfig:
              dataStream:
                dataset: 'aetheros.http'
                namespace: 'production'
```

### Loki

Use a buffered sink and turn selected enriched fields into stream labels:

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
      outputs:
        sinks:
          - id: 'loki-main'
            type: 'buffered-http'
            profile: 'loki'
            config:
              url: 'https://logs.example.com/loki/api/v1/push'
              profileConfig:
                tenantId: 'platform-team'
                labels:
                  service: 'orders-api'
                labelFields:
                  tenant.id: 'tenant'
```

### OTLP Collector

Forward logs to an OTLP/HTTP collector with env-backed auth:

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
      outputs:
        otlp:
          - id: 'otel-main'
            url: 'https://otel-collector.internal:4318/v1/logs'
            protocol: 'http/json'
            auth:
              type: 'bearer'
              tokenEnv: 'OTLP_TOKEN'
            resourceAttributes:
              service.name: 'orders-api'
              deployment.environment: 'production'
```

## Why Teams Use Aetheros

- **Five-minute value**: you can stand it up in front of an existing HTTP app and start seeing logs immediately
- **UI-first operations**: important logging workflows are visible in the product, not hidden behind YAML alone
- **Preview-before-ship**: inspect recent events, simulate payloads, preview privacy changes, and dry-run rules
- **Fail-open delivery**: Aetheros keeps requests moving even when remote destinations degrade
- **Safe production posture**: secret-safe config views, reusable TLS/auth defaults, spillover ops, threshold policies, metrics, and rollback

## Not What Aetheros Is For

- API authentication and authorization
- Rate limiting or caching
- Load balancing or gateway traffic management
- Generic platform orchestration
- Non-logging telemetry products

## Reference

### Minimal Config

The default config lives at [`config/default.yaml`](config/default.yaml).

```yaml
server:
  port: 3000
  maxRequestBodyBytes: 1048576
  # maxRules: 500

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

### Detailed Logging Config Example

```yaml
plugins:
  logging:
    enabled: true
    priority: 90
    config:
      preset: 'service'
      schemaProfile: 'ecs'
      sampling:
        successRate: 0.1
        errorRate: 1.0
        slowRequests:
          thresholdMs: 3000
          rate: 1.0
      delivery:
        thresholds:
          queueDepthPct:
            warning: 60
            critical: 85
          spilloverDepthPct:
            warning: 5
            critical: 20
          consecutiveFailures:
            warning: 3
            critical: 6
          dropRatePct:
            warning: 1
            critical: 5
            minEvents: 200
          replayLagMs:
            warning: 300000
            critical: 1800000
          degradedDestinations:
            warning: 1
            critical: 2
      remoteDefaults:
        http:
          timeoutMs: 4000
          compression: 'gzip'
          tls:
            caFile: './certs/org-root-ca.pem'
        otlp:
          timeoutMs: 5000
          tls:
            caEnv: 'OTLP_CA_PEM'
        sinks:
          buffered-http:
            profile: 'splunk-hec'
      templates:
        delivery:
          buffered:
            batch:
              maxItems: 100
              flushIntervalMs: 1000
            spillover:
              enabled: true
              path: './data/logging-spillover'
              maxItems: 100000
              maxBytes: 500000000
        enrichmentProfiles:
          serviceShared:
            staticFields:
              team: 'platform'
              deployment.tier: 'edge'
            processors:
              - template: 'sharedContext'
        processors:
          sharedContext:
            - type: 'query-enricher'
              config:
                mappings:
                  - from: 'tenant'
                    to: 'tenant.id'
                    transforms: ['trim', 'lowercase']
            - type: 'request-enricher'
              config:
                mappings:
                  - from: 'path'
                    to: 'route.path'
        outputs:
          http:
            datadogShared:
              profile: 'datadog'
              url: 'https://http-intake.logs.datadoghq.com/api/v2/logs'
              datadog:
                apiKeyEnv: 'DD_API_KEY'
              profileConfig:
                source: 'aetheros'
                tags: ['team:platform', 'env:production']
            elasticShared:
              profile: 'elastic'
              url: 'https://elastic.example.com/_bulk'
              profileConfig:
                dataStream:
                  dataset: 'aetheros.http'
                  namespace: 'production'
                pipeline: 'aetheros-http'
            auditShared:
              url: 'https://logs.example.com/audit'
              tls:
                serverName: 'audit-logs.internal'
          otlp:
            auditCollector:
              url: 'https://otel-collector.internal:4318/v1/logs'
              auth:
                type: 'bearer'
                tokenEnv: 'OTLP_TOKEN'
              tls:
                serverName: 'otel-collector.internal'
          sinks:
            splunkBuffered:
              type: 'buffered-http'
              config:
                url: 'https://logs.example.com/services/collector/event'
                auth:
                  type: 'header'
                  header: 'authorization'
                  scheme: 'Splunk'
                  valueEnv: 'SPLUNK_HEC_TOKEN'
                profileConfig:
                  sourcetype: 'aetheros:json'
                  index: 'gateway'
                  fields:
                    team: 'platform'
                tls:
                  certFile: './certs/logging-client.pem'
                  keyFile: './certs/logging-client-key.pem'
                  serverName: 'splunk.internal'
      outputs:
        stdout:
          enabled: false
        http:
          - id: 'datadog-main'
            template: 'datadogShared'
            routing:
              channels: ['http']
              events: ['http.response']
              outcomes: ['success']
          - id: 'elastic-main'
            template: 'elasticShared'
            routing:
              channels: ['http']
              events: ['http.response', 'http.error']
          - id: 'audit-http'
            template: 'auditShared'
            routing:
              channels: ['audit']
              events: ['http.response', 'http.error']
        otlp:
          - id: 'audit-collector'
            template: 'auditCollector'
            routing:
              channels: ['audit']
        sinks:
          - id: 'splunk-main'
            template: 'splunkBuffered'
            routing:
              events: ['http.error']
      delivery:
        template: 'buffered'
      enrichment:
        profiles: ['serviceShared']
        staticFields:
          region: 'us-east-1'
      redaction:
        profile: 'strict'
      processors:
        - type: 'field-map'
          events: ['http.response', 'http.error']
          config:
            mappings:
              - from: 'statusCode'
                to: 'http.status.code'
                default: 200
      audit:
        enabled: true
        preset: 'compliance'
```

### Reusable Defaults, Templates, Privacy, And Routing

Aetheros resolves reusable remote config in this order:

`remoteDefaults -> template -> concrete output`

That applies to:

- `outputs.http[*]`
- `outputs.otlp[*]`
- `outputs.sinks[*]`
- `delivery`

Aetheros also supports reusable privacy building blocks:

```yaml
templates:
  redactionProfiles:
    serviceSafe:
      baseProfile: 'strict'
      headers: ['authorization', 'x-api-key']
      bodyFields: ['password', 'token']
  maskingProfiles:
    piiDefault:
      enabled: true
      builtinPatterns:
        - 'email'
        - name: 'creditCard'
          mode: 'partial'
      maskFields: ['customerEmail', 'customerPhone']

redaction:
  template: 'serviceSafe'
  masking:
    template: 'piiDefault'
```

Rules only target the logging plugin and can override logging behavior or route matching traffic differently:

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

Use `routing` on HTTP, OTLP, or sink outputs to fan out a single logging policy:

```yaml
routing:
  channels: ['http', 'audit']
  events: ['http.response', 'http.error']
  levels: ['warn', 'error']
  outcomes: ['success', 'failure']
```

### Operator UI

Aetheros ships a built-in operator UI at `http://localhost:9090/ui` with:

- **Dashboard** for health and channel summary
- **Setup** for guided onboarding, partner-specific destination wizards, and config creation
- **Event Inspector** for recent canonical events and search
- **Payload Simulator** for routing and payload preview without real delivery
- **Outputs** and **Delivery & Controls** for destination health, partner-aware add-destination flows, and runtime actions
- **Spillover Ops** for backlog age, retention posture, recovery progress, and guarded replay/purge actions
- **Processing** for enrichment, processor, privacy, and preview workflows
- **Reusable Config** for shared defaults and templates
- **Configuration** for live config view/edit, preflight readiness checks, rules, history, diff, and rollback
- **Metrics & Alerts** for delivery telemetry, threshold posture, noisy-threshold guidance, and alert previews

Runtime data refreshes automatically. Config changes are validated server-side before apply.

### Admin API

The admin API runs on a separate port, `9090` by default.

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Basic process health |
| GET | `/ui` | Operator UI (HTML) |
| GET | `/capabilities` | Feature discovery catalog (JSON) |
| GET | `/plugins` | List registered plugins |
| GET | `/plugins/logging` | Inspect logging config plus runtime state, including spillover operations summaries |
| POST | `/plugins/logging/preflight` | Run bounded readiness checks for reusable config, credentials, spillover, and remote connectivity |
| PUT | `/plugins/logging/config` | Update logging config in-memory |
| GET | `/plugins/logging/config/history` | List config revisions with redacted summaries and diff metadata |
| GET | `/plugins/logging/config/history/:revisionId` | Inspect one redacted config revision snapshot |
| GET | `/plugins/logging/config/history/diff?from=:revisionId&to=:revisionId` | Compare two revisions with a redacted diff |
| POST | `/plugins/logging/config/history/apply` | Apply a config revision with optional actor/change summary metadata |
| POST | `/plugins/logging/config/history/:revisionId/rollback` | Reapply an older revision as a new live revision |
| POST | `/plugins/logging/runtime/actions/:action` | Pause, resume, flush, replay, purge (explicit confirm required), or test destinations/sinks |
| GET | `/events/recent` | Recent canonical events |
| GET | `/events/aggregate` | Aggregation summaries for recent canonical events |
| POST | `/events/simulate` | Preview canonical shaping, routing, and destination payloads |
| POST | `/events/privacy-preview` | Preview safe before/after privacy protection |
| DELETE | `/events` | Clear the event inspector buffer |
| GET | `/metrics` | Delivery telemetry in Prometheus text format |
| GET | `/metrics/json` | Delivery telemetry in structured JSON |
| GET | `/metrics/transitions` | Recent health state transitions |
| GET | `/metrics/alerts` | Active threshold posture, noisy/breached guidance, and alert rule recommendations |
| GET | `/config` | Show current merged runtime config |
| PUT | `/config` | Update supported proxy settings |
| GET | `/rules` | List logging rules with match stats and delivery summaries |
| POST | `/rules` | Add a logging rule |
| PUT | `/rules/:id` | Update a logging rule |
| DELETE | `/rules/:id` | Delete a logging rule |
| POST | `/rules/test` | Dry-run a rule match against recent inspector events |

Rule `totalMatches` and `lastMatchAt` counters are best-effort live stats. They may be slightly approximate around concurrent traffic, hook timeouts, or rule-engine swaps.

Examples:

```bash
curl http://localhost:9090/plugins/logging
curl http://localhost:9090/plugins/logging | jq '.runtime.deliveryHealth'

curl -X PUT http://localhost:9090/plugins/logging/config \
  -H 'Content-Type: application/json' \
  -d '{"preset":"dev"}'

curl http://localhost:9090/plugins/logging/config/history | jq

curl -X POST http://localhost:9090/plugins/logging/runtime/actions/pause \
  -H 'Content-Type: application/json' \
  -d '{"channel":"default","transport":"http","destinationId":"datadog-main"}'

curl 'http://localhost:9090/events/recent?channel=http&eventType=http.error&search=timeout&limit=10'

curl -X POST http://localhost:9090/rules/test \
  -H 'Content-Type: application/json' \
  -d '{"match":{"path":"/api/**"}}'
```

### Metrics, CLI, And Validation

Metrics endpoints:

```bash
curl http://localhost:9090/metrics
curl http://localhost:9090/metrics/json
curl http://localhost:9090/metrics/transitions
curl http://localhost:9090/metrics/alerts
```

`/metrics/alerts` returns the active delivery-threshold policy, current warning/critical alerts, noisy-threshold guidance, and starter PromQL suggestions aligned with the default-channel policy.

CLI:

```bash
aetheros start
aetheros status
aetheros config show
aetheros config set proxy.timeout 5000
aetheros plugins list
aetheros plugins config logging
aetheros plugins runtime logging
aetheros plugins action logging pause --channel default --transport http --destination datadog-main
aetheros plugins action logging replay --channel default --transport http --destination datadog-main
aetheros plugins metrics
aetheros plugins metrics --json
aetheros plugins metrics --prometheus
aetheros plugins metrics --alerts
```

For a config-free quick start, `aetheros start --target http://localhost:8080 --preset dev` seeds the logging plugin with the chosen preset before startup.

Validation:

```bash
npm run lint
npm run build
npm test
```

Supply-chain posture:

```bash
npm run audit:report
npm run sbom:generate
```

Vulnerability disclosure and the dependency update policy live in [`SECURITY.md`](SECURITY.md).

Browser E2E:

```bash
npm run test:e2e:install
npm run test:e2e
```

The Playwright harness boots the real `AetherosServer` + `AdminServer` stack in-process, serves the built React UI from `/ui`, and covers first-run dashboard guidance, guided setup apply, config-history rollback, and SSE-driven live updates against the actual proxy/admin/runtime path.
