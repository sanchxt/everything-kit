import { useDeferredValue, useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Actions, CopyButton, Field, Notice, Segmented, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { jsonStats, parseJson } from '../../lib/dev-json';
import {
  QueryError,
  ancestors,
  flattenTree,
  jsPath,
  jsonPath,
  parseQuery,
  pointer,
  preview,
  ptrToSegs,
  runQuery,
  searchJson,
  toTypeScript,
  typeName,
  valueAt,
  type TreeRow,
} from '../../lib/data-json';
import { ErrorCaret, SourceBox, textBytes, useScrollBox } from '../../lib/data-ui';
import '../../styles/data.css';

type View = 'tree' | 'query' | 'types';
type Expansion = { all: boolean; toggled: Set<string> };

const ROW = 26;
const SHOW_LIMIT = 200000;

const sample = JSON.stringify(
  {
    store: 'Corner Books',
    open: true,
    rating: 4.6,
    address: { street: '12 Elm Row', city: 'Leeds', postcode: 'LS1 4AB' },
    tags: ['books', 'coffee', 7],
    staff: [
      { id: 1, name: 'Ana', role: 'owner', email: 'ana@example.com' },
      { id: 2, name: 'Ben', role: 'clerk', email: null, shifts: ['mon', 'tue'] },
    ],
    books: [
      { isbn: '978-0141439518', title: 'Pride and Prejudice', price: 7.99, stock: { new: 4, used: 2 } },
      { isbn: '978-0451524935', title: '1984', price: 8.5, stock: { new: 0, used: 5 }, 'sale end': '2026-12-31' },
    ],
  },
  null,
  2,
);

const typeLabel = (v: unknown) => {
  if (Array.isArray(v)) return `array ${v.length}`;
  if (v && typeof v === 'object') return `object ${Object.keys(v).length}`;
  return typeName(v) === 'boolean' ? 'bool' : typeName(v);
};

const valueClass = (v: unknown) => (v === null ? 'z' : typeof v === 'number' ? 'n' : typeof v === 'boolean' ? 'b' : typeof v === 'object' ? 'o' : 's');

function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const i = text.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </>
  );
}

export default function JsonStudio() {
  const [text, setText] = useState(sample);
  const [name, setName] = useState('data');
  const [view, setView] = useState<View>('tree');
  const input = useDeferredValue(text);

  const parsed = useMemo(() => (input.trim() ? parseJson(input) : null), [input]);
  const value = parsed?.ok ? parsed.value : undefined;
  const stats = useMemo(() => (parsed?.ok ? { ...jsonStats(parsed.value), bytes: textBytes(input) } : null), [parsed, input]);

  return (
    <div className="stack">
      <SourceBox label="JSON" value={text} onChange={setText} onName={setName} accept=".json,application/json,text/plain" fileLabel="Open a .json file" placeholder='{"paste": "JSON here"}' minHeight={200} />

      {parsed && !parsed.ok && (
        <div className="stack tight">
          <Notice tone="error">
            Invalid JSON at line {parsed.problem.line}, column {parsed.problem.column}: {parsed.problem.message}.
          </Notice>
          <ErrorCaret text={input} line={parsed.problem.line} column={parsed.problem.column} />
        </div>
      )}

      {stats && (
        <Stats>
          <Stat label="Size" value={formatBytes(stats.bytes)} />
          <Stat label="Depth" value={stats.depth} />
          <Stat label="Keys" value={stats.keys.toLocaleString()} />
          <Stat label="Values" value={stats.values.toLocaleString()} />
        </Stats>
      )}

      {parsed?.ok && (
        <>
          <Segmented
            label="View"
            value={view}
            onChange={setView}
            options={[
              { value: 'tree', label: 'Tree' },
              { value: 'query', label: 'Path query' },
              { value: 'types', label: 'TypeScript' },
            ]}
          />
          {view === 'tree' && <Tree value={value} />}
          {view === 'query' && <Query value={value} />}
          {view === 'types' && <Types value={value} name={name} />}
        </>
      )}
    </div>
  );
}

