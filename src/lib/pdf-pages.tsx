import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { EncryptedPDFError, PDFDocument, PDFName, type PDFPage } from 'pdf-lib';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Busy, Dropzone, formatBytes } from '../components/ui';
import { baseName } from './files';
import { openPdf, pdfBlob, renderPage, renderThumb } from './pdf';
import '../styles/pdf-pages.css';

export const PDF_ACCEPT = 'application/pdf,.pdf';

export function closePdf(doc: PDFDocumentProxy) {
  doc.loadingTask.destroy().catch(() => {});
}

export class PdfProblem extends Error {
  kind: 'locked' | 'broken' | 'empty';
  constructor(kind: 'locked' | 'broken' | 'empty') {
    super(kind);
    this.kind = kind;
  }
}

export async function loadPdfDoc(bytes: Uint8Array | ArrayBuffer) {
  let doc: PDFDocument;
  try {
    doc = await PDFDocument.load(bytes, { updateMetadata: false });
  } catch (e) {
    if (e instanceof EncryptedPDFError || /encrypt/i.test(String((e as Error)?.message))) throw new PdfProblem('locked');
    throw new PdfProblem('broken');
  }
  if (doc.getPageCount() === 0) throw new PdfProblem('empty');
  return doc;
}

export async function readPdfFile(file: File) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const doc = await loadPdfDoc(bytes);
  return { bytes, doc };
}

export function problemText(e: unknown) {
  if (e instanceof PdfProblem) {
    if (e.kind === 'locked') return 'This PDF is password-protected. Unlock it first.';
    if (e.kind === 'empty') return 'This PDF has no pages.';
    return 'This file could not be read as a PDF.';
  }
  const msg = String((e as Error)?.message ?? '');
  if (/cannot encode/i.test(msg)) return 'The built-in font cannot draw some of these characters. Use Latin letters, digits and common punctuation.';
  return 'Something went wrong while working on this PDF.';
}

export function PdfError({ error }: { error: unknown }) {
  if (!error) return null;
  const locked = error instanceof PdfProblem && error.kind === 'locked';
  return (
    <p className="notice error">
      {problemText(error)}
      {locked && (
        <>
          {' '}
          <Link className="pdfp-link" to="/tools/unlock-pdf">Open Unlock PDF</Link>
        </>
      )}
    </p>
  );
}

export function useSinglePdf() {
  const [file, setFile] = useState<File | null>(null);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [doc, setDoc] = useState<PDFDocument | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const token = useRef(0);

  const open = useCallback(async (f: File) => {
    const t = ++token.current;
    setBusy(true);
    setError(null);
    try {
      const r = await readPdfFile(f);
      if (t !== token.current) return;
      setFile(f);
      setBytes(r.bytes);
      setDoc(r.doc);
    } catch (e) {
      if (t === token.current) setError(e);
    } finally {
      if (t === token.current) setBusy(false);
    }
  }, []);

  const reset = useCallback(() => {
    token.current++;
    setFile(null);
    setBytes(null);
    setDoc(null);
    setBusy(false);
    setError(null);
  }, []);

  return { file, bytes, doc, pages: doc?.getPageCount() ?? 0, busy, error, open, reset };
}

export type SinglePdf = ReturnType<typeof useSinglePdf>;

export function PdfStart({ pdf, hint = 'One PDF file' }: { pdf: SinglePdf; hint?: string }) {
  return (
    <div className="stack">
      {pdf.busy ? <Busy>Reading the PDF</Busy> : <Dropzone accept={PDF_ACCEPT} label="Drop a PDF here, or click to choose" hint={hint} onFiles={(f) => pdf.open(f[0])} />}
      <PdfError error={pdf.error} />
    </div>
  );
}

