import { buildOperatorUiScript } from './script.js';
import { getOperatorUiShell } from './shell.js';
import { getOperatorUiStyles } from './styles.js';

const REQUIRED_HTML_FRAGMENTS = [
  '<!DOCTYPE html>',
  '<style>',
  '<script>',
  'id="app"',
  'PlugCore Operator UI',
  'Dashboard',
  'Configuration',
];

function assertOperatorUiDocument(html: string): void {
  for (const fragment of REQUIRED_HTML_FRAGMENTS) {
    if (!html.includes(fragment)) {
      throw new Error(`Operator UI HTML is missing required fragment: ${fragment}`);
    }
  }

  if (html.includes('[object Object]')) {
    throw new Error('Operator UI HTML composition produced an unresolved placeholder');
  }
}

export function buildOperatorUI(): string {
  const html = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>PlugCore Operator UI</title>',
    '<style>' + getOperatorUiStyles() + '</style>',
    '</head>',
    '<body>',
    getOperatorUiShell(),
    '<div id="toast" class="toast"></div>',
    '<script>' + buildOperatorUiScript() + '</' + 'script>',
    '</body>',
    '</html>',
  ].join('\n');

  assertOperatorUiDocument(html);
  return html;
}
