import { useMemo, useState } from 'react';
import { PDFDict, PDFName, type PDFDocument } from 'pdf-lib';
import { Actions, Busy, Field, Notice, Stat, Stats, downloadBlob } from '../../components/ui';
import { PdfBar, PdfError, PdfStart, loadPdfDoc, outName, pageFrame, saveBlob, useJob, useSinglePdf, type SinglePdf } from '../../lib/pdf-pages';

type Text = 'title' | 'author' | 'subject' | 'keywords' | 'creator' | 'producer';
type Dates = 'created' | 'modified';
type Meta = Record<Text | Dates, string>;

const TEXT_FIELDS: { key: Text; label: string; info: string }[] = [
  { key: 'title', label: 'Title', info: 'Title' },
  { key: 'author', label: 'Author', info: 'Author' },
  { key: 'subject', label: 'Subject', info: 'Subject' },
  { key: 'keywords', label: 'Keywords', info: 'Keywords' },
  { key: 'creator', label: 'Creator (app that made the original)', info: 'Creator' },
  { key: 'producer', label: 'Producer (app that wrote the PDF)', info: 'Producer' },
];

const SIZES: [string, number, number][] = [
  ['A3', 841.89, 1190.55],
  ['A4', 595.28, 841.89],
  ['A5', 419.53, 595.28],
  ['Letter', 612, 792],
  ['Legal', 612, 1008],
  ['Tabloid', 792, 1224],
];

const pad = (n: number) => String(n).padStart(2, '0');
const toLocal = (d?: Date) => (d && !isNaN(d.getTime()) ? `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}` : '');

const safe = <T,>(fn: () => T) => {
  try {
    return fn();
  } catch {
    return undefined;
  }
};

function readMeta(doc: PDFDocument): Meta {
  return {
    title: safe(() => doc.getTitle()) ?? '',
    author: safe(() => doc.getAuthor()) ?? '',
    subject: safe(() => doc.getSubject()) ?? '',
    keywords: safe(() => doc.getKeywords()) ?? '',
    creator: safe(() => doc.getCreator()) ?? '',
    producer: safe(() => doc.getProducer()) ?? '',
    created: toLocal(safe(() => doc.getCreationDate())),
    modified: toLocal(safe(() => doc.getModificationDate())),
  };
}

