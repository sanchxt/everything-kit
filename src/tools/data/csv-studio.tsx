import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Actions, Busy, Check, Dropzone, Field, Notice, Segmented, Stat, Stats, downloadBlob } from '../../components/ui';
import { baseName } from '../../lib/files';
import { delimiterName } from '../../lib/dev-csv';
import {
  columnStats,
  exportExt,
  exportMime,
  exportTable,
  filterIndex,
  parseDelimited,
  removeDuplicates,
  removeEmptyRows,
  sortIndex,
  tableFrom,
  toNumber,
  trimCells,
  type ExportFormat,
  type QuoteStyle,
  type Table,
} from '../../lib/data-csv';
import { useScrollBox } from '../../lib/data-ui';
import '../../styles/data.css';

type Delim = 'auto' | ',' | ';' | '\t' | '|';
type Sort = { col: number; dir: 1 | -1 } | null;
type Cell = { row: number; col: number };

const ROW = 32;
const HEAD = 70;
const GUTTER = 64;
const OVERSCAN = 6;

const sample = `id,name,city,joined,score,notes
1,Ana Silva,Lisbon,2023-04-12,92.5,"Likes ""quoted"" text"
2,Ben Okafor,Lagos,2022-11-03,78,
3,Chen Wei,Shanghai,2024-01-20,88,"Line one
line two"
4,Dara Novak,Prague,2023-07-08,61.25,"Commas, inside, quotes"
5,Eli Haddad,Beirut,2021-09-30,95,
3,Chen Wei,Shanghai,2024-01-20,88,"Line one
line two"
6,  Femi Adeyemi  ,Abuja,2024-03-15,70,  padded
7,Gina Rossi,Milan,2022-05-27,84,`;

const formats: { value: ExportFormat; label: string }[] = [
  { value: 'csv', label: 'CSV' },
  { value: 'tsv', label: 'TSV' },
  { value: 'json', label: 'JSON' },
  { value: 'md', label: 'Markdown' },
  { value: 'sql', label: 'SQL' },
  { value: 'html', label: 'HTML' },
];

function widthsFor(t: Table) {
  const step = Math.max(1, Math.floor(t.rows.length / 800));
  return t.cols.map((c, i) => {
    let len = c.length + 3;
    for (let r = 0; r < t.rows.length; r += r < 200 ? 1 : step) {
      const v = t.rows[r][i];
      if (v && v.length > len) len = v.length;
    }
    return Math.round(Math.min(320, Math.max(84, len * 7.8 + 26)));
  });
}

const fmt = (n: number) => (Number.isInteger(n) ? n.toLocaleString() : n.toLocaleString(undefined, { maximumFractionDigits: 4 }));

