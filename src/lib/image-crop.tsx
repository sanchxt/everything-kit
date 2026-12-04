import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Field, Segmented } from '../components/ui';
import { makeCanvas } from './files';
import '../styles/image.css';

export type Rect = { x: number; y: number; w: number; h: number };
type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

export const aspectPresets = [
  { value: 'free', label: 'Free', ratio: 0 },
  { value: '1:1', label: '1:1', ratio: 1 },
  { value: '4:5', label: '4:5', ratio: 4 / 5 },
  { value: '3:2', label: '3:2', ratio: 3 / 2 },
  { value: '4:3', label: '4:3', ratio: 4 / 3 },
  { value: '16:9', label: '16:9', ratio: 16 / 9 },
  { value: '9:16', label: '9:16', ratio: 9 / 16 },
] as const;

export type AspectId = (typeof aspectPresets)[number]['value'];
export const ratioOf = (id: AspectId) => aspectPresets.find((a) => a.value === id)?.ratio ?? 0;

const MIN = 4;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function roundRect(r: Rect, W: number, H: number): Rect {
  const x = clamp(Math.round(r.x), 0, W - 1);
  const y = clamp(Math.round(r.y), 0, H - 1);
  return { x, y, w: clamp(Math.round(r.w), 1, W - x), h: clamp(Math.round(r.h), 1, H - y) };
}

export function fitAspect(W: number, H: number, ratio: number, around?: Rect): Rect {
  if (!ratio) return around ? roundRect(around, W, H) : { x: 0, y: 0, w: W, h: H };
  const w = Math.min(around ? Math.sqrt(around.w * around.h * ratio) : Infinity, W, H * ratio);
  const h = w / ratio;
  const cx = around ? around.x + around.w / 2 : W / 2;
  const cy = around ? around.y + around.h / 2 : H / 2;
  return roundRect({ x: clamp(cx - w / 2, 0, W - w), y: clamp(cy - h / 2, 0, H - h), w, h }, W, H);
}

function resize(s: Rect, handle: Handle, dx: number, dy: number, W: number, H: number, ratio: number): Rect {
  if (handle === 'move') return { x: clamp(s.x + dx, 0, W - s.w), y: clamp(s.y + dy, 0, H - s.h), w: s.w, h: s.h };
  const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  if (!ratio) {
    let l = s.x;
    let t = s.y;
    let r = s.x + s.w;
    let b = s.y + s.h;
    if (hx < 0) l = clamp(l + dx, 0, r - MIN);
    if (hx > 0) r = clamp(r + dx, l + MIN, W);
    if (hy < 0) t = clamp(t + dy, 0, b - MIN);
    if (hy > 0) b = clamp(b + dy, t + MIN, H);
    return { x: l, y: t, w: r - l, h: b - t };
  }
  const ax = hx > 0 ? s.x : hx < 0 ? s.x + s.w : s.x + s.w / 2;
  const ay = hy > 0 ? s.y : hy < 0 ? s.y + s.h : s.y + s.h / 2;
  let w = s.w + hx * dx;
  let h = s.h + hy * dy;
  if (hx && hy) {
    if (w / ratio > h) h = w / ratio;
    else w = h * ratio;
  } else if (hx) h = w / ratio;
  else w = h * ratio;
  const maxW = hx > 0 ? W - ax : hx < 0 ? ax : 2 * Math.min(ax, W - ax);
  const maxH = hy > 0 ? H - ay : hy < 0 ? ay : 2 * Math.min(ay, H - ay);
  w = Math.max(MIN, Math.min(w, maxW, maxH * ratio));
  h = w / ratio;
  return {
    x: hx > 0 ? ax : hx < 0 ? ax - w : ax - w / 2,
    y: hy > 0 ? ay : hy < 0 ? ay - h : ay - h / 2,
    w,
    h,
  };
}

