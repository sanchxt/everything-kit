import { useMemo, useState } from 'react';
import { Field, Output, Segmented } from '../../components/ui';
import { BLACK, WHITE, fromLch, hex, mix, parse, readableOn, toLch, type Rgba } from '../../lib/design-color';
import { ColorField, Group } from '../../lib/design-ui';
import '../../styles/design.css';

const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const LIGHT = [0.975, 0.935, 0.88, 0.8, 0.71, 0.62, 0.54, 0.46, 0.38, 0.31, 0.22];
const CHROMA = [0.12, 0.25, 0.45, 0.7, 0.9, 1, 1, 0.92, 0.8, 0.68, 0.55];

function scale(base: Rgba) {
  const { l, c, h } = toLch(base);
  let k = 0;
  LIGHT.forEach((v, i) => Math.abs(v - l) < Math.abs(LIGHT[k] - l) && (k = i));
  return STEPS.map((step, i) => {
    if (i === k) return { step, color: base, base: true };
    const end = LIGHT[i < k ? 0 : LIGHT.length - 1];
    const L = end + ((LIGHT[i] - end) * (l - end)) / (LIGHT[k] - end);
    const C = Math.min(0.37, (c * CHROMA[i]) / CHROMA[k]);
    return { step, color: fromLch(L, C, h), base: false };
  });
}

const slug = (s: string) => s.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'color';

function Step({ label, color, base }: { label: string; color: Rgba; base?: boolean }) {
  const [done, setDone] = useState(false);
  const v = hex(color);
  return (
    <button
      type="button"
      className={`ds-step${base ? ' base' : ''}`}
      style={{ background: v, color: readableOn(color) }}
      title={`Copy ${v}`}
      onClick={async () => {
        await navigator.clipboard.writeText(v);
        setDone(true);
        setTimeout(() => setDone(false), 1100);
      }}
    >
      <b>{label}</b>
      <span>{done ? 'Copied' : v}</span>
    </button>
  );
}

export default function TintsAndShades() {
  const [base, setBase] = useState<Rgba>(() => parse('#e4472c')!);
  const [mode, setMode] = useState<'scale' | 'mix'>('scale');
  const [name, setName] = useState('brand');
  const [out, setOut] = useState<'css' | 'tailwind'>('css');
  const [pct, setPct] = useState(10);

  const id = slug(name);
  const steps = useMemo(() => scale(base), [base]);
  const mixes = useMemo(() => {
    const amounts: number[] = [];
    for (let p = pct; p < 100; p += pct) amounts.push(p);
    return {
      tints: amounts.map((p) => ({ p, color: mix(base, WHITE, p / 100) })),
      shades: amounts.map((p) => ({ p, color: mix(base, BLACK, p / 100) })),
    };
  }, [base, pct]);

  const scaleCss = `:root {\n${steps.map((s) => `  --${id}-${s.step}: ${hex(s.color)};`).join('\n')}\n}`;
  const scaleTw = `${/^[a-z_$][\w$]*$/i.test(id) ? id : `'${id}'`}: {\n${steps.map((s) => `  ${s.step}: '${hex(s.color)}',`).join('\n')}\n}`;
  const mixCss = `:root {\n  --${id}: ${hex(base)};\n${mixes.tints.map((t) => `  --${id}-tint-${t.p}: ${hex(t.color)};`).join('\n')}\n${mixes.shades.map((t) => `  --${id}-shade-${t.p}: ${hex(t.color)};`).join('\n')}\n}`;

  return (
    <div className="stack">
      <div className="row">
        <div style={{ flex: '2 1 260px' }}>
          <ColorField label="Colour" value={base} onChange={(c) => setBase({ ...c, a: 1 })} />
        </div>
        <Field label="Name">
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} spellCheck={false} autoComplete="off" />
        </Field>
      </div>
      <div className="actions">
      <Segmented
        label="Mode"
        value={mode}
        options={[
          { value: 'scale', label: '50 to 950 scale' },
          { value: 'mix', label: 'Mix with white and black' },
        ]}
        onChange={setMode}
      />
      </div>

      {mode === 'scale' ? (
        <>
          <div className="ds-scale">
            {steps.map((s) => (
              <Step key={s.step} label={String(s.step)} color={s.color} base={s.base} />
            ))}
          </div>
          <p className="small muted">
            Steps are spaced by OKLCH lightness. Your colour sits at step {steps.find((s) => s.base)!.step} (outlined) and is kept exactly. Click a step to copy it.
          </p>
          <div className="stack tight">
            <div className="actions">
            <Segmented
              label="Output format"
              value={out}
              options={[
                { value: 'css', label: 'CSS variables' },
                { value: 'tailwind', label: 'Tailwind colours' },
              ]}
              onChange={setOut}
            />
            </div>
            <Output label={out === 'css' ? 'CSS variables' : 'Tailwind colours object'} value={out === 'css' ? scaleCss : scaleTw} rows={14} />
          </div>
        </>
      ) : (
        <>
          <Group label="Step">
            <Segmented label="Mix step" value={pct} options={[5, 10, 20, 25].map((v) => ({ value: v, label: `${v}%` }))} onChange={setPct} />
          </Group>
          <div className="stack tight">
            <span className="result-label">Tints (mixed with white)</span>
            <div className="ds-mixrow">
              <Step label="0%" color={base} base />
              {mixes.tints.map((t) => (
                <Step key={t.p} label={`${t.p}%`} color={t.color} />
              ))}
            </div>
          </div>
          <div className="stack tight">
            <span className="result-label">Shades (mixed with black)</span>
            <div className="ds-mixrow">
              <Step label="0%" color={base} base />
              {mixes.shades.map((t) => (
                <Step key={t.p} label={`${t.p}%`} color={t.color} />
              ))}
            </div>
          </div>
          <p className="small muted">Each step mixes the colour with white or black in sRGB, the same as CSS color-mix(in srgb, …).</p>
          <Output label="CSS variables" value={mixCss} rows={12} />
        </>
      )}
    </div>
  );
}
