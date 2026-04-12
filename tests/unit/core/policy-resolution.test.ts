import { describe, expect, it } from 'vitest';
import type { PlugContext } from '../../../src/core/context.js';
import {
  LoggingPolicyResolutionCache,
  resolveCachedLoggingPolicy,
  type LoggingRuntimePolicyShape,
} from '../../../src/core/policy-resolution.js';
import { createLoggingPlugin } from '../../../src/plugins/logging.plugin.js';
import type { PluginConfig } from '../../../src/plugins/plugin.interface.js';
import { PluginRegistry } from '../../../src/plugins/registry.js';

function createPolicyContext(): PlugContext {
  return {
    request: {
      id: 'request-id',
      correlationId: 'request-id',
      method: 'GET',
      url: '/health',
      path: '/health',
      query: {},
      headers: {},
      clientIp: '127.0.0.1',
      body: null,
      startTime: 0n,
      timestamp: Date.now(),
    },
    response: {
      statusCode: 200,
      headers: {},
      body: null,
      sent: false,
    },
    state: new Map(),
    targetUrl: undefined,
    skipProxy: false,
    error: null,
    logger: { child: () => ({}) } as never,
    timing: {
      pluginDurations: new Map(),
      pluginErrors: new Set(),
      proxyDuration: 0,
      totalDuration: 0,
      requestBytes: 0,
      responseBytes: 0,
    },
    raw: {} as never,
  };
}

function createLoggingHarness(baseConfig: Record<string, unknown> = { preset: 'service' }) {
  const registry = new PluginRegistry();
  registry.register(createLoggingPlugin());
  registry.primeConfig('logging', baseConfig);

  return {
    registry,
    plugins: registry.getEnabled(),
  };
}

function resolvePolicyForRequest(
  cache: LoggingPolicyResolutionCache,
  registry: PluginRegistry,
  plugins: ReturnType<PluginRegistry['getEnabled']>,
  override: PluginConfig | null,
): LoggingRuntimePolicyShape {
  const ctx = createPolicyContext();
  const overrides = new Map<string, PluginConfig | null>();
  overrides.set('logging', override);

  const policy = resolveCachedLoggingPolicy(ctx, plugins, overrides, {
    registry,
    policyCache: cache,
  });

  expect(policy).not.toBeNull();
  return policy as LoggingRuntimePolicyShape;
}

describe('LoggingPolicyResolutionCache', () => {
  it('keeps recently-used rule policies hot while evicting the oldest untouched entry', () => {
    const { registry, plugins } = createLoggingHarness();
    const cache = new LoggingPolicyResolutionCache(2);

    const overrideA = {
      capture: {
        response: { enabled: false },
      },
    };
    const overrideB = {
      capture: {
        request: { enabled: false, body: false },
      },
    };
    const overrideC = {
      service: {
        name: 'cache-candidate-c',
      },
    };

    const policyA1 = resolvePolicyForRequest(cache, registry, plugins, overrideA);
    const policyB1 = resolvePolicyForRequest(cache, registry, plugins, overrideB);
    const policyA2 = resolvePolicyForRequest(cache, registry, plugins, overrideA);
    resolvePolicyForRequest(cache, registry, plugins, overrideC);
    const policyA3 = resolvePolicyForRequest(cache, registry, plugins, overrideA);
    const policyB2 = resolvePolicyForRequest(cache, registry, plugins, overrideB);

    expect(policyA2).toBe(policyA1);
    expect(policyA3).toBe(policyA1);
    expect(policyB2).not.toBe(policyB1);
  });

  it('invalidates cached policies after the logging base config changes', async () => {
    const { registry, plugins } = createLoggingHarness({
      preset: 'service',
      capture: {
        response: { enabled: true },
      },
    });
    const cache = new LoggingPolicyResolutionCache();
    const override = {
      capture: {
        response: { enabled: false },
      },
    };

    const beforeChange = resolvePolicyForRequest(cache, registry, plugins, override);
    const warmHit = resolvePolicyForRequest(cache, registry, plugins, override);
    expect(warmHit).toBe(beforeChange);

    await registry.updateConfig('logging', {
      preset: 'service',
      capture: {
        response: { enabled: true },
      },
      service: {
        name: 'changed-service-name',
      },
    });

    const afterChange = resolvePolicyForRequest(cache, registry, plugins, override);
    expect(afterChange).not.toBe(beforeChange);
  });
});
