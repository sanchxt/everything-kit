export interface JsonProblem {
  message: string;
  pos: number;
  line: number;
  column: number;
  lineText: string;
}

class Fail extends Error {
  pos: number;
  constructor(message: string, pos: number) {
    super(message);
    this.pos = pos;
  }
}

function describe(ch: string | undefined) {
  if (ch === undefined) return 'the end of the text';
  if (ch === '\n') return 'a line break';
  if (ch === '\t') return 'a tab';
  return `“${ch}”`;
}

function scan(src: string) {
  let i = 0;
  const ws = () => {
    while (i < src.length && (src[i] === ' ' || src[i] === '\t' || src[i] === '\n' || src[i] === '\r')) i++;
  };
  const value = (depth: number): void => {
    if (depth > 5000) throw new Fail('Nesting is too deep', i);
    ws();
    const ch = src[i];
    if (ch === '{') return object(depth);
    if (ch === '[') return array(depth);
    if (ch === '"') return string();
    if (ch === '-' || (ch >= '0' && ch <= '9')) return number();
    for (const word of ['true', 'false', 'null']) {
      if (src.startsWith(word, i)) {
        i += word.length;
        return;
      }
    }
    if (ch === "'") throw new Fail('Strings must use double quotes', i);
    if (ch === undefined) throw new Fail('Unexpected end of the text: a value is missing', i);
    if (ch === '}' || ch === ']') throw new Fail(`Expected a value but found ${describe(ch)}`, i);
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_$][\w$]*/.exec(src.slice(i, i + 40));
      const word = m ? m[0] : ch;
      if (['undefined', 'NaN', 'Infinity'].includes(word)) throw new Fail(`${word} is not allowed in JSON`, i);
      throw new Fail(`Unexpected word “${word}”. Text values need double quotes`, i);
    }
    throw new Fail(`Unexpected ${describe(ch)}`, i);
  };
  const object = (depth: number) => {
    i++;
    ws();
    if (src[i] === '}') {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (src[i] === '}') throw new Fail('Trailing comma before “}”', i);
      if (src[i] !== '"') {
        if (src[i] === "'") throw new Fail('Keys must use double quotes', i);
        if (src[i] !== undefined && /[A-Za-z_$]/.test(src[i])) throw new Fail('Keys must be in double quotes', i);
        throw new Fail(`Expected a key in double quotes but found ${describe(src[i])}`, i);
      }
      string();
      ws();
      if (src[i] !== ':') throw new Fail(`Expected “:” after the key but found ${describe(src[i])}`, i);
      i++;
      value(depth + 1);
      ws();
      if (src[i] === ',') {
        i++;
        continue;
      }
      if (src[i] === '}') {
        i++;
        return;
      }
      throw new Fail(`Expected “,” or “}” but found ${describe(src[i])}`, i);
    }
  };
  const array = (depth: number) => {
    i++;
    ws();
    if (src[i] === ']') {
      i++;
      return;
    }
    for (;;) {
      ws();
      if (src[i] === ']') throw new Fail('Trailing comma before “]”', i);
      value(depth + 1);
      ws();
      if (src[i] === ',') {
        i++;
        continue;
      }
      if (src[i] === ']') {
        i++;
        return;
      }
      throw new Fail(`Expected “,” or “]” but found ${describe(src[i])}`, i);
    }
  };
  const string = () => {
    const start = i;
    i++;
    for (;;) {
      const ch = src[i];
      if (ch === undefined) throw new Fail('This string is never closed', start);
      if (ch === '"') {
        i++;
        return;
      }
      if (ch === '\n' || ch === '\r') throw new Fail('Line break inside a string (use \\n)', i);
      if (ch < ' ') throw new Fail('Control character inside a string', i);
      if (ch === '\\') {
        const e = src[i + 1];
        if (e === 'u') {
          if (!/^[0-9a-fA-F]{4}$/.test(src.slice(i + 2, i + 6))) throw new Fail('Bad \\u escape: it needs four hex digits', i);
          i += 6;
          continue;
        }
        if (e === undefined || !'"\\/bfnrt'.includes(e)) throw new Fail(`Invalid escape “\\${e ?? ''}”`, i);
        i += 2;
        continue;
      }
      i++;
    }
  };
  const number = () => {
    const m = /^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?/.exec(src.slice(i, i + 400));
    if (!m) throw new Fail('Invalid number', i);
    const next = src[i + m[0].length];
    if (next !== undefined && /[0-9.eExX]/.test(next)) throw new Fail('Invalid number (no leading zeros, hex or trailing dots)', i);
    i += m[0].length;
  };
  value(0);
  ws();
  if (i < src.length) throw new Fail(`Unexpected ${describe(src[i])} after the end of the JSON`, i);
}

export function locate(src: string, pos: number) {
  const before = src.slice(0, pos);
  const line = before.split('\n').length;
  const lineStart = before.lastIndexOf('\n') + 1;
  let lineEnd = src.indexOf('\n', pos);
  if (lineEnd < 0) lineEnd = src.length;
  return { line, column: pos - lineStart + 1, lineText: src.slice(lineStart, lineEnd).replace(/\r$/, '') };
}

export function findJsonProblem(src: string): JsonProblem {
  try {
    scan(src);
  } catch (e) {
    if (e instanceof Fail) return { message: e.message, pos: e.pos, ...locate(src, e.pos) };
  }
  return { message: 'This is not valid JSON', pos: 0, ...locate(src, 0) };
}

export type JsonResult = { ok: true; value: unknown } | { ok: false; problem: JsonProblem };

export function parseJson(src: string): JsonResult {
  const text = src.replace(/^﻿/, '');
  try {
    return { ok: true, value: JSON.parse(text) };
  } catch {
    return { ok: false, problem: findJsonProblem(text) };
  }
}

export function caretLines(p: JsonProblem, width = 90) {
  const text = p.lineText;
  let start = 0;
  if (p.column > width - 10) start = p.column - Math.floor(width / 2);
  const shown = text.slice(start, start + width);
  const prefix = shown.slice(0, Math.max(0, p.column - 1 - start)).replace(/[^\t]/g, ' ');
  return { text: (start > 0 ? '…' : '') + shown + (start + width < text.length ? '…' : ''), caret: (start > 0 ? ' ' : '') + prefix + '^' };
}

export function sortKeysDeep(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(sortKeysDeep);
  if (v && typeof v === 'object') {
    const out: Record<string, unknown> = {};
    for (const k of Object.keys(v).sort()) out[k] = sortKeysDeep((v as Record<string, unknown>)[k]);
    return out;
  }
  return v;
}

export function jsonStats(v: unknown) {
  let keys = 0;
  let values = 0;
  let depth = 0;
  const stack: [unknown, number][] = [[v, 1]];
  while (stack.length) {
    const [x, d] = stack.pop()!;
    values++;
    if (x && typeof x === 'object') {
      if (d > depth) depth = d;
      if (Array.isArray(x)) for (const y of x) stack.push([y, d + 1]);
      else
        for (const [, y] of Object.entries(x)) {
          keys++;
          stack.push([y, d + 1]);
        }
    }
  }
  return { keys, values, depth };
}
