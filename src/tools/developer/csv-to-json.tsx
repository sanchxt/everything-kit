import { useDeferredValue, useMemo, useState } from 'react';
import { Actions, Check, CopyButton, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob } from '../../components/ui';
import { baseName } from '../../lib/files';
import { delimiterName, parseCsv } from '../../lib/dev-csv';
import '../../styles/dev.css';

type Shape = 'objects' | 'arrays';
type Indent = '2' | '4' | 'tab' | 'min';
type Delim = 'auto' | ',' | ';' | '\t' | '|';

const sample = `id,name,email,active,score,notes
1,Ana Silva,ana@example.com,true,92.5,"Likes ""quoted"" text"
2,Ben Okafor,ben@example.com,false,78,
3,Chen Wei,chen@example.com,true,,"Line one
line two"`;

function convert(v: string): unknown {
  if (v === 'true' || v === 'TRUE' || v === 'True') return true;
  if (v === 'false' || v === 'FALSE' || v === 'False') return false;
  if (v === 'null' || v === 'NULL') return null;
  if (/^-?(0|[1-9]\d*)(\.\d+)?([eE][+-]?\d+)?$/.test(v)) {
    const n = Number(v);
    if (Number.isFinite(n) && (Number.isSafeInteger(n) || !/^-?\d+$/.test(v))) return n;
  }
  return v;
}

function headersFrom(row: string[], width: number) {
  const seen = new Map<string, number>();
  const out: string[] = [];
  for (let i = 0; i < width; i++) {
    let h = (row[i] ?? '').trim() || `column_${i + 1}`;
    const n = seen.get(h) ?? 0;
    seen.set(h, n + 1);
    if (n) h = `${h}_${n + 1}`;
    out.push(h);
  }
  return out;
}

export default function CsvToJson() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('data');
  const [header, setHeader] = useState(true);
  const [types, setTypes] = useState(true);
  const [shape, setShape] = useState<Shape>('objects');
  const [indent, setIndent] = useState<Indent>('2');
  const [delim, setDelim] = useState<Delim>('auto');
  const [error, setError] = useState('');
  const input = useDeferredValue(text);

  const parsed = useMemo(() => (input.trim() ? parseCsv(input, delim === 'auto' ? undefined : delim) : null), [input, delim]);

  const result = useMemo(() => {
    if (!parsed) return null;
    const rows = parsed.rows;
    const width = rows.reduce((m, r) => Math.max(m, r.length), 0);
    const cols = header && rows.length ? headersFrom(rows[0], width) : Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    const body = header ? rows.slice(1) : rows;
    const cell = (v: string | undefined) => (v === undefined ? (types ? null : '') : types ? convert(v) : v);
    const data =
      shape === 'objects'
        ? body.map((r) => {
            const o: Record<string, unknown> = {};
            cols.forEach((c, i) => (o[c] = cell(r[i])));
            return o;
          })
        : (header ? [cols, ...body] : body).map((r, ri) => (header && ri === 0 ? r : Array.from({ length: width }, (_, i) => cell(r[i]))));
    const json = JSON.stringify(data, null, indent === 'min' ? undefined : indent === 'tab' ? '\t' : Number(indent));
    const ragged = body.some((r) => r.length !== width);
    return { cols, body, json, width, ragged };
  }, [parsed, header, types, shape, indent]);

  const load = async (f: File) => {
    setError('');
    try {
      setText(await f.text());
      setName(baseName(f.name) || 'data');
    } catch {
      setError('This file could not be read.');
    }
  };

  return (
    <div className="stack">
      <Field label="CSV">
        <textarea className="textarea code" style={{ minHeight: 220 }} value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} placeholder="Paste CSV here" />
      </Field>
      <Dropzone compact accept=".csv,.tsv,.txt,text/csv,text/plain" label="Open a CSV or TSV file" hint="Read in your browser, never uploaded" onFiles={(f) => load(f[0])} />
      {error && <Notice tone="error">{error}</Notice>}

      <div className="row">
        <Segmented label="Delimiter" value={delim} onChange={setDelim} options={[{ value: 'auto', label: 'Auto' }, { value: ',', label: ',' }, { value: ';', label: ';' }, { value: '\t', label: 'Tab' }, { value: '|', label: '|' }]} />
        <Segmented label="Output" value={shape} onChange={setShape} options={[{ value: 'objects', label: 'Array of objects' }, { value: 'arrays', label: 'Array of arrays' }]} />
        <Segmented label="Indent" value={indent} onChange={setIndent} options={[{ value: '2', label: '2' }, { value: '4', label: '4' }, { value: 'tab', label: 'Tab' }, { value: 'min', label: 'Minified' }]} />
      </div>
      <div className="actions">
        <Check checked={header} onChange={setHeader}>First row is the header</Check>
        <Check checked={types} onChange={setTypes}>Convert numbers, true/false and null</Check>
      </div>

      {parsed && result && (
        <>
          <Stats>
            <Stat label="Rows" value={result.body.length.toLocaleString()} />
            <Stat label="Columns" value={result.width} />
            <Stat label="Delimiter" value={delimiterName(parsed.delimiter)} />
          </Stats>
          {result.ragged && <Notice>Some rows have fewer or more fields than others. Missing fields are {types ? 'null' : 'empty'}.</Notice>}

          {result.body.length > 0 && (
            <div className="stack tight">
              <span className="result-label">Preview (first {Math.min(10, result.body.length)} rows)</span>
              <div className="scroll-x">
                <table className="dev-table">
                  <thead>
                    <tr>
                      <th className="num">#</th>
                      {result.cols.map((c, i) => (
                        <th key={i}>{c}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.body.slice(0, 10).map((r, i) => (
                      <tr key={i}>
                        <td className="num">{i + 1}</td>
                        {result.cols.map((_, j) => (
                          <td key={j}>{r[j] ?? <span className="muted">–</span>}</td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          <Field label="JSON">
            <textarea className="textarea code" style={{ minHeight: 260 }} value={result.json} readOnly spellCheck={false} />
          </Field>
          <Actions>
            <CopyButton text={result.json} />
            <button type="button" className="btn ghost" onClick={() => downloadBlob(new Blob([result.json], { type: 'application/json' }), `${name}.json`)}>Download .json</button>
          </Actions>
        </>
      )}
    </div>
  );
}
