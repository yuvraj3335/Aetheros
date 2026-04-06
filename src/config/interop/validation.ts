import type { LoggingConfig } from '../../plugins/logging/types.js';
import type { OutputConfig } from '../../plugins/logging/transports.js';
import { validatePluginConfig } from '../validator.js';
import { compactObject, type RecommendedSchemaProfile } from './shared.js';
import type { ConfigImportFormat } from './index.js';

const REDACTED_SECRET = '[REDACTED]';
const DEFAULT_IMPORT_PRESET: LoggingConfig['preset'] = 'service';

export function buildImportedLoggingConfig(
  outputs: OutputConfig,
  recommendedProfiles: Set<RecommendedSchemaProfile>,
  warnings: string[],
): LoggingConfig {
  const config: LoggingConfig = {
    preset: DEFAULT_IMPORT_PRESET,
    outputs: compactOutputConfig(outputs),
  };

  if (recommendedProfiles.size === 1) {
    config.schemaProfile = [...recommendedProfiles][0];
  } else if (recommendedProfiles.size > 1) {
    warnings.push('Aetheros did not auto-select a schemaProfile because the imported destinations prefer different event shapes. Review schemaProfile before applying.');
  }

  return config;
}

export function countRemoteOutputs(outputs: OutputConfig): number {
  return (outputs.http?.length ?? 0) + (outputs.otlp?.length ?? 0) + (outputs.sinks?.length ?? 0);
}

export function validateLoggingConfigDraft(
  config: LoggingConfig,
  format: ConfigImportFormat,
): void {
  const validation = validatePluginConfig('logging', config);
  if (validation.valid) {
    return;
  }

  const details = validation.errors
    .map((error) => `${error.path}: ${error.message}`)
    .join('; ');
  throw new Error(`${format.toUpperCase()} import produced an invalid Aetheros logging config: ${details}`);
}

export function maybeWarnAboutRedactedSecrets(content: string, warnings: string[]): void {
  if (content.includes(REDACTED_SECRET)) {
    warnings.push('Inline secret values are redacted in admin export output. Replace [REDACTED] values or prefer env/file references before reuse.');
  }
}

function compactOutputConfig(outputs: OutputConfig): OutputConfig {
  return compactObject({
    stdout: outputs.stdout,
    file: outputs.file,
    errorFile: outputs.errorFile,
    http: outputs.http && outputs.http.length > 0 ? outputs.http : undefined,
    otlp: outputs.otlp && outputs.otlp.length > 0 ? outputs.otlp : undefined,
    sinks: outputs.sinks && outputs.sinks.length > 0 ? outputs.sinks : undefined,
  });
}