function Tree({ value }: { value: unknown }) {
  const [exp, setExp] = useState<Expansion>({ all: false, toggled: new Set(['']) });
  const [sel, setSel] = useState('');
  const [search, setSearch] = useState('');
  const [cur, setCur] = useState(0);
  const box = useScrollBox<HTMLDivElement>();
  const q = useDeferredValue(search.trim());

  useEffect(() => {
    setExp({ all: false, toggled: new Set(['']) });
    setSel('');
  }, [value]);

  const isOpen = (ptr: string) => exp.all !== exp.toggled.has(ptr);
  const rows = useMemo(() => flattenTree(value, isOpen), [value, exp]);
  const found = useMemo(() => searchJson(value, q), [value, q]);
  const hitSet = useMemo(() => new Set(found.hits), [found]);
  const pending = useRef<string | null>(null);

  const scrollToIndex = (i: number) => {
    const el = box.ref.current;
    if (!el || i < 0) return;
    const top = i * ROW;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + ROW > el.scrollTop + el.clientHeight) el.scrollTop = top + ROW - el.clientHeight + 4;
  };

  useEffect(() => {
    if (pending.current === null) return;
    const i = rows.findIndex((r) => r.ptr === pending.current);
    pending.current = null;
    if (i >= 0) {
      const el = box.ref.current;
      if (el) el.scrollTop = Math.max(0, i * ROW - el.clientHeight / 2);
    }
  }, [rows]);

  const reveal = (ptr: string) => {
    const closed = ancestors(ptr).filter((a) => !isOpen(a));
    setSel(ptr);
    pending.current = ptr;
    if (closed.length) {
      setExp((e) => {
        const toggled = new Set(e.toggled);
        for (const a of closed) {
          if (toggled.has(a)) toggled.delete(a);
          else toggled.add(a);
        }
        return { all: e.all, toggled };
      });
    } else {
      const i = rows.findIndex((r) => r.ptr === ptr);
      pending.current = null;
      const el = box.ref.current;
      if (el && i >= 0) el.scrollTop = Math.max(0, i * ROW - el.clientHeight / 2);
    }
  };

  useEffect(() => {
    setCur(0);
    if (found.hits.length) reveal(found.hits[0]);
  }, [found]);

  const jump = (d: number) => {
    if (!found.hits.length) return;
    const n = (cur + d + found.hits.length) % found.hits.length;
    setCur(n);
    reveal(found.hits[n]);
  };

  const toggle = (ptr: string) =>
    setExp((e) => {
      const toggled = new Set(e.toggled);
      if (toggled.has(ptr)) toggled.delete(ptr);
      else toggled.add(ptr);
      return { all: e.all, toggled };
    });

  const selIndex = useMemo(() => rows.findIndex((r) => r.ptr === sel), [rows, sel]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const i = Math.max(0, selIndex);
    const row = rows[i];
    if (!row) return;
    const container = !!row.value && typeof row.value === 'object';
    const go = (n: number) => {
      const k = Math.max(0, Math.min(rows.length - 1, n));
      setSel(rows[k].ptr);
      scrollToIndex(k);
    };
    const page = Math.max(1, Math.floor(box.box.height / ROW) - 1);
    const map: Record<string, () => void> = {
      ArrowDown: () => go(i + 1),
      ArrowUp: () => go(i - 1),
      PageDown: () => go(i + page),
      PageUp: () => go(i - page),
      Home: () => go(0),
      End: () => go(rows.length - 1),
      ArrowRight: () => (container && !isOpen(row.ptr) ? toggle(row.ptr) : container ? go(i + 1) : undefined),
      ArrowLeft: () => {
        if (container && isOpen(row.ptr)) toggle(row.ptr);
        else if (row.ptr) {
          const parent = row.ptr.slice(0, row.ptr.lastIndexOf('/'));
          go(rows.findIndex((r) => r.ptr === parent));
        }
      },
      Enter: () => container && toggle(row.ptr),
      ' ': () => container && toggle(row.ptr),
    };
    const fn = map[e.key];
    if (fn) {
      e.preventDefault();
      fn();
    }
  };

  const { top, height } = box.box;
  const first = Math.max(0, Math.floor(top / ROW) - 8);
  const last = Math.min(rows.length, Math.ceil((top + height) / ROW) + 8);

  return (
    <div className="stack">
      <div className="row">
        <Field label="Search keys and values">
          <input
            className="input"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                jump(e.shiftKey ? -1 : 1);
              }
            }}
            placeholder="Type to search"
          />
        </Field>
        <div className="dk-count" aria-live="polite">
          {q ? (
            found.hits.length ? (
              <>
                Match <b>{(cur + 1).toLocaleString()}</b> of {found.hits.length.toLocaleString()}
                {found.capped ? '+' : ''}
              </>
            ) : (
              'No matches'
            )
          ) : (
            <>{rows.length.toLocaleString()} rows shown</>
          )}
        </div>
        <Actions>
          {q && (
            <>
              <button type="button" className="btn ghost sm" disabled={!found.hits.length} onClick={() => jump(-1)}>Previous</button>
              <button type="button" className="btn ghost sm" disabled={!found.hits.length} onClick={() => jump(1)}>Next</button>
            </>
          )}
          <button type="button" className="btn ghost sm" onClick={() => setExp({ all: true, toggled: new Set() })}>Expand all</button>
          <button type="button" className="btn ghost sm" onClick={() => setExp({ all: false, toggled: new Set() })}>Collapse all</button>
        </Actions>
      </div>

      <div
        ref={box.attach}
        className="dk-tree"
        role="tree"
        tabIndex={0}
        aria-label="JSON tree"
        aria-activedescendant={selIndex >= 0 ? `dk-node-${selIndex}` : undefined}
        onScroll={box.onScroll}
        onKeyDown={onKey}
      >
        <div style={{ height: rows.length * ROW, position: 'relative' }}>
          {rows.slice(first, last).map((r, k) => (
            <Node key={r.ptr} row={r} index={first + k} open={isOpen(r.ptr)} sel={r.ptr === sel} hit={hitSet.has(r.ptr)} q={q} onSelect={() => setSel(r.ptr)} onToggle={() => toggle(r.ptr)} />
          ))}
        </div>
      </div>

      <Selected value={value} ptr={sel} />
    </div>
  );
}

