import { describe, expect, it } from 'vitest';
import { resolveHttpOutputs } from '../../../../src/plugins/logging/http-delivery.js';

describe('transport auth sanitization', () => {
  it('exposes an auth error sanitizer that redacts inline basic credentials', () => {
    const [output] = resolveHttpOutputs([
      {
        id: 'generic-main',
        url: 'https://logs.example.com/intake',
        auth: {
          type: 'basic',
          username: 'inline-user',
          password: 'inline-password',
        },
      },
    ]);
    const encoded = Buffer.from('inline-user:inline-password', 'utf-8').toString('base64');
    const sanitize = output.sanitizeErrorMessage;

    expect(sanitize).toBeTypeOf('function');

    const message = sanitize!(
      `failed to encode inline-user:inline-password via Basic ${encoded}`,
    );

    expect(message).toContain('[REDACTED]');
    expect(message).not.toContain('inline-user');
    expect(message).not.toContain('inline-password');
    expect(message).not.toContain(encoded);
  });
});
