import { useEffect, useMemo, useState } from 'react';
import { Actions, Check, CopyButton, Field, Notice, Segmented, Stat, Stats } from '../components/ui';
import { fmt, parseRows, resolveDefault } from '../lib/calc';
import { getCalculator, type CalcBar, type CalcField, type CalcOutput, type CalcTable, type CalcValues, type Calculator } from './data/calculators';
import '../styles/calc.css';

const storageKey = (id: string) => `ek:calc:${id}`;

function defaults(fields: CalcField[]): CalcValues {
  const v: CalcValues = {};
  fields.forEach((f) => {
    v[f.id] = f.type === 'date' ? resolveDefault(f.default) : (f.default ?? '');
  });
  return v;
}

function load(calc: Calculator): CalcValues {
  const v = defaults(calc.fields);
  try {
    const raw = JSON.parse(localStorage.getItem(storageKey(calc.id)) ?? 'null');
    if (raw && typeof raw === 'object') {
      calc.fields.forEach((f) => {
        const x = raw[f.id];
        if (f.remember === false || typeof x !== 'string') return;
        if (f.options && !f.options.some((o) => o.value === x)) return;
        v[f.id] = x;
      });
    }
  } catch {}
  return v;
}

function save(calc: Calculator, values: CalcValues) {
  const out: CalcValues = {};
  calc.fields.forEach((f) => {
    if (f.remember !== false) out[f.id] = values[f.id] ?? '';
  });
  try {
    localStorage.setItem(storageKey(calc.id), JSON.stringify(out));
  } catch {}
}

const bad = /NaN|∞|Infinity/;

function run(calc: Calculator, values: CalcValues): CalcOutput {
  try {
    const out = calc.compute(values);
    if (out.results.some((r) => bad.test(r.value))) return { results: [], hint: 'Check the numbers above. Something is missing or out of range.' };
    return out;
  } catch {
    return { results: [], hint: 'Check the numbers above. Something is missing or out of range.' };
  }
}

export default function CalculatorEngine({ calculator }: { calculator: string }) {
  const calc = getCalculator(calculator);
  if (!calc) return <Notice>This calculator is not available.</Notice>;
  return <CalcView key={calc.id} calc={calc} />;
}

function CalcView({ calc }: { calc: Calculator }) {
  const [values, setValues] = useState<CalcValues>(() => load(calc));
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (touched) save(calc, values);
  }, [calc, values, touched]);

  const set = (id: string, value: string) => {
    setTouched(true);
    setValues((v) => ({ ...v, [id]: value }));
  };

  const reset = () => {
    try {
      localStorage.removeItem(storageKey(calc.id));
    } catch {}
    setTouched(false);
    setValues(defaults(calc.fields));
  };

  const out = useMemo(() => run(calc, values), [calc, values]);
  const visible = calc.fields.filter((f) => !f.showIf || f.showIf(values));
  const wide = calc.fields.some((f) => f.type === 'rows' || f.type === 'text');

  return (
    <div className={wide ? 'split' : 'split side'}>
      <div className="stack calc-fields">
        {visible.map((f) => (
          <FieldInput key={f.id} field={f} values={values} onChange={(x) => set(f.id, x)} />
        ))}
        <Actions>
          <button type="button" className="btn ghost sm" onClick={reset}>
            Reset
          </button>
        </Actions>
      </div>
      <Result out={out} />
    </div>
  );
}

