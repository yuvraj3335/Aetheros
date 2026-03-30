import type { CompressionFormat } from './transports.js';

export function assertValidCompression(value: CompressionFormat | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (value !== 'none' && value !== 'gzip') {
    throw new Error(`${label} must be "none" or "gzip"`);
  }
}

export function assertValidTimeout(value: number | undefined, label: string): void {
  if (value === undefined) {
    return;
  }

  if (!Number.isFinite(value) || value < 0) {
    throw new Error(`${label} must be >= 0`);
  }
}

export async function readResponseBody(response: Response): Promise<string> {
  try {
    return truncate(await response.text(), 512);
  } catch {
    return '';
  }
}

export function truncate(value: string, maxLength: number): string {
  if (value.length <= maxLength) {
    return value;
  }

  return `${value.slice(0, maxLength)}...`;
}

export function assertValidHttpUrl(value: string, label: string): void {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${label} must be a valid absolute http(s) URL`);
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error(`${label} must use http:// or https://`);
  }

  if (parsed.username || parsed.password) {
    throw new Error(`${label} must not include username/password credentials in the URL`);
  }
}
