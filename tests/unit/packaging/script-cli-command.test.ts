import { describe, expect, it } from 'vitest';
import { resolveCliCommand, resolveNpmCommand, resolveNpxCommand } from '../../../scripts/cli-command.ts';

describe('script CLI command resolution', () => {
  it('keeps npm and npx executable names unchanged on non-Windows platforms', () => {
    expect(resolveCliCommand('npm', 'linux')).toBe('npm');
    expect(resolveCliCommand('npx', 'darwin')).toBe('npx');
  });

  it('uses the .cmd shims for npm and npx on Windows', () => {
    expect(resolveNpmCommand('win32')).toBe('npm.cmd');
    expect(resolveNpxCommand('win32')).toBe('npx.cmd');
  });
});
