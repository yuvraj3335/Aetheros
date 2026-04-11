import type { CompressionFormat } from './transports.js';
import {
  INTERNAL_TARGET_DESCRIPTION,
  parseValidatedTargetUrl,
  TargetUrlValidationError,
} from '../../utils/target-url-validation.js';

export interface HttpUrlValidationOptions {
  allowInternalTargets?: boolean;
  allowInternalTargetsLabel?: string;
}

function resolveAllowInternalTargetsLabel(
  label: string,
  allowInternalTargetsLabel: string | undefined,
): string {
  if (allowInternalTargetsLabel) {
    return allowInternalTargetsLabel;
  }

  return label.endsWith('.url')
    ? `${label.slice(0, -'.url'.length)}.allowInternalTargets`
    : 'allowInternalTargets';
}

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

export function parseValidatedHttpUrl(
  value: string,
  label: string,
  options: HttpUrlValidationOptions = {},
): URL {
  try {
    return parseValidatedTargetUrl(value, {
      allowInternalTargets: options.allowInternalTargets,
    });
  } catch (error) {
    if (!(error instanceof TargetUrlValidationError)) {
      throw error;
    }

    switch (error.code) {
      case 'invalid-url':
        throw new Error(`${label} must be a valid absolute http(s) URL`, { cause: error });
      case 'unsupported-protocol':
        throw new Error(`${label} must use http:// or https://`, { cause: error });
      case 'credentials-not-allowed':
        throw new Error(`${label} must not include username/password credentials in the URL`, { cause: error });
      case 'internal-target': {
        const allowInternalTargetsLabel = resolveAllowInternalTargetsLabel(
          label,
          options.allowInternalTargetsLabel,
        );
        throw new Error(
          `${label} must not target ${INTERNAL_TARGET_DESCRIPTION} unless ${allowInternalTargetsLabel} is true`,
          { cause: error },
        );
      }
    }

    throw error;
  }
}

export function assertValidHttpUrl(
  value: string,
  label: string,
  options: HttpUrlValidationOptions = {},
): void {
  parseValidatedHttpUrl(value, label, options);
}
