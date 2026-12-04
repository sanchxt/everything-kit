import { useMemo, useState } from 'react';
import { Check, CopyButton, Field, Notice, Segmented, Stat, Stats } from '../../components/ui';
import '../../styles/dev.css';

type BaseChoice = 2 | 8 | 10 | 16 | 'custom';

const DIGITS = '0123456789abcdefghijklmnopqrstuvwxyz';
const PREFIX: Record<number, RegExp> = { 2: /^0b/i, 8: /^0o/i, 16: /^0x/i };
const baseName: Record<number, string> = { 2: 'Binary', 8: 'Octal', 10: 'Decimal', 16: 'Hexadecimal' };

function parse(raw: string, base: number): { value: bigint } | { error: string } | null {
  let s = raw.trim().replace(/[\s_',]/g, '');
  if (!s) return null;
  let neg = false;
  if (s[0] === '-' || s[0] === '+') {
    neg = s[0] === '-';
    s = s.slice(1);
  }
  if (PREFIX[base]) s = s.replace(PREFIX[base], '');
  if (!s) return { error: 'Enter some digits after the sign or prefix.' };
  if (s.includes('.')) return { error: 'Only whole numbers are supported. Remove the decimal point.' };
  let v = 0n;
  const b = BigInt(base);
  for (const ch of s.toLowerCase()) {
    const d = DIGITS.indexOf(ch);
    if (d < 0 || d >= base) {
      const allowed = base <= 10 ? `0–${base - 1}` : `0–9 and a–${DIGITS[base - 1]}`;
      return { error: `“${ch}” is not a valid digit in base ${base}. Use ${allowed}.` };
    }
    v = v * b + BigInt(d);
  }
  return { value: neg ? -v : v };
}

function group(digits: string, size: number, sep: string) {
  const out: string[] = [];
  for (let i = digits.length; i > 0; i -= size) out.unshift(digits.slice(Math.max(0, i - size), i));
  return out.join(sep);
}

const groupSize: Record<number, [number, string]> = { 2: [4, ' '], 8: [3, ' '], 10: [3, ','], 16: [4, ' '] };

function show(v: bigint, base: number, grouped: boolean, upper: boolean) {
  const neg = v < 0n;
  let s = (neg ? -v : v).toString(base);
  if (upper) s = s.toUpperCase();
  if (grouped) {
    const [size, sep] = groupSize[base] ?? [4, ' '];
    s = group(s, size, sep);
  }
  return (neg ? '-' : '') + s;
}

function bitLength(v: bigint) {
  const a = v < 0n ? -v : v;
  return a === 0n ? 0 : a.toString(2).length;
}

export default function NumberBaseConverter() {
  const [input, setInput] = useState('255');
  const [choice, setChoice] = useState<BaseChoice>(10);
  const [custom, setCustom] = useState(36);
  const [other, setOther] = useState(36);
  const [grouped, setGrouped] = useState(true);
  const [upper, setUpper] = useState(true);

  const base = choice === 'custom' ? Math.min(36, Math.max(2, Math.floor(custom) || 2)) : choice;
  const otherBase = Math.min(36, Math.max(2, Math.floor(other) || 2));
  const r = useMemo(() => parse(input, base), [input, base]);
  const value = r && 'value' in r ? r.value : null;

  const twos = useMemo(() => {
    if (value === null || value >= 0n) return null;
    const need = bitLength(-value - 1n) + 1;
    let width = 8;
    while (width < need) width *= 2;
    const wrapped = (1n << BigInt(width)) + value;
    return { width, bin: wrapped.toString(2).padStart(width, '1'), hex: wrapped.toString(16).toUpperCase() };
  }, [value]);

  const rows: [string, number][] = [
    ['Binary', 2],
    ['Octal', 8],
    ['Decimal', 10],
    ['Hexadecimal', 16],
  ];
  if (![2, 8, 10, 16].includes(otherBase)) rows.push([`Base ${otherBase}`, otherBase]);

  return (
    <div className="stack">
      <div className="row">
        <Field label={`Number in ${baseName[base] ?? `base ${base}`}`}>
          <input className="input code" value={input} onChange={(e) => setInput(e.target.value)} spellCheck={false} autoComplete="off" placeholder="255" autoFocus />
        </Field>
      </div>
      <div className="row">
        <Segmented
          label="Input base"
          value={choice}
          onChange={setChoice}
          options={[{ value: 2, label: '2' }, { value: 8, label: '8' }, { value: 10, label: '10' }, { value: 16, label: '16' }, { value: 'custom', label: 'Other' }]}
        />
        {choice === 'custom' && (
          <Field label="Input base (2–36)">
            <input className="input" type="number" min={2} max={36} value={custom} onChange={(e) => setCustom(+e.target.value)} />
          </Field>
        )}
      </div>

      {r && 'error' in r && <Notice tone="error">{r.error}</Notice>}

      {value !== null && (
        <>
          <div className="dev-rows">
            {rows.map(([label, b]) => {
              const plain = show(value, b, false, upper && b > 10);
              return (
                <div key={b} className="dev-row">
                  <span className="k">
                    {label}
                    <small>base {b}</small>
                  </span>
                  <span className="v">{show(value, b, grouped, upper && b > 10)}</span>
                  <CopyButton text={plain} className="btn ghost sm" />
                </div>
              );
            })}
            {twos && (
              <div className="dev-row">
                <span className="k">
                  Two’s complement
                  <small>{twos.width}-bit</small>
                </span>
                <span className="v">
                  {grouped ? group(twos.bin, 4, ' ') : twos.bin}
                  <br />
                  0x{twos.hex}
                </span>
                <CopyButton text={twos.bin} className="btn ghost sm" />
              </div>
            )}
          </div>
          <div className="actions">
            <Check checked={grouped} onChange={setGrouped}>Group digits</Check>
            <Check checked={upper} onChange={setUpper}>Uppercase letters</Check>
            <Field label="Also show base">
              <input className="input" type="number" min={2} max={36} value={other} onChange={(e) => setOther(+e.target.value)} style={{ width: 100 }} />
            </Field>
          </div>
          <Stats>
            <Stat label="Bit length" value={bitLength(value)} />
            <Stat label="Bytes" value={Math.max(1, Math.ceil(bitLength(value) / 8))} />
            <Stat label="Decimal digits" value={(value < 0n ? -value : value).toString().length} />
          </Stats>
        </>
      )}
    </div>
  );
}
