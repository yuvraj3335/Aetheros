export function resolveCliCommand(command: 'npm' | 'npx', platform = process.platform): string {
  return platform === 'win32' ? `${command}.cmd` : command;
}

export function resolveNpmCommand(platform = process.platform): string {
  return resolveCliCommand('npm', platform);
}

export function resolveNpxCommand(platform = process.platform): string {
  return resolveCliCommand('npx', platform);
}
