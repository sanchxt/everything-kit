import { useState } from 'react';
import { Actions, Dropzone, Field, FileList, Notice, Progress, Stat, Stats, downloadBlob, formatBytes } from '../../components/ui';
import { baseName } from '../../lib/files';
import { convertFile, formatOf, pause, percentChange, uniqueNames, zipBlobs, type Converted } from '../../lib/image-kit';
import { BackgroundField, FormatSelect, QualityField } from '../../lib/image-ui';

type Row = { file: File; name: string; out?: Converted; error?: string };

function applyPattern(pattern: string, file: File, n: number, total: number) {
  const pad = String(total).length;
  const name = (pattern.trim() || '{name}')
    .replace(/\{name\}/g, baseName(file.name))
    .replace(/\{n\}/g, String(n).padStart(pad, '0'))
    .replace(/[\\/:*?"<>|]+/g, '-')
    .trim();
  return name || baseName(file.name);
}

export default function BatchImageProcessor() {
  const [files, setFiles] = useState<File[]>([]);
  const [maxW, setMaxW] = useState('');
  const [maxH, setMaxH] = useState('');
  const [type, setType] = useState('image/jpeg');
  const [quality, setQuality] = useState(82);
  const [background, setBackground] = useState('#ffffff');
  const [pattern, setPattern] = useState('{name}');
  const [rows, setRows] = useState<Row[]>([]);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(0);
  const [zip, setZip] = useState<Blob | null>(null);

  const fmt = type === 'keep' ? null : formatOf(type);

  const reset = () => {
    setRows([]);
    setZip(null);
    setProgress(0);
  };

  if (!files.length)
    return (
      <Dropzone
        accept="image/*"
        multiple
        label="Drop images here, or click to choose"
        hint="Any number of JPG, PNG, WebP, GIF, AVIF or SVG files."
        onFiles={(f) => {
          reset();
          setFiles(f);
        }}
      />
    );

  const run = async () => {
    setRunning(true);
    reset();
    const out: Row[] = [];
    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const stem = applyPattern(pattern, file, i + 1, files.length);
      try {
        const r = await convertFile(file, { type, quality: quality / 100, background, maxW: +maxW || undefined, maxH: +maxH || undefined });
        out.push({ file, name: `${stem}.${r.ext}`, out: r });
      } catch (e) {
        out.push({ file, name: stem, error: e instanceof Error ? e.message : 'This file could not be processed.' });
      }
      setRows(out.slice());
      setProgress((i + 1) / files.length);
      await pause();
    }
    const ok = out.filter((r) => r.out);
    const names = uniqueNames(ok.map((r) => r.name));
    ok.forEach((r, i) => (r.name = names[i]));
    setRows(out.slice());
    if (ok.length) setZip(await zipBlobs(ok.map((r) => ({ name: r.name, blob: r.out!.blob }))));
    setRunning(false);
  };

  const done = rows.filter((r) => r.out);
  const before = done.reduce((s, r) => s + r.file.size, 0);
  const after = done.reduce((s, r) => s + r.out!.blob.size, 0);
  const failed = rows.filter((r) => r.error);

  return (
    <div className="stack">
      <div className="split">
        <div className="stack tight">
          <FileList
            files={files}
            onChange={(f) => {
              reset();
              setFiles(f);
            }}
          />
          <Dropzone
            compact
            accept="image/*"
            multiple
            label="Add more images"
            onFiles={(f) => {
              reset();
              setFiles((cur) => [...cur, ...f]);
            }}
          />
        </div>
        <div className="stack tight">
          <div className="row">
            <Field label="Max width (px)" hint="Leave empty to keep.">
              <input className="input" type="number" min={1} value={maxW} placeholder="Any" onChange={(e) => setMaxW(e.target.value)} />
            </Field>
            <Field label="Max height (px)" hint="Never enlarges.">
              <input className="input" type="number" min={1} value={maxH} placeholder="Any" onChange={(e) => setMaxH(e.target.value)} />
            </Field>
          </div>
          <div className="row">
            <FormatSelect value={type} onChange={setType} keep />
            <QualityField value={quality} onChange={setQuality} type={type} />
          </div>
          {(!fmt || !fmt.alpha) && <BackgroundField value={background} onChange={setBackground} hint={fmt ? undefined : 'Used for transparent images saved as JPG.'} />}
          <Field label="File names" hint="{name} is the original name, {n} is the position in the list. Example: holiday-{n}">
            <input className="input code" value={pattern} onChange={(e) => setPattern(e.target.value)} />
          </Field>
          <p className="small muted">Every image is redrawn and saved again, which also removes EXIF and GPS data.</p>
        </div>
      </div>

      {(running || progress > 0) && <Progress value={progress} label={running ? `Processing ${Math.min(rows.length + 1, files.length)} of ${files.length}` : `Done: ${done.length} of ${files.length}`} />}

      {rows.length > 0 && (
        <>
          <Stats>
            <Stat label="Images" value={`${done.length}/${files.length}`} />
            <Stat label="Before" value={formatBytes(before)} />
            <Stat label="After" value={formatBytes(after)} />
            <Stat label="Change" value={before ? percentChange(before, after) : '…'} />
          </Stats>
          <div className="scroll-x">
            <table className="table img-table">
              <thead>
                <tr>
                  <th>Output</th>
                  <th className="num">Size</th>
                  <th className="num">Before</th>
                  <th className="num">After</th>
                  <th className="num">Save</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={i}>
                    <td className="name">
                      {r.name}
                      {r.error && <div className="small error">{r.error}</div>}
                    </td>
                    <td className="num">{r.out ? `${r.out.w} × ${r.out.h}` : ''}</td>
                    <td className="num">{formatBytes(r.file.size)}</td>
                    <td className="num">{r.out ? `${formatBytes(r.out.blob.size)} (${percentChange(r.file.size, r.out.blob.size)})` : 'Failed'}</td>
                    <td className="num">
                      {r.out && (
                        <button type="button" className="btn ghost sm" onClick={() => downloadBlob(r.out!.blob, r.name)}>
                          Download
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      {failed.length > 0 && !running && <Notice tone="error">{failed.length === 1 ? '1 file' : `${failed.length} files`} could not be processed. The rest are in the ZIP.</Notice>}

      <Actions>
        <button className="btn" disabled={running} onClick={run}>
          {running ? 'Processing…' : rows.length ? 'Process again' : `Process ${files.length} ${files.length === 1 ? 'image' : 'images'}`}
        </button>
        {zip && (
          <button className="btn" onClick={() => downloadBlob(zip, 'processed-images.zip')}>
            Download ZIP ({formatBytes(zip.size)})
          </button>
        )}
        <button
          className="btn ghost"
          disabled={running}
          onClick={() => {
            setFiles([]);
            reset();
          }}
        >
          Start over
        </button>
      </Actions>
    </div>
  );
}
