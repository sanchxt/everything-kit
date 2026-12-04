import { contrast, oklabToRgb, over, parseWithBrowser, rgbToHsl, rgbToOklch, toHex6, type Rgba } from './dev-color';

export type { Rgba };

export interface Lch {
  l: number;
  c: number;
  h: number;
}

export const WHITE: Rgba = { r: 1, g: 1, b: 1, a: 1 };
export const BLACK: Rgba = { r: 0, g: 0, b: 0, a: 1 };

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));

export const round = (v: number, d = 0) => {
  const f = 10 ** d;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

export function parse(input: string): Rgba | null {
  return parseWithBrowser(input)?.rgba ?? null;
}

export function toLch(c: Rgba): Lch {
  const { L, C, H } = rgbToOklch(c);
  return { l: L, c: C, h: H };
}

function lchRaw(l: number, c: number, h: number) {
  const rad = (h * Math.PI) / 180;
  return oklabToRgb(l, c * Math.cos(rad), c * Math.sin(rad));
}

const inGamut = ({ r, g, b }: { r: number; g: number; b: number }) => [r, g, b].every((v) => v >= -0.0001 && v <= 1.0001);

export function fromLch(l: number, c: number, h: number, a = 1): Rgba {
  const L = clamp(l);
  if (L >= 1) return { ...WHITE, a };
  if (L <= 0) return { ...BLACK, a };
  let rgb = lchRaw(L, Math.max(0, c), h);
  if (!inGamut(rgb)) {
    let lo = 0;
    let hi = Math.max(0, c);
    for (let i = 0; i < 28; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(lchRaw(L, mid, h))) lo = mid;
      else hi = mid;
    }
    rgb = lchRaw(L, lo, h);
  }
  return { r: clamp(rgb.r), g: clamp(rgb.g), b: clamp(rgb.b), a };
}

export const to255 = (v: number) => Math.round(clamp(v) * 255);

export const hex = (c: Rgba) => toHex6(c);

export const rgbText = (c: Rgba) => `rgb(${to255(c.r)} ${to255(c.g)} ${to255(c.b)})`;

export function hslText(c: Rgba) {
  const { h, s, l } = rgbToHsl(c);
  return `hsl(${round(h) % 360} ${round(s * 100)}% ${round(l * 100)}%)`;
}

export function oklchText(c: Rgba) {
  const { l, c: ch, h } = toLch(c);
  return `oklch(${round(l * 100, 1)}% ${round(ch, 3)} ${round(h, 1) % 360})`;
}

export function cssColor(c: Rgba) {
  if (c.a >= 1) return hex(c);
  return `rgb(${to255(c.r)} ${to255(c.g)} ${to255(c.b)} / ${round(c.a * 100, 1)}%)`;
}

export const sameColor = (a: Rgba, b: Rgba) =>
  to255(a.r) === to255(b.r) && to255(a.g) === to255(b.g) && to255(a.b) === to255(b.b) && Math.round(a.a * 1000) === Math.round(b.a * 1000);

export function mix(a: Rgba, b: Rgba, t: number): Rgba {
  return { r: a.r + (b.r - a.r) * t, g: a.g + (b.g - a.g) * t, b: a.b + (b.b - a.b) * t, a: a.a + (b.a - a.a) * t };
}

export const opaque = (c: Rgba): Rgba => ({ ...c, a: 1 });

export function ratio(text: Rgba, bg: Rgba) {
  const back = bg.a < 1 ? over(bg, WHITE) : bg;
  const front = text.a < 1 ? over(text, back) : text;
  return contrast(front, back);
}

export const readableOn = (c: Rgba) => (contrast(c, BLACK) >= contrast(c, WHITE) ? '#000000' : '#ffffff');

export const trimNum = (v: number, d = 4) => String(round(v, d));
