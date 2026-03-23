import { beforeEach, describe, expect, it } from 'vitest';
import {
  resetValidator,
  validateConfig,
  validatePluginConfig,
  validateRules,
} from '../../../src/config/validator.js';

beforeEach(() => {
  resetValidator();
});

describe('validateConfig', () => {
  it('accepts a minimal valid config', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it('accepts a full logging-only config', () => {
    const result = validateConfig({
      server: { port: 3000, host: '0.0.0.0', trustProxy: false, bufferRequestBody: false },
      proxy: { target: 'http://localhost:8080', timeout: 30000, changeOrigin: true, xfwd: true },
      admin: { port: 9090, enabled: true },
      plugins: {
        logging: {
          enabled: true,
          priority: 90,
          config: {
            preset: 'service',
            schemaProfile: 'plugcore',
            capture: {
              response: {
                enabled: true,
                headers: false,
                body: false,
              },
            },
          },
        },
      },
      rules: [
        {
          plugin: 'logging',
          match: { path: '/health', methods: ['GET'] },
          config: {
            capture: {
              response: { enabled: false },
            },
          },
        },
      ],
    });

    expect(result.valid).toBe(true);
  });

  it('rejects unknown top-level sections', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      legacyStore: { host: 'localhost' },
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.path === '/' || error.message.includes('additional'))).toBe(true);
  });

  it('rejects non-http proxy targets', () => {
    const result = validateConfig({
      proxy: { target: 'ftp://localhost:8080' },
    });

    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: '/proxy/target' }),
      ]),
    );
  });

  it('rejects removed plugin names in rules', () => {
    const result = validateConfig({
      proxy: { target: 'http://localhost:8080' },
      rules: [
        {
          plugin: 'removed-plugin',
          match: { path: '/api' },
        },
      ],
    });

    expect(result.valid).toBe(false);
  });
});

describe('validatePluginConfig', () => {
  it('validates logging plugin config', () => {
    const result = validatePluginConfig('logging', {
      outputs: {
        http: [
          {
            url: 'https://logs.example.com/intake',
            format: 'ndjson',
          },
        ],
      },
      audit: {
        enabled: true,
        outputs: {
          file: {
            enabled: true,
            path: './logs/audit.log',
          },
        },
      },
    });

    expect(result.valid).toBe(true);
  });

  it('rejects invalid logging config', () => {
    const result = validatePluginConfig('logging', {
      level: 'verbose',
    });

    expect(result.valid).toBe(false);
    expect(result.errors.some((error) => error.path.includes('/config/level'))).toBe(true);
  });

  it('treats unknown plugin names as pass-through', () => {
    const result = validatePluginConfig('custom-plugin', {
      arbitrary: true,
    });

    expect(result.valid).toBe(true);
  });
});

describe('validateRules', () => {
  it('accepts logging rules', () => {
    const result = validateRules([
      {
        plugin: 'logging',
        match: { path: '/orders', methods: ['POST'] },
        enabled: true,
      },
    ]);

    expect(result.valid).toBe(true);
  });

  it('rejects rules for removed plugins', () => {
    const result = validateRules([
      {
        plugin: 'removed-plugin',
        match: {},
      },
    ]);

    expect(result.valid).toBe(false);
  });
});
