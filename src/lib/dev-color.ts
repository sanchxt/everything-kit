export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

const clamp = (v: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, v));
const round = (v: number, d = 0) => {
  const f = 10 ** d;
  const r = Math.round(v * f) / f;
  return Object.is(r, -0) ? 0 : r;
};

function hexToRgba(hex: string): Rgba | null {
  const h = hex.replace(/^#/, '');
  if (!/^([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(h)) return null;
  const full = h.length <= 4 ? h.split('').map((c) => c + c).join('') : h;
  const n = (i: number) => parseInt(full.slice(i, i + 2), 16) / 255;
  return { r: n(0), g: n(2), b: n(4), a: full.length === 8 ? n(6) : 1 };
}

function num(token: string, percentScale: number, noneValue = 0): number | null {
  if (token === 'none') return noneValue;
  const m = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|rad|grad|turn)?$/i.exec(token);
  if (!m) return null;
  const v = parseFloat(m[1]);
  const unit = (m[2] ?? '').toLowerCase();
  if (unit === '%') return (v / 100) * percentScale;
  if (unit === 'rad') return (v * 180) / Math.PI;
  if (unit === 'grad') return v * 0.9;
  if (unit === 'turn') return v * 360;
  return v;
}

function alphaOf(token: string | undefined): number | null {
  if (token === undefined) return 1;
  const v = num(token, 1, 0);
  return v === null ? null : clamp(v);
}

function splitArgs(body: string): { parts: string[]; alpha?: string } | null {
  let main = body.trim();
  let alpha: string | undefined;
  if (main.includes('/')) {
    const [a, b] = main.split('/');
    main = a.trim();
    alpha = b.trim();
  }
  let parts = main.includes(',') ? main.split(',').map((s) => s.trim()) : main.split(/\s+/);
  parts = parts.filter((p) => p !== '');
  if (main.includes(',') && parts.length === 4 && alpha === undefined) alpha = parts.pop();
  if (parts.length !== 3) return null;
  return { parts, alpha };
}

export const hslToRgb = (h: number, s: number, l: number) => {
  h = ((h % 360) + 360) % 360;
  const k = (n: number) => (n + h / 30) % 12;
  const a = s * Math.min(l, 1 - l);
  const f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return { r: f(0), g: f(8), b: f(4) };
};

export const hwbToRgb = (h: number, w: number, bl: number) => {
  if (w + bl >= 1) {
    const g = w / (w + bl);
    return { r: g, g, b: g };
  }
  const { r, g, b } = hslToRgb(h, 1, 0.5);
  const t = (c: number) => c * (1 - w - bl) + w;
  return { r: t(r), g: t(g), b: t(b) };
};

const toLinear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const fromLinear = (c: number) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.sign(c) * Math.abs(c) ** (1 / 2.4) - 0.055);

export function oklabToRgb(L: number, A: number, B: number) {
  const l_ = L + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = L - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = L - 0.0894841775 * A - 1.291485548 * B;
  const l = l_ ** 3;
  const m = m_ ** 3;
  const s = s_ ** 3;
  return {
    r: fromLinear(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s),
    g: fromLinear(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s),
    b: fromLinear(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s),
  };
}

export function rgbToOklab({ r, g, b }: Rgba) {
  const R = toLinear(r);
  const G = toLinear(g);
  const B = toLinear(b);
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return {
    L: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    a: 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    b: 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  };
}

export interface Parsed {
  rgba: Rgba;
  clipped: boolean;
}

function finish(r: number, g: number, b: number, a: number): Parsed {
  const eps = 0.0005;
  const clipped = [r, g, b].some((c) => c < -eps || c > 1 + eps || Number.isNaN(c));
  const fix = (c: number) => (Number.isNaN(c) ? 0 : clamp(c));
  return { rgba: { r: fix(r), g: fix(g), b: fix(b), a: clamp(a) }, clipped };
}

export function parseColor(input: string): Parsed | null {
  const s = input.trim().toLowerCase();
  if (!s) return null;
  if (s.startsWith('#') || /^[0-9a-f]{6}$|^[0-9a-f]{8}$|^[0-9a-f]{3}$/.test(s)) {
    const c = hexToRgba(s);
    return c ? { rgba: c, clipped: false } : null;
  }
  if (s === 'transparent') return { rgba: { r: 0, g: 0, b: 0, a: 0 }, clipped: false };
  const m = /^([a-z]+)\((.*)\)$/.exec(s);
  if (!m) return null;
  const fn = m[1];
  const args = splitArgs(m[2]);
  if (!args) return null;
  const a = alphaOf(args.alpha);
  if (a === null) return null;
  const [p0, p1, p2] = args.parts;
  if (fn === 'rgb' || fn === 'rgba') {
    const vals = [p0, p1, p2].map((p) => num(p, 255));
    if (vals.some((v) => v === null)) return null;
    const [r, g, b] = vals as number[];
    return finish(r / 255, g / 255, b / 255, a);
  }
  if (fn === 'hsl' || fn === 'hsla' || fn === 'hwb') {
    const h = num(p0, 360);
    const x = num(p1.endsWith('%') ? p1 : `${p1}%`, 1);
    const y = num(p2.endsWith('%') ? p2 : `${p2}%`, 1);
    if (h === null || x === null || y === null) return null;
    const c = fn === 'hwb' ? hwbToRgb(h, clamp(x), clamp(y)) : hslToRgb(h, clamp(x), clamp(y));
    return finish(c.r, c.g, c.b, a);
  }
  if (fn === 'oklab' || fn === 'oklch') {
    const L = num(p0, 1);
    if (L === null) return null;
    if (fn === 'oklab') {
      const A = num(p1, 0.4);
      const B = num(p2, 0.4);
      if (A === null || B === null) return null;
      const c = oklabToRgb(L, A, B);
      return finish(c.r, c.g, c.b, a);
    }
    const C = num(p1, 0.4);
    const H = num(p2, 360);
    if (C === null || H === null) return null;
    const rad = (H * Math.PI) / 180;
    const c = oklabToRgb(L, C * Math.cos(rad), C * Math.sin(rad));
    return finish(c.r, c.g, c.b, a);
  }
  return null;
}

export function parseWithBrowser(input: string): Parsed | null {
  const own = parseColor(input);
  if (own) return own;
  if (typeof document === 'undefined' || !input.trim() || !CSS.supports('color', input.trim())) return null;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) return null;
  ctx.fillStyle = '#000000';
  ctx.fillStyle = input.trim();
  const v = String(ctx.fillStyle);
  const fromStyle = parseColor(v);
  if (fromStyle) return fromStyle;
  ctx.canvas.width = 1;
  ctx.canvas.height = 1;
  ctx.clearRect(0, 0, 1, 1);
  ctx.fillStyle = input.trim();
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  return { rgba: { r: r / 255, g: g / 255, b: b / 255, a: a / 255 }, clipped: false };
}

