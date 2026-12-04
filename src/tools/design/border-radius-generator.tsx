import { useState } from 'react';
import { Actions, Check, Output, Segmented } from '../../components/ui';
import { round } from '../../lib/design-color';
import { Group, Slider } from '../../lib/design-ui';
import '../../styles/design.css';

type Unit = 'px' | '%';
type Four = [number, number, number, number];

const CORNERS = ['Top left', 'Top right', 'Bottom right', 'Bottom left'];

function shorthand(list: string[]) {
  const [a, b, c, d] = list;
  if (b === d) {
    if (a === c) return a === b ? a : `${a} ${b}`;
    return `${a} ${b} ${c}`;
  }
  return list.join(' ');
}

function radiusCss(hz: Four, vt: Four, unit: Unit) {
  const f = (v: number) => (v === 0 ? '0' : `${round(v, 2)}${unit}`);
  const H = shorthand(hz.map(f));
  const V = shorthand(vt.map(f));
  return H === V ? H : `${H} / ${V}`;
}

const blob = (): Four => [0, 0, 0, 0].map(() => 25 + Math.round(Math.random() * 50)) as Four;

export default function BorderRadiusGenerator() {
  const [unit, setUnit] = useState<Unit>('px');
  const [linked, setLinked] = useState(true);
  const [advanced, setAdvanced] = useState(false);
  const [hz, setHz] = useState<Four>([24, 24, 24, 24]);
  const [vt, setVt] = useState<Four>([24, 24, 24, 24]);
  const [w, setW] = useState(280);
  const [h, setH] = useState(200);

  const max = unit === '%' ? 100 : 300;
  const value = radiusCss(hz, advanced ? vt : hz, unit);

  const put = (axis: 'h' | 'v' | 'both', i: number, v: number) => {
    const upd = (prev: Four): Four => (linked ? [v, v, v, v] : (prev.map((x, k) => (k === i ? v : x)) as Four));
    if (axis !== 'v') setHz(upd);
    if (axis !== 'h' || !advanced) setVt(upd);
  };
  const changeUnit = (u: Unit) => {
    if (u === unit) return;
    const conv = (list: Four, side: number): Four =>
      list.map((v) => (u === '%' ? Math.min(100, round((v / side) * 100, 1)) : round((v / 100) * side))) as Four;
    const nh = conv(hz, w);
    setHz(nh);
    setVt(advanced ? conv(vt, h) : nh);
    setUnit(u);
  };
  const toggleAdvanced = (on: boolean) => {
    setAdvanced(on);
    if (!on) setVt(hz);
  };

  return (
    <div className="stack">
      <div className="ds-radius-stage">
        <div className="ds-radius-box" data-preview style={{ width: w, height: h, borderRadius: value }} />
      </div>

      <div className="split ds-split">
        <div className="stack">
          <div className="actions">
            <Group label="Unit">
              <Segmented label="Unit" value={unit} options={['px', '%'] as Unit[]} onChange={changeUnit} />
            </Group>
          </div>
          <div className="actions">
            <Check checked={linked} onChange={setLinked}>
              Link all corners
            </Check>
            <Check checked={advanced} onChange={toggleAdvanced}>
              Separate horizontal and vertical radii
            </Check>
          </div>
          <div className="ds-corners">
            {CORNERS.map((name, i) => (
              <div key={name} className="ds-corner">
                {advanced ? (
                  <>
                    <b>{name}</b>
                    <Slider label={`${name} horizontal`} value={hz[i]} min={0} max={max} unit={unit} onChange={(v) => put('h', i, v)} />
                    <Slider label={`${name} vertical`} value={vt[i]} min={0} max={max} unit={unit} onChange={(v) => put('v', i, v)} />
                  </>
                ) : (
                  <Slider label={name} value={hz[i]} min={0} max={max} unit={unit} onChange={(v) => put('both', i, v)} />
                )}
              </div>
            ))}
          </div>
          {advanced && (
            <Actions>
              <button
                type="button"
                className="btn ghost sm"
                onClick={() => {
                  setUnit('%');
                  setLinked(false);
                  setHz(blob());
                  setVt(blob());
                }}
              >
                Random blob
              </button>
            </Actions>
          )}
        </div>
        <div className="stack">
          <Output label="CSS" value={`border-radius: ${value};`} rows={2} />
          <div className="stack tight">
            <span className="result-label">Preview size</span>
            <Slider label="Width" value={w} min={40} max={480} unit="px" onChange={setW} />
            <Slider label="Height" value={h} min={40} max={480} unit="px" onChange={setH} />
          </div>
          <p className="small muted">
            Values go top left, top right, bottom right, bottom left. With separate radii, the part before the slash is horizontal and the part after is vertical. Browsers shrink corners that would overlap.
          </p>
        </div>
      </div>
    </div>
  );
}