function Node({ row, index, open, sel, hit, q, onSelect, onToggle }: { row: TreeRow; index: number; open: boolean; sel: boolean; hit: boolean; q: string; onSelect: () => void; onToggle: () => void }) {
  const v = row.value;
  const container = !!v && typeof v === 'object';
  const size = container ? (Array.isArray(v) ? v.length : Object.keys(v).length) : 0;
  const label = row.key === null ? '$' : String(row.key);
  return (
    <div
      id={`dk-node-${index}`}
      className={`dk-node${sel ? ' sel' : ''}${hit ? ' hit' : ''}`}
      role="treeitem"
      aria-level={row.depth + 1}
      aria-selected={sel}
      aria-expanded={container ? open : undefined}
      style={{ top: index * ROW, paddingLeft: 6 + row.depth * 16 }}
      onMouseDown={(e) => {
        e.preventDefault();
        onSelect();
        (e.currentTarget.closest('.dk-tree') as HTMLElement | null)?.focus({ preventScroll: true });
      }}
      onDoubleClick={(e) => container && !(e.target as HTMLElement).closest('button') && onToggle()}
    >
      <button type="button" tabIndex={-1} className={`dk-tog${container && size ? '' : ' leaf'}`} aria-label={open ? 'Collapse' : 'Expand'} onClick={onToggle}>
        {open ? '▾' : '▸'}
      </button>
      <span className={`dk-key${typeof row.key === 'number' ? ' idx' : row.key === null ? ' root' : ''}`}>
        <Highlight text={label} q={typeof row.key === 'string' ? q : ''} />
      </span>
      <span className={`dk-val ${valueClass(v)}`}>
        {container ? (open && size ? (Array.isArray(v) ? '[' : '{') : preview(v)) : <Highlight text={typeof v === 'string' ? JSON.stringify(v) : String(v)} q={q} />}
      </span>
      <span className="dk-type">{container ? `${Array.isArray(v) ? 'array' : 'object'} · ${size} ${Array.isArray(v) ? (size === 1 ? 'item' : 'items') : size === 1 ? 'key' : 'keys'}` : typeLabel(v)}</span>
    </div>
  );
}

