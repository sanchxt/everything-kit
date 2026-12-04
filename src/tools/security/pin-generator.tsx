import { useEffect, useState } from 'react';
import { Check, CopyButton, Field, Notice, Segmented } from '../../components/ui';
import { randomInt } from '../../lib/files';
import '../../styles/util.css';

type LengthChoice = 4 | 6 | 8 | 'custom';

const COMMON = new Set([
  '1234', '1111', '0000', '1212', '7777', '1004', '2000', '4444', '2222', '6969', '9999', '3333', '5555', '6666', '1122', '1313', '8888', '4321', '2001', '1010',
  '0007', '1007', '0123', '1230', '2580', '0852', '1478', '3698', '1357', '2468', '1379', '7410', '0911', '1123', '2112', '5683', '1984', '0101', '1221', '2323',
  '123456', '654321', '111111', '000000', '123123', '112233', '121212', '696969', '159753', '666666', '147258', '987654', '789456', '520520', '123321', '258369',
  '12345678', '87654321', '11111111', '00000000', '12341234', '11223344', '12121212', '20202020',
]);

interface Rules {
  noAdjacent: boolean;
  noSequence: boolean;
  noCommon: boolean;
}

function hasRun(pin: string) {
  let up = 1;
  let down = 1;
  for (let i = 1; i < pin.length; i++) {
    const d = pin.charCodeAt(i) - pin.charCodeAt(i - 1);
    up = d === 1 ? up + 1 : 1;
    down = d === -1 ? down + 1 : 1;
    if (up >= 3 || down >= 3) return true;
  }
  return false;
}

function isRepeatedBlock(pin: string) {
  for (let size = 1; size <= pin.length / 2; size++) {
    if (pin.length % size) continue;
    if (pin.slice(0, size).repeat(pin.length / size) === pin) return true;
  }
  return false;
}

function isCommon(pin: string) {
  if (COMMON.has(pin)) return true;
  if (pin.length === 4 && /^(19|20)\d\d$/.test(pin)) return true;
  return isRepeatedBlock(pin);
}

function onePin(length: number, rules: Rules) {
  let out = '';
  let prev = -1;
  for (let i = 0; i < length; i++) {
    let d: number;
    if (rules.noAdjacent && prev >= 0) {
      d = randomInt(9);
      if (d >= prev) d++;
    } else d = randomInt(10);
    out += d;
    prev = d;
  }
  return out;
}

function makePins(length: number, count: number, rules: Rules, unique: boolean) {
  const out: string[] = [];
  const seen = new Set<string>();
  let tries = 0;
  while (out.length < count) {
    if (++tries > count * 2000 + 10000) return null;
    const pin = onePin(length, rules);
    if (rules.noSequence && hasRun(pin)) continue;
    if (rules.noCommon && isCommon(pin)) continue;
    if (unique && seen.has(pin)) continue;
    seen.add(pin);
    out.push(pin);
  }
  return out;
}

export default function PinGenerator() {
  const [choice, setChoice] = useState<LengthChoice>(4);
  const [customText, setCustom] = useState('5');
  const [countText, setCount] = useState('5');
  const [rules, setRules] = useState<Rules>({ noAdjacent: true, noSequence: true, noCommon: true });
  const [unique, setUnique] = useState(true);
  const [roll, setRoll] = useState(0);
  const [pins, setPins] = useState<string[]>([]);
  const [error, setError] = useState('');

  const length = choice === 'custom' ? Number(customText) : choice;
  const count = Number(countText);

  useEffect(() => {
    if (!Number.isInteger(length) || length < 3 || length > 32) {
      setPins([]);
      return setError('PIN length should be from 3 to 32 digits.');
    }
    if (!Number.isInteger(count) || count < 1 || count > 500) {
      setPins([]);
      return setError('Make from 1 to 500 PINs at a time.');
    }
    const list = makePins(length, count, rules, unique);
    if (!list) {
      setPins([]);
      return setError('Could not make that many different PINs with these rules. Ask for fewer, or turn a rule off.');
    }
    setError('');
    setPins(list);
  }, [length, count, rules, unique, roll]);

  const rule = (k: keyof Rules) => (v: boolean) => setRules({ ...rules, [k]: v });

  return (
    <div className="stack">
      <div className="row" style={{ alignItems: 'end' }}>
        <div className="field">
          <span>Digits</span>
          <Segmented label="PIN length" value={choice} options={[4, 6, 8, { value: 'custom', label: 'Custom' }] as const} onChange={setChoice} />
        </div>
        {choice === 'custom' && (
          <Field label="Length">
            <input className="input" type="number" min={3} max={32} value={customText} onChange={(e) => setCustom(e.target.value)} style={{ maxWidth: 120 }} />
          </Field>
        )}
        <Field label="How many">
          <input className="input" type="number" min={1} max={500} value={countText} onChange={(e) => setCount(e.target.value)} style={{ maxWidth: 120 }} />
        </Field>
      </div>

      <div className="stack tight">
        <Check checked={rules.noAdjacent} onChange={rule('noAdjacent')}>No digit twice in a row (like 11)</Check>
        <Check checked={rules.noSequence} onChange={rule('noSequence')}>No runs of three or more (like 123 or 987)</Check>
        <Check checked={rules.noCommon} onChange={rule('noCommon')}>Avoid common PINs, years and repeated patterns (like 1212)</Check>
        <Check checked={unique} onChange={setUnique}>No duplicates in the list</Check>
      </div>

      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : (
        <ul className="gen-list big" aria-live="polite">
          {pins.map((p, i) => (
            <li key={`${i}-${p}`}>
              <code>{p}</code>
              <CopyButton text={p} className="btn ghost sm" />
            </li>
          ))}
        </ul>
      )}

      <div className="actions">
        <button type="button" className="btn" onClick={() => setRoll((r) => r + 1)}>New PINs</button>
        <CopyButton text={pins.join('\n')} label="Copy all" />
      </div>
      <p className="small muted">Made with your browser's secure random generator. Nothing leaves this page.</p>
    </div>
  );
}
