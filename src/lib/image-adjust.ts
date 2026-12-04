import { makeCanvas } from './files';

export type Adjust = {
  exposure: number;
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  hue: number;
  fade: number;
  sepia: number;
  blur: number;
  sharpen: number;
  vignette: number;
};

export const neutral: Adjust = { exposure: 0, brightness: 0, contrast: 0, saturation: 0, warmth: 0, hue: 0, fade: 0, sepia: 0, blur: 0, sharpen: 0, vignette: 0 };

export const adjustControls: { key: keyof Adjust; label: string; min: number; max: number; suffix?: string }[] = [
  { key: 'exposure', label: 'Exposure', min: -100, max: 100 },
  { key: 'brightness', label: 'Brightness', min: -100, max: 100 },
  { key: 'contrast', label: 'Contrast', min: -100, max: 100 },
  { key: 'saturation', label: 'Saturation', min: -100, max: 100 },
  { key: 'warmth', label: 'Warmth', min: -100, max: 100 },
  { key: 'hue', label: 'Hue', min: -180, max: 180, suffix: '°' },
  { key: 'fade', label: 'Fade', min: 0, max: 100 },
  { key: 'sepia', label: 'Sepia', min: 0, max: 100 },
  { key: 'blur', label: 'Blur', min: 0, max: 100 },
  { key: 'sharpen', label: 'Sharpen', min: 0, max: 100 },
  { key: 'vignette', label: 'Vignette', min: 0, max: 100 },
];

export const filterPresets: { id: string; label: string; adj: Partial<Adjust> }[] = [
  { id: 'none', label: 'Original', adj: {} },
  { id: 'mono', label: 'Mono', adj: { saturation: -100, contrast: 10 } },
  { id: 'noir', label: 'Noir', adj: { saturation: -100, contrast: 45, exposure: -5, vignette: 45 } },
  { id: 'sepia', label: 'Sepia', adj: { sepia: 85, contrast: 5, fade: 10 } },
  { id: 'fade', label: 'Fade', adj: { fade: 35, contrast: -15, saturation: -20 } },
  { id: 'matte', label: 'Matte', adj: { fade: 22, contrast: -8, saturation: -12, warmth: 8 } },
  { id: 'vivid', label: 'Vivid', adj: { saturation: 45, contrast: 15, exposure: 4 } },
  { id: 'cool', label: 'Cool', adj: { warmth: -35, saturation: 5, contrast: 5 } },
  { id: 'warm', label: 'Warm', adj: { warmth: 35, exposure: 5, saturation: 8 } },
  { id: 'contrast', label: 'High contrast', adj: { contrast: 50, saturation: 10 } },
  { id: 'soft', label: 'Soft', adj: { blur: 6, fade: 12, exposure: 6, contrast: -10 } },
];

export const presetAdjust = (id: string): Adjust => ({ ...neutral, ...(filterPresets.find((p) => p.id === id)?.adj ?? {}) });

export const isNeutral = (a: Adjust) => (Object.keys(neutral) as (keyof Adjust)[]).every((k) => a[k] === neutral[k]);

type M = number[];
const identity: M = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];

function mul(a: M, b: M): M {
  const out = new Array<number>(12);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 4; c++) {
      let v = c === 3 ? a[r * 4 + 3] : 0;
      for (let k = 0; k < 3; k++) v += a[r * 4 + k] * b[k * 4 + c];
      out[r * 4 + c] = v;
    }
  }
  return out;
}

const scale = (r: number, g: number, b: number): M => [r, 0, 0, 0, 0, g, 0, 0, 0, 0, b, 0];
const linear = (m: number[]): M => [m[0], m[1], m[2], 0, m[3], m[4], m[5], 0, m[6], m[7], m[8], 0];

function saturate(s: number): M {
  return linear([
    0.2126 + 0.7874 * s, 0.7152 - 0.7152 * s, 0.0722 - 0.0722 * s,
    0.2126 - 0.2126 * s, 0.7152 + 0.2848 * s, 0.0722 - 0.0722 * s,
    0.2126 - 0.2126 * s, 0.7152 - 0.7152 * s, 0.0722 + 0.9278 * s,
  ]);
}

