import { useMemo, useState } from 'react';
import { CopyButton, Notice } from '../../components/ui';
import { over } from '../../lib/dev-color';
import { WHITE, cssColor, fromLch, hex, parse, ratio, toLch, type Rgba } from '../../lib/design-color';
import { ColorField } from '../../lib/design-ui';
import '../../styles/design.css';

const LEVELS: [string, string, number][] = [
  ['AA', 'Body text', 4.5],
  ['AA large', 'Text from 24 px, or 18.66 px bold', 3],
  ['AAA', 'Body text', 7],
  ['AAA large', 'Text from 24 px, or 18.66 px bold', 4.5],
  ['UI components', 'Icons, borders of inputs and buttons, focus rings', 3],
];

function shown(r: number) {
  let s = Math.round(r * 100) / 100;
  for (const t of [3, 4.5, 7]) if (r < t && s >= t) s = Math.floor(r * 100) / 100;
  return s.toFixed(2);
}

function nearest(fg: Rgba, bg: Rgba, target: number) {
  const { l, c, h } = toLch(fg);
  let best: { color: Rgba; d: number; ratio: number } | null = null;
  for (const dir of [-1, 1]) {
    for (let i = 1; i <= 1000; i++) {
      const L = l + (dir * i) / 1000;
      if (L < 0 || L > 1) break;
      const col = parse(hex(fromLch(L, c, h)))!;
      const r = ratio(col, bg);
      if (r >= target) {
        if (!best || i < best.d) best = { color: col, d: i, ratio: r };
        break;
      }
    }
  }
  return best;
}

function Fix({ label, target, fg, bg, onUse }: { label: string; target: number; fg: Rgba; bg: Rgba; onUse: (c: Rgba) => void }) {
  const now = ratio(fg, bg);
  const fix = useMemo(() => (now >= target ? null : nearest(fg, bg, target)), [fg, bg, target, now]);
  return (
    <div className="ds-fix">
      <i style={{ background: hex(bg), color: fix ? hex(fix.color) : cssColor(fg) }}>Aa</i>
      <div>
        <b>{label}</b>
        {now >= target ? (
          <span>Already passes at {shown(now)} : 1.</span>
        ) : fix ? (
          <span>
            {hex(fix.color)} gives {shown(fix.ratio)} : 1 ({toLch(fix.color).l > toLch(fg).l ? 'lighter' : 'darker'}, same hue)
          </span>
        ) : (
          <span>No colour with this hue reaches {target} : 1 on this background. Try changing the background.</span>
        )}
      </div>
      {fix && (
        <div className="actions">
          <CopyButton text={hex(fix.color)} className="btn ghost sm" />
          <button type="button" className="btn ghost sm" onClick={() => onUse(fix.color)}>
            Use
          </button>
        </div>
      )}
    </div>
  );
}

export default function ContrastChecker() {
  const [fg, setFg] = useState<Rgba>(() => parse('#777777')!);
  const [bg, setBg] = useState<Rgba>(() => parse('#ffffff')!);

  const back = bg.a < 1 ? over(bg, WHITE) : bg;
  const front = fg.a < 1 ? over(fg, back) : fg;
  const r = ratio(fg, bg);

  return (
    <div className="stack">
      <div className="row">
        <div style={{ flex: '1 1 240px' }}>
          <ColorField label="Text colour" value={fg} onChange={setFg} alpha />
        </div>
        <button type="button" className="btn ghost ds-swap" onClick={() => (setFg(bg), setBg(fg))} aria-label="Swap text and background colours">
          Swap
        </button>
        <div style={{ flex: '1 1 240px' }}>
          <ColorField label="Background colour" value={bg} onChange={setBg} alpha />
        </div>
      </div>
      {(fg.a < 1 || bg.a < 1) && (
        <Notice>
          {bg.a < 1 ? 'The background is see-through, so it is measured over white. ' : ''}
          {fg.a < 1 ? 'The text colour is see-through, so it is measured blended over the background.' : ''}
        </Notice>
      )}

      <div className="split ds-split">
        <div className="stack">
          <div className="stack tight">
            <span className="result-label">Contrast ratio</span>
            <div className="ds-ratio">
              <span className="result" aria-live="polite">
                {shown(r)} : 1
              </span>
              <span className="small muted">
                {hex(front)} on {hex(back)}
              </span>
            </div>
          </div>
          <div className="ds-checks">
            {LEVELS.map(([name, note, min]) => (
              <div key={name}>
                <span>
                  {name}
                  <small>{note}</small>
                </span>
                <span className="need">{min} : 1</span>
                <span className={r >= min ? 'badge' : 'badge accent'}>{r >= min ? 'Pass' : 'Fail'}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="ds-sample" style={{ background: hex(back), color: cssColor(fg) }}>
          <p className="n">Normal text at 16 px. The quick brown fox jumps over the lazy dog.</p>
          <p className="l">Large text at 24 px</p>
          <p className="lb">Bold text at 18.66 px</p>
          <div className="ui" aria-hidden="true">
            <i />
            <u>Button outline</u>
          </div>
        </div>
      </div>

      <div className="stack tight">
        <span className="result-label">Nearest passing text colour</span>
        <Fix label="For AA (4.5 : 1)" target={4.5} fg={front} bg={back} onUse={setFg} />
        <Fix label="For AAA (7 : 1)" target={7} fg={front} bg={back} onUse={setFg} />
        <p className="small muted">Found by moving the text colour's OKLCH lightness the least amount, keeping its hue and chroma where the sRGB range allows.</p>
      </div>
    </div>
  );
}
