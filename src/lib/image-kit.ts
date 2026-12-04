import { baseName, canEncode, extOf, imageFormats, loadImage, makeCanvas } from './files';

export type Fmt = (typeof imageFormats)[number];
export type Pic = ImageBitmap | HTMLImageElement | HTMLCanvasElement;

let encodable: Fmt[] | null = null;

export function outputFormats(): Fmt[] {
  encodable ??= imageFormats.filter((f) => f.type === 'image/png' || canEncode(f.type));
  return encodable;
}

export const formatOf = (type: string): Fmt => imageFormats.find((f) => f.type === type) ?? imageFormats[1];

export function keepFormat(file: File): Fmt {
  const type = file.type === 'image/jpg' ? 'image/jpeg' : file.type;
  return outputFormats().find((f) => f.type === type) ?? formatOf('image/png');
}

export const sizeOf = (img: Pic) =>
  img instanceof HTMLImageElement ? { w: img.naturalWidth, h: img.naturalHeight } : { w: img.width, h: img.height };

function readFailure(file: File) {
  const ext = extOf(file.name);
  if (ext === 'heic' || ext === 'heif' || /hei[cf]/.test(file.type)) return 'This browser cannot open HEIC photos. Safari can, or set the phone camera to save as JPG.';
  if (ext === 'tif' || ext === 'tiff') return 'This browser cannot open TIFF files.';
  if (ext === 'psd') return 'This browser cannot open PSD files.';
  return `"${file.name}" could not be read as an image.`;
}

export async function decodeImage(file: File): Promise<Pic> {
  try {
    if (file.type === 'image/svg+xml' || extOf(file.name) === 'svg') return await loadImage(file);
    return await createImageBitmap(file);
  } catch {
    try {
      const img = await loadImage(file);
      if (!img.naturalWidth) throw new Error();
      return img;
    } catch {
      throw new Error(readFailure(file));
    }
  }
}

export function release(img: Pic | null | undefined) {
  if (img && 'close' in img) img.close();
}

export function fitWithin(w: number, h: number, maxW: number, maxH: number) {
  const s = Math.min(1, maxW / w, maxH / h);
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

export function scaleImage(src: Pic, w: number, h: number, background?: string, region?: { x: number; y: number; w: number; h: number }) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  const full = sizeOf(src);
  let r = region ?? { x: 0, y: 0, w: full.w, h: full.h };
  let cur: CanvasImageSource = src;
  while (r.w / 2 >= w && r.h / 2 >= h && r.w > 2 && r.h > 2) {
    const step = makeCanvas(r.w / 2, r.h / 2);
    step.ctx.imageSmoothingEnabled = true;
    step.ctx.imageSmoothingQuality = 'high';
    step.ctx.drawImage(cur, r.x, r.y, r.w, r.h, 0, 0, step.canvas.width, step.canvas.height);
    cur = step.canvas;
    r = { x: 0, y: 0, w: step.canvas.width, h: step.canvas.height };
  }
  const out = makeCanvas(w, h);
  if (background) {
    out.ctx.fillStyle = background;
    out.ctx.fillRect(0, 0, w, h);
  }
  out.ctx.imageSmoothingEnabled = true;
  out.ctx.imageSmoothingQuality = 'high';
  out.ctx.drawImage(cur, r.x, r.y, r.w, r.h, 0, 0, w, h);
  return out.canvas;
}

export function flatten(canvas: HTMLCanvasElement, background: string) {
  const out = makeCanvas(canvas.width, canvas.height);
  out.ctx.fillStyle = background;
  out.ctx.fillRect(0, 0, canvas.width, canvas.height);
  out.ctx.drawImage(canvas, 0, 0);
  return out.canvas;
}

export function encode(canvas: HTMLCanvasElement, type: string, quality = 0.9): Promise<Blob> {
  const f = formatOf(type);
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('The image could not be saved. It may be too large for this browser.'))),
      f.type,
      f.lossy ? quality : undefined,
    ),
  );
}

export async function encodeFlat(canvas: HTMLCanvasElement, type: string, quality: number, background: string) {
  const f = formatOf(type);
  return encode(f.alpha ? canvas : flatten(canvas, background), f.type, quality);
}

export type Orientation = { rot: number; flipH: boolean; flipV: boolean };
export const upright: Orientation = { rot: 0, flipH: false, flipV: false };

