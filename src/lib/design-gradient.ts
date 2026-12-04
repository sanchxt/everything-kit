import { makeCanvas } from './files';
import { cssColor, round, type Rgba } from './design-color';

export type Kind = 'linear' | 'radial' | 'conic';
export type Shape = 'ellipse' | 'circle';
export type Extent = 'farthest-corner' | 'farthest-side' | 'closest-corner' | 'closest-side';

export interface Stop {
  id: number;
  color: Rgba;
  pos: number;
}

export interface Gradient {
  kind: Kind;
  angle: number;
  x: number;
  y: number;
  shape: Shape;
  extent: Extent;
  stops: Stop[];
}

export const sortStops = (stops: Stop[]) => [...stops].sort((a, b) => a.pos - b.pos);

const n = (v: number) => String(round(v, 2));

export function stopList(stops: Stop[]) {
  return sortStops(stops)
    .map((s) => `${cssColor(s.color)} ${n(s.pos)}%`)
    .join(', ');
}

export function gradientCss(g: Gradient) {
  const list = stopList(g.stops);
  const centred = g.x === 50 && g.y === 50;
  const at = `at ${n(g.x)}% ${n(g.y)}%`;
  if (g.kind === 'linear') return `linear-gradient(${n(g.angle)}deg, ${list})`;
  if (g.kind === 'radial') {
    const head = [g.shape === 'circle' ? 'circle' : '', g.extent === 'farthest-corner' ? '' : g.extent, centred ? '' : at].filter(Boolean).join(' ');
    return `radial-gradient(${head ? `${head}, ` : ''}${list})`;
  }
  const head = [g.angle ? `from ${n(g.angle)}deg` : '', centred ? '' : at].filter(Boolean).join(' ');
  return `conic-gradient(${head ? `${head}, ` : ''}${list})`;
}

type Premul = [number, number, number, number, number];

function prepare(stops: Stop[]): Premul[] {
  return sortStops(stops).map((s) => [s.pos / 100, s.color.r * s.color.a, s.color.g * s.color.a, s.color.b * s.color.a, s.color.a]);
}

function sample(list: Premul[], t: number, out: number[]) {
  let a = list[0];
  let b = list[0];
  let f = 0;
  if (t <= list[0][0]) {
    a = b = list[0];
  } else if (t >= list[list.length - 1][0]) {
    a = b = list[list.length - 1];
  } else {
    for (let i = 0; i < list.length - 1; i++) {
      if (list[i][0] <= t && t < list[i + 1][0]) {
        a = list[i];
        b = list[i + 1];
        f = (t - a[0]) / (b[0] - a[0]);
        break;
      }
    }
  }
  out[0] = a[1] + (b[1] - a[1]) * f;
  out[1] = a[2] + (b[2] - a[2]) * f;
  out[2] = a[3] + (b[3] - a[3]) * f;
  out[3] = a[4] + (b[4] - a[4]) * f;
}

export function colorAt(stops: Stop[], t: number): Rgba {
  const out = [0, 0, 0, 0];
  sample(prepare(stops), t, out);
  const a = out[3];
  return a > 0 ? { r: out[0] / a, g: out[1] / a, b: out[2] / a, a } : { r: 0, g: 0, b: 0, a: 0 };
}

function radii(g: Gradient, W: number, H: number, cx: number, cy: number) {
  const near = { x: Math.min(cx, W - cx), y: Math.min(cy, H - cy) };
  const far = { x: Math.max(cx, W - cx), y: Math.max(cy, H - cy) };
  if (g.shape === 'circle') {
    const r =
      g.extent === 'closest-side'
        ? Math.min(near.x, near.y)
        : g.extent === 'farthest-side'
          ? Math.max(far.x, far.y)
          : g.extent === 'closest-corner'
            ? Math.hypot(near.x, near.y)
            : Math.hypot(far.x, far.y);
    return { rx: r, ry: r };
  }
  if (g.extent === 'closest-side') return { rx: near.x, ry: near.y };
  if (g.extent === 'farthest-side') return { rx: far.x, ry: far.y };
  if (g.extent === 'closest-corner') return { rx: near.x * Math.SQRT2, ry: near.y * Math.SQRT2 };
  return { rx: far.x * Math.SQRT2, ry: far.y * Math.SQRT2 };
}

export function paintGradient(g: Gradient, width: number, height: number) {
  const { canvas, ctx } = makeCanvas(width, height);
  const W = canvas.width;
  const H = canvas.height;
  const img = ctx.createImageData(W, H);
  const d = img.data;
  const list = prepare(g.stops);
  const out = [0, 0, 0, 0];
  const cx = (g.x / 100) * W;
  const cy = (g.y / 100) * H;
  const rad = (g.angle * Math.PI) / 180;
  const dx = Math.sin(rad);
  const dy = -Math.cos(rad);
  const len = Math.abs(W * dx) + Math.abs(H * dy) || 1;
  const { rx, ry } = radii(g, W, H, cx, cy);
  const irx = 1 / Math.max(rx, 1e-6);
  const iry = 1 / Math.max(ry, 1e-6);
  const from = (((g.angle % 360) + 360) % 360) / 360;
  let i = 0;
  for (let y = 0; y < H; y++) {
    const py = y + 0.5;
    for (let x = 0; x < W; x++) {
      const px = x + 0.5;
      let t: number;
      if (g.kind === 'linear') {
        t = ((px - W / 2) * dx + (py - H / 2) * dy) / len + 0.5;
      } else if (g.kind === 'radial') {
        const u = (px - cx) * irx;
        const v = (py - cy) * iry;
        t = Math.sqrt(u * u + v * v);
      } else {
        let a = Math.atan2(px - cx, cy - py) / (2 * Math.PI) - from;
        a -= Math.floor(a);
        t = a;
      }
      sample(list, t, out);
      const a = out[3];
      if (a > 0) {
        d[i] = Math.round((out[0] / a) * 255);
        d[i + 1] = Math.round((out[1] / a) * 255);
        d[i + 2] = Math.round((out[2] / a) * 255);
        d[i + 3] = Math.round(a * 255);
      }
      i += 4;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
