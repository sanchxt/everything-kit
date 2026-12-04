import { useEffect, useMemo, useState } from 'react';
import { Check, CopyButton, Field, Notice, Segmented } from '../../components/ui';
import { randomInt } from '../../lib/files';
import { distinctOffsets, pickDistinct, randomBelow } from '../../lib/util-random';
import '../../styles/util.css';

type Mode = 'numbers' | 'list';
type Kind = 'int' | 'dec';
type Sort = 'none' | 'asc' | 'desc';

const MAX_COUNT = 10000;

function scaled(x: number, f: number, up: boolean) {
  const v = x * f;
  const r = Math.round(v);
  if (Math.abs(v - r) < 1e-7) return r;
  return up ? Math.ceil(v) : Math.floor(v);
}

function generate(minText: string, maxText: string, countText: string, repeats: boolean, kind: Kind, places: number, sort: Sort): { values: string[]; error: string } {
  const min = Number(minText);
  const max = Number(maxText);
  const count = Number(countText);
  if (minText.trim() === '' || maxText.trim() === '' || !Number.isFinite(min) || !Number.isFinite(max)) return { values: [], error: 'Enter a number for both the minimum and maximum.' };
  if (!Number.isInteger(count) || count < 1) return { values: [], error: 'How many should be a whole number, 1 or more.' };
  if (count > MAX_COUNT) return { values: [], error: `You can make up to ${MAX_COUNT.toLocaleString()} numbers at a time.` };
  const lo0 = Math.min(min, max);
  const hi0 = Math.max(min, max);
  const f = kind === 'int' ? 1 : 10 ** places;
  const lo = scaled(lo0, f, true);
  const hi = scaled(hi0, f, false);
  if (!Number.isSafeInteger(lo) || !Number.isSafeInteger(hi)) return { values: [], error: 'Those numbers are too large to pick from exactly.' };
  if (hi < lo) return { values: [], error: kind === 'int' ? 'There is no whole number in that range.' : 'There is no number with that many decimal places in that range.' };
  const span = hi - lo + 1;
  if (span > 2 ** 53) return { values: [], error: 'That range is too wide.' };
  let offs: number[];
  if (repeats) offs = Array.from({ length: count }, () => randomBelow(span));
  else {
    if (count > span) return { values: [], error: `There are only ${span.toLocaleString()} different values in that range. Allow repeats or ask for fewer.` };
    offs = distinctOffsets(span, count);
  }
  if (sort === 'asc') offs.sort((a, b) => a - b);
  if (sort === 'desc') offs.sort((a, b) => b - a);
  const values = offs.map((o) => (kind === 'int' ? String(lo + o) : ((lo + o) / f).toFixed(places)));
  return { values, error: '' };
}

function parseList(raw: string) {
  const lines = raw.split(/\r?\n/);
  const items = lines.length === 1 && raw.includes(',') ? raw.split(',') : lines;
  return items.map((s) => s.trim()).filter(Boolean);
}

