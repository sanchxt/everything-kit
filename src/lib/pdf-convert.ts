import type { PDFDocumentProxy } from 'pdfjs-dist';
import { canvasToBlob, makeCanvas } from './files';

export type PageSizeId = 'fit' | 'a4' | 'letter';
export type OrientationId = 'auto' | 'portrait' | 'landscape';
export type MarginId = 'none' | 'small' | 'large';

export const pageSizes: Record<Exclude<PageSizeId, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
};

export const margins: Record<MarginId, number> = { none: 0, small: 18, large: 48 };

export const isPasswordError = (e: unknown) => (e as { name?: string } | null)?.name === 'PasswordException';

export function pdfOpenError(e: unknown) {
  if (isPasswordError(e)) return 'This PDF is password-protected. Unlock it first.';
  return 'This file could not be read as a PDF. It may be damaged.';
}

export const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

export function sniffImage(bytes: Uint8Array): 'jpg' | 'png' | 'other' {
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'png';
  return 'other';
}

export function jpegOrientation(bytes: Uint8Array): number {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let p = 2;
  while (p + 4 < bytes.length) {
    if (bytes[p] !== 0xff) return 1;
    const marker = bytes[p + 1];
    if (marker === 0xd9 || marker === 0xda) return 1;
    const len = view.getUint16(p + 2);
    if (marker === 0xe1 && view.getUint32(p + 4) === 0x45786966) {
      const t = p + 10;
      if (t + 8 > bytes.length) return 1;
      const le = view.getUint16(t) === 0x4949;
      const ifd = t + view.getUint32(t + 4, le);
      if (ifd + 2 > bytes.length) return 1;
      const count = view.getUint16(ifd, le);
      for (let i = 0; i < count; i++) {
        const e = ifd + 2 + i * 12;
        if (e + 10 > bytes.length) return 1;
        if (view.getUint16(e, le) === 0x0112) {
          const v = view.getUint16(e + 8, le);
          return v >= 1 && v <= 8 ? v : 1;
        }
      }
      return 1;
    }
    p += 2 + len;
  }
  return 1;
}

function hasAlpha(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const step = Math.max(1, Math.floor(Math.sqrt((w * h) / 1_000_000)));
  const data = ctx.getImageData(0, 0, w, h).data;
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) if (data[(y * w + x) * 4 + 3] < 255) return true;
  }
  return false;
}

export interface PreparedImage {
  kind: 'jpg' | 'png';
  bytes: Uint8Array;
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const kind = sniffImage(bytes);
  if (kind === 'png') return { kind, bytes };
  if (kind === 'jpg' && jpegOrientation(bytes) === 1) return { kind, bytes };
  return rasterize(file);
}

export async function rasterize(file: Blob): Promise<PreparedImage> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  } catch {
    throw new Error('unreadable');
  }
  const { canvas, ctx } = makeCanvas(bitmap.width, bitmap.height);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();
  const alpha = hasAlpha(ctx, canvas.width, canvas.height);
  if (!alpha) {
    const flat = makeCanvas(canvas.width, canvas.height);
    flat.ctx.fillStyle = '#ffffff';
    flat.ctx.fillRect(0, 0, canvas.width, canvas.height);
    flat.ctx.drawImage(canvas, 0, 0);
    const blob = await canvasToBlob(flat.canvas, 'image/jpeg', 0.92);
    return { kind: 'jpg', bytes: new Uint8Array(await blob.arrayBuffer()) };
  }
  const blob = await canvasToBlob(canvas, 'image/png');
  return { kind: 'png', bytes: new Uint8Array(await blob.arrayBuffer()) };
}

export function layoutPage(
  imgW: number,
  imgH: number,
  size: PageSizeId,
  orientation: OrientationId,
  margin: MarginId,
) {
  const m = margins[margin];
  if (size === 'fit') {
    const k = Math.min(0.75, (14400 - 2 * m) / Math.max(imgW, imgH));
    const w = imgW * k;
    const h = imgH * k;
    return { pageW: w + 2 * m, pageH: h + 2 * m, x: m, y: m, w, h };
  }
  let [pw, ph] = pageSizes[size];
  const landscape = orientation === 'landscape' || (orientation === 'auto' && imgW > imgH);
  if (landscape) [pw, ph] = [ph, pw];
  const boxW = pw - 2 * m;
  const boxH = ph - 2 * m;
  const k = Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * k;
  const h = imgH * k;
  return { pageW: pw, pageH: ph, x: (pw - w) / 2, y: (ph - h) / 2, w, h };
}

export function safeScale(baseW: number, baseH: number, scale: number) {
  const maxSide = 12000;
  const maxArea = 80_000_000;
  let s = scale;
  if (baseW * s > maxSide) s = maxSide / baseW;
  if (baseH * s > maxSide) s = maxSide / baseH;
  if (baseW * s * baseH * s > maxArea) s = Math.sqrt(maxArea / (baseW * baseH));
  return s;
}

export async function renderPageAt(doc: PDFDocumentProxy, pageNumber: number, dpi: number) {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  const scale = safeScale(base.width, base.height, dpi / 72);
  const viewport = page.getViewport({ scale });
  const { canvas, ctx } = makeCanvas(Math.ceil(viewport.width), Math.ceil(viewport.height));
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  page.cleanup();
  return { canvas, width: base.width, height: base.height };
}

export function releaseCanvas(canvas: HTMLCanvasElement) {
  canvas.width = 0;
  canvas.height = 0;
}
