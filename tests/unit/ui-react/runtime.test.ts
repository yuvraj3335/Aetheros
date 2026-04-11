import { describe, expect, it } from 'vitest';
import type { LoggingConfig } from '../../../src/shared/api-types.js';
import {
  buildSimulationTargetOptions,
  parseSimulationTargetValue,
} from '../../../src/ui/react-app/src/lib/runtime.js';

const LOGGING_CONFIG: LoggingConfig = {
  outputs: {
    http: [
      {
        id: 'primary-http',
        profile: 'datadog',
      },
    ],
    otlp: [
      {
        id: 'primary-otlp',
      },
    ],
    sinks: [
      {
        id: 'buffered-destination',
        type: 'buffered-http',
      },
    ],
  },
  templates: {
    outputs: {
      http: {
        datadog: {
          profile: 'datadog',
        },
      },
      otlp: {
        collector: {
          protocol: 'http/json',
        },
      },
      sinks: {
        durable: {
          type: 'buffered-http',
        },
      },
    },
  },
};

describe('runtime simulator helpers', () => {
  it('builds simulation target options for each configured output transport and template type', () => {
    expect(buildSimulationTargetOptions(LOGGING_CONFIG)).toEqual([
      { value: '', label: 'Routing summary only' },
      { value: 'output|http|primary-http', label: 'HTTP output: primary-http (datadog)' },
      { value: 'output|otlp|primary-otlp', label: 'OTLP output: primary-otlp' },
      { value: 'output|sink|buffered-destination', label: 'Sink output: buffered-destination (buffered-http)' },
      { value: 'template|http|datadog', label: 'HTTP template: datadog' },
      { value: 'template|otlp|collector', label: 'OTLP template: collector' },
      { value: 'template|sink|durable|buffered-http', label: 'Sink template: durable (buffered-http)' },
    ]);
  });

  it('parses sink template selections with the optional sink type', () => {
    expect(parseSimulationTargetValue('template|sink|durable|buffered-http')).toEqual({
      kind: 'template',
      transport: 'sink',
      name: 'durable',
      sinkType: 'buffered-http',
    });
    expect(parseSimulationTargetValue('output|http|primary-http')).toEqual({
      kind: 'output',
      transport: 'http',
      id: 'primary-http',
    });
  });
});
