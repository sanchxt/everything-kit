import { useEffect, useRef, useState } from 'react';
import { formatTime, type Peaks } from './media-audio';

type Drag = { kind: 'start' | 'end' | 'new'; anchor: number; prev: [number, number]; moved: boolean };

const EDGE = 10;
const MIN_LEN = 0.05;

function themeColors(el: HTMLElement) {
  const cs = getComputedStyle(el);
  return { ink: cs.getPropertyValue('--ink').trim() || '#16150f', accent: cs.getPropertyValue('--accent').trim() || '#e4472c' };
}

export function Waveform({
  peaks,
  start,
  end,
  playhead,
  onChange,
}: {
  peaks: Peaks;
  start: number;
  end: number;
  playhead: number | null;
  onChange: (start: number, end: number) => void;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [theme, setTheme] = useState(0);
  const drag = useRef<Drag | null>(null);
  const { duration } = peaks;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    const mo = new MutationObserver(() => setTheme((t) => t + 1));
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const onMq = () => setTheme((t) => t + 1);
    mq.addEventListener('change', onMq);
    return () => {
      ro.disconnect();
      mo.disconnect();
      mq.removeEventListener('change', onMq);
    };
  }, []);

  useEffect(() => {
    const c = canvas.current;
    if (!c || !width) return;
    const dpr = window.devicePixelRatio || 1;
    const H = c.clientHeight || 150;
    c.width = Math.round(width * dpr);
    c.height = Math.round(H * dpr);
    const ctx = c.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, H);
    const { ink, accent } = themeColors(c);
    const x0 = (start / duration) * width;
    const x1 = (end / duration) * width;

    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.12;
    ctx.fillRect(x0, 0, Math.max(1, x1 - x0), H);
    ctx.globalAlpha = 1;

    const mid = H / 2;
    const amp = mid - 6;
    const n = peaks.max.length;
    const cols = Math.max(1, Math.floor(width));
    const drawBars = (from: number, to: number, alpha: number) => {
      ctx.globalAlpha = alpha;
      ctx.fillStyle = ink;
      ctx.beginPath();
      for (let x = from; x < to; x++) {
        const a = Math.floor((x / cols) * n);
        const b = Math.max(a + 1, Math.floor(((x + 1) / cols) * n));
        let hi = 0;
        let lo = 0;
        for (let i = a; i < b && i < n; i++) {
          if (peaks.max[i] > hi) hi = peaks.max[i];
          if (peaks.min[i] < lo) lo = peaks.min[i];
        }
        const top = mid - Math.min(1, hi) * amp;
        const bot = mid - Math.max(-1, lo) * amp;
        ctx.rect(x, top, 1, Math.max(1, bot - top));
      }
      ctx.fill();
    };
    const a = Math.max(0, Math.floor(x0));
    const b = Math.min(cols, Math.ceil(x1));
    drawBars(0, a, 0.3);
    drawBars(a, b, 1);
    drawBars(b, cols, 0.3);
    ctx.globalAlpha = 1;

    ctx.fillStyle = accent;
    ctx.fillRect(Math.round(x0) - 1, 0, 2, H);
    ctx.fillRect(Math.round(x1) - 1, 0, 2, H);
    ctx.fillRect(Math.round(x0) - 1, 0, 8, 12);
    ctx.fillRect(Math.round(x1) - 7, H - 12, 8, 12);

    if (playhead !== null) {
      ctx.fillStyle = ink;
      ctx.fillRect(Math.round((playhead / duration) * width), 0, 1.5, H);
    }
  }, [peaks, width, start, end, playhead, duration, theme]);

  const timeAt = (clientX: number) => {
    const r = canvas.current!.getBoundingClientRect();
    return Math.min(duration, Math.max(0, ((clientX - r.left) / r.width) * duration));
  };
  const xOf = (t: number) => (t / duration) * (canvas.current?.clientWidth ?? 1);

  const hit = (clientX: number) => {
    const r = canvas.current!.getBoundingClientRect();
    const x = clientX - r.left;
    const ds = Math.abs(x - xOf(start));
    const de = Math.abs(x - xOf(end));
    if (Math.min(ds, de) > EDGE) return null;
    return ds < de || (ds === de && x < xOf(start)) ? 'start' : 'end';
  };

  const apply = (d: Drag, t: number) => {
    if (d.kind === 'start') onChange(Math.min(t, end - MIN_LEN), end);
    else if (d.kind === 'end') onChange(start, Math.max(t, start + MIN_LEN));
    else {
      const a = Math.min(d.anchor, t);
      const b = Math.max(d.anchor, t);
      if (b - a >= MIN_LEN) onChange(a, b);
    }
  };

  return (
    <div className="aud-wave" ref={wrap}>
      <canvas
        ref={canvas}
        role="img"
        aria-label={`Waveform. Selected ${formatTime(start)} to ${formatTime(end)}`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const edge = hit(e.clientX);
          drag.current = { kind: edge ?? 'new', anchor: timeAt(e.clientX), prev: [start, end], moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d) {
            e.currentTarget.style.cursor = hit(e.clientX) ? 'ew-resize' : 'crosshair';
            return;
          }
          d.moved = true;
          apply(d, timeAt(e.clientX));
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (d && d.kind === 'new' && (!d.moved || Math.abs(timeAt(e.clientX) - d.anchor) < MIN_LEN)) onChange(d.prev[0], d.prev[1]);
        }}
        onPointerCancel={() => {
          const d = drag.current;
          drag.current = null;
          if (d) onChange(d.prev[0], d.prev[1]);
        }}
      />
      <div className="aud-ruler" aria-hidden="true">
        <span>0:00</span>
        <span>{formatTime(duration / 2, false)}</span>
        <span>{formatTime(duration, false)}</span>
      </div>
    </div>
  );
}
