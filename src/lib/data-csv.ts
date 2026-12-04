import { detectDelimiter, toCsv } from './dev-csv';

export interface Table {
  cols: string[];
  rows: string[][];
}

export function parseDelimited(input: string, delimiter?: string): { rows: string[][]; delimiter: string } {
  const text = input.charCodeAt(0) === 0xfeff ? input.slice(1) : input;
  const d = delimiter || detectDelimiter(text);
  const rows: string[][] = [];
  const n = text.length;
  let row: string[] = [];
  let i = 0;
  while (i < n) {
    let k: number;
    if (text.charCodeAt(i) === 34) {
      let value = '';
      let j = i + 1;
      for (;;) {
        const q = text.indexOf('"', j);
        if (q < 0) {
          value += text.slice(j);
          j = n;
          break;
        }
        value += text.slice(j, q);
        if (text.charCodeAt(q + 1) === 34) {
          value += '"';
          j = q + 2;
          continue;
        }
        j = q + 1;
        break;
      }
      k = j;
      while (k < n) {
        const c = text[k];
        if (c === d || c === '\n' || c === '\r') break;
        k++;
      }
      if (k > j) value += text.slice(j, k);
      row.push(value);
    } else {
      k = i;
      while (k < n) {
        const c = text[k];
        if (c === d || c === '\n' || c === '\r') break;
        k++;
      }
      row.push(text.slice(i, k));
    }
    i = k;
    if (i >= n) {
      rows.push(row);
      row = [];
      break;
    }
    if (text[i] === d) {
      i++;
      if (i >= n) {
        row.push('');
        rows.push(row);
        row = [];
      }
      continue;
    }
    rows.push(row);
    row = [];
    i += text[i] === '\r' && text[i + 1] === '\n' ? 2 : 1;
  }
  return { rows: rows.filter((r) => !(r.length === 1 && r[0] === '')), delimiter: d };
}

export function tableFrom(rows: string[][], header: boolean): Table {
  const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
  const cols = Array.from({ length: width }, (_, i) => (header ? (rows[0]?.[i] ?? '').trim() : '') || `Column ${i + 1}`);
  return { cols, rows: header ? rows.slice(1) : rows };
}

const looseNumber = /^\s*[-+]?(\d+\.?\d*|\.\d+)([eE][-+]?\d+)?\s*$/;
const strictNumber = /^-?(0|[1-9]\d*)(\.\d+)?([eE][-+]?\d+)?$/;

export const toNumber = (s: string) => (looseNumber.test(s) ? Number(s) : NaN);
export const isStrictNumber = (s: string) => strictNumber.test(s);

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });

export function sortIndex(rows: string[][], index: number[], col: number, dir: 1 | -1) {
  const n = rows.length;
  const nums = new Float64Array(n);
  const strs: string[] = new Array(n);
  const kind = new Uint8Array(n);
  for (const r of index) {
    const v = rows[r][col] ?? '';
    if (!v.trim()) kind[r] = 2;
    else {
      const x = toNumber(v);
      if (Number.isNaN(x)) {
        kind[r] = 1;
        strs[r] = v;
      } else nums[r] = x;
    }
  }
  return index.slice().sort((a, b) => {
    const ka = kind[a];
    const kb = kind[b];
    if (ka === 2 || kb === 2) return ka === kb ? 0 : ka === 2 ? 1 : -1;
    if (ka !== kb) return (ka - kb) * dir;
    return (ka === 0 ? nums[a] - nums[b] : collator.compare(strs[a], strs[b])) * dir;
  });
}

const lowered = new WeakMap<string[], string>();
export function rowText(row: string[]) {
  let s = lowered.get(row);
  if (s === undefined) {
    s = row.join('\u0000').toLowerCase();
    lowered.set(row, s);
  }
  return s;
}

