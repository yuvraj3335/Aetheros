import { InvalidArgumentError } from 'commander';
import { MAX_NETWORK_PORT } from '../config/schema.js';

const PORT_OPTION_ERROR_MESSAGE = `Port must be an integer between 0 and ${MAX_NETWORK_PORT}`;

export function parsePortOption(value: string): number {
  const trimmed = value.trim();
  if (!/^\d+$/u.test(trimmed)) {
    throw new InvalidArgumentError(PORT_OPTION_ERROR_MESSAGE);
  }

  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isInteger(parsed) || parsed < 0 || parsed > MAX_NETWORK_PORT) {
    throw new InvalidArgumentError(PORT_OPTION_ERROR_MESSAGE);
  }

  return parsed;
}
