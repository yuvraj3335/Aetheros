const VAR_DECLARATION_PATTERN = /\bvar(?=\s+[A-Za-z_$])/g;

export function normalizeOperatorUiScript(script: string): string {
  return script.replace(VAR_DECLARATION_PATTERN, 'let').trim();
}
