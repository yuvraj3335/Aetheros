import os from 'node:os';
import { spawn } from 'node:child_process';

interface BrowserCommand {
  command: string;
  args: string[];
}

function resolveBrowserCommand(url: string): BrowserCommand {
  switch (os.platform()) {
    case 'darwin':
      return { command: 'open', args: [url] };
    case 'win32':
      return { command: 'cmd', args: ['/c', 'start', '', url] };
    default:
      return { command: 'xdg-open', args: [url] };
  }
}

export async function openUrlInBrowser(url: string): Promise<void> {
  const { command, args } = resolveBrowserCommand(url);

  await new Promise<void>((resolve, reject) => {
    const child = spawn(command, args, {
      detached: true,
      stdio: 'ignore',
      windowsHide: true,
    });

    child.once('error', reject);
    child.once('spawn', () => {
      child.unref();
      resolve();
    });
  });
}
