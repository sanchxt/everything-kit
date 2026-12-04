import { useState } from 'react';
import { Actions, Check, Output } from '../../components/ui';
import { hex, parse, round, to255, type Rgba } from '../../lib/design-color';
import { ColorField, Slider } from '../../lib/design-ui';
import '../../styles/design.css';

interface Layer {
  id: number;
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: Rgba;
  opacity: number;
  inset: boolean;
}

let nextId = 1;
const INK = parse('#16150f')!;
const layer = (p: Partial<Layer>): Layer => ({ id: nextId++, x: 0, y: 4, blur: 12, spread: 0, color: INK, opacity: 20, inset: false, ...p });

const presets: { name: string; layers: Partial<Layer>[] }[] = [
  { name: 'Soft', layers: [{ x: 0, y: 1, blur: 2, opacity: 8 }, { x: 0, y: 8, blur: 24, spread: -4, opacity: 18 }] },
  { name: 'Layered', layers: [{ y: 1, blur: 1, opacity: 8 }, { y: 2, blur: 2, opacity: 8 }, { y: 4, blur: 4, opacity: 8 }, { y: 8, blur: 8, opacity: 8 }, { y: 16, blur: 16, opacity: 8 }] },
  { name: 'Sharp', layers: [{ x: 6, y: 6, blur: 0, opacity: 100 }] },
  { name: 'Lifted', layers: [{ y: 24, blur: 48, spread: -12, opacity: 30 }] },
  { name: 'Inset', layers: [{ y: 2, blur: 6, opacity: 25, inset: true }] },
  { name: 'Ring', layers: [{ y: 0, blur: 0, spread: 3, opacity: 100, color: parse('#e4472c')! }] },
];

const px = (v: number) => (v === 0 ? '0' : `${round(v, 2)}px`);
const rgba = (c: Rgba, o: number) => `rgba(${to255(c.r)}, ${to255(c.g)}, ${to255(c.b)}, ${round(o / 100, 3)})`;

function one(l: Layer) {
  const parts = [l.inset ? 'inset' : '', px(l.x), px(l.y), px(l.blur), l.spread ? px(l.spread) : '', rgba(l.color, l.opacity)];
  return parts.filter(Boolean).join(' ');
}

export default function BoxShadowGenerator() {
  const [layers, setLayers] = useState<Layer[]>(() => presets[0].layers.map(layer));
  const [sel, setSel] = useState(layers[1]?.id ?? layers[0].id);
  const [page, setPage] = useState<Rgba>(() => parse('#f3f0e8')!);
  const [fill, setFill] = useState<Rgba>(() => parse('#ffffff')!);
  const [w, setW] = useState(220);
  const [h, setH] = useState(160);
  const [radius, setRadius] = useState(16);

  const value = layers.length ? layers.map(one).join(', ') : 'none';
  const code = layers.length > 1 ? `box-shadow:\n  ${layers.map(one).join(',\n  ')};` : `box-shadow: ${value};`;
  const cur = layers.find((l) => l.id === sel) ?? layers[0];
  const edit = (patch: Partial<Layer>) => setLayers((p) => p.map((l) => (l.id === cur.id ? { ...l, ...patch } : l)));
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= layers.length) return;
    const next = layers.slice();
    [next[i], next[j]] = [next[j], next[i]];
    setLayers(next);
  };
  const remove = (id: number) => {
    const rest = layers.filter((l) => l.id !== id);
    setLayers(rest);
    if (id === sel && rest.length) setSel(rest[0].id);
  };
  const add = () => {
    const l = layer(cur ? { ...cur, id: undefined } : {});
    l.id = nextId++;
    setLayers([...layers, l]);
    setSel(l.id);
  };

  return (
    <div className="stack">
      <div className="ds-shadow-stage" style={{ background: hex(page) }}>
        <div className="ds-shadow-box" data-preview style={{ width: w, height: h, borderRadius: radius, background: hex(fill), boxShadow: value }} />
      </div>

      <div className="actions ds-presets">
        <span className="result-label">Presets</span>
        {presets.map((p) => (
          <button
            key={p.name}
            type="button"
            className="chip"
            onClick={() => {
              const next = p.layers.map(layer);
              setLayers(next);
              setSel(next[0].id);
            }}
          >
            {p.name}
          </button>
        ))}
      </div>

      <div className="split ds-split">
        <div className="stack">
          <div className="stack tight">
            <span className="result-label">Layers (first is drawn on top)</span>
            {layers.length > 0 ? (
              <div className="ds-layers">
                {layers.map((l, i) => (
                  <div key={l.id} className={`ds-layer${l.id === cur?.id ? ' on' : ''}`}>
                    <button type="button" className="pickl" aria-pressed={l.id === cur?.id} onClick={() => setSel(l.id)}>
                      <i style={{ background: rgba(l.color, l.opacity) }} />
                      <span>{one(l)}</span>
                    </button>
                    <span className="ops">
                      <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move layer ${i + 1} up`}>
                        ↑
                      </button>
                      <button type="button" onClick={() => move(i, 1)} disabled={i === layers.length - 1} aria-label={`Move layer ${i + 1} down`}>
                        ↓
                      </button>
                      <button type="button" onClick={() => remove(l.id)} aria-label={`Remove layer ${i + 1}`}>
                        ×
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="small muted">No layers. Add one to start.</p>
            )}
            <Actions>
              <button type="button" className="btn ghost sm" onClick={add}>
                Add layer
              </button>
            </Actions>
          </div>
          {cur && (
            <div className="stack tight">
              <span className="result-label">Layer {layers.indexOf(cur) + 1}</span>
              <div className="cols ds-cols-2">
                <Slider label="X offset" value={cur.x} min={-100} max={100} unit="px" onChange={(x) => edit({ x })} />
                <Slider label="Y offset" value={cur.y} min={-100} max={100} unit="px" onChange={(y) => edit({ y })} />
                <Slider label="Blur" value={cur.blur} min={0} max={200} unit="px" onChange={(blur) => edit({ blur })} />
                <Slider label="Spread" value={cur.spread} min={-100} max={100} unit="px" onChange={(spread) => edit({ spread })} />
              </div>
              <ColorField label="Shadow colour" value={cur.color} onChange={(color) => edit({ color: { ...color, a: 1 } })} />
              <Slider label="Opacity" value={cur.opacity} min={0} max={100} unit="%" onChange={(opacity) => edit({ opacity })} />
              <Check checked={cur.inset} onChange={(inset) => edit({ inset })}>
                Inset (shadow inside the box)
              </Check>
            </div>
          )}
        </div>
        <div className="stack">
          <Output label="CSS" value={code} rows={Math.max(3, layers.length + 2)} />
          <div className="stack tight">
            <span className="result-label">Preview</span>
            <div className="cols ds-cols-2">
              <ColorField label="Page colour" value={page} onChange={(c) => setPage({ ...c, a: 1 })} />
              <ColorField label="Box colour" value={fill} onChange={(c) => setFill({ ...c, a: 1 })} />
            </div>
            <div className="cols ds-cols-2">
              <Slider label="Width" value={w} min={40} max={480} unit="px" onChange={setW} />
              <Slider label="Height" value={h} min={40} max={480} unit="px" onChange={setH} />
            </div>
            <Slider label="Corner radius" value={radius} min={0} max={240} unit="px" onChange={setRadius} />
          </div>
        </div>
      </div>
    </div>
  );
}
