export interface ConfigDiffEntry {
  kind: 'added' | 'removed' | 'changed';
  path: string;
  before?: unknown;
  after?: unknown;
  message: string;
}

export interface ConfigDiffSummary {
  added: number;
  removed: number;
  changed: number;
  total: number;
}

export interface ConfigDiffResult {
  entries: ConfigDiffEntry[];
  summary: ConfigDiffSummary;
  truncated: boolean;
}

const DEFAULT_MAX_DIFF_ENTRIES = 500;

export function buildConfigDiff(
  before: unknown,
  after: unknown,
  maxEntries = DEFAULT_MAX_DIFF_ENTRIES,
): ConfigDiffResult {
  const entries: ConfigDiffEntry[] = [];
  const state = { truncated: false };
  walkConfigDiff(before, after, '', entries, maxEntries, state);
  return {
    entries,
    summary: summarizeConfigDiff(entries),
    truncated: state.truncated,
  };
}

function summarizeConfigDiff(entries: ConfigDiffEntry[]): ConfigDiffSummary {
  const summary: ConfigDiffSummary = {
    added: 0,
    removed: 0,
    changed: 0,
    total: entries.length,
  };

  for (const entry of entries) {
    if (entry.kind === 'added') {
      summary.added += 1;
    } else if (entry.kind === 'removed') {
      summary.removed += 1;
    } else {
      summary.changed += 1;
    }
  }

  return summary;
}

function walkConfigDiff(
  before: unknown,
  after: unknown,
  path: string,
  entries: ConfigDiffEntry[],
  maxEntries: number,
  state: { truncated: boolean },
): void {
  if (entries.length >= maxEntries) {
    state.truncated = true;
    return;
  }

  if (before === undefined && after === undefined) {
    return;
  }

  if (before === undefined) {
    pushConfigDiffEntry(entries, maxEntries, state, {
      kind: 'added',
      path: normalizeDiffPath(path),
      after,
      message: `Added ${normalizeDiffPath(path)}`,
    });
    return;
  }

  if (after === undefined) {
    pushConfigDiffEntry(entries, maxEntries, state, {
      kind: 'removed',
      path: normalizeDiffPath(path),
      before,
      message: `Removed ${normalizeDiffPath(path)}`,
    });
    return;
  }

  if (Array.isArray(before) && Array.isArray(after)) {
    const keyedBefore = buildIdIndexedArray(before);
    const keyedAfter = buildIdIndexedArray(after);
    if (keyedBefore && keyedAfter) {
      const ids = Array.from(new Set([...keyedBefore.keys(), ...keyedAfter.keys()])).sort();
      for (const id of ids) {
        walkConfigDiff(
          keyedBefore.get(id),
          keyedAfter.get(id),
          `${path}[id=${escapeArrayIdentity(id)}]`,
          entries,
          maxEntries,
          state,
        );
        if (entries.length >= maxEntries) {
          state.truncated = true;
          return;
        }
      }
      return;
    }

    const maxLength = Math.max(before.length, after.length);
    for (let index = 0; index < maxLength; index += 1) {
      walkConfigDiff(
        before[index],
        after[index],
        `${path}[${index}]`,
        entries,
        maxEntries,
        state,
      );
      if (entries.length >= maxEntries) {
        state.truncated = true;
        return;
      }
    }
    return;
  }

  if (isPlainObject(before) && isPlainObject(after)) {
    const keys = Array.from(new Set([...Object.keys(before), ...Object.keys(after)])).sort();
    for (const key of keys) {
      walkConfigDiff(
        before[key],
        after[key],
        appendPath(path, key),
        entries,
        maxEntries,
        state,
      );
      if (entries.length >= maxEntries) {
        state.truncated = true;
        return;
      }
    }
    return;
  }

  if (Object.is(before, after)) {
    return;
  }

  pushConfigDiffEntry(entries, maxEntries, state, {
    kind: 'changed',
    path: normalizeDiffPath(path),
    before,
    after,
    message: `Changed ${normalizeDiffPath(path)}`,
  });
}

function pushConfigDiffEntry(
  entries: ConfigDiffEntry[],
  maxEntries: number,
  state: { truncated: boolean },
  entry: ConfigDiffEntry,
): void {
  if (entries.length >= maxEntries) {
    state.truncated = true;
    return;
  }
  entries.push(entry);
}

function appendPath(base: string, key: string): string {
  return base ? `${base}.${key}` : key;
}

function normalizeDiffPath(path: string): string {
  return path || '(root)';
}

function buildIdIndexedArray(values: unknown[]): Map<string, unknown> | null {
  const indexed = new Map<string, unknown>();

  for (const value of values) {
    if (!isPlainObject(value) || typeof value.id !== 'string' || value.id.trim().length === 0) {
      return null;
    }

    if (indexed.has(value.id)) {
      return null;
    }

    indexed.set(value.id, value);
  }

  return indexed;
}

function escapeArrayIdentity(value: string): string {
  return value.replaceAll(']', '\\]');
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value);
}
