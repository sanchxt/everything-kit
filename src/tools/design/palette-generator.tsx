import { useMemo, useState } from 'react';
import { Check, Field, Notice, Output, Segmented, downloadBlob } from '../../components/ui';
import { canvasToBlob, makeCanvas } from '../../lib/files';
import { fromLch, hex, hslText, oklchText, parse, readableOn, rgbText, toLch, type Rgba } from '../../lib/design-color';
import { ColorField } from '../../lib/design-ui';
import '../../styles/design.css';

type Harmony = 'complementary' | 'analogous' | 'triadic' | 'split' | 'tetradic' | 'mono';

const harmonies: { value: Harmony; label: string; note: string }[] = [
  { value: 'complementary', label: 'Complementary', note: 'The base and the hue opposite it (180°).' },
  { value: 'analogous', label: 'Analogous', note: 'Neighbouring hues, 30° apart.' },
  { value: 'triadic', label: 'Triadic', note: 'Three hues spaced evenly, 120° apart.' },
  { value: 'split', label: 'Split complementary', note: 'The base and the two hues either side of its opposite (150° and 210°).' },
  { value: 'tetradic', label: 'Tetradic', note: 'Four hues spaced evenly, 90° apart.' },
  { value: 'mono', label: 'Monochromatic', note: 'One hue at five lightness levels.' },
];

const offsets: Record<Exclude<Harmony, 'mono'>, number[]> = {
  complementary: [0, 180],
  analogous: [-60, -30, 0, 30, 60],
  triadic: [0, 120, 240],
  split: [0, 150, 210],
  tetradic: [0, 90, 180, 270],
};

interface Swatch {
  color: Rgba;
  base: boolean;
}

function build(base: Rgba, harmony: Harmony): Swatch[] {
  const { l, c, h } = toLch(base);
  if (harmony === 'mono') {
    const levels = [0.32, 0.47, 0.62, 0.77, 0.92];
    let near = 0;
    levels.forEach((v, i) => Math.abs(v - l) < Math.abs(levels[near] - l) && (near = i));
    return levels.map((v, i) => (i === near ? { color: base, base: true } : { color: fromLch(v, c, h), base: false }));
  }
  return offsets[harmony].map((o) => (o === 0 ? { color: base, base: true } : { color: fromLch(l, c, (h + o + 360) % 360), base: false }));
}

function CopyRow({ k, v }: { k: string; v: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="ds-copy"
      title={`Copy ${v}`}
      onClick={async () => {
        await navigator.clipboard.writeText(v);
        setDone(true);
        setTimeout(() => setDone(false), 1100);
      }}
    >
      <b>{done ? 'Copied' : v}</b>
      <span>{k}</span>
    </button>
  );
}

async function strip(colors: Rgba[], labels: boolean) {
  const size = 240;
  const { canvas, ctx } = makeCanvas(size * colors.length, size);
  colors.forEach((c, i) => {
    ctx.fillStyle = hex(c);
    ctx.fillRect(i * size, 0, size, size);
    if (labels) {
      ctx.fillStyle = readableOn(c);
      ctx.font = '600 20px "Geist Mono Variable", ui-monospace, monospace';
      ctx.textBaseline = 'bottom';
      ctx.fillText(hex(c).toUpperCase(), i * size + 18, size - 16);
    }
  });
  const blob = await canvasToBlob(canvas);
  canvas.width = 0;
  return blob;
}

export default function PaletteGenerator() {
  const [base, setBase] = useState<Rgba>(() => parse('#e4472c')!);
  const [harmony, setHarmony] = useState<Harmony>('complementary');
  const [format, setFormat] = useState<'css' | 'json'>('css');
  const [labels, setLabels] = useState(true);

  const swatches = useMemo(() => build(base, harmony), [base, harmony]);
  const grey = toLch(base).c < 0.02 && harmony !== 'mono';

  const css = `:root {\n${swatches.map((s, i) => `  --palette-${i + 1}: ${hex(s.color)};`).join('\n')}\n}`;
  const json = JSON.stringify(
    swatches.map((s) => ({ hex: hex(s.color), rgb: rgbText(s.color), hsl: hslText(s.color), oklch: oklchText(s.color) })),
    null,
    2,
  );
  const note = harmonies.find((x) => x.value === harmony)!.note;

  return (
    <div className="stack">
      <div className="split side ds-split">
        <div className="stack">
          <ColorField label="Base colour" value={base} onChange={(c) => setBase({ ...c, a: 1 })} hint="HEX, rgb(), hsl(), oklch() or a colour name." />
          <Field label="Harmony">
            <select className="select" value={harmony} onChange={(e) => setHarmony(e.target.value as Harmony)}>
              {harmonies.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </Field>
          <p className="small muted">{note} Hues turn in OKLCH, so every colour keeps the base colour's lightness.</p>
          {grey && <Notice>This colour has almost no hue, so the harmony colours look alike. Pick a stronger colour to see a difference.</Notice>}
        </div>
        <div className="ds-swatches">
          {swatches.map((s, i) => (
            <div key={i} className="ds-card">
              <div className="ds-fill" style={{ background: hex(s.color), color: readableOn(s.color) }}>
                {s.base ? 'Base' : `Colour ${i + 1}`}
              </div>
              <div className="ds-vals">
                <CopyRow k="HEX" v={hex(s.color)} />
                <CopyRow k="RGB" v={rgbText(s.color)} />
                <CopyRow k="HSL" v={hslText(s.color)} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="stack tight">
        <div className="actions">
          <Segmented
            label="Export format"
            value={format}
            options={[
              { value: 'css', label: 'CSS variables' },
              { value: 'json', label: 'JSON' },
            ]}
            onChange={setFormat}
          />
        </div>
        <Output
          label={format === 'css' ? 'CSS variables' : 'JSON'}
          value={format === 'css' ? css : json}
          rows={format === 'css' ? swatches.length + 3 : 10}
          filename={format === 'css' ? 'palette.css' : 'palette.json'}
          mime={format === 'css' ? 'text/css' : 'application/json'}
        />
      </div>

      <div className="actions">
        <button type="button" className="btn" onClick={async () => downloadBlob(await strip(swatches.map((s) => s.color), labels), 'palette.png')}>
          Save PNG strip
        </button>
        <Check checked={labels} onChange={setLabels}>
          Write the HEX code on each colour
        </Check>
      </div>
    </div>
  );
}
