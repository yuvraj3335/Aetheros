import safeRegex from 'safe-regex2';

export interface CustomPattern {
  name: string;
  pattern: string;
  flags?: string;
  replacement?: string;
}

export type BuiltinPatternEntry = string | { name: string; mode: 'full' | 'partial' };

export interface MaskingConfig {
  enabled?: boolean;
  builtinPatterns?: BuiltinPatternEntry[];
  customPatterns?: CustomPattern[];
  maskFields?: string[];
  replacement?: string;
}

const DEFAULT_REPLACEMENT = '[MASKED]';

const BUILTIN_PATTERNS: Record<string, RegExp> = {
  // Matches common email formats
  email: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g,
  // Matches phone numbers: +1-234-567-8900, (234) 567-8900, 234.567.8900, etc.
  phone: /\+?1[-.\s]?\d{3}[-.\s]?\d{3}[-.\s]?\d{4}|\(\d{3}\)[-.\s]?\d{3}[-.\s]?\d{4}|\d{3}[-.\s]?\d{3}[-.\s]?\d{4}/g,
  // Matches 13-19 digit credit card numbers with optional separators
  creditCard: /\b\d{4}[-\s]?\d{4}[-\s]?\d{4}[-\s]?\d{1,7}\b/g,
  // Matches US SSN formats: 123-45-6789 or 123456789
  ssn: /\b\d{3}-?\d{2}-?\d{4}\b/g,
};

// Partial masking replacement functions per builtin type
const PARTIAL_REPLACERS: Record<string, (match: string) => string> = {
  email: (match: string) => {
    const atIndex = match.indexOf('@');
    if (atIndex <= 0) return DEFAULT_REPLACEMENT;
    return match[0] + '***' + match.slice(atIndex);
  },
  creditCard: (match: string) => {
    const digitsOnly = match.replace(/[-\s]/g, '');
    return '****' + digitsOnly.slice(-4);
  },
  ssn: (match: string) => {
    const digitsOnly = match.replace(/-/g, '');
    return '***-**-' + digitsOnly.slice(-4);
  },
  phone: (match: string) => {
    const digitsOnly = match.replace(/[^\d]/g, '');
    return '***-***-' + digitsOnly.slice(-4);
  },
};

export interface Masker {
  mask(input: string): string;
  maskObject<T>(obj: T): T;
}

export function createMasker(config: MaskingConfig): Masker {
  const replacement = config.replacement ?? DEFAULT_REPLACEMENT;

  // Build combined list of regex patterns to apply
  const patterns: Array<{ regex: RegExp; replacement: string | ((match: string) => string) }> = [];

  if (config.builtinPatterns) {
    for (const entry of config.builtinPatterns) {
      const name = typeof entry === 'string' ? entry : entry.name;
      const mode = typeof entry === 'string' ? 'full' : entry.mode;
      const builtin = BUILTIN_PATTERNS[name];
      if (builtin) {
        assertSafeMaskingRegex(builtin, `builtin masking pattern "${name}"`);
        if (mode === 'partial' && PARTIAL_REPLACERS[name]) {
          // Clone regex to reset lastIndex for global regexes
          patterns.push({
            regex: new RegExp(builtin.source, builtin.flags),
            replacement: PARTIAL_REPLACERS[name],
          });
        } else {
          // Clone regex to reset lastIndex for global regexes
          patterns.push({ regex: new RegExp(builtin.source, builtin.flags), replacement });
        }
      }
    }
  }

  if (config.customPatterns) {
    for (const custom of config.customPatterns) {
      // ReDoS protection: validate custom patterns before compilation
      assertSafeMaskingRegex(custom.pattern, `regex pattern "${custom.pattern}" in custom pattern "${custom.name}"`);
      const flags = custom.flags ?? 'g';
      patterns.push({
        regex: new RegExp(custom.pattern, flags),
        replacement: custom.replacement ?? replacement,
      });
    }
  }

  const fieldSet = config.maskFields
    ? new Set(config.maskFields.map(f => f.toLowerCase()))
    : new Set<string>();

  function mask(input: string): string {
    let result = input;
    for (const { regex, replacement: rep } of patterns) {
      // Reset lastIndex for global regexes
      regex.lastIndex = 0;
      if (typeof rep === 'function') {
        result = result.replace(regex, rep);
      } else {
        result = result.replace(regex, rep);
      }
    }
    return result;
  }

  function maskObject<T>(obj: T, activeStack?: WeakSet<object>): T {
    if (obj === null || obj === undefined) {
      return obj;
    }

    if (typeof obj === 'string') {
      return mask(obj) as T;
    }

    // Circular reference protection
    if (typeof obj === 'object') {
      const stack = activeStack ?? new WeakSet<object>();
      if (stack.has(obj as object)) {
        return '[Circular]' as T;
      }
      stack.add(obj as object);

      try {
        if (Array.isArray(obj)) {
          return obj.map(item => maskObject(item, stack)) as T;
        }

        const result: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
          if (fieldSet.has(key.toLowerCase())) {
            // Mask the entire field value
            result[key] = replacement;
          } else if (typeof value === 'string') {
            result[key] = mask(value);
          } else if (typeof value === 'object' && value !== null) {
            result[key] = maskObject(value, stack);
          } else {
            result[key] = value;
          }
        }
        return result as T;
      } finally {
        stack.delete(obj as object);
      }
    }

    return obj;
  }

  return { mask, maskObject };
}

function assertSafeMaskingRegex(pattern: RegExp | string, label: string): void {
  if (safeRegex(pattern)) {
    return;
  }

  throw new Error(
    `Unsafe ${label}: pattern may cause catastrophic backtracking (ReDoS). ` +
    'Please simplify the pattern to avoid nested quantifiers.',
  );
}
