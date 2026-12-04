import { useEffect, useMemo, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Actions, Busy, Dropzone, Field, Notice, Progress, Range, Segmented, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName, canvasToBlob } from '../../lib/files';
import { openPdf, parsePageRanges, renderThumb } from '../../lib/pdf';
import { nextFrame, pdfOpenError, releaseCanvas, renderPageAt } from '../../lib/pdf-convert';

type Format = 'png' | 'jpg';

export default function PdfToImages() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(false);
  const [thumbs, setThumbs] = useState<string[]>([]);
  const [dpi, setDpi] = useState(150);
  const [format, setFormat] = useState<Format>('png');
  const [quality, setQuality] = useState(85);
  const [range, setRange] = useState('');
  const [results, setResults] = useState<Map<number, Blob>>(new Map());
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) return;
    let stale = false;
    let opened: PDFDocumentProxy | null = null;
    setLoading(true);
    setError('');
    file
      .arrayBuffer()
      .then((buf) => openPdf(buf))
      .then((d) => {
        opened = d;
        if (stale) d.loadingTask.destroy().catch(() => {});
        else setDoc(d);
      })
      .catch((e) => !stale && setError(pdfOpenError(e)))
      .finally(() => !stale && setLoading(false));
    return () => {
      stale = true;
      opened?.loadingTask.destroy().catch(() => {});
      setDoc(null);
    };
  }, [file]);

  useEffect(() => {
    if (!doc) return;
    let stale = false;
    const urls: string[] = [];
    (async () => {
      for (let n = 1; n <= doc.numPages && !stale; n++) {
        try {
          const canvas = await renderThumb(doc, n, 180);
          const blob = await canvasToBlob(canvas, 'image/jpeg', 0.8);
          releaseCanvas(canvas);
          if (stale) return;
          const url = URL.createObjectURL(blob);
          urls.push(url);
          setThumbs((t) => {
            const next = t.slice();
            next[n - 1] = url;
            return next;
          });
        } catch {
          if (stale) return;
        }
      }
    })();
    return () => {
      stale = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
      setThumbs([]);
    };
  }, [doc]);

  const run = useRef(0);
  useEffect(() => {
    run.current++;
    setResults(new Map());
  }, [doc, dpi, format, quality]);

  const total = doc?.numPages ?? 0;
  const parsed = useMemo(() => {
    if (!total) return { pages: [] as number[], error: '' };
    if (!range.trim()) return { pages: Array.from({ length: total }, (_, i) => i + 1), error: '' };
    try {
      return { pages: [...new Set(parsePageRanges(range, total))], error: '' };
    } catch (e) {
      return { pages: [] as number[], error: (e as Error).message };
    }
  }, [range, total]);

  const base = file ? baseName(file.name) : 'page';
  const ext = format === 'jpg' ? 'jpg' : 'png';
  const nameFor = (n: number) => `${base}-page-${String(n).padStart(String(total).length, '0')}.${ext}`;

  const convert = async () => {
    if (!doc) return;
    setError('');
    setProgress(0);
    const id = ++run.current;
    const next = new Map<number, Blob>();
    try {
      for (let i = 0; i < parsed.pages.length; i++) {
        if (id !== run.current) return;
        const n = parsed.pages[i];
        const { canvas } = await renderPageAt(doc, n, dpi);
        const blob = await canvasToBlob(canvas, format === 'jpg' ? 'image/jpeg' : 'image/png', format === 'jpg' ? quality / 100 : undefined);
        releaseCanvas(canvas);
        if (id !== run.current) return;
        next.set(n, blob);
        setResults(new Map(next));
        setProgress((i + 1) / parsed.pages.length);
        await nextFrame();
      }
    } catch {
      if (id === run.current) setError('A page could not be rendered. Try a lower DPI.');
    } finally {
      setProgress(null);
    }
  };

  const downloadZip = async () => {
    const { zipSync } = await import('fflate');
    const entries: Record<string, [Uint8Array, { level: 0 }]> = {};
    for (const [n, blob] of [...results].sort((a, b) => a[0] - b[0])) entries[nameFor(n)] = [new Uint8Array(await blob.arrayBuffer()), { level: 0 }];
    downloadBlob(new Blob([zipSync(entries) as BlobPart], { type: 'application/zip' }), `${base}-images.zip`);
  };

  const reset = () => {
    setFile(null);
    setRange('');
    setError('');
  };

  if (!file) return <Dropzone accept="application/pdf,.pdf" label="Drop a PDF here, or click to choose" hint="Each page becomes a PNG or JPG" onFiles={(f) => setFile(f[0])} />;

  if (!doc)
    return (
      <div className="stack">
        {loading && <Busy>Opening PDF…</Busy>}
        {error && <Notice tone="error">{error}</Notice>}
        <Actions>
          <button className="btn ghost" onClick={reset}>
            Choose another file
          </button>
        </Actions>
      </div>
    );

  const busy = progress !== null;
  const doneCount = results.size;
  const totalBytes = [...results.values()].reduce((s, b) => s + b.size, 0);
  const inRange = new Set(parsed.pages);

  return (
    <div className="stack">
      <div className="row">
        <Field label="Resolution">
          <Segmented
            label="Resolution"
            value={dpi}
            onChange={setDpi}
            options={[
              { value: 72, label: '72 DPI' },
              { value: 150, label: '150 DPI' },
              { value: 300, label: '300 DPI' },
            ]}
          />
        </Field>
        <Field label="Format">
          <Segmented
            label="Format"
            value={format}
            onChange={setFormat}
            options={[
              { value: 'png', label: 'PNG' },
              { value: 'jpg', label: 'JPG' },
            ]}
          />
        </Field>
        <Field label="Pages" hint={parsed.error || `Leave empty for all ${total} pages. Example: 1-3, 5, 8-`}>
          <input className="input" value={range} placeholder={`1-${total}`} onChange={(e) => setRange(e.target.value)} />
        </Field>
      </div>
      {format === 'jpg' && <Range label="JPG quality" value={quality} min={40} max={100} suffix="%" onChange={setQuality} />}

      {busy && <Progress value={progress} label={`Rendering page ${doneCount + 1} of ${parsed.pages.length}`} />}
      {error && <Notice tone="error">{error}</Notice>}

      {doneCount > 0 && !busy && (
        <Stats>
          <Stat label="Images" value={doneCount} />
          <Stat label="Total size" value={formatBytes(totalBytes)} />
        </Stats>
      )}

      <Actions>
        <button className="btn" disabled={busy || !parsed.pages.length} onClick={convert}>
          {doneCount ? 'Convert again' : `Convert ${parsed.pages.length} page${parsed.pages.length === 1 ? '' : 's'}`}
        </button>
        {doneCount > 1 && (
          <button className="btn ghost" disabled={busy} onClick={downloadZip}>
            Download all as ZIP
          </button>
        )}
        {doneCount === 1 && (
          <button className="btn ghost" onClick={() => { const [n, b] = [...results][0]; downloadBlob(b, nameFor(n)); }}>
            Download image
          </button>
        )}
        <button className="btn ghost" disabled={busy} onClick={reset}>
          Choose another file
        </button>
      </Actions>

      <div className="thumbs">
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
          const blob = results.get(n);
          return (
            <div key={n} className={`thumb${inRange.has(n) ? '' : ' off'}`}>
              <div className="page">{thumbs[n - 1] ? <img src={thumbs[n - 1]} alt={`Page ${n}`} /> : <span className="small muted">…</span>}</div>
              <div className="label">
                <span>Page {n}</span>
                {blob && <span>{formatBytes(blob.size)}</span>}
              </div>
              {blob && (
                <button className="btn ghost sm" onClick={() => downloadBlob(blob, nameFor(n))}>
                  Save {ext.toUpperCase()}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
