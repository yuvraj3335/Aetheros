import type { Command } from 'commander';
import type { ApiRequestOptions } from './api-client.js';
import { parseAdminUrlOption } from './url-validation.js';

export interface AdminApiCommandOptions {
  adminUrl?: string;
  insecure?: boolean;
}

export function withAdminApiCommandOptions<T extends Command>(command: T): T {
  return command
    .option(
      '--admin-url <url>',
      'Override the admin API base URL (default: AETHEROS_ADMIN_URL or http://127.0.0.1:9090)',
      parseAdminUrlOption,
    )
    .option('--insecure', 'Disable TLS certificate verification for HTTPS admin API requests');
}

export function resolveAdminApiRequestOptions(options: AdminApiCommandOptions): ApiRequestOptions | undefined {
  const requestOptions: ApiRequestOptions = {};

  if (typeof options.adminUrl === 'string' && options.adminUrl.trim().length > 0) {
    requestOptions.baseUrl = options.adminUrl.trim();
  }

  if (options.insecure === true) {
    requestOptions.insecure = true;
  }

  return Object.keys(requestOptions).length > 0 ? requestOptions : undefined;
}
