import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Actions, Busy, Field, Notice, Output, Segmented, downloadBlob } from '../../components/ui';
import { canvasToBlob } from '../../lib/files';
import { cssColor, parse, type Rgba } from '../../lib/design-color';
import { colorAt, gradientCss, paintGradient, sortStops, stopList, type Extent, type Gradient, type Kind, type Stop } from '../../lib/design-gradient';
import { ColorPick, ColorText, Group, Num, Slider } from '../../lib/design-ui';
import '../../styles/design.css';

const MAX_SIDE = 8192;
const MAX_AREA = 40_000_000;

const c = (s: string): Rgba => parse(s)!;

let nextId = 100;
const mk = (list: [string, number][]): Stop[] => list.map(([color, pos]) => ({ id: nextId++, color: c(color), pos }));

const presets: { name: string; g: Omit<Gradient, 'stops'>; stops: [string, number][] }[] = [
  { name: 'Ember', g: { kind: 'linear', angle: 135, x: 50, y: 50, shape: 'ellipse', extent: 'farthest-corner' }, stops: [['#e4472c', 0], ['#f3b13c', 100]] },
  { name: 'Dusk', g: { kind: 'linear', angle: 90, x: 50, y: 50, shape: 'ellipse', extent: 'farthest-corner' }, stops: [['#2b1d52', 0], ['#e4472c', 60], ['#f3b13c', 100]] },
  { name: 'Ink', g: { kind: 'linear', angle: 180, x: 50, y: 50, shape: 'ellipse', extent: 'farthest-corner' }, stops: [['#f3f0e8', 0], ['#16150f', 100]] },
  { name: 'Glow', g: { kind: 'radial', angle: 0, x: 50, y: 40, shape: 'circle', extent: 'farthest-corner' }, stops: [['#7fd1c7', 0], ['#10344a', 70], ['#071a26', 100]] },
  { name: 'Wheel', g: { kind: 'conic', angle: 0, x: 50, y: 50, shape: 'ellipse', extent: 'farthest-corner' }, stops: [['#ff0000', 0], ['#ffff00', 16.67], ['#00ff00', 33.33], ['#00ffff', 50], ['#0000ff', 66.67], ['#ff00ff', 83.33], ['#ff0000', 100]] },
  { name: 'Fade', g: { kind: 'linear', angle: 180, x: 50, y: 50, shape: 'ellipse', extent: 'farthest-corner' }, stops: [['rgb(22 21 15 / 0%)', 0], ['#16150f', 100]] },
];

const presetDots = presets.map((p) => gradientCss({ ...p.g, kind: 'linear', angle: 90, stops: p.stops.map(([color, pos], id) => ({ id, color: c(color), pos })) }));

const sizes: [number, number][] = [
  [1920, 1080],
  [2560, 1440],
  [3840, 2160],
  [1080, 1080],
  [1080, 1920],
  [1200, 630],
];

const extents: { value: Extent; label: string }[] = [
  { value: 'farthest-corner', label: 'Farthest corner' },
  { value: 'farthest-side', label: 'Farthest side' },
  { value: 'closest-corner', label: 'Closest corner' },
  { value: 'closest-side', label: 'Closest side' },
];

const clampPos = (v: number) => Math.min(100, Math.max(0, Math.round(v)));

function StopBar({
  stops,
  selected,
  onSelect,
  onMove,
  onAdd,
  onRemove,
}: {
  stops: Stop[];
  selected: number;
  onSelect: (id: number) => void;
  onMove: (id: number, pos: number) => void;
  onAdd: (pos: number) => void;
  onRemove: (id: number) => void;
}) {
  const bar = useRef<HTMLDivElement>(null);
  const drag = useRef<number | null>(null);
  const posOf = (x: number) => {
    const r = bar.current!.getBoundingClientRect();
    return clampPos(((x - r.left) / r.width) * 100);
  };
  const key = (e: KeyboardEvent, s: Stop) => {
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') onMove(s.id, clampPos(s.pos - step));
    else if (e.key === 'ArrowRight' || e.key === 'ArrowUp') onMove(s.id, clampPos(s.pos + step));
    else if (e.key === 'Delete' || e.key === 'Backspace') onRemove(s.id);
    else return;
    e.preventDefault();
  };
  return (
    <div
      className="ds-bar"
      ref={bar}
      onPointerDown={(e) => {
        if ((e.target as HTMLElement).closest('.ds-handle')) return;
        onAdd(posOf(e.clientX));
      }}
    >
      <div className="ds-bar-fill" style={{ background: `linear-gradient(90deg, ${stopList(stops)})` }} />
      {stops.map((s) => (
        <button
          key={s.id}
          type="button"
          className={`ds-handle${s.id === selected ? ' on' : ''}`}
          style={{ left: `${s.pos}%` }}
          aria-label={`Colour stop at ${s.pos}%. Arrow keys move it, Delete removes it.`}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = s.id;
            onSelect(s.id);
          }}
          onPointerMove={(e: PointerEvent) => {
            if (drag.current === s.id) onMove(s.id, posOf(e.clientX));
          }}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
          onFocus={() => onSelect(s.id)}
          onKeyDown={(e) => key(e, s)}
        >
          <i style={{ background: cssColor(s.color) }} />
        </button>
      ))}
    </div>
  );
}

