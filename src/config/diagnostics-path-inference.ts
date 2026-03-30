import type { ConfigValidationScope } from './diagnostics.js';

export interface ParsedValidationMessage {
  text: string;
  params: Record<string, unknown>;
}

export function parseValidationMessage(message: string): ParsedValidationMessage {
  const match = message.match(/^(.*?)(?: \((\{.*\})\))$/);
  if (!match) {
    return { text: message, params: {} };
  }

  try {
    return {
      text: match[1],
      params: JSON.parse(match[2]) as Record<string, unknown>,
    };
  } catch {
    return { text: message, params: {} };
  }
}

export function normalizeDiagnosticPath(
  scope: ConfigValidationScope,
  path: string,
  parsed: ParsedValidationMessage,
): string {
  let normalizedPath = path || '/';

  const additionalProperty = typeof parsed.params.additionalProperty === 'string'
    ? parsed.params.additionalProperty
    : undefined;
  if (additionalProperty) {
    normalizedPath = appendPointerSegment(normalizedPath, additionalProperty);
  }

  const inferredPath = inferPathFromMessage(scope, parsed.text);
  if ((normalizedPath === '/' || normalizedPath === '/config' || normalizedPath === '/plugins/logging/config') && inferredPath) {
    return inferredPath;
  }

  return normalizedPath;
}

function inferPathFromMessage(scope: ConfigValidationScope, message: string): string | null {
  const loggingBase = scope === 'bootstrap' ? '/plugins/logging/config' : '/config';

  const specialPatterns: Array<{ regex: RegExp; build: (...matches: string[]) => string }> = [
    {
      regex: /^Invalid (audit\.)?logging preset: .+$/,
      build: (auditPrefix) => `${loggingBase}${auditPrefix ? '/audit' : ''}/preset`,
    },
    {
      regex: /^Invalid (audit\.)?schema profile: .+$/,
      build: (auditPrefix) => `${loggingBase}${auditPrefix ? '/audit' : ''}/schemaProfile`,
    },
    {
      regex: /^Invalid (audit\.)?stdout format: .+$/,
      build: (auditPrefix) => `${loggingBase}${auditPrefix ? '/audit' : ''}/outputs/stdout/format`,
    },
    {
      regex: /^Invalid (audit\.)?HTTP output profile at (audit\.)?outputs\.http\[(\d+)\]: .+$/,
      build: (_prefix, auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/http/${index}/profile`,
    },
    {
      regex: /^Invalid (audit\.)?HTTP output format at (audit\.)?outputs\.http\[(\d+)\]: .+$/,
      build: (_prefix, auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/http/${index}/format`,
    },
    {
      regex: /^Invalid (audit\.)?HTTP output compression at (audit\.)?outputs\.http\[(\d+)\]: .+$/,
      build: (_prefix, auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/http/${index}/compression`,
    },
    {
      regex: /^Invalid OTLP output protocol at (audit\.)?outputs\.otlp\[(\d+)\]: .+$/,
      build: (auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/otlp/${index}/protocol`,
    },
    {
      regex: /^Invalid OTLP output compression at (audit\.)?outputs\.otlp\[(\d+)\]: .+$/,
      build: (auditContext, index) => `${loggingBase}${auditContext ? '/audit' : ''}/outputs/otlp/${index}/compression`,
    },
  ];

  for (const pattern of specialPatterns) {
    const match = message.match(pattern.regex);
    if (match) {
      return pattern.build(...match.slice(1));
    }
  }

  const pathMatch = message.match(
    /^((?:logging\.)?(?:audit\.)?[A-Za-z][A-Za-z0-9_-]*(?:\[[0-9]+\]|\.[A-Za-z0-9_-]+|\.[A-Za-z0-9_-]+\[[0-9]+\])*)(?= (?:must|requires|references|cannot|conflicts|only supports|and ))/,
  );
  if (!pathMatch) {
    return null;
  }

  return convertPathExpressionToPointer(pathMatch[1], scope);
}

function convertPathExpressionToPointer(pathExpression: string, scope: ConfigValidationScope): string {
  const base = scope === 'bootstrap' ? '/plugins/logging/config' : '/config';
  let expression = pathExpression;

  if (expression.startsWith('logging.')) {
    expression = expression.slice('logging.'.length);
  }

  const segments = expression
    .replace(/\[(\d+)\]/g, '/$1')
    .split('.')
    .flatMap((segment) => segment.split('/'))
    .filter(Boolean);

  return `${base}/${segments.join('/')}`.replace(/\/+/g, '/');
}

function appendPointerSegment(pointer: string, segment: string): string {
  return `${pointer === '/' ? '' : pointer}/${segment}`.replace(/\/+/g, '/');
}
