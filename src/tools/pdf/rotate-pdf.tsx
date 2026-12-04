import { useMemo, useState } from 'react';
import { degrees, type PDFDocument } from 'pdf-lib';
import { Actions, Busy, downloadBlob } from '../../components/ui';
import { PageImage, PdfBar, PdfError, PdfStart, loadPdfDoc, outName, pageRotation, saveBlob, useJob, usePdfView, useSinglePdf, type SinglePdf } from '../../lib/pdf-pages';

const norm = (a: number) => ((a % 360) + 360) % 360;

export default function RotatePdf() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Rotator pdf={pdf} src={pdf.doc} />;
}

function Rotator({ pdf, src }: { pdf: SinglePdf; src: PDFDocument }) {
  const { thumbs } = usePdfView(pdf.bytes);
  const base = useMemo(() => src.getPages().map(pageRotation), [src]);
  const [turns, setTurns] = useState<number[]>(() => base.map(() => 0));
  const job = useJob();

  const turn = (i: number, d: number) => setTurns((t) => t.map((v, k) => (k === i ? norm(v + d) : v)));
  const turnAll = (d: number) => setTurns((t) => t.map((v) => norm(v + d)));
  const changed = turns.filter((t) => t !== 0).length;

  const save = () =>
    job.run(async () => {
      const doc = await loadPdfDoc(pdf.bytes!);
      doc.getPages().forEach((p, i) => {
        if (turns[i]) p.setRotation(degrees(norm(pageRotation(p) + turns[i])));
      });
      downloadBlob(await saveBlob(doc), outName(pdf.file, 'rotated'));
    });

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <div className="pdfp-head">
        <Actions>
          <button type="button" className="btn ghost sm" onClick={() => turnAll(-90)}>
            Rotate all left
          </button>
          <button type="button" className="btn ghost sm" onClick={() => turnAll(90)}>
            Rotate all right
          </button>
          <button type="button" className="btn ghost sm" disabled={!changed} onClick={() => setTurns(base.map(() => 0))}>
            Reset
          </button>
        </Actions>
        <span className="muted small mono">
          {changed} of {base.length} {base.length === 1 ? 'page' : 'pages'} changed
        </span>
      </div>
      <div className="thumbs">
        {base.map((rot, i) => (
          <div key={i} className={`thumb pdfp-static${turns[i] ? ' on' : ''}`}>
            <PageImage thumbs={thumbs} page={i + 1} turn={turns[i]} />
            <span className="label">
              <span>{i + 1}</span>
              <span>{norm(rot + turns[i])}°</span>
            </span>
            <span className="ops">
              <button type="button" onClick={() => turn(i, -90)} aria-label={`Rotate page ${i + 1} left`} title="Rotate left">
                ↺
              </button>
              <button type="button" onClick={() => turn(i, 90)} aria-label={`Rotate page ${i + 1} right`} title="Rotate right">
                ↻
              </button>
            </span>
          </div>
        ))}
      </div>
      <PdfError error={job.error} />
      <Actions>
        <button type="button" className="btn" disabled={!changed || job.busy} onClick={save}>
          Save rotated PDF
        </button>
        {job.busy && <Busy>Saving</Busy>}
      </Actions>
    </div>
  );
}
