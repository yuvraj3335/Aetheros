// @vitest-environment jsdom

import { describe, expect, it } from 'vitest';
import {
  buildConfigValidationLineAnnotations,
  buildJsonPointerLineMap,
} from '../../../src/ui/react-app/src/lib/config-validation-annotations.js';
import type { ConfigValidationResponse } from '../../../src/ui/react-app/src/types/api.js';

const SAMPLE_CONFIG_TEXT = JSON.stringify({
  preset: 'service',
  outputs: {
    http: [
      {
        profile: 'splunk_hec',
        url: 'https://logs.example.com/v1/input',
      },
    ],
  },
}, null, 2);

describe('config validation annotations', () => {
  it('maps nested config pointers to the matching editor lines', () => {
    const lineMap = buildJsonPointerLineMap(SAMPLE_CONFIG_TEXT);

    expect(lineMap.get('/config')).toBe(1);
    expect(lineMap.get('/config/outputs/http/0')).toBe(5);
    expect(lineMap.get('/config/outputs/http/0/profile')).toBe(6);
    expect(lineMap.get('/config/outputs/http/0/url')).toBe(7);
  });

  it('groups error diagnostics by line and falls back to the nearest parent object line', () => {
    const diagnostics = [
      {
        severity: 'error',
        code: 'unknown-profile',
        path: '/config/outputs/http/0/profile',
        location: 'HTTP output #1 profile',
        message: 'Unknown profile.',
        groupId: 'http-output-1',
        groupTitle: 'HTTP output #1',
      },
      {
        severity: 'error',
        code: 'missing-url',
        path: '/config/outputs/http/0/headers',
        location: 'HTTP output #1 headers',
        message: 'Headers are invalid.',
        groupId: 'http-output-1',
        groupTitle: 'HTTP output #1',
      },
      {
        severity: 'warning',
        code: 'compression-disabled',
        path: '/config/outputs/http/0/compression',
        location: 'HTTP output #1 compression',
        message: 'Compression is disabled.',
        groupId: 'http-output-1',
        groupTitle: 'HTTP output #1',
      },
    ] satisfies ConfigValidationResponse['diagnostics'];

    expect(buildConfigValidationLineAnnotations(SAMPLE_CONFIG_TEXT, diagnostics)).toEqual([
      {
        line: 5,
        locations: ['HTTP output #1 headers'],
        messages: ['Headers are invalid.'],
        paths: ['/config/outputs/http/0/headers'],
      },
      {
        line: 6,
        locations: ['HTTP output #1 profile'],
        messages: ['Unknown profile.'],
        paths: ['/config/outputs/http/0/profile'],
      },
    ]);
  });
});
