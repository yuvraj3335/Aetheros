export function numberOrUndefined(value: string): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export function splitCsv(value: string): string[] {
  return value.split(',').map((entry) => entry.trim()).filter(Boolean);
}

export function splitAllowedCsv<TValue extends string>(value: string, allowed: readonly TValue[]): TValue[] {
  const allowedValues = new Set<string>(allowed);
  return splitCsv(value).filter((entry): entry is TValue => allowedValues.has(entry));
}

export function stringifyNumber(value: number | undefined, fallback = ''): string {
  return typeof value === 'number' && Number.isFinite(value) ? String(value) : fallback;
}

export function joinCsv(values: unknown): string {
  return Array.isArray(values)
    ? values
      .map((value) => (typeof value === 'string' ? value.trim() : String(value)))
      .filter(Boolean)
      .join(', ')
    : '';
}

export function readTrimmedString(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}