export function cellMatcher(raw: string): ((v: string) => boolean) | null {
  const q = raw.trim();
  if (!q) return null;
  const m = /^(>=|<=|>|<|!=|=|!)\s*(.*)$/.exec(q);
  if (m) {
    const [, op, rest] = m;
    const target = rest.toLowerCase();
    const num = toNumber(rest);
    if ((op === '>' || op === '<' || op === '>=' || op === '<=') && !Number.isNaN(num)) {
      return (v) => {
        const x = toNumber(v);
        if (Number.isNaN(x)) return false;
        return op === '>' ? x > num : op === '<' ? x < num : op === '>=' ? x >= num : x <= num;
      };
    }
    if (op === '=') return (v) => v.trim().toLowerCase() === target;
    if (op === '!=') return (v) => v.trim().toLowerCase() !== target;
    if (op === '!') return (v) => !v.toLowerCase().includes(target);
  }
  const t = q.toLowerCase();
  return (v) => v.toLowerCase().includes(t);
}

export function filterIndex(rows: string[][], query: string, colFilters: string[]) {
  const q = query.trim().toLowerCase();
  const matchers = colFilters.map((f, i) => [i, cellMatcher(f)] as const).filter((x): x is readonly [number, (v: string) => boolean] => !!x[1]);
  const out: number[] = [];
  for (let r = 0; r < rows.length; r++) {
    const row = rows[r];
    if (q && !rowText(row).includes(q)) continue;
    let ok = true;
    for (const [c, m] of matchers) {
      if (!m(row[c] ?? '')) {
        ok = false;
        break;
      }
    }
    if (ok) out.push(r);
  }
  return out;
}

export interface ColumnStats {
  count: number;
  empty: number;
  unique: number;
  numeric: { min: number; max: number; mean: number; sum: number } | null;
}

export function columnStats(rows: string[][], index: number[], col: number): ColumnStats {
  const seen = new Set<string>();
  let empty = 0;
  let numeric = true;
  let nums = 0;
  let min = Infinity;
  let max = -Infinity;
  let sum = 0;
  for (const r of index) {
    const v = rows[r][col] ?? '';
    if (!v.trim()) {
      empty++;
      continue;
    }
    seen.add(v);
    if (numeric) {
      const x = toNumber(v);
      if (Number.isNaN(x)) numeric = false;
      else {
        nums++;
        sum += x;
        if (x < min) min = x;
        if (x > max) max = x;
      }
    }
  }
  return { count: index.length, empty, unique: seen.size, numeric: numeric && nums > 0 ? { min, max, sum, mean: sum / nums } : null };
}

const rowKey = (row: string[], width: number) => {
  let s = '';
  for (let i = 0; i < width; i++) s += (row[i] ?? '') + '\u0000';
  return s;
};

