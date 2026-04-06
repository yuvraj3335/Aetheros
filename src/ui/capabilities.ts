export interface CapabilityHelpContent {
  whyItMatters: string;
  example: string;
}

export interface CapabilityItem {
  id: string;
  name: string;
  summary: string;
  details: string[];
  configHint?: string;
  help?: CapabilityHelpContent;
}

export interface CapabilityCategory {
  id: string;
  name: string;
  description: string;
  capabilities: CapabilityItem[];
}

export interface CapabilityCatalog {
  product: { name: string; tagline: string; description: string };
  categories: CapabilityCategory[];
}

export function getCapabilityCatalog(): CapabilityCatalog {
  return {
    product: {
      name: 'Aetheros',
      tagline: 'Drop-in observability sidecar',
      description:
        'Point Aetheros at any HTTP service and get structured, production-grade logging in under five minutes — ' +
        'without touching your application code. Configure visually, preview before shipping, deliver everywhere.',
    },
    categories: [
      {
        id: 'guided-workflows',
        name: 'Guided Workflows',
        description: 'Operator-first onboarding flows for setup, recipes, and config migration without YAML-first work.',
        capabilities: [
          {
            id: 'guided-setup',
            name: 'Guided Setup',
            summary: 'Walk through Aetheros’s main logging decisions with a staged setup wizard, live preview, preflight checks, and one-click apply.',
            details: [
              'Preset-aware setup for service, dev, high-volume, and compliance starting points',
              'Step-by-step flow for local outputs, remote destinations, delivery, privacy, audit, and review',
              'Welcome-path prefills for Datadog, Elastic, Loki, OTLP, and local-only onboarding',
              'Preview and export before apply so operators can inspect the exact config change',
            ],
            configHint: 'GET /ui/setup',
            help: {
              whyItMatters:
                'Guided setup keeps the five-minute promise by turning the core logging decisions into a short, validated workflow instead of a blank config editor.',
              example:
                'Example: start from the Datadog welcome path, review the prefilled intake URL and API-key env var, run preflight, then apply the config.',
            },
          },
          {
            id: 'config-recipes',
            name: 'Config Recipes',
            summary: 'Start from validated scenario bundles for common Aetheros setups instead of building a config from scratch.',
            details: [
              'Built-in recipes for local development, Datadog, Elastic, Loki, OTLP Collector, compliance audit, and high-volume production',
              'Preview, customize, export, and apply each recipe through the Recipes page',
              'Recipe apply still uses the same config-history and validation path as manual edits',
            ],
            configHint: 'GET /ui/recipes',
            help: {
              whyItMatters:
                'Recipes are the fastest way to reach a working baseline when you know the outcome you want but do not want to assemble every field yourself.',
              example:
                'Example: preview the High-Volume Production recipe, tweak the endpoint, and apply it as the starting point for a busy service.',
            },
          },
          {
            id: 'config-interop',
            name: 'Config Import / Export',
            summary: 'Import OTel Collector, Fluent Bit, YAML, or JSON config into a Aetheros draft and export the current config in reusable formats.',
            details: [
              'Best-effort translation for OTel Collector exporters and Fluent Bit outputs',
              'Warnings highlight fields Aetheros could not translate directly',
              'Export the current logging config as OTel-compatible YAML or native Aetheros YAML / JSON',
              'Load translated drafts straight into the Configuration editor for review and apply',
            ],
            configHint: 'GET /ui/configuration',
            help: {
              whyItMatters:
                'Interop lowers migration risk and lock-in anxiety by letting teams bring familiar collector configs into Aetheros and take them back out in standard formats.',
              example:
                'Example: drop a Fluent Bit output block into Import / Export, review the translated HTTP destination, then load it into the editor.',
            },
          },
        ],
      },
      {
        id: 'logging',
        name: 'HTTP Logging',
        description: 'Automatic structured logging for every request, response, and error flowing through the proxy.',
        capabilities: [
          {
            id: 'canonical-events',
            name: 'Canonical Events',
            summary: 'Structured http.request, http.response, and http.error events with trace correlation, timing, and metadata.',
            details: [
              'Events include request ID, correlation ID, and distributed trace IDs',
              'Automatic duration and timing measurements',
              'Configurable body and header capture',
              'Service name, version, and environment metadata',
            ],
            configHint: 'plugins.logging.config',
            help: {
              whyItMatters:
                'Canonical events keep every downstream destination aligned around the same request, response, and error facts instead of vendor-specific payloads.',
              example:
                'Example: an `http.response` event can show `POST /checkout`, `statusCode 500`, duration, trace IDs, and the shaped request metadata.',
            },
          },
          {
            id: 'schema-profiles',
            name: 'Schema Profiles',
            summary: 'Shape log events into aetheros, ECS, or OTel-flat schemas to match your observability stack.',
            details: [
              'aetheros: native structured format',
              'ecs: Elastic Common Schema',
              'otel-flat: OpenTelemetry-compatible flat key structure',
            ],
            configHint: 'plugins.logging.config.schemaProfile',
            help: {
              whyItMatters:
                'Schema profiles let you meet downstream expectations without hand-building processor chains for every destination.',
              example:
                'Example: choose `ecs` before shipping to Elastic so field names already line up with common Kibana dashboards.',
            },
          },
          {
            id: 'log-levels',
            name: 'Log Levels',
            summary: 'Control logging verbosity with standard levels and per-request rule overrides.',
            details: [
              'Global level configuration (debug, info, warn, error)',
              'Per-route level overrides through rules',
              'Level-based routing to specific destinations',
            ],
            configHint: 'plugins.logging.config.level',
            help: {
              whyItMatters:
                'Level controls are the fastest way to cut noisy logs while still surfacing warnings and errors in the right places.',
              example:
                'Example: keep the default channel at `info`, then add a rule that raises `/checkout` traffic to `warn` during an incident.',
            },
          },
          {
            id: 'sampling',
            name: 'Deterministic Sampling',
            summary: 'Control what percentage of responses get logged with three-tier deterministic sampling.',
            details: [
              'Success rate: sample successful (2xx/3xx) responses (0.0–1.0)',
              'Error rate: sample error (4xx/5xx) responses independently',
              'Slow request rate: sample responses exceeding a duration threshold',
              'Deterministic: same request ID always produces the same decision',
              'Preset-aware: dev/service (all 1.0), high-volume (success 0.1, errors 1.0)',
              'Per-channel counters: total, sampled, dropped by tier',
              'Prometheus metrics: aetheros_sampling_* for alerting and dashboards',
            ],
            configHint: 'plugins.logging.config.sampling',
            help: {
              whyItMatters:
                'Sampling keeps cost and volume under control without turning logging into a black box because Aetheros still exposes the policy and counters.',
              example:
                'Example: set success sampling to `0.1` for high-volume traffic while keeping errors at `1.0` so every failure still lands in your logs.',
            },
          },
        ],
      },
      {
        id: 'local-outputs',
        name: 'Local Outputs',
        description: 'Write logs to stdout and rotating local files without any remote configuration.',
        capabilities: [
          {
            id: 'stdout',
            name: 'Stdout Logging',
            summary: 'Emit structured JSON or human-readable pretty-printed logs to standard output.',
            details: [
              'JSON format for machine consumption',
              'Pretty format for development and debugging',
              'Configurable per-preset (service, dev)',
            ],
            configHint: 'plugins.logging.config.outputs.stdout',
            help: {
              whyItMatters:
                'A local stdout stream gives you the fastest possible feedback loop while you verify that Aetheros is capturing and shaping events correctly.',
              example:
                'Example: enable pretty stdout in development so every request shows up in the terminal before you send anything to Datadog or Elastic.',
            },
          },
          {
            id: 'file-outputs',
            name: 'Rolling File Outputs',
            summary: 'Write logs to automatically-rotated local files with configurable retention.',
            details: [
              'Daily or size-based rotation',
              'Configurable maximum file count',
              'Separate general and error-only log files',
            ],
            configHint: 'plugins.logging.config.outputs.file',
            help: {
              whyItMatters:
                'File outputs give operators a local safety net for debugging or compliance when remote delivery is not the only retention path.',
              example:
                'Example: write audit logs to `./logs/audit.log` with daily rotation and 14 retained files for short-term local review.',
            },
          },
        ],
      },
      {
        id: 'remote-delivery',
        name: 'Remote Delivery',
        description:
          'Ship logs to any HTTP endpoint, OpenTelemetry collector, or custom sink with batching, retry, and fail-open semantics.',
        capabilities: [
          {
            id: 'destination-workflows',
            name: 'Destination Workflows',
            summary: 'Add HTTP, OTLP, or sink destinations through the Setup and Outputs pages with guided forms, previews, and server-side validation.',
            details: [
              'Guided forms for HTTP, OTLP, and sink-backed delivery',
              'Template-aware destination authoring with preview-before-apply flows',
              'Secret-safe auth entry plus routing controls from the operator UI',
            ],
            configHint: 'GET /ui/outputs',
            help: {
              whyItMatters:
                'Destination workflows keep auth, routing, partner profiles, and validation on the safe path so operators do not need to hand-author every remote output.',
              example:
                'Example: add an OTLP collector destination with `https://collector.internal:4318/v1/logs`, gzip compression, and resource attributes in the Outputs page.',
            },
          },
          {
            id: 'http-destinations',
            name: 'HTTP Destinations',
            summary: 'Deliver log batches to any HTTP endpoint with configurable format, compression, and partner profiles.',
            details: [
              'JSON or NDJSON batch formats',
              'Optional gzip compression',
              'Partner-specific payload shaping',
              'Guided partner onboarding for Datadog, Splunk HEC, Elastic, and Loki',
              'Automatic retry with exponential backoff',
            ],
            configHint: 'plugins.logging.config.outputs.http',
            help: {
              whyItMatters:
                'HTTP destinations are the most flexible way to ship logs into managed observability platforms and custom collectors from the same delivery plane.',
              example:
                'Example: send ECS-shaped logs to `https://logs.example.com/v1/input` with gzip compression and the Elastic partner profile.',
            },
          },
          {
            id: 'otlp-destinations',
            name: 'OTLP Destinations',
            summary: 'Send logs to OpenTelemetry collectors using OTLP/HTTP JSON with configurable resource and scope metadata.',
            details: [
              'OTLP/HTTP JSON delivery with optional gzip compression',
              'Configurable resource attributes and scope',
              'Standard OTLP log record semantics',
              'Guided setup, partner onboarding, and Outputs-page workflows in the operator UI',
            ],
            configHint: 'plugins.logging.config.outputs.otlp',
            help: {
              whyItMatters:
                'OTLP keeps Aetheros aligned with standard collector workflows when teams already centralize telemetry in OpenTelemetry tooling.',
              example:
                'Example: point Aetheros at `https://otel-collector.internal:4318/v1/logs`, add `service.name` and `deployment.environment`, and ship directly to your collector.',
            },
          },
          {
            id: 'buffered-sinks',
            name: 'Buffered Sinks',
            summary: 'Custom sink destinations with built-in buffering, batching, and delivery management.',
            details: [
              'Built-in buffered-http sink type',
              'Partner profile support (Datadog, Splunk HEC, Elastic, Loki)',
              'Guided buffered-http onboarding plus Outputs-page and Reusable Config workflows for sink templates and defaults',
              'Custom sink registration for specialized backends',
            ],
            configHint: 'plugins.logging.config.outputs.sinks',
            help: {
              whyItMatters:
                'Sink workflows let Aetheros keep the same queueing, spillover, and control model even when delivery needs a custom transport shape.',
              example:
                'Example: add a `buffered-http` sink for a partner endpoint that needs retry and spillover semantics but does not fit a plain HTTP output.',
            },
          },
          {
            id: 'delivery-config',
            name: 'Delivery Configuration',
            summary: 'Tune batching, queue depth, retry strategy, and overflow behavior across all remote outputs.',
            details: [
              'Batch size and flush interval',
              'Queue capacity and overflow handling',
              'Retry with exponential backoff and jitter',
              'Fail-open: request handling is never blocked by delivery',
            ],
            configHint: 'plugins.logging.config.delivery',
            help: {
              whyItMatters:
                'Delivery settings control how Aetheros behaves under pressure, which is the difference between graceful degradation and silent loss during downstream outages.',
              example:
                'Example: raise `queue.maxItems`, switch overflow to `drop-oldest`, and shorten the flush interval for a bursty API.',
            },
          },
        ],
      },
      {
        id: 'partners',
        name: 'Partner Integrations',
        description:
          'Ship logs to major observability platforms with built-in payload shaping, authentication, and field mapping.',
        capabilities: [
          {
            id: 'datadog',
            name: 'Datadog',
            summary: 'Native Datadog log ingestion with API key auth, source/tags, and automatic log correlation.',
            details: [
              'Datadog-specific JSON payload shaping',
              'Automatic dd.trace_id / dd.span_id correlation',
              'Unified service tagging (service, env, version)',
              'Source and tag configuration via profileConfig',
              'Guided Setup and Outputs onboarding path',
            ],
          },
          {
            id: 'splunk-hec',
            name: 'Splunk HEC',
            summary: 'Splunk HTTP Event Collector integration with proper event wrapping and metadata.',
            details: [
              'HEC-format event envelope with time, source, sourcetype',
              'Token-based authentication',
              'Index routing support',
              'Guided Setup and Outputs onboarding path',
            ],
          },
          {
            id: 'elastic',
            name: 'Elastic',
            summary: 'Elasticsearch bulk ingest with data stream support and ECS field mapping.',
            details: [
              'NDJSON bulk API format',
              'Data stream routing (dataset, namespace)',
              'Pipeline specification for ingest-time processing',
              'Automatic ECS schema mapping',
              'Guided Setup and Outputs onboarding path',
            ],
          },
          {
            id: 'loki',
            name: 'Grafana Loki',
            summary: 'Loki push API integration with label extraction and multi-tenant support.',
            details: [
              'Loki push API v1 format',
              'Static and dynamic label configuration',
              'Tenant ID header support',
              'Label extraction from event fields',
              'Guided Setup and Outputs onboarding path',
            ],
          },
        ],
      },
      {
        id: 'routing',
        name: 'Routing',
        description: 'Fan out logs to different destinations based on channel, event type, log level, and request outcome.',
        capabilities: [
          {
            id: 'channel-routing',
            name: 'Channel Routing',
            summary: 'Route logs by channel: default HTTP traffic or dedicated audit channel.',
            details: [
              'Default channel for standard request/response logging',
              'Audit channel for compliance and security events',
              'Each destination can filter by channel',
            ],
            help: {
              whyItMatters:
                'Channel filters keep default request logs and audit traffic from sharing the exact same retention and alerting path unless you want them to.',
              example:
                'Example: send the default channel to Datadog while keeping the audit channel on a separate compliance destination.',
            },
          },
          {
            id: 'event-routing',
            name: 'Event Type Routing',
            summary: 'Send only specific event types (request, response, error) to each destination.',
            details: [
              'http.request events for request logging',
              'http.response events for response logging',
              'http.error events for error tracking',
            ],
            help: {
              whyItMatters:
                'Event-type filters let operators keep high-volume request logs out of expensive destinations while still preserving failures and responses where they matter.',
              example:
                'Example: deliver only `http.error` events to an alerting destination while keeping `http.response` events in long-term analytics storage.',
            },
          },
          {
            id: 'level-routing',
            name: 'Level-Based Routing',
            summary: 'Route logs by severity level to different destinations for tiered alerting.',
            details: [
              'Filter by debug, info, warn, error levels',
              'Send errors to dedicated alerting destinations',
              'Keep verbose debug logs in cheaper storage',
            ],
            help: {
              whyItMatters:
                'Level-based routing is a quick way to split operational signal from bulk traffic without maintaining separate outputs per route.',
              example:
                'Example: keep `info` traffic in low-cost storage while routing `error` events to a destination watched by the on-call team.',
            },
          },
          {
            id: 'outcome-routing',
            name: 'Outcome Routing',
            summary: 'Route based on request outcome: received, success, or failure.',
            details: [
              'Track successful vs failed requests separately',
              'Route failures to high-priority destinations',
            ],
            help: {
              whyItMatters:
                'Outcome routing focuses expensive or urgent destinations on failed traffic instead of every single successful request.',
              example:
                'Example: route only failed outcomes to a pager-friendly destination while successes continue to flow to bulk retention.',
            },
          },
        ],
      },
      {
        id: 'security',
        name: 'Security & Privacy',
        description: 'Protect sensitive data in logs and secure transport to downstream destinations.',
        capabilities: [
          {
            id: 'redaction',
            name: 'Redaction',
            summary: 'Remove or replace sensitive headers, query parameters, and body fields before logging.',
            details: [
              'Header redaction by name',
              'Query parameter redaction',
              'Reusable redaction profiles with default/audit channel assignment',
              'Built-in base profiles plus explicit header/query/body override lists',
            ],
            configHint: 'plugins.logging.config.redaction',
            help: {
              whyItMatters:
                'Redaction protects sensitive fields before they ever enter the event buffer, local outputs, or remote destinations.',
              example:
                'Example: redact `authorization`, `cookie`, and `token` so credential values never leave Aetheros in clear text.',
            },
          },
          {
            id: 'masking',
            name: 'Pattern Masking',
            summary: 'Detect and mask sensitive patterns like emails, phone numbers, credit cards, and SSNs.',
            details: [
              'Built-in patterns: email, phone, creditCard, ssn',
              'Full or partial masking modes',
              'Reusable masking profiles with channel assignment',
              'Custom regex patterns with configurable replacements',
              'Field-level masking by name',
            ],
            configHint: 'plugins.logging.config.masking',
            help: {
              whyItMatters:
                'Masking helps you keep logs useful without leaking full PII values into searchable stores or support tools.',
              example:
                'Example: mask email addresses and credit-card numbers while still keeping the rest of the payload visible for debugging.',
            },
          },
          {
            id: 'privacy-preview',
            name: 'Privacy Preview',
            summary: 'Run safe before/after privacy previews against recent inspector traffic or guided sample payloads.',
            details: [
              'Uses recent inspector events or guided samples',
              'Never returns original sensitive values in admin/UI preview responses',
              'Highlights which fields were redacted or masked',
            ],
            configHint: 'GET /ui/processing',
            help: {
              whyItMatters:
                'Privacy preview gives operators confidence that a new redaction or masking policy works before it reaches live delivery.',
              example:
                'Example: run a sample checkout payload through the privacy preview and confirm `authorization` and `customerEmail` are protected.',
            },
          },
          {
            id: 'transport-tls',
            name: 'TLS / mTLS',
            summary: 'Secure outbound delivery with custom CA roots, client certificates, and server name verification.',
            details: [
              'Custom CA bundles from file, env, or inline',
              'Client certificate and key for mutual TLS',
              'Server name override for SNI',
              'Shared TLS defaults via templates',
            ],
          },
          {
            id: 'transport-auth',
            name: 'Transport Authentication',
            summary: 'Authenticate to downstream destinations with bearer tokens, basic auth, or custom headers.',
            details: [
              'Bearer token authentication',
              'Basic auth (username/password)',
              'Custom header-based credentials',
              'Environment variable-backed secrets',
            ],
            help: {
              whyItMatters:
                'Transport auth settings keep credentials out of the UI while still letting operators wire destination access safely through env-backed references.',
              example:
                'Example: configure header auth with `DD_API_KEY` or bearer auth with `OTLP_TOKEN` instead of pasting secrets directly into the config.',
            },
          },
        ],
      },
      {
        id: 'enrichment',
        name: 'Enrichment & Processing',
        description: 'Add metadata, extract fields, and transform events before delivery with reusable profiles and templates.',
        capabilities: [
          {
            id: 'enrichment-profiles',
            name: 'Enrichment Profiles',
            summary: 'Define reusable metadata sets (team, environment, deployment) and apply them across policies with guided UI workflows.',
            details: [
              'Named profiles with static fields and processor chains',
              'Composable: apply multiple profiles in order',
              'Guided create, edit, and delete from the Processing page',
              'Channel assignment controls for default and audit policies',
              'Usage visibility showing which channels reference each profile',
            ],
            configHint: 'plugins.logging.config.templates.enrichmentProfiles',
            help: {
              whyItMatters:
                'Enrichment profiles keep team, environment, and service metadata consistent across outputs without repeating the same fields in every config block.',
              example:
                'Example: create a `payments-prod` profile that stamps `team`, `service`, and `environment` onto every default-channel event.',
            },
          },
          {
            id: 'processor-templates',
            name: 'Processor Templates',
            summary: 'Reusable processor chains managed through guided UI workflows and referenced from enrichment profiles or policies.',
            details: [
              'Named processor chains with guided create, edit, and delete',
              'Quick-add processors with type-specific forms for built-in types',
              'JSON fallback for advanced or custom processor configuration',
              'Reference visibility showing which profiles and channels use each template',
            ],
            configHint: 'plugins.logging.config.templates.processors',
            help: {
              whyItMatters:
                'Processor templates let you reuse the same extraction and field-mapping logic across multiple policies without copy-pasting JSON arrays.',
              example:
                'Example: build a processor template that extracts `x-request-id`, normalizes path fields, and adds Datadog correlation in one reusable chain.',
            },
          },
          {
            id: 'built-in-processors',
            name: 'Built-in Processors',
            summary: 'Header, query, request, and state enrichment plus field mapping and Datadog log correlation with guided configuration.',
            details: [
              'header-enricher: extract request/response headers with mapping and redaction controls',
              'query-enricher: extract URL query parameters with mapping and redaction controls',
              'request-enricher: extract request path, method, IDs, and client metadata',
              'state-enricher: extract from PlugContext state with dot-notation paths',
              'field-map: rename and transform fields with trim, case, number, and boolean transforms',
              'datadog-log-correlation: inject DD trace context with toggles for OTel, Datadog, and unified service tags',
              'Quick-add forms on the Processing page for each built-in type',
            ],
          },
        ],
      },
      {
        id: 'audit',
        name: 'Audit Channel',
        description: 'A dedicated logging channel for compliance, security, and sensitive-operation tracking.',
        capabilities: [
          {
            id: 'audit-channel',
            name: 'Audit Logging',
            summary: 'Run a separate audit channel with its own outputs, capture policy, redaction, and processors.',
            details: [
              'Independent output configuration',
              'Separate capture policy (headers, body, errors)',
              'Independent redaction and masking rules',
              'Dedicated processor chain and enrichment',
              'Audit-specific schema profile',
            ],
            configHint: 'plugins.logging.config.audit',
            help: {
              whyItMatters:
                'The audit channel lets you preserve high-signal security or compliance events without forcing the same posture onto every request log.',
              example:
                'Example: enable the audit channel for sensitive admin routes, capture only error details, and ship it to a dedicated retention destination.',
            },
          },
        ],
      },
      {
        id: 'durability',
        name: 'Durability & Recovery',
        description: 'Survive downstream outages with disk-backed spillover, replay, and bounded fail-open semantics.',
        capabilities: [
          {
            id: 'spillover',
            name: 'Disk-Backed Spillover',
            summary: 'Persist queued events to disk when destinations are degraded or queues are full.',
            details: [
              'Automatic spill when queue pressure exceeds threshold',
              'Bounded disk usage (max items and bytes)',
              'Per-destination spillover state tracking',
            ],
            configHint: 'plugins.logging.config.delivery.spillover',
            help: {
              whyItMatters:
                'Spillover gives Aetheros a durable buffer when downstream systems stall, which keeps request handling fail-open without losing every queued event immediately.',
              example:
                'Example: enable spillover on the default channel with a bounded disk path so backlog can survive a temporary collector outage.',
            },
          },
          {
            id: 'replay-purge',
            name: 'Replay & Purge',
            summary: 'Replay spilled events when destinations recover, or purge them if no longer needed.',
            details: [
              'Replay: re-enqueue spilled events for delivery',
              'Purge: discard spilled events and reclaim disk with explicit confirmation',
              'Both available as targeted runtime control actions',
            ],
          },
          {
            id: 'spillover-ops-center',
            name: 'Spillover Ops Center',
            summary: 'Inspect backlog age, retention posture, recovery progress, and per-destination spill provenance in a dedicated workflow.',
            details: [
              'Oldest/newest spill age and remaining capacity per destination',
              'Recovered-on-startup, replay, purge, and rejection counters',
              'Dedicated operator workflow with targeted replay and guarded purge',
            ],
          },
          {
            id: 'runtime-controls',
            name: 'Runtime Controls',
            summary: 'Pause, resume, flush, replay, purge, and test individual destinations at runtime.',
            details: [
              'pause: stop delivery to a destination',
              'resume: restart delivery after pause',
              'flush: force immediate queue drain',
              'replay: re-deliver spilled events',
              'purge: discard spilled events',
              'test: send a test payload to verify connectivity',
            ],
          },
        ],
      },
      {
        id: 'operations',
        name: 'Operations & Visibility',
        description: 'Monitor delivery health, queue pressure, and destination state through the admin API, CLI, and this UI.',
        capabilities: [
          {
            id: 'delivery-health',
            name: 'Delivery Health',
            summary:
              'Per-destination health status (healthy, retrying, degraded, paused) with pressure indicators.',
            details: [
              'Overall, per-channel, and per-destination health',
              'Pressure levels: idle, nominal, elevated, saturated',
              'Queue utilization and byte tracking',
              'Consecutive failure and last error tracking',
            ],
          },
          {
            id: 'delivery-threshold-policies',
            name: 'Threshold Policies & Alert Guidance',
            summary:
              'Configure warning and critical posture for delivery SLO signals and surface live operator guidance when thresholds turn noisy or breach.',
            details: [
              'UI-managed threshold policies for queue depth, spillover depth, failures, drop rate, replay lag, and degraded destinations',
              'Optional audit-channel threshold override while the default policy continues to drive shared alert recommendations',
              'Metrics & Alerts shows active threshold posture, noisy transitions, and remediation guidance before pressure turns into silent loss',
              'Admin alert endpoint returns the active policy, live alerts, and PromQL starter rules aligned with the current default thresholds',
            ],
            configHint: 'plugins.logging.config.delivery.thresholds',
            help: {
              whyItMatters:
                'Thresholds turn runtime delivery state into an operator workflow so queue pressure and degraded destinations become visible before they create data loss.',
              example:
                'Example: warn when queue depth exceeds 75% and mark the channel critical when consecutive failures cross the incident threshold.',
            },
          },
          {
            id: 'runtime-state',
            name: 'Runtime State Inspection',
            summary: 'Inspect the full resolved runtime state through the admin API and operator UI.',
            details: [
              'Processor registry and active chains',
              'Sink registry and custom sink state',
              'Vendor profile registry',
              'Secret-safe config views (credentials redacted)',
            ],
          },
          {
            id: 'secret-reference-health',
            name: 'Secret Reference Health',
            summary: 'Surface credential posture for auth and TLS references across destinations, defaults, and templates without exposing secret values.',
            details: [
              'Detect missing or empty environment-variable references before delivery failures become mysterious',
              'Report unreadable or empty TLS secret files with remediation guidance',
              'Flag partial auth or mTLS credential configuration as degraded-but-nonfatal runtime posture',
              'Outputs and Reusable Config pages show operator-facing warnings for affected destinations and reusable assets',
            ],
          },
          {
            id: 'delivery-preflight',
            name: 'Delivery Readiness Preflight',
            summary: 'Run explicit readiness checks before apply so operators can catch delivery problems before production traffic depends on them.',
            details: [
              'Checks reusable defaults/templates, auth and TLS posture, spillover path writeability, and bounded destination connectivity probes',
              'Works against the live config, full JSON draft editor, preview/apply workflows, and the setup wizard review step',
              'Returns structured pass/fail guidance with remediation hints without exposing secret values',
            ],
          },
          {
            id: 'event-inspector',
            name: 'Live Event Inspector',
            summary: 'Search recent canonical events and surface troubleshooting patterns through the admin API and operator UI.',
            details: [
              'In-memory ring buffer captures post-redaction, post-shaping events',
              'Filter by channel, event type, level, method, path, status, and free-text search',
              'Aggregation summaries highlight status mix, outcomes, top paths, and latency hotspots',
              'Expand individual events to see the full shaped payload',
              'Auto-refreshing live view with pause/resume controls',
              'Buffer size configurable (10–2000 events, default 200)',
            ],
            configHint: 'plugins.logging.config.inspector',
            help: {
              whyItMatters:
                'The Event Inspector is the fastest way to confirm that Aetheros is shaping, redacting, and routing the events you expect without tailing raw logs.',
              example:
                'Example: search for `checkout timeout`, filter to `http.error`, and inspect the most recent shaped event before you adjust routing or privacy rules.',
            },
          },
          {
            id: 'payload-simulator',
            name: 'Payload Simulator',
            summary: 'Replay recent events or guided samples through processing, shaping, routing, and destination payload previews without real delivery.',
            details: [
              'Use a recent inspector event or a guided sample request/response/error payload as input',
              'Re-runs the real processor chain, schema shaping, and reusable output/template resolution',
              'Shows routing match results across configured outputs on the selected channel',
              'Preview destination-specific HTTP, OTLP, and buffered-http sink request bodies with secret-safe headers',
              'Supports an advanced config-override draft so operators can test changes before applying them',
            ],
            help: {
              whyItMatters:
                'The simulator lets operators prove that a proposed config change will shape and route events correctly before it reaches production traffic.',
              example:
                'Example: replay a recent checkout error against an OTLP template and inspect the exact request body Aetheros would send to the collector.',
            },
          },
          {
            id: 'templates-defaults',
            name: 'Templates & Defaults',
            summary: 'Reusable destination templates and shared remote defaults to reduce config duplication.',
            details: [
              'Named output templates for HTTP, OTLP, and sinks',
              'Named delivery templates for queue/batch/retry settings',
              'Shared remote defaults for HTTP, OTLP, and sink types',
              'Clear precedence: defaults -> template -> concrete output',
              'Guided Reusable Config page plus template-aware Setup and Outputs workflows for HTTP, OTLP, and sinks',
            ],
            configHint: 'plugins.logging.config.templates',
            help: {
              whyItMatters:
                'Templates and defaults keep large logging setups maintainable by centralizing the auth, delivery, and destination pieces that repeat across many outputs.',
              example:
                'Example: define a shared OTLP template once, then reference it from multiple destinations while overriding only the endpoint URL per environment.',
            },
          },
          {
            id: 'config-history',
            name: 'Config Change Control',
            summary: 'Revisioned logging-config history with redacted diffs, change summaries, and guided rollback from the operator UI.',
            details: [
              'Every successful logging config apply becomes a timestamped revision with source and optional change summary metadata',
              'History, snapshot, and diff views stay secret-safe by using the plugin public-config projection',
              'Preview rollback against the current config before reapplying an older revision',
              'Configuration page shows revision history, human-readable diffs, rollback actions, and audit-friendly summaries',
            ],
            configHint: 'plugins.logging.config',
            help: {
              whyItMatters:
                'Config history makes UI-driven changes safe by keeping every apply auditable, previewable, and reversible.',
              example:
                'Example: add a change summary before applying a new destination, then inspect the diff and roll back if the result is not what you expected.',
            },
          },
          {
            id: 'rule-overrides',
            name: 'Rule-Driven Overrides',
            summary: 'Override logging behavior per-request based on path, method, IP, or header matching with live match counters.',
            details: [
              'Match by path pattern, HTTP method, source IP, or header conditions',
              'Override capture, level, enrichment, redaction per-route',
              'Suppress logging for specific routes (e.g. health checks)',
              'Enable audit for specific request classes',
              'Guide matching traffic to specific HTTP, OTLP, or sink destinations plus reusable output templates',
              'Preview matched events and resolved output routing before saving the rule',
              'Per-rule match counters and last-match timestamps',
              'Test rules against recent inspector events before deploying',
              'Full CRUD: create, edit, toggle, delete rules from the UI',
            ],
            help: {
              whyItMatters:
                'Rules keep Aetheros adaptable at request granularity so you can quiet noisy traffic, elevate sensitive paths, and route exceptions without cloning whole configs.',
              example:
                'Example: create a rule for `POST /checkout` that raises the level to `warn` and directs failures to a dedicated incident destination.',
            },
          },
        ],
      },
    ],
  };
}