export function PdfBar({ pdf, children }: { pdf: SinglePdf; children?: ReactNode }) {
  if (!pdf.file) return null;
  return (
    <div className="pdfp-bar">
      <div className="pdfp-file">
        <b>{pdf.file.name}</b>
        <span className="muted small mono">
          {pdf.pages} {pdf.pages === 1 ? 'page' : 'pages'} · {formatBytes(pdf.file.size)}
        </span>
      </div>
      <div className="actions">
        {children}
        <button type="button" className="btn ghost sm" onClick={pdf.reset}>
          Choose another file
        </button>
      </div>
    </div>
  );
}

export function useJob() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const run = useCallback(async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(e);
    } finally {
      setBusy(false);
    }
  }, []);
  return { busy, error, run, clear: () => setError(null) };
}

export const outName = (file: File | null, suffix: string) => `${baseName(file?.name ?? 'document')}-${suffix}.pdf`;

export async function saveBlob(doc: PDFDocument) {
  return pdfBlob(await doc.save());
}

export const tick = () => new Promise<void>((r) => setTimeout(r, 0));

export function formatRanges(pages: number[]) {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < sorted.length; i++) {
    const start = sorted[i];
    while (i + 1 < sorted.length && sorted[i + 1] === sorted[i] + 1) i++;
    const end = sorted[i];
    parts.push(start === end ? `${start}` : end === start + 1 ? `${start}, ${end}` : `${start}-${end}`);
  }
  return parts.join(', ');
}

export function pageRotation(page: PDFPage) {
  const a = page.getRotation().angle;
  return (((Math.round(a / 90) * 90) % 360) + 360) % 360;
}

export function pageFrame(page: PDFPage) {
  const box = page.getCropBox();
  const rot = pageRotation(page);
  const quarter = rot === 90 || rot === 270;
  const vw = quarter ? box.height : box.width;
  const vh = quarter ? box.width : box.height;
  const toPage = (dx: number, dy: number) => {
    let x = dx;
    let y = dy;
    if (rot === 90) {
      x = box.width - dy;
      y = dx;
    } else if (rot === 180) {
      x = box.width - dx;
      y = box.height - dy;
    } else if (rot === 270) {
      x = dy;
      y = box.height - dx;
    }
    return { x: x + box.x, y: y + box.y };
  };
  return { vw, vh, rot, toPage };
}

const INHERITED = ['Resources', 'MediaBox', 'CropBox', 'Rotate'];

export function pinInherited(doc: PDFDocument) {
  for (const page of doc.getPages()) {
    for (const key of INHERITED) {
      const name = PDFName.of(key);
      if (page.node.get(name)) continue;
      const v = page.node.getInheritableAttribute(name);
      if (v) page.node.set(name, v);
    }
  }
}

class ThumbStore {
  private urls = new Map<number, string>();
  private pending = new Map<number, Promise<string>>();
  private waiting: (() => void)[] = [];
  private active = 0;
  private dead = false;
  private doc: PDFDocumentProxy;
  private width: number;

  constructor(doc: PDFDocumentProxy, width: number) {
    this.doc = doc;
    this.width = width;
  }

  get(n: number) {
    return this.urls.get(n);
  }

  load(n: number) {
    const known = this.urls.get(n);
    if (known) return Promise.resolve(known);
    let p = this.pending.get(n);
    if (!p) {
      p = this.render(n);
      this.pending.set(n, p);
      p.catch(() => this.pending.delete(n));
    }
    return p;
  }

  private async render(n: number) {
    if (this.active >= 2) await new Promise<void>((r) => this.waiting.push(r));
    this.active++;
    try {
      if (this.dead) throw new Error('gone');
      const canvas = await renderThumb(this.doc, n, this.width);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', 0.85));
      canvas.width = canvas.height = 0;
      if (!blob || this.dead) throw new Error('gone');
      const url = URL.createObjectURL(blob);
      this.urls.set(n, url);
      return url;
    } finally {
      this.active--;
      this.waiting.shift()?.();
    }
  }

  dispose() {
    this.dead = true;
    this.urls.forEach((u) => URL.revokeObjectURL(u));
    this.urls.clear();
    this.waiting.splice(0).forEach((r) => r());
  }
}