const handles: Exclude<Handle, 'move'>[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const PREVIEW_MAX = 1600;

export function CropBox({
  image,
  width,
  height,
  rect,
  ratio,
  onChange,
}: {
  image: CanvasImageSource;
  width: number;
  height: number;
  rect: Rect;
  ratio: number;
  onChange: (r: Rect) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const frame = useRef<HTMLDivElement>(null);
  const wrap = useRef<HTMLDivElement>(null);
  const [disp, setDisp] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const fit = () => {
      const cs = getComputedStyle(el);
      const availW = el.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const availH = Math.max(240, window.innerHeight * 0.66);
      const s = Math.min(availW / width, availH / height, 4);
      const w = Math.max(1, Math.floor(width * s));
      const h = Math.max(1, Math.floor(height * s));
      setDisp((d) => (d && d.w === w && d.h === h ? d : { w, h }));
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    window.addEventListener('resize', fit);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', fit);
    };
  }, [width, height]);
  const drag = useRef<{ handle: Handle; x: number; y: number; start: Rect; id: number } | null>(null);

  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const s = Math.min(1, PREVIEW_MAX / Math.max(width, height));
    c.width = Math.max(1, Math.round(width * s));
    c.height = Math.max(1, Math.round(height * s));
    const ctx = c.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(image, 0, 0, c.width, c.height);
  }, [image, width, height]);

  const toSource = () => {
    const box = frame.current!.getBoundingClientRect();
    return { sx: width / box.width, sy: height / box.height };
  };

  const down = (handle: Handle) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    frame.current!.setPointerCapture(e.pointerId);
    drag.current = { handle, x: e.clientX, y: e.clientY, start: rect, id: e.pointerId };
  };

  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    const { sx, sy } = toSource();
    onChange(roundRect(resize(d.start, d.handle, (e.clientX - d.x) * sx, (e.clientY - d.y) * sy, width, height, ratio), width, height));
  };

  const up = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) drag.current = null;
  };

  const key = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 10 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    const handle: Handle = e.altKey ? 'se' : 'move';
    onChange(roundRect(resize(rect, handle, d[0], d[1], width, height, ratio), width, height));
  };

  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div ref={wrap} className="crop-wrap">
      <div ref={frame} className="crop-frame" onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <canvas ref={canvas} className="crop-image" style={disp ? { width: disp.w, height: disp.h } : { width: '100%' }} />
        <div
          className="crop-box"
          role="group"
          tabIndex={0}
          aria-label="Crop area. Drag to move, or use the arrow keys. Hold Shift for bigger steps, Alt to resize."
          style={{ left: pct(rect.x, width), top: pct(rect.y, height), width: pct(rect.w, width), height: pct(rect.h, height) }}
          onPointerDown={down('move')}
          onKeyDown={key}
        >
          <i className="crop-grid" />
          {handles.map((h) => (
            <span key={h} className={`crop-handle h-${h}`} onPointerDown={down(h)} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function AspectPicker({ value, onChange }: { value: AspectId; onChange: (v: AspectId) => void }) {
  return <Segmented label="Aspect ratio" value={value} options={aspectPresets.map((a) => ({ value: a.value, label: a.label }))} onChange={onChange} />;
}

export function CropFields({ rect, width, height, ratio, onChange }: { rect: Rect; width: number; height: number; ratio: number; onChange: (r: Rect) => void }) {
  const set = (k: keyof Rect, raw: string) => {
    const v = Number(raw);
    if (!Number.isFinite(v)) return;
    const next = { ...rect, [k]: v };
    if (ratio && k === 'w') next.h = next.w / ratio;
    if (ratio && k === 'h') next.w = next.h * ratio;
    if (k === 'w' || k === 'h') {
      next.w = clamp(next.w, 1, width);
      next.h = clamp(next.h, 1, height);
      if (ratio) {
        if (next.w / next.h > ratio) next.w = next.h * ratio;
        else next.h = next.w / ratio;
      }
    }
    next.x = clamp(next.x, 0, width - next.w);
    next.y = clamp(next.y, 0, height - next.h);
    onChange(roundRect(next, width, height));
  };
  return (
    <div className="crop-fields">
      {(['x', 'y', 'w', 'h'] as const).map((k) => (
        <Field key={k} label={{ x: 'Left', y: 'Top', w: 'Width', h: 'Height' }[k]}>
          <input className="input" type="number" min={k === 'w' || k === 'h' ? 1 : 0} value={rect[k]} onChange={(e) => set(k, e.target.value)} />
        </Field>
      ))}
    </div>
  );
}

export function cropCanvas(src: CanvasImageSource, r: Rect, background?: string) {
  const out = makeCanvas(r.w, r.h);
  if (background) {
    out.ctx.fillStyle = background;
    out.ctx.fillRect(0, 0, r.w, r.h);
  }
  out.ctx.drawImage(src, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
  return out.canvas;
}

export function turnRect(r: Rect, W: number, H: number, by: number): Rect {
  const n = ((by % 360) + 360) % 360;
  if (n === 90) return { x: H - (r.y + r.h), y: r.x, w: r.h, h: r.w };
  if (n === 270) return { x: r.y, y: W - (r.x + r.w), w: r.h, h: r.w };
  if (n === 180) return { x: W - (r.x + r.w), y: H - (r.y + r.h), w: r.w, h: r.h };
  return r;
}

export function mirrorRect(r: Rect, W: number, H: number, axis: 'h' | 'v'): Rect {
  return axis === 'h' ? { ...r, x: W - (r.x + r.w) } : { ...r, y: H - (r.y + r.h) };
}
