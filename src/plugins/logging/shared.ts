export const DEFAULT_AETHEROS_SERVICE_VERSION = '1.0.0';

export function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function cloneValue<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => cloneValue(item)) as T;
  }

  if (isPlainObject(value)) {
    const result: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      result[key] = cloneValue(entry);
    }
    return result as T;
  }

  return value;
}

export function normalizeError(error: unknown, fallback = 'Unknown error'): Error {
  if (error instanceof Error) {
    return error;
  }

  return new Error(typeof error === 'string' && error.length > 0 ? error : fallback);
}

export function collectSettledErrors(
  results: PromiseSettledResult<unknown>[],
  label: string,
): Error[] {
  return results.flatMap((result, index) => (
    result.status === 'rejected'
      ? [normalizeError(result.reason, `${label} ${index + 1} failed`)]
      : []
  ));
}

export function deepMergeValues(base: unknown, override: unknown): unknown {
  if (override === undefined) {
    return cloneValue(base);
  }

  if (Array.isArray(override)) {
    return cloneValue(override);
  }

  if (isPlainObject(base) && isPlainObject(override)) {
    const result: Record<string, unknown> = {};
    const keys = new Set([...Object.keys(base), ...Object.keys(override)]);

    for (const key of keys) {
      result[key] = deepMergeValues(base[key], override[key]);
    }

    return result;
  }

  return cloneValue(override);
}

export function isStringRecord(value: unknown): value is Record<string, string> {
  return isPlainObject(value) && Object.values(value).every((entry) => typeof entry === 'string');
}

export function sanitizePathSegment(value: string, fallback: string): string {
  const sanitized = value.trim().replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return sanitized.length > 0 ? sanitized : fallback;
}

export function computeDropRatePct(sentEvents: number, droppedEvents: number): number {
  const total = sentEvents + droppedEvents;
  if (total <= 0) {
    return 0;
  }

  return Math.round((droppedEvents / total) * 1000) / 10;
}
