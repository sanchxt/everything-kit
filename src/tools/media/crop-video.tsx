import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { Actions, Field, Notice, Segmented } from '../../components/ui';
import { baseName } from '../../lib/files';
import { convert, targetLabel } from '../../lib/media-video';
import { InfoStats, JobBar, NoEncoder, PlayerView, Timeline, VideoResult, VideoTool, useJob, usePlayer, useTarget, type Made, type VideoCtx } from '../../lib/media-video-ui';

type Rect = { x: number; y: number; w: number; h: number };
type Handle = 'move' | 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

const aspects = [
  { value: 'free', label: 'Free', ratio: 0 },
  { value: '1:1', label: '1:1', ratio: 1 },
  { value: '9:16', label: '9:16', ratio: 9 / 16 },
  { value: '16:9', label: '16:9', ratio: 16 / 9 },
  { value: '4:5', label: '4:5', ratio: 4 / 5 },
  { value: '4:3', label: '4:3', ratio: 4 / 3 },
] as const;
type Aspect = (typeof aspects)[number]['value'];

const handles: Exclude<Handle, 'move'>[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w'];
const MIN = 16;
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
const down2 = (v: number) => Math.floor(v / 2) * 2;

function snap(r: Rect, W: number, H: number): Rect {
  const x = clamp(down2(Math.round(r.x)), 0, down2(W) - 2);
  const y = clamp(down2(Math.round(r.y)), 0, down2(H) - 2);
  return { x, y, w: clamp(down2(Math.round(r.w)), 2, down2(W - x)), h: clamp(down2(Math.round(r.h)), 2, down2(H - y)) };
}

function fit(W: number, H: number, ratio: number, around?: Rect): Rect {
  if (!ratio) return around ? snap(around, W, H) : snap({ x: 0, y: 0, w: W, h: H }, W, H);
  const w = Math.min(W, H * ratio);
  const h = w / ratio;
  const cx = around ? around.x + around.w / 2 : W / 2;
  const cy = around ? around.y + around.h / 2 : H / 2;
  return snap({ x: clamp(cx - w / 2, 0, W - w), y: clamp(cy - h / 2, 0, H - h), w, h }, W, H);
}

function drag(s: Rect, handle: Handle, dx: number, dy: number, W: number, H: number, ratio: number): Rect {
  if (handle === 'move') return { x: clamp(s.x + dx, 0, W - s.w), y: clamp(s.y + dy, 0, H - s.h), w: s.w, h: s.h };
  const hx = handle.includes('e') ? 1 : handle.includes('w') ? -1 : 0;
  const hy = handle.includes('s') ? 1 : handle.includes('n') ? -1 : 0;
  if (!ratio) {
    let [l, t, r, b] = [s.x, s.y, s.x + s.w, s.y + s.h];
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
  if (hx && hy) w = Math.abs(dx) >= Math.abs(dy) * ratio ? w : h * ratio;
  else if (!hx) w = h * ratio;
  const maxW = hx > 0 ? W - ax : hx < 0 ? ax : 2 * Math.min(ax, W - ax);
  const maxH = hy > 0 ? H - ay : hy < 0 ? ay : 2 * Math.min(ay, H - ay);
  w = Math.max(MIN, Math.min(w, maxW, maxH * ratio));
  h = w / ratio;
  return { x: hx > 0 ? ax : hx < 0 ? ax - w : ax - w / 2, y: hy > 0 ? ay : hy < 0 ? ay - h : ay - h / 2, w, h };
}

function CropOverlay({ rect, W, H, ratio, onChange }: { rect: Rect; W: number; H: number; ratio: number; onChange: (r: Rect) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const state = useRef<{ handle: Handle; x: number; y: number; start: Rect; id: number } | null>(null);

  const scale = () => {
    const r = box.current!.parentElement!.getBoundingClientRect();
    return { sx: W / r.width, sy: H / r.height };
  };
  const start = (handle: Handle) => (e: PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    box.current!.setPointerCapture(e.pointerId);
    state.current = { handle, x: e.clientX, y: e.clientY, start: rect, id: e.pointerId };
  };
  const move = (e: PointerEvent) => {
    const d = state.current;
    if (!d || d.id !== e.pointerId) return;
    const { sx, sy } = scale();
    onChange(snap(drag(d.start, d.handle, (e.clientX - d.x) * sx, (e.clientY - d.y) * sy, W, H, ratio), W, H));
  };
  const end = (e: PointerEvent) => {
    if (state.current?.id === e.pointerId) state.current = null;
  };
  const key = (e: KeyboardEvent) => {
    const step = e.shiftKey ? 20 : 2;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key];
    if (!d) return;
    e.preventDefault();
    onChange(snap(drag(rect, e.altKey ? 'se' : 'move', d[0], d[1], W, H, ratio), W, H));
  };
  const pct = (v: number, of: number) => `${(v / of) * 100}%`;

  return (
    <div
      ref={box}
      className="mv-crop"
      role="group"
      tabIndex={0}
      aria-label="Crop area. Drag to move, or use the arrow keys. Hold Shift for bigger steps, Alt to resize."
      style={{ left: pct(rect.x, W), top: pct(rect.y, H), width: pct(rect.w, W), height: pct(rect.h, H) }}
      onPointerDown={start('move')}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={end}
      onKeyDown={key}
    >
      <i className="mv-crop-grid" />
      {handles.map((h) => (
        <span key={h} className={`mv-crop-handle ${h}`} onPointerDown={start(h)} />
      ))}
    </div>
  );
}

function Crop({ file, info, session, reset }: VideoCtx) {
  const W = info.width;
  const H = info.height;
  const player = usePlayer();
  const job = useJob();
  const [aspect, setAspect] = useState<Aspect>('free');
  const [rect, setRect] = useState<Rect>(() => fit(W, H, 0));
  const [made, setMade] = useState<Made | null>(null);
  const ratio = aspects.find((a) => a.value === aspect)!.ratio;
  const target = useTarget(info, rect.w, rect.h);
  const full = rect.x === 0 && rect.y === 0 && rect.w >= down2(W) && rect.h >= down2(H);

  const pickAspect = (a: Aspect) => {
    setAspect(a);
    const r = aspects.find((x) => x.value === a)!.ratio;
    setRect(r ? fit(W, H, r, rect) : rect);
  };

  const setField = (k: keyof Rect, raw: string) => {
    const v = Number(raw);
    if (!Number.isFinite(v)) return;
    const next = { ...rect, [k]: v };
    if (k === 'w' || k === 'h') {
      if (ratio && k === 'w') next.h = next.w / ratio;
      if (ratio && k === 'h') next.w = next.h * ratio;
      next.w = clamp(next.w, 2, W);
      next.h = clamp(next.h, 2, H);
      if (ratio) {
        if (next.w / next.h > ratio) next.w = next.h * ratio;
        else next.h = next.w / ratio;
      }
    }
    next.x = clamp(next.x, 0, W - next.w);
    next.y = clamp(next.y, 0, H - next.h);
    setRect(snap(next, W, H));
  };

  const go = async () => {
    if (!target) return;
    setMade(null);
    const result = await job.run(async (ctl) => {
      const { Quality } = await import('mediabunny');
      return convert(file, target.container, { video: { codec: target.codec, crop: { left: rect.x, top: rect.y, width: rect.w, height: rect.h }, quality: new Quality('high') } }, ctl);
    });
    if (result)
      setMade({
        blob: result.blob,
        name: `${baseName(file.name)}-${rect.w}x${rect.h}${result.ext}`,
        note: result.audioDropped ? 'The sound could not be kept in this browser, so the result is silent.' : undefined,
      });
  };

  return (
    <div className="stack">
      <InfoStats file={file} info={info} />
      <PlayerView file={file} player={player} controls={false}>
        <CropOverlay rect={rect} W={W} H={H} ratio={ratio} onChange={setRect} />
      </PlayerView>
      <div className="mv-transport">
        <button type="button" className="btn ghost sm" onClick={player.toggle}>
          {player.playing ? 'Pause' : 'Play'}
        </button>
        <span className="small muted">Drag the box or its corners. The preview keeps playing while you crop.</span>
      </div>
      <Timeline session={session} duration={info.duration} player={player} step={1 / info.fps} />
      <Segmented label="Aspect ratio" value={aspect} onChange={pickAspect} options={aspects.map((a) => ({ value: a.value, label: a.label }))} />
      <div className="mv-crop-fields">
        {(['x', 'y', 'w', 'h'] as const).map((k) => (
          <Field key={k} label={{ x: 'Left (px)', y: 'Top (px)', w: 'Width (px)', h: 'Height (px)' }[k]}>
            <input className="input" type="number" step={2} min={k === 'w' || k === 'h' ? 2 : 0} value={rect[k]} onChange={(e) => setField(k, e.target.value)} />
          </Field>
        ))}
      </div>
      <Notice>
        Output {rect.w} × {rect.h}. Sizes are kept even, which video encoders need. The sound is kept.
        {target ? ` Saved as ${targetLabel(target)}.` : ''}
      </Notice>
      {target === null && <NoEncoder />}
      <JobBar job={job} label="Cropping" />
      <Actions>
        <button className="btn" disabled={job.busy || !target || full} onClick={go}>
          Crop video
        </button>
        <button className="btn ghost" disabled={job.busy || full} onClick={() => setRect(fit(W, H, ratio))}>
          Reset box
        </button>
        <button className="btn ghost" onClick={reset} disabled={job.busy}>
          Choose another video
        </button>
      </Actions>
      {made && <VideoResult made={made} source={file} />}
    </div>
  );
}

export default function CropVideo() {
  return <VideoTool>{(ctx) => <Crop key={ctx.file.name + ctx.file.size + ctx.file.lastModified} {...ctx} />}</VideoTool>;
}
