import { Canceled, pause, type Ctl, type Session } from './media-video';

type Drawable = HTMLCanvasElement | OffscreenCanvas;

function toBlob(canvas: Drawable, type: string, quality?: number): Promise<Blob> {
  if (!(canvas instanceof HTMLCanvasElement)) return canvas.convertToBlob({ type, quality });
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), type, quality));
}

export async function filmstrip(s: Session, duration: number, count: number, height: number, stale: () => boolean) {
  const sink = new s.m.CanvasSink(s.video, { height, poolSize: 2 });
  const times = Array.from({ length: count }, (_, i) => ((i + 0.5) * duration) / count);
  const out: string[] = [];
  for await (const wc of sink.canvasesAtTimestamps(times)) {
    if (stale()) break;
    if (!wc) {
      out.push(out[out.length - 1] ?? '');
      continue;
    }
    out.push(wc.canvas instanceof HTMLCanvasElement ? wc.canvas.toDataURL('image/jpeg', 0.7) : URL.createObjectURL(await wc.canvas.convertToBlob({ type: 'image/jpeg', quality: 0.7 })));
  }
  return out;
}

export type Frame = { time: number; blob: Blob; width: number; height: number };

export async function grabFrames(s: Session, times: number[], type: string, quality: number, ctl: Ctl, onFrame: (f: Frame) => void) {
  const sink = new s.m.CanvasSink(s.video, { poolSize: 1 });
  let i = 0;
  for await (const wc of sink.canvasesAtTimestamps(times)) {
    if (ctl.signal.aborted) throw new Canceled();
    i++;
    ctl.progress(i / times.length);
    if (!wc) continue;
    const blob = await toBlob(wc.canvas, type, quality);
    onFrame({ time: wc.timestamp, blob, width: wc.canvas.width, height: wc.canvas.height });
    await pause();
  }
}

export type GifOptions = { start: number; end: number; fps: number; width: number; height: number };

export async function makeGif(s: Session, o: GifOptions, ctl: Ctl) {
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const sink = new s.m.CanvasSink(s.video, { width: o.width, height: o.height, fit: 'fill', poolSize: 2 });
  const count = Math.max(1, Math.round((o.end - o.start) * o.fps));
  const times = Array.from({ length: count }, (_, i) => o.start + i / o.fps);
  const scratch = document.createElement('canvas');
  scratch.width = o.width;
  scratch.height = o.height;
  const ctx = scratch.getContext('2d', { willReadFrequently: true })!;
  const gif = GIFEncoder();
  let i = 0;
  let written = 0;
  let pending = 0;
  let have = false;
  const cs = (k: number) => Math.round((k / o.fps) * 100);
  for await (const wc of sink.canvasesAtTimestamps(times)) {
    if (ctl.signal.aborted) throw new Canceled();
    const delay = (cs(i + 1) - cs(i)) * 10;
    i++;
    ctl.progress(i / count);
    if (!wc && !have) {
      pending += delay;
      continue;
    }
    if (wc) {
      ctx.drawImage(wc.canvas, 0, 0, o.width, o.height);
      have = true;
    }
    const { data } = ctx.getImageData(0, 0, o.width, o.height);
    const palette = quantize(data, 256);
    gif.writeFrame(applyPalette(data, palette), o.width, o.height, { palette, delay: delay + pending, repeat: 0 });
    pending = 0;
    written++;
    await pause();
  }
  if (!written) throw new Error('No frames could be read from that part of the video.');
  gif.finish();
  scratch.width = 0;
  return { blob: new Blob([gif.bytes() as BlobPart], { type: 'image/gif' }), frames: written };
}
