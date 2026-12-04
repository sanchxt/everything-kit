import { useEffect, useState } from 'react';
import { Actions, Dropzone, Field, FileList, Notice, Progress, Segmented, Stat, Stats, downloadBlob, formatBytes, useObjectUrl } from '../../components/ui';
import { baseName } from '../../lib/files';
import { layoutPage, nextFrame, prepareImage, rasterize, type MarginId, type OrientationId, type PageSizeId } from '../../lib/pdf-convert';
import { pdfBlob } from '../../lib/pdf';

function Thumb({ file, index }: { file: File; index: number }) {
  const url = useObjectUrl(file);
  return (
    <div className="thumb">
      <div className="page">{url && <img src={url} alt={file.name} loading="lazy" />}</div>
      <div className="label">
        <span>{index + 1}</span>
        <span>{formatBytes(file.size)}</span>
      </div>
    </div>
  );
}

export default function ImagesToPdf() {
  const [files, setFiles] = useState<File[]>([]);
  const [size, setSize] = useState<PageSizeId>('a4');
  const [orientation, setOrientation] = useState<OrientationId>('auto');
  const [margin, setMargin] = useState<MarginId>('small');
  const [progress, setProgress] = useState<number | null>(null);
  const [out, setOut] = useState<Blob | null>(null);
  const [error, setError] = useState('');
  const [skipped, setSkipped] = useState<string[]>([]);

  useEffect(() => {
    setOut(null);
    setSkipped([]);
  }, [files, size, orientation, margin]);

  const build = async () => {
    setError('');
    setProgress(0);
    const bad: string[] = [];
    try {
      const { PDFDocument } = await import('pdf-lib');
      const doc = await PDFDocument.create();
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        try {
          let prepared = await prepareImage(file);
          let image;
          try {
            image = prepared.kind === 'jpg' ? await doc.embedJpg(prepared.bytes) : await doc.embedPng(prepared.bytes);
          } catch {
            prepared = await rasterize(file);
            image = prepared.kind === 'jpg' ? await doc.embedJpg(prepared.bytes) : await doc.embedPng(prepared.bytes);
          }
          const box = layoutPage(image.width, image.height, size, orientation, margin);
          const page = doc.addPage([box.pageW, box.pageH]);
          page.drawImage(image, { x: box.x, y: box.y, width: box.w, height: box.h });
        } catch {
          bad.push(file.name);
        }
        setProgress((i + 1) / files.length);
        await nextFrame();
      }
      if (doc.getPageCount() === 0) throw new Error('none');
      doc.setTitle(baseName(files[0].name));
      doc.setProducer('everything-kit');
      setOut(pdfBlob(await doc.save()));
      setSkipped(bad);
    } catch {
      setError(bad.length === files.length ? 'None of these files could be read as images.' : 'Could not build the PDF.');
    } finally {
      setProgress(null);
    }
  };

  if (!files.length)
    return (
      <Dropzone
        accept="image/*"
        multiple
        label="Drop images here, or click to choose"
        hint="JPG, PNG, WebP, GIF, AVIF and other images your browser can open"
        onFiles={setFiles}
      />
    );

  const busy = progress !== null;
  const name = `${baseName(files[0].name)}.pdf`;

  return (
    <div className="stack">
      <div className="split">
        <div className="stack tight">
          <FileList files={files} onChange={setFiles} />
          <Dropzone accept="image/*" multiple compact label="Add more images" onFiles={(f) => setFiles((cur) => [...cur, ...f])} />
        </div>
        <div className="stack">
          <Field label="Page size">
            <Segmented
              label="Page size"
              value={size}
              onChange={setSize}
              options={[
                { value: 'fit', label: 'Fit to image' },
                { value: 'a4', label: 'A4' },
                { value: 'letter', label: 'Letter' },
              ]}
            />
          </Field>
          {size !== 'fit' && (
            <Field label="Orientation" hint="Auto turns each page to match its image.">
              <Segmented
                label="Orientation"
                value={orientation}
                onChange={setOrientation}
                options={[
                  { value: 'auto', label: 'Auto' },
                  { value: 'portrait', label: 'Portrait' },
                  { value: 'landscape', label: 'Landscape' },
                ]}
              />
            </Field>
          )}
          <Field label="Margin">
            <Segmented
              label="Margin"
              value={margin}
              onChange={setMargin}
              options={[
                { value: 'none', label: 'None' },
                { value: 'small', label: 'Small' },
                { value: 'large', label: 'Large' },
              ]}
            />
          </Field>
          <Notice>JPG and PNG files go in as they are. Other formats are converted to JPG, or PNG when they have transparency.</Notice>
        </div>
      </div>

      <div className="thumbs">
        {files.map((f, i) => (
          <Thumb key={`${f.name}-${f.size}-${f.lastModified}-${i}`} file={f} index={i} />
        ))}
      </div>

      {busy && <Progress value={progress} label={`Adding images ${Math.round(progress * 100)}%`} />}
      {error && <Notice tone="error">{error}</Notice>}
      {skipped.length > 0 && <Notice tone="error">Skipped because they could not be read: {skipped.join(', ')}</Notice>}
      {out && (
        <Stats>
          <Stat label="Pages" value={files.length - skipped.length} />
          <Stat label="PDF size" value={formatBytes(out.size)} />
        </Stats>
      )}
      <Actions>
        {out ? (
          <button className="btn" onClick={() => downloadBlob(out, name)}>
            Download PDF
          </button>
        ) : (
          <button className="btn" disabled={busy} onClick={build}>
            Create PDF
          </button>
        )}
        <button className="btn ghost" disabled={busy} onClick={() => setFiles([])}>
          Start over
        </button>
      </Actions>
    </div>
  );
}
