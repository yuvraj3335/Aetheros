import { describe, expect, it } from 'vitest';
import { resolveOtlpOutputs } from '../../../../src/plugins/logging/otlp-delivery.js';
import {
  MAX_OTLP_ANY_VALUE_DEPTH,
  buildOtlpExportRequestFromPreparedEntries,
  estimatePreparedOtlpExportEntryBytes,
  prepareOtlpExportEntry,
  toAnyValue,
  toOtlpExportRequest,
} from '../../../../src/plugins/logging/otlp-serialization.js';
import type { CanonicalLogEvent } from '../../../../src/plugins/logging.plugin.js';

function createEvent(overrides: Partial<CanonicalLogEvent> = {}): CanonicalLogEvent {
  return {
    eventType: 'http.response',
    channel: 'http',
    outcome: 'success',
    message: 'response sent',
    level: 'info',
    timestamp: '2026-03-22T08:00:00.000Z',
    requestId: 'req-123',
    correlationId: 'corr-123',
    traceId: '0123456789abcdef0123456789abcdef',
    spanId: '0123456789abcdef',
    method: 'GET',
    path: '/orders',
    url: '/orders?page=1',
    clientIp: '127.0.0.1',
    userAgent: 'vitest',
    statusCode: 200,
    durationMs: 12.5,
    service: {
      serviceName: 'orders-api',
      serviceVersion: '1.2.3',
      environment: 'test',
      hostname: 'host-1',
    },
    ...overrides,
  };
}

describe('otlp serialization helpers', () => {
  it('estimates prepared OTLP entry bytes exactly for a single-entry export request', () => {
    const output = resolveOtlpOutputs([
      {
        url: 'http://collector:4318/v1/logs',
        resourceAttributes: {
          'service.namespace': 'platform',
        },
      },
    ])[0];
    const prepared = prepareOtlpExportEntry(output, createEvent({
      message: 'response "sent"\nwith unicode ✓',
      requestHeaders: {
        'x-quoted': '"value"',
      },
    }));
    const request = buildOtlpExportRequestFromPreparedEntries([prepared]);

    expect(estimatePreparedOtlpExportEntryBytes(prepared)).toBe(
      Buffer.byteLength(JSON.stringify(request)),
    );
  });

  it('builds the same OTLP export shape from prepared entries as the canonical serializer', () => {
    const output = resolveOtlpOutputs([
      {
        url: 'http://collector:4318/v1/logs',
        resourceAttributes: {
          'service.namespace': 'platform',
        },
      },
    ])[0];
    const events = [
      createEvent(),
      createEvent({
        requestId: 'req-456',
        correlationId: 'corr-456',
        message: 'response retried',
      }),
      createEvent({
        requestId: 'req-789',
        correlationId: 'corr-789',
        service: {
          serviceName: 'billing-api',
          serviceVersion: '2.0.0',
          environment: 'test',
          hostname: 'host-2',
        },
      }),
    ];

    const prepared = events.map((event) => prepareOtlpExportEntry(output, event));
    const preparedRequest = buildOtlpExportRequestFromPreparedEntries(prepared);
    const canonicalRequest = toOtlpExportRequest(
      output,
      events.map((event) => ({ event })),
    );

    expect(preparedRequest).toEqual(canonicalRequest);
    expect((preparedRequest as { resourceLogs: unknown[] }).resourceLogs).toHaveLength(2);
  });

  it('caps deeply nested AnyValue objects at depth 32', () => {
    let value: unknown = 'leaf';
    for (let index = 0; index <= MAX_OTLP_ANY_VALUE_DEPTH; index += 1) {
      value = { [`level${index}`]: value };
    }

    const serialized = toAnyValue(value);
    let current = serialized;

    for (let depth = 0; depth < MAX_OTLP_ANY_VALUE_DEPTH; depth += 1) {
      expect(current?.kvlistValue?.values).toHaveLength(1);
      current = current?.kvlistValue?.values[0]?.value;
    }

    expect(current).toEqual({ stringValue: '[Truncated: max depth exceeded]' });
  });
});