function FieldInput({ field: f, values, onChange }: { field: CalcField; values: CalcValues; onChange: (v: string) => void }) {
  const value = values[f.id] ?? '';
  const suffix = typeof f.suffix === 'function' ? f.suffix(values) : f.suffix;

  if (f.type === 'select') {
    const options = f.options ?? [];
    if (options.length <= 4) {
      return (
        <div className="calc-seg">
          <span>{f.label}</span>
          <Segmented label={f.label} value={value} options={options} onChange={onChange} />
          {f.hint && <small>{f.hint}</small>}
        </div>
      );
    }
    return (
      <Field label={f.label} hint={f.hint}>
        <select className="select" value={value} onChange={(e) => onChange(e.target.value)}>
          {options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </select>
      </Field>
    );
  }

  if (f.type === 'check') {
    return (
      <Check checked={value === '1'} onChange={(c) => onChange(c ? '1' : '')}>
        {f.label}
      </Check>
    );
  }

  if (f.type === 'rows') return <RowsInput field={f} value={value} onChange={onChange} />;

  if (f.type === 'text') {
    return (
      <Field label={f.label} hint={f.hint}>
        {f.lines ? (
          <textarea className="textarea code calc-area" rows={f.lines} value={value} placeholder={f.placeholder} spellCheck={false} onChange={(e) => onChange(e.target.value)} />
        ) : (
          <input className="input" value={value} placeholder={f.placeholder} onChange={(e) => onChange(e.target.value)} />
        )}
      </Field>
    );
  }

  if (f.type === 'date') {
    return (
      <Field label={f.label} hint={f.hint}>
        <input className="input" type="date" value={value} onChange={(e) => onChange(e.target.value)} />
      </Field>
    );
  }

  return (
    <Field label={f.label} hint={f.hint}>
      <div className="calc-in">
        {f.prefix && <i>{f.prefix}</i>}
        <input
          type="number"
          inputMode="decimal"
          value={value}
          min={f.min}
          max={f.max}
          step={f.step ?? 'any'}
          placeholder={f.placeholder}
          onChange={(e) => onChange(e.target.value)}
        />
        {suffix && <i>{suffix}</i>}
      </div>
    </Field>
  );
}

function RowsInput({ field, value, onChange }: { field: CalcField; value: string; onChange: (v: string) => void }) {
  const rows = parseRows(value);
  const cols = field.columns ?? [];
  const template = `${cols.map((c) => (c.type === 'text' ? 'minmax(0, 1.5fr)' : 'minmax(0, 1fr)')).join(' ')} 36px`;
  const update = (next: string[][]) => onChange(JSON.stringify(next));
  const edit = (i: number, j: number, x: string) => {
    const next = rows.map((r) => cols.map((_, k) => r[k] ?? ''));
    next[i][j] = x;
    update(next);
  };

  return (
    <fieldset className="calc-seg calc-set">
      <legend className="sr">{field.label}</legend>
      <span aria-hidden="true">{field.label}</span>
      <div className="calc-rows">
        {rows.length > 0 && (
          <div className="calc-row head" style={{ gridTemplateColumns: template }} aria-hidden="true">
            {cols.map((c) => (
              <span key={c.id}>{c.label}</span>
            ))}
          </div>
        )}
        {rows.map((r, i) => (
          <div className="calc-row" key={i} style={{ gridTemplateColumns: template }}>
            {cols.map((c, j) => (
              <input
                key={c.id}
                className="input"
                type={c.type === 'number' ? 'number' : 'text'}
                inputMode={c.type === 'number' ? 'decimal' : undefined}
                step={c.type === 'number' ? 'any' : undefined}
                value={r[j] ?? ''}
                placeholder={c.placeholder}
                aria-label={`${c.label}, row ${i + 1}`}
                onChange={(e) => edit(i, j, e.target.value)}
              />
            ))}
            <button type="button" className="calc-x" aria-label={`Remove row ${i + 1}`} onClick={() => update(rows.filter((_, k) => k !== i))}>
              ×
            </button>
          </div>
        ))}
      </div>
      <button type="button" className="btn ghost sm" onClick={() => update([...rows, cols.map(() => '')])}>
        {field.addLabel ?? 'Add row'}
      </button>
      {field.hint && <small>{field.hint}</small>}
    </fieldset>
  );
}

function Result({ out }: { out: CalcOutput }) {
  if (out.hint) {
    return (
      <div className="stack calc-out">
        <Notice>{out.hint}</Notice>
      </div>
    );
  }
  const primary = out.results.find((r) => r.primary) ?? out.results[0];
  const rest = out.results.filter((r) => r !== primary);
  const tables = [...(out.table ? [out.table] : []), ...(out.tables ?? [])];

  return (
    <div className="stack calc-out">
      {primary && (
        <div className="calc-primary" aria-live="polite">
          <div className="top">
            <span className="result-label">{primary.label}</span>
            <CopyButton text={primary.value} className="btn ghost sm" />
          </div>
          <div className="result">{primary.value}</div>
          {out.summary && <p>{out.summary}</p>}
        </div>
      )}
      {rest.length > 0 && (
        <Stats>
          {rest.map((r, i) => (
            <Stat key={`${r.label}-${i}`} label={r.label} value={r.value} />
          ))}
        </Stats>
      )}
      {out.bars && <Bars bars={out.bars} />}
      {out.note && <Notice>{out.note}</Notice>}
      {tables.map((t, i) => (
        <TableView key={`${t.title ?? ''}-${i}`} table={t} />
      ))}
    </div>
  );
}

function Bars({ bars }: { bars: CalcBar[] }) {
  const total = bars.reduce((s, b) => s + Math.max(0, b.value), 0);
  if (!(total > 0)) return null;
  const share = (b: CalcBar) => Math.max(0, b.value) / total;
  return (
    <div className="calc-bars">
      <div className="calc-stack" role="img" aria-label={bars.map((b) => `${b.label} ${fmt(share(b) * 100, 1)}%`).join(', ')}>
        {bars.map((b, i) => (share(b) > 0 ? <i key={b.label} className={`calc-t${Math.min(i, 2)}`} style={{ width: `${share(b) * 100}%` }} /> : null))}
      </div>
      <ul className="calc-legend">
        {bars.map((b, i) => (
          <li key={b.label}>
            <i className={`calc-t${Math.min(i, 2)}`} />
            <span>{b.label}</span>
            <b>{b.display ?? fmt(b.value)}</b>
            <em>{fmt(share(b) * 100, 1)}%</em>
          </li>
        ))}
      </ul>
    </div>
  );
}

const LIMIT = 10;

function TableView({ table }: { table: CalcTable }) {
  const [all, setAll] = useState(false);
  const long = table.rows.length > LIMIT + 2;
  const rows = long && !all ? table.rows.slice(0, LIMIT) : table.rows;
  const textCols = table.head.map((_, j) => j > 0 && table.rows.some((r) => /[a-z]{3}/i.test(r[j] ?? '')));

  return (
    <div className="stack tight">
      {table.title && <p className="calc-cap">{table.title}</p>}
      <div className="scroll-x">
        <table className="table calc-table">
          <thead>
            <tr>
              {table.head.map((h, j) => (
                <th key={j} className={textCols[j] ? 'txt' : undefined}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className={i === table.highlight ? 'on' : undefined}>
                {r.map((c, j) => (
                  <td key={j} className={textCols[j] ? 'txt' : undefined}>
                    {c}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {long && (
        <div>
          <button type="button" className="linkish" onClick={() => setAll(!all)}>
            {all ? 'Show fewer rows' : `Show all ${table.rows.length} rows`}
          </button>
        </div>
      )}
    </div>
  );
}
