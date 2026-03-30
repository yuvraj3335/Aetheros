import { describe, expect, it } from 'vitest';
import {
  buildRuleTemplateRuntimeOutputs,
  validateRuleDeliveryIntent,
} from '../../../../src/plugins/logging/rule-delivery-intent.js';

describe('rule delivery intent', () => {
  it('accepts audit targets that inherit base-channel destinations', () => {
    const errors = validateRuleDeliveryIntent(
      {
        delivery: {
          outputs: [
            {
              channel: 'audit',
              transport: 'http',
              destinationId: 'shared-http',
            },
          ],
        },
      },
      {
        outputs: {
          http: [
            {
              id: 'shared-http',
              url: 'https://logs.example.com/intake',
            },
          ],
        },
        audit: {
          enabled: true,
        },
      },
    );

    expect(errors).toEqual([]);
  });

  it('skips invalid standalone sink templates when building rule runtime outputs', () => {
    const outputs = buildRuleTemplateRuntimeOutputs(
      {
        templates: {
          outputs: {
            sinks: {
              brokenBufferedHttp: {
                type: 'buffered-http',
                config: {},
              },
            },
          },
        },
      },
      'default',
    );

    expect(outputs.sinks).toBeUndefined();
  });
});
