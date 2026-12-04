import { useMemo, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { zipSync } from 'fflate';
import { Actions, Field, Notice, Progress, Segmented, downloadBlob } from '../../components/ui';
import { baseName } from '../../lib/files';
import { parsePageRanges, pdfBlob } from '../../lib/pdf';
import { PageImage, PdfBar, PdfError, PdfStart, formatRanges, tick, useJob, usePdfView, useSinglePdf, type SinglePdf } from '../../lib/pdf-pages';

type Mode = 'ranges' | 'each' | 'chunks' | 'extract';
type Part = { pages: number[]; name: string };

const span = (pages: number[]) => (pages.length === 1 ? `page ${pages[0]}` : `pages ${pages[0]}-${pages[pages.length - 1]}`);

function tryParse(text: string, total: number): { pages: number[]; error: string } {
  try {
    return { pages: parsePageRanges(text, total), error: '' };
  } catch (e) {
    return { pages: [], error: (e as Error).message };
  }
}

export default function SplitPdf() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Splitter pdf={pdf} src={pdf.doc} />;
}

function Splitter({ pdf, src }: { pdf: SinglePdf; src: PDFDocument }) {
  const { thumbs } = usePdfView(pdf.bytes);
  const [mode, setMode] = useState<Mode>('ranges');
  const [ranges, setRanges] = useState<string | null>(null);
  const [size, setSize] = useState(2);
  const [pick, setPick] = useState('');
  const [progress, setProgress] = useState(0);
  const job = useJob();
  const total = pdf.pages;
  const base = baseName(pdf.file?.name ?? 'document');

  const rangeText = ranges ?? (total > 1 ? `1-${Math.ceil(total / 2)}, ${Math.ceil(total / 2) + 1}-${total}` : '1');
  const picked = useMemo(() => tryParse(pick, total), [pick, total]);
  const pickedSet = useMemo(() => new Set(picked.pages), [picked]);

  const plan = useMemo((): { parts: Part[]; error: string } => {
    if (!total) return { parts: [], error: '' };
    const named = (pages: number[]) => `${base}-${pages.length === 1 ? `page-${pages[0]}` : `pages-${pages[0]}-${pages[pages.length - 1]}`}.pdf`;
    if (mode === 'each') return { parts: Array.from({ length: total }, (_, i) => ({ pages: [i + 1], name: named([i + 1]) })), error: '' };
    if (mode === 'chunks') {
      const n = Math.max(1, Math.floor(size) || 1);
      const parts: Part[] = [];
      for (let a = 1; a <= total; a += n) {
        const pages = Array.from({ length: Math.min(n, total - a + 1) }, (_, k) => a + k);
        parts.push({ pages, name: named(pages) });
      }
      return { parts, error: '' };
    }
    if (mode === 'extract') {
      if (picked.error) return { parts: [], error: picked.error };
      if (!picked.pages.length) return { parts: [], error: '' };
      return { parts: [{ pages: [...pickedSet].sort((a, b) => a - b), name: `${base}-extract.pdf` }], error: '' };
    }
    const parts: Part[] = [];
    const used = new Map<string, number>();
    for (const chunk of rangeText.split(',').map((s) => s.trim()).filter(Boolean)) {
      const r = tryParse(chunk, total);
      if (r.error) return { parts: [], error: r.error };
      let name = named(r.pages);
      const seen = used.get(name) ?? 0;
      used.set(name, seen + 1);
      if (seen) name = name.replace(/\.pdf$/, `-${seen + 1}.pdf`);
      parts.push({ pages: r.pages, name });
    }
    return { parts, error: '' };
  }, [mode, rangeText, size, picked, pickedSet, total, base]);

  const build = async (pages: number[]) => {
    const out = await PDFDocument.create({ updateMetadata: false });
    const copied = await out.copyPages(src, pages.map((p) => p - 1));
    copied.forEach((p) => out.addPage(p));
    return out.save();
  };

  const one = (part: Part) =>
    job.run(async () => {
      downloadBlob(pdfBlob(await build(part.pages)), part.name);
    });

  const all = () =>
    job.run(async () => {
      setProgress(0);
      const files: Record<string, [Uint8Array, { level: 0 }]> = {};
      for (let i = 0; i < plan.parts.length; i++) {
        files[plan.parts[i].name] = [await build(plan.parts[i].pages), { level: 0 }];
        setProgress((i + 1) / (plan.parts.length + 1));
        await tick();
      }
      const zip = zipSync(files);
      setProgress(1);
      downloadBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), `${base}-split.zip`);
    });

  const toggle = (n: number) => {
    const next = new Set(picked.error ? [] : picked.pages);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    setPick(formatRanges([...next]));
  };

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <Segmented
        label="Split mode"
        value={mode}
        onChange={(m) => {
          setMode(m);
          job.clear();
        }}
        options={[
          { value: 'ranges', label: 'By ranges' },
          { value: 'each', label: 'Every page' },
          { value: 'chunks', label: 'Every N pages' },
          { value: 'extract', label: 'Extract pages' },
        ]}
      />
      {mode === 'ranges' && (
        <Field label="Ranges" hint={`Each range becomes one file. Pages 1 to ${total}. "8-" means page 8 to the end.`}>
          <input className="input mono" value={rangeText} onChange={(e) => setRanges(e.target.value)} spellCheck={false} />
        </Field>
      )}
      {mode === 'chunks' && (
        <div className="row">
          <Field label="Pages per file">
            <input className="input" type="number" min={1} max={total} value={size} onChange={(e) => setSize(Math.max(1, +e.target.value || 1))} />
          </Field>
        </div>
      )}
      {mode === 'extract' && (
        <>
          <Field label="Pages to extract" hint="Click pages below, or type pages and ranges like 1-3, 5, 8-.">
            <input className="input mono" value={pick} onChange={(e) => setPick(e.target.value)} placeholder="1-3, 5" spellCheck={false} />
          </Field>
          <div className="thumbs">
            {Array.from({ length: total }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className={`thumb${pickedSet.has(n) ? ' on' : ''}`} aria-pressed={pickedSet.has(n)} onClick={() => toggle(n)}>
                <PageImage thumbs={thumbs} page={n} />
                <span className="label">
                  <span>{n}</span>
                  {pickedSet.has(n) && <span className="accent">Selected</span>}
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {plan.error && <Notice tone="error">{plan.error}</Notice>}
      {plan.parts.length > 0 && (
        <div className="stack tight">
          <div className="pdfp-head">
            <span className="muted small mono">
              {plan.parts.length} {plan.parts.length === 1 ? 'file' : 'files'}
            </span>
          </div>
          <ol className="filelist pdfp-outs">
            {plan.parts.map((p, i) => (
              <li key={p.name}>
                <span className="idx">{String(i + 1).padStart(2, '0')}</span>
                <span className="name">{p.name}</span>
                <span className="size">{mode === 'extract' ? `${p.pages.length} ${p.pages.length === 1 ? 'page' : 'pages'}` : span(p.pages)}</span>
                <button type="button" className="btn ghost sm" disabled={job.busy} onClick={() => one(p)}>
                  Download
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}
      {job.busy && plan.parts.length > 1 && <Progress value={progress} label="Splitting" />}
      <PdfError error={job.error} />
      <Actions>
        {plan.parts.length > 1 ? (
          <button type="button" className="btn" disabled={job.busy || !!plan.error} onClick={all}>
            Download all as ZIP
          </button>
        ) : (
          <button type="button" className="btn" disabled={job.busy || !plan.parts.length} onClick={() => plan.parts[0] && one(plan.parts[0])}>
            Download
          </button>
        )}
      </Actions>
    </div>
  );
}