export function removeDuplicates(t: Table) {
  const seen = new Set<string>();
  const rows = t.rows.filter((r) => {
    const k = rowKey(r, t.cols.length);
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return { table: { cols: t.cols, rows }, count: t.rows.length - rows.length };
}

export function trimCells(t: Table) {
  let count = 0;
  const rows = t.rows.map((r) => {
    let copy: string[] | null = null;
    for (let i = 0; i < r.length; i++) {
      const v = r[i];
      const tv = v.trim();
      if (tv !== v) {
        copy ??= r.slice();
        copy[i] = tv;
        count++;
      }
    }
    return copy ?? r;
  });
  const cols = t.cols.map((c) => c.trim() || c);
  return { table: { cols, rows }, count };
}

export function removeEmptyRows(t: Table) {
  const rows = t.rows.filter((r) => r.some((v) => v.trim() !== ''));
  return { table: { cols: t.cols, rows }, count: t.rows.length - rows.length };
}

export type ExportFormat = 'csv' | 'tsv' | 'json' | 'md' | 'sql' | 'html';
export type QuoteStyle = 'double' | 'backtick' | 'bracket';

export interface ExportOptions {
  header: boolean;
  typed: boolean;
  table: string;
  quote: QuoteStyle;
  nulls: boolean;
  batch: number;
}

export const exportExt: Record<ExportFormat, string> = { csv: 'csv', tsv: 'tsv', json: 'json', md: 'md', sql: 'sql', html: 'html' };
export const exportMime: Record<ExportFormat, string> = { csv: 'text/csv', tsv: 'text/tab-separated-values', json: 'application/json', md: 'text/markdown', sql: 'application/sql', html: 'text/html' };

function numericColumns(cols: string[], rows: string[][]) {
  return cols.map((_, c) => {
    let any = false;
    for (const r of rows) {
      const v = r[c] ?? '';
      if (v === '') continue;
      if (!strictNumber.test(v)) return false;
      any = true;
    }
    return any;
  });
}

function uniqueKeys(cols: string[]) {
  const seen = new Map<string, number>();
  return cols.map((c) => {
    const n = seen.get(c) ?? 0;
    seen.set(c, n + 1);
    return n ? `${c}_${n + 1}` : c;
  });
}

const escapeHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const escapeMd = (s: string) => s.replace(/\\/g, '\\\\').replace(/\|/g, '\\|').replace(/\r?\n/g, '<br>');

export function quoteIdent(name: string, quote: QuoteStyle) {
  if (quote === 'backtick') return '`' + name.replace(/`/g, '``') + '`';
  if (quote === 'bracket') return '[' + name.replace(/]/g, ']]') + ']';
  return '"' + name.replace(/"/g, '""') + '"';
}

export function sqlString(v: string, quote: QuoteStyle) {
  const body = quote === 'backtick' ? v.replace(/\\/g, '\\\\').replace(/'/g, "''") : v.replace(/'/g, "''");
  return `'${body}'`;
}

export function exportTable(format: ExportFormat, cols: string[], rows: string[][], o: ExportOptions): string {
  const width = cols.length;
  const cells = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? '');
  if (format === 'csv' || format === 'tsv') {
    const d = format === 'csv' ? ',' : '\t';
    const body = rows.map(cells);
    return toCsv(o.header ? [cols, ...body] : body, d, false, '\n');
  }
  const numeric = o.typed || format === 'sql' || format === 'md' ? numericColumns(cols, rows) : [];
  if (format === 'json') {
    const keys = uniqueKeys(cols);
    const out = rows.map((r) => {
      const obj: Record<string, unknown> = {};
      for (let i = 0; i < width; i++) {
        const v = r[i] ?? '';
        obj[keys[i]] = o.typed ? (v === '' && o.nulls ? null : strictNumber.test(v) ? Number(v) : v === 'true' ? true : v === 'false' ? false : v) : v;
      }
      return obj;
    });
    return JSON.stringify(out, null, 2);
  }
  if (format === 'md') {
    const line = (vals: string[]) => `| ${vals.map(escapeMd).join(' | ')} |`;
    return [line(cols), `| ${cols.map((_, i) => (numeric[i] ? '---:' : '---')).join(' | ')} |`, ...rows.map((r) => line(cells(r)))].join('\n');
  }
  if (format === 'html') {
    const cell = (tag: string, v: string) => `<${tag}>${escapeHtml(v).replace(/\r?\n/g, '<br>')}</${tag}>`;
    const head = `  <thead>\n    <tr>${cols.map((c) => cell('th', c)).join('')}</tr>\n  </thead>`;
    const body = rows.map((r) => `    <tr>${cells(r).map((v) => cell('td', v)).join('')}</tr>`).join('\n');
    return `<table>\n${head}\n  <tbody>\n${body}\n  </tbody>\n</table>`;
  }
  const table = (o.table.trim() || 'data').split('.').map((p) => quoteIdent(p.trim(), o.quote)).join('.');
  const names = cols.map((c) => quoteIdent(c, o.quote)).join(', ');
  const value = (v: string, i: number) => (v === '' && o.nulls ? 'NULL' : numeric[i] && v !== '' ? v : sqlString(v, o.quote));
  const tuple = (r: string[]) => `(${cells(r).map(value).join(', ')})`;
  const head = `INSERT INTO ${table} (${names}) VALUES`;
  if (o.batch <= 1) return rows.map((r) => `${head} ${tuple(r)};`).join('\n');
  const out: string[] = [];
  for (let i = 0; i < rows.length; i += o.batch) out.push(`${head}\n  ${rows.slice(i, i + o.batch).map(tuple).join(',\n  ')};`);
  return out.join('\n\n');
}