function NumberMode() {
  const [minText, setMin] = useState('1');
  const [maxText, setMax] = useState('100');
  const [countText, setCount] = useState('1');
  const [repeats, setRepeats] = useState(true);
  const [kind, setKind] = useState<Kind>('int');
  const [places, setPlaces] = useState(2);
  const [sort, setSort] = useState<Sort>('none');
  const [roll, setRoll] = useState(0);
  const [coin, setCoin] = useState<{ face: string; n: number } | null>(null);
  const [out, setOut] = useState<{ values: string[]; error: string }>({ values: [], error: '' });

  useEffect(() => {
    setCoin(null);
    setOut(generate(minText, maxText, countText, repeats, kind, places, sort));
  }, [minText, maxText, countText, repeats, kind, places, sort, roll]);

  const preset = (lo: number, hi: number) => {
    setMin(String(lo));
    setMax(String(hi));
    setCount('1');
    setKind('int');
    setRoll((r) => r + 1);
  };

  const values = coin ? [coin.face] : out.values;
  const cls = values.length === 1 ? 'rng-out one' : values.length > 60 ? 'rng-out dense' : 'rng-out';

  return (
    <div className="stack">
      <div className="actions">
        <span className="small muted">Quick:</span>
        <button type="button" className="btn ghost sm" onClick={() => preset(1, 6)}>Roll a dice</button>
        <button type="button" className="btn ghost sm" onClick={() => setCoin((c) => ({ face: randomInt(2) ? 'Heads' : 'Tails', n: (c?.n ?? 0) + 1 }))}>Flip a coin</button>
        <button type="button" className="btn ghost sm" onClick={() => preset(1, 100)}>1 to 100</button>
      </div>

      <div className="row">
        <Field label="Minimum">
          <input className="input" inputMode="decimal" value={minText} onChange={(e) => setMin(e.target.value)} />
        </Field>
        <Field label="Maximum">
          <input className="input" inputMode="decimal" value={maxText} onChange={(e) => setMax(e.target.value)} />
        </Field>
        <Field label="How many">
          <input className="input" type="number" min={1} max={MAX_COUNT} value={countText} onChange={(e) => setCount(e.target.value)} />
        </Field>
      </div>

      <div className="row" style={{ alignItems: 'center' }}>
        <Segmented label="Number type" value={kind} options={[{ value: 'int', label: 'Whole numbers' }, { value: 'dec', label: 'Decimals' }]} onChange={setKind} />
        {kind === 'dec' && (
          <label className="check">
            Decimal places
            <select className="select" style={{ width: 80, height: 34 }} value={places} onChange={(e) => setPlaces(+e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>
        )}
        <Check checked={repeats} onChange={setRepeats}>Allow repeats</Check>
        <label className="check">
          Sort
          <select className="select" style={{ width: 130, height: 34 }} value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
            <option value="none">No sorting</option>
            <option value="asc">Low to high</option>
            <option value="desc">High to low</option>
          </select>
        </label>
      </div>

      {out.error && !coin ? (
        <Notice tone="error">{out.error}</Notice>
      ) : (
        <div className="stack tight">
          <span className="result-label">{coin ? `Coin flip ${coin.n}` : values.length === 1 ? 'Result' : `${values.length} results`}</span>
          <div className={cls} aria-live="polite">
            {values.map((v, i) => <span key={i}>{v}</span>)}
          </div>
        </div>
      )}

      <div className="actions">
        <button type="button" className="btn" onClick={() => setRoll((r) => r + 1)}>Generate again</button>
        <CopyButton text={values.join(', ')} label={values.length > 1 ? 'Copy all' : 'Copy'} />
      </div>
    </div>
  );
}

function ListMode() {
  const [raw, setRaw] = useState('');
  const [nText, setN] = useState('1');
  const [dedupe, setDedupe] = useState(true);
  const [winners, setWinners] = useState<string[]>([]);
  const [error, setError] = useState('');

  const items = useMemo(() => {
    const list = parseList(raw);
    return dedupe ? [...new Set(list)] : list;
  }, [raw, dedupe]);

  useEffect(() => {
    setWinners([]);
    setError('');
  }, [items, nText]);

  const pick = () => {
    const n = Number(nText);
    if (!items.length) return setError('Add at least one name.');
    if (!Number.isInteger(n) || n < 1) return setError('Winners should be a whole number, 1 or more.');
    if (n > items.length) return setError(`There are only ${items.length} entries. Pick ${items.length} or fewer.`);
    setError('');
    setWinners(pickDistinct(items, n));
  };

  return (
    <div className="stack">
      <Field label="Entries" hint={`One per line, or separated by commas. ${items.length} ${items.length === 1 ? 'entry' : 'entries'}.`}>
        <textarea className="textarea" value={raw} onChange={(e) => setRaw(e.target.value)} placeholder={'Alex\nSam\nPriya\nJordan'} />
      </Field>
      <div className="row" style={{ alignItems: 'center' }}>
        <Field label="Winners">
          <input className="input" type="number" min={1} value={nText} onChange={(e) => setN(e.target.value)} style={{ maxWidth: 140 }} />
        </Field>
        <Check checked={dedupe} onChange={setDedupe}>Remove duplicate entries</Check>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      {winners.length > 0 && (
        <ol className="rng-winners" aria-live="polite">
          {winners.map((w, i) => (
            <li key={i}>
              <i>{String(i + 1).padStart(2, '0')}</i>
              {w}
            </li>
          ))}
        </ol>
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={pick} disabled={!items.length}>{winners.length ? 'Pick again' : 'Pick winners'}</button>
        <CopyButton text={winners.join('\n')} label="Copy winners" />
      </div>
      <p className="small muted">Each entry has the same chance. A winner cannot be picked twice.</p>
    </div>
  );
}

export default function RandomNumberGenerator() {
  const [mode, setMode] = useState<Mode>('numbers');
  return (
    <div className="stack">
      <Segmented label="Mode" value={mode} options={[{ value: 'numbers', label: 'Numbers' }, { value: 'list', label: 'Pick from a list' }]} onChange={setMode} />
      {mode === 'numbers' ? <NumberMode /> : <ListMode />}
    </div>
  );
}
