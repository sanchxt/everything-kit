import { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CopyButton, Field } from '../../components/ui';
import { randomInt } from '../../lib/files';
import { entropyBits, strengthLabel } from '../../lib/util-random';
import '../../styles/util.css';

const SETS = { lower: 'abcdefghijklmnopqrstuvwxyz', upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', digits: '0123456789', symbols: '!@#$%^&*()-_=+[]{};:,.?' };
type SetKey = keyof typeof SETS;
const LOOK_ALIKE = /[Il1O0]/g;

export default function PasswordGenerator() {
  const [length, setLength] = useState(20);
  const [on, setOn] = useState<Record<SetKey, boolean>>({ lower: true, upper: true, digits: true, symbols: true });
  const [noLookAlike, setNoLookAlike] = useState(false);
  const [password, setPassword] = useState('');

  const pools = useMemo(
    () =>
      (Object.keys(SETS) as SetKey[])
        .filter((k) => on[k])
        .map((k) => (noLookAlike ? SETS[k].replace(LOOK_ALIKE, '') : SETS[k])),
    [on, noLookAlike],
  );

  const generate = useCallback(() => {
    if (!pools.length) return setPassword('');
    const pool = pools.join('');
    const chars = pools.slice(0, length).map((p) => p[randomInt(p.length)]);
    while (chars.length < length) chars.push(pool[randomInt(pool.length)]);
    for (let i = chars.length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    setPassword(chars.join(''));
  }, [length, pools]);

  useEffect(generate, [generate]);

  const bits = password ? entropyBits(length, pools.join('').length) : 0;
  const label = strengthLabel(bits);
  const level = bits < 40 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;

  return (
    <div className="stack">
      <div className="result">{password || 'Pick at least one character set'}</div>
      {password && (
        <div className="stack tight">
          <div className={`meter${level === 4 ? ' top' : ''}`} aria-hidden="true">
            {[1, 2, 3, 4].map((n) => <i key={n} className={n <= level ? 'on' : ''} />)}
          </div>
          <p className="small muted">
            <b className="mono" style={{ color: 'var(--ink)' }}>{label}</b> · about {Math.floor(bits)} bits of entropy
          </p>
        </div>
      )}
      <Field label={`Length: ${length}`}>
        <input type="range" min={6} max={64} value={length} onChange={(e) => setLength(+e.target.value)} />
      </Field>
      <div className="row">
        {(Object.keys(SETS) as SetKey[]).map((k) => (
          <Check key={k} checked={on[k]} onChange={(v) => setOn({ ...on, [k]: v })}>
            {k[0].toUpperCase() + k.slice(1)}
          </Check>
        ))}
        <Check checked={noLookAlike} onChange={setNoLookAlike}>Exclude look-alikes (I l 1 O 0)</Check>
      </div>
      <div className="row">
        <button className="btn" onClick={generate}>New password</button>
        <CopyButton text={password} />
      </div>
    </div>
  );
}
