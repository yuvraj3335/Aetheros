import type { ClassValue } from 'clsx';
import { cn as mergeClasses } from './utils.js';

export function cn(...values: ClassValue[]): string {
  return mergeClasses(...values);
}

export const classNames = cn;

const numberFormatter = new Intl.NumberFormat('en-US');

export function formatNumber(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '-';
  }
  return numberFormatter.format(value);
}

export const formatCount = formatNumber;

export function formatPercent(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '-';
  }
  return `${value.toFixed(1)}%`;
}

export function formatBytes(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value) || value < 0) {
    return '-';
  }
  if (value === 0) {
    return '0 B';
  }
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let size = value;
  let unit = 0;
  while (size >= 1024 && unit < units.length - 1) {
    size /= 1024;
    unit += 1;
  }
  const rounded = size >= 10 || unit === 0 ? size.toFixed(0) : size.toFixed(1);
  return `${rounded} ${units[unit]}`;
}

export function formatMs(value: number | null | undefined): string {
  if (typeof value !== 'number' || Number.isNaN(value)) {
    return '-';
  }
  if (value >= 1000) {
    return `${(value / 1000).toFixed(2)} s`;
  }
  return `${value.toFixed(0)} ms`;
}

export const formatDurationMs = formatMs;

function parseTimestamp(value: string | number | null | undefined): number | null {
  if (value == null || value === '') {
    return null;
  }

  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : null;
  }

  const parsed = Date.parse(value);
  return Number.isNaN(parsed) ? null : parsed;
}

export function formatTime(value: string | number | null | undefined): string {
  if (value == null || value === '') {
    return 'Never';
  }
  const parsed = parseTimestamp(value);
  if (parsed == null) {
    return String(value);
  }
  return new Intl.DateTimeFormat('en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

export const formatTimestamp = formatTime;

export function formatRelativeTime(value: string | number | null | undefined): string {
  if (value == null || value === '') {
    return '-';
  }
  const parsed = parseTimestamp(value);
  if (parsed == null) {
    return String(value);
  }

  const diffMs = parsed - Date.now();
  const formatter = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  const diffSeconds = Math.round(diffMs / 1000);
  if (Math.abs(diffSeconds) < 60) {
    return formatter.format(diffSeconds, 'second');
  }

  const diffMinutes = Math.round(diffSeconds / 60);
  if (Math.abs(diffMinutes) < 60) {
    return formatter.format(diffMinutes, 'minute');
  }

  const diffHours = Math.round(diffMinutes / 60);
  if (Math.abs(diffHours) < 24) {
    return formatter.format(diffHours, 'hour');
  }

  const diffDays = Math.round(diffHours / 24);
  return formatter.format(diffDays, 'day');
}

export function formatUptimeMs(ms: number | null | undefined): string {
  if (typeof ms !== 'number' || Number.isNaN(ms) || ms < 0) {
    return '0s';
  }
  const totalSeconds = Math.floor(ms / 1000);
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (days > 0) {
    return `${days}d ${hours}h`;
  }
  if (hours > 0) {
    return `${hours}h ${minutes}m`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

export const formatUptime = formatUptimeMs;

export function safeJsonStringify(value: unknown): string {
  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

export function parseJsonObject<TValue extends Record<string, unknown>>(
  value: string,
  label: string,
): TValue | undefined {
  const trimmed = value.trim();
  if (!trimmed) {
    return undefined;
  }

  try {
    const parsed = JSON.parse(trimmed) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error(`${label} must be a JSON object`);
    }
    return parsed as TValue;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON';
    throw new Error(`${label}: ${message}`, { cause: error });
  }
}

export function parseJsonStringRecord(
  value: string,
  label: string,
): Record<string, string> | undefined {
  const parsed = parseJsonObject<Record<string, unknown>>(value, label);
  if (!parsed) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(parsed)
      .filter(([, entry]) => entry !== undefined && entry !== null)
      .map(([key, entry]) => [
        key,
        typeof entry === 'string' ? entry : JSON.stringify(entry),
      ]),
  );
}

export function deepClone<TValue>(value: TValue): TValue {
  return JSON.parse(JSON.stringify(value)) as TValue;
}

export function downloadTextFile(filename: string, contents: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([contents], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 0);
}
