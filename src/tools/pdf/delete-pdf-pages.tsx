import { useMemo, useState } from 'react';
import { Actions, Busy, Field, Notice, downloadBlob } from '../../components/ui';
import { parsePageRanges } from '../../lib/pdf';
import { PageImage, PdfBar, PdfError, PdfStart, formatRanges, loadPdfDoc, outName, saveBlob, useJob, usePdfView, useSinglePdf, type SinglePdf } from '../../lib/pdf-pages';

export default function DeletePdfPages() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Deleter pdf={pdf} />;
}

function Deleter({ pdf }: { pdf: SinglePdf }) {
  const { thumbs } = usePdfView(pdf.bytes);
  const [text, setText] = useState('');
  const job = useJob();
  const total = pdf.pages;

  const parsed = useMemo(() => {
    try {
      return { marks: new Set(parsePageRanges(text, total)), error: '' };
    } catch (e) {
      return { marks: new Set<number>(), error: (e as Error).message };
    }
  }, [text, total]);
  const marks = parsed.marks;
  const keep = total - marks.size;

  const toggle = (n: number) => {
    const next = new Set(parsed.error ? [] : marks);
    if (next.has(n)) next.delete(n);
    else next.add(n);
    setText(formatRanges([...next]));
  };

  const save = () =>
    job.run(async () => {
      const doc = await loadPdfDoc(pdf.bytes!);
      [...marks].sort((a, b) => b - a).forEach((n) => doc.removePage(n - 1));
      downloadBlob(await saveBlob(doc), outName(pdf.file, 'trimmed'));
    });

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <Field label="Pages to delete" hint="Click pages to mark them, or type pages and ranges like 2, 4-6, 9-.">
        <input className="input mono" value={text} onChange={(e) => setText(e.target.value)} placeholder="2, 4-6" spellCheck={false} />
      </Field>
      {parsed.error && <Notice tone="error">{parsed.error}</Notice>}
      <div className="pdfp-head">
        <span className="muted small mono">
          {marks.size} marked · {keep} {keep === 1 ? 'page' : 'pages'} left
        </span>
        <button type="button" className="linkish" disabled={!text} onClick={() => setText('')}>
          Clear marks
        </button>
      </div>
      <div className="thumbs">
        {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
          const cut = marks.has(n);
          return (
            <button key={n} type="button" className={`thumb${cut ? ' pdfp-cut' : ''}`} aria-pressed={cut} aria-label={`Page ${n}${cut ? ', marked for deletion' : ''}`} onClick={() => toggle(n)}>
              <PageImage thumbs={thumbs} page={n} />
              <span className="label">
                <span>{n}</span>
                {cut && <b>Delete</b>}
              </span>
            </button>
          );
        })}
      </div>
      {keep === 0 && <Notice tone="error">A PDF needs at least one page. Unmark a page to save.</Notice>}
      <PdfError error={job.error} />
      <Actions>
        <button type="button" className="btn" disabled={!marks.size || keep === 0 || job.busy} onClick={save}>
          {marks.size ? `Delete ${marks.size} ${marks.size === 1 ? 'page' : 'pages'} and save` : 'Delete pages and save'}
        </button>
        {job.busy && <Busy>Saving</Busy>}
      </Actions>
    </div>
  );
}