function pdfVersion(doc: PDFDocument) {
  const head = doc.context.header.toString().match(/PDF-(\d+\.\d+)/)?.[1] ?? '';
  const cat = doc.catalog.get(PDFName.of('Version'));
  const fromCat = cat instanceof PDFName ? cat.asString().replace(/^\//, '') : '';
  return fromCat && parseFloat(fromCat) > parseFloat(head || '0') ? fromCat : head || 'Unknown';
}

function sizeOf(doc: PDFDocument) {
  const sizes = doc.getPages().map((p) => {
    const { vw, vh } = pageFrame(p);
    return [vw, vh] as const;
  });
  const [w, h] = sizes[0];
  const mixed = sizes.some(([a, b]) => Math.abs(a - w) > 1 || Math.abs(b - h) > 1);
  const lo = Math.min(w, h);
  const hi = Math.max(w, h);
  const named = SIZES.find(([, a, b]) => Math.abs(a - lo) < 3 && Math.abs(b - hi) < 3)?.[0];
  const mm = (pt: number) => Math.round((pt / 72) * 25.4);
  const label = `${named ? `${named} ${w > h ? 'landscape' : 'portrait'}, ` : ''}${mm(w)} × ${mm(h)} mm`;
  return { label, mixed };
}

export default function PdfMetadata() {
  const pdf = useSinglePdf();
  if (!pdf.doc) return <PdfStart pdf={pdf} />;
  return <Editor pdf={pdf} src={pdf.doc} />;
}

function Editor({ pdf, src }: { pdf: SinglePdf; src: PDFDocument }) {
  const original = useMemo(() => readMeta(src), [src]);
  const facts = useMemo(() => ({ version: pdfVersion(src), size: sizeOf(src), xmp: !!src.catalog.get(PDFName.of('Metadata')) }), [src]);
  const [meta, setMeta] = useState<Meta>(original);
  const job = useJob();
  const set = (k: keyof Meta, v: string) => setMeta((m) => ({ ...m, [k]: v }));
  const changed = (Object.keys(meta) as (keyof Meta)[]).some((k) => meta[k] !== original[k]);
  const empty = (Object.keys(meta) as (keyof Meta)[]).every((k) => !meta[k].trim());

  const save = () =>
    job.run(async () => {
      const doc = await loadPdfDoc(pdf.bytes!);
      for (const f of TEXT_FIELDS) {
        const v = meta[f.key].trim();
        if (!v) continue;
        if (f.key === 'title') doc.setTitle(v);
        else if (f.key === 'author') doc.setAuthor(v);
        else if (f.key === 'subject') doc.setSubject(v);
        else if (f.key === 'keywords') doc.setKeywords([v]);
        else if (f.key === 'creator') doc.setCreator(v);
        else doc.setProducer(v);
      }
      const created = meta.created ? new Date(meta.created) : null;
      const modified = meta.modified ? new Date(meta.modified) : null;
      if (created && !isNaN(created.getTime())) doc.setCreationDate(created);
      if (modified && !isNaN(modified.getTime())) doc.setModificationDate(modified);
      const info = doc.context.lookupMaybe(doc.context.trailerInfo.Info, PDFDict);
      if (info) {
        for (const f of TEXT_FIELDS) if (!meta[f.key].trim()) info.delete(PDFName.of(f.info));
        if (!created) info.delete(PDFName.of('CreationDate'));
        if (!modified) info.delete(PDFName.of('ModDate'));
        if (empty) info.delete(PDFName.of('Trapped'));
      }
      doc.catalog.delete(PDFName.of('Metadata'));
      downloadBlob(await saveBlob(doc), outName(pdf.file, empty ? 'no-metadata' : 'metadata'));
    });

  const clear = () => setMeta({ title: '', author: '', subject: '', keywords: '', creator: '', producer: '', created: '', modified: '' });

  return (
    <div className="stack">
      <PdfBar pdf={pdf} />
      <Stats>
        <Stat label="Pages" value={pdf.pages} />
        <Stat label="PDF version" value={facts.version} />
        <Stat label={facts.size.mixed ? 'Page 1 size (sizes vary)' : 'Page size'} value={<span className="small">{facts.size.label}</span>} />
      </Stats>
      <div className="cols">
        {TEXT_FIELDS.map((f) => (
          <Field key={f.key} label={f.label} hint={f.key === 'keywords' ? 'Separate with commas or spaces.' : undefined}>
            <input className="input" value={meta[f.key]} onChange={(e) => set(f.key, e.target.value)} placeholder="Not set" />
          </Field>
        ))}
        <Field label="Created">
          <input className="input" type="datetime-local" value={meta.created} onChange={(e) => set('created', e.target.value)} />
        </Field>
        <div className="stack tight">
          <Field label="Modified">
            <input className="input" type="datetime-local" value={meta.modified} onChange={(e) => set('modified', e.target.value)} />
          </Field>
          <span>
            <button type="button" className="linkish" onClick={() => set('modified', toLocal(new Date()))}>
              Set to now
            </button>
          </span>
        </div>
      </div>
      {facts.xmp && <Notice>This PDF also stores metadata as XMP. Saving removes that copy so readers show the values above.</Notice>}
      <PdfError error={job.error} />
      <Actions>
        <button type="button" className="btn" disabled={job.busy} onClick={save}>
          {empty ? 'Save without metadata' : 'Save and download'}
        </button>
        <button type="button" className="btn ghost" disabled={empty || job.busy} onClick={clear}>
          Clear all fields
        </button>
        <button type="button" className="btn ghost" disabled={!changed || job.busy} onClick={() => setMeta(original)}>
          Undo changes
        </button>
        {job.busy && <Busy>Saving</Busy>}
      </Actions>
    </div>
  );
}
