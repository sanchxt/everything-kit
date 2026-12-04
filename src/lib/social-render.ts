export type FitMode = 'fill' | 'fit';
export type Backdrop = 'blur' | 'color' | 'transparent';

export interface FrameSettings {
  mode: FitMode;
  zoom: number;
  cx: number;
  cy: number;
  backdrop: Backdrop;
  color: string;
  opaque: boolean;
}

type Source = HTMLImageElement | HTMLCanvasElement;

const dims = (img: Source) =>
  img instanceof HTMLImageElement ? { iw: img.naturalWidth, ih: img.naturalHeight } : { iw: img.width, ih: img.height };

const clamp = (v: number, lo: number, hi: number) => (lo > hi ? (lo + hi) / 2 : Math.min(hi, Math.max(lo, v)));

export function coverGeometry(iw: number, ih: number, W: number, H: number, zoom: number, cx: number, cy: number) {
  const scale = Math.max(W / iw, H / ih) * zoom;
  const dw = iw * scale;
  const dh = ih * scale;
  const hw = W / 2 / dw;
  const hh = H / 2 / dh;
  const ccx = clamp(cx, hw, 1 - hw);
  const ccy = clamp(cy, hh, 1 - hh);
  return { scale, dw, dh, cx: ccx, cy: ccy, dx: W / 2 - ccx * dw, dy: H / 2 - ccy * dh };
}

export function containGeometry(iw: number, ih: number, W: number, H: number) {
  const scale = Math.min(W / iw, H / ih);
  const dw = iw * scale;
  const dh = ih * scale;
  return { scale, dw, dh, dx: (W - dw) / 2, dy: (H - dh) / 2 };
}

function drawBlurred(ctx: CanvasRenderingContext2D, img: Source, W: number, H: number) {
  const { iw, ih } = dims(img);
  const g = coverGeometry(iw, ih, W, H, 1, 0.5, 0.5);
  const radius = Math.max(W, H) * 0.03;
  if (typeof ctx.filter === 'string') {
    const pad = radius * 2;
    ctx.save();
    ctx.filter = `blur(${radius * Math.abs(ctx.getTransform().a)}px)`;
    ctx.drawImage(img, g.dx - pad, g.dy - pad, g.dw + pad * 2, g.dh + pad * 2);
    ctx.restore();
    return;
  }
  const k = 24 / Math.max(W, H);
  const small = document.createElement('canvas');
  small.width = Math.max(2, Math.round(W * k));
  small.height = Math.max(2, Math.round(H * k));
  const sctx = small.getContext('2d')!;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(img, g.dx * k, g.dy * k, g.dw * k, g.dh * k);
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(small, 0, 0, W, H);
  ctx.restore();
}

export function renderFrame(ctx: CanvasRenderingContext2D, img: Source, W: number, H: number, s: FrameSettings) {
  const { iw, ih } = dims(img);
  ctx.save();
  ctx.clearRect(0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  if (s.opaque) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
  }
  if (s.mode === 'fill') {
    const g = coverGeometry(iw, ih, W, H, s.zoom, s.cx, s.cy);
    ctx.drawImage(img, g.dx, g.dy, g.dw, g.dh);
  } else {
    if (s.backdrop === 'color') {
      ctx.fillStyle = s.color;
      ctx.fillRect(0, 0, W, H);
    } else if (s.backdrop === 'blur') drawBlurred(ctx, img, W, H);
    const g = containGeometry(iw, ih, W, H);
    ctx.drawImage(img, g.dx, g.dy, g.dw, g.dh);
  }
  ctx.restore();
}

export function aspectLabel(W: number, H: number) {
  const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);
  const g = gcd(W, H);
  const a = W / g;
  const b = H / g;
  if (a <= 32 && b <= 32) return `${a}:${b}`;
  return W >= H ? `${(W / H).toFixed(2)}:1` : `1:${(H / W).toFixed(2)}`;
}