export default function CsvStudio() {
  const [source, setSource] = useState<{ text: string; name: string } | null>(null);
  const [paste, setPaste] = useState('');
  const [delim, setDelim] = useState<Delim>('auto');
  const [detected, setDetected] = useState(',');
  const [header, setHeader] = useState(true);
  const [data, setData] = useState<Table | null>(null);
  const [history, setHistory] = useState<Table[]>([]);
  const [version, setVersion] = useState(0);
  const [sort, setSort] = useState<Sort>(null);
  const [query, setQuery] = useState('');
  const [colFilters, setColFilters] = useState<string[]>([]);
  const [active, setActive] = useState<Cell>({ row: 0, col: 0 });
  const [draft, setDraft] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [rename, setRename] = useState('');

  const [format, setFormat] = useState<ExportFormat>('csv');
  const [tableName, setTableName] = useState('data');
  const [quote, setQuote] = useState<QuoteStyle>('double');
  const [nulls, setNulls] = useState(true);
  const [typed, setTyped] = useState(true);
  const [grouped, setGrouped] = useState(false);
  const [includeHeader, setIncludeHeader] = useState(true);

  const dataRef = useRef(data);
  dataRef.current = data;
  const grid = useScrollBox<HTMLDivElement>();

  const dq = useDeferredValue(query);
  const dcf = useDeferredValue(colFilters);

  const view = useMemo(() => {
    const t = dataRef.current;
    if (!t) return [];
    let idx = filterIndex(t.rows, dq, dcf);
    if (sort && sort.col < t.cols.length) idx = sortIndex(t.rows, idx, sort.col, sort.dir);
    return idx;
  }, [version, sort, dq, dcf]);

  const widths = useMemo(() => (data ? widthsFor(data) : []), [version, data?.cols.length]);
  const lefts = useMemo(() => {
    const out = [0];
    for (const w of widths) out.push(out[out.length - 1] + w);
    return out;
  }, [widths]);

  const open = (text: string, name: string, d: Delim = delim, h = header) => {
    setBusy(true);
    setError('');
    setTimeout(() => {
      try {
        const parsed = parseDelimited(text, d === 'auto' ? undefined : d);
        const t = tableFrom(parsed.rows, h);
        if (!t.cols.length) {
          setError('No rows were found in this text.');
          setBusy(false);
          return;
        }
        setSource({ text, name });
        setDetected(parsed.delimiter);
        setData(t);
        setHistory([]);
        setSort(null);
        setQuery('');
        setColFilters(t.cols.map(() => ''));
        setActive({ row: 0, col: 0 });
        setDraft(null);
        setMessage('');
        setVersion((v) => v + 1);
        setTableName(baseName(name).replace(/[^\w]+/g, '_').replace(/^_+|_+$/g, '') || 'data');
      } catch {
        setError('This text could not be read as CSV.');
      }
      setBusy(false);
    }, 16);
  };

  const loadFile = async (f: File) => {
    try {
      open(await f.text(), f.name);
    } catch {
      setError('This file could not be read.');
    }
  };

  const change = (next: Table, structural = true, note = '') => {
    if (!data) return;
    setHistory((h) => [...h.slice(-29), data]);
    setData(next);
    if (structural) setVersion((v) => v + 1);
    setMessage(note);
  };

  const undo = () => {
    const prev = history[history.length - 1];
    if (!prev) return;
    setHistory((h) => h.slice(0, -1));
    if (prev.cols.length !== data?.cols.length) {
      setColFilters(prev.cols.map(() => ''));
      setSort(null);
    }
    setData(prev);
    setVersion((v) => v + 1);
    setDraft(null);
    setMessage('Undone.');
  };

  const col = data ? Math.min(active.col, data.cols.length - 1) : 0;
  useEffect(() => setRename(data?.cols[col] ?? ''), [col, data?.cols]);

  const stats = useMemo(() => (data && data.cols.length ? columnStats(data.rows, view, col) : null), [data, view, col]);

  const filtering = !!query.trim() || colFilters.some((f) => f.trim());

  const scrollTo = (cell: Cell) => {
    const el = grid.ref.current;
    if (!el) return;
    const top = cell.row * ROW;
    const visibleH = el.clientHeight - HEAD;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW > el.scrollTop + visibleH) el.scrollTop = top + ROW - visibleH;
    const x = lefts[cell.col] ?? 0;
    const w = widths[cell.col] ?? 0;
    const visibleW = el.clientWidth - GUTTER;
    if (x < el.scrollLeft) el.scrollLeft = x;
    else if (x + w > el.scrollLeft + visibleW) el.scrollLeft = x + w - visibleW;
  };

  const move = (cell: Cell) => {
    if (!data) return;
    const next = { row: Math.max(0, Math.min(view.length - 1, cell.row)), col: Math.max(0, Math.min(data.cols.length - 1, cell.col)) };
    setActive(next);
    scrollTo(next);
  };

  const focusGrid = () => requestAnimationFrame(() => grid.ref.current?.focus({ preventScroll: true }));

  const commit = (value: string, then?: Cell) => {
    setDraft(null);
    if (data && view.length) {
      const ri = view[active.row];
      const old = data.rows[ri];
      if (ri !== undefined && (old[col] ?? '') !== value) {
        const row = old.slice();
        while (row.length < data.cols.length) row.push('');
        row[col] = value;
        const rows = data.rows.slice();
        rows[ri] = row;
        change({ cols: data.cols, rows }, false);
      }
    }
    if (then) move(then);
    focusGrid();
  };

  const onGridKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (!data || draft !== null || e.target !== e.currentTarget) return;
    const page = Math.max(1, Math.floor((grid.box.height - HEAD) / ROW) - 1);
    const { row, col: c } = { row: active.row, col };
    const ctrl = e.ctrlKey || e.metaKey;
    const keys: Record<string, () => void> = {
      ArrowDown: () => move({ row: row + 1, col: c }),
      ArrowUp: () => move({ row: row - 1, col: c }),
      ArrowRight: () => move({ row, col: c + 1 }),
      ArrowLeft: () => move({ row, col: c - 1 }),
      PageDown: () => move({ row: row + page, col: c }),
      PageUp: () => move({ row: row - page, col: c }),
      Home: () => move(ctrl ? { row: 0, col: 0 } : { row, col: 0 }),
      End: () => move(ctrl ? { row: view.length - 1, col: data.cols.length - 1 } : { row, col: data.cols.length - 1 }),
      Enter: () => view.length && setDraft(data.rows[view[row]][c] ?? ''),
      F2: () => view.length && setDraft(data.rows[view[row]][c] ?? ''),
      Delete: () => commit(''),
      Backspace: () => commit(''),
    };
    if (ctrl && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      undo();
      return;
    }
    const fn = keys[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    } else if (e.key.length === 1 && !ctrl && !e.altKey && view.length) {
      e.preventDefault();
      setDraft(e.key);
    }
  };

  const onEditorKey = (e: KeyboardEvent<HTMLInputElement>) => {
    const v = e.currentTarget.value;
    if (e.key === 'Enter') {
      e.preventDefault();
      commit(v, { row: active.row + 1, col });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      commit(v, { row: active.row, col: col + (e.shiftKey ? -1 : 1) });
    } else if (e.key === 'Escape') {
      e.preventDefault();
      setDraft(null);
      focusGrid();
    }
  };

  const toggleSort = (c: number) => setSort((s) => (s?.col !== c ? { col: c, dir: 1 } : s.dir === 1 ? { col: c, dir: -1 } : null));

  const setHeaderMode = (h: boolean) => {
    setHeader(h);
    if (!data) return;
    if (h && data.rows.length) {
      const first = data.rows[0];
      change({ cols: data.cols.map((c, i) => (first[i] ?? '').trim() || `Column ${i + 1}`), rows: data.rows.slice(1) });
    } else if (!h) {
      change({ cols: data.cols.map((_, i) => `Column ${i + 1}`), rows: [data.cols.slice(), ...data.rows] });
    }
    setActive({ row: 0, col: 0 });
  };

  const changeDelim = (d: Delim) => {
    setDelim(d);
    if (source) open(source.text, source.name, d, header);
  };

  const addRow = () => {
    if (!data) return;
    change({ cols: data.cols, rows: [...data.rows, data.cols.map(() => '')] }, true, 'Added an empty row at the end.');
    setQuery('');
    setColFilters(data.cols.map(() => ''));
    setSort(null);
    const at = { row: data.rows.length, col: 0 };
    setActive(at);
    requestAnimationFrame(() => {
      scrollTo(at);
      setDraft('');
    });
  };

  const deleteRows = (rows: Set<number>, note: string) => {
    if (!data) return;
    change({ cols: data.cols, rows: data.rows.filter((_, i) => !rows.has(i)) }, true, note);
    setActive((a) => ({ row: Math.max(0, Math.min(a.row, view.length - rows.size - 1)), col: a.col }));
  };

  const deleteColumn = () => {
    if (!data || data.cols.length < 2) return;
    const name = data.cols[col];
    change({ cols: data.cols.filter((_, i) => i !== col), rows: data.rows.map((r) => (r.length > col ? r.filter((_, i) => i !== col) : r)) }, true, `Deleted the column “${name}”.`);
    setColFilters((f) => f.filter((_, i) => i !== col));
    setSort((s) => (!s ? s : s.col === col ? null : s.col > col ? { ...s, col: s.col - 1 } : s));
    setActive((a) => ({ row: a.row, col: Math.max(0, Math.min(a.col, data.cols.length - 2)) }));
  };

  const commitRename = () => {
    if (!data) return;
    const name = rename.trim();
    if (!name || name === data.cols[col]) return setRename(data.cols[col]);
    change({ cols: data.cols.map((c, i) => (i === col ? name : c)), rows: data.rows }, false, `Renamed the column to “${name}”.`);
  };

  const clean = (kind: 'dupes' | 'trim' | 'empty') => {
    if (!data) return;
    if (kind === 'dupes') {
      const r = removeDuplicates(data);
      if (!r.count) return setMessage('No duplicate rows found.');
      change(r.table, true, `Removed ${r.count.toLocaleString()} duplicate ${r.count === 1 ? 'row' : 'rows'}.`);
    } else if (kind === 'trim') {
      const r = trimCells(data);
      if (!r.count) return setMessage('No cells had leading or trailing spaces.');
      change(r.table, true, `Trimmed ${r.count.toLocaleString()} ${r.count === 1 ? 'cell' : 'cells'}.`);
    } else {
      const r = removeEmptyRows(data);
      if (!r.count) return setMessage('No empty rows found.');
      change(r.table, true, `Removed ${r.count.toLocaleString()} empty ${r.count === 1 ? 'row' : 'rows'}.`);
    }
  };

  const exportOptions = { header: includeHeader, typed, table: tableName, quote, nulls, batch: grouped ? 500 : 1 };
  const viewRows = () => (data ? view.map((i) => data.rows[i]) : []);
  const preview = useMemo(() => (data ? exportTable(format, data.cols, view.slice(0, 12).map((i) => data.rows[i]), exportOptions) : ''), [data, view, format, includeHeader, typed, tableName, quote, nulls, grouped]);
  const [copied, setCopied] = useState(false);
  const fullExport = () => (data ? exportTable(format, data.cols, viewRows(), exportOptions) : '');
  const fileBase = source ? baseName(source.name) || 'data' : 'data';

  if (!data) {
    return (
      <div className="stack">
        <Dropzone accept=".csv,.tsv,.txt,.tab,text/csv,text/plain,text/tab-separated-values" label="Drop a CSV or TSV file, or click to choose" hint="Opened in your browser, never uploaded" onFiles={(f) => loadFile(f[0])} />
        <Field label="Or paste CSV text">
          <textarea className="textarea code" value={paste} onChange={(e) => setPaste(e.target.value)} spellCheck={false} placeholder="id,name&#10;1,Ana" />
        </Field>
        <Actions>
          <button type="button" className="btn" disabled={!paste.trim() || busy} onClick={() => open(paste, 'pasted.csv')}>Open as table</button>
          <button type="button" className="btn ghost" disabled={busy} onClick={() => open(sample, 'sample.csv')}>Try a sample</button>
          <Check checked={header} onChange={setHeader}>First row is the header</Check>
        </Actions>
        {busy && <Busy>Reading rows</Busy>}
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    );
  }

  const { top, left, height, width } = grid.box;
  const first = Math.max(0, Math.floor(top / ROW) - OVERSCAN);
  const last = Math.min(view.length, Math.ceil((top + height - HEAD) / ROW) + OVERSCAN);
  let c0 = 0;
  while (c0 < widths.length - 1 && lefts[c0 + 1] < left) c0++;
  let c1 = c0;
  while (c1 < widths.length && lefts[c1] < left + width - GUTTER) c1++;
  c1 = Math.min(widths.length, c1 + 1);
  const total = GUTTER + lefts[widths.length];
  const shownCols = Array.from({ length: c1 - c0 }, (_, i) => c0 + i);
  const numericCol = (c: number) => {
    for (let k = 0; k < Math.min(view.length, 50); k++) {
      const v = data.rows[view[k]][c];
      if (v && v.trim() && Number.isNaN(toNumber(v))) return false;
    }
    return true;
  };
  const numeric = new Set(shownCols.filter(numericCol));
  const activeId = view.length ? `dk-cell-${active.row}-${col}` : undefined;

  return (
    <div className="stack">
      <div className="row">
        <span className="dk-file">
          <b>{source?.name}</b>
          <span className="muted">
            {data.rows.length.toLocaleString()} rows, {data.cols.length} columns
          </span>
        </span>
        <Segmented
          label="Delimiter"
          value={delim}
          onChange={changeDelim}
          options={[
            { value: 'auto', label: `Auto (${delimiterName(detected)})` },
            { value: ',', label: ',' },
            { value: ';', label: ';' },
            { value: '\t', label: 'Tab' },
            { value: '|', label: '|' },
          ]}
        />
        <Check checked={header} onChange={setHeaderMode}>First row is the header</Check>
        <button
          type="button"
          className="btn ghost sm"
          onClick={() => {
            setData(null);
            setSource(null);
            setPaste('');
          }}
        >
          Open another
        </button>
      </div>
      {busy && <Busy>Reading rows</Busy>}
      {error && <Notice tone="error">{error}</Notice>}

      <div className="row">
        <Field label="Filter all columns" hint="Column filters also accept >, <, >=, <=, = (exact) and ! (does not contain).">
          <input className="input" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Type to filter rows" />
        </Field>
        <div className="dk-count" aria-live="polite">
          Showing <b>{view.length.toLocaleString()}</b> of {data.rows.length.toLocaleString()} rows
          {filtering && (
            <button
              type="button"
              className="linkish"
              onClick={() => {
                setQuery('');
                setColFilters(data.cols.map(() => ''));
              }}
            >
              Clear filters
            </button>
          )}
        </div>
      </div>

      <div
        ref={grid.attach}
        className="dk-grid"
        role="grid"
        tabIndex={0}
        aria-label="Table"
        aria-rowcount={view.length + 1}
        aria-colcount={data.cols.length + 1}
        aria-activedescendant={draft === null ? activeId : undefined}
        style={{ height: HEAD + 2 + Math.max(view.length, 3) * ROW + 16 }}
        onScroll={grid.onScroll}
        onKeyDown={onGridKey}
      >
        <div className="dk-canvas" style={{ width: total }}>
          <div className="dk-head" role="rowgroup">
            <div className="dk-hrow" role="row" aria-rowindex={1}>
              <div className="dk-gut dk-corner" role="columnheader">#</div>
              <div className="dk-pad" style={{ width: lefts[c0] }} />
              {shownCols.map((c) => (
                <div
                  key={c}
                  className={`dk-hcell${c === col ? ' on' : ''}`}
                  role="columnheader"
                  aria-colindex={c + 2}
                  aria-sort={sort?.col === c ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
                  style={{ width: widths[c] }}
                >
                  <button type="button" onClick={() => toggleSort(c)} title={`Sort by ${data.cols[c]}`}>
                    <span>{data.cols[c]}</span>
                    <i aria-hidden="true">{sort?.col === c ? (sort.dir === 1 ? '↑' : '↓') : ''}</i>
                  </button>
                </div>
              ))}
            </div>
            <div className="dk-frow">
              <div className="dk-gut dk-corner" />
              <div className="dk-pad" style={{ width: lefts[c0] }} />
              {shownCols.map((c) => (
                <div key={c} className="dk-fcell" style={{ width: widths[c] }}>
                  <input
                    className="dk-filter"
                    type="search"
                    aria-label={`Filter ${data.cols[c]}`}
                    placeholder="Filter"
                    value={colFilters[c] ?? ''}
                    onChange={(e) => {
                      const v = e.target.value;
                      setColFilters((f) => {
                        const next = data.cols.map((_, i) => f[i] ?? '');
                        next[c] = v;
                        return next;
                      });
                    }}
                  />
                </div>
              ))}
            </div>
          </div>
          <div className="dk-body" role="rowgroup" style={{ height: view.length * ROW }}>
            {view.slice(first, last).map((ri, k) => {
              const r = first + k;
              const row = data.rows[ri];
              return (
                <div key={r} className="dk-row" role="row" aria-rowindex={r + 2} style={{ top: r * ROW, width: total }}>
                  <div className="dk-gut" role="rowheader">{ri + 1}</div>
                  <div className="dk-pad" style={{ width: lefts[c0] }} />
                  {shownCols.map((c) => {
                    const on = r === active.row && c === col;
                    const v = row[c] ?? '';
                    return (
                      <div
                        key={c}
                        id={`dk-cell-${r}-${c}`}
                        className={`dk-cell${on ? ' on' : ''}${numeric.has(c) ? ' num' : ''}`}
                        role="gridcell"
                        aria-colindex={c + 2}
                        aria-selected={on}
                        style={{ width: widths[c] }}
                        title={v.length > 30 || v.includes('\n') ? v : undefined}
                        onMouseDown={(e) => {
                          if (draft !== null && on) return;
                          if (draft !== null) commit((document.querySelector('.dk-editor') as HTMLInputElement | null)?.value ?? draft);
                          e.preventDefault();
                          setActive({ row: r, col: c });
                          grid.ref.current?.focus({ preventScroll: true });
                        }}
                        onDoubleClick={() => setDraft(v)}
                      >
                        {on && draft !== null ? (
                          <input className="dk-editor" aria-label={`Edit ${data.cols[c]}, row ${ri + 1}`} autoFocus defaultValue={draft} onKeyDown={onEditorKey} onBlur={(e) => commit(e.target.value)} onFocus={(e) => e.target.setSelectionRange(e.target.value.length, e.target.value.length)} />
                        ) : (
                          v.replace(/\r?\n/g, ' ↵ ')
                        )}
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
        {!view.length && <p className="dk-empty">No rows match the filters.</p>}
      </div>
      <p className="small muted">
        Click a column name to sort, again to reverse, a third time to clear. Double-click a cell or press Enter to edit. Arrow keys move, Ctrl+Z undoes.
      </p>

      {message && <Notice>{message}</Notice>}

      <div className="split">
        <div className="stack tight dk-panel">
          <span className="result-label">Column</span>
          <div className="row">
            <Field label="Choose column">
              <select className="select" value={col} onChange={(e) => move({ row: active.row, col: +e.target.value })}>
                {data.cols.map((c, i) => (
                  <option key={i} value={i}>
                    {i + 1}. {c}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Rename">
              <input className="input" value={rename} onChange={(e) => setRename(e.target.value)} onBlur={commitRename} onKeyDown={(e) => e.key === 'Enter' && commitRename()} />
            </Field>
          </div>
          {stats && (
            <Stats>
              <Stat label="Count" value={fmt(stats.count)} />
              <Stat label="Empty" value={fmt(stats.empty)} />
              <Stat label="Unique" value={fmt(stats.unique)} />
              {stats.numeric && (
                <>
                  <Stat label="Min" value={fmt(stats.numeric.min)} />
                  <Stat label="Max" value={fmt(stats.numeric.max)} />
                  <Stat label="Mean" value={fmt(stats.numeric.mean)} />
                </>
              )}
            </Stats>
          )}
          <small className="muted">Stats cover the rows shown{filtering ? ' by the current filters' : ''}.</small>
          <Actions>
            <button type="button" className="btn ghost sm" onClick={deleteColumn} disabled={data.cols.length < 2}>Delete column</button>
          </Actions>
        </div>
        <div className="stack tight dk-panel">
          <span className="result-label">Rows</span>
          <Actions>
            <button type="button" className="btn ghost sm" onClick={addRow}>Add row</button>
            <button type="button" className="btn ghost sm" disabled={!view.length} onClick={() => deleteRows(new Set([view[active.row]]), `Deleted row ${view[active.row] + 1}.`)}>
              Delete selected row
            </button>
            {filtering && view.length > 0 && (
              <button type="button" className="btn ghost sm" onClick={() => deleteRows(new Set(view), `Deleted ${view.length.toLocaleString()} filtered rows.`)}>
                Delete {view.length.toLocaleString()} shown rows
              </button>
            )}
            <button type="button" className="btn ghost sm" disabled={!history.length} onClick={undo}>Undo</button>
          </Actions>
          <span className="result-label">Clean up</span>
          <Actions>
            <button type="button" className="btn ghost sm" onClick={() => clean('dupes')}>Remove duplicate rows</button>
            <button type="button" className="btn ghost sm" onClick={() => clean('trim')}>Trim whitespace</button>
            <button type="button" className="btn ghost sm" onClick={() => clean('empty')}>Remove empty rows</button>
          </Actions>
        </div>
      </div>

      <div className="stack tight">
        <span className="result-label">Export</span>
        <Segmented label="Export format" value={format} onChange={setFormat} options={formats} />
        <div className="row">
          {(format === 'csv' || format === 'tsv') && <Check checked={includeHeader} onChange={setIncludeHeader}>Include header row</Check>}
          {format === 'json' && <Check checked={typed} onChange={setTyped}>Numbers and true/false as JSON values</Check>}
          {(format === 'json' && typed) || format === 'sql' ? <Check checked={nulls} onChange={setNulls}>Empty cells as null</Check> : null}
          {format === 'sql' && (
            <>
              <Field label="Table name">
                <input className="input" value={tableName} onChange={(e) => setTableName(e.target.value)} />
              </Field>
              <Segmented
                label="Name quotes"
                value={quote}
                onChange={setQuote}
                options={[
                  { value: 'double', label: '"name"' },
                  { value: 'backtick', label: '`name` MySQL' },
                  { value: 'bracket', label: '[name] SQL Server' },
                ]}
              />
              <Check checked={grouped} onChange={setGrouped}>Group 500 rows per INSERT</Check>
            </>
          )}
        </div>
        <pre className="code-view dk-preview" aria-label="Export preview">{preview}{view.length > 12 ? `\n…` : ''}</pre>
        <small className="muted">
          Exports the {view.length.toLocaleString()} rows shown, in the current order{filtering ? ' and filter' : ''}.
        </small>
        <Actions>
          <button
            type="button"
            className="btn"
            disabled={!view.length}
            onClick={() => downloadBlob(new Blob([fullExport()], { type: exportMime[format] }), `${fileBase}.${exportExt[format]}`)}
          >
            Download .{exportExt[format]}
          </button>
          <button
            type="button"
            className="btn ghost"
            disabled={!view.length}
            onClick={async () => {
              await navigator.clipboard.writeText(fullExport());
              setCopied(true);
              setTimeout(() => setCopied(false), 1200);
            }}
          >
            {copied ? 'Copied' : 'Copy'}
          </button>
        </Actions>
      </div>
    </div>
  );
}
