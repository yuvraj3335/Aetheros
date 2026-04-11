import type { ConfigValidationResponse } from '../types/api.js';

const CONFIG_ROOT_POINTER = '/config';

type ConfigValidationDiagnostic = ConfigValidationResponse['diagnostics'][number];

export interface ConfigValidationLineAnnotation {
  line: number;
  locations: string[];
  messages: string[];
  paths: string[];
}

export function buildJsonPointerLineMap(
  text: string,
  rootPointer = CONFIG_ROOT_POINTER,
): Map<string, number> {
  const parser = new JsonPointerLineMapParser(text.replace(/\r\n?/g, '\n'));
  return parser.parse(rootPointer);
}

export function buildConfigValidationLineAnnotations(
  text: string,
  diagnostics: readonly ConfigValidationDiagnostic[] | undefined,
): ConfigValidationLineAnnotation[] {
  if (!text.trim() || !diagnostics || diagnostics.length === 0) {
    return [];
  }

  let lineMap: Map<string, number>;
  try {
    lineMap = buildJsonPointerLineMap(text);
  } catch {
    return [];
  }
  const grouped = new Map<number, ConfigValidationLineAnnotation>();

  for (const diagnostic of diagnostics) {
    if (diagnostic.severity !== 'error') {
      continue;
    }

    const line = resolveJsonPointerLine(lineMap, diagnostic.path);
    if (line == null) {
      continue;
    }

    const current = grouped.get(line);
    if (!current) {
      grouped.set(line, {
        line,
        locations: [diagnostic.location],
        messages: [diagnostic.message],
        paths: [diagnostic.path],
      });
      continue;
    }

    if (!current.locations.includes(diagnostic.location)) {
      current.locations.push(diagnostic.location);
    }
    if (!current.messages.includes(diagnostic.message)) {
      current.messages.push(diagnostic.message);
    }
    if (!current.paths.includes(diagnostic.path)) {
      current.paths.push(diagnostic.path);
    }
  }

  return Array.from(grouped.values()).sort((left, right) => left.line - right.line);
}

function resolveJsonPointerLine(lineMap: Map<string, number>, pointer: string): number | null {
  let current = pointer.trim();
  while (current) {
    const exactLine = lineMap.get(current);
    if (exactLine != null) {
      return exactLine;
    }

    const lastSlashIndex = current.lastIndexOf('/');
    if (lastSlashIndex <= 0) {
      break;
    }
    current = current.slice(0, lastSlashIndex);
  }

  return lineMap.get(CONFIG_ROOT_POINTER) ?? 1;
}

function appendJsonPointer(pointer: string, segment: string): string {
  const escapedSegment = segment.replaceAll('~', '~0').replaceAll('/', '~1');
  return `${pointer === '/' ? '' : pointer}/${escapedSegment}`.replace(/\/+/g, '/');
}

class JsonPointerLineMapParser {
  private index = 0;

  private line = 1;

  constructor(private readonly text: string) {}

  parse(rootPointer: string): Map<string, number> {
    const lineMap = new Map<string, number>();
    this.skipWhitespace();
    this.parseValue(rootPointer, lineMap);
    this.skipWhitespace();
    return lineMap;
  }

  private parseValue(pointer: string, lineMap: Map<string, number>): void {
    this.skipWhitespace();
    if (!lineMap.has(pointer)) {
      lineMap.set(pointer, this.line);
    }

    const char = this.peek();
    if (char === '{') {
      this.parseObject(pointer, lineMap);
      return;
    }
    if (char === '[') {
      this.parseArray(pointer, lineMap);
      return;
    }
    if (char === '"') {
      this.parseString();
      return;
    }
    this.parsePrimitive();
  }

  private parseObject(pointer: string, lineMap: Map<string, number>): void {
    this.expect('{');
    this.skipWhitespace();
    if (this.peek() === '}') {
      this.advance();
      return;
    }

    while (this.index < this.text.length) {
      this.skipWhitespace();
      const key = this.parseString();
      this.skipWhitespace();
      this.expect(':');
      this.parseValue(appendJsonPointer(pointer, key), lineMap);
      this.skipWhitespace();

      const next = this.peek();
      if (next === ',') {
        this.advance();
        continue;
      }
      if (next === '}') {
        this.advance();
        return;
      }
      throw new Error(`Unexpected token ${next ?? 'EOF'} while parsing object at line ${this.line}`);
    }
  }

  private parseArray(pointer: string, lineMap: Map<string, number>): void {
    this.expect('[');
    this.skipWhitespace();
    if (this.peek() === ']') {
      this.advance();
      return;
    }

    let itemIndex = 0;
    while (this.index < this.text.length) {
      this.parseValue(appendJsonPointer(pointer, String(itemIndex)), lineMap);
      itemIndex += 1;
      this.skipWhitespace();

      const next = this.peek();
      if (next === ',') {
        this.advance();
        continue;
      }
      if (next === ']') {
        this.advance();
        return;
      }
      throw new Error(`Unexpected token ${next ?? 'EOF'} while parsing array at line ${this.line}`);
    }
  }

  private parseString(): string {
    this.expect('"');
    let value = '';

    while (this.index < this.text.length) {
      const char = this.advance();
      if (char === '"') {
        return value;
      }

      if (char === '\\') {
        value += this.parseEscapedCharacter();
        continue;
      }

      value += char;
    }

    throw new Error(`Unterminated string at line ${this.line}`);
  }

  private parseEscapedCharacter(): string {
    const escape = this.advance();
    switch (escape) {
      case '"':
      case '\\':
      case '/':
        return escape;
      case 'b':
        return '\b';
      case 'f':
        return '\f';
      case 'n':
        return '\n';
      case 'r':
        return '\r';
      case 't':
        return '\t';
      case 'u': {
        const hex = this.text.slice(this.index, this.index + 4);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) {
          throw new Error(`Invalid unicode escape at line ${this.line}`);
        }
        this.advanceCount(4);
        return String.fromCharCode(Number.parseInt(hex, 16));
      }
      default:
        throw new Error(`Invalid escape sequence at line ${this.line}`);
    }
  }

  private parsePrimitive(): void {
    while (this.index < this.text.length) {
      const char = this.peek();
      if (!char || char === ',' || char === '}' || char === ']' || /\s/.test(char)) {
        return;
      }
      this.advance();
    }
  }

  private skipWhitespace(): void {
    while (this.index < this.text.length) {
      const char = this.peek();
      if (!char || !/\s/.test(char)) {
        return;
      }
      this.advance();
    }
  }

  private expect(expected: string): void {
    const actual = this.advance();
    if (actual !== expected) {
      throw new Error(`Expected "${expected}" but found "${actual ?? 'EOF'}" at line ${this.line}`);
    }
  }

  private peek(): string | undefined {
    return this.text[this.index];
  }

  private advance(): string {
    const char = this.text[this.index] ?? '';
    this.index += 1;
    if (char === '\n') {
      this.line += 1;
    }
    return char;
  }

  private advanceCount(count: number): void {
    for (let offset = 0; offset < count; offset += 1) {
      this.advance();
    }
  }
}
