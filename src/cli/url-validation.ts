import { InvalidArgumentError } from 'commander';
import {
  INTERNAL_TARGET_DESCRIPTION,
  parseValidatedTargetUrl,
  TargetUrlValidationError,
} from '../utils/target-url-validation.js';

type CliUrlKind = 'admin-api' | 'quick-start-target';

function buildValidationMessage(kind: CliUrlKind, error: TargetUrlValidationError): string {
  const subject = kind === 'admin-api' ? 'Admin API URL' : 'Quick-start target URL';

  switch (error.code) {
    case 'invalid-url':
      return `${subject} must be a valid absolute http:// or https:// URL.`;
    case 'unsupported-protocol':
      return `${subject} must use http:// or https:// (received "${error.details.protocol ?? 'unknown'}").`;
    case 'credentials-not-allowed':
      return `${subject} must not include username/password credentials.`;
    case 'internal-target':
      return `${subject} must not target ${INTERNAL_TARGET_DESCRIPTION}.`;
    default:
      return `${subject} must be a valid absolute http:// or https:// URL.`;
  }
}

function validateCliUrl(value: string, kind: CliUrlKind): string {
  const trimmed = value.trim();
  if (trimmed.length === 0) {
    const subject = kind === 'admin-api' ? 'Admin API URL' : 'Quick-start target URL';
    throw new Error(`${subject} must be a valid absolute http:// or https:// URL.`);
  }

  try {
    parseValidatedTargetUrl(trimmed, {
      allowInternalTargets: true,
    });
  } catch (error) {
    if (error instanceof TargetUrlValidationError) {
      throw new Error(buildValidationMessage(kind, error), { cause: error });
    }

    throw error;
  }

  return trimmed;
}

export function validateAdminApiUrl(value: string): string {
  return validateCliUrl(value, 'admin-api');
}

export function validateQuickStartTargetUrl(value: string): string {
  return validateCliUrl(value, 'quick-start-target');
}

export function parseAdminUrlOption(value: string): string {
  try {
    return validateAdminApiUrl(value);
  } catch (error) {
    throw new InvalidArgumentError(error instanceof Error ? error.message : String(error));
  }
}

export function parseQuickStartTargetOption(value: string): string {
  try {
    return validateQuickStartTargetUrl(value);
  } catch (error) {
    throw new InvalidArgumentError(error instanceof Error ? error.message : String(error));
  }
}
