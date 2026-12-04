import { useEffect, useState } from 'react';
import { Actions, Check, CopyButton, Dropzone, KeyValue, Notice, Progress, downloadBlob, formatBytes } from '../../components/ui';
import { baseName, extOf } from '../../lib/files';
import { readMeta, stripMeta, type MetaReport } from '../../lib/image-exif';
import { convertFile, outputName, pause, zipBlobs } from '../../lib/image-kit';
import '../../styles/image.css';

type Item = { file: File; report: MetaReport; blob?: Blob; name: string; lossless: boolean; error?: string };

const mimeOf: Record<MetaReport['kind'], string> = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', other: '' };

async function clean(file: File, keepIcc: boolean, keepOrientation: boolean): Promise<Item> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const report = readMeta(bytes);
  const stripped = stripMeta(bytes, { keepIcc, keepOrientation });
  if (stripped) {
    const ext = extOf(file.name) || { jpeg: 'jpg', png: 'png', webp: 'webp', other: 'img' }[report.kind];
    return { file, report, blob: new Blob([stripped as BlobPart], { type: mimeOf[report.kind] }), name: `${baseName(file.name)}-clean.${ext}`, lossless: true };
  }
  try {
    const r = await convertFile(file, { type: 'keep', quality: 0.92, background: '#ffffff' });
    return { file, report, blob: r.blob, name: outputName(file, '-clean', r.ext), lossless: false };
  } catch (e) {
    return { file, report, name: file.name, lossless: false, error: e instanceof Error ? e.message : 'This file could not be cleaned.' };
  }
}

function fieldCount(r: MetaReport) {
  return r.groups.reduce((s, g) => s + g.rows.length, 0);
}

function FileReport({ item, open }: { item: Item; open: boolean }) {
  const { report: r, file } = item;
  const count = fieldCount(r);
  const coords = r.gps ? `${r.gps.lat.toFixed(6)}, ${r.gps.lon.toFixed(6)}` : '';
  return (
    <details className="meta-file" open={open}>
      <summary>
        <b>{file.name}</b>
        {r.gps && <span className="badge accent">Location</span>}
        <span className="badge">{count ? `${count} fields` : r.blocks.length ? `${r.blocks.length} blocks` : 'Nothing found'}</span>
        <span className="small muted mono">
          {formatBytes(file.size)}
          {item.blob ? ` → ${formatBytes(item.blob.size)}` : ''}
        </span>
      </summary>
      {item.error && <Notice tone="error">{item.error}</Notice>}
      {r.gps && (
        <Notice tone="error">
          This photo records where it was taken: <span className="mono">{coords}</span>
          {r.gps.alt !== undefined ? `, ${Math.round(r.gps.alt)} m above sea level` : ''}. Anyone with the file can see it. <CopyButton text={coords} label="Copy coordinates" className="linkish" />
        </Notice>
      )}
      {r.blocks.length > 0 && (
        <p className="small muted">
          Found: {r.blocks.join(', ')}
        </p>
      )}
      {r.kind === 'other' && <p className="small muted">Metadata in this format cannot be listed here. The image is redrawn and saved again, which leaves the metadata behind.</p>}
      {r.kind !== 'other' && !r.blocks.length && <p className="small muted">No metadata found. The file is already clean.</p>}
      {r.groups.map((g) => (
        <div key={g.name} className="meta-group">
          <h4>{g.name}</h4>
          <KeyValue rows={g.rows.map((row) => [row.label, row.value])} />
        </div>
      ))}
      <Actions>
        {item.blob && (
          <button type="button" className="btn ghost sm" onClick={() => downloadBlob(item.blob!, item.name)}>
            Download clean copy
          </button>
        )}
        <span className="small muted">{item.lossless ? 'Metadata removed without re-compressing the image.' : item.blob ? 'Saved again through the browser to remove metadata.' : ''}</span>
      </Actions>
    </details>
  );
}

export default function RemoveExif() {
  const [files, setFiles] = useState<File[]>([]);
  const [keepIcc, setKeepIcc] = useState(true);
  const [keepOrientation, setKeepOrientation] = useState(true);
  const [items, setItems] = useState<Item[]>([]);
  const [zipping, setZipping] = useState(false);

  useEffect(() => {
    if (!files.length) return;
    let stale = false;
    (async () => {
      const out: Item[] = [];
      for (const f of files) {
        if (stale) return;
        out.push(await clean(f, keepIcc, keepOrientation));
        if (stale) return;
        setItems(out.slice());
        await pause();
      }
    })();
    return () => {
      stale = true;
    };
  }, [files, keepIcc, keepOrientation]);

  if (!files.length)
    return (
      <Dropzone
        accept="image/*"
        multiple
        label="Drop photos here, or click to choose"
        hint="JPG, PNG and WebP are cleaned without losing quality. Other formats are saved again."
        onFiles={(f) => {
          setItems([]);
          setFiles(f);
        }}
      />
    );

  const located = items.filter((i) => i.report.gps).length;
  const ready = items.filter((i) => i.blob);
  const done = items.length === files.length;

  const saveAll = async () => {
    setZipping(true);
    try {
      downloadBlob(await zipBlobs(ready.map((i) => ({ name: i.name, blob: i.blob! }))), 'clean-images.zip');
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="stack">
      {!done && <Progress value={items.length / files.length} label={`Checking ${items.length + 1} of ${files.length}`} />}
      {done && (
        <Notice tone={located ? 'error' : undefined}>
          {located
            ? `${located} of ${files.length} ${files.length === 1 ? 'photo has' : 'photos have'} a GPS location. The clean copies do not.`
            : `No GPS location found in ${files.length === 1 ? 'this file' : 'these files'}. Other metadata is listed below.`}
        </Notice>
      )}
      <div className="row">
        <Check checked={keepOrientation} onChange={setKeepOrientation}>
          Keep orientation so photos stay the right way up
        </Check>
        <Check checked={keepIcc} onChange={setKeepIcc}>
          Keep colour profile
        </Check>
      </div>
      <div className="stack tight">
        {items.map((item, i) => (
          <FileReport key={`${item.file.name}-${i}`} item={item} open={files.length === 1} />
        ))}
      </div>
      <Actions>
        {files.length === 1 ? (
          <button className="btn" disabled={!ready.length} onClick={() => ready[0] && downloadBlob(ready[0].blob!, ready[0].name)}>
            Download clean copy
          </button>
        ) : (
          <button className="btn" disabled={!done || !ready.length || zipping} onClick={saveAll}>
            {zipping ? 'Making ZIP…' : `Download ${ready.length} clean files as ZIP`}
          </button>
        )}
        <button
          className="btn ghost"
          onClick={() => {
            setFiles([]);
            setItems([]);
          }}
        >
          Choose other photos
        </button>
      </Actions>
    </div>
  );
}
