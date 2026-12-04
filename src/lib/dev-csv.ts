export const csvDelimiters = [',', ';', '\t', '|'] as const;
export type CsvDelimiter = (typeof csvDelimiters)[number];

export const delimiterName = (d: string) => (d === '\t' ? 'Tab' : d === ',' ? 'Comma' : d === ';' ? 'Semicolon' : d === '|' ? 'Pipe' : d);

export function detectDelimiter(text: string): CsvDelimiter {
  const sample = text.slice(0, 64 * 1024);
  const counts: Record<string, number[]> = {};
  for (const d of csvDelimiters) counts[d] = [];
  let line: Record<string, number> = { ',': 0, ';': 0, '\t': 0, '|': 0 };
  let quoted = false;
  let lines = 0;
  for (let i = 0; i < sample.length && lines < 20; i++) {
    const ch = sample[i];
    if (ch === '"') {
      if (quoted && sample[i + 1] === '"') i++;
      else quoted = !quoted;
    } else if (!quoted && (ch === '\n' || ch === '\r')) {
      if (ch === '\r' && sample[i + 1] === '\n') i++;
      for (const d of csvDelimiters) counts[d].push(line[d]);
      line = { ',': 0, ';': 0, '\t': 0, '|': 0 };
      lines++;
    } else if (!quoted && ch in line) line[ch]++;
  }
  if (lines < 20 && Object.values(line).some((n) => n > 0)) for (const d of csvDelimiters) counts[d].push(line[d]);
  let best: CsvDelimiter = ',';
  let bestScore = -1;
  for (const d of csvDelimiters) {
    const c = counts[d];
    if (!c.length || c[0] === 0) continue;
    const consistent = c.filter((n) => n === c[0]).length / c.length;
    const score = consistent * 1000 + c[0];
    if (score > bestScore) {
      bestScore = score;
      best = d;
    }
  }
  return best;
}

export function parseCsv(input: string, delimiter?: string): { rows: string[][]; delimiter: string } {
  const text = input.replace(/^﻿/, '');
  const d = delimiter || detectDelimiter(text);
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let i = 0;
  const n = text.length;
  let fieldStarted = false;
  while (i < n) {
    const ch = text[i];
    if (ch === '"' && !fieldStarted) {
      i++;
      fieldStarted = true;
      for (;;) {
        if (i >= n) break;
        const c = text[i];
        if (c === '"') {
          if (text[i + 1] === '"') {
            field += '"';
            i += 2;
            continue;
          }
          i++;
          break;
        }
        field += c;
        i++;
      }
      continue;
    }
    if (ch === d) {
      row.push(field);
      field = '';
      fieldStarted = false;
      i++;
      continue;
    }
    if (ch === '\n' || ch === '\r') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      fieldStarted = false;
      i += ch === '\r' && text[i + 1] === '\n' ? 2 : 1;
      continue;
    }
    field += ch;
    fieldStarted = true;
    i++;
  }
  if (fieldStarted || field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return { rows: rows.filter((r) => !(r.length === 1 && r[0] === '')), delimiter: d };
}

export function csvField(value: string, delimiter: string, quoteAll = false) {
  if (quoteAll || value.includes(delimiter) || /["\r\n]/.test(value) || /^\s|\s$/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function toCsv(rows: string[][], delimiter = ',', quoteAll = false, eol = '\r\n') {
  return rows.map((r) => r.map((v) => csvField(v, delimiter, quoteAll)).join(delimiter)).join(eol);
}
