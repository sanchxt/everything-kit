import { useMemo, useState } from 'react';
import { StandardFonts, degrees, rgb, type PDFDocument, type PDFFont, type PDFPage } from 'pdf-lib';
import { Actions, Busy, Check, Field, Notice, Segmented, downloadBlob } from '../../components/ui';
import { parsePageRanges } from '../../lib/pdf';
import { PdfBar, PdfError, PdfStart, loadPdfDoc, outName, pageFrame, saveBlob, useJob, useSinglePdf, useStampPreview, type SinglePdf } from '../../lib/pdf-pages';

type Pos = 'tl' | 'tc' | 'tr' | 'bl' | 'bc' | 'br';
type Format = 'n' | 'of' | 'page';
type Opts = { pos: Pos; size: number; margin: number };

const POSITIONS: { value: Pos; label: string }[] = [
  { value: 'tl', label: 'Top left' },
  { value: 'tc', label: 'Top centre' },
  { value: 'tr', label: 'Top right' },
  { value: 'bl', label: 'Bottom left' },
  { value: 'bc', label: 'Bottom centre' },
  { value: 'br', label: 'Bottom right' },
];

const label = (format: Format, n: number, last: number) => (format === 'n' ? `${n}` : format === 'of' ? `${n} / ${last}` : `Page ${n} of ${last}`);

function stamp(page: PDFPage, font: PDFFont, text: string, { pos, size, margin }: Opts) {
  const { vw, vh, rot, toPage } = pageFrame(page);
  const tw = font.widthOfTextAtSize(text, size);
  const th = font.heightAtSize(size, { descender: false });
  const h = pos[1];
  const dx = h === 'l' ? margin : h === 'c' ? (vw - tw) / 2 : vw - margin - tw;
  const dy = pos[0] === 'b' ? margin : vh - margin - th;
  const { x, y } = toPage(dx, dy);
  page.drawText(text, { x, y, size, font, color: rgb(0.08, 0.08, 0.06), rotate: degrees(rot) });
}

function PositionPicker({ value, onChange }: { value: Pos; onChange: (p: Pos) => void }) {
  return (
    <div className="pdfp-grid" role="radiogroup" aria-label="Position">
      {POSITIONS.map((p) => (
        <button
          key={p.value}
          type="button"
          role="radio"
          aria-checked={value === p.value}
          aria-label={p.label}
          title={p.label}
          className={`${p.value[0] === 'b' ? 'low ' : ''}${value === p.value ? 'on' : ''}`}
          onClick={() => onChange(p.value)}
        >
          <i />
        </button>
      ))}
    </div>
  );
}

export default function AddPageNumbers() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Numberer pdf={pdf} src={pdf.doc} />;
}

function Numberer({ pdf, src }: { pdf: SinglePdf; src: PDFDocument }) {
  const total = pdf.pages;
  const [pos, setPos] = useState<Pos>('bc');
  const [format, setFormat] = useState<Format>('n');
  const [start, setStart] = useState(1);
  const [size, setSize] = useState(11);
  const [margin, setMargin] = useState(28);
  const [skipFirst, setSkipFirst] = useState(false);
  const [range, setRange] = useState('');
  const job = useJob();

  const pick = useMemo(() => {
    try {
      const chosen = range.trim() ? parsePageRanges(range, total) : Array.from({ length: total }, (_, i) => i + 1);
      const pages = [...new Set(chosen)].filter((n) => !(skipFirst && n === 1)).sort((a, b) => a - b);
      return { pages, error: '' };
    } catch (e) {
      return { pages: [] as number[], error: (e as Error).message };
    }
  }, [range, total, skipFirst]);

  const first = Math.round(start) || 0;
  const last = first + pick.pages.length - 1;
  const opts: Opts = { pos, size: Math.min(72, Math.max(4, size || 11)), margin: Math.max(0, margin || 0) };

  const preview = useStampPreview(
    src,
    pick.pages.length ? pick.pages[0] - 1 : -1,
    async (doc, page) => {
      const font = await doc.embedFont(StandardFonts.Helvetica);
      stamp(page, font, label(format, first, last), opts);
    },
    JSON.stringify([opts, format, first, last]),
  );

  const save = () =>
    job.run(async () => {
      const doc = await loadPdfDoc(pdf.bytes!);
      const font = await doc.embedFont(StandardFonts.Helvetica);
      const pages = doc.getPages();
      pick.pages.forEach((n, k) => stamp(pages[n - 1], font, label(format, first + k, last), opts));
      downloadBlob(await saveBlob(doc), outName(pdf.file, 'numbered'));
    });

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <div className="split side">
        <div className="stack">
          <Field label="Position">
            <PositionPicker value={pos} onChange={setPos} />
          </Field>
          <Field label="Format">
            <Segmented
              label="Format"
              value={format}
              onChange={setFormat}
              options={[
                { value: 'n', label: '1' },
                { value: 'of', label: '1 / N' },
                { value: 'page', label: 'Page 1 of N' },
              ]}
            />
          </Field>
          <div className="row">
            <Field label="Start at">
              <input className="input" type="number" value={start} onChange={(e) => setStart(+e.target.value)} />
            </Field>
            <Field label="Font size">
              <input className="input" type="number" min={4} max={72} value={size} onChange={(e) => setSize(+e.target.value)} />
            </Field>
            <Field label="Margin (pt)">
              <input className="input" type="number" min={0} max={200} value={margin} onChange={(e) => setMargin(+e.target.value)} />
            </Field>
          </div>
          <Field label="Pages to number" hint={`Leave empty for all ${total} pages. Example: 3-, or 2-10.`}>
            <input className="input mono" value={range} onChange={(e) => setRange(e.target.value)} placeholder="All pages" spellCheck={false} />
          </Field>
          <Check checked={skipFirst} onChange={setSkipFirst}>
            Skip the first page
          </Check>
          {pick.error && <Notice tone="error">{pick.error}</Notice>}
          {!pick.error && !pick.pages.length && <Notice>No pages to number with these settings.</Notice>}
          {pick.pages.length > 0 && (
            <p className="muted small">
              Numbers {first} to {last} on {pick.pages.length} {pick.pages.length === 1 ? 'page' : 'pages'}.
            </p>
          )}
          <PdfError error={job.error} />
          <Actions>
            <button type="button" className="btn" disabled={!pick.pages.length || job.busy} onClick={save}>
              Add numbers and download
            </button>
            {job.busy && <Busy>Saving</Busy>}
          </Actions>
        </div>
        <div className="stack tight">
          <span className="muted small mono">{pick.pages.length ? `Preview of page ${pick.pages[0]}` : 'Preview'}</span>
          <div className="preview plain pdfp-preview">{preview.url ? <img src={preview.url} alt="Preview of the numbered page" /> : preview.busy ? <Busy>Rendering preview</Busy> : <span className="muted small">No preview</span>}</div>
          <PdfError error={preview.error} />
        </div>
      </div>
    </div>
  );
}
