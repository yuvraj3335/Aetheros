# PlugCore Data Privacy And Retention

PlugCore is a logging sidecar, so its privacy posture is defined by what it captures, what it stores, and where that storage lives. The shipped implementation stores only a small number of product-managed datasets by default:

- Recent event inspector buffer in memory
- Logging plugin config history in memory
- Optional spillover backlog on disk

Other state such as in-memory delivery queues, metrics counters, and SSE snapshots is transient process memory and is not intended as durable retention.

## Stored Data Inventory

| Surface | What PlugCore stores | Where it lives | Retention behavior | How to purge |
|---------|----------------------|----------------|--------------------|--------------|
| Event inspector buffer | Post-processor, post-redaction, post-schema canonical events plus a redacted simulation snapshot for replay-safe previews | In memory inside the logging plugin | Bounded ring buffer; default 200 events, minimum 10, maximum 2000; overwritten as new events arrive; cleared on restart | `DELETE /events`, runtime action `inspector-clear`, or restart the process |
| Config history | Logging plugin config revisions with metadata (`source`, `actor`, `changeSummary`, `baseRevisionId`, `rollbackTargetId`) | In memory inside `PluginRegistry` | Last 50 revisions per plugin are retained; oldest revisions are evicted; cleared on restart | No dedicated purge API; allow eviction by age or restart the process |
| Spillover spool | Failed or overflowed delivery payloads for HTTP outputs, OTLP outputs, and buffered-http sink destinations | Disk under `delivery.spillover.path` or the default `./data/logging-spillover` base path | Disabled unless explicitly enabled; per-destination retention is bounded by `maxItems` and `maxBytes`; optional `purgeOnStartup` clears on restart | Runtime action `purge`, manual deletion of the spillover path, or restart with `purgeOnStartup: true` |

## Privacy Characteristics Of Each Surface

### Event Inspector Buffer

- The ring buffer stores the shaped event after processors, redaction, masking, and schema-profile application.
- Query params and headers in the simulation snapshot are redacted or masked using the active privacy policy.
- If request or response body capture is enabled, body content can still appear in the stored event after privacy processing.
- The buffer is in-memory only and is not persisted to disk by PlugCore.

### Config History

- Config history stores the actual logging config revision in memory.
- Admin responses sanitize secret values before returning history, diffs, or revision bodies.
- Inline secrets still exist in process memory if you configure them inline. Prefer env or file references to avoid placing secrets directly into config history.
- Config history applies to plugin config only. Runtime updates to global proxy settings are not part of this revision log.

### Spillover Spool

- HTTP outputs and buffered-http sinks spill serialized delivery payload entries to disk.
- OTLP outputs spill canonical events to disk and rebuild OTLP export requests on replay.
- Spillover content can include captured request or response body fields if those fields were part of the event after privacy processing.
- Spillover files are per destination under sanitized path segments for channel, transport, sink, and destination IDs.

Example default path layout:

```text
./data/logging-spillover/
  default/http/datadog-shared/
  default/otlp/audit-collector/
  audit/sinks/splunk-buffered/audit-hec/
```

## Retention And Purge Procedures

### Purge Recent Events

```http
DELETE /events
```

This clears the inspector buffer immediately. Restarting PlugCore also clears it.

### Purge Config History

There is no dedicated config-history purge endpoint in the shipped implementation.

Your options are:

- let the 50-revision cap evict the oldest entries
- restart PlugCore to clear in-memory history
- avoid inline secrets so restart is not the only way to remove sensitive config material from memory

### Purge Spillover

Targeted purge example:

```json
POST /plugins/logging/runtime/actions/purge
{
  "channel": "default",
  "transport": "http",
  "destinationId": "elastic-shared",
  "confirmPurge": true
}
```

Transport-wide purge example:

```json
POST /plugins/logging/runtime/actions/purge
{
  "channel": "default",
  "transport": "http",
  "confirmPurge": true,
  "confirmAll": true
}
```

You can also delete the spillover directory on disk if PlugCore is stopped. If PlugCore is running, prefer the runtime action so counters and runtime state stay consistent.

## Secret Exposure Boundaries

- Admin config views redact inline auth and TLS secrets before returning JSON.
- Runtime state exposes secret posture and reference health, not secret values.
- UI pages consume the same redacted admin responses.
- Secret material referenced from env vars or files is still resolved into process memory when PlugCore initializes or reinitializes a destination.

## Operational Guidance

- Use privacy profiles, header redaction, query redaction, and masking before enabling body capture at scale.
- Treat spillover storage as sensitive because it may contain shaped payloads ready for external delivery.
- Restrict filesystem access to spillover paths, TLS key files, and any env injection mechanism used to provide secrets.
- If compliance requires longer retention than PlugCore's in-memory buffers provide, ship data downstream and store long-term records there rather than extending the sidecar's local retention footprint.