export function orientedSize(w: number, h: number, o: Orientation, angle = 0, expand = true) {
  const base = o.rot % 180 ? { w: h, h: w } : { w, h };
  if (!angle || !expand) return base;
  const a = (angle * Math.PI) / 180;
  const c = Math.abs(Math.cos(a));
  const s = Math.abs(Math.sin(a));
  return { w: Math.round(base.w * c + base.h * s), h: Math.round(base.w * s + base.h * c) };
}

export function coverZoom(w: number, h: number, angle: number) {
  const a = (angle * Math.PI) / 180;
  return Math.abs(Math.cos(a)) + Math.max(w / h, h / w) * Math.abs(Math.sin(a));
}

export function orient(src: CanvasImageSource & { width: number; height: number }, o: Orientation, angle = 0, expand = true, background?: string) {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width;
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height;
  const size = orientedSize(w, h, o, angle, expand);
  const out = makeCanvas(size.w, size.h);
  const { ctx } = out;
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, size.w, size.h);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.translate(size.w / 2, size.h / 2);
  ctx.rotate(((o.rot + angle) * Math.PI) / 180);
  const zoom = angle && !expand ? coverZoom(size.w, size.h, angle) : 1;
  ctx.scale((o.flipH ? -1 : 1) * zoom, (o.flipV ? -1 : 1) * zoom);
  ctx.drawImage(src, -w / 2, -h / 2, w, h);
  return out.canvas;
}

export function turn(o: Orientation, by: number): Orientation {
  return { ...o, rot: (((o.rot + by) % 360) + 360) % 360 };
}

export function mirror(o: Orientation, axis: 'h' | 'v'): Orientation {
  const sideways = o.rot % 180 !== 0;
  const flipSrcH = (axis === 'h') !== sideways;
  return flipSrcH ? { ...o, flipH: !o.flipH } : { ...o, flipV: !o.flipV };
}

export const outputName = (file: File | string, suffix: string, ext: string) =>
  `${baseName(typeof file === 'string' ? file : file.name)}${suffix}.${ext}`;

export function uniqueNames(names: string[]) {
  const seen = new Map<string, number>();
  return names.map((n) => {
    const key = n.toLowerCase();
    const count = seen.get(key) ?? 0;
    seen.set(key, count + 1);
    if (!count) return n;
    const m = n.match(/^(.*?)(\.[^.]+)?$/)!;
    return `${m[1]}-${count + 1}${m[2] ?? ''}`;
  });
}

export async function zipBlobs(items: { name: string; blob: Blob }[]): Promise<Blob> {
  const { zipSync } = await import('fflate');
  const names = uniqueNames(items.map((i) => i.name));
  const files: Record<string, [Uint8Array, { level: 0 }]> = {};
  for (let i = 0; i < items.length; i++) files[names[i]] = [new Uint8Array(await items[i].blob.arrayBuffer()), { level: 0 }];
  const data = zipSync(files);
  return new Blob([data as BlobPart], { type: 'application/zip' });
}

export const pause = () => new Promise<void>((r) => setTimeout(r, 0));

export function percentChange(before: number, after: number) {
  if (!before) return '';
  const p = Math.round((after / before - 1) * 100);
  return p === 0 ? '0%' : p > 0 ? `+${p}%` : `${p}%`;
}

export type ConvertOptions = {
  type: string | 'keep';
  quality: number;
  background: string;
  maxW?: number;
  maxH?: number;
};

export type Converted = { blob: Blob; ext: string; w: number; h: number; srcW: number; srcH: number };

export async function convertFile(file: File, o: ConvertOptions): Promise<Converted> {
  const img = await decodeImage(file);
  try {
    const { w: srcW, h: srcH } = sizeOf(img);
    const f = o.type === 'keep' ? keepFormat(file) : formatOf(o.type);
    const t = fitWithin(srcW, srcH, o.maxW || Infinity, o.maxH || Infinity);
    const canvas = scaleImage(img, t.w, t.h, f.alpha ? undefined : o.background);
    const blob = await encode(canvas, f.type, o.quality);
    canvas.width = canvas.height = 0;
    return { blob, ext: f.ext, w: t.w, h: t.h, srcW, srcH };
  } finally {
    release(img);
  }
}