function hueRotate(deg: number): M {
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  return linear([
    0.213 + c * 0.787 - s * 0.213, 0.715 - c * 0.715 - s * 0.715, 0.072 - c * 0.072 + s * 0.928,
    0.213 - c * 0.213 + s * 0.143, 0.715 + c * 0.285 + s * 0.14, 0.072 - c * 0.072 - s * 0.283,
    0.213 - c * 0.213 - s * 0.787, 0.715 - c * 0.715 + s * 0.715, 0.072 + c * 0.928 + s * 0.072,
  ]);
}

function sepia(t: number): M {
  const u = 1 - t;
  return linear([
    0.393 + 0.607 * u, 0.769 - 0.769 * u, 0.189 - 0.189 * u,
    0.349 - 0.349 * u, 0.686 + 0.314 * u, 0.168 - 0.168 * u,
    0.272 - 0.272 * u, 0.534 - 0.534 * u, 0.131 + 0.869 * u,
  ]);
}

function contrast(c: number): M {
  const o = 128 * (1 - c);
  return [c, 0, 0, o, 0, c, 0, o, 0, 0, c, o];
}

function fade(f: number): M {
  const k = 1 - 0.3 * f;
  const o = 38 * f;
  return [k, 0, 0, o, 0, k, 0, o, 0, 0, k, o];
}

export function colourMatrix(a: Adjust): M {
  let m = identity;
  const then = (x: M) => (m = mul(x, m));
  if (a.exposure) {
    const e = 2 ** (a.exposure / 50);
    then(scale(e, e, e));
  }
  if (a.brightness) {
    const b = 1 + a.brightness / 100;
    then(scale(b, b, b));
  }
  if (a.warmth) {
    const w = a.warmth / 100;
    then(scale(1 + 0.12 * w, 1 + 0.02 * w, 1 - 0.14 * w));
  }
  if (a.contrast) then(contrast(a.contrast > 0 ? 1 + a.contrast / 70 : 1 + a.contrast / 110));
  if (a.saturation) then(saturate(1 + a.saturation / 100));
  if (a.hue) then(hueRotate(a.hue));
  if (a.sepia) then(sepia(a.sepia / 100));
  if (a.fade) then(fade(a.fade / 100));
  return m;
}

let filterOk: boolean | null = null;

export function canvasFilterWorks() {
  if (filterOk !== null) return filterOk;
  try {
    const { canvas, ctx } = makeCanvas(5, 1);
    const src = makeCanvas(5, 1);
    src.ctx.fillStyle = '#000';
    src.ctx.fillRect(2, 0, 1, 1);
    ctx.filter = 'blur(1px)';
    ctx.drawImage(src.canvas, 0, 0);
    filterOk = ctx.filter === 'blur(1px)' && ctx.getImageData(1, 0, 1, 1).data[3] > 0;
    canvas.width = 0;
  } catch {
    filterOk = false;
  }
  return filterOk;
}

function padded(src: HTMLCanvasElement, p: number) {
  const w = src.width;
  const h = src.height;
  const { canvas, ctx } = makeCanvas(w + 2 * p, h + 2 * p);
  ctx.drawImage(src, p, p);
  ctx.drawImage(src, 0, 0, 1, h, 0, p, p, h);
  ctx.drawImage(src, w - 1, 0, 1, h, p + w, p, p, h);
  ctx.drawImage(src, 0, 0, w, 1, p, 0, w, p);
  ctx.drawImage(src, 0, h - 1, w, 1, p, p + h, w, p);
  ctx.drawImage(src, 0, 0, 1, 1, 0, 0, p, p);
  ctx.drawImage(src, w - 1, 0, 1, 1, p + w, 0, p, p);
  ctx.drawImage(src, 0, h - 1, 1, 1, 0, p + h, p, p);
  ctx.drawImage(src, w - 1, h - 1, 1, 1, p + w, p + h, p, p);
  return canvas;
}

function boxBlurPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, w: number, h: number, r: number, horizontal: boolean) {
  const len = horizontal ? w : h;
  const lines = horizontal ? h : w;
  const step = horizontal ? 4 : w * 4;
  const span = r * 2 + 1;
  for (let line = 0; line < lines; line++) {
    const base = horizontal ? line * w * 4 : line * 4;
    for (let ch = 0; ch < 4; ch++) {
      let sum = 0;
      for (let i = -r; i <= r; i++) sum += src[base + Math.min(len - 1, Math.max(0, i)) * step + ch];
      for (let i = 0; i < len; i++) {
        dst[base + i * step + ch] = sum / span;
        const out = Math.max(0, i - r);
        const inn = Math.min(len - 1, i + r + 1);
        sum += src[base + inn * step + ch] - src[base + out * step + ch];
      }
    }
  }
}

function boxBlur(data: ImageData, radius: number) {
  const r = Math.max(1, Math.round(radius / 1.7));
  const tmp = new Uint8ClampedArray(data.data.length);
  for (let k = 0; k < 3; k++) {
    boxBlurPass(data.data, tmp, data.width, data.height, r, true);
    boxBlurPass(tmp, data.data, data.width, data.height, r, false);
  }
}

function sharpen(data: ImageData, amount: number) {
  const { width: w, height: h } = data;
  const s = data.data;
  const src = new Uint8ClampedArray(s);
  const k = amount;
  const row = w * 4;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * row + x * 4;
      for (let c = 0; c < 3; c++) {
        const v = src[i + c];
        s[i + c] = v + k * (4 * v - src[i + c - 4] - src[i + c + 4] - src[i + c - row] - src[i + c + row]);
      }
    }
  }
}

export function applyAdjust(input: HTMLCanvasElement, a: Adjust): HTMLCanvasElement {
  const w = input.width;
  const h = input.height;
  let canvas = input;
  const radius = (a.blur / 100) * Math.max(w, h) * 0.012;
  const useFilter = radius >= 0.3 && canvasFilterWorks();
  if (useFilter) {
    const p = Math.ceil(radius * 3);
    const pad = padded(input, p);
    const out = makeCanvas(w, h);
    out.ctx.filter = `blur(${radius.toFixed(2)}px)`;
    out.ctx.drawImage(pad, -p, -p);
    out.ctx.filter = 'none';
    pad.width = 0;
    canvas = out.canvas;
  }
  const m = colourMatrix(a);
  const plainColour = m.every((v, i) => Math.abs(v - identity[i]) < 1e-6);
  const needPixels = !plainColour || a.vignette > 0 || a.sharpen > 0 || (radius >= 0.3 && !useFilter);
  if (!needPixels) return canvas;
  if (canvas === input) {
    const copy = makeCanvas(w, h);
    copy.ctx.drawImage(input, 0, 0);
    canvas = copy.canvas;
  }
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const img = ctx.getImageData(0, 0, w, h);
  if (radius >= 0.3 && !useFilter) boxBlur(img, radius);
  if (a.sharpen > 0) sharpen(img, (a.sharpen / 100) * 0.6);
  const d = img.data;
  const vig = a.vignette / 100;
  const cx = w / 2;
  const cy = h / 2;
  const dx2 = new Float32Array(w);
  for (let x = 0; x < w; x++) dx2[x] = ((x + 0.5 - cx) / cx) ** 2;
  const [m0, m1, m2, m3, m4, m5, m6, m7, m8, m9, m10, m11] = m;
  for (let y = 0; y < h; y++) {
    const dy2 = ((y + 0.5 - cy) / cy) ** 2;
    let i = y * w * 4;
    for (let x = 0; x < w; x++, i += 4) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      let f = 1;
      if (vig) {
        const t = Math.min(1, Math.max(0, (Math.sqrt((dx2[x] + dy2) / 2) - 0.35) / 0.65));
        f = 1 - vig * 0.85 * t * t;
      }
      d[i] = (m0 * r + m1 * g + m2 * b + m3) * f;
      d[i + 1] = (m4 * r + m5 * g + m6 * b + m7) * f;
      d[i + 2] = (m8 * r + m9 * g + m10 * b + m11) * f;
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
