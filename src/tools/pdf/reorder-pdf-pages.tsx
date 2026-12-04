import { useState } from 'react';
import { Actions, Busy, downloadBlob } from '../../components/ui';
import { PageImage, PdfBar, PdfError, PdfStart, loadPdfDoc, outName, pinInherited, saveBlob, useJob, usePdfView, useSinglePdf, type SinglePdf } from '../../lib/pdf-pages';

const shift = (list: number[], from: number, to: number) => {
  const next = list.slice();
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

export default function ReorderPdfPages() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Reorder pdf={pdf} />;
}

function Reorder({ pdf }: { pdf: SinglePdf }) {
  const { thumbs } = usePdfView(pdf.bytes);
  const start = () => Array.from({ length: pdf.pages }, (_, i) => i + 1);
  const [order, setOrder] = useState<number[]>(start);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const job = useJob();
  const changed = order.some((n, i) => n !== i + 1);

  const move = (from: number, to: number) => {
    if (to < 0 || to >= order.length || from === to) return;
    setOrder((o) => shift(o, from, to));
  };

  const save = () =>
    job.run(async () => {
      const doc = await loadPdfDoc(pdf.bytes!);
      pinInherited(doc);
      const pages = doc.getPages();
      for (let i = pages.length - 1; i >= 0; i--) doc.removePage(i);
      order.forEach((n) => doc.addPage(pages[n - 1]));
      downloadBlob(await saveBlob(doc), outName(pdf.file, 'reordered'));
    });

  const end = () => {
    setDrag(null);
    setOver(null);
  };

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <div className="pdfp-head">
        <Actions>
          <button type="button" className="btn ghost sm" onClick={() => setOrder((o) => o.slice().reverse())}>
            Reverse order
          </button>
          <button type="button" className="btn ghost sm" disabled={!changed} onClick={() => setOrder(start())}>
            Reset
          </button>
        </Actions>
        <span className="muted small">Drag pages, or use the arrows under each page.</span>
      </div>
      <ol className="thumbs pdfp-list">
        {order.map((n, i) => (
          <li
            key={n}
            className={`thumb pdfp-grab${drag === i ? ' pdfp-dragging' : ''}${over === i && drag !== null && drag !== i ? ' pdfp-target' : ''}`}
            draggable
            onDragStart={(e) => {
              setDrag(i);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(n));
            }}
            onDragOver={(e) => {
              if (drag === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              if (over !== i) setOver(i);
            }}
            onDrop={(e) => {
              e.preventDefault();
              if (drag !== null) move(drag, i);
              end();
            }}
            onDragEnd={end}
          >
            <PageImage thumbs={thumbs} page={n} label={`Page ${n}`} />
            <span className="label">
              <span>{i + 1}</span>
              {n !== i + 1 && <span className="muted">was {n}</span>}
            </span>
            <span className="ops">
              <button type="button" onClick={() => move(i, i - 1)} disabled={i === 0} aria-label={`Move page ${n} earlier`} title="Move earlier">
                ←
              </button>
              <button type="button" onClick={() => move(i, i + 1)} disabled={i === order.length - 1} aria-label={`Move page ${n} later`} title="Move later">
                →
              </button>
            </span>
          </li>
        ))}
      </ol>
      <PdfError error={job.error} />
      <Actions>
        <button type="button" className="btn" disabled={!changed || job.busy} onClick={save}>
          Save reordered PDF
        </button>
        {job.busy && <Busy>Saving</Busy>}
      </Actions>
    </div>
  );
}
