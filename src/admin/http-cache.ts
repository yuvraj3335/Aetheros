import { createHash } from 'node:crypto';

export function buildWeakEtag(value: string): string {
  const hash = createHash('sha1').update(value).digest('base64url');
  return `W/"${hash}"`;
}

export function buildJsonWeakEtag(value: unknown): string {
  return buildWeakEtag(JSON.stringify(value));
}

export function matchesIfNoneMatch(ifNoneMatch: string | undefined, etag: string): boolean {
  if (!ifNoneMatch) {
    return false;
  }

  return ifNoneMatch
    .split(',')
    .map((value) => value.trim())
    .some((value) => value === '*' || value === etag || value === etag.replace(/^W\//, '') || `W/${value}` === etag);
}
