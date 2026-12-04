import { useEffect, useRef, useState } from 'react';
import { Actions, Busy, Dropzone, Field, Notice, Segmented, downloadBlob } from '../../components/ui';
import { canvasToBlob, loadImage, makeCanvas } from '../../lib/files';
import { openPdf, pdfBlob, renderPage } from '../../lib/pdf';
import { buildCover, type CoverData, type CoverLayout, type CoverLogo, type CoverSize } from '../../lib/student-cover';
import { localIsoDate, useStored } from '../../lib/student-store';
import '../../styles/student.css';

const KEY = 'ek:cover-page';

const BLANK: CoverData = {
  institution: '',
  department: '',
  title: '',
  subtitle: '',
  course: '',
  byName: '',
  byId: '',
  byClass: '',
  toName: '',
  toRole: '',
  date: '',
  layout: 'classic',
  size: 'a4',
};

function check(v: unknown): CoverData {
  const o = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const out = { ...BLANK };
  for (const k of Object.keys(BLANK) as (keyof CoverData)[]) if (typeof o[k] === 'string') (out as Record<string, string>)[k] = o[k] as string;
  if (!['classic', 'modern', 'formal'].includes(out.layout)) out.layout = 'classic';
  if (!['a4', 'letter'].includes(out.size)) out.size = 'a4';
  return out;
}

async function readLogo(file: File): Promise<CoverLogo> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return { bytes, kind: 'png' };
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return { bytes, kind: 'jpg' };
  const img = await loadImage(file);
  const scale = Math.min(1, 1200 / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
  const { canvas, ctx } = makeCanvas((img.naturalWidth || 600) * scale, (img.naturalHeight || 600) * scale);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = await canvasToBlob(canvas, 'image/png');
  return { bytes: new Uint8Array(await png.arrayBuffer()), kind: 'png' };
}

const fileName = (d: CoverData) =>
  `${(d.title || 'cover-page')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'cover-page'}.pdf`;

export default function CoverPageMaker() {
  const [d, setD] = useStored<CoverData>(KEY, { ...BLANK, date: localIsoDate() }, check);
  const [logo, setLogo] = useState<{ file: File; data: CoverLogo; url: string } | null>(null);
  const [logoError, setLogoError] = useState('');
  const [preview, setPreview] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const shown = useRef('');

  const set = <K extends keyof CoverData>(k: K, v: CoverData[K]) => setD((x) => ({ ...x, [k]: v }));

  useEffect(() => {
    const n = ++seq.current;
    const timer = setTimeout(async () => {
      try {
        const bytes = await buildCover(d, logo?.data ?? null);
        const pdf = await openPdf(bytes);
        const canvas = await renderPage(pdf, 1, 1.4);
        await pdf.loadingTask.destroy();
        const blob = await canvasToBlob(canvas, 'image/png');
        if (n !== seq.current) return;
        if (shown.current) URL.revokeObjectURL(shown.current);
        shown.current = URL.createObjectURL(blob);
        setPreview(shown.current);
        setError('');
      } catch (e) {
        if (n === seq.current) setError(e instanceof Error ? e.message : 'Could not draw the page.');
      }
    }, 250);
    return () => clearTimeout(timer);
  }, [d, logo]);

  useEffect(() => () => void (shown.current && URL.revokeObjectURL(shown.current)), []);

  const pickLogo = async (files: File[]) => {
    setLogoError('');
    try {
      const data = await readLogo(files[0]);
      setLogo((old) => {
        if (old) URL.revokeObjectURL(old.url);
        return { file: files[0], data, url: URL.createObjectURL(files[0]) };
      });
    } catch (e) {
      setLogoError(e instanceof Error ? e.message : 'This image could not be read.');
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const bytes = await buildCover(d, logo?.data ?? null);
      downloadBlob(pdfBlob(bytes), fileName(d));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not make the PDF.');
    } finally {
      setBusy(false);
    }
  };

  const input = (k: keyof CoverData, label: string, placeholder = '') => (
    <Field label={label}>
      <input className="input" value={d[k]} placeholder={placeholder} onChange={(e) => set(k, e.target.value)} />
    </Field>
  );

  return (
    <div className="stu-cover">
      <div className="stack">
        <div className="row">
          <Field label="Layout">
            <Segmented<CoverLayout>
              label="Layout"
              value={d.layout}
              onChange={(v) => set('layout', v)}
              options={[
                { value: 'classic', label: 'Classic' },
                { value: 'modern', label: 'Modern' },
                { value: 'formal', label: 'Bordered' },
              ]}
            />
          </Field>
          <Field label="Paper">
            <Segmented<CoverSize>
              label="Paper"
              value={d.size}
              onChange={(v) => set('size', v)}
              options={[
                { value: 'a4', label: 'A4' },
                { value: 'letter', label: 'Letter' },
              ]}
            />
          </Field>
        </div>

        <fieldset className="stu-group">
          <legend>Institution</legend>
          {input('institution', 'Institution name', 'City College of Engineering')}
          {input('department', 'Department', 'Department of Computer Science')}
          {logo ? (
            <div className="stu-logo">
              <img src={logo.url} alt="Logo" />
              <span className="small muted">{logo.file.name}</span>
              <button type="button" className="linkish" onClick={() => setLogo((old) => (old && URL.revokeObjectURL(old.url), null))}>
                Remove logo
              </button>
            </div>
          ) : (
            <Dropzone accept="image/*" compact label="Add a logo (optional)" hint="PNG, JPG, WebP or SVG" onFiles={pickLogo} />
          )}
          {logoError && <Notice tone="error">{logoError}</Notice>}
        </fieldset>

        <fieldset className="stu-group">
          <legend>Work</legend>
          {input('title', 'Title', 'Report on Renewable Energy')}
          {input('subtitle', 'Subtitle or subject', 'Environmental Studies')}
          {input('course', 'Course code', 'EVS-101')}
        </fieldset>

        <fieldset className="stu-group">
          <legend>Submitted by</legend>
          {input('byName', 'Name')}
          <div className="row">
            {input('byId', 'Roll no. or ID')}
            {input('byClass', 'Class or section')}
          </div>
        </fieldset>

        <fieldset className="stu-group">
          <legend>Submitted to</legend>
          <div className="row">
            {input('toName', 'Name')}
            {input('toRole', 'Designation', 'Assistant Professor')}
          </div>
        </fieldset>

        <Field label="Date">
          <input className="input" type="date" value={d.date} onChange={(e) => set('date', e.target.value)} />
        </Field>

        <Actions>
          <button type="button" className="btn" onClick={save} disabled={busy}>
            Download PDF
          </button>
          <button type="button" className="btn ghost" onClick={() => setD({ ...BLANK, layout: d.layout, size: d.size, date: localIsoDate() })}>
            Clear fields
          </button>
          {busy && <Busy>Making PDF</Busy>}
        </Actions>
        <p className="muted small">Fields are kept on this device so you can come back and change them. The logo is not saved.</p>
      </div>

      <div className="stu-cover-preview">
        <span className="result-label">Preview</span>
        <div className="stu-cover-page">{preview ? <img src={preview} alt="Preview of the cover page" /> : <Busy>Drawing page</Busy>}</div>
        {error && <Notice tone="error">{error}</Notice>}
      </div>
    </div>
  );
}
