import { describe, it, expect } from 'vitest';
import { createMasker } from '../../../../src/plugins/logging/masking.js';

describe('PII Masking Engine', () => {
  describe('email masking', () => {
    it('should mask email addresses', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      expect(masker.mask('contact user@example.com for info')).toBe('contact [MASKED] for info');
    });

    it('should mask multiple emails', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      expect(masker.mask('from a@b.com to c@d.org')).toBe('from [MASKED] to [MASKED]');
    });
  });

  describe('phone masking', () => {
    it('should mask US phone numbers', () => {
      const masker = createMasker({ builtinPatterns: ['phone'] });
      expect(masker.mask('call 234-567-8900')).toBe('call [MASKED]');
    });

    it('should mask phone with parentheses', () => {
      const masker = createMasker({ builtinPatterns: ['phone'] });
      expect(masker.mask('call (234) 567-8900')).toBe('call [MASKED]');
    });

    it('should mask phone with country code', () => {
      const masker = createMasker({ builtinPatterns: ['phone'] });
      expect(masker.mask('call +1-234-567-8900')).toBe('call [MASKED]');
    });
  });

  describe('credit card masking', () => {
    it('should mask credit card numbers', () => {
      const masker = createMasker({ builtinPatterns: ['creditCard'] });
      expect(masker.mask('card: 4111111111111111')).toBe('card: [MASKED]');
    });

    it('should mask credit card with separators', () => {
      const masker = createMasker({ builtinPatterns: ['creditCard'] });
      expect(masker.mask('card: 4111-1111-1111-1111')).toBe('card: [MASKED]');
    });

    it('should mask credit card with spaces', () => {
      const masker = createMasker({ builtinPatterns: ['creditCard'] });
      expect(masker.mask('card: 4111 1111 1111 1111')).toBe('card: [MASKED]');
    });
  });

  describe('SSN masking', () => {
    it('should mask SSN with dashes', () => {
      const masker = createMasker({ builtinPatterns: ['ssn'] });
      expect(masker.mask('ssn: 123-45-6789')).toBe('ssn: [MASKED]');
    });

    it('should mask SSN without dashes', () => {
      const masker = createMasker({ builtinPatterns: ['ssn'] });
      expect(masker.mask('ssn: 123456789')).toBe('ssn: [MASKED]');
    });
  });

  describe('custom patterns', () => {
    it('should apply custom regex patterns', () => {
      const masker = createMasker({
        customPatterns: [{ name: 'jwt', pattern: 'eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+', flags: 'g' }],
      });
      const input = 'token: eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123';
      expect(masker.mask(input)).toBe('token: [MASKED]');
    });

    it('should use custom replacement', () => {
      const masker = createMasker({
        customPatterns: [{ name: 'secret', pattern: 'secret_\\w+', replacement: '***' }],
      });
      expect(masker.mask('key: secret_abc123')).toBe('key: ***');
    });
  });

  describe('multiple patterns', () => {
    it('should apply all enabled patterns', () => {
      const masker = createMasker({ builtinPatterns: ['email', 'ssn'] });
      const input = 'email: user@example.com, ssn: 123-45-6789';
      expect(masker.mask(input)).toBe('email: [MASKED], ssn: [MASKED]');
    });
  });

  describe('custom replacement string', () => {
    it('should use global replacement', () => {
      const masker = createMasker({ builtinPatterns: ['email'], replacement: '***' });
      expect(masker.mask('email: user@example.com')).toBe('email: ***');
    });
  });

  describe('maskObject', () => {
    it('should walk object and mask matching field names', () => {
      const masker = createMasker({ maskFields: ['email', 'ssn'] });
      const obj = { name: 'John', email: 'john@example.com', ssn: '123-45-6789' };
      const result = masker.maskObject(obj);
      expect(result.name).toBe('John');
      expect(result.email).toBe('[MASKED]');
      expect(result.ssn).toBe('[MASKED]');
    });

    it('should be case-insensitive for field names', () => {
      const masker = createMasker({ maskFields: ['Email'] });
      const obj = { email: 'test@test.com' };
      const result = masker.maskObject(obj);
      expect(result.email).toBe('[MASKED]');
    });

    it('should recurse into nested objects', () => {
      const masker = createMasker({ maskFields: ['password'] });
      const obj = { user: { name: 'John', password: 'secret123' } };
      const result = masker.maskObject(obj);
      expect(result.user.password).toBe('[MASKED]');
      expect(result.user.name).toBe('John');
    });

    it('should mask non-string values for matching field names', () => {
      const masker = createMasker({ maskFields: ['secret'] });
      const obj = { secret: { token: 'abc' }, count: 1 };
      const result = masker.maskObject(obj);
      expect(result.secret).toBe('[MASKED]');
      expect(result.count).toBe(1);
    });

    it('should apply regex masking to string values not in maskFields', () => {
      const masker = createMasker({ builtinPatterns: ['email'], maskFields: ['ssn'] });
      const obj = { message: 'contact user@example.com', ssn: '123-45-6789' };
      const result = masker.maskObject(obj);
      expect(result.message).toBe('contact [MASKED]');
      expect(result.ssn).toBe('[MASKED]');
    });

    it('should handle null and undefined', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      expect(masker.maskObject(null)).toBeNull();
      expect(masker.maskObject(undefined)).toBeUndefined();
    });

    it('should handle arrays', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      const arr = ['user@example.com', 'hello'];
      const result = masker.maskObject(arr);
      expect(result[0]).toBe('[MASKED]');
      expect(result[1]).toBe('hello');
    });
  });

  // ─── Phase 1.1: Circular Reference Protection ──────────────────────────────
  describe('circular reference protection', () => {
    it('should handle circular self-reference without crashing', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      const obj: Record<string, unknown> = { name: 'test' };
      obj.self = obj;

      const result = masker.maskObject(obj);
      expect(result.name).toBe('test');
      expect(result.self).toBe('[Circular]');
    });

    it('should handle nested circular reference (a.b.c = a)', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      const a: Record<string, unknown> = { email: 'user@example.com' };
      const b: Record<string, unknown> = { value: 'b' };
      const c: Record<string, unknown> = { value: 'c' };
      a.b = b;
      b.c = c;
      c.a = a;

      const result = masker.maskObject(a);
      expect(result.email).toBe('[MASKED]');
      expect((result.b as Record<string, unknown>).value).toBe('b');
      expect(((result.b as Record<string, unknown>).c as Record<string, unknown>).value).toBe('c');
      expect(((result.b as Record<string, unknown>).c as Record<string, unknown>).a).toBe('[Circular]');
    });

    it('should preserve repeated shared references that are not circular', () => {
      const masker = createMasker({ builtinPatterns: ['email'] });
      const shared = { email: 'user@example.com' };
      const input = {
        primary: shared,
        secondary: shared,
      };

      const result = masker.maskObject(input);

      expect(result.primary).toEqual({ email: '[MASKED]' });
      expect(result.secondary).toEqual({ email: '[MASKED]' });
    });
  });

  // ─── Phase 1.3: ReDoS Protection ───────────────────────────────────────────
  describe('ReDoS protection', () => {
    it('should reject unsafe regex patterns', () => {
      expect(() => createMasker({
        customPatterns: [{ name: 'evil', pattern: '(a+)+$' }],
      })).toThrow('Unsafe regex pattern');
    });

    it('should accept safe regex patterns', () => {
      expect(() => createMasker({
        customPatterns: [{ name: 'safe', pattern: '[a-z]+\\d+' }],
      })).not.toThrow();
    });

    it('should include pattern name in error message', () => {
      expect(() => createMasker({
        customPatterns: [{ name: 'bad-pattern', pattern: '(a+)+$' }],
      })).toThrow('bad-pattern');
    });
  });

  // ─── Phase 3.2: Partial Masking ─────────────────────────────────────────────
  describe('partial masking', () => {
    it('should partially mask email addresses', () => {
      const masker = createMasker({
        builtinPatterns: [{ name: 'email', mode: 'partial' }],
      });
      expect(masker.mask('contact john@example.com')).toBe('contact j***@example.com');
    });

    it('should partially mask credit card numbers', () => {
      const masker = createMasker({
        builtinPatterns: [{ name: 'creditCard', mode: 'partial' }],
      });
      expect(masker.mask('card: 4111111111111111')).toBe('card: ****1111');
    });

    it('should partially mask SSNs', () => {
      const masker = createMasker({
        builtinPatterns: [{ name: 'ssn', mode: 'partial' }],
      });
      expect(masker.mask('ssn: 123-45-6789')).toBe('ssn: ***-**-6789');
    });

    it('should partially mask phone numbers', () => {
      const masker = createMasker({
        builtinPatterns: [{ name: 'phone', mode: 'partial' }],
      });
      expect(masker.mask('call 234-567-8900')).toBe('call ***-***-8900');
    });

    it('should still support string form (backward compat)', () => {
      const masker = createMasker({
        builtinPatterns: ['email'],
      });
      expect(masker.mask('contact user@example.com')).toBe('contact [MASKED]');
    });

    it('should support mixed full and partial modes', () => {
      const masker = createMasker({
        builtinPatterns: [
          { name: 'email', mode: 'partial' },
          { name: 'creditCard', mode: 'full' },
        ],
      });
      const result = masker.mask('email: john@example.com, card: 4111111111111111');
      expect(result).toContain('j***@example.com');
      expect(result).toContain('[MASKED]');
      expect(result).not.toContain('4111111111111111');
    });

    it('should handle full mode with object form', () => {
      const masker = createMasker({
        builtinPatterns: [{ name: 'email', mode: 'full' }],
      });
      expect(masker.mask('contact user@example.com')).toBe('contact [MASKED]');
    });
  });
});
