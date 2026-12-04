import type { PDFDocumentProxy } from 'pdfjs-dist';

let pdfjs: Promise<typeof import('pdfjs-dist')> | null = null;

export function getPdfJs() {
  pdfjs ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default;
    return lib;
  });
  return pdfjs;
}

export async function openPdf(data: ArrayBuffer | Uint8Array, password?: string): Promise<PDFDocumentProxy> {
  const lib = await getPdfJs();
  const bytes = data instanceof Uint8Array ? data.slice() : new Uint8Array(data.slice(0));
  return lib.getDocument({ data: bytes, password }).promise;
}

export async function renderPage(doc: PDFDocumentProxy, pageNumber: number, scale = 1, background = '#ffffff') {
  const page = await doc.getPage(pageNumber);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvas, canvasContext: ctx, viewport }).promise;
  page.cleanup();
  return canvas;
}

export async function renderThumb(doc: PDFDocumentProxy, pageNumber: number, width = 160) {
  const page = await doc.getPage(pageNumber);
  const base = page.getViewport({ scale: 1 });
  return renderPage(doc, pageNumber, width / base.width);
}

export function parsePageRanges(input: string, total: number): number[] {
  const out: number[] = [];
  for (const part of input.split(',').map((s) => s.trim()).filter(Boolean)) {
    const m = part.match(/^(\d+)?\s*-\s*(\d+)?$/);
    if (m) {
      const a = m[1] ? +m[1] : 1;
      const b = m[2] ? +m[2] : total;
      if (a < 1 || b > total || a > b) throw new Error(`"${part}" is outside 1 to ${total}.`);
      for (let i = a; i <= b; i++) out.push(i);
    } else if (/^\d+$/.test(part)) {
      const n = +part;
      if (n < 1 || n > total) throw new Error(`Page ${n} is outside 1 to ${total}.`);
      out.push(n);
    } else {
      throw new Error(`"${part}" is not a page or range. Use forms like 1-3, 5, 8-.`);
    }
  }
  return out;
}

export const pdfBlob = (bytes: Uint8Array) => new Blob([bytes as BlobPart], { type: 'application/pdf' });
