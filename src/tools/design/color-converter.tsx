import { useMemo, useState } from 'react';
import { CopyButton, Field, Notice } from '../../components/ui';
import { contrast, formats, over, parseWithBrowser, toHex6, type Rgba } from '../../lib/dev-color';
import '../../styles/dev.css';

const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

function Grade({ ratio }: { ratio: number }) {
  const checks: [string, number][] = [
    ['AA', 4.5],
    ['AA large', 3],
    ['AAA', 7],
    ['AAA large', 4.5],
  ];
  return (
    <div className="actions" style={{ gap: 6 }}>
      {checks.map(([label, min]) => (
        <span key={label} className={ratio >= min ? 'badge' : 'badge accent'}>
          {label} {ratio >= min ? 'pass' : 'fail'}
        </span>
      ))}
    </div>
  );
}

export default function ColorConverter() {
  const [input, setInput] = useState('#e4472c');
  const [color, setColor] = useState<Rgba>({ r: 228 / 255, g: 71 / 255, b: 44 / 255, a: 1 });

  const parsed = useMemo(() => parseWithBrowser(input), [input]);
  const change = (v: string) => {
    setInput(v);
    const p = parseWithBrowser(v);
    if (p) setColor(p.rgba);
  };

  const f = formats(color);
  const onWhite = over(color, WHITE);
  const onBlack = over(color, BLACK);
  const cw = contrast(onWhite, WHITE);
  const cb = contrast(onBlack, BLACK);
  const css = f.rgb;

  const rows: [string, string, string?][] = [
    ['HEX', f.hex],
    ['RGB', f.rgb, f.rgbLegacy],
    ['HSL', f.hsl],
    ['HWB', f.hwb],
    ['HSV', f.hsv, 'Not a CSS format'],
    ['CMYK', f.cmyk, 'Rough print values, no colour profile'],
    ['OKLCH', f.oklch],
    ['OKLab', f.oklab],
  ];

  return (
    <div className="stack">
      <div className="split">
        <div className="stack">
          <div className="dev-color-input">
            <Field label="Colour" hint="HEX, rgb(), hsl(), hwb(), oklch(), oklab() or a name like rebeccapurple.">
              <input className="input code" value={input} onChange={(e) => change(e.target.value)} spellCheck={false} autoComplete="off" aria-invalid={!!input.trim() && !parsed} />
            </Field>
            <input className="input" type="color" aria-label="Pick a colour" value={toHex6(color)} onChange={(e) => change(e.target.value)} />
          </div>
          {input.trim() && !parsed && <Notice tone="error">This is not a colour this tool can read. Try #ff8800, rgb(255 136 0) or orange.</Notice>}
          {parsed?.clipped && <Notice>This colour is outside the sRGB range, so the values below are the nearest sRGB colour.</Notice>}
          <div className="dev-swatch" aria-label={`Swatch of ${f.hex}`} role="img">
            <i style={{ background: css }} />
          </div>
        </div>
        <div className="dev-rows">
          {rows.map(([k, v, note]) => (
            <div key={k} className="dev-row">
              <span className="k">
                {k}
                {note && <small>{note}</small>}
              </span>
              <span className="v">{v}</span>
              <CopyButton text={v} className="btn ghost sm" />
            </div>
          ))}
        </div>
      </div>

      <div className="stack tight">
        <span className="result-label">Contrast (WCAG 2)</span>
        <div className="dev-samples">
          <div className="dev-sample" style={{ background: '#ffffff', color: css }}>
            <b>Text on white</b>
            <span>Ratio {cw.toFixed(2)} : 1</span>
          </div>
          <div className="dev-sample" style={{ background: '#000000', color: css }}>
            <b>Text on black</b>
            <span>Ratio {cb.toFixed(2)} : 1</span>
          </div>
        </div>
        <div className="cols">
          <div className="stack tight">
            <span className="small muted">Against white: {cw.toFixed(2)} : 1</span>
            <Grade ratio={cw} />
          </div>
          <div className="stack tight">
            <span className="small muted">Against black: {cb.toFixed(2)} : 1</span>
            <Grade ratio={cb} />
          </div>
        </div>
        <p className="small muted">AA needs 4.5 : 1 for body text and 3 : 1 for large text (24 px, or 18.66 px bold). AAA needs 7 : 1 and 4.5 : 1.</p>
      </div>
    </div>
  );
}
