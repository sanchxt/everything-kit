import { useState } from 'react';
import { StandardFonts, degrees, rgb, type PDFDocument, type PDFFont, type PDFPage } from 'pdf-lib';
import { Actions, Busy, Field, Range, Segmented, downloadBlob } from '../../components/ui';
import { PdfBar, PdfError, PdfStart, loadPdfDoc, outName, pageFrame, saveBlob, useJob, useSinglePdf, useStampPreview, type SinglePdf } from '../../lib/pdf-pages';

type Tone = 'grey' | 'black' | 'red';
type Angle = 'diagonal' | 'flat' | 'custom';
type Layout = 'center' | 'tiled';
type Opts = { text: string; size: number; opacity: number; angle: Angle; custom: number; layout: Layout; tone: Tone };

const TONES = { grey: rgb(0.5, 0.5, 0.5), black: rgb(0, 0, 0), red: rgb(0.8, 0.12, 0.1) };

function mark(page: PDFPage, font: PDFFont, o: Opts) {
  const text = o.text.trim();
  if (!text) return;
  const { vw, vh, rot, toPage } = pageFrame(page);
  const size = o.size;
  const tw = font.widthOfTextAtSize(text, size);
  const th = font.heightAtSize(size, { descender: false });
  const theta = o.angle === 'diagonal' ? (Math.atan2(vh, vw) * 180) / Math.PI : o.angle === 'flat' ? 0 : o.custom;
  const t = (theta * Math.PI) / 180;
  const cos = Math.cos(t);
  const sin = Math.sin(t);
  const style = { size, font, color: TONES[o.tone], opacity: o.opacity, rotate: degrees(rot + theta) };

  const put = (cx: number, cy: number) => {
    const p = toPage(cx - (cos * tw) / 2 + (sin * th) / 2, cy - (sin * tw) / 2 - (cos * th) / 2);
    page.drawText(text, { ...style, x: p.x, y: p.y });
  };

  if (o.layout === 'center') return put(vw / 2, vh / 2);

  const stepX = tw + Math.max(size * 2, 24);
  const stepY = th + Math.max(size * 3, 36);
  const reach = Math.hypot(vw, vh) / 2 + tw;
  const nx = Math.ceil(reach / stepX) + 1;
  const ny = Math.ceil(reach / stepY) + 1;
  const pad = tw / 2 + th;
  for (let j = -ny; j <= ny; j++) {
    for (let i = -nx; i <= nx; i++) {
      const u = i * stepX + (j % 2 ? stepX / 2 : 0);
      const v = j * stepY;
      const cx = vw / 2 + cos * u - sin * v;
      const cy = vh / 2 + sin * u + cos * v;
      if (cx < -pad || cx > vw + pad || cy < -pad || cy > vh + pad) continue;
      put(cx, cy);
    }
  }
}

export default function WatermarkPdf() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Watermarker pdf={pdf} src={pdf.doc} />;
}

function Watermarker({ pdf, src }: { pdf: SinglePdf; src: PDFDocument }) {
  const [text, setText] = useState('CONFIDENTIAL');
  const [size, setSize] = useState(64);
  const [opacity, setOpacity] = useState(25);
  const [angle, setAngle] = useState<Angle>('diagonal');
  const [custom, setCustom] = useState(30);
  const [layout, setLayout] = useState<Layout>('center');
  const [tone, setTone] = useState<Tone>('grey');
  const job = useJob();

  const opts: Opts = { text, size, opacity: opacity / 100, angle, custom, layout, tone };

  const preview = useStampPreview(
    src,
    0,
    async (doc, page) => {
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      mark(page, font, opts);
    },
    JSON.stringify(opts),
  );

  const save = () =>
    job.run(async () => {
      const doc = await loadPdfDoc(pdf.bytes!);
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      doc.getPages().forEach((p) => mark(p, font, opts));
      downloadBlob(await saveBlob(doc), outName(pdf.file, 'watermarked'));
    });

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <div className="split side">
        <div className="stack">
          <Field label="Text">
            <input className="input" value={text} onChange={(e) => setText(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Layout">
            <Segmented
              label="Layout"
              value={layout}
              onChange={setLayout}
              options={[
                { value: 'center', label: 'Centre' },
                { value: 'tiled', label: 'Tiled' },
              ]}
            />
          </Field>
          <Field label="Angle">
            <Segmented
              label="Angle"
              value={angle}
              onChange={setAngle}
              options={[
                { value: 'diagonal', label: 'Diagonal' },
                { value: 'flat', label: 'Flat' },
                { value: 'custom', label: 'Custom' },
              ]}
            />
          </Field>
          {angle === 'custom' && <Range label="Rotation" value={custom} min={-90} max={90} step={5} suffix="°" onChange={setCustom} />}
          <Field label="Colour">
            <Segmented
              label="Colour"
              value={tone}
              onChange={setTone}
              options={[
                { value: 'grey', label: 'Grey' },
                { value: 'black', label: 'Black' },
                { value: 'red', label: 'Red' },
              ]}
            />
          </Field>
          <Range label="Font size" value={size} min={8} max={160} suffix=" pt" onChange={setSize} />
          <Range label="Opacity" value={opacity} min={5} max={100} step={5} suffix="%" onChange={setOpacity} />
          <PdfError error={job.error} />
          <Actions>
            <button type="button" className="btn" disabled={!text.trim() || job.busy || !!preview.error} onClick={save}>
              Add watermark and download
            </button>
            {job.busy && <Busy>Saving</Busy>}
          </Actions>
        </div>
        <div className="stack tight">
          <span className="muted small mono">Preview of page 1</span>
          <div className="preview plain pdfp-preview">{preview.url ? <img src={preview.url} alt="Preview of the first page with the watermark" /> : <Busy>Rendering preview</Busy>}</div>
          <PdfError error={preview.error} />
        </div>
      </div>
    </div>
  );
}
