import { Fragment, useDeferredValue, useMemo, useState, type ReactNode } from 'react';
import { diffChars, diffLines, diffWordsWithSpace, type Change } from 'diff';
import { Actions, Check, Field, Notice, Segmented, Stat, Stats } from '../../components/ui';
import '../../styles/dev.css';

type View = 'split' | 'unified';
type Grain = 'words' | 'chars';

interface Part {
  text: string;
  hit: boolean;
}

interface Line {
  no: number;
  text: string;
  parts?: Part[];
}

type Item = { kind: 'same'; a: Line; b: Line } | { kind: 'block'; del: Line[]; add: Line[] };

type Shown = Item | { kind: 'gap'; start: number; count: number };

const CONTEXT = 3;

const sampleA = `Shopping list
- apples
- bread
- milk (2 litres)
- coffee

Pick up the parcel before 5 pm.`;

const sampleB = `Shopping list
- apples
- sourdough bread
- milk (1 litre)
- tea

Pick up the parcel before 6 pm.
Call the plumber.`;

function splitLines(text: string) {
  const lines = text.replace(/\r\n/g, '\n').split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  return lines;
}

function inline(a: string, b: string, grain: Grain, ignoreCase: boolean): [Part[], Part[]] | null {
  if (a.length + b.length > 4000) return null;
  const changes: Change[] = grain === 'chars' ? diffChars(a, b, { ignoreCase }) : diffWordsWithSpace(a, b, { ignoreCase });
  let common = 0;
  for (const c of changes) if (!c.added && !c.removed) common += c.value.trim().length;
  const size = Math.max(a.trim().length, b.trim().length);
  if (size && common / size < 0.35) return null;
  const left: Part[] = [];
  const right: Part[] = [];
  let ai = 0;
  for (const c of changes) {
    if (c.removed) {
      left.push({ text: c.value, hit: true });
      ai += c.value.length;
    } else if (c.added) right.push({ text: c.value, hit: true });
    else {
      left.push({ text: a.slice(ai, ai + c.value.length), hit: false });
      right.push({ text: c.value, hit: false });
      ai += c.value.length;
    }
  }
  return [left, right];
}

function compare(a: string, b: string, ignoreWs: boolean, ignoreCase: boolean, grain: Grain): Item[] | null {
  const A = splitLines(a);
  const B = splitLines(b);
  const norm = (s: string) => {
    let t = s.replace(/\r?\n$/, '');
    if (ignoreWs) t = t.replace(/\s+/g, '');
    if (ignoreCase) t = t.toLowerCase();
    return t;
  };
  const options = {
    stripTrailingCr: true,
    ignoreNewlineAtEof: true,
    timeout: 5000,
    ...(ignoreWs || ignoreCase ? { comparator: (l: string, r: string) => norm(l) === norm(r) } : {}),
  };
  const changes = diffLines(a, b, options);
  if (!changes) return null;
  const items: Item[] = [];
  let oi = 0;
  let ni = 0;
  for (let k = 0; k < changes.length; k++) {
    const c = changes[k];
    if (!c.added && !c.removed) {
      for (let i = 0; i < c.count; i++) {
        items.push({ kind: 'same', a: { no: oi + 1, text: A[oi] ?? '' }, b: { no: ni + 1, text: B[ni] ?? '' } });
        oi++;
        ni++;
      }
      continue;
    }
    let rem = 0;
    let add = 0;
    while (k < changes.length && (changes[k].added || changes[k].removed)) {
      if (changes[k].removed) rem += changes[k].count;
      else add += changes[k].count;
      k++;
    }
    k--;
    const del: Line[] = [];
    const ins: Line[] = [];
    for (let i = 0; i < rem; i++) del.push({ no: oi + i + 1, text: A[oi + i] ?? '' });
    for (let i = 0; i < add; i++) ins.push({ no: ni + i + 1, text: B[ni + i] ?? '' });
    for (let i = 0; i < Math.min(rem, add); i++) {
      const parts = inline(del[i].text, ins[i].text, grain, ignoreCase);
      if (parts) {
        del[i].parts = parts[0];
        ins[i].parts = parts[1];
      }
    }
    items.push({ kind: 'block', del, add: ins });
    oi += rem;
    ni += add;
  }
  return items;
}

