export const baseName = (name: string) => name.replace(/\.[^./\\]+$/, '');
export const extOf = (name: string) => (name.match(/\.([^./\\]+)$/)?.[1] ?? '').toLowerCase();

export function matchesAccept(file: File, accept?: string) {
  if (!accept) return true;
  const ext = `.${extOf(file.name)}`;
  return accept.split(',').map((a) => a.trim().toLowerCase()).some((a) => {
    if (!a) return false;
    if (a === '*') return true;
    if (a.startsWith('.')) return a === ext;
    if (a.endsWith('/*')) return file.type.startsWith(a.slice(0, -1));
    return file.type === a;
  });
}

export async function loadImage(src: Blob | string): Promise<HTMLImageElement> {
  const url = typeof src === 'string' ? src : URL.createObjectURL(src);
  try {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    await img.decode();
    return img;
  } catch {
    throw new Error('This file could not be read as an image.');
  } finally {
    if (typeof src !== 'string') setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return { canvas, ctx: canvas.getContext('2d')! };
}

export function canvasToBlob(canvas: HTMLCanvasElement, type = 'image/png', quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), type, quality),
  );
}

export const imageFormats = [
  { type: 'image/jpeg', ext: 'jpg', label: 'JPG', lossy: true, alpha: false },
  { type: 'image/png', ext: 'png', label: 'PNG', lossy: false, alpha: true },
  { type: 'image/webp', ext: 'webp', label: 'WebP', lossy: true, alpha: true },
  { type: 'image/avif', ext: 'avif', label: 'AVIF', lossy: true, alpha: true },
] as const;

export type ImageType = (typeof imageFormats)[number]['type'];

export function canEncode(type: string) {
  const { canvas } = makeCanvas(1, 1);
  return canvas.toDataURL(type).startsWith(`data:${type}`);
}

export const fileToDataUrl = (file: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => reject(new Error('Could not read the file.'));
    r.readAsDataURL(file);
  });

export function bytesToHex(bytes: ArrayBuffer | Uint8Array) {
  return Array.from(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes), (b) => b.toString(16).padStart(2, '0')).join('');
}

export function randomInt(max: number) {
  if (max <= 1) return 0;
  const limit = Math.floor(0x100000000 / max) * max;
  const buf = new Uint32Array(1);
  do crypto.getRandomValues(buf);
  while (buf[0] >= limit);
  return buf[0] % max;
}