export default function GradientGenerator() {
  const [g, setG] = useState<Gradient>(() => ({ ...presets[0].g, stops: mk(presets[0].stops) }));
  const [selected, setSelected] = useState(g.stops[0].id);
  const [w, setW] = useState(1920);
  const [h, setH] = useState(1080);
  const [busy, setBusy] = useState(false);
  const [fail, setFail] = useState('');
  const stage = useRef<HTMLDivElement>(null);
  const placing = useRef(false);

  const css = gradientCss(g);
  const set = (patch: Partial<Gradient>) => setG((p) => ({ ...p, ...patch }));
  const setStop = (id: number, patch: Partial<Stop>) => setG((p) => ({ ...p, stops: p.stops.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));
  const remove = (id: number) => {
    if (g.stops.length <= 2) return;
    const rest = g.stops.filter((s) => s.id !== id);
    set({ stops: rest });
    if (selected === id) setSelected(rest[0].id);
  };
  const add = (pos: number) => {
    const s: Stop = { id: nextId++, color: colorAt(g.stops, pos / 100), pos };
    set({ stops: [...g.stops, s] });
    setSelected(s.id);
  };
  const addMiddle = () => {
    const list = sortStops(g.stops);
    let best = { gap: -1, pos: 50 };
    for (let i = 0; i < list.length - 1; i++) {
      const gap = list[i + 1].pos - list[i].pos;
      if (gap > best.gap) best = { gap, pos: Math.round((list[i].pos + list[i + 1].pos) / 2) };
    }
    add(best.pos);
  };
  const place = (e: PointerEvent) => {
    const r = stage.current!.getBoundingClientRect();
    set({ x: clampPos(((e.clientX - r.left) / r.width) * 100), y: clampPos(((e.clientY - r.top) / r.height) * 100) });
  };

  const tooBig = w > MAX_SIDE || h > MAX_SIDE || w * h > MAX_AREA || w < 1 || h < 1;

  const save = () => {
    setBusy(true);
    setFail('');
    setTimeout(async () => {
      try {
        const canvas = paintGradient(g, w, h);
        const blob = await canvasToBlob(canvas);
        canvas.width = 0;
        downloadBlob(blob, `gradient-${w}x${h}.png`);
      } catch (err) {
        setFail(err instanceof Error ? err.message : 'Could not make the PNG.');
      } finally {
        setBusy(false);
      }
    }, 30);
  };

  const ordered = sortStops(g.stops);

  return (
    <div className="stack">
      <div className="ds-stage-wrap">
        <div
          ref={stage}
          className={`ds-stage${g.kind !== 'linear' ? ' pick' : ''}`}
          style={{ aspectRatio: `${w} / ${h}`, width: `min(100%, calc(380px * ${w} / ${h}))` }}
          onPointerDown={(e) => {
            if (g.kind === 'linear') return;
            e.currentTarget.setPointerCapture(e.pointerId);
            placing.current = true;
            place(e);
          }}
          onPointerMove={(e) => placing.current && place(e)}
          onPointerUp={() => (placing.current = false)}
          onPointerCancel={() => (placing.current = false)}
        >
          <i style={{ background: css }} />
          {g.kind !== 'linear' && <b className="ds-centre" style={{ left: `${g.x}%`, top: `${g.y}%` }} aria-hidden="true" />}
        </div>
      </div>

      <div className="actions ds-presets">
        <span className="result-label">Presets</span>
        {presets.map((p, pi) => (
          <button
            key={p.name}
            type="button"
            className="chip"
            onClick={() => {
              const stops = mk(p.stops);
              setG({ ...p.g, stops });
              setSelected(stops[0].id);
            }}
          >
            <span className="ds-dot" style={{ background: presetDots[pi] }} />
            {p.name}
          </button>
        ))}
      </div>

      <div className="split ds-split">
        <div className="stack">
          <Group label="Type">
            <Segmented<Kind>
              label="Gradient type"
              value={g.kind}
              options={[
                { value: 'linear', label: 'Linear' },
                { value: 'radial', label: 'Radial' },
                { value: 'conic', label: 'Conic' },
              ]}
              onChange={(kind) => set({ kind })}
            />
          </Group>
          {g.kind !== 'radial' && <Slider label={g.kind === 'linear' ? 'Angle' : 'Start angle'} value={g.angle} min={0} max={360} unit="deg" onChange={(angle) => set({ angle })} />}
          {g.kind === 'radial' && (
            <div className="row">
              <Group label="Shape">
                <Segmented
                  label="Shape"
                  value={g.shape}
                  options={[
                    { value: 'ellipse', label: 'Ellipse' },
                    { value: 'circle', label: 'Circle' },
                  ]}
                  onChange={(shape) => set({ shape })}
                />
              </Group>
              <Field label="Size">
                <select className="select" value={g.extent} onChange={(e) => set({ extent: e.target.value as Extent })}>
                  {extents.map((x) => (
                    <option key={x.value} value={x.value}>
                      {x.label}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
          {g.kind !== 'linear' && (
            <>
              <div className="cols ds-cols-2">
                <Slider label="Centre X" value={g.x} min={0} max={100} unit="%" onChange={(x) => set({ x })} />
                <Slider label="Centre Y" value={g.y} min={0} max={100} unit="%" onChange={(y) => set({ y })} />
              </div>
              <p className="small muted">You can also click or drag on the preview to move the centre.</p>
            </>
          )}
          <Output label="CSS" value={`background: ${css};`} rows={4} />
        </div>

        <div className="stack">
          <div className="stack tight">
            <span className="result-label">Colour stops</span>
            <StopBar
              stops={g.stops}
              selected={selected}
              onSelect={setSelected}
              onMove={(id, pos) => setStop(id, { pos })}
              onAdd={add}
              onRemove={remove}
            />
            <p className="small muted">Click the bar to add a stop. Drag a handle to move it.</p>
          </div>
          <div className="ds-stops" role="list">
            <div className="ds-stop head" aria-hidden="true">
              <span />
              <span>Colour</span>
              <span>Opacity %</span>
              <span>Position %</span>
              <span />
            </div>
            {ordered.map((s, i) => (
              <div key={s.id} role="listitem" className={`ds-stop${s.id === selected ? ' on' : ''}`} onFocusCapture={() => setSelected(s.id)} onPointerDown={() => setSelected(s.id)}>
                <ColorPick value={s.color} onChange={(color) => setStop(s.id, { color })} label={`Stop ${i + 1} colour picker`} />
                <ColorText className="input code ds-ct" value={s.color} onChange={(color) => setStop(s.id, { color: { ...color, a: s.color.a } })} label={`Stop ${i + 1} colour`} />
                <span className="ds-sfx ds-op">
                  <Num className="input" value={Math.round(s.color.a * 100)} min={0} max={100} label={`Stop ${i + 1} opacity`} onChange={(v) => setStop(s.id, { color: { ...s.color, a: v / 100 } })} />
                  <i>alpha %</i>
                </span>
                <span className="ds-sfx ds-po">
                  <Num className="input" value={s.pos} min={0} max={100} step={0.5} label={`Stop ${i + 1} position`} onChange={(pos) => setStop(s.id, { pos })} />
                  <i>pos %</i>
                </span>
                <button type="button" className="ds-x" disabled={g.stops.length <= 2} onClick={() => remove(s.id)} aria-label={`Remove stop ${i + 1}`}>
                  ×
                </button>
              </div>
            ))}
          </div>
          <Actions>
            <button type="button" className="btn ghost sm" onClick={addMiddle}>
              Add stop
            </button>
            <button type="button" className="btn ghost sm" onClick={() => set({ stops: g.stops.map((s) => ({ ...s, pos: 100 - s.pos })) })}>
              Reverse
            </button>
          </Actions>
        </div>
      </div>

      <div className="stack tight">
        <span className="result-label">Save as PNG</span>
        <div className="row">
          <Field label="Width (px)">
            <Num value={w} min={1} max={MAX_SIDE} onChange={(v) => setW(Math.round(v))} />
          </Field>
          <Field label="Height (px)">
            <Num value={h} min={1} max={MAX_SIDE} onChange={(v) => setH(Math.round(v))} />
          </Field>
          <button type="button" className="btn" disabled={busy || tooBig} onClick={save}>
            Save PNG
          </button>
        </div>
        <div className="actions">
          {sizes.map(([sw, sh]) => (
            <button key={`${sw}x${sh}`} type="button" className={`chip${sw === w && sh === h ? ' on' : ''}`} onClick={() => (setW(sw), setH(sh))}>
              {sw} × {sh}
            </button>
          ))}
        </div>
        {busy && <Busy>Drawing the PNG…</Busy>}
        {tooBig && <Notice tone="error">Keep each side at {MAX_SIDE} px or less and the total under 40 million pixels.</Notice>}
        {fail && <Notice tone="error">{fail}</Notice>}
      </div>
    </div>
  );
}