function collapse(items: Item[], open: Set<number>): Shown[] {
  const out: Shown[] = [];
  let i = 0;
  while (i < items.length) {
    if (items[i].kind !== 'same') {
      out.push(items[i]);
      i++;
      continue;
    }
    let j = i;
    while (j < items.length && items[j].kind === 'same') j++;
    const head = i === 0 ? 0 : CONTEXT;
    const tail = j === items.length ? 0 : CONTEXT;
    const hidden = j - i - head - tail;
    if (hidden > 1 && !open.has(i)) {
      out.push(...items.slice(i, i + head));
      out.push({ kind: 'gap', start: i, count: hidden });
      out.push(...items.slice(j - tail, j));
    } else out.push(...items.slice(i, j));
    i = j;
  }
  return out;
}

function Text({ line, mode }: { line: Line; mode: 'del' | 'add' | 'same' }) {
  if (!line.parts) return <>{line.text || ' '}</>;
  const Tag = mode === 'del' ? 'del' : 'ins';
  return (
    <>
      {line.parts.map((p, i) => (p.hit ? <Tag key={i}>{p.text}</Tag> : <Fragment key={i}>{p.text}</Fragment>))}
      {!line.text && ' '}
    </>
  );
}

export default function DiffChecker() {
  const [a, setA] = useState(sampleA);
  const [b, setB] = useState(sampleB);
  const [view, setView] = useState<View>(() => (typeof window !== 'undefined' && window.matchMedia('(max-width: 700px)').matches ? 'unified' : 'split'));
  const [grain, setGrain] = useState<Grain>('words');
  const [ignoreWs, setIgnoreWs] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [onlyChanges, setOnlyChanges] = useState(true);
  const [open, setOpen] = useState<{ key: string; set: Set<number> }>({ key: '', set: new Set() });
  const da = useDeferredValue(a);
  const db = useDeferredValue(b);

  const items = useMemo(() => compare(da, db, ignoreWs, ignoreCase, grain), [da, db, ignoreWs, ignoreCase, grain]);
  const key = `${da.length}:${db.length}:${ignoreWs}:${ignoreCase}`;
  const openSet = open.key === key ? open.set : new Set<number>();

  const stats = useMemo(() => {
    let added = 0;
    let removed = 0;
    let same = 0;
    let blocks = 0;
    for (const it of items ?? []) {
      if (it.kind === 'same') same++;
      else {
        blocks++;
        added += it.add.length;
        removed += it.del.length;
      }
    }
    return { added, removed, same, blocks };
  }, [items]);

  const shown = useMemo(() => (items ? (onlyChanges ? collapse(items, openSet) : items) : []), [items, onlyChanges, openSet]);

  const expand = (start: number) => setOpen({ key, set: new Set([...openSet, start]) });

  const gapRow = (g: { start: number; count: number }, span: number) => (
    <tr key={`g${g.start}`} className="gap">
      <td colSpan={span}>
        <button type="button" onClick={() => expand(g.start)}>
          Show {g.count} unchanged line{g.count === 1 ? '' : 's'}
        </button>
      </td>
    </tr>
  );

  const splitRows = () => {
    const rows: ReactNode[] = [];
    shown.forEach((it, idx) => {
      if (it.kind === 'gap') rows.push(gapRow(it, 6));
      else if (it.kind === 'same')
        rows.push(
          <tr key={idx} className="dv-split">
            <td className="n">{it.a.no}</td>
            <td className="s" />
            <td>{it.a.text || ' '}</td>
            <td className="n">{it.b.no}</td>
            <td className="s" />
            <td>{it.b.text || ' '}</td>
          </tr>,
        );
      else {
        const n = Math.max(it.del.length, it.add.length);
        for (let i = 0; i < n; i++) {
          const l = it.del[i];
          const r = it.add[i];
          rows.push(
            <tr key={`${idx}-${i}`} className="dv-split">
              <td className={`n${l ? ' del' : ' fill'}`}>{l?.no}</td>
              <td className={`s${l ? ' del' : ' fill'}`}>{l ? '−' : ''}</td>
              <td className={l ? 'del' : 'fill'}>{l && <Text line={l} mode="del" />}</td>
              <td className={`n${r ? ' add' : ' fill'}`}>{r?.no}</td>
              <td className={`s${r ? ' add' : ' fill'}`}>{r ? '+' : ''}</td>
              <td className={r ? 'add' : 'fill'}>{r && <Text line={r} mode="add" />}</td>
            </tr>,
          );
        }
      }
    });
    return rows;
  };

  const unifiedRows = () => {
    const rows: ReactNode[] = [];
    shown.forEach((it, idx) => {
      if (it.kind === 'gap') rows.push(gapRow(it, 4));
      else if (it.kind === 'same')
        rows.push(
          <tr key={idx}>
            <td className="n">{it.a.no}</td>
            <td className="n">{it.b.no}</td>
            <td className="s" />
            <td>{it.b.text || ' '}</td>
          </tr>,
        );
      else {
        it.del.forEach((l, i) =>
          rows.push(
            <tr key={`${idx}-d${i}`}>
              <td className="n del">{l.no}</td>
              <td className="n del" />
              <td className="s del">−</td>
              <td className="del">
                <Text line={l} mode="del" />
              </td>
            </tr>,
          ),
        );
        it.add.forEach((l, i) =>
          rows.push(
            <tr key={`${idx}-a${i}`}>
              <td className="n add" />
              <td className="n add">{l.no}</td>
              <td className="s add">+</td>
              <td className="add">
                <Text line={l} mode="add" />
              </td>
            </tr>,
          ),
        );
      }
    });
    return rows;
  };

  const identical = items && stats.blocks === 0;

  return (
    <div className="stack">
      <div className="split">
        <Field label="Original">
          <textarea className="textarea code" style={{ minHeight: 220 }} value={a} onChange={(e) => setA(e.target.value)} spellCheck={false} placeholder="Paste the original text" />
        </Field>
        <Field label="Changed">
          <textarea className="textarea code" style={{ minHeight: 220 }} value={b} onChange={(e) => setB(e.target.value)} spellCheck={false} placeholder="Paste the changed text" />
        </Field>
      </div>
      <Actions>
        <button type="button" className="btn ghost sm" onClick={() => { setA(b); setB(a); }}>Swap sides</button>
        <button type="button" className="btn ghost sm" onClick={() => { setA(''); setB(''); }} disabled={!a && !b}>Clear both</button>
      </Actions>

      <div className="row">
        <Segmented label="View" value={view} onChange={setView} options={[{ value: 'split', label: 'Side by side' }, { value: 'unified', label: 'Unified' }]} />
        <Segmented label="Highlight" value={grain} onChange={setGrain} options={[{ value: 'words', label: 'Words' }, { value: 'chars', label: 'Characters' }]} />
      </div>
      <div className="actions">
        <Check checked={ignoreWs} onChange={setIgnoreWs}>Ignore whitespace</Check>
        <Check checked={ignoreCase} onChange={setIgnoreCase}>Ignore case</Check>
        <Check checked={onlyChanges} onChange={setOnlyChanges}>Hide unchanged lines</Check>
      </div>

      {items && (
        <Stats>
          <Stat label="Lines added" value={`+${stats.added}`} />
          <Stat label="Lines removed" value={`−${stats.removed}`} />
          <Stat label="Changed blocks" value={stats.blocks} />
          <Stat label="Unchanged" value={stats.same} />
        </Stats>
      )}

      {!items && <Notice tone="error">These texts are too different to compare quickly. Try smaller pieces.</Notice>}

      {items && (
        <div className="dv" role="region" aria-label="Differences">
          {identical ? (
            <p className="same">{a || b ? 'No differences found.' : 'Paste text into both boxes to compare.'}</p>
          ) : view === 'split' ? (
            <table>
              <colgroup>
                <col className="n" />
                <col className="s" />
                <col />
                <col className="n" />
                <col className="s" />
                <col />
              </colgroup>
              <tbody>{splitRows()}</tbody>
            </table>
          ) : (
            <table>
              <colgroup>
                <col className="n" />
                <col className="n" />
                <col className="s" />
                <col />
              </colgroup>
              <tbody>{unifiedRows()}</tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}
