import { useDeferredValue, useMemo, useState } from 'react';
import { Actions, Check, CopyButton, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob } from '../../components/ui';
import { baseName } from '../../lib/files';
import { toCsv } from '../../lib/dev-csv';
import { parseJson } from '../../lib/dev-json';
import '../../styles/dev.css';

type Delim = ',' | ';' | '\t' | '|';

const sample = `[
  { "id": 1, "name": "Ana Silva", "address": { "city": "Lisbon", "zip": "1100" }, "tags": ["admin", "beta"] },
  { "id": 2, "name": "Ben Okafor", "address": { "city": "Lagos" }, "active": true },
  { "id": 3, "name": "Chen Wei", "email": "chen@example.com" }
]`;

function cellText(v: unknown): string {
  if (v === null || v === undefined) return '';
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean' || typeof v === 'bigint') return String(v);
  return JSON.stringify(v);
}

function flatten(v: unknown, prefix: string, out: Map<string, string>) {
  if (v && typeof v === 'object' && !Array.isArray(v)) {
    const entries = Object.entries(v);
    if (!entries.length && prefix) out.set(prefix, '');
    for (const [k, x] of entries) flatten(x, prefix ? `${prefix}.${k}` : k, out);
  } else out.set(prefix || 'value', cellText(v));
}

type Table = { header: string[] | null; rows: string[][]; note?: string } | { error: string };

function tabulate(value: unknown): Table {
  let list: unknown[];
  let note: string | undefined;
  if (Array.isArray(value)) list = value;
  else if (value && typeof value === 'object') {
    const arrays = Object.entries(value).filter(([, v]) => Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && !Array.isArray(x)));
    if (arrays.length === 1 && Object.keys(value).length <= 3) {
      list = arrays[0][1] as unknown[];
      note = `Using the “${arrays[0][0]}” array inside the object.`;
    } else {
      list = [value];
      note = 'The input is a single object, so the CSV has one row.';
    }
  } else return { error: 'Expected an array of objects, like [{"a": 1}, {"a": 2}].' };
  if (!list.length) return { error: 'The array is empty, so there is nothing to convert.' };
  if (list.every(Array.isArray)) return { header: null, rows: (list as unknown[][]).map((r) => r.map(cellText)), note: 'Each inner array became one row.' };
  const keys: string[] = [];
  const seen = new Set<string>();
  const flat = list.map((item) => {
    const m = new Map<string, string>();
    flatten(item, '', m);
    for (const k of m.keys())
      if (!seen.has(k)) {
        seen.add(k);
        keys.push(k);
      }
    return m;
  });
  return { header: keys, rows: flat.map((m) => keys.map((k) => m.get(k) ?? '')), note };
}

export default function JsonToCsv() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('data');
  const [delim, setDelim] = useState<Delim>(',');
  const [quoteAll, setQuoteAll] = useState(false);
  const [withHeader, setWithHeader] = useState(true);
  const [bom, setBom] = useState(false);
  const [loadError, setLoadError] = useState('');
  const input = useDeferredValue(text);

  const parsed = useMemo(() => (input.trim() ? parseJson(input) : null), [input]);
  const table = useMemo<Table | null>(() => (parsed?.ok ? tabulate(parsed.value) : null), [parsed]);
  const csv = useMemo(() => {
    if (!table || 'error' in table) return '';
    const all = table.header && withHeader ? [table.header, ...table.rows] : table.rows;
    return toCsv(all, delim, quoteAll);
  }, [table, delim, quoteAll, withHeader]);

  const load = async (f: File) => {
    setLoadError('');
    try {
      setText(await f.text());
      setName(baseName(f.name) || 'data');
    } catch {
      setLoadError('This file could not be read.');
    }
  };

  const ok = table && !('error' in table) ? table : null;
  const cols = ok ? (ok.header ?? Array.from({ length: ok.rows.reduce((m, r) => Math.max(m, r.length), 0) }, (_, i) => `${i + 1}`)) : [];

  return (
    <div className="stack">
      <Field label="JSON">
        <textarea className="textarea code" style={{ minHeight: 220 }} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder='[{"name": "Ana", "age": 31}]' />
      </Field>
      <Dropzone compact accept=".json,application/json,text/plain" label="Open a .json file" hint="Read in your browser, never uploaded" onFiles={(f) => load(f[0])} />
      {loadError && <Notice tone="error">{loadError}</Notice>}

      {parsed && !parsed.ok && (
        <Notice tone="error">
          Invalid JSON at line {parsed.problem.line}, column {parsed.problem.column}: {parsed.problem.message}.
        </Notice>
      )}
      {table && 'error' in table && <Notice tone="error">{table.error}</Notice>}

      <div className="row">
        <Segmented label="Delimiter" value={delim} onChange={setDelim} options={[{ value: ',', label: 'Comma' }, { value: ';', label: 'Semicolon' }, { value: '\t', label: 'Tab' }, { value: '|', label: 'Pipe' }]} />
      </div>
      <div className="actions">
        <Check checked={withHeader} onChange={setWithHeader}>Header row</Check>
        <Check checked={quoteAll} onChange={setQuoteAll}>Quote every field</Check>
        <Check checked={bom} onChange={setBom}>Add BOM for Excel</Check>
      </div>
      <p className="small muted">Nested objects become dot keys like address.city. Arrays are kept as JSON text.</p>

      {ok && (
        <>
          {ok.note && <Notice>{ok.note}</Notice>}
          <Stats>
            <Stat label="Rows" value={ok.rows.length.toLocaleString()} />
            <Stat label="Columns" value={cols.length} />
          </Stats>
          <div className="stack tight">
            <span className="result-label">Preview (first {Math.min(10, ok.rows.length)} rows)</span>
            <div className="scroll-x">
              <table className="dev-table">
                <thead>
                  <tr>
                    <th className="num">#</th>
                    {cols.map((c, i) => (
                      <th key={i}>{c}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {ok.rows.slice(0, 10).map((r, i) => (
                    <tr key={i}>
                      <td className="num">{i + 1}</td>
                      {cols.map((_, j) => (
                        <td key={j}>{r[j] ? r[j] : <span className="muted">–</span>}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
          <Field label="CSV">
            <textarea className="textarea code" style={{ minHeight: 200 }} value={csv} readOnly spellCheck={false} />
          </Field>
          <Actions>
            <CopyButton text={csv} />
            <button
              type="button"
              className="btn ghost"
              disabled={!csv}
              onClick={() => downloadBlob(new Blob([bom ? '﻿' : '', csv, '\r\n'], { type: delim === '\t' ? 'text/tab-separated-values' : 'text/csv' }), `${name}.${delim === '\t' ? 'tsv' : 'csv'}`)}
            >
              Download .{delim === '\t' ? 'tsv' : 'csv'}
            </button>
          </Actions>
        </>
      )}
    </div>
  );
}