export type Thumbs = ThumbStore;

export function usePdfView(bytes: Uint8Array | null, width = 220) {
  const [view, setView] = useState<{ doc: PDFDocumentProxy; store: ThumbStore } | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setView(null);
    setFailed(false);
    if (!bytes) return;
    let gone = false;
    let doc: PDFDocumentProxy | null = null;
    let store: ThumbStore | null = null;
    openPdf(bytes)
      .then((d) => {
        if (gone) {
          closePdf(d);
          return;
        }
        doc = d;
        store = new ThumbStore(d, width);
        setView({ doc: d, store });
      })
      .catch(() => !gone && setFailed(true));
    return () => {
      gone = true;
      store?.dispose();
      if (doc) closePdf(doc);
    };
  }, [bytes, width]);

  return { doc: view?.doc ?? null, thumbs: view?.store ?? null, failed };
}

export function PageImage({ thumbs, page, turn = 0, label }: { thumbs: ThumbStore | null; page: number; turn?: number; label?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const [url, setUrl] = useState(() => thumbs?.get(page) ?? '');

  useEffect(() => {
    setUrl(thumbs?.get(page) ?? '');
    if (!thumbs || thumbs.get(page)) return;
    const el = box.current;
    if (!el) return;
    let gone = false;
    const io = new IntersectionObserver(
      (entries) => {
        if (!entries.some((e) => e.isIntersecting)) return;
        io.disconnect();
        thumbs
          .load(page)
          .then((u) => !gone && setUrl(u))
          .catch(() => {});
      },
      { rootMargin: '400px 0px' },
    );
    io.observe(el);
    return () => {
      gone = true;
      io.disconnect();
    };
  }, [thumbs, page]);

  const q = ((turn % 360) + 360) % 360;
  return (
    <div className="page pdfp-page" ref={box}>
      {url ? (
        <img src={url} alt={label ?? `Page ${page}`} draggable={false} className={q === 90 || q === 270 ? 'q' : undefined} style={q ? { rotate: `${q}deg` } : undefined} />
      ) : (
        <span className="pdfp-wait mono">{page}</span>
      )}
    </div>
  );
}

export function useDebounced<T>(value: T, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function useStampPreview(
  src: PDFDocument | null,
  index: number,
  apply: ((doc: PDFDocument, page: PDFPage, index: number) => Promise<void>) | null,
  key: string,
) {
  const [url, setUrl] = useState('');
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const applyRef = useRef(apply);
  applyRef.current = apply;
  const current = useRef('');
  const settled = useDebounced(`${index}|${key}`, 300);

  useEffect(
    () => () => {
      if (current.current) URL.revokeObjectURL(current.current);
    },
    [],
  );

  useEffect(() => {
    if (!src || index < 0) {
      setUrl('');
      setBusy(false);
      return;
    }
    let gone = false;
    setBusy(true);
    (async () => {
      const one = await PDFDocument.create({ updateMetadata: false });
      const [page] = await one.copyPages(src, [index]);
      one.addPage(page);
      if (applyRef.current) await applyRef.current(one, page, index);
      const bytes = await one.save();
      if (gone) return;
      const view = await openPdf(bytes);
      try {
        const first = await view.getPage(1);
        const base = first.getViewport({ scale: 1 });
        const scale = Math.min(2, 900 / Math.max(base.width, base.height));
        const canvas = await renderPage(view, 1, scale);
        const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'));
        if (!blob || gone) return;
        const made = URL.createObjectURL(blob);
        if (current.current) URL.revokeObjectURL(current.current);
        current.current = made;
        setUrl(made);
        setError(null);
      } finally {
        closePdf(view);
      }
    })()
      .catch((e) => !gone && setError(e))
      .finally(() => !gone && setBusy(false));
    return () => {
      gone = true;
    };
  }, [src, settled]);

  return { url, error, busy };
}
