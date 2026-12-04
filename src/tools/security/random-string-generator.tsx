import { useEffect, useMemo, useState } from 'react';
import { Check, CopyButton, Field, Notice, Stat, Stats, downloadBlob } from '../../components/ui';
import { randomInt } from '../../lib/files';
import { entropyBits, strengthLabel } from '../../lib/util-random';
import '../../styles/util.css';

const SETS = {
  lower: 'abcdefghijklmnopqrstuvwxyz',
  upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  digits: '0123456789',
  symbols: '!@#$%^&*()-_=+[]{};:,.?/~',
};
type SetKey = keyof typeof SETS;
type Sets = Record<SetKey, boolean>;

const SET_LABEL: Record<SetKey, string> = { lower: 'Lowercase a–z', upper: 'Uppercase A–Z', digits: 'Digits 0–9', symbols: 'Symbols' };

interface Preset {
  id: string;
  label: string;
  sets: Sets;
  custom: string;
  length: number;
}

const NONE: Sets = { lower: false, upper: false, digits: false, symbols: false };

const PRESETS: Preset[] = [
  { id: 'alnum', label: 'Alphanumeric', sets: { ...NONE, lower: true, upper: true, digits: true }, custom: '', length: 24 },
  { id: 'hex', label: 'Hex', sets: NONE, custom: '0123456789abcdef', length: 32 },
  { id: 'b64', label: 'Base64url', sets: { ...NONE, lower: true, upper: true, digits: true }, custom: '-_', length: 43 },
  { id: 'nano', label: 'Nano ID style', sets: { ...NONE, lower: true, upper: true, digits: true }, custom: '_-', length: 21 },
  { id: 'all', label: 'Everything', sets: { lower: true, upper: true, digits: true, symbols: true }, custom: '', length: 32 },
];

function alphabetOf(sets: Sets, custom: string) {
  const chars = (Object.keys(SETS) as SetKey[]).filter((k) => sets[k]).map((k) => SETS[k]).join('') + custom;
  return [...new Set(Array.from(chars))].filter((c) => c.trim() !== '' || c === ' ');
}

function makeString(alphabet: string[], length: number) {
  let s = '';
  for (let i = 0; i < length; i++) s += alphabet[randomInt(alphabet.length)];
  return s;
}

export default function RandomStringGenerator() {
  const [sets, setSets] = useState<Sets>(PRESETS[0].sets);
  const [custom, setCustom] = useState('');
  const [lengthText, setLength] = useState('24');
  const [countText, setCount] = useState('5');
  const [roll, setRoll] = useState(0);
  const [list, setList] = useState<string[]>([]);

  const alphabet = useMemo(() => alphabetOf(sets, custom), [sets, custom]);
  const length = Number(lengthText);
  const count = Number(countText);

  const error = !alphabet.length
    ? 'Pick at least one character set, or type your own characters.'
    : !Number.isInteger(length) || length < 1 || length > 4096
      ? 'Length should be from 1 to 4096.'
      : !Number.isInteger(count) || count < 1 || count > 1000
        ? 'Make from 1 to 1000 strings at a time.'
        : '';

  useEffect(() => {
    if (error) return setList([]);
    setList(Array.from({ length: count }, () => makeString(alphabet, length)));
  }, [alphabet, length, count, error, roll]);

  const active = PRESETS.find((p) => p.custom === custom && String(p.length) === lengthText && (Object.keys(SETS) as SetKey[]).every((k) => p.sets[k] === sets[k]));
  const bits = error ? 0 : entropyBits(length, alphabet.length);
  const text = list.join('\n');

  return (
    <div className="stack">
      <div className="field">
        <span>Presets</span>
        <div className="actions">
          {PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className={`chip${active?.id === p.id ? ' on' : ''}`}
              aria-pressed={active?.id === p.id}
              onClick={() => {
                setSets(p.sets);
                setCustom(p.custom);
                setLength(String(p.length));
              }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      <div className="row">
        <Field label="Length">
          <input className="input" type="number" min={1} max={4096} value={lengthText} onChange={(e) => setLength(e.target.value)} />
        </Field>
        <Field label="How many">
          <input className="input" type="number" min={1} max={1000} value={countText} onChange={(e) => setCount(e.target.value)} />
        </Field>
      </div>

      <div className="row" style={{ alignItems: 'center' }}>
        {(Object.keys(SETS) as SetKey[]).map((k) => (
          <Check key={k} checked={sets[k]} onChange={(v) => setSets({ ...sets, [k]: v })}>{SET_LABEL[k]}</Check>
        ))}
      </div>
      <Field label="Extra characters" hint="Added to the sets above. Use these alone by unticking every set.">
        <input className="input code" value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="e.g. -_ or a custom alphabet" spellCheck={false} />
      </Field>

      {error ? (
        <Notice tone="error">{error}</Notice>
      ) : (
        <>
          <Stats>
            <Stat label="Entropy per string" value={`${Math.floor(bits)} bits`} />
            <Stat label="Strength" value={strengthLabel(bits)} />
            <Stat label="Alphabet size" value={alphabet.length} />
          </Stats>
          <ul className="gen-list" aria-live="polite">
            {list.map((s, i) => (
              <li key={i}>
                <code>{s}</code>
                <CopyButton text={s} className="btn ghost sm" />
              </li>
            ))}
          </ul>
        </>
      )}

      <div className="actions">
        <button type="button" className="btn" onClick={() => setRoll((r) => r + 1)} disabled={!!error}>Generate again</button>
        <CopyButton text={text} label="Copy all" />
        <button type="button" className="btn ghost" disabled={!text} onClick={() => downloadBlob(new Blob([text + '\n'], { type: 'text/plain' }), 'random-strings.txt')}>Download .txt</button>
      </div>
      <p className="small muted">Each character is picked with equal chance using your browser's secure random generator.</p>
    </div>
  );
}