export function rgbToHsl({ r, g, b }: Rgba) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  let h = 0;
  let s = 0;
  if (d) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s, l };
}

export function rgbToHsv({ r, g, b }: Rgba) {
  const { h } = rgbToHsl({ r, g, b, a: 1 });
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  return { h, s: max ? (max - min) / max : 0, v: max };
}

export function rgbToHwb(c: Rgba) {
  const { h } = rgbToHsl(c);
  return { h, w: Math.min(c.r, c.g, c.b), b: 1 - Math.max(c.r, c.g, c.b) };
}

export function rgbToCmyk({ r, g, b }: Rgba) {
  const k = 1 - Math.max(r, g, b);
  if (k >= 1) return { c: 0, m: 0, y: 0, k: 1 };
  return { c: (1 - r - k) / (1 - k), m: (1 - g - k) / (1 - k), y: (1 - b - k) / (1 - k), k };
}

export function rgbToOklch(c: Rgba) {
  const { L, a, b } = rgbToOklab(c);
  const C = Math.sqrt(a * a + b * b);
  let H = (Math.atan2(b, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H: C < 0.0002 ? 0 : H };
}

const hex2 = (v: number) => Math.round(clamp(v) * 255).toString(16).padStart(2, '0');
const alphaPart = (a: number, comma = false) => (a >= 1 ? '' : comma ? `, ${round(a, 3)}` : ` / ${round(a * 100, 1)}%`);

export function formats(c: Rgba) {
  const hsl = rgbToHsl(c);
  const hsv = rgbToHsv(c);
  const hwb = rgbToHwb(c);
  const cmyk = rgbToCmyk(c);
  const lab = rgbToOklab(c);
  const lch = rgbToOklch(c);
  const p = (v: number, d = 1) => `${round(v * 100, d)}%`;
  const hue = (h: number, d = 1) => round(h, d) % 360;
  return {
    hex: `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}${c.a < 1 ? hex2(c.a) : ''}`,
    rgb: `rgb(${round(c.r * 255)} ${round(c.g * 255)} ${round(c.b * 255)}${alphaPart(c.a)})`,
    rgbLegacy: c.a < 1 ? `rgba(${round(c.r * 255)}, ${round(c.g * 255)}, ${round(c.b * 255)}${alphaPart(c.a, true)})` : `rgb(${round(c.r * 255)}, ${round(c.g * 255)}, ${round(c.b * 255)})`,
    hsl: `hsl(${hue(hsl.h)} ${p(hsl.s)} ${p(hsl.l)}${alphaPart(c.a)})`,
    hwb: `hwb(${hue(hwb.h)} ${p(hwb.w)} ${p(hwb.b)}${alphaPart(c.a)})`,
    hsv: `hsv(${hue(hsv.h)}, ${p(hsv.s)}, ${p(hsv.v)})`,
    cmyk: `cmyk(${p(cmyk.c, 0)}, ${p(cmyk.m, 0)}, ${p(cmyk.y, 0)}, ${p(cmyk.k, 0)})`,
    oklch: `oklch(${p(lch.L, 2)} ${round(lch.C, 4)} ${hue(lch.H, 2)}${alphaPart(c.a)})`,
    oklab: `oklab(${p(lab.L, 2)} ${round(lab.a, 4)} ${round(lab.b, 4)}${alphaPart(c.a)})`,
  };
}

export function luminance({ r, g, b }: Rgba) {
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
}

export function over(c: Rgba, bg: Rgba): Rgba {
  const a = c.a;
  return { r: c.r * a + bg.r * (1 - a), g: c.g * a + bg.g * (1 - a), b: c.b * a + bg.b * (1 - a), a: 1 };
}

export function contrast(a: Rgba, b: Rgba) {
  const la = luminance(a);
  const lb = luminance(b);
  return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

export const toHex6 = (c: Rgba) => `#${hex2(c.r)}${hex2(c.g)}${hex2(c.b)}`;
