import { useEffect, useRef, useState } from 'react';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import { Actions, Busy, Dropzone, Field, Notice, Progress, Range, Segmented, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName, canvasToBlob } from '../../lib/files';
import { openPdf, pdfBlob } from '../../lib/pdf';
import { nextFrame, pdfOpenError, releaseCanvas, renderPageAt } from '../../lib/pdf-convert';

type Preset = 'light' | 'medium' | 'strong' | 'custom';

const presets: Record<Exclude<Preset, 'custom'>, { dpi: number; quality: number }> = {
  light: { dpi: 150, quality: 80 },
  medium: { dpi: 110, quality: 65 },
  strong: { dpi: 80, quality: 50 },
};

export default function CompressPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [loading, setLoading] = useState(false);
  const [preset, setPreset] = useState<Preset>('medium');
  const [customDpi, setCustomDpi] = useState(110);
  const [customQuality, setCustomQuality] = useState(65);
  const [progress, setProgress] = useState<number | null>(null);
  const [out, setOut] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const run = useRef(0);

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

  const { dpi, quality } = preset === 'custom' ? { dpi: customDpi, quality: customQuality } : presets[preset];

  useEffect(() => {
    run.current++;
    setOut(null);
    setProgress(null);
  }, [doc, dpi, quality]);

  const compress = async () => {
    if (!doc) return;
    const id = ++run.current;
    setError('');
    setProgress(0);
    try {
      const { PDFDocument } = await import('pdf-lib');
      const pdf = await PDFDocument.create();
      for (let n = 1; n <= doc.numPages; n++) {
        if (id !== run.current) return;
        const { canvas, width, height } = await renderPageAt(doc, n, dpi);
        const blob = await canvasToBlob(canvas, 'image/jpeg', quality / 100);
        releaseCanvas(canvas);
        const image = await pdf.embedJpg(new Uint8Array(await blob.arrayBuffer()));
        const page = pdf.addPage([width, height]);
        page.drawImage(image, { x: 0, y: 0, width, height });
        setProgress(n / doc.numPages);
        await nextFrame();
      }
      if (id !== run.current) return;
      pdf.setProducer('everything-kit');
      setOut(pdfBlob(await pdf.save()));
    } catch {
      if (id === run.current) setError('A page could not be rendered. Try a lower resolution.');
    } finally {
      if (id === run.current) setProgress(null);
    }
  };

  const reset = () => {
    setFile(null);
    setError('');
  };

  if (!file) return <Dropzone accept="application/pdf,.pdf" label="Drop a PDF here, or click to choose" hint="Works best on scanned or image-heavy PDFs" onFiles={(f) => setFile(f[0])} />;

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
  const base = baseName(file.name);
  const bigger = out ? out.size >= file.size : false;
  const saved = out ? Math.round((1 - out.size / file.size) * 100) : 0;

  return (
    <div className="stack">
      <Notice>Every page is turned into a JPEG picture. Text in the result can no longer be selected, searched or copied, and links stop working.</Notice>
      <Field label="Compression">
        <Segmented
          label="Compression"
          value={preset}
          onChange={setPreset}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'medium', label: 'Medium' },
            { value: 'strong', label: 'Strong' },
            { value: 'custom', label: 'Custom' },
          ]}
        />
      </Field>
      {preset === 'custom' ? (
        <div className="cols">
          <Range label="Resolution" value={customDpi} min={50} max={300} step={10} suffix=" DPI" onChange={setCustomDpi} />
          <Range label="JPEG quality" value={customQuality} min={20} max={95} suffix="%" onChange={setCustomQuality} />
        </div>
      ) : (
        <p className="small muted">
          {dpi} DPI, JPEG quality {quality}%. {preset === 'light' ? 'Sharpest, smallest saving.' : preset === 'strong' ? 'Smallest file, text may look soft.' : 'A balance of size and sharpness.'}
        </p>
      )}

      {busy && <Progress value={progress} label={`Page ${Math.min(doc.numPages, Math.floor(progress * doc.numPages) + 1)} of ${doc.numPages}`} />}
      {error && <Notice tone="error">{error}</Notice>}

      <Stats>
        <Stat label="Pages" value={doc.numPages} />
        <Stat label="Original" value={formatBytes(file.size)} />
        <Stat label="Compressed" value={out ? formatBytes(out.size) : '…'} />
        <Stat label="Saved" value={out ? (bigger ? '0%' : `${saved}%`) : '…'} />
      </Stats>

      {out && bigger && <Notice tone="error">The compressed file is not smaller than the original. This PDF is already compact. Keep the original, or try a stronger setting.</Notice>}

      <Actions>
        {out ? (
          <>
            <button className={bigger ? 'btn ghost' : 'btn'} onClick={() => downloadBlob(out, `${base}-compressed.pdf`)}>
              Download compressed PDF
            </button>
            {bigger && (
              <button className="btn" onClick={() => downloadBlob(file, file.name)}>
                Download original
              </button>
            )}
          </>
        ) : (
          <button className="btn" disabled={busy} onClick={compress}>
            Compress PDF
          </button>
        )}
        <button className="btn ghost" disabled={busy} onClick={reset}>
          Choose another file
        </button>
      </Actions>
    </div>
  );
}
