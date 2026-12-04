import { useState } from 'react';
import { Field } from '../components/ui';
import { convert, dimensions } from './data/units';

const fmt = (n: number) => (Number.isFinite(n) ? Number(n.toPrecision(10)).toLocaleString('en', { maximumFractionDigits: 10 }) : '');

export default function UnitConverter({ dimension }: { dimension: string }) {
  const dim = dimensions.find((d) => d.id === dimension)!;
  const [value, setValue] = useState('1');
  const [from, setFrom] = useState(dim.from);
  const [to, setTo] = useState(dim.to);
  const n = parseFloat(value);
  const label = (id: string) => dim.units.find((u) => u.id === id)!.label;

  return (
    <div className="stack">
      <div className="row">
        <Field label="Value">
          <input className="input" type="number" value={value} onChange={(e) => setValue(e.target.value)} />
        </Field>
        <Field label="From">
          <select className="select" value={from} onChange={(e) => setFrom(e.target.value)}>
            {dim.units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
        </Field>
        <button className="btn ghost" onClick={() => { setFrom(to); setTo(from); }} aria-label="Swap units">⇄</button>
        <Field label="To">
          <select className="select" value={to} onChange={(e) => setTo(e.target.value)}>
            {dim.units.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
          </select>
        </Field>
      </div>
      <div>
        <div className="result">{Number.isFinite(n) ? fmt(convert(dim, n, from, to)) : '—'}</div>
        <div className="muted">{label(to)}</div>
      </div>
      {Number.isFinite(n) && (
        <table className="table">
          <tbody>
            {dim.units.filter((u) => u.id !== from).map((u) => (
              <tr key={u.id}><td>{u.label}</td><td>{fmt(convert(dim, n, from, u.id))}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
