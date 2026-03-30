import { describe, expectTypeOf, it } from 'vitest';
import type { operations } from '../../../src/generated/admin-api.js';
import type {
  MetricsAlertsResponse,
  RuleCreateResponse,
} from '../../../src/ui/react-app/src/types/api.js';

describe('react admin API type aliases', () => {
  it('tracks generated OpenAPI operation IDs and response codes', () => {
    expectTypeOf<MetricsAlertsResponse>()
      .toEqualTypeOf<operations['getMetricAlerts']['responses']['200']['content']['application/json']>();
    expectTypeOf<RuleCreateResponse>()
      .toEqualTypeOf<operations['createRule']['responses']['201']['content']['application/json']>();
  });
});