function Selected({ value, ptr }: { value: unknown; ptr: string }) {
  const segs = useMemo(() => ptrToSegs(value, ptr), [value, ptr]);
  const v = useMemo(() => valueAt(value, segs), [value, segs]);
  const json = useMemo(() => JSON.stringify(v, null, 2) ?? 'undefined', [v]);
  const paths: [string, string][] = [
    ['JSONPath', jsonPath(segs)],
    ['JavaScript', jsPath(segs)],
    ['Pointer', pointer(segs) || '(root)'],
  ];
  return (
    <div className="stack tight">
      <span className="result-label">
        Selected: {typeLabel(v)}
      </span>
      <div className="dk-paths">
        {paths.map(([k, p]) => (
          <div className="dk-path" key={k}>
            <span>{k}</span>
            <code>{p}</code>
            <CopyButton text={p} className="btn ghost sm" />
          </div>
        ))}
      </div>
      <pre className="code-view dk-value">{json.length > SHOW_LIMIT ? json.slice(0, SHOW_LIMIT) + '\n…' : json}</pre>
      <Actions>
        <CopyButton text={json} label="Copy value" />
        <CopyButton text={JSON.stringify(v) ?? ''} label="Copy minified" />
      </Actions>
    </div>
  );
}

function Query({ value }: { value: unknown }) {
  const [q, setQ] = useState('$.books[*].title');
  const dq = useDeferredValue(q);
  const result = useMemo(() => {
    if (!dq.trim()) return null;
    try {
      const { steps, wild } = parseQuery(dq);
      const nodes = runQuery(value, steps);
      const out = !wild && nodes.length === 1 ? nodes[0].v : nodes.map((n) => n.v);
      return { ok: true as const, count: nodes.length, json: JSON.stringify(out, null, 2) ?? 'undefined', paths: nodes.slice(0, 50).map((n) => jsonPath(n.p)), wild };
    } catch (e) {
      return { ok: false as const, message: e instanceof QueryError ? e.message : 'This query could not be read.' };
    }
  }, [value, dq]);
  return (
    <div className="stack tight">
      <Field label="Path" hint="Dot and bracket notation: $.a.b, $.list[0], $['odd key'], $.list[-1]. Wildcards: [*] or .* for every child, ..name for every name at any depth.">
        <input className="input code" value={q} onChange={(e) => setQ(e.target.value)} spellCheck={false} placeholder="$.items[*].id" />
      </Field>
      {result && !result.ok && <Notice tone="error">{result.message}</Notice>}
      {result?.ok && (
        <>
          <span className="result-label" aria-live="polite">
            {result.count.toLocaleString()} {result.count === 1 ? 'match' : 'matches'}
          </span>
          {result.count > 0 && result.wild && <small className="muted">{result.paths.join(', ')}{result.count > 50 ? ', …' : ''}</small>}
          {result.count > 0 && (
            <>
              <pre className="code-view dk-value">{result.json.length > SHOW_LIMIT ? result.json.slice(0, SHOW_LIMIT) + '\n…' : result.json}</pre>
              <Actions>
                <CopyButton text={result.json} label="Copy result" />
              </Actions>
            </>
          )}
        </>
      )}
    </div>
  );
}

function Types({ value, name }: { value: unknown; name: string }) {
  const [root, setRoot] = useState('Root');
  const ts = useMemo(() => toTypeScript(value, root), [value, root]);
  return (
    <div className="stack tight">
      <Field label="Root type name">
        <input className="input" value={root} onChange={(e) => setRoot(e.target.value)} />
      </Field>
      <small className="muted">Objects inside arrays are merged: a key missing from some items becomes optional, and mixed values become unions.</small>
      <pre className="code-view dk-value" style={{ maxHeight: 480 }}>{ts}</pre>
      <Actions>
        <CopyButton text={ts} />
        <button type="button" className="btn ghost" onClick={() => downloadBlob(new Blob([ts], { type: 'text/plain' }), `${name || 'types'}.ts`)}>Download .ts</button>
      </Actions>
    </div>
  );
}
