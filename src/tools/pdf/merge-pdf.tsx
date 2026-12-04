import { useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Actions, Dropzone, FileList, Notice, Progress, Stat, Stats, downloadBlob } from '../../components/ui';
import { PDF_ACCEPT, PdfError, PdfProblem, loadPdfDoc, outName, saveBlob, tick, useJob } from '../../lib/pdf-pages';

type Info = { pages: number } | { problem: unknown } | 'reading';

export default function MergePdf() {
  const [files, setFiles] = useState<File[]>([]);
  const [info, setInfo] = useState<Map<File, Info>>(new Map());
  const [progress, setProgress] = useState(0);
  const job = useJob();
  const bytes = useRef(new Map<File, Uint8Array>());

  const add = (list: File[]) => {
    setFiles((cur) => [...cur, ...list]);
    setInfo((m) => {
      const next = new Map(m);
      list.forEach((f) => next.set(f, 'reading'));
      return next;
    });
    list.forEach(async (f) => {
      let value: Info;
      try {
        const b = new Uint8Array(await f.arrayBuffer());
        const doc = await loadPdfDoc(b);
        bytes.current.set(f, b);
        value = { pages: doc.getPageCount() };
      } catch (e) {
        value = { problem: e instanceof PdfProblem ? e : new PdfProblem('broken') };
      }
      setInfo((m) => new Map(m).set(f, value));
    });
  };

  const change = (next: File[]) => {
    setFiles(next);
    for (const f of bytes.current.keys()) if (!next.includes(f)) bytes.current.delete(f);
    job.clear();
  };

  if (!files.length) return <Dropzone accept={PDF_ACCEPT} multiple label="Drop PDFs here, or click to choose" hint="Two or more PDF files. You can reorder them next." onFiles={add} />;

  const states = files.map((f) => info.get(f) ?? 'reading');
  const reading = states.some((s) => s === 'reading');
  const problems = states.flatMap((s) => (typeof s === 'object' && 'problem' in s ? [s.problem] : []));
  const total = states.reduce((n, s) => n + (typeof s === 'object' && 'pages' in s ? s.pages : 0), 0);
  const locked = problems.find((p) => p instanceof PdfProblem && p.kind === 'locked');

  const describe = (f: File) => {
    const s = info.get(f) ?? 'reading';
    const tail =
      s === 'reading'
        ? 'reading…'
        : 'pages' in s
          ? `${s.pages} ${s.pages === 1 ? 'page' : 'pages'}`
          : s.problem instanceof PdfProblem && s.problem.kind === 'locked'
            ? 'password-protected'
            : 'cannot be read';
    return (
      <>
        {f.name} <span className="muted small mono">· {tail}</span>
      </>
    );
  };

  const merge = () =>
    job.run(async () => {
      setProgress(0);
      const out = await PDFDocument.create({ updateMetadata: false });
      for (let i = 0; i < files.length; i++) {
        const b = bytes.current.get(files[i]);
        if (!b) throw new PdfProblem('broken');
        const src = await loadPdfDoc(b);
        const pages = await out.copyPages(src, src.getPageIndices());
        pages.forEach((p) => out.addPage(p));
        setProgress((i + 1) / (files.length + 1));
        await tick();
      }
      const blob = await saveBlob(out);
      setProgress(1);
      downloadBlob(blob, outName(files[0], 'merged'));
    });

  return (
    <div className="stack">
      <Stats>
        <Stat label="Files" value={files.length} />
        <Stat label="Pages in total" value={reading ? '…' : total} />
      </Stats>
      <FileList files={files} onChange={change} render={describe} />
      <Dropzone accept={PDF_ACCEPT} multiple compact label="Add more PDFs" onFiles={add} />
      {locked ? <PdfError error={locked} /> : null}
      {problems.length > 0 && <Notice tone="error">Remove {problems.length === 1 ? 'the file' : 'the files'} marked above to merge the rest.</Notice>}
      {files.length === 1 && !problems.length && <Notice>Add at least one more PDF to merge.</Notice>}
      {job.busy && <Progress value={progress} label="Merging" />}
      <PdfError error={job.error} />
      <Actions>
        <button type="button" className="btn" disabled={files.length < 2 || reading || problems.length > 0 || job.busy} onClick={merge}>
          Merge and download
        </button>
        <button
          type="button"
          className="btn ghost"
          disabled={job.busy}
          onClick={() => {
            change([]);
            setInfo(new Map());
          }}
        >
          Start over
        </button>
      </Actions>
    </div>
  );
}
